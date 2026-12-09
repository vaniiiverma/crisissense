import { analysisResponseSchema, intakeLimits, type Report } from './contracts';

type AnalysisResult = { reports: Report[] } | { error: string };

export async function requestAnalysis(messages: string[], signal?: AbortSignal): Promise<AnalysisResult> {
  const body = JSON.stringify({ messages });
  if (new TextEncoder().encode(body).byteLength > intakeLimits.maxBytes) {
    return { error: 'The reports exceed the batch size limit.' };
  }
  const timeout = AbortSignal.timeout(23000);
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    body,
  });
  if (response.status >= 500) throw new Error('Analysis service unavailable');
  const data: unknown = await response.json();
  if (!response.ok) {
    const detail = data && typeof data === 'object' && 'error' in data ? data.error : null;
    return { error: typeof detail === 'string' ? detail : 'The reports could not be accepted.' };
  }

  const result = analysisResponseSchema.safeParse(data);
  if (!result.success || result.data.reports.length !== messages.length) throw new Error('Invalid analysis response');
  return { reports: result.data.reports };
}
