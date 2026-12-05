'use client';

import { AudioLines, FileText, LoaderCircle, MessageSquarePlus, Shield, Square, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createReport } from '@/agents/triage';
import { replay } from '@/datasets/replay';
import { intakeSchema, type Report } from '@/lib/contracts';
import type { Locale, T } from '@/lib/i18n';
import { maskPersonalData } from '@/lib/privacy';

interface SpeechInstance {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function voiceRecognition() {
  const browser = window as unknown as { SpeechRecognition?: new () => SpeechInstance; webkitSpeechRecognition?: new () => SpeechInstance };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function Intake({ t, locale, complete }: { t: T; locale: Locale; complete: (reports: Report[], message: string) => void }) {
  const [bulk, setBulk] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const speech = useRef<SpeechInstance | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    setVoiceSupported(!!voiceRecognition());
    return () => { speech.current?.abort(); request.current?.abort(); };
  }, []);

  function useVoice() {
    if (listening) { speech.current?.stop(); return; }
    const Constructor = voiceRecognition();
    if (!Constructor) return;
    const instance = new Constructor();
    speech.current = instance;
    instance.lang = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN' }[locale];
    instance.interimResults = false;
    instance.onresult = event => {
      const transcript = Array.from(event.results, result => result[0].transcript).join(' ');
      setInput(previous => [previous, transcript].filter(Boolean).join(bulk ? '\n' : ' '));
    };
    instance.onerror = () => { setListening(false); setError('Voice input was unavailable or microphone access was denied. You can still type the report.'); };
    instance.onend = () => setListening(false);
    try { instance.start(); setListening(true); setError(''); } catch { setError('The microphone could not be started.'); }
  }

  async function analyze(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    setError('');
    const messages = (bulk ? input.split(/\r?\n/) : [input]).map(maskPersonalData).filter(Boolean);
    if (!intakeSchema.safeParse({ messages }).success || new TextEncoder().encode(JSON.stringify({ messages })).byteLength > 24000) {
      setError('Enter 1–12 reports of 2–1600 characters within the batch size limit.');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      let reports: Report[];
      let message: string;
      try {
        const response = await fetch('/api/analyze', {
          method: 'POST', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(23000)]),
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages }),
        });
        if (response.status >= 500) throw new Error('Analysis service unavailable');
        const data = await response.json() as { reports?: Report[]; error?: string };
        if (!response.ok || !data.reports) { setError(data.error ?? 'The reports could not be accepted.'); return; }
        reports = data.reports;
        message = reports.some(report => report.mode === 'fallback')
          ? 'Reports queued. Provisional results are marked for review.'
          : 'Gemini analysis complete. Reports added to the queue.';
      } catch {
        if (controller.signal.aborted) return;
        reports = messages.map(text => createReport(text, 'fallback'));
        message = 'Connection unavailable. Reports retained with provisional triage.';
      }
      complete(reports, message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <div className="workspace-grid">
    <section className="panel intake-panel">
      <div className="panel-heading"><div className="panel-icon"><MessageSquarePlus size={20}/></div><div>
        <h2>{t('intake')}</h2><p>Analyze distress messages and add them to the priority queue.</p>
      </div></div>
      <form className="form-stack intake-form" onSubmit={analyze}>
        <div className="segmented" aria-label="Intake mode">
          <button aria-pressed={!bulk} type="button" onClick={() => setBulk(false)}><FileText size={15}/>{t('single')}</button>
          <button aria-pressed={bulk} type="button" onClick={() => setBulk(true)}><Upload size={15}/>{t('bulk')}</button>
        </div>
        <label htmlFor="report-text">Citizen message{bulk ? 's' : ''}</label>
        <textarea id="report-text" value={input} maxLength={bulk ? 19211 : 1600} onChange={event => setInput(event.target.value)}
          rows={9} aria-describedby="intake-hint" placeholder={bulk ? 'Enter one report per line…' : 'Paste or dictate a distress report…'}/>
        <div className="section-line small muted" id="intake-hint">
          <span>{bulk ? 'One report per line · up to 12 reports' : 'English, Hindi, Bengali, or code-switched'}</span>
          <span>{bulk ? input.split(/\r?\n/).filter(line => line.trim()).length + ' lines' : input.length + ' / 1600'}</span>
        </div>
        <div className="button-row wrap">
          <button className="secondary" type="button" onClick={() => setInput(bulk ? replay.slice(0, 3).map(entry => entry.text).join('\n') : replay[0].text)}>Use sample</button>
          <button className="secondary" type="button" onClick={useVoice} disabled={!voiceSupported} title={!voiceSupported ? 'Speech recognition is unavailable in this browser.' : undefined}>
            {listening ? <Square size={14}/> : <AudioLines size={16}/>} {listening ? t('stop') : t('voice')}
          </button>
          <button className="primary move-right" type="submit" disabled={busy || !input.trim() || listening}>
            {busy ? <LoaderCircle size={16} className="spin"/> : <MessageSquarePlus size={16}/>} {t(busy ? 'analyzing' : 'submit')}
          </button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </section>
    <aside className="panel side-guide">
      <div className="panel-icon"><Shield size={20}/></div>
      <h2>Privacy at intake</h2>
      <p>{t('syntheticOnly')}</p>
      <ol className="guide-steps">
        <li>Recognizable identifiers are masked before analysis.</li>
        <li>Each extracted fact needs a matching source phrase.</li>
        <li>Uncertain and provisional reports are queued for verification.</li>
      </ol>
      {voiceSupported && <p className="small muted">Voice input uses your browser’s speech recognition service. Review and edit the transcript before analysis.</p>}
    </aside>
  </div>;
}
