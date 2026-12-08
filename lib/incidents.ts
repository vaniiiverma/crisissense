import { priorities, type AuditEvent, type Correction, type Incident, type Report } from './contracts';
import { normalizeLocation, placeFor } from './places';
import { planResources, prioritize } from '@/agents/triage';
import { maskPersonalData } from './privacy';

const sharedScene = [
  /\b(?:rooftop|roof|terrace|chhat|chaad)\b|छत|ছাদ/iu,
  /\b(?:ground floor|basement|niche ka floor)\b|नीचे की मंज़िल|নিচতলা/iu,
  /\b(?:platform|railway platform)\b|प्लेटफॉर्म|প্ল্যাটফর্ম/iu,
];

function locationKey(location: string | null) {
  return location ? placeFor(location)?.id ?? normalizeLocation(location) : null;
}

export function likelyDuplicate(left: Report, right: Report) {
  const location = locationKey(left.extraction.location);
  if (!location || location !== locationKey(right.extraction.location) ||
      !left.extraction.hazard || left.extraction.hazard !== right.extraction.hazard ||
      left.flags.includes('suspicious') || right.flags.includes('suspicious')) return false;
  const minutes = Math.abs(Date.parse(left.receivedAt) - Date.parse(right.receivedAt)) / 60000;
  if (!Number.isFinite(minutes) || minutes > 60) return false;
  if (left.message.toLowerCase() === right.message.toLowerCase()) return true;
  const samePeople = left.extraction.people !== null && left.extraction.people === right.extraction.people;
  return samePeople && sharedScene.some(scene => scene.test(left.message) && scene.test(right.message));
}

function event(kind: AuditEvent['kind'], at: string, reportId?: string): AuditEvent {
  return { id: crypto.randomUUID(), at, kind, reportId };
}

export function addReports(initial: Incident[], reports: Report[]) {
  const incidents = [...initial];
  for (const report of reports) {
    if (incidents.some(item => item.reports.some(existing => existing.id === report.id))) continue;
    const matches = incidents.map((item, index) => ({ item, index })).filter(({ item }) =>
      item.status !== 'rejected' &&
      (!('location' in item.corrections) || locationKey(item.corrections.location ?? null) === locationKey(report.extraction.location)) &&
      (!('hazard' in item.corrections) || item.corrections.hazard === report.extraction.hazard) &&
      item.reports.every(previous => likelyDuplicate(previous, report)));
    if (matches.length !== 1) {
      incidents.push({
        id: report.id, reports: [report], status: report.flags.length ? 'review' : 'new',
        corrections: {}, placeId: null, audit: [event('received', report.receivedAt, report.id)],
      });
      continue;
    }
    const { item, index } = matches[0];
    incidents[index] = {
      ...item, reports: [...item.reports, report], status: 'review',
      audit: [...item.audit, event('merged', report.receivedAt, report.id)],
    };
  }
  return incidents;
}

export function summarize(incident: Incident) {
  const ordered = [...incident.reports].sort((left, right) =>
    priorities.indexOf(left.priority) - priorities.indexOf(right.priority) || left.receivedAt.localeCompare(right.receivedAt));
  const primary = ordered[0];
  const extraction = { ...primary.extraction };
  const conflicts: Array<'people' | 'injured'> = [];
  for (const field of ['people', 'injured'] as const) {
    const values = [...new Set(incident.reports.map(report => report.extraction[field]).filter(n => n !== null))];
    if (values.length > 1) conflicts.push(field);
    extraction[field] = values.length === 1 ? values[0] : null;
  }
  Object.assign(extraction, incident.corrections);
  const editedScore = prioritize(extraction);
  const score = 'hazard' in incident.corrections ||
    priorities.indexOf(editedScore.priority) < priorities.indexOf(primary.priority) ? editedScore : primary;
  return {
    primary, extraction, conflicts, priority: score.priority, reason: score.reason,
    resources: planResources(extraction, score.priority),
    flags: [...new Set(incident.reports.flatMap(report => report.flags))],
  };
}

type ReviewAction = { type: 'confirm' | 'reject' | 'reopen' } | { type: 'edit'; values: Correction };

export function review(incident: Incident, action: ReviewAction, at = new Date().toISOString()): Incident {
  if (action.type === 'edit') {
    const corrections = { ...incident.corrections, ...action.values };
    if (typeof corrections.location === 'string') corrections.location = maskPersonalData(corrections.location).slice(0, 100) || null;
    for (const field of ['people', 'injured'] as const) {
      const value = corrections[field];
      if (value !== undefined && value !== null && (!Number.isInteger(value) || value > 10000 || value < 0)) return incident;
    }
    return { ...incident, corrections, status: 'review', placeId: null, audit: [...incident.audit, event('edited', at)] };
  }
  if (action.type === 'confirm') {
    const placeId = placeFor(summarize(incident).extraction.location)?.id ?? null;
    return { ...incident, status: 'confirmed', placeId, audit: [...incident.audit, event('confirmed', at)] };
  }
  const status = action.type === 'reject' ? 'rejected' : 'review';
  return { ...incident, status, placeId: null, audit: [...incident.audit, event(action.type === 'reject' ? 'rejected' : 'reopened', at)] };
}

export function verifiedMarkers(incidents: Incident[]) {
  return incidents.flatMap(incident => {
    if (incident.status !== 'confirmed') return [];
    const { extraction, priority } = summarize(incident);
    const place = placeFor(extraction.location);
    return place && place.id === incident.placeId ? [{ incidentId: incident.id, place, priority }] : [];
  });
}

export function applyReanalysis(incident: Incident, previous: Report, result: Report, at = new Date().toISOString()): Incident {
  if (result.mode !== 'gemini' || result.message !== previous.message || incident.status === 'rejected' || incident.reports.length !== 1 ||
      !incident.reports.some(report => report.id === previous.id && report.mode === 'fallback')) return incident;
  const updated = { ...result, id: previous.id, receivedAt: previous.receivedAt };
  return {
    ...incident, status: 'review', placeId: null,
    reports: incident.reports.map(report => report.id === previous.id ? updated : report),
    audit: [...incident.audit, event('reanalyzed', at, previous.id)],
  };
}
