// @ts-check
// Make my card / Save / Copy / Share buttons. Export buttons are enabled ONLY while the exporter reports
// a cache that matches the current state. Save/Copy/Share call the exporter synchronously inside the click
// handler (no await first) so Safari's user-gesture rule is respected.
import { canShareFiles } from '../export/exporter.js';
import { byId } from './dom.js';
import { initDevice, detectPhone } from './device.js';

/**
 * @typedef {{ ready: boolean, cache: { blob: Blob, file: File, url: string, width: number, height: number, version: number } | null, error?: unknown }} ExportStatus
 */

/**
 * @param {{
 *   exporter: ReturnType<typeof import('../export/exporter.js').createExporter>,
 *   preview: ReturnType<typeof import('./preview.js').createPreview>,
 *   toast: ReturnType<typeof import('./toast.js').createToaster>,
 *   onAction: (text: string) => void,
 *   filenameHint: string,
 * }} deps
 */
export function createActions({ exporter, preview, toast, onAction, filenameHint }) {
  const btnMake = byId('btn-make');
  const btnSave = byId('btn-save');
  const btnCopy = byId('btn-copy');
  const btnShare = byId('btn-share');
  const hint = byId('export-hint');
  const shareHint = byId('share-hint');
  const exportBtns = [btnSave, btnCopy, btnShare];
  const canShare = canShareFiles(filenameHint);

  let fontsOk = false;
  let ready = false;
  let wantFinal = false; // "Make my card" clicked while a render was still pending

  initDevice();
  const phone = detectPhone();
  const SHARE_TIP = "Opens your phone's share menu (WhatsApp, Messages...)";

  if (canShare) btnShare.classList.remove('hidden');
  else {
    shareHint.classList.remove('hidden');
    if (phone) shareHint.textContent = "Sharing isn't available on this page. Tap Save PNG, then send the picture from your Downloads.";
  }
  if (canShare && phone) {
    // Phones: Share is THE action (accent colour, first in the row); Make / Save / Copy are secondary.
    btnShare.textContent = 'Share...';
    btnShare.setAttribute('aria-label', `Share, ${SHARE_TIP.charAt(0).toLowerCase()}${SHARE_TIP.slice(1)}`);
    btnShare.classList.replace('btn-secondary', 'btn-primary');
    btnMake.classList.replace('btn-primary', 'btn-secondary');
    btnShare.closest('.actions')?.classList.add('share-first');
  }

  function paint() {
    const usable = ready && fontsOk;
    for (const b of exportBtns) {
      b.setAttribute('aria-disabled', String(!usable));
      b.title = usable ? '' : fontsOk ? 'Rendering... one moment' : 'Fonts did not load, so export is off';
    }
    if (usable && canShare && phone) btnShare.title = SHARE_TIP;
    btnMake.setAttribute('aria-disabled', String(!fontsOk));
    btnMake.textContent = wantFinal && !ready ? 'Making...' : 'Make my card';
    hint.textContent = !fontsOk ? '' : ready ? '' : 'Rendering...';
  }

  /** Make: reveal the final image if the cache is ready, else do it as soon as it is. */
  function makeNow() {
    const cache = exporter.get();
    if (!cache) return false;
    wantFinal = false;
    preview.showFinal(cache, { reveal: true });
    return true;
  }

  btnMake.addEventListener('click', () => {
    if (!fontsOk) return;
    if (ready && makeNow()) {
      onAction('make: final shown');
    } else {
      wantFinal = true;
    }
    paint();
  });

  btnSave.addEventListener('click', () => {
    if (!(ready && fontsOk)) return;
    const cache = exporter.get();
    const ok = exporter.save();
    onAction(ok ? 'save: download triggered' : 'save: not ready');
    if (ok) toast.show(`Saved ${cache ? cache.file.name : 'your card'} (check your Downloads)`);
  });

  btnCopy.addEventListener('click', () => {
    if (!(ready && fontsOk)) return;
    /** @param {unknown} e */
    const fail = (e) => {
      const code = e && typeof e === 'object' && 'code' in e ? String(/** @type {{code: unknown}} */ (e).code) : 'failed';
      onAction(`copy: FAILED ${code}`);
      toast.show("Couldn't copy here. Use Save, or right-click the card > Copy image", 'error');
      const cache = exporter.get();
      if (cache) preview.showFinal(cache);
    };
    try {
      exporter.copy().then(
        () => {
          onAction('copy: OK');
          toast.show('Copied - paste it into Slack or Teams');
        },
        fail,
      );
    } catch (e) {
      fail(e);
    }
  });

  btnShare.addEventListener('click', () => {
    if (!(ready && fontsOk)) return;
    /** @param {unknown} e */
    const fail = (e) => {
      if (e && typeof e === 'object' && /** @type {{name?: string}} */ (e).name === 'AbortError') return;
      onAction('share: FAILED');
      toast.show("Couldn't share from here. Use Save or Copy.", 'error');
    };
    try {
      exporter.share().then((r) => {
        if (r === 'shared') {
          onAction('share: OK');
          toast.show('Shared');
        } else onAction('share: cancelled');
      }, fail);
    } catch (e) {
      fail(e);
    }
  });

  return {
    /** @param {boolean} ok */
    setFontsOk(ok) {
      fontsOk = ok;
      paint();
    },
    /** The state changed: cache is stale until the exporter says otherwise. */
    setStale() {
      ready = false;
      paint();
    },
    /** @param {ExportStatus} st */
    onExporter(st) {
      ready = !!st.ready && !!st.cache;
      if (st.error && !st.ready) toast.show("Couldn't render the card. Try changing something and try again.", 'error');
      if (ready && wantFinal) makeNow();
      paint();
    },
    paint,
  };
}
