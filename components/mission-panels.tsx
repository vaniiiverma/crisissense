'use client';

import { Activity, ArrowDown, ArrowUpRight, Beaker, CircleGauge, FastForward, LockKeyhole, PackageOpen, Pause, Play, Radio, RotateCcw, Timer, Waves } from 'lucide-react';
import { useState } from 'react';
import { replay } from '@/datasets/replay';
import fallbackResult from '@/datasets/fallback-results.json';
import geminiResult from '@/datasets/gemini-results.json';
import { resources, type Incident, type Resource } from '@/lib/contracts';
import type { Evaluation } from '@/lib/evaluation-types';
import type { T } from '@/lib/i18n';
import { summarize } from '@/lib/incidents';
import { incidentTitle, Severity } from './incident-desk';

const evaluations = { gemini: geminiResult as Evaluation | null, fallback: fallbackResult as Evaluation | null };

function percent(value: number | null) {
  return value === null ? '—' : (100 * value).toFixed(value === 1 || value === 0 ? 0 : 1) + '%';
}

export function TrustPanel({ t }: { t: T }) {
  const [mode, setMode] = useState<'gemini' | 'fallback'>(evaluations.gemini ? 'gemini' : 'fallback');
  const result = evaluations[mode];
  return <div className="vertical-panels">
    <section className="panel mission-panel">
      <div className="panel-heading"><div className="panel-icon"><Beaker size={20}/></div><div>
        <h2>{t('trust')}</h2><p>Reproducible results against labeled synthetic reports.</p>
      </div></div>
      <div className="segmented">
        <button aria-pressed={mode === 'fallback'} onClick={() => setMode('fallback')}>{t('fallbackMode')}</button>
        <button aria-pressed={mode === 'gemini'} onClick={() => setMode('gemini')}>{t('gemini')}</button>
      </div>
      {result ? <>
        <div className="trust-metrics">
          <div><span>Critical recall</span><strong>{percent(result.criticalRecall)}</strong><small>{result.criticalCases} labeled critical cases</small></div>
          <div><span>Field accuracy</span><strong>{percent(result.fieldAccuracy)}</strong><small>Across expected fields and nulls</small></div>
          <div><span>Unsupported claims</span><strong>{percent(result.unsupportedRate)}</strong><small>{result.unsupportedCount} of {result.emittedFacts} emitted fields</small></div>
          <div><span>Known field coverage</span><strong>{percent(result.knownFieldCoverage)}</strong><small>How often expected facts were returned</small></div>
        </div>
        <div className="trust-meta">
          <span>{result.cases} cases</span><span>{result.provider}</span><span>Prompt {result.promptVersion}</span>
          <span>Macro F1 {percent(result.macroF1)}</span><span>Median {result.medianMs.toFixed(2)} ms</span>
          <span>{result.pipelineFailures} pipeline failures</span><span>{result.measuredAt.slice(0, 10)} UTC</span>
        </div>
        <p className="small muted">Unsupported claims compare emitted facts with the labels. These results apply to this dataset and mode.</p>
      </> : <div className="empty"><Beaker size={24}/><p>No measured {mode === 'gemini' ? 'Gemini' : 'fallback'} result is available.</p><p>Run the evaluation with the selected engine to populate this panel.</p></div>}
    </section>
    {!!result?.groups.length && <section className="panel mission-panel">
      <div className="panel-heading"><div className="panel-icon"><CircleGauge size={20}/></div><div><h2>Accuracy by fixture group</h2><p>Priority and field results for each language group.</p></div></div>
      <div className="table-scroll"><table><thead><tr><th>Group</th><th>Cases</th><th>Priority</th><th>Fields</th></tr></thead>
        <tbody>{result.groups.map(group => <tr key={group.group}><th>{group.group}</th><td>{group.cases}</td><td>{percent(group.priorityAccuracy)}</td><td>{percent(group.fieldAccuracy)}</td></tr>)}</tbody></table></div>
    </section>}
  </div>;
}

