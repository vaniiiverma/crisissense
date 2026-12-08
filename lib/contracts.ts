import { z } from 'zod';

export const priorities = ['critical', 'high', 'medium', 'low'] as const;
export const hazards = ['entrapment', 'rising_water', 'medical', 'infrastructure', 'supplies', 'all_clear'] as const;
export const resources = ['boat', 'ambulance', 'rescue', 'water', 'shelter', 'utilities'] as const;
export const languages = ['en', 'hi', 'hi-Latn', 'bn', 'bn-Latn'] as const;
export const facts = ['location', 'people', 'injured', 'hazard', 'resource'] as const;

export type Priority = typeof priorities[number];
export type Hazard = typeof hazards[number];
export type Resource = typeof resources[number];
export type Language = typeof languages[number];
export type Fact = typeof facts[number];

export const extractionSchema = z.strictObject({
  languages: z.array(z.enum(languages)).max(5),
  location: z.string().min(2).max(100).nullable(),
  people: z.number().int().min(0).max(10000).nullable(),
  injured: z.number().int().min(0).max(10000).nullable(),
  hazard: z.enum(hazards).nullable(),
  resource: z.enum(resources).nullable(),
  confidence: z.number().min(0).max(1).nullable(),
  evidence: z.strictObject({
    location: z.string().min(1).max(150).nullable(),
    people: z.string().min(1).max(150).nullable(),
    injured: z.string().min(1).max(150).nullable(),
    hazard: z.string().min(1).max(150).nullable(),
    resource: z.string().min(1).max(150).nullable(),
  }),
});

export type Extraction = z.infer<typeof extractionSchema>;
export const batchSchema = z.strictObject({ reports: z.array(extractionSchema).min(1).max(12) });
export const intakeSchema = z.strictObject({
  messages: z.array(z.string().trim().min(2).max(1600)).min(1).max(12),
});

export type Mode = 'gemini' | 'fallback' | 'simulation';
export type ReviewReason = 'locationMissing' | 'confidenceLow' | 'hazardUnknown' | 'suspicious' | 'unsupported' | 'fallback' | 'criticalDisagreement';
export type PriorityReason = 'lifeThreat' | 'injuriesReported' | 'waterRising' | 'infrastructureRisk' |
  'suppliesRequested' | 'situationClear' | 'insufficientEvidence';

export interface Report {
  id: string;
  message: string;
  receivedAt: string;
  extraction: Extraction;
  priority: Priority;
  reason: PriorityReason;
  flags: ReviewReason[];
  removedFacts: Fact[];
  mode: Mode;
}

export interface Place {
  id: string;
  label: string;
  lat: number;
  lng: number;
  aliases: string[];
}

export interface Correction {
  location?: string | null;
  people?: number | null;
  injured?: number | null;
  hazard?: Hazard | null;
  resource?: Resource | null;
}

export interface AuditEvent {
  id: string;
  at: string;
  kind: 'received' | 'merged' | 'confirmed' | 'edited' | 'rejected' | 'reopened' | 'reanalyzed';
  reportId?: string;
}

export interface Incident {
  id: string;
  reports: Report[];
  status: 'new' | 'review' | 'confirmed' | 'rejected';
  placeId: string | null;
  corrections: Correction;
  audit: AuditEvent[];
}
