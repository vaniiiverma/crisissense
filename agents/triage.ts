import type { Extraction, Language, Mode, Priority, PriorityReason, Report, Resource, ReviewReason } from '@/lib/contracts';
import { findLocation } from '@/lib/places';
import { isSuspicious, maskPersonalData } from '@/lib/privacy';
import { auditExtraction, countFrom, hazardEvidence, resourceEvidence } from './grounding';
import { hazards, resources } from '@/lib/contracts';

export const roleVersions = {
  extractor: 'v1.0',
  prioritizer: 'v1.0',
  deduper: 'v1.0',
  planner: 'v1.0',
  auditor: 'v1.0',
} as const;

function languageHints(message: string): Language[] {
  const result: Language[] = [];
  if (/[\u0904-\u0939]/u.test(message)) result.push('hi');
  if (/[\u0985-\u09b9]/u.test(message)) result.push('bn');
  if (/\b(?:paani|chahiye|bhejo|fase|phase|phans|bachcha|log|jaldi|ghayal|hain|nahi|ruka|peene|pul)\b/iu.test(message)) result.push('hi-Latn');
  if (/\b(?:amar|jol|atke|jon|lagbe|chai|barche|ahoto|kothay|pathao|rasta bondho|pashe|sobai|bhetore)\b/iu.test(message)) result.push('bn-Latn');
  if (/\b(?:the|is|are|there|need|help|trapped|stranded|injured|please|bleeding|rising|road|water|safe|shortage|flood|flooded|station|gate|bridge|township)\b/iu.test(message)) result.push('en');
  return result;
}

function fallbackExtraction(message: string): Extraction {
  const hazard = hazards.find(value => hazardEvidence(value, message)) ?? null;
  const location = findLocation(message);
  const people = countFrom('people', message);
  const injured = countFrom('injured', message);
  const resource = resources.find(value => resourceEvidence(value, message)) ?? null;
  return {
    languages: languageHints(message),
    location,
    people: people?.value ?? null,
    injured: injured?.value ?? null,
    hazard,
    resource,
    confidence: null,
    evidence: {
      location,
      people: people?.quote ?? null,
      injured: injured?.quote ?? null,
      hazard: hazard ? hazardEvidence(hazard, message) : null,
      resource: resource ? resourceEvidence(resource, message) : null,
    },
  };
}

export function prioritize(extraction: Extraction): { priority: Priority; reason: PriorityReason } {
  if (extraction.hazard === 'entrapment') return { priority: 'critical', reason: 'lifeThreat' };
  if ((extraction.injured ?? 0) > 0 || extraction.hazard === 'medical') return { priority: 'high', reason: 'injuriesReported' };
  if (extraction.hazard === 'rising_water') return { priority: 'high', reason: 'waterRising' };
  if (extraction.hazard === 'infrastructure') return { priority: 'medium', reason: 'infrastructureRisk' };
  if (extraction.hazard === 'supplies') return { priority: 'medium', reason: 'suppliesRequested' };
  if (extraction.hazard === 'all_clear') return { priority: 'low', reason: 'situationClear' };
  return { priority: 'medium', reason: 'insufficientEvidence' };
}

export function createReport(input: string, mode: Mode, model?: Extraction, receivedAt = new Date().toISOString()): Report {
  const message = maskPersonalData(input);
  const { extraction, removed } = auditExtraction(model ?? fallbackExtraction(message), message);
  let score = prioritize(extraction);
  const flags: ReviewReason[] = [];
  if (model && score.priority !== 'critical') {
    const fallback = auditExtraction(fallbackExtraction(message), message).extraction;
    if (prioritize(fallback).priority === 'critical') {
      score = { priority: 'critical', reason: 'lifeThreat' };
      flags.push('criticalDisagreement');
    }
  }
  if (!extraction.location) flags.push('locationMissing');
  if (!extraction.hazard) flags.push('hazardUnknown');
  if (mode === 'gemini' && (extraction.confidence === null || extraction.confidence < 0.75)) flags.push('confidenceLow');
  if (isSuspicious(message)) flags.push('suspicious');
  if (removed.length) flags.push('unsupported');
  if (mode === 'fallback') flags.push('fallback');
  return {
    id: crypto.randomUUID(), message, receivedAt, extraction, ...score,
    flags, removedFacts: removed, mode,
  };
}

const responseResources: Record<NonNullable<Extraction['hazard']>, Resource[]> = {
  entrapment: ['rescue', 'boat'],
  rising_water: ['rescue', 'shelter'],
  medical: ['ambulance'],
  infrastructure: ['utilities'],
  supplies: ['water'],
  all_clear: [],
};

export function planResources(extraction: Extraction, priority?: Priority): Resource[] {
  const hazard = extraction.hazard ?? (priority === 'critical' ? 'entrapment' : null);
  const suggested = hazard ? [...responseResources[hazard]] : [];
  if ((hazard === 'entrapment' || priority === 'critical') && (extraction.injured ?? 0) > 0) suggested.push('ambulance');
  if (extraction.resource) suggested.push(extraction.resource);
  return [...new Set(suggested)];
}
