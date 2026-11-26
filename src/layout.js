// @ts-check
// All layout numbers live here. Design space is 1700x680 (W = 100%).
// Every number carries its source: "01 s1" = research/01-visual-spec.md section 1 (rectified ref1),
// "SPEC_INK" = the ink boxes below, "PLAN 5.2" = PLAN.md section 5.2, "spike" = tuned in Phase 0
// against headless Edge ink measurements (within 1.5% of W of the spec).
// Positions marked "inkLeft" are INK positions measured from the reference; card.js converts them
// to text origins using the glyph side bearing reported by measureText.
// Backdrop constants are NOT here: render/backdrop.js owns them.

export const W = 1700; // 01 s1 header: rectified card width
export const H = 680; // 01 s1 header: rectified card height (2.5:1)
export const EXPORT_SCALE = 2; // PLAN 5.1 / Q10: 3400x1360 export

export const COLORS = {
  navyA: '#0e1230', // 01 s2 --card-navy
  navyB: '#10203d', // 01 s2 option 1 gradient end
  rule: '#e06ab8', // 01 s2 --pink-rule
  tile: '#d84a86', // 01 s2 --pink-tile
  tileBorder: '#e985c9', // 01 s2 --pink-tile-border
  icon: '#e8508a', // 01 s2 --pink-icon (heart + plus)
  title: '#f5f3f7', // 01 s2 --text-title
  body: '#edebf0', // 01 s2 --text-body
  // placeholder avatar (vector silhouette, not a real portrait): 01 s4 "Placeholder variant (ref4)"
  avatarBg: '#3f3d68',
  avatarFg: '#6a67a0',
};

export const FONTS = {
  title: (/** @type {number} */ size) => `400 ${size}px "Bebas Neue"`, // 01 s3 title face
  text: (/** @type {number} */ size) => `500 ${size}px "Albert Sans"`, // 01 s3 sub + body face
};

/** Shrink floor for title, subline and body: 85% of the nominal size (PLAN 5.2). */
export const SHRINK_FLOOR = 0.85;

/** Name rules (PLAN 5.2 / 8): empty name falls back to this. */
export const DEFAULT_NAME = 'Lucia';
export const ELLIPSIS = '…';

export const LAYOUT = {
  panelGradientAngleDeg: 115, // 01 s2 option 1 (flat panel gradient angle)
  rule: { x: 0, y: 0, w: 1700, h: 12 }, // 01 s1 "Pink top rule" y 4-14 in the photo; spike: flush top, 12 px
  // 01 s1 avatar tile x 62-217, y 50-204 = 155x155; border ~4 px (01 s1 "Avatar border")
  avatar: { x: 62, y: 50, size: 155, border: 4 },
  // size: 01 s1 "~126 px"; baseline 188: SPEC_INK.title.y1 187 (+1 px stroke); inkLeft 255: SPEC_INK.title.x0;
  // spacingEm: 01 s3 "+0.03em" (spike tuned 0.034); maxWidth 1377 = W - 255 - 68 (right padding 68, 01 s1 wrap row)
  // minSize: PLAN 5.2 85% floor = 126 * 0.85 = 107.1 -> 107
  title: { inkLeft: 255, baseline: 188, size: 126, minSize: 107, spacingEm: 0.034, maxWidth: 1377 },
  // 01 s4 plus: 24x24 at x 68, y 301, bar ~6 px (25% of size)
  plus: { x: 68, y: 301, size: 24, bar: 6 },
  // 01 s4 heart: 52x49 at x 106 y 288 (SPEC_INK.heart; spike heightened to 51)
  heart: { x: 106, y: 288, w: 52, h: 51 },
  // inkLeft 201: SPEC_INK.sub.x0; baseline 343: SPEC_INK.sub.y1 342 (+1); size 84: spike (01 s1 says ~82, cap h 58);
  // minSize: PLAN 5.2 85% floor = 84 * 0.85 = 71.4 -> 72; maxWidth 1431 = W - 201 - 68
  sub: { inkLeft: 201, baseline: 343, size: 84, minSize: 72, maxWidth: 1431 },
  // inkLeft 76: SPEC_INK.body1.x0; baselines 490/596: 01 s1 line 1 baseline 489 + pitch 106; size 74: 01 s1;
  // lineHeight 106: 01 s1 "Body line pitch"; maxWidth 1564 = W - 2*68 (01 s1 "Wrap width", PLAN 5.2);
  // minSize: PLAN 5.2 85% floor = 74 * 0.85 = 62.9 -> 63; maxLines 2: PLAN 5.2
  body: { inkLeft: 76, baselines: [490, 596], size: 74, minSize: 63, lineHeight: 106, maxWidth: 1564, maxLines: 2 },
};

/** Expected ink boxes from research/01-visual-spec.md (rectified ref1) for verification. */
export const SPEC_INK = {
  title: { x0: 255, x1: 845, y0: 100, y1: 187 },
  sub: { x0: 201, x1: 1143, y0: 285, y1: 342 },
  body1: { x0: 76, x1: 1539, y0: 437, y1: 489 },
  body2: { x0: 73, x1: 1157, y1: 607 },
  heart: { x0: 106, x1: 158, y0: 288, y1: 337 },
  plus: { x0: 68, x1: 92, y0: 301, y1: 325 },
  avatar: { x0: 62, x1: 217, y0: 50, y1: 204 },
};
