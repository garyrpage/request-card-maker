// @ts-check
// Pure export logic (no DOM, no imports): filename slugging and the debounced, version-keyed cache.
// The renderer is injected so Node tests can use a fake and fake timers.

/**
 * @typedef {{ version: number, blob: Blob, file: File, url: string, width: number, height: number }} CachedExport
 * @typedef {{ ready: boolean, cache: CachedExport | null, error?: Error }} ExportStatus
 * @typedef {(state: any, assets: any) => Promise<CachedExport | null>} RenderFn
 */

const MAX_SLUG = 40;

/**
 * 'lucia-card-<slug>.png'. Slug: lowercase, accents stripped (NFKD), non-alphanumerics to '-',
 * trimmed, max ~40 chars. Empty slug (e.g. non-Latin only) gives 'lucia-card.png'.
 * @param {string} title
 * @returns {string}
 */
export function filenameFor(title) {
  let slug = String(title ?? '')
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length > MAX_SLUG) slug = slug.slice(0, MAX_SLUG).replace(/-+$/, '');
  return slug ? `lucia-card-${slug}.png` : 'lucia-card.png';
}

/**
 * Debounced, version-keyed export cache. A newer request/prepare/invalidate always supersedes older work,
 * and a stale render can never populate the cache.
 * @param {{ render: RenderFn, debounceMs?: number, revoke?: (url: string) => void,
 *   setTimer?: (fn: () => void, ms: number) => any, clearTimer?: (id: any) => void }} deps
 */
export function createExportController(deps) {
  const debounceMs = deps.debounceMs ?? 150;
  const revoke = deps.revoke ?? (() => {});
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id));

  let version = 0;
  /** @type {CachedExport | null} */
  let cache = null;
  /** @type {any} */
  let timer = null;
  /** @type {Set<(s: ExportStatus) => void>} */
  const subs = new Set();

  /** @param {ExportStatus} status */
  function notify(status) {
    for (const fn of [...subs]) {
      try {
        fn(status);
      } catch {
        // a throwing subscriber must not break the pipeline
      }
    }
  }

  function dropCache() {
    if (!cache) return false;
    revoke(cache.url);
    cache = null;
    return true;
  }

  function cancelTimer() {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
  }

  /** Mark stale immediately. Synchronous. */
  function invalidate() {
    version++;
    cancelTimer();
    if (dropCache()) notify({ ready: false, cache: null });
  }

  /**
   * Render now (no debounce) and cache. Resolves null if superseded; rejects if the render fails
   * while still current.
   * @param {any} state @param {any} assets
   * @returns {Promise<CachedExport | null>}
   */
  async function prepare(state, assets) {
    cancelTimer();
    const mine = ++version;
    if (dropCache()) notify({ ready: false, cache: null });
    let result;
    try {
      result = await deps.render(state, assets);
    } catch (e) {
      if (mine !== version) return null;
      const error = e instanceof Error ? e : new Error(String(e));
      notify({ ready: false, cache: null, error });
      throw error;
    }
    if (mine !== version || !result) {
      if (result) revoke(result.url); // superseded: free the orphaned blob URL
      return null;
    }
    cache = { ...result, version: mine };
    notify({ ready: true, cache });
    return cache;
  }

  /**
   * Invalidate synchronously, then debounce and prepare. Errors go to subscribers, not to the caller.
   * @param {any} state @param {any} assets
   */
  function request(state, assets) {
    invalidate();
    const mine = version;
    timer = setTimer(() => {
      timer = null;
      if (mine !== version) return;
      prepare(state, assets).catch(() => {
        // already reported to subscribers
      });
    }, debounceMs);
  }

  /** @param {(s: ExportStatus) => void} fn @returns {() => void} */
  function subscribe(fn) {
    subs.add(fn);
    return () => {
      subs.delete(fn);
    };
  }

  return { prepare, request, invalidate, subscribe, get: () => cache };
}
