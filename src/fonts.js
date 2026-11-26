// @ts-check
import { FONTS } from './layout.js';

// Includes the acute A (latin subset) and the L-stroke pair (latin-ext subset) so both vendored
// unicode-range files load (PLAN 5.3).
const SAMPLE = 'Lucia MAMÁ Łł Áá';

/**
 * @typedef {{ ok: boolean, titleLoaded: boolean, textLoaded: boolean, titleCanary: boolean,
 *   textCanary: boolean, error: string }} FontStatus
 */

/**
 * Load both faces explicitly (canvas never triggers loads itself) and verify the real fonts are in use
 * by comparing a measured width against a monospace and a sans-serif fallback.
 * @returns {Promise<FontStatus>}
 */
export async function loadFonts() {
  /** @type {FontStatus} */
  const st = { ok: false, titleLoaded: false, textLoaded: false, titleCanary: false, textCanary: false, error: '' };
  try {
    const t = await document.fonts.load(FONTS.title(126), SAMPLE);
    const b = await document.fonts.load(FONTS.text(82), SAMPLE);
    await document.fonts.ready;
    st.titleLoaded = t.length > 0 && document.fonts.check(FONTS.title(126), SAMPLE);
    st.textLoaded = b.length > 0 && document.fonts.check(FONTS.text(82), SAMPLE);
    st.titleCanary = canary(FONTS.title(126), 'PICK UP MAMÁ');
    st.textCanary = canary(FONTS.text(82), 'Lucia will appreciate this');
    st.ok = st.titleLoaded && st.textLoaded && st.titleCanary && st.textCanary;
    if (!st.ok) st.error = 'Fonts did not load (canvas would silently use a fallback font).';
  } catch (e) {
    st.error = `Font loading threw: ${e instanceof Error ? e.message : String(e)}`;
  }
  return st;
}

/**
 * True when text measured in the wanted font differs from both monospace and sans-serif fallbacks.
 * @param {string} font e.g. '400 126px "Bebas Neue"'
 * @param {string} text
 */
function canary(font, text) {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return false;
  const size = font.match(/(\d+)px/)?.[1] ?? '40';
  const weight = font.split(' ')[0];
  ctx.font = font;
  const w = ctx.measureText(text).width;
  ctx.font = `${weight} ${size}px monospace`;
  const mono = ctx.measureText(text).width;
  ctx.font = `${weight} ${size}px sans-serif`;
  const sans = ctx.measureText(text).width;
  return Math.abs(w - mono) > 1 && Math.abs(w - sans) > 1;
}

/**
 * Synchronous convenience: true when both faces are loaded and usable right now.
 * Cheap enough to call before every draw; does not replace the one-off loadFonts() canary gate.
 * @returns {boolean}
 */
export function fontsReady() {
  try {
    return document.fonts.check(FONTS.title(126), SAMPLE) && document.fonts.check(FONTS.text(82), SAMPLE);
  } catch {
    return false;
  }
}
