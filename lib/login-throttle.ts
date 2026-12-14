type Bucket = {
  failures: number;
  windowStart: number;
  blockedUntil: number;
};

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 10 * 60 * 1000;
const BLOCK_MS = 60 * 1000;
const BLOCK_AFTER = 8;

function bucketFor(key: string, now: number): Bucket {
  const current = buckets.get(key);

  if (!current || now - current.windowStart > WINDOW_MS) {
    const fresh = { failures: 0, windowStart: now, blockedUntil: 0 };
    buckets.set(key, fresh);
    return fresh;
  }

  return current;
}

export function loginBlocked(key: string): boolean {
  const bucket = buckets.get(key);

  if (!bucket) {
    return false;
  }

  return bucket.blockedUntil > Date.now();
}

export async function noteLoginFailure(key: string): Promise<void> {
  const now = Date.now();
  const bucket = bucketFor(key, now);
  bucket.failures += 1;

  if (bucket.failures >= BLOCK_AFTER) {
    bucket.blockedUntil = now + BLOCK_MS;
  }

  const delay = Math.min(400 * bucket.failures, 2500);
  await new Promise((resolve) => setTimeout(resolve, delay));
}

export function noteLoginSuccess(key: string): void {
  buckets.delete(key);
}
