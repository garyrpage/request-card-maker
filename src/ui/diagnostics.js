// @ts-check
// Collapsed Diagnostics block (kept from the Phase 0 spike).
import { byId } from './dom.js';

/**
 * @param {{ canShare: boolean }} deps
 */
export function createDiagnostics({ canShare }) {
  const pre = byId('diag');
  /** @type {import('../fonts.js').FontStatus | null} */
  let fonts = null;
  let exportInfo = '(none yet)';
  let lastAction = '(none)';

  function render() {
    const lines = [
      `isSecureContext: ${window.isSecureContext}`,
      `location.hostname: ${location.hostname}`,
      `ClipboardItem: ${typeof ClipboardItem !== 'undefined'}`,
      `navigator.clipboard.write: ${!!(navigator.clipboard && navigator.clipboard.write)}`,
      `navigator.share: ${typeof navigator.share === 'function'}`,
      `canShare({files:[png]}): ${canShare}`,
      `fonts: ${fonts ? (fonts.ok ? 'OK' : 'FAILED') : 'loading'}` +
        (fonts ? ` (Bebas loaded=${fonts.titleLoaded} canary=${fonts.titleCanary}; Albert loaded=${fonts.textLoaded} canary=${fonts.textCanary})` : ''),
      `export: ${exportInfo}`,
      `last action: ${lastAction}`,
      `devicePixelRatio: ${window.devicePixelRatio}`,
      `userAgent: ${navigator.userAgent}`,
    ];
    pre.textContent = lines.join('\n');
  }

  return {
    render,
    /** @param {import('../fonts.js').FontStatus} f */
    setFonts(f) { fonts = f; render(); },
    /** @param {{ width: number, height: number, blob: Blob, version: number } | null} c */
    setExport(c) {
      exportInfo = c ? `${c.width}x${c.height} PNG, ${c.blob.size} bytes, v${c.version}` : 'rendering...';
      render();
    },
    /** @param {string} a */
    setAction(a) { lastAction = a; render(); },
  };
}
