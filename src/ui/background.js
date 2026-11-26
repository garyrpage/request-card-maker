// @ts-check
// App-page backdrop: our own procedural coastal map (drawMapLayer), painted ONCE to a viewport-sized canvas,
// then pushed into the app's navy / violet / hot-pink palette so it reads as a dusk-over-the-coast
// wallpaper. No animation loop (the optional slow drift is pure CSS on the finished canvas). Any failure
// leaves the plain CSS gradient on .bg-layer in place.
import { drawMapLayer, shoreX, SHORE } from '../render/backdrop.js';

const MAX_W = 1600; // canvas pixel cap: it is blurred and upscaled on purpose, so this is plenty
const DEBOUNCE_MS = 200;

/** @param {HTMLCanvasElement} cv @param {number} cssW @param {number} cssH */
export function paintBackground(cv, cssW, cssH) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.min(MAX_W, Math.round(cssW * dpr * 0.75)));
  const h = Math.max(320, Math.round((w * cssH) / cssW));
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) throw new Error('no 2d context');

  // Map drawn in a design space ~1900 wide (1000 on narrow screens so blocks stay readable as shapes).
  const dw = w < 900 ? 1000 : 1900;
  const k = w / dw;
  const dh = h / k;
  ctx.save();
  ctx.scale(k, k);
  drawMapLayer(ctx, dw, dh);
  ctx.restore();

  // 1. Strip it to a single violet hue (keeps the grid/blocks as luminance only), then sink it into navy.
  ctx.globalCompositeOperation = 'color';
  ctx.fillStyle = '#5a3aa6';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(9, 11, 36, 0.66)';
  ctx.fillRect(0, 0, w, h);

  // 2. Dusk wash: violet high, deep navy low.
  const wash = ctx.createLinearGradient(0, 0, w * 0.35, h);
  wash.addColorStop(0, 'rgba(92, 40, 150, 0.40)');
  wash.addColorStop(0.55, 'rgba(30, 24, 96, 0.18)');
  wash.addColorStop(1, 'rgba(6, 8, 28, 0.55)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);

  // 3. Shoreline light streak: the sand/water edge of the map, lit hot pink, echoing the card's pink rule.
  const edge = (/** @type {number} */ y) => shoreX(dw, dh, y, SHORE.waterTop, SHORE.waterBottom, 1.3) * k;
  const path = () => {
    ctx.beginPath();
    for (let y = -20; y <= dh + 20; y += 10) {
      const x = edge(y);
      if (y === -20) ctx.moveTo(x, y * k); else ctx.lineTo(x, y * k);
    }
  };
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(255, 60, 150, 0.9)';
  ctx.shadowBlur = w * 0.07;
  ctx.strokeStyle = 'rgba(255, 70, 160, 0.22)';
  ctx.lineWidth = Math.max(6, w * 0.012);
  path();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 190, 225, 0.10)';
  ctx.lineWidth = Math.max(1.5, w * 0.0012);
  path();
  ctx.stroke();
  // Wide soft halo on the water side of the shore.
  const halo = ctx.createLinearGradient(edge(dh / 2) - w * 0.05, 0, edge(dh / 2) + w * 0.4, 0);
  halo.addColorStop(0, 'rgba(210, 40, 130, 0.20)');
  halo.addColorStop(1, 'rgba(210, 40, 130, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowColor = 'transparent';

  // 4. Vignette: pull the eye to the centre column.
  const vg = ctx.createRadialGradient(w * 0.5, h * 0.42, Math.min(w, h) * 0.15, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62);
  vg.addColorStop(0, 'rgba(6, 7, 24, 0.10)');
  vg.addColorStop(0.6, 'rgba(6, 7, 24, 0.45)');
  vg.addColorStop(1, 'rgba(4, 5, 16, 0.85)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

/** Mount the backdrop into #bg (if present). Never throws. */
export function initBackground() {
  try {
    const host = document.getElementById('bg');
    if (!host) return;
    const cv = document.createElement('canvas');
    cv.className = 'bg-canvas';
    host.appendChild(cv);
    let lastW = 0;
    let lastH = 0;
    const render = () => {
      try {
        const cssW = window.innerWidth;
        const cssH = window.innerHeight;
        // Mobile browsers resize the viewport as the URL bar hides: ignore small height-only changes.
        if (lastW === cssW && Math.abs(cssH - lastH) < lastH * 0.15) return;
        lastW = cssW;
        lastH = cssH;
        paintBackground(cv, cssW, cssH);
        host.classList.add('is-ready');
      } catch {
        host.classList.remove('is-ready');
      }
    };
    render();
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let t;
    window.addEventListener('resize', () => {
      clearTimeout(t);
      t = setTimeout(render, DEBOUNCE_MS);
    });
  } catch {
    /* plain CSS gradient stays */
  }
}
