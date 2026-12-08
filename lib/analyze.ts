import { createReport } from '@/agents/triage';
import { claimModelBudget } from './budget';
import type { Extraction, Report } from './contracts';
import { extractWithGemini } from './gemini';
import { isSuspicious, maskPersonalData } from './privacy';

export type FallbackReason = 'noKey' | 'budget' | 'provider' | null;

export interface AnalyzeOptions {
  useModel?: boolean;
  enforceBudget?: boolean;
}

/** Runs the shared intake pipeline: masking, screening, optional Gemini extraction, and fallback/safeguard triage. */
export async function analyzeMessages(rawMessages: string[], options: AnalyzeOptions = {}): Promise<{
  reports: Report[];
  fallbackReason: FallbackReason;
  modelFailures: number;
  modelSuccesses: number;
}> {
  const { useModel = true, enforceBudget = true } = options;
  const messages = rawMessages.map(maskPersonalData);
  const eligible = messages.flatMap((message, index) => isSuspicious(message) ? [] : [{ message, index }]);
  const extracted = new Map<number, Extraction>();
  let fallbackReason: FallbackReason = null;

  if (useModel && eligible.length) {
    if (!process.env.GEMINI_API_KEY?.trim()) fallbackReason = 'noKey';
    else if (enforceBudget && !await claimModelBudget(eligible.length)) fallbackReason = 'budget';
    else {
      try {
        const results = await extractWithGemini(eligible.map(item => item.message));
        eligible.forEach((item, index) => {
          const result = results[index];
          if (result) extracted.set(item.index, result);
          else fallbackReason = 'provider';
        });
      } catch {
        fallbackReason = 'provider';
      }
    }
  }

  const reports = messages.map((message, index) => {
    const model = extracted.get(index);
    return createReport(message, model ? 'gemini' : 'fallback', model);
  });

  const modelSuccesses = extracted.size;
  const modelFailures = useModel ? eligible.length - modelSuccesses : 0;
  return { reports, fallbackReason, modelFailures, modelSuccesses };
}
