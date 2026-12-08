'use client';

import { ArrowUpRight, BadgeCheck, ChevronRight, Clock3, FileText, MapPin, ShieldAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { hazards, resources, type Correction, type Fact, type Hazard, type Incident, type Priority, type Resource } from '@/lib/contracts';
import { summarize } from '@/lib/incidents';
import type { T } from '@/lib/i18n';
import { placeFor } from '@/lib/places';

type Action = 'confirm' | 'reject' | 'reopen';

export function Severity({ priority, t }: { priority: Priority; t: T }) {
  return <span className={'severity ' + priority}><span />{t(priority)}</span>;
}

export function incidentTitle(incident: Incident, t: T) {
  const { extraction, priority } = summarize(incident);
  if (extraction.hazard) return t(extraction.hazard);
  return priority === 'critical' ? t('entrapment') : t('insufficientEvidence');
}

function shortId(id: string) {
  return 'INC-' + id.slice(0, 4).toUpperCase();
}

function time(value: string) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
}

function statusLabel(status: Incident['status'], t: T) {
  return t(status === 'review' ? 'needsReview' : status === 'confirmed' ? 'verified' : status);
}

export function IncidentRows({ incidents, t, open }: { incidents: Incident[]; t: T; open: (id: string) => void }) {
  if (!incidents.length) return <div className="empty"><FileText size={26}/><p>{t('queueEmpty')}</p></div>;
  return <div className="incident-list">
    {incidents.map(incident => {
      const summary = summarize(incident);
      return <button type="button" key={incident.id} className="incident-row" onClick={() => open(incident.id)}>
        <span className={'incident-edge ' + summary.priority}/>
        <span className="incident-content">
          <span className="incident-badges">
            <Severity priority={summary.priority} t={t}/>
            <span className="incident-id">{shortId(incident.id)}</span>
          </span>
          <strong className="incident-title">{incidentTitle(incident, t)}</strong>
          <span className="incident-reason">{t(summary.reason)}</span>
          <span className="incident-meta">
            <span><MapPin size={13}/>{summary.extraction.location || t('unknownLocation')}</span>
            <span><FileText size={13}/>{incident.reports.length} {incident.reports.length === 1 ? 'report' : 'reports'}</span>
          </span>
        </span>
        <span className="incident-side">
          <span className="incident-time"><Clock3 size={12}/>{time(summary.primary.receivedAt)}</span>
          {incident.status !== 'new' && <span className={'status-tag ' + incident.status}>{statusLabel(incident.status, t)}</span>}
          <ArrowUpRight size={16} className="incident-arrow"/>
        </span>
      </button>;
    })}
  </div>;
}

const auditLabels = {
  received: 'Report received',
  merged: 'Corroborating report merged',
  confirmed: 'Operator confirmed incident',
  edited: 'Operator corrected facts',
  rejected: 'Operator rejected incident',
  reopened: 'Incident reopened',
  reanalyzed: 'Provisional report reanalyzed with Gemini',
};

