export interface Evaluation {
  mode: 'fallback' | 'gemini';
  provider: string;
  promptVersion: string;
  measuredAt: string;
  cases: number;
  criticalCases: number;
  criticalRecall: number | null;
  priorityAccuracy: number;
  macroF1: number;
  fieldAccuracy: number;
  knownFieldCoverage: number;
  unsupportedRate: number | null;
  unsupportedCount: number;
  emittedFacts: number;
  pipelineFailures: number;
  medianMs: number;
  groups: Array<{ group: string; cases: number; priorityAccuracy: number; fieldAccuracy: number }>;
}
