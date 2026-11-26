// @ts-check
// The card preview: a live canvas draft (redrawn on a requestAnimationFrame debounce) or, after
// "Make my card", an <img> of the exact cached PNG. Any edit returns to the live draft.
import { W, H } from '../layout.js';
import { drawCard } from '../render/card.js';
import { displayName } from '../state.js';
import { byId } from './dom.js';

/** @typedef {import('../state.js').State} State */

/**
 * Accessible description of the card as it currently reads.
 * @param {State} s
 */
export function altText(s) {
  const parts = [];
  if (s.showTitle) parts.push(`Request card: ${s.title.toLocaleUpperCase('en')}.`);
  else parts.push('Request card.');
  parts.push(`${displayName(s)} will appreciate this.`);
  if (s.showBody && s.body) parts.push(s.body);
  return parts.join(' ');
}

export function createPreview() {
  const canvas = /** @type {HTMLCanvasElement} */ (byId('card'));
  const img = /** @type {HTMLImageElement} */ (byId('final-img'));
  const frame = byId('frame');
  const skeleton = byId('skeleton');
  const label = byId('view-label');

  let fontsOk = false;
  let hasMade = false;
  let mode = 'draft'; // 'draft' | 'final'
  let raf = 0;
  /** @type {State | null} */
  let pending = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let revealTimer = null;

  canvas.width = W;
  canvas.height = H;

  function paintLabel() {
    if (mode === 'final') {
      label.textContent = 'Final';
      label.dataset.mode = 'final';
    } else {
      label.textContent = hasMade ? 'Draft - make it again to refresh' : 'Live draft';
      label.dataset.mode = 'draft';
    }
  }

  function flush() {
    raf = 0;
    const s = pending;
    pending = null;
    if (!s || !fontsOk) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawCard(ctx, s, {}, 1);
  }

  return {
    /** Fonts passed the gate: reveal the canvas. @param {State} s */
    fontsReady(s) {
      fontsOk = true;
      skeleton.classList.add('hidden');
      canvas.classList.remove('hidden');
      this.schedule(s);
    },
    /** Fonts failed: keep the skeleton but stop saying "loading". */
    fontsFailed() {
      const span = skeleton.querySelector('span');
      if (span) span.textContent = 'Fonts did not load';
      skeleton.classList.add('is-failed');
    },
    /** Queue a redraw (rAF-debounced) and refresh the alt text. @param {State} s */
    schedule(s) {
      const alt = altText(s);
      canvas.setAttribute('aria-label', alt);
      img.alt = alt;
      pending = s;
      if (!raf) raf = requestAnimationFrame(flush);
    },
    /** A state edit happened: leave the final view, back to the live draft. */
    edited() {
      if (mode === 'final') this.showDraft();
    },
    showDraft() {
      mode = 'draft';
      if (revealTimer) clearTimeout(revealTimer);
      frame.classList.remove('is-revealing');
      img.classList.add('hidden');
      if (fontsOk) canvas.classList.remove('hidden');
      img.removeAttribute('src');
      paintLabel();
    },
    /**
     * Swap the canvas for the exact cached PNG.
     * @param {{ url: string }} cache
     * @param {{ reveal?: boolean }} [opts]
     */
    showFinal(cache, opts = {}) {
      if (opts.reveal) hasMade = true;
      mode = 'final';
      img.src = cache.url;
      img.classList.remove('hidden');
      canvas.classList.add('hidden');
      if (opts.reveal) {
        frame.classList.remove('is-revealing');
        void frame.offsetWidth; // restart the CSS animation
        frame.classList.add('is-revealing');
        if (revealTimer) clearTimeout(revealTimer);
        revealTimer = setTimeout(() => frame.classList.remove('is-revealing'), 900);
      }
      paintLabel();
    },
    isFinal: () => mode === 'final',
  };
}
