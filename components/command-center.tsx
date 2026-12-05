'use client';

import {
  Activity, AlertTriangle, ArrowDownUp, ArrowRight, Beaker, CircleDot, ClipboardCheck, GitMerge,
  Globe2, LayoutDashboard, MapPin, Menu, PackageOpen, Plus, Search, ShieldCheck, X,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createReport } from '@/agents/triage';
import { briefing, replay, replayDate } from '@/datasets/replay';
import { priorities, type Correction, type Incident, type Priority, type Report, type Resource } from '@/lib/contracts';
import { translate, type Locale, type T } from '@/lib/i18n';
import { addReports, applyReanalysis, review, summarize, verifiedMarkers } from '@/lib/incidents';
import { readWorkspace, saveWorkspace } from '@/lib/storage';
import { IncidentDesk, IncidentRows } from './incident-desk';
import { Intake } from './intake';
import { IncidentMap } from './incident-map';
import { ReplayPanel, ResourcePanel, TrustPanel } from './mission-panels';

const navigation = [
  { key: 'command', icon: LayoutDashboard },
  { key: 'intake', icon: Plus },
  { key: 'review', icon: ClipboardCheck },
  { key: 'map', icon: MapPin },
  { key: 'resources', icon: PackageOpen },
  { key: 'trust', icon: Beaker },
  { key: 'simulate', icon: Activity },
] as const;
type View = typeof navigation[number]['key'];
const descriptions: Record<Exclude<View, 'command'>, string> = {
  intake: 'Add single, bulk, or voice-transcribed reports.',
  review: 'Inspect uncertain facts and preserve an operator audit trail.',
  map: 'Locate incidents after an operator verifies the location.',
  resources: 'Review response suggestions and available capacity.',
  trust: 'Inspect measured triage and extraction performance.',
  simulate: 'Replay a synthetic disaster to practice the operator workflow.',
};
const defaultInventory: Record<Resource, number> = { boat: 1, ambulance: 2, rescue: 2, water: 3, shelter: 2, utilities: 1 };

function seedBriefing() {
  const reports = briefing.map(item => createReport(item.text, 'simulation', undefined, replayDate + item.at + ':00+05:30'));
  const incidents = addReports([], reports);
  return incidents.map(incident => incident.reports[0].id === reports[4].id || incident.reports[0].id === reports[6].id
    ? review(incident, { type: 'confirm' }, incident.reports[0].receivedAt) : incident);
}

function Stats({ items }: { items: { label: string; value: number; icon: LucideIcon; detail: string; shade: string }[] }) {
  return <div className="stats">
    {items.map(({ label, value, icon: Icon, detail, shade }) => <div className="stat" key={label}>
      <div className={'stat-icon ' + shade}><Icon size={19} strokeWidth={1.8}/></div>
      <div><p>{label}</p><strong>{value}</strong><small>{detail}</small></div>
    </div>)}
  </div>;
}

