const localWindow = { expires: 0, used: 0 };
const perMinute = 36;
const perDay = 600;

const allocate = [
  "local minute = tonumber(redis.call('GET', KEYS[1]) or '0')",
  "local day = tonumber(redis.call('GET', KEYS[2]) or '0')",
  'local requested = tonumber(ARGV[1])',
  'if minute + requested > tonumber(ARGV[2]) or day + requested > tonumber(ARGV[3]) then return 0 end',
  "redis.call('INCRBY', KEYS[1], requested)",
  "redis.call('INCRBY', KEYS[2], requested)",
  "if minute == 0 then redis.call('EXPIRE', KEYS[1], 120) end",
  "if day == 0 then redis.call('EXPIRE', KEYS[2], 172800) end",
  'return 1',
].join('\n');

export async function claimModelBudget(count: number) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const now = Date.now();
  if (!url || !token) {
    if (process.env.NODE_ENV === 'production') return false;
    if (now >= localWindow.expires) Object.assign(localWindow, { expires: now + 60000, used: 0 });
    if (localWindow.used + count > perMinute) return false;
    localWindow.used += count;
    return true;
  }
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
      body: JSON.stringify([
        'EVAL', allocate, 2, 'crisissense:minute:' + Math.floor(now / 60000),
        'crisissense:day:' + Math.floor(now / 86400000), count, perMinute, perDay,
      ]),
    });
    return response.ok && (await response.json()).result === 1;
  } catch {
    return false;
  }
}
