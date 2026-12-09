import { useCallback, useEffect, useState } from 'react';
import { createReport } from '@/agents/triage';
import { replay, replayDate } from '@/datasets/replay';
import type { Incident } from '@/lib/contracts';
import { addReports } from '@/lib/incidents';

interface ReplayState {
  active: boolean;
  playing: boolean;
  outage: boolean;
  index: number;
  incidents: Incident[];
}

const initialReplay: ReplayState = { active: false, playing: false, outage: false, index: 0, incidents: [] };

export function useReplay() {
  const [state, setState] = useState(initialReplay);
  const [speed, setSpeed] = useState(1);
  const { index, outage, playing } = state;

  const next = useCallback(() => {
    const entry = replay[index];
    if (!entry) return;
    const mode = outage || entry.outage ? 'fallback' : 'simulation';
    const report = createReport(entry.text, mode, undefined, `${replayDate}${entry.at}:00+05:30`);
    setState(previous => {
      if (previous.index !== index) return previous;
      const nextIndex = index + 1;
      return {
        ...previous,
        active: true,
        playing: previous.playing && nextIndex < replay.length,
        index: nextIndex,
        incidents: addReports(previous.incidents, [report]),
      };
    });
  }, [index, outage]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(next, 2600 / speed);
    return () => window.clearTimeout(timer);
  }, [next, playing, speed]);

  function updateIncidents(update: (previous: Incident[]) => Incident[]) {
    setState(previous => ({ ...previous, incidents: update(previous.incidents) }));
  }

  return {
    ...state,
    speed,
    next,
    updateIncidents,
    toggle: () => setState(previous => ({ ...previous, active: true, playing: !previous.playing })),
    reset: (active: boolean) => setState({ ...initialReplay, active }),
    setSpeed,
    setOutage: (outage: boolean) => setState(previous => ({ ...previous, outage })),
  };
}
