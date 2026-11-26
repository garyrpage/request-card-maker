// @ts-check
// CONTRACT (Wave 0, orchestrator). Pure crop maths shared by the card renderer and the crop editor,
// so preview crop === export crop by construction. Agent C owns this file from here on (may add
// helpers and tests) but must NOT change these signatures or semantics.

/** @typedef {{ zoom: number, cx: number, cy: number }} Crop zoom >= 1; (cx, cy) = centre of the crop square in the source image, normalised 0..1 */
/** @typedef {{ sx: number, sy: number, sw: number, sh: number }} SrcRect */

export const MAX_ZOOM = 8;

/**
 * Clamp a crop so the square always lies fully inside the image (no empty gaps in the tile).
 * @param {number} imgW @param {number} imgH @param {Crop} crop @returns {Crop}
 */
export function clampCrop(imgW, imgH, crop) {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, Number.isFinite(crop.zoom) ? crop.zoom : 1));
  const s = Math.min(imgW, imgH) / zoom;
  const hx = s / 2 / imgW;
  const hy = s / 2 / imgH;
  const cx = Math.min(1 - hx, Math.max(hx, Number.isFinite(crop.cx) ? crop.cx : 0.5));
  const cy = Math.min(1 - hy, Math.max(hy, Number.isFinite(crop.cy) ? crop.cy : 0.5));
  return { zoom, cx, cy };
}

/**
 * Source rectangle (a square) for drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) into a square tile.
 * @param {number} imgW @param {number} imgH @param {Crop} crop @returns {SrcRect}
 */
export function cropToSourceRect(imgW, imgH, crop) {
  const c = clampCrop(imgW, imgH, crop);
  const s = Math.min(imgW, imgH) / c.zoom;
  return { sx: c.cx * imgW - s / 2, sy: c.cy * imgH - s / 2, sw: s, sh: s };
}

/** @returns {Crop} */
export function defaultCrop() {
  return { zoom: 1, cx: 0.5, cy: 0.5 };
}

// ---- Agent C additions (do not alter the contract above) ----

/**
 * Pan by a pointer drag. The image follows the pointer, so the crop centre moves the opposite way.
 * dxFrac/dyFrac are the screen delta as a fraction of the (square) preview size.
 * @param {Crop} crop @param {number} imgW @param {number} imgH @param {number} dxFrac @param {number} dyFrac @returns {Crop}
 */
export function applyDrag(crop, imgW, imgH, dxFrac, dyFrac) {
  const c = clampCrop(imgW, imgH, crop);
  const s = Math.min(imgW, imgH) / c.zoom; // crop square side in source px
  const dx = Number.isFinite(dxFrac) ? dxFrac : 0;
  const dy = Number.isFinite(dyFrac) ? dyFrac : 0;
  return clampCrop(imgW, imgH, { zoom: c.zoom, cx: c.cx - (dx * s) / imgW, cy: c.cy - (dy * s) / imgH });
}

/**
 * Zoom about the current centre, clamped to 1..MAX_ZOOM and to the image.
 * @param {Crop} crop @param {number} imgW @param {number} imgH @param {number} newZoom @returns {Crop}
 */
export function applyZoom(crop, imgW, imgH, newZoom) {
  const c = clampCrop(imgW, imgH, crop);
  return clampCrop(imgW, imgH, { zoom: newZoom, cx: c.cx, cy: c.cy });
}

/** Zoom (1..MAX_ZOOM) to slider value 0..100 (logarithmic, so each step feels even). @param {number} zoom */
export function zoomToSlider(zoom) {
  const z = Math.min(MAX_ZOOM, Math.max(1, Number.isFinite(zoom) ? zoom : 1));
  return (Math.log(z) / Math.log(MAX_ZOOM)) * 100;
}

/** Slider value 0..100 to zoom (1..MAX_ZOOM). @param {number} v */
export function sliderToZoom(v) {
  const t = Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0)) / 100;
  return Math.pow(MAX_ZOOM, t);
}
