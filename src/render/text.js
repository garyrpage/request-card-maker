// @ts-check
// Pure text helpers. No DOM, no canvas: the measuring function is injected.

/**
 * @typedef {(text: string) => number} Measure
 * @typedef {(text: string, size: number) => number} MeasureAt
 */

/**
 * Greedy word wrap. Explicit newlines start a new line. A single word wider than maxW gets its own
 * line (never split); the caller decides how to cope (shrink, clip).
 * @param {string} text
 * @param {number} maxW
 * @param {Measure} measure
 * @returns {string[]}
 */
export function wrapText(text, maxW, measure) {
  /** @type {string[]} */
  const lines = [];
  for (const para of String(text ?? '').split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && measure(candidate) > maxW) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

/**
 * Largest size in [minSize, maxSize] (whole px steps) at which text fits in maxW; never below minSize.
 * @param {string} text
 * @param {number} maxW
 * @param {number} maxSize
 * @param {number} minSize
 * @param {MeasureAt} measureAt
 * @returns {number}
 */
export function fitFontSize(text, maxW, maxSize, minSize, measureAt) {
  for (let size = Math.floor(maxSize); size > minSize; size--) {
    if (measureAt(text, size) <= maxW) return size;
  }
  return minSize;
}

/**
 * Upper-case for the title slot. toLocaleUpperCase keeps accents (mama with acute -> MAMA with acute).
 * @param {string} s
 */
export function upperTitle(s) {
  return String(s ?? '').normalize('NFC').toLocaleUpperCase('en');
}

/**
 * X offsets (relative to the origin) for drawing text one character at a time with manual letter
 * spacing. Uses prefix widths so kerning between pairs is preserved.
 * @param {string} text
 * @param {number} spacing extra px added after every character
 * @param {Measure} measure
 * @returns {number[]}
 */
export function charOffsets(text, spacing, measure) {
  const chars = Array.from(text);
  /** @type {number[]} */
  const out = [];
  let prefix = '';
  chars.forEach((ch, i) => {
    out.push(measure(prefix) + i * spacing);
    prefix += ch;
  });
  return out;
}

/**
 * Fit a name-bearing title (PLAN 5.2). `parts` = {before, name, after}, e.g. before 'TOUCH ', name
 * 'LUCIA', after "'S FETS" (already upper-cased; see titleParts in presets.js).
 * (1) shrink the whole string to fit, floor minSize; (2) if still too wide at minSize, ellipsis-truncate
 * the NAME only (keeps at least one name char). before/after are never altered.
 * @param {{ before: string, name: string, after: string }} parts
 * @param {number} maxW
 * @param {number} maxSize
 * @param {number} minSize
 * @param {MeasureAt} measureAt
 * @returns {{ text: string, size: number, truncated: boolean }}
 */
export function fitNameTitle(parts, maxW, maxSize, minSize, measureAt) {
  const { before, name, after } = parts;
  const full = before + name + after;
  if (measureAt(full, minSize) <= maxW) {
    return { text: full, size: fitFontSize(full, maxW, maxSize, minSize, measureAt), truncated: false };
  }
  const chars = Array.from(name);
  for (let keep = chars.length - 1; keep >= 1; keep--) {
    const text = before + chars.slice(0, keep).join('').trimEnd() + '…' + after;
    if (measureAt(text, minSize) <= maxW) return { text, size: minSize, truncated: true };
  }
  return { text: before + chars[0] + '…' + after, size: minSize, truncated: true };
}
