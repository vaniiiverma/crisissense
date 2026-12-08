import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Extraction } from '@/lib/contracts';
import { extractWithGemini } from '@/lib/gemini';

const providerFetch = vi.fn<typeof fetch>();

const report: Extraction = {
  languages: ['en'], location: 'Ward 4', people: 2, injured: null, hazard: 'entrapment', resource: null, confidence: 0.9,
  evidence: { location: 'Ward 4', people: '2 people', injured: null, hazard: 'trapped', resource: null },
};
const messages = ['Ward 4: 2 people trapped.'];

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test-value');
  vi.stubGlobal('fetch', providerFetch);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); providerFetch.mockReset(); });

function generated(output: unknown) {
  return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(output) }] } }] });
}

function providerError(status: number) {
  return Response.json({ error: { code: status, message: 'Synthetic provider error' } }, { status });
}

function requestBody(call: number) {
  return JSON.parse(String(providerFetch.mock.calls[call][1]?.body));
}

describe('Gemini extraction contract', () => {
  it('requests a structured report without putting Zod bounds in the generation schema', async () => {
    providerFetch.mockResolvedValueOnce(generated({ reports: [report] }));
    await expect(extractWithGemini(messages)).resolves.toEqual([report]);

    const { responseMimeType, responseJsonSchema } = requestBody(0).generationConfig;
    expect(responseMimeType).toBe('application/json');
    expect(responseJsonSchema.properties.reports).toMatchObject({
      type: 'array', items: { type: 'object', required: expect.arrayContaining(['languages', 'location', 'people', 'evidence']) },
    });
    expect(JSON.stringify(responseJsonSchema)).not.toMatch(/"(minimum|maximum|minLength|maxLength|minItems|maxItems)":/);
  });

  it.each([
    { reports: [{ ...report, people: 10001 }] },
    { reports: [{ ...report, location: 'x' }] },
    { reports: [{ ...report, confidence: 1.1 }] },
    { reports: [{ ...report, extra: true }] },
    { reports: Array(13).fill(report) },
  ])('rejects out-of-contract provider output', async (output) => {
    providerFetch.mockResolvedValueOnce(generated(output));
    await expect(extractWithGemini(messages)).rejects.toMatchObject({ name: 'ZodError' });
  });

  it('rejects valid report shapes when their count differs from the input', async () => {
    providerFetch.mockResolvedValueOnce(generated({ reports: [report, report] }));
    await expect(extractWithGemini(messages)).rejects.toThrow('mismatched report count');
    expect(providerFetch).toHaveBeenCalledTimes(1);
  });

  it('recovers from a transient 503 and sends the same request body', async () => {
    providerFetch.mockResolvedValueOnce(providerError(503)).mockResolvedValueOnce(generated({ reports: [report] }));
    await expect(extractWithGemini(messages)).resolves.toEqual([report]);
    expect(providerFetch).toHaveBeenCalledTimes(2);
    expect(requestBody(1)).toEqual(requestBody(0));
  });

  it('caps 503 retries at three attempts', async () => {
    providerFetch.mockImplementation(async () => providerError(503));
    await expect(extractWithGemini(messages)).rejects.toMatchObject({ status: 503 });
    expect(providerFetch).toHaveBeenCalledTimes(3);
  });

  it.each([400, 429])('does not retry HTTP %i', async (status) => {
    providerFetch.mockResolvedValueOnce(providerError(status));
    await expect(extractWithGemini(messages)).rejects.toMatchObject({ status });
    expect(providerFetch).toHaveBeenCalledTimes(1);
  });

  it('recovers each source independently after a mismatch and retains missing slots', async () => {
    const lastMessage = 'Ward 9: 2 people trapped.';
    const lastReport = { ...report, location: 'Ward 9', evidence: { ...report.evidence, location: 'Ward 9' } };
    providerFetch.mockResolvedValueOnce(generated({ reports: [] }))
      .mockResolvedValueOnce(generated({ reports: [report] }))
      .mockResolvedValueOnce(providerError(503))
      .mockResolvedValueOnce(generated({ reports: [lastReport] }));

    await expect(extractWithGemini([messages[0], 'Help!', lastMessage])).resolves.toEqual([report, null, lastReport]);
    expect(providerFetch).toHaveBeenCalledTimes(4);
    const recoveryInputs = [1, 2, 3].map(index => JSON.parse(requestBody(index).contents[0].parts[0].text).messages);
    expect(recoveryInputs).toEqual([[messages[0]], ['Help!'], [lastMessage]]);
  });

  it('stops issuing recovery calls after the shared deadline', async () => {
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
    providerFetch.mockResolvedValueOnce(generated({ reports: [] }))
      .mockResolvedValueOnce(generated({ reports: [report] }))
      .mockResolvedValueOnce(providerError(503))
      .mockImplementationOnce(async () => {
        deadline.abort();
        return providerError(503);
      });

    await expect(extractWithGemini([messages[0], 'Second', 'Third', 'Fourth'])).resolves.toEqual([report, null, null, null]);
    expect(providerFetch).toHaveBeenCalledTimes(4);
    expect(providerFetch.mock.calls.every(([, init]) => init?.signal?.aborted)).toBe(true);
  });
});
