// @ts-check
// CONTRACT (Wave 0, owned by the orchestrator): drawBackdrop paints the ENTIRE card background for a
// template across the full design space (0,0)-(w,h): 'flat' = navy gradient panel; 'map' = an own-drawn,
// procedural coastal-city map with the translucent navy panel composited over it. The pink rule, avatar
// and text are drawn afterwards by card.js. No raster assets, no game art, fully deterministic.
import { COLORS, LAYOUT } from '../layout.js';

/** @typedef {'flat' | 'map'} Template */
/** @typedef {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} Ctx */
/** @typedef {[number, number, number]} RGB */

// ---------------------------------------------------------------------------------------------
// Map constants (all map tuning lives here, not in layout.js)
// ---------------------------------------------------------------------------------------------
export const MAP_SEED = 20240611;
/** Panel opacity over the map (01-visual-spec section 2: ~85-90 %). */
export const PANEL_ALPHA = 0.88;
/** Panel base colours as RGB (same hexes as COLORS.navyA / navyB). */
export const PANEL_RGB = { a: /** @type {RGB} */ ([14, 18, 48]), b: /** @type {RGB} */ ([16, 32, 61]) };

/** Raw (pre-panel) map colours. */
export const MAP_PALETTE = {
  water: '#4a9fe6',
  waterDeep: '#3f8fdc',
  sand: '#e8d28f',
  sandEdge: '#f1e3ad',
  land: '#a8b3c8',
  landLight: '#bcc5d6',
  road: '#d2d8e4',
  avenue: '#e4e2d6',
  blocks: ['#2f63c9', '#3f78e0', '#5b92ea', '#4a82dd'],
  park: '#9fb0b8',
};

/** Shoreline geometry in fractions of the card (water is on the larger-x side of each curve). */
export const SHORE = {
  /** land/sand edge: x at top and bottom as a fraction of w */
  landTop: 0.46, landBottom: 0.1,
  /** sand/water edge */
  waterTop: 0.74, waterBottom: 0.36,
  waveAmp: 0.014, waveCycles: 1.6,
};
export const GRID = { pitch: 118, rotDeg: -24, road: 7, avenueRotDeg: 33, avenueW: 16 };

// ---------------------------------------------------------------------------------------------
// Pure helpers (unit-tested)
// ---------------------------------------------------------------------------------------------

/**
 * Seeded PRNG (mulberry32). Returns a function giving floats in [0,1).
 * @param {number} seed
 */
export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {string} hex '#rrggbb' */
export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return /** @type {RGB} */ ([(n >> 16) & 255, (n >> 8) & 255, n & 255]);
}

/**
 * Composite fg over bg with alpha (fg opacity), per channel, unrounded.
 * @param {RGB} fg
 * @param {RGB} bg
 * @param {number} alpha
 * @returns {RGB}
 */
export function compositeOver(fg, bg, alpha) {
  return /** @type {RGB} */ ([0, 1, 2].map((i) => fg[i] * alpha + bg[i] * (1 - alpha)));
}

