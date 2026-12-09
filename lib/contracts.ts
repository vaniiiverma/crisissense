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
export const intakeLimits = { maxReports: 12, minCharacters: 2, maxCharacters: 1600, maxBytes: 24000 } as const;
export const intakeSchema = z.strictObject({
  messages: z.array(z.string().trim().min(intakeLimits.minCharacters).max(intakeLimits.maxCharacters))
    .min(1).max(intakeLimits.maxReports),
});

const modeSchema = z.enum(['gemini', 'fallback', 'simulation']);
const reviewReasonSchema = z.enum([
  'locationMissing', 'confidenceLow', 'hazardUnknown', 'suspicious', 'unsupported', 'fallback', 'criticalDisagreement',
]);
const priorityReasonSchema = z.enum([
  'lifeThreat', 'injuriesReported', 'waterRising', 'infrastructureRisk', 'suppliesRequested', 'situationClear', 'insufficientEvidence',
]);

export type Mode = z.infer<typeof modeSchema>;
export type ReviewReason = z.infer<typeof reviewReasonSchema>;
export type PriorityReason = z.infer<typeof priorityReasonSchema>;

const reportSchema = z.object({
  id: z.uuid(),
  message: z.string(),
  receivedAt: z.iso.datetime({ offset: true }),
  // The provider caps quotations during generation. Local triage can quote a longer source span.
  extraction: extractionSchema.extend({ evidence: z.record(z.enum(facts), z.string().nullable()) }),
  priority: z.enum(priorities),
  reason: priorityReasonSchema,
  flags: z.array(reviewReasonSchema),
  removedFacts: z.array(z.enum(facts)),
  mode: modeSchema,
});

export type Report = z.infer<typeof reportSchema>;

const fallbackReasonSchema = z.enum(['noKey', 'budget', 'provider']).nullable();
export type FallbackReason = z.infer<typeof fallbackReasonSchema>;
export const analysisResponseSchema = z.object({ reports: z.array(reportSchema), fallbackReason: fallbackReasonSchema });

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
