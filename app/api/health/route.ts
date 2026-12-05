export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({
    status: 'ok',
    liveConfigured: !!process.env.GEMINI_API_KEY?.trim() &&
      (process.env.NODE_ENV !== 'production' || !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
