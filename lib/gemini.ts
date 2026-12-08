import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { extractorPrompt } from '@/agents/extractor-v1';
import { batchSchema, type Extraction } from './contracts';

const responseJsonSchema = z.toJSONSchema(batchSchema, {
  target: 'draft-7',
  override({ jsonSchema }) {
    // Keep bounds in Zod. Applying them during generation can exceed Gemini's grammar limits.
    delete jsonSchema.minimum;
    delete jsonSchema.maximum;
    delete jsonSchema.minLength;
    delete jsonSchema.maxLength;
    delete jsonSchema.minItems;
    delete jsonSchema.maxItems;
  },
});

export function modelId() {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash';
}

class ReportCountMismatch extends Error {
  constructor() {
    super('Gemini returned a mismatched report count');
  }
}

export async function extractWithGemini(messages: string[]): Promise<(Extraction | null)[]> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error('Gemini credentials are unavailable');
  const client = new GoogleGenAI({ apiKey: key });
  const model = modelId();
  const signal = AbortSignal.timeout(16000);

  async function request(batch: string[], attempts: number) {
    signal.throwIfAborted();
    const result = await client.models.generateContent({
      model,
      contents: JSON.stringify({ messages: batch }),
      config: {
        systemInstruction: extractorPrompt,
        responseMimeType: 'application/json',
        responseJsonSchema,
        maxOutputTokens: 8192,
        abortSignal: signal,
        httpOptions: { retryOptions: { attempts, initialDelay: 0.5, maxDelay: 2, httpStatusCodes: [503] } },
      },
    });
    const raw: unknown = JSON.parse(result.text ?? 'null');
    if (batch.length > 1 && raw && typeof raw === 'object' && 'reports' in raw &&
        Array.isArray(raw.reports) && raw.reports.length !== batch.length) {
      throw new ReportCountMismatch();
    }
    const { reports } = batchSchema.parse(raw);
    if (reports.length !== batch.length) throw new ReportCountMismatch();
    return reports;
  }

  try {
    return await request(messages, 3);
  } catch (error) {
    if (!(error instanceof ReportCountMismatch) || messages.length < 2) throw error;
  }

  // Discard the entire misaligned response and retry individual inputs in small groups.
  const recovered: (Extraction | null)[] = messages.map(() => null);
  const recoveryConcurrency = 3;
  for (let offset = 0; offset < messages.length && !signal.aborted; offset += recoveryConcurrency) {
    const chunk = messages.slice(offset, offset + recoveryConcurrency);
    const results = await Promise.allSettled(chunk.map(message => request([message], 1)));
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') recovered[offset + index] = result.value[0];
    });
  }
  return recovered;
}
