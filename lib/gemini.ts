import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { extractorPrompt } from '@/agents/extractor-v1';
import { batchSchema } from './contracts';

export function modelId() {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash';
}

export async function extractWithGemini(messages: string[]) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error('Gemini credentials are unavailable');
  const client = new GoogleGenAI({ apiKey: key });
  const result = await client.models.generateContent({
    model: modelId(),
    contents: JSON.stringify({ messages }),
    config: {
      systemInstruction: extractorPrompt,
      responseMimeType: 'application/json',
      responseJsonSchema: z.toJSONSchema(batchSchema, { target: 'draft-7' }),
      maxOutputTokens: 8192,
      abortSignal: AbortSignal.timeout(16000),
    },
  });
  const parsed = batchSchema.parse(JSON.parse(result.text ?? 'null'));
  if (parsed.reports.length !== messages.length) throw new Error('Gemini returned a mismatched report count');
  return parsed.reports;
}