function Dashboard({ incidents, t, open, navigate, live, simulation }: {
  incidents: Incident[];
  t: T;
  open: (id: string) => void;
  navigate: (view: View) => void;
  live: boolean | null;
  simulation: boolean;
}) {
  const [level, setLevel] = useState<Priority | 'all'>('all');
  const [query, setQuery] = useState('');
  const [latestFirst, setLatestFirst] = useState(false);
  const active = incidents.filter(incident => incident.status !== 'rejected');
  const count = Object.fromEntries(priorities.map(priority => [priority, active.filter(incident => summarize(incident).priority === priority).length])) as Record<Priority, number>;
  const reviewCount = active.filter(incident => incident.status === 'review').length;
  const totalReports = incidents.reduce((total, incident) => total + incident.reports.length, 0);
  const text = query.trim().toLocaleLowerCase();
  const found = active.filter(incident => {
    const data = summarize(incident);
    return (level === 'all' || data.priority === level) &&
      (!text || [data.extraction.location, t(data.reason), incident.id, ...incident.reports.map(report => report.message)]
        .some(value => value?.toLocaleLowerCase().includes(text)));
  });
  if (latestFirst) found.sort((left, right) => right.reports.at(-1)!.receivedAt.localeCompare(left.reports.at(-1)!.receivedAt));

  return <>
    <Stats items={[
      { label: t('reports'), value: totalReports, detail: active.length + ' active incidents', icon: Activity, shade: 'mint' },
      { label: t('criticalIncidents'), value: count.critical, detail: 'Immediate attention', icon: AlertTriangle, shade: 'coral' },
      { label: t('needsReview'), value: reviewCount, detail: 'Awaiting an operator', icon: ClipboardCheck, shade: 'amber' },
      { label: t('merged'), value: totalReports - incidents.length, detail: 'Sources preserved', icon: GitMerge, shade: 'blue' },
    ]}/>
    <div className="overview-grid">
      <section className="panel queue-panel">
        <div className="panel-heading queue-heading"><div><h2>{t('incidentQueue')}</h2><p>{active.length} active {active.length === 1 ? 'incident' : 'incidents'}</p></div>
          <button className="secondary sort" type="button" aria-pressed={latestFirst} onClick={() => setLatestFirst(!latestFirst)}>
            <ArrowDownUp size={15}/>{latestFirst ? 'Newest first' : 'Priority first'}
          </button>
        </div>
        <div className="queue-controls">
          <div className="queue-filter" aria-label="Filter by priority">
            {(['all', ...priorities] as const).map(priority =>
              <button key={priority} type="button" className="chip" aria-pressed={level === priority} onClick={() => setLevel(priority)}>
                {priority === 'all' ? 'All' : t(priority)}
              </button>)}
          </div>
          <label className="queue-search"><Search size={16}/><span className="sr-only">{t('search')}</span>
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('search')}/>
          </label>
        </div>
        <IncidentRows incidents={found} t={t} open={open}/>
      </section>
      <aside className="dashboard-rail">
        <section className="panel rail-panel">
          <div className="section-line"><h2>{t('priorityMix')}</h2><CircleDot size={17} className="quiet"/></div>
          <div className="distribution-track" aria-hidden="true">
            {priorities.filter(priority => count[priority]).map(priority => <span key={priority} className={priority} style={{ flexGrow: count[priority] }}/>)}
          </div>
          <ul className="priority-table">
            {priorities.map(priority => <li key={priority}><span className={'priority-dot ' + priority}/><span>{t(priority)}</span><strong>{count[priority]}</strong></li>)}
          </ul>
        </section>
        <section className="panel rail-panel">
          <div className="section-line"><h2>{t('overview')}</h2><ShieldCheck size={17} className="quiet"/></div>
          <div className="ops-list">
            <div><span>Analysis engine</span><strong>{simulation ? 'Replay' : live === null ? 'Checking' : live ? 'Gemini configured' : 'Fallback ready'}</strong></div>
            <div><span>Verified map locations</span><strong>{verifiedMarkers(incidents).length}</strong></div>
            <div><span>Operator review</span><strong>{reviewCount} pending</strong></div>
          </div>
          <button className="text-button" onClick={() => navigate('review')}>{t('review')} <ArrowRight size={15}/></button>
        </section>
        <section className="panel replay-card">
          <div className="section-line"><div className="panel-icon"><Activity size={19}/></div><span className="replay-spark" aria-hidden="true"/></div>
          <h2>{t('simulate')}</h2><p>Run a Haldia cyclone replay and triage reports as they arrive.</p>
          <button className="secondary" onClick={() => navigate('simulate')}>Open replay <ArrowRight size={15}/></button>
        </section>
      </aside>
    </div>
  </>;
}

