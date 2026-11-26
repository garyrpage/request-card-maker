// @ts-check
// Wiring only: create the store, connect form / preview / exporter / actions / toast, gate on fonts.
import { loadFonts } from './fonts.js';
import { createStore, defaultState } from './state.js';
import { createExporter, filenameFor, canShareFiles } from './export/exporter.js';
import { createForm } from './ui/form.js';
import { createPreview } from './ui/preview.js';
import { createActions } from './ui/actions.js';
import { createToaster } from './ui/toast.js';
import { createDiagnostics } from './ui/diagnostics.js';
import * as persist from './ui/persist.js';
import { byId } from './ui/dom.js';
import { initBackground } from './ui/background.js';

// ?test=1 = hermetic e2e mode: no localStorage restore/save, and window.__card is exposed (see tests/e2e).
const testMode = new URLSearchParams(location.search).get('test') === '1';
const store = createStore(testMode ? defaultState() : persist.restore(defaultState()));
const exporter = createExporter(filenameFor(store.get().title));
const toast = createToaster(byId('toast-host'));
const preview = createPreview();
const diag = createDiagnostics({ canShare: canShareFiles('lucia-card.png') });
const actions = createActions({ exporter, preview, toast, onAction: diag.setAction, filenameHint: 'lucia-card.png' });
createForm({ store });

let fontsOk = false;

/** @type {(ok: boolean) => void} */
let resolveReady = () => {};
if (testMode) {
  const ready = new Promise((res) => { resolveReady = res; });
  /** @type {any} */ (window).__card = {
    getState: () => store.get(),
    setState: (/** @type {object} */ patch) => store.set(patch),
    canvas: byId('card'),
    ready,
    /** Resolves after the rAF-debounced draft has painted. */
    settle: () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res(true)))),
  };
}

/** Ask the exporter for a fresh PNG of the current state (only once fonts are good). */
function requestExport() {
  const s = store.get();
  exporter.setFilename(filenameFor(s.title));
  actions.setStale();
  if (fontsOk) exporter.request(s, {});
}

exporter.subscribe((st) => {
  actions.onExporter(st);
  diag.setExport(st.ready ? st.cache : null);
});

store.subscribe((s) => {
  if (!testMode) persist.save(s);
  preview.edited();
  preview.schedule(s);
  requestExport();
});

byId('btn-reset').addEventListener('click', () => {
  store.set(defaultState());
  persist.clear();
  toast.show('Reset to the demo card');
});

// Offline app shell: only on https (never http://localhost dev, never ?test=1). Relative URL so it works at any subpath.
if (location.protocol === 'https:' && !testMode && 'serviceWorker' in navigator) {
  try {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  } catch { /* unsupported: carry on online */ }
}

initBackground();
diag.render();
loadFonts()
  .then((status) => {
    resolveReady(status.ok);
    diag.setFonts(status);
    fontsOk = status.ok;
    actions.setFontsOk(status.ok);
    if (!status.ok) {
      preview.fontsFailed();
      const b = byId('banner-error');
      b.textContent = `${status.error} Check that the fonts folder is being served, then reload. Export is turned off.`;
      b.classList.remove('hidden');
      return;
    }
    preview.fontsReady(store.get());
    requestExport();
  })
  .catch((e) => {
    resolveReady(false);
    const b = byId('banner-error');
    b.textContent = `Startup failed: ${e instanceof Error ? e.message : String(e)}`;
    b.classList.remove('hidden');
  });
