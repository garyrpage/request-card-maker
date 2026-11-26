// @ts-check
import { W, H, COLORS, FONTS, LAYOUT, DEFAULT_NAME, ELLIPSIS } from '../layout.js';
import { wrapText, fitFontSize, fitNameTitle, upperTitle, charOffsets } from './text.js';
import { getPreset, titleParts } from '../presets/presets.js';
import { heartPath, plusPath, silhouettePath } from './icons.js';
import { drawBackdrop } from './backdrop.js';
import { cropToSourceRect } from '../avatar/crop.js';

/**
 * Types only (state.js is owned by another module and is NOT imported at runtime). Every field except
 * name/title/body is optional so the spike-shaped state still renders.
 * @typedef {{ zoom: number, cx: number, cy: number }} Crop
 * @typedef {{ bitmap: ImageBitmap | null, crop: Crop }} AvatarState
 * @typedef {{ name: string, title: string, body: string, showTitle?: boolean, showBody?: boolean,
 *   template?: 'flat' | 'map', avatar?: AvatarState | null, presetId?: string | null,
 *   presetDirty?: boolean }} CardState
 * @typedef {Record<string, unknown>} CardAssets unused, kept for signature stability
 * @typedef {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} Ctx
 */

/**
 * Draw the whole card into ctx. Design space is W x H; `scale` maps it to canvas pixels.
 * Caller sizes the canvas to (W*scale) x (H*scale). Fonts must already be loaded.
 * @param {Ctx} ctx
 * @param {CardState} state
 * @param {CardAssets} [assets]
 * @param {number} [scale]
 */
export function drawCard(ctx, state, assets, scale = 1) {
  void assets;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  drawBackdrop(ctx, state.template || 'flat', W, H);
  drawRule(ctx);
  const a = LAYOUT.avatar;
  const av = state.avatar;
  drawAvatarTile(ctx, av && av.bitmap ? av.bitmap : null, av ? av.crop : undefined, a.x, a.y, a.size);
  if (state.showTitle !== false) drawTitle(ctx, state);
  drawSubLine(ctx, state);
  if (state.showBody !== false) drawBody(ctx, state);
  ctx.restore();
}

/**
 * Name used on the card: blank (or whitespace) falls back to the default (PLAN 5.2).
 * @param {string | undefined | null} name
 */
export function displayName(name) {
  const n = String(name ?? '').trim();
  return n || DEFAULT_NAME;
}

/** @param {Ctx} ctx */
function drawRule(ctx) {
  const r = LAYOUT.rule;
  ctx.fillStyle = COLORS.rule;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

/**
 * Avatar tile at (x, y) with side `size` in the CURRENT ctx units (border scales with size).
 * Shared by drawCard and the crop-editor preview so preview === export by construction.
 * With a bitmap: pink tile fill, image cropped via cropToSourceRect and clipped inside the border,
 * lighter border on top. Without: the vector placeholder silhouette.
 * @param {Ctx} ctx
 * @param {ImageBitmap | null | undefined} bitmap
 * @param {Crop | undefined} crop
 * @param {number} x
 * @param {number} y
 * @param {number} size
 */
export function drawAvatarTile(ctx, bitmap, crop, x, y, size) {
  const border = (LAYOUT.avatar.border * size) / LAYOUT.avatar.size;
  const ix = x + border;
  const iy = y + border;
  const is = size - border * 2;
  ctx.save();
  if (bitmap && bitmap.width > 0 && bitmap.height > 0) {
    ctx.fillStyle = COLORS.tile;
    ctx.fillRect(x, y, size, size);
    const r = cropToSourceRect(bitmap.width, bitmap.height, crop || { zoom: 1, cx: 0.5, cy: 0.5 });
    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, is, is);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, r.sx, r.sy, r.sw, r.sh, ix, iy, is, is);
    ctx.restore();
    // border on top: ring = outer square minus inner square (even-odd)
    ctx.fillStyle = COLORS.tileBorder;
    const ring = new Path2D();
    ring.rect(x, y, size, size);
    ring.rect(ix, iy, is, is);
    ctx.fill(ring, 'evenodd');
  } else {
    ctx.fillStyle = COLORS.tileBorder;
    ctx.fillRect(x, y, size, size);
    ctx.beginPath();
    ctx.rect(ix, iy, is, is);
    ctx.clip();
    ctx.fillStyle = COLORS.avatarBg;
    ctx.fillRect(ix, iy, is, is);
    ctx.translate(ix, iy);
    ctx.fillStyle = COLORS.avatarFg;
    ctx.fill(silhouettePath(is));
  }
  ctx.restore();
}

/**
 * Left side bearing correction: ink left = origin - actualBoundingBoxLeft, so origin = ink + abl.
 * @param {Ctx} ctx
 * @param {string} firstText
 * @param {number} inkLeft
 */
function originForInk(ctx, firstText, inkLeft) {
  return inkLeft + ctx.measureText(firstText).actualBoundingBoxLeft;
}

/**
 * Longest prefix of `text` (by code point) plus an ellipsis that fits maxW. Unchanged if it fits.
 * @param {string} text
 * @param {number} maxW
 * @param {(t: string) => number} measure
 */
function truncateToWidth(text, maxW, measure) {
  if (measure(text) <= maxW) return text;
  const chars = Array.from(text);
  for (let n = chars.length - 1; n > 0; n--) {
    const t = chars.slice(0, n).join('').trimEnd() + ELLIPSIS;
    if (measure(t) <= maxW) return t;
  }
  return ELLIPSIS;
}

