import { analyzeMessages } from '@/lib/analyze';
import { intakeSchema } from '@/lib/contracts';
import { maskPersonalData } from '@/lib/privacy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const maxBytes = 24000;

function respond(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readLimitedBody(request: Request) {
  if (Number(request.headers.get('content-length')) > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return respond({ error: 'Use the dashboard to submit reports.' }, 403);
  if (!request.headers.get('content-type')?.match(/^application\/json(?:\s*;|$)/i)) {
    return respond({ error: 'A JSON request is required.' }, 415);
  }
  let input: ReturnType<typeof intakeSchema.safeParse>;
  try {
    const body = await readLimitedBody(request);
    if (body === null) return respond({ error: 'Request exceeds the intake size limit.' }, 413);
    input = intakeSchema.safeParse(JSON.parse(body));
  } catch {
    return respond({ error: 'Invalid JSON request.' }, 400);
  }
  if (!input.success) return respond({ error: 'Use 1–12 messages with 2–1600 characters each.' }, 400);

  const messages = input.data.messages.map(maskPersonalData);
  if (messages.some(message => message.length < 2)) return respond({ error: 'A report is empty after normalization.' }, 400);
  const { reports, fallbackReason } = await analyzeMessages(messages);
  return respond({ reports, fallbackReason });
}
