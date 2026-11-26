// @ts-check
// Small square crop preview with pan / zoom. Pure maths lives in crop.js; drawing is delegated to the
// injected drawTile (card.js drawAvatarTile) so preview === export.
//
// CSS class names (Agent E styles them; this module adds nothing to styles.css):
//   .crop-editor-canvas               the preview canvas (class added here)
//   .crop-editor-canvas.is-dragging   while a pointer drag is active
//   style :focus-visible on .crop-editor-canvas for the keyboard focus ring
// The canvas gets role="application", tabindex=0, an aria-label and inline touch-action:none.
// Keys when focused: arrows pan, + or = zoom in, - zoom out.

import { clampCrop, applyDrag, applyZoom, MAX_ZOOM } from './crop.js';

export { applyDrag, applyZoom, zoomToSlider, sliderToZoom } from './crop.js';

const ARIA_LABEL = 'Photo crop: drag to move, scroll or use plus and minus to zoom';
const KEY_PAN = 0.05; // fraction of the preview per arrow press
const KEY_ZOOM = 1.15; // multiplicative step per +/- press
const WHEEL_ZOOM_PER_PX = 0.0015; // exp() rate per wheel deltaY pixel

/**
 * @typedef {import('./crop.js').Crop} Crop
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   getBitmap: () => (ImageBitmap|null),
 *   getCrop: () => Crop,
 *   onCrop: (crop: Crop) => void,
 *   drawTile: (ctx: CanvasRenderingContext2D, bitmap: ImageBitmap|null, crop: Crop, x: number, y: number, size: number) => void,
 * }} opts
 * @returns {{ redraw: () => void, destroy: () => void }}
 */
export function createCropEditor({ canvas, getBitmap, getCrop, onCrop, drawTile }) {
  canvas.classList.add('crop-editor-canvas');
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', ARIA_LABEL);
  if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0;
  canvas.style.touchAction = 'none';

  /** @type {Map<number,{x:number,y:number}>} */
  const pointers = new Map();
  let pinchDist = 0;

  function redraw() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawTile(ctx, getBitmap(), getCrop(), 0, 0, Math.min(canvas.width, canvas.height));
  }

  /** @param {(bmp: ImageBitmap, c: Crop) => Crop} fn */
  function change(fn) {
    const bmp = getBitmap();
    if (!bmp) return;
    onCrop(fn(bmp, clampCrop(bmp.width, bmp.height, getCrop())));
    redraw();
  }

  function currentPinch() {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** @param {PointerEvent} e */
  function onDown(e) {
    if (!getBitmap()) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    canvas.classList.add('is-dragging');
    if (pointers.size === 2) pinchDist = currentPinch();
  }

  /** @param {PointerEvent} e */
  function onMove(e) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const rect = canvas.getBoundingClientRect();
    const size = Math.min(rect.width, rect.height) || 1;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const d = currentPinch();
      if (pinchDist > 0 && d > 0) {
        const k = d / pinchDist;
        change((b, c) => applyZoom(c, b.width, b.height, c.zoom * k));
      }
      pinchDist = d;
    } else if (pointers.size === 1) {
      change((b, c) => applyDrag(c, b.width, b.height, dx / size, dy / size));
    }
  }

  /** @param {PointerEvent} e */
  function onUp(e) {
    pointers.delete(e.pointerId);
    pinchDist = 0;
    if (pointers.size === 0) canvas.classList.remove('is-dragging');
  }

  /** @param {WheelEvent} e */
  function onWheel(e) {
    if (!getBitmap()) return;
    e.preventDefault();
    const k = Math.exp(-e.deltaY * WHEEL_ZOOM_PER_PX);
    change((b, c) => applyZoom(c, b.width, b.height, c.zoom * k));
  }

  /** @param {KeyboardEvent} e */
  function onKey(e) {
    if (!getBitmap()) return;
    let handled = true;
    switch (e.key) {
      // Arrow right shows more of the right of the photo (image slides left) = negative drag.
      case 'ArrowLeft': change((b, c) => applyDrag(c, b.width, b.height, KEY_PAN, 0)); break;
      case 'ArrowRight': change((b, c) => applyDrag(c, b.width, b.height, -KEY_PAN, 0)); break;
      case 'ArrowUp': change((b, c) => applyDrag(c, b.width, b.height, 0, KEY_PAN)); break;
      case 'ArrowDown': change((b, c) => applyDrag(c, b.width, b.height, 0, -KEY_PAN)); break;
      case '+': case '=': change((b, c) => applyZoom(c, b.width, b.height, Math.min(MAX_ZOOM, c.zoom * KEY_ZOOM))); break;
      case '-': case '_': change((b, c) => applyZoom(c, b.width, b.height, c.zoom / KEY_ZOOM)); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('keydown', onKey);

  redraw();

  return {
    redraw,
    destroy() {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('keydown', onKey);
      canvas.classList.remove('crop-editor-canvas', 'is-dragging');
    },
  };
}