/** @param {RGB} c WCAG relative luminance */
export function luminance(c) {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG contrast ratio.
 * @param {RGB} a
 * @param {RGB} b
 */
export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Every raw map colour as RGB, keyed by name (block tones expanded). */
export function mapPalette() {
  /** @type {Record<string, RGB>} */
  const out = {};
  for (const [k, v] of Object.entries(MAP_PALETTE)) {
    if (Array.isArray(v)) v.forEach((c, i) => (out[`${k}${i}`] = hexToRgb(c)));
    else out[k] = hexToRgb(v);
  }
  return out;
}

/** @param {unknown} t @returns {Template} */
export function normalizeTemplate(t) {
  return t === 'map' ? 'map' : 'flat';
}

/**
 * x of a shoreline curve at height y.
 * @param {number} w @param {number} h @param {number} y @param {number} topFrac @param {number} botFrac @param {number} phase
 */
export function shoreX(w, h, y, topFrac, botFrac, phase) {
  const t = y / h;
  const base = topFrac + (botFrac - topFrac) * t;
  return (base + SHORE.waveAmp * Math.sin(t * Math.PI * 2 * SHORE.waveCycles + phase)) * w;
}

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------

/**
 * Panel gradient (CSS-style linear-gradient(angle): line through the centre, length |W sin a| + |H cos a|).
 * @param {Ctx} ctx @param {number} w @param {number} h @param {string} c0 @param {string} c1
 */
function panelGradient(ctx, w, h, c0, c1) {
  const a = (LAYOUT.panelGradientAngleDeg * Math.PI) / 180;
  const len = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
  const dx = (Math.sin(a) * len) / 2;
  const dy = (-Math.cos(a) * len) / 2;
  const g = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
  g.addColorStop(0, c0);
  g.addColorStop(0.45, c0);
  g.addColorStop(1, c1);
  return g;
}

/** @param {Ctx} ctx @param {number} w @param {number} h */
function drawFlatPanel(ctx, w, h) {
  ctx.fillStyle = panelGradient(ctx, w, h, COLORS.navyA, COLORS.navyB);
  ctx.fillRect(0, 0, w, h);
}

/**
 * Translucent version of the same panel gradient, for compositing over the map.
 * @param {Ctx} ctx @param {number} w @param {number} h
 */
function drawTranslucentPanel(ctx, w, h) {
  const rgba = (/** @type {RGB} */ c) => `rgba(${c[0]},${c[1]},${c[2]},${PANEL_ALPHA})`;
  ctx.fillStyle = panelGradient(ctx, w, h, rgba(PANEL_RGB.a), rgba(PANEL_RGB.b));
  ctx.fillRect(0, 0, w, h);
}

/**
 * Closed polygon: everything left of a shoreline curve.
 * @param {Ctx} ctx @param {number} w @param {number} h @param {number} topFrac @param {number} botFrac @param {number} phase
 */
function leftOfShore(ctx, w, h, topFrac, botFrac, phase) {
  ctx.beginPath();
  ctx.moveTo(-50, -20);
  for (let y = -20; y <= h + 20; y += 10) ctx.lineTo(shoreX(w, h, y, topFrac, botFrac, phase), y);
  ctx.lineTo(-50, h + 20);
  ctx.closePath();
}

/**
 * Paint the raw map (no panel) at design size w x h into ctx (design-space units).
 * @param {Ctx} ctx @param {number} w @param {number} h
 */
export function drawMapLayer(ctx, w, h) {
  const rng = createRng(MAP_SEED);
  const P = MAP_PALETTE;

  // Water
  ctx.fillStyle = P.water;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = P.waterDeep;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(w * (0.7 + rng() * 0.3), h * (0.5 + rng() * 0.5), 90 + rng() * 120, 30 + rng() * 40, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sand (everything left of the water edge), with a paler wet-sand edge line
  leftOfShore(ctx, w, h, SHORE.waterTop, SHORE.waterBottom, 1.3);
  ctx.fillStyle = P.sand;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = P.sandEdge;
  ctx.beginPath();
  for (let y = -20; y <= h + 20; y += 10) {
    const x = shoreX(w, h, y, SHORE.waterTop, SHORE.waterBottom, 1.3) - 5;
    if (y === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Land (everything left of the land edge)
  leftOfShore(ctx, w, h, SHORE.landTop, SHORE.landBottom, 0.2);
  ctx.fillStyle = P.land;
  ctx.fill();

  // City grid, clipped to land
  ctx.save();
  leftOfShore(ctx, w, h, SHORE.landTop, SHORE.landBottom, 0.2);
  ctx.clip();
  ctx.translate(w * 0.3, h * 0.5);
  ctx.rotate((GRID.rotDeg * Math.PI) / 180);
  const pitch = GRID.pitch;
  const span = Math.hypot(w, h);
  const n = Math.ceil(span / pitch / 2) + 1;
  for (let gy = -n; gy <= n; gy++) {
    for (let gx = -n; gx <= n; gx++) {
      const cx = gx * pitch;
      const cy = gy * pitch;
      const r = rng();
      const inset = GRID.road / 2 + 5;
      if (r < 0.2) {
        ctx.fillStyle = P.landLight;
        ctx.fillRect(cx + inset, cy + inset, pitch - inset * 2, pitch - inset * 2);
      } else if (r < 0.28) {
        ctx.fillStyle = P.park;
        ctx.fillRect(cx + inset, cy + inset, pitch - inset * 2, pitch - inset * 2);
      } else if (r < 0.8) {
        const k = 1 + Math.floor(rng() * 3);
        for (let b = 0; b < k; b++) {
          const bw = 22 + rng() * (pitch - 52);
          const bh = 18 + rng() * (pitch - 52);
          const bx = cx + inset + rng() * (pitch - inset * 2 - bw);
          const by = cy + inset + rng() * (pitch - inset * 2 - bh);
          ctx.fillStyle = P.blocks[Math.floor(rng() * P.blocks.length)];
          ctx.fillRect(bx, by, bw, bh);
        }
      }
    }
  }
  // thin pale grid roads
  ctx.strokeStyle = P.road;
  ctx.lineWidth = GRID.road;
  ctx.beginPath();
  for (let i = -n; i <= n; i++) {
    ctx.moveTo(i * pitch, -n * pitch); ctx.lineTo(i * pitch, n * pitch);
    ctx.moveTo(-n * pitch, i * pitch); ctx.lineTo(n * pitch, i * pitch);
  }
  ctx.stroke();
  ctx.restore();

  // Diagonal avenues (clipped to land too)
  ctx.save();
  leftOfShore(ctx, w, h, SHORE.landTop, SHORE.landBottom, 0.2);
  ctx.clip();
  ctx.strokeStyle = P.avenue;
  ctx.lineWidth = GRID.avenueW;
  ctx.lineCap = 'round';
  ctx.translate(w * 0.35, h * 0.45);
  ctx.rotate((GRID.avenueRotDeg * Math.PI) / 180);
  for (const off of [-260, -60, 190]) {
    ctx.beginPath();
    ctx.moveTo(-span, off);
    ctx.lineTo(span, off);
    ctx.stroke();
  }
  ctx.restore();

  // A few small buildings on the beach strip
  ctx.fillStyle = P.blocks[1];
  for (let i = 0; i < 4; i++) {
    const y = (0.1 + rng() * 0.8) * h;
    const x = shoreX(w, h, y, SHORE.landTop, SHORE.landBottom, 0.2) + 25 + rng() * 40;
    ctx.fillRect(x, y, 22 + rng() * 26, 18 + rng() * 22);
  }
}

/** @type {Map<string, any>} */
const cache = new Map();

/** @param {number} pw @param {number} ph @returns {any} */
function makeCanvas(pw, ph) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(pw, ph);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = pw; c.height = ph;
    return c;
  }
  return null;
}

/**
 * Draw the map layer through a cached bitmap keyed by (w, h, device scale).
 * @param {Ctx} ctx @param {number} w @param {number} h
 */
function blitMap(ctx, w, h) {
  const scale = typeof ctx.getTransform === 'function' ? (ctx.getTransform() || {}).a || 1 : 1;
  const key = `${w}x${h}@${scale}`;
  let layer = cache.get(key);
  if (!layer) {
    layer = makeCanvas(Math.ceil(w * scale), Math.ceil(h * scale));
    if (!layer) {
      drawMapLayer(ctx, w, h); // no canvas factory (tests / odd hosts): draw directly
      return;
    }
    const lctx = layer.getContext('2d');
    lctx.scale(scale, scale);
    drawMapLayer(lctx, w, h);
    if (cache.size > 6) cache.clear();
    cache.set(key, layer);
  }
  ctx.drawImage(layer, 0, 0, w, h);
}

/**
 * @param {Ctx} ctx context already transformed to design space
 * @param {Template} template
 * @param {number} w design width (1700)
 * @param {number} h design height (680)
 */
export function drawBackdrop(ctx, template, w, h) {
  if (normalizeTemplate(template) === 'map') {
    blitMap(ctx, w, h);
    drawTranslucentPanel(ctx, w, h);
    return;
  }
  drawFlatPanel(ctx, w, h);
}
