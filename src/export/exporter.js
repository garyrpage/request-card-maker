// @ts-check
import { W, H, EXPORT_SCALE } from '../layout.js';
import { drawCard } from '../render/card.js';
import { createExportController, filenameFor } from './exportCore.js';

export { filenameFor };

/**
 * @typedef {import('../render/card.js').CardState} CardState
 * @typedef {import('../render/card.js').CardAssets} CardAssets
 * @typedef {import('./exportCore.js').CachedExport} CachedExport
 * @typedef {import('./exportCore.js').ExportStatus} ExportStatus
 * @typedef {'unsupported' | 'denied' | 'failed'} ExportErrorCode
 */

/**
 * @param {ExportErrorCode} code
 * @param {string} message
 * @param {unknown} [cause]
 */
function exportError(code, message, cause) {
  const err = /** @type {Error & { code: ExportErrorCode, cause?: unknown }} */ (new Error(message));
  err.code = code;
  if (cause !== undefined) err.cause = cause;
  return err;
}

/** @param {unknown} e */
function errName(e) {
  return e && typeof e === 'object' && 'name' in e ? String(/** @type {any} */ (e).name) : '';
}

/** @param {unknown} e */
function classify(e) {
  const n = errName(e);
  const msg = e instanceof Error ? e.message : String(e);
  if (n === 'NotAllowedError' || n === 'SecurityError') return exportError('denied', msg, e);
  if (n === 'NotSupportedError') return exportError('unsupported', msg, e);
  return exportError('failed', msg, e);
}

/**
 * Default renderer: draws the card offscreen at export scale and returns a CachedExport.
 * @param {CardState} state
 * @param {CardAssets} assets
 * @param {string} filename
 * @returns {Promise<CachedExport>}
 */
async function renderToCache(state, assets, filename) {
  const canvas = document.createElement('canvas');
  canvas.width = W * EXPORT_SCALE;
  canvas.height = H * EXPORT_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  drawCard(ctx, state, assets, EXPORT_SCALE);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!(blob instanceof Blob)) throw new Error('toBlob returned null');
  return {
    version: 0, // set by the controller
    blob,
    file: new File([blob], filename, { type: 'image/png' }),
    url: URL.createObjectURL(blob),
    width: canvas.width,
    height: canvas.height,
  };
}

/**
 * Pre-renders a 2x PNG after each change and caches it, so Copy / Share / Save can use a ready Blob
 * synchronously inside the click handler (Safari expires the user gesture across any await).
 * @param {string} [initialFilename]
 * @param {{ render?: (state: CardState, assets: CardAssets) => Promise<CachedExport | null>,
 *   debounceMs?: number }} [options] injectable for tests
 */
export function createExporter(initialFilename = 'lucia-card.png', options = {}) {
  let filename = initialFilename;
  const ctl = createExportController({
    render: options.render ?? ((state, assets) => renderToCache(state, assets, filename)),
    debounceMs: options.debounceMs ?? 150,
    revoke: (url) => URL.revokeObjectURL(url),
  });

  return {
    /** Render now (no debounce). Resolves null if superseded. */
    prepare: ctl.prepare,
    /** Mark stale now (synchronous). */
    invalidate: ctl.invalidate,
    /** Invalidate synchronously, then debounce (~150 ms) and prepare. */
    request: ctl.request,
    /** fn({ready, cache, error?}) on every readiness change. Returns unsubscribe. */
    subscribe: ctl.subscribe,
    /** @returns {CachedExport | null} */
    get: ctl.get,
    /** @param {string} name */
    setFilename(name) {
      filename = name;
    },

    /** Save via <a download>. Synchronous. @returns {boolean} false if not ready */
    save() {
      const c = ctl.get();
      if (!c) return false;
      const a = document.createElement('a');
      a.href = c.url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return true;
    },

    /**
     * Copy. clipboard.write is invoked synchronously with the cached Blob (no await before the call).
     * Rejects with Error.code 'unsupported' | 'denied' | 'failed'.
     * @returns {Promise<void>}
     */
    copy() {
      const c = ctl.get();
      if (!c) return Promise.reject(exportError('failed', 'Export not ready'));
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard || !navigator.clipboard.write) {
        return Promise.reject(exportError('unsupported', 'Clipboard image API not available'));
      }
      let p;
      try {
        p = navigator.clipboard.write([new ClipboardItem({ 'image/png': c.blob })]);
      } catch (e) {
        return Promise.reject(classify(e));
      }
      return p.catch((e) => {
        throw classify(e);
      });
    },

    /**
     * Share. navigator.share is invoked synchronously with the cached File.
     * Resolves 'shared' or 'cancelled' (AbortError is silent); rejects with Error.code otherwise.
     * @returns {Promise<'shared' | 'cancelled'>}
     */
    share() {
      const c = ctl.get();
      if (!c) return Promise.reject(exportError('failed', 'Export not ready'));
      if (typeof navigator.share !== 'function') {
        return Promise.reject(exportError('unsupported', 'navigator.share not available'));
      }
      const file = new File([c.blob], filename, { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
        return Promise.reject(exportError('unsupported', 'File sharing not supported'));
      }
      let p;
      try {
        p = navigator.share({ files: [file] });
      } catch (e) {
        return Promise.reject(classify(e));
      }
      return p.then(
        () => /** @type {'shared'} */ ('shared'),
        (e) => {
          if (errName(e) === 'AbortError') return /** @type {'cancelled'} */ ('cancelled');
          throw classify(e);
        },
      );
    },
  };
}

/** Whether the browser can share a PNG file. @param {string} filename */
export function canShareFiles(filename) {
  try {
    if (typeof navigator.canShare !== 'function' || typeof navigator.share !== 'function') return false;
    const test = new File([new Uint8Array([0])], filename, { type: 'image/png' });
    return navigator.canShare({ files: [test] });
  } catch {
    return false;
  }
}
