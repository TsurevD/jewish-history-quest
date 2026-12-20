/**
 * Lightweight isolate-level TTL cache with in-flight promise deduplication.
 *
 * Cuts repeated full-table D1 reads on Cloudflare Workers (where free tier
 * limits daily row reads to 5M). Automatically disabled under Node test runs
 * unless JHQ_FORCE_CACHE=1 is set.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  epoch: number;
}

let cacheEpoch = 0;
const entries = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, { epoch: number; promise: Promise<unknown> }>();

function isCacheEnabled(): boolean {
  if (process.env.JHQ_DISABLE_CACHE === "1") return false;
  if (process.env.JHQ_FORCE_CACHE === "1") return true;
  // Enable on Cloudflare Workers runtime (globalThis.caches exists); avoid stale state in Node unit tests.
  return typeof (globalThis as { caches?: unknown }).caches !== "undefined";
}

export function invalidateCatalogCaches(): void {
  cacheEpoch += 1;
  entries.clear();
  inflight.clear();
}

export async function ttlCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  if (!isCacheEnabled()) {
    return loader();
  }

  const now = Date.now();
  const cached = entries.get(key);
  if (cached && cached.epoch === cacheEpoch && cached.expiresAt > now) {
    return cached.value as T;
  }

  const existing = inflight.get(key);
  if (existing && existing.epoch === cacheEpoch) {
    return existing.promise as Promise<T>;
  }

  const myEpoch = cacheEpoch;
  const promise = loader()
    .then((value) => {
      if (cacheEpoch === myEpoch) {
        entries.set(key, {
          value,
          expiresAt: Date.now() + ttlMs,
          epoch: myEpoch,
        });
      }
      return value;
    })
    .finally(() => {
      const cur = inflight.get(key);
      if (cur && cur.promise === promise) {
        inflight.delete(key);
      }
    });

  inflight.set(key, { epoch: myEpoch, promise });
  return promise;
}