export function CommandCenter() {
  const [view, setView] = useState<View>('command');
  const [locale, setLocale] = useState<Locale>('en');
  const [base, setBase] = useState<Incident[]>([]);
  const [replayIncidents, setReplayIncidents] = useState<Incident[]>([]);
  const [inventory, setInventory] = useState(defaultInventory);
  const [hydrated, setHydrated] = useState(false);
  const [live, setLive] = useState<boolean | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [reviewFilter, setReviewFilter] = useState<'review' | 'confirmed' | 'rejected'>('review');
  const [simulation, setSimulation] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [forceOutage, setForceOutage] = useState(false);
  const t = translate(locale);
  const visible = simulation ? replayIncidents : base;
  const setIncidents = simulation ? setReplayIncidents : setBase;
  const incidents = useMemo(() => visible.map(incident => ({ incident, summary: summarize(incident) }))
    .sort((left, right) => priorities.indexOf(left.summary.priority) - priorities.indexOf(right.summary.priority) ||
      left.summary.primary.receivedAt.localeCompare(right.summary.primary.receivedAt)).map(item => item.incident), [visible]);
  const pending = incidents.filter(incident => incident.status === 'review').length;
  const incident = incidents.find(item => item.id === selected);

  useEffect(() => {
    let cancelled = false;
    void readWorkspace().catch(() => null).then(data => {
      if (cancelled) return;
      setBase(data?.incidents ?? seedBriefing());
      if (data) { setLocale(data.locale); setInventory(data.inventory); }
      setHydrated(true);
    });
    const controller = new AbortController();
    void fetch('/api/health', { signal: controller.signal }).then(response => response.json())
      .then(data => { if (!cancelled) setLive(data.liveConfigured === true); }).catch(() => { if (!cancelled) setLive(false); });
    return () => { cancelled = true; controller.abort(); };
  }, []);

  useEffect(() => {
    if (hydrated) void saveWorkspace({ schema: 1, incidents: base, locale, inventory }).catch(() => {});
  }, [base, inventory, locale, hydrated]);

  useEffect(() => { document.documentElement.lang = locale; }, [locale]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 6500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function navigate(next: View) {
    setView(next);
    setSelected(null);
    setMobileNav(false);
    window.scrollTo({ top: 0 });
  }

  const nextReplay = useCallback(() => {
    const entry = replay[index];
    if (!entry) { setPlaying(false); return; }
    const report = createReport(entry.text, forceOutage || entry.outage ? 'fallback' : 'simulation', undefined, replayDate + entry.at + ':00+05:30');
    setSimulation(true);
    setReplayIncidents(previous => addReports(previous, [report]));
    setIndex(index + 1);
    if (index + 1 >= replay.length) setPlaying(false);
  }, [forceOutage, index]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(nextReplay, 2600 / speed);
    return () => window.clearTimeout(timer);
  }, [nextReplay, playing, speed]);

  function resetReplay(leave = false) {
    setPlaying(false);
    setIndex(0);
    setReplayIncidents([]);
    setForceOutage(false);
    setSimulation(!leave);
    setSelected(null);
  }

  function receive(reports: Report[], message: string) {
    setIncidents(previous => addReports(previous, reports));
    setNotice(message);
    navigate('command');
  }

  function onReview(id: string, type: 'confirm' | 'reject' | 'reopen') {
    setIncidents(previous => previous.map(item => item.id === id ? review(item, { type }) : item));
    setNotice(type === 'confirm' ? 'Incident review recorded.' : type === 'reject' ? 'Incident rejected and removed from the action queue.' : 'Incident returned to verification.');
  }

  function onCorrection(id: string, values: Correction) {
    setIncidents(previous => previous.map(item => item.id === id ? review(item, { type: 'edit', values }) : item));
    setNotice('Corrections saved. Confirm the incident to complete review.');
  }

  async function retryAnalysis(incidentId: string, reportId: string) {
    const report = base.find(item => item.id === incidentId)?.reports.find(item => item.id === reportId);
    if (!report) return;
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST', signal: AbortSignal.timeout(22000),
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [report.message] }),
      });
      const data = await response.json() as { reports?: Report[] };
      const result = data.reports?.[0];
      if (!response.ok || result?.mode !== 'gemini') throw new Error('Gemini unavailable');
      setBase(previous => previous.map(item => item.id === incidentId ? applyReanalysis(item, report, result) : item));
      setNotice('Gemini analysis was added for operator review.');
    } catch {
      setNotice('Gemini is still unavailable. The provisional report was retained.');
    }
  }

  return <div className="app-shell">
    <a href="#main" className="skip-link">Skip to content</a>
    <aside className={'sidebar' + (mobileNav ? ' nav-open' : '')} aria-label="Workspace navigation">
      <button className="brand" onClick={() => navigate('command')}>
        <span className="brand-mark"><Activity size={25} strokeWidth={2.4}/></span><span><strong>Crisis<span>Sense</span></strong><small>Triage command center</small></span>
      </button>
      <nav>
        {navigation.map(({ key, icon: Icon }, position) => <div key={key}>
          {(position === 0 || position === 5) && <p className="nav-group">{t(position === 0 ? 'operations' : 'analysis')}</p>}
          <button aria-current={view === key ? 'page' : undefined} className={'nav-item' + (view === key ? ' selected' : '')} onClick={() => navigate(key)}>
            <Icon size={18} strokeWidth={1.75}/><span>{t(key)}</span>{key === 'review' && pending > 0 && <span className="nav-count">{pending}</span>}
          </button>
        </div>)}
      </nav>
      <div className="nav-bottom"><div className="nav-avatar"><ShieldCheck size={17}/></div><div><strong>Control room</strong><small>{t('demo')}</small></div></div>
    </aside>
    {mobileNav && <button type="button" className="nav-overlay" aria-label="Close navigation" onClick={() => setMobileNav(false)}/>}
    <div className="main-shell">
      <header className="topbar">
        <div className="topbar-label">
          <button className="icon-button hamburger" aria-label={mobileNav ? 'Close workspace navigation' : 'Open workspace navigation'}
            aria-expanded={mobileNav} onClick={() => setMobileNav(!mobileNav)}>{mobileNav ? <X size={20}/> : <Menu size={20}/>}</button>
          <span className="topbar-brand-mobile">CrisisSense</span><span className="topbar-section">Workspace</span><span className="breadcrumb-separator">/</span><strong>{t(view)}</strong>
        </div>
        <div className="topbar-actions">
          <span className="mode-pill"><span/>{simulation ? 'Replay session' : 'Synthetic data only'}</span>
          <label className="language"><Globe2 size={17}/><span className="sr-only">Interface language</span>
            <select aria-label="Interface language" value={locale} onChange={event => setLocale(event.target.value as Locale)}>
              <option value="en">English</option><option value="hi">हिन्दी</option><option value="bn">বাংলা</option>
            </select>
          </label>
        </div>
      </header>
      <main id="main" className="main-content">
        <div className="prototype-notice"><ShieldCheck size={15}/><span>{t('disclaimer')}</span></div>
        <div className="page-heading">
          <div><h1>{t(view)}</h1><p>{view === 'command' ? t('commandDescription') : descriptions[view]}</p></div>
          {view === 'command' && <div className="button-row">
            <button className="secondary" onClick={() => navigate('simulate')}><Activity size={17}/>{t('simulate')}</button>
            <button className="primary" onClick={() => navigate('intake')} disabled={!hydrated}><Plus size={19}/>{t('intake')}</button>
          </div>}
        </div>
        {view === 'command' && <Dashboard incidents={incidents} t={t} open={setSelected} navigate={navigate} live={live} simulation={simulation}/>}
        {view === 'intake' && <Intake t={t} locale={locale} complete={receive}/>}
        {view === 'review' && <section className="panel queue-panel verification-panel">
          <div className="panel-heading"><div className="panel-icon"><ClipboardCheck size={20}/></div><div><h2>{t('review')}</h2><p>{pending} pending operator review</p></div></div>
          <div className="queue-controls queue-filter">
            {(['review', 'confirmed', 'rejected'] as const).map(status => <button className="chip" key={status}
              aria-pressed={status === reviewFilter} onClick={() => setReviewFilter(status)}>{t(status === 'review' ? 'needsReview' : status === 'confirmed' ? 'verified' : 'rejected')}</button>)}
          </div>
          <IncidentRows incidents={incidents.filter(item => item.status === reviewFilter)} t={t} open={setSelected}/>
        </section>}
        {view === 'map' && <IncidentMap incidents={incidents} t={t} open={setSelected}/>}
        {view === 'resources' && <ResourcePanel t={t} incidents={incidents} inventory={inventory}
          setInventory={(item, value) => setInventory(previous => ({ ...previous, [item]: value }))} open={setSelected}/>}
        {view === 'trust' && <TrustPanel t={t}/>}
        {view === 'simulate' && <ReplayPanel active={simulation} index={index} playing={playing} speed={speed} outage={forceOutage} t={t}
          controls={{
            toggle() { setSimulation(true); setPlaying(!playing); },
            next: nextReplay, reset: () => resetReplay(), leave: () => resetReplay(true), goQueue: () => navigate('command'),
            speed: setSpeed, outage: setForceOutage,
          }}/>}
        <footer className="footer-note"><span>CrisisSense</span><span>{t('decisionSupport')}</span></footer>
      </main>
    </div>
    {incident && <IncidentDesk key={incident.id} incident={incident} t={t} close={() => setSelected(null)} act={onReview} save={onCorrection}
      retry={!simulation && live ? retryAnalysis : undefined}/>}
    <div role="status" className={notice ? 'toast' : 'sr-only'}>{notice}</div>
  </div>;
}