export function ResourcePanel({ t, incidents, inventory, setInventory, open }: {
  t: T;
  incidents: Incident[];
  inventory: Record<Resource, number>;
  setInventory: (resource: Resource, quantity: number) => void;
  open: (id: string) => void;
}) {
  const rows = incidents.filter(incident => incident.status !== 'rejected')
    .map(incident => ({ incident, data: summarize(incident) })).filter(row => row.data.resources.length);
  const available = { ...inventory };
  return <div className="workspace-grid">
    <section className="panel mission-panel">
      <div className="panel-heading"><div className="panel-icon"><PackageOpen size={20}/></div><div><h2>{t('suggestions')}</h2><p>{t('neverDispatch')}</p></div></div>
      {!rows.length && <div className="empty"><PackageOpen size={26}/><p>No active incidents with resource suggestions.</p></div>}
      <ol className="resource-list">{rows.map(({ incident, data }) => <li key={incident.id}>
        <div className="section-line"><button className="text-button" onClick={() => open(incident.id)}>{incidentTitle(incident, t)} <ArrowUpRight size={14}/></button><Severity t={t} priority={data.priority}/></div>
        <p className="muted small">{data.extraction.location ?? t('unknownLocation')}</p>
        <div className="source-picker">{data.resources.map(resource => {
          const hasStock = available[resource] > 0;
          if (hasStock) available[resource] -= 1;
          return <span className={'chip ' + (hasStock ? 'supply-ok' : 'supply-short')} key={resource}>{t(resource)} · {hasStock ? 'available' : 'shortage'}</span>;
        })}</div>
      </li>)}</ol>
    </section>
    <section className="panel side-guide">
      <h2>Simulated inventory</h2><p>Plan one suggested unit per incident and resource type. Update available capacity to see shortages.</p>
      <div className="inventory">
        {resources.map(resource => <label key={resource}>
          <span>{t(resource)}</span><input type="number" aria-label={t(resource)} value={inventory[resource]} min="0" max="99"
            onChange={event => setInventory(resource, Math.max(0, Math.min(99, Math.trunc(Number(event.target.value) || 0))))}/>
        </label>)}
      </div>
    </section>
  </div>;
}

export function ReplayPanel({ active, index, playing, speed, outage, t, controls }: {
  active: boolean;
  index: number;
  playing: boolean;
  speed: number;
  outage: boolean;
  t: T;
  controls: { toggle(): void; next(): void; reset(): void; leave(): void; goQueue(): void; speed(value: number): void; outage(value: boolean): void };
}) {
  const items = replay.slice(0, index);
  return <div className="workspace-grid">
    <section className="panel replay-panel">
      <div className="replay-hero">
        <div className="replay-art" aria-hidden="true"><span/><span/><span/><Waves size={100} strokeWidth={0.7}/></div>
        <span className="panel-icon"><Radio size={21}/></span>
        <h2>Operation Haldia</h2>
        <p>A cyclone-night replay of multilingual reports, duplicate incidents, unclear locations, and a simulated analysis outage.</p>
        <div className="button-row wrap">
          <button className="primary" onClick={controls.toggle} disabled={active && index >= replay.length}>
            {playing ? <Pause size={17}/> : <Play size={17}/>} {t(playing ? 'pause' : 'play')}
          </button>
          <button className="secondary" onClick={controls.next} disabled={playing || index >= replay.length}><FastForward size={16}/> {t('next')}</button>
          <button className="secondary" onClick={controls.reset} disabled={!active}><RotateCcw size={15}/> {t('reset')}</button>
        </div>
      </div>
      <div className="replay-body">
        <div className="section-line"><h3>Replay timeline</h3><span className="muted small">{index} / {replay.length} reports</span></div>
        {!items.length && <p className="muted">The first report arrives when you start the replay.</p>}
        <ol className="replay-log">{items.map((item, index) => <li key={item.at}>
          <time><Timer size={14}/>{item.at} IST</time><span>{item.text}</span>{item.outage && <em>Outage</em>}<small>#{index + 1}</small>
        </li>)}</ol>
      </div>
    </section>
    <aside className="panel side-guide">
      <div className="panel-icon"><Activity size={20}/></div><h2>Replay controls</h2>
      <label className="stack-label">Replay speed <select value={speed} onChange={event => controls.speed(Number(event.target.value))}>
        <option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
      </select></label>
      <label className="toggle-line"><input type="checkbox" checked={outage} onChange={event => controls.outage(event.target.checked)}/>
        <span>Force analysis outage</span></label>
      <p className="small muted">Replay runs locally on synthetic reports. Its outages exercise the rules-based fallback without consuming API quota.</p>
      <button className="secondary wide" onClick={controls.goQueue} disabled={!active}><ArrowDown size={16}/> {t('openQueue')}</button>
      <button className="text-button wide" onClick={controls.leave} disabled={!active}>{t('return')}</button>
      <span className="small muted inline-label"><LockKeyhole size={13}/> Replay and briefing are isolated.</span>
    </aside>
  </div>;
}
