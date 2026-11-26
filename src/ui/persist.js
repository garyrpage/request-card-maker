// @ts-check
// Remembers the name and the last preset id ONLY (never the photo). Everything is try/catch: storage may
// be unavailable (private window, blocked site data).
import { setName, applyPreset } from '../state.js';
import { getPreset } from '../presets/presets.js';

const KEY = 'lucia-card-maker.v1';

/** @returns {{ name?: string, presetId?: string } | null} */
function read() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

/**
 * Apply any saved name / preset on top of the default state.
 * @param {import('../state.js').State} base
 * @returns {import('../state.js').State}
 */
export function restore(base) {
  const saved = read();
  if (!saved) return base;
  let s = base;
  if (typeof saved.name === 'string') s = setName(s, saved.name);
  if (typeof saved.presetId === 'string' && getPreset(saved.presetId)) s = applyPreset(s, saved.presetId);
  return s;
}

/** @param {import('../state.js').State} state */
export function save(state) {
  try {
    const prev = read();
    const presetId = state.presetId || (prev && prev.presetId) || undefined;
    window.localStorage.setItem(KEY, JSON.stringify({ name: state.name, presetId }));
  } catch { /* storage unavailable */ }
}

export function clear() {
  try { window.localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}
