// @ts-check
// Icons as Path2D, built in their own box (0,0)-(w,h) so callers translate first.

/**
 * Clean heart (round lobes, pointed bottom) filling a w x h box.
 * @param {number} w
 * @param {number} h
 * @returns {Path2D}
 */
export function heartPath(w, h) {
  const p = new Path2D();
  const X = (/** @type {number} */ u) => u * w;
  const Y = (/** @type {number} */ v) => v * h;
  p.moveTo(X(0.5), Y(1));
  p.bezierCurveTo(X(0.14), Y(0.74), X(0), Y(0.52), X(0), Y(0.3));
  p.bezierCurveTo(X(0), Y(0.12), X(0.13), Y(0), X(0.28), Y(0));
  p.bezierCurveTo(X(0.4), Y(0), X(0.47), Y(0.07), X(0.5), Y(0.17));
  p.bezierCurveTo(X(0.53), Y(0.07), X(0.6), Y(0), X(0.72), Y(0));
  p.bezierCurveTo(X(0.87), Y(0), X(1), Y(0.12), X(1), Y(0.3));
  p.bezierCurveTo(X(1), Y(0.52), X(0.86), Y(0.74), X(0.5), Y(1));
  p.closePath();
  return p;
}

/**
 * Plus sign as two rects in a size x size box.
 * @param {number} size
 * @param {number} bar bar thickness
 * @returns {Path2D}
 */
export function plusPath(size, bar) {
  const p = new Path2D();
  const o = (size - bar) / 2;
  p.rect(o, 0, bar, size);
  p.rect(0, o, size, bar);
  return p;
}

/**
 * Generic head-and-shoulders silhouette inside a size x size box (placeholder avatar).
 * @param {number} size
 * @returns {Path2D}
 */
export function silhouettePath(size) {
  const p = new Path2D();
  p.moveTo(size * 0.5 + size * 0.2, size * 0.38);
  p.arc(size * 0.5, size * 0.38, size * 0.2, 0, Math.PI * 2);
  p.closePath();
  p.moveTo(size * 0.1, size);
  p.bezierCurveTo(size * 0.1, size * 0.68, size * 0.3, size * 0.6, size * 0.5, size * 0.6);
  p.bezierCurveTo(size * 0.7, size * 0.6, size * 0.9, size * 0.68, size * 0.9, size);
  p.closePath();
  return p;
}