export function IncidentDesk({ incident, t, close, act, save, retry }: {
  incident: Incident;
  t: T;
  close: () => void;
  act: (id: string, action: Action) => void;
  save: (id: string, correction: Correction) => void;
  retry?: (id: string, reportId: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sourceId, setSourceId] = useState(incident.reports[0].id);
  const [highlight, setHighlight] = useState<Fact | null>(null);
  const [editing, setEditing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<{ location: string; people: string; injured: string; hazard: Hazard | ''; resource: Resource | '' }>(
    { location: '', people: '', injured: '', hazard: '', resource: '' });
  const summary = summarize(incident);
  const source = incident.reports.find(report => report.id === sourceId) ?? summary.primary;
  const quote = highlight ? source.extraction.evidence[highlight] : null;
  const offset = quote ? source.message.indexOf(quote) : -1;
  const catalogPlace = placeFor(summary.extraction.location);

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => { modal?.close(); };
  }, []);

  function beginEdit() {
    const { location, people, injured, hazard, resource } = summary.extraction;
    setDraft({ location: location ?? '', people: people?.toString() ?? '', injured: injured?.toString() ?? '', hazard: hazard ?? '', resource: resource ?? '' });
    setError('');
    setEditing(true);
  }

  function saveEdit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = {
      location: draft.location.trim() || null,
      people: draft.people === '' ? null : Number(draft.people),
      injured: draft.injured === '' ? null : Number(draft.injured),
      hazard: draft.hazard || null,
      resource: draft.resource || null,
    };
    if (values.people !== null && values.injured !== null && values.injured > values.people) {
      setError('The injured count cannot exceed the number of people affected.');
      return;
    }
    const corrections: Correction = {};
    if (values.location !== summary.extraction.location) corrections.location = values.location;
    if (values.people !== summary.extraction.people) corrections.people = values.people;
    if (values.injured !== summary.extraction.injured) corrections.injured = values.injured;
    if (values.hazard !== summary.extraction.hazard || (summary.flags.includes('criticalDisagreement') && !('hazard' in incident.corrections))) {
      corrections.hazard = values.hazard;
    }
    if (values.resource !== summary.extraction.resource) corrections.resource = values.resource;
    if (Object.keys(corrections).length) save(incident.id, corrections);
    setEditing(false);
  }

  const sourceMode = source.mode === 'gemini' ? 'gemini' : source.mode === 'fallback' ? 'fallbackMode' : 'simulation';

  return <dialog className="incident-dialog" ref={dialog} aria-labelledby="incident-heading" onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="drawer">
      <header className="drawer-header">
        <div>
          <div className="incident-badges"><Severity priority={summary.priority} t={t}/><span className="incident-id">{shortId(incident.id)}</span></div>
          <h2 id="incident-heading">{incidentTitle(incident, t)}</h2>
          <p>{t(summary.reason)}</p>
        </div>
        <button className="icon-button" aria-label={t('close')} onClick={close}><X size={20}/></button>
      </header>
      <div className="drawer-body">
        {incident.status === 'review' && <div className="inline-alert warning"><ShieldAlert size={19}/><div>
          <strong>{t('needsReview')}</strong>
          <p>{summary.flags.map(t).join(' · ') || 'New evidence requires a review.'}</p>
          {summary.conflicts.length > 0 && <p>Source reports disagree on {summary.conflicts.map(t).join(', ')}.</p>}
        </div></div>}
        {incident.status === 'confirmed' && <div className="inline-alert success"><BadgeCheck size={18}/><span>{catalogPlace ? 'Reviewed and location verified' : 'Reviewed. Location remains unplotted.'}</span></div>}
        {incident.status === 'rejected' && <div className="inline-alert warning"><ShieldAlert size={18}/><span>{t('rejected')}</span></div>}
        <section className="desk-section" aria-labelledby="source-title">
          <div className="section-line">
            <h3 id="source-title">{t('sourceReports')}</h3>
            <span className="muted small">{incident.reports.length} {incident.reports.length === 1 ? 'report' : 'reports'}</span>
          </div>
          <div className="source-picker">
            {incident.reports.map((report, index) => <button key={report.id} className="chip" aria-pressed={source.id === report.id}
              onClick={() => { setSourceId(report.id); setHighlight(null); }}>Report {index + 1} · {time(report.receivedAt)}</button>)}
          </div>
          <blockquote className="evidence-quote">
            {offset >= 0 && quote ? <>{source.message.slice(0, offset)}<mark>{quote}</mark>{source.message.slice(offset + quote.length)}</> : source.message}
          </blockquote>
          <div className="evidence-caption">
            <span>{t(sourceMode)}{source.extraction.languages.length ? ' · ' + source.extraction.languages.join(' / ') : ''}</span>
            <span>Confidence {source.extraction.confidence === null ? 'unavailable' : Math.round(source.extraction.confidence * 100) + '%'}</span>
          </div>
          <div className="fact-grid">
            {(['location', 'people', 'injured', 'hazard', 'resource'] as const).map(field => {
              const value = source.extraction[field];
              const display = field === 'hazard' && source.extraction.hazard ? t(source.extraction.hazard) :
                field === 'resource' && source.extraction.resource ? t(source.extraction.resource) : value ?? t('unknown');
              return <button type="button" key={field} className="fact"
                disabled={!source.extraction.evidence[field]} aria-pressed={highlight === field}
                onClick={() => setHighlight(highlight === field ? null : field)}>
                <span>{t(field)}</span><strong>{display}</strong>
              </button>;
            })}
          </div>
          {retry && source.mode === 'fallback' && incident.status !== 'rejected' && incident.reports.length === 1 &&
            <button className="text-button retry-button" disabled={retrying}
              onClick={async () => { setRetrying(true); try { await retry(incident.id, source.id); } finally { setRetrying(false); } }}>
              {t(retrying ? 'analyzing' : 'retry')}
            </button>}
        </section>
        {editing ? <form className="desk-section form-stack" onSubmit={saveEdit}>
          <h3>{t('operator')}</h3>
          <label>{t('location')}<input value={draft.location} maxLength={100} onChange={event => setDraft({ ...draft, location: event.target.value })}/></label>
          <div className="form-columns">
            {(['people', 'injured'] as const).map(field => <label key={field}>{t(field)}
              <input type="number" min="0" max="10000" step="1" value={draft[field]} onChange={event => setDraft({ ...draft, [field]: event.target.value })}/></label>)}
          </div>
          <div className="form-columns">
            <label>{t('hazard')}<select value={draft.hazard} onChange={event => setDraft({ ...draft, hazard: event.target.value as Hazard | '' })}>
              <option value="">{t('unknown')}</option>{hazards.map(item => <option key={item} value={item}>{t(item)}</option>)}
            </select></label>
            <label>{t('resource')}<select value={draft.resource} onChange={event => setDraft({ ...draft, resource: event.target.value as Resource | '' })}>
              <option value="">{t('unknown')}</option>{resources.map(item => <option key={item} value={item}>{t(item)}</option>)}
            </select></label>
          </div>
          {error && <p role="alert" className="form-error">{error}</p>}
          <div className="button-row"><button className="primary" type="submit">{t('save')}</button>
            <button className="secondary" type="button" onClick={() => setEditing(false)}>{t('cancel')}</button></div>
        </form> : Object.keys(incident.corrections).length > 0 && <section className="desk-section">
          <h3>{t('operator')}</h3>
          <div className="fact-grid">
            {(['location', 'people', 'injured', 'hazard', 'resource'] as const).filter(field => field in incident.corrections).map(field => {
              const value = field === 'hazard' && incident.corrections.hazard ? t(incident.corrections.hazard) :
                field === 'resource' && incident.corrections.resource ? t(incident.corrections.resource) : incident.corrections[field] ?? t('unknown');
              return <div className="fact" key={field}><span>{t(field)}</span><strong>{value}</strong></div>;
            })}
          </div>
        </section>}
        {incident.status === 'review' && (summary.extraction.location === null || summary.extraction.people === null) &&
          <section className="desk-section">
            <h3>Suggested clarification</h3>
            <p className="small muted">{t(summary.extraction.location === null ? 'askLocation' : 'askCount')}</p>
          </section>}
        <section className="desk-section">
          <h3>{t('suggestions')}</h3>
          <div className="source-picker">{summary.resources.map(resource => <span className="chip" key={resource}>{t(resource)}</span>)}</div>
          <p className="muted small">{summary.resources.length ? t('neverDispatch') : 'No suggestions supported for this incident.'}</p>
        </section>
        <section className="desk-section">
          <h3>{t('timeline')}</h3>
          <ol className="audit-list">{incident.audit.map(item => <li key={item.id}><ChevronRight size={15}/>{auditLabels[item.kind]}<time>{time(item.at)}</time></li>)}</ol>
        </section>
      </div>
      {!editing && <footer className="drawer-footer">
        {incident.status === 'rejected' ? <button className="secondary" onClick={() => act(incident.id, 'reopen')}>{t('reopen')}</button> :
          <><button className="primary" onClick={() => act(incident.id, 'confirm')} disabled={incident.status === 'confirmed'}>{t('confirm')}</button>
            <button className="secondary" onClick={beginEdit}>{t('edit')}</button>
            <button className="danger" onClick={() => act(incident.id, 'reject')}>{t('reject')}</button></>}
      </footer>}
    </div>
  </dialog>;
}