/**
 * @param {Ctx} ctx
 * @param {CardState} state
 */
function drawTitle(ctx, state) {
  const L = LAYOUT.title;
  let text = upperTitle(state.title).trim();
  if (!text) return;
  const widthAt = (/** @type {string} */ t, /** @type {number} */ size) => {
    ctx.font = FONTS.title(size);
    const sp = size * L.spacingEm;
    return ctx.measureText(t).width + Math.max(0, Array.from(t).length - 1) * sp;
  };
  // Name-bearing preset titles (not hand-edited): shrink, then ellipsis-truncate the NAME only (PLAN 5.2).
  // Anything else: shrink to the 85% floor, then ellipsis-truncate the tail.
  /** @type {number} */
  let size;
  const preset = state.presetId && !state.presetDirty ? getPreset(state.presetId) : null;
  const parts = preset ? titleParts(preset, displayName(state.name)) : null;
  if (parts && parts.before + parts.name + parts.after === text) {
    const r = fitNameTitle(parts, L.maxWidth, L.size, L.minSize, widthAt);
    text = r.text;
    size = r.size;
  } else {
    size = fitFontSize(text, L.maxWidth, L.size, L.minSize, widthAt);
    text = truncateToWidth(text, L.maxWidth, (t) => widthAt(t, size));
  }
  ctx.font = FONTS.title(size);
  const spacing = size * L.spacingEm;
  const offs = charOffsets(text, spacing, (t) => ctx.measureText(t).width);
  const chars = Array.from(text);
  const x0 = originForInk(ctx, chars[0], L.inkLeft);
  ctx.fillStyle = COLORS.title;
  chars.forEach((ch, i) => {
    if (ch !== ' ') ctx.fillText(ch, x0 + offs[i], L.baseline);
  });
}

/**
 * @param {Ctx} ctx
 * @param {CardState} state
 */
function drawSubLine(ctx, state) {
  const P = LAYOUT.plus;
  ctx.fillStyle = COLORS.icon;
  ctx.save();
  ctx.translate(P.x, P.y);
  ctx.fill(plusPath(P.size, P.bar));
  ctx.restore();
  const Hh = LAYOUT.heart;
  ctx.save();
  ctx.translate(Hh.x, Hh.y);
  ctx.fill(heartPath(Hh.w, Hh.h));
  ctx.restore();

  const S = LAYOUT.sub;
  const name = displayName(state.name);
  const suffix = ' will appreciate this';
  const widthAt = (/** @type {string} */ t, /** @type {number} */ sz) => {
    ctx.font = FONTS.text(sz);
    return ctx.measureText(t).width;
  };
  const size = fitFontSize(name + suffix, S.maxWidth, S.size, S.minSize, widthAt);
  // Still too wide at the floor: ellipsise the NAME only, keep "will appreciate this" intact.
  const nameMax = S.maxWidth - widthAt(suffix, size);
  const shown = truncateToWidth(name, nameMax, (t) => widthAt(t, size));
  const text = shown + suffix;
  ctx.font = FONTS.text(size);
  ctx.fillStyle = COLORS.body;
  ctx.fillText(text, originForInk(ctx, text, S.inkLeft), S.baseline);
}

/**
 * Wrap to at most maxLines at `size`; null when it does not fit (too many lines or a line too wide).
 * @param {Ctx} ctx
 * @param {string} body
 * @param {number} size
 * @returns {string[] | null}
 */
function bodyLinesAt(ctx, body, size) {
  const B = LAYOUT.body;
  ctx.font = FONTS.text(size);
  const measure = (/** @type {string} */ t) => ctx.measureText(t).width;
  const lines = wrapText(body, B.maxWidth, measure);
  if (lines.length > B.maxLines) return null;
  if (lines.some((l) => measure(l) > B.maxWidth)) return null;
  return lines;
}

/**
 * @param {Ctx} ctx
 * @param {CardState} state
 */
function drawBody(ctx, state) {
  const B = LAYOUT.body;
  const body = String(state.body ?? '');
  if (!body.trim()) return;
  /** @type {string[] | null} */
  let lines = null;
  let size = B.size;
  for (; size >= B.minSize; size--) {
    lines = bodyLinesAt(ctx, body, size);
    if (lines) break;
  }
  if (!lines) {
    // Floor reached and still too long: keep line 1, ellipsise the remainder onto line 2.
    size = B.minSize;
    ctx.font = FONTS.text(size);
    const measure = (/** @type {string} */ t) => ctx.measureText(t).width;
    const all = wrapText(body, B.maxWidth, measure);
    const first = truncateToWidth(all[0], B.maxWidth, measure);
    lines = [first];
    if (all.length > 1 && first === all[0]) {
      const rest = all.slice(1).join(' ');
      lines.push(truncateToWidth(rest + ELLIPSIS, B.maxWidth, measure));
    }
  }
  if (!lines.length) return;
  ctx.font = FONTS.text(size);
  const x0 = originForInk(ctx, lines[0], B.inkLeft);
  ctx.fillStyle = COLORS.body;
  lines.slice(0, B.maxLines).forEach((line, i) => {
    ctx.fillText(line, x0, B.baselines[0] + i * B.lineHeight);
  });
}
