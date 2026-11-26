// @ts-check
// App state: a tiny store plus pure transition helpers. No DOM.
import { defaultCrop } from './avatar/crop.js';
import { PRESETS, expandPreset, getPreset, isNameBearing, TITLE_CAP, BODY_CAP, NAME_CAP, DEFAULT_NAME } from './presets/presets.js';

/** @typedef {import('./avatar/crop.js').Crop} Crop */
/**
 * @typedef {{
 *   name: string, title: string, body: string, showTitle: boolean, showBody: boolean,
 *   template: 'flat'|'map', avatar: { bitmap: ImageBitmap|null, crop: Crop },
 *   presetId: string|null, presetDirty: boolean
 * }} State
 */

/** Name shown on the card: 'Lucia' when blank. @param {{name: string}} state */
export function displayName(state) {
  return String(state.name ?? '').trim() || DEFAULT_NAME;
}

/** @returns {State} */
export function defaultState() {
  const id = 'airport-run';
  const preset = /** @type {import('./presets/presets.js').Preset} */ (getPreset(id) ?? PRESETS[0]);
  const { title, body } = expandPreset(preset, DEFAULT_NAME);
  return {
    name: DEFAULT_NAME, title, body, showTitle: true, showBody: true, template: 'flat',
    avatar: { bitmap: null, crop: defaultCrop() }, presetId: id, presetDirty: false,
  };
}

/**
 * @param {State} [initial]
 */
export function createStore(initial = defaultState()) {
  let state = initial;
  let ver = 0;
  /** @type {Set<(s: State) => void>} */
  const subs = new Set();
  return {
    get: () => state,
    /** @param {Partial<State>} patch */
    set(patch) {
      state = { ...state, ...patch };
      ver += 1;
      for (const fn of [...subs]) fn(state);
    },
    /** @param {(s: State) => void} fn */
    subscribe(fn) {
      subs.add(fn);
      return () => { subs.delete(fn); };
    },
    version: () => ver,
  };
}

/** @param {State} state @param {string} presetId @returns {State} */
export function applyPreset(state, presetId) {
  const preset = getPreset(presetId);
  if (!preset) return state;
  const { title, body } = expandPreset(preset, displayName(state));
  return { ...state, title, body, presetId, presetDirty: false };
}

/**
 * Edit title/body with caps. The untouched expanded text of a name-bearing preset title is exempt from
 * the 20-char cap; anything else is capped (title 20, body 90). presetDirty is true whenever title or
 * body differs from the expanded preset (or there is no preset).
 * @param {State} state @param {'title'|'body'} field @param {string} value @returns {State}
 */
export function editField(state, field, value) {
  const preset = state.presetId ? getPreset(state.presetId) : null;
  const expanded = preset ? expandPreset(preset, displayName(state)) : null;
  let v = String(value ?? '');
  const exempt = !!expanded && !!preset && field === 'title' && isNameBearing(preset) && v === expanded.title;
  if (!exempt) v = Array.from(v).slice(0, field === 'title' ? TITLE_CAP : BODY_CAP).join('');
  const next = { ...state, [field]: v };
  const dirty = !expanded || next.title !== expanded.title || next.body !== expanded.body;
  return { ...next, presetDirty: dirty };
}

/** @param {State} state @param {string} name @returns {State} */
export function setName(state, name) {
  const capped = Array.from(String(name ?? '')).slice(0, NAME_CAP).join('');
  const next = { ...state, name: capped };
  const preset = state.presetId ? getPreset(state.presetId) : null;
  if (preset && !state.presetDirty) {
    const { title, body } = expandPreset(preset, displayName(next));
    return { ...next, title, body };
  }
  return next;
}
