/**
 * Isolate-level TTL cache with in-flight promise deduplication, plus an
 * optional Cloudflare Cache API persist so cold Worker isolates do not
 * immediately re-scan D1.
 *
 * Automatically disabled under Node test runs unless JHQ_FORCE_CACHE=1 is set.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  epoch: number;
}

let cacheEpoch = 0;
const entries = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, { epoch: number; promise: Promise<unknown> }>();
const persistedKeys = new Set<string>();

const DEFAULT_EDGE_CACHE_ORIGIN = "https://jewishquiz.gtags.link";
const EDGE_CACHE_PATH_PREFIX = "/__d1-cache/";

/** Zone hostname used as the Cache API key origin. `.internal` hosts are not persisted. */
export function getEdgeCacheOrigin(): string {
  const raw = (process.env.JHQ_CACHE_ORIGIN || DEFAULT_EDGE_CACHE_ORIGIN).trim();
  return raw.replace(/\/+$/, "") || DEFAULT_EDGE_CACHE_ORIGIN;
}

export function edgeCacheRequestUrl(key: string): string {
  return `${getEdgeCacheOrigin()}${EDGE_CACHE_PATH_PREFIX}${encodeURIComponent(key)}`;
}

function isCacheEnabled(): boolean {
  if (process.env.JHQ_DISABLE_CACHE === "1") return false;
  if (process.env.JHQ_FORCE_CACHE === "1") return true;
  // Enable on Cloudflare Workers runtime (globalThis.caches exists); avoid stale state in Node unit tests.
  return typeof (globalThis as { caches?: unknown }).caches !== "undefined";
}

function getEdgeCache(): Cache | null {
  const cachesApi = (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches;
  return cachesApi?.default ?? null;
}

function edgeRequest(key: string): Request {
  return new Request(edgeCacheRequestUrl(key));
}

async function readEdgeCache<T>(key: string): Promise<T | undefined> {
  const cache = getEdgeCache();
  if (!cache) return undefined;
  try {
    const hit = await cache.match(edgeRequest(key));
    if (!hit) return undefined;
    return (await hit.json()) as T;
  } catch {
    return undefined;
  }
}

async function writeEdgeCache(key: string, value: unknown, ttlMs: number): Promise<void> {
  const cache = getEdgeCache();
  if (!cache) return;
  try {
    const ttlSec = Math.max(1, Math.floor(ttlMs / 1000));
    await cache.put(
      edgeRequest(key),
      new Response(JSON.stringify(value), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${ttlSec}`,
        },
      })
    );
    persistedKeys.add(key);
  } catch {
    // Non-JSON values or Cache API failures fall back to isolate memory only.
  }
}

async function deleteEdgeCache(key: string): Promise<void> {
  const cache = getEdgeCache();
  if (!cache) return;
  try {
    await cache.delete(edgeRequest(key));
  } catch {
    // Ignore Cache API delete failures; epoch bump still isolates stale memory.
  }
}

export function invalidateCatalogCaches(): void {
  cacheEpoch += 1;
  entries.clear();
  inflight.clear();
  const keys = [...persistedKeys];
  persistedKeys.clear();
  for (const key of keys) {
    void deleteEdgeCache(key);
  }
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
  const promise = (async () => {
    const edgeHit = await readEdgeCache<T>(key);
    if (edgeHit !== undefined && cacheEpoch === myEpoch) {
      entries.set(key, {
        value: edgeHit,
        expiresAt: Date.now() + ttlMs,
        epoch: myEpoch,
      });
      return edgeHit;
    }

    const value = await loader();
    if (cacheEpoch === myEpoch) {
      entries.set(key, {
        value,
        expiresAt: Date.now() + ttlMs,
        epoch: myEpoch,
      });
      await writeEdgeCache(key, value, ttlMs);
    }
    return value;
  })().finally(() => {
    const cur = inflight.get(key);
    if (cur && cur.promise === promise) {
      inflight.delete(key);
    }
  });

  inflight.set(key, { epoch: myEpoch, promise });
  return promise;
}
