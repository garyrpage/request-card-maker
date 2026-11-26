// @ts-check
// Presets and token expansion. Pure module, no DOM. Tokens: {name} and {name's} (possessive).
// FETS is the house spelling (confirmed 2026-11-26): never "fix" it.

export const TITLE_CAP = 20;
export const BODY_CAP = 90;
export const NAME_CAP = 20;
export const DEFAULT_NAME = 'Lucia';

/** @typedef {{ id: string, title: string, body: string }} Preset */

/** @type {Preset[]} */
export const PRESETS = [
  { id: 'do-the-dishes', title: 'DO THE DISHES', body: 'Wash up before the pile becomes a lifestyle. {name} will notice.' },
  { id: 'take-out-the-bins', title: 'TAKE OUT THE BINS', body: "Bins go out tonight so {name} doesn't have to ask twice." },
  { id: 'pick-up-takeaway', title: 'PICK UP TAKEAWAY', body: "Collect the order and get it home while it's still hot." },
  { id: 'airport-run', title: 'AIRPORT RUN', body: "Pick up {name's} mother at the airport and carry every single bag." },
  { id: 'fold-the-laundry', title: 'FOLD THE LAUNDRY', body: 'Fold the clean laundry that has lived on the chair for a week.' },
  { id: 'feed-the-boys', title: 'FEED THE BOYS', body: 'Top up the seed and water before the lovebirds file a formal complaint.' },
  { id: 'cook-dinner', title: 'COOK DINNER', body: 'Make dinner from scratch. Toast does not count.' },
  { id: 'coffee-run', title: 'COFFEE RUN', body: "Get {name's} usual coffee and bring it home without spilling it." },
  { id: 'touch-fets', title: "TOUCH {name's} FETS", body: 'Foot rub duty. No questions, no commentary, no stopping early.' },
  { id: 'find-glasses', title: "FIND {name's} GLASSES", body: "They are on {name's} head. Check there first." },
];

/**
 * 'Lucia' -> "Lucia's", 'Lucas' -> "Lucas'". Empty/blank -> "Lucia's".
 * @param {string} name
 */
export function possessive(name) {
  const n = String(name ?? '').trim() || DEFAULT_NAME;
  return /s$/i.test(n) ? `${n}'` : `${n}'s`;
}

/**
 * Truncate on a word boundary with an ellipsis so the result is <= cap chars.
 * @param {string} text
 * @param {number} cap
 */
export function truncateWords(text, cap) {
  if (text.length <= cap) return text;
  let cut = text.slice(0, cap - 1);
  const sp = cut.lastIndexOf(' ');
  if (sp > 0 && text[cap - 1] !== ' ') cut = cut.slice(0, sp);
  return cut.replace(/[\s.,;:!?-]+$/, '') + '…';
}

/** @param {string} s @param {string} name */
function sub(s, name) {
  const n = String(name ?? '').trim() || DEFAULT_NAME;
  return s.replace(/\{name's\}/g, () => possessive(n)).replace(/\{name\}/g, () => n);
}

/**
 * Expand tokens. Title is upper-cased (name-bearing titles are exempt from the 20-char cap and fitted
 * by fitNameTitle). A body over 90 chars is truncated on a word boundary with an ellipsis (PLAN 8).
 * @param {Preset} preset
 * @param {string} name
 * @returns {{ title: string, body: string }}
 */
export function expandPreset(preset, name) {
  return {
    title: sub(preset.title, name).toLocaleUpperCase('en'),
    body: truncateWords(sub(preset.body, name), BODY_CAP),
  };
}

/**
 * Title split around the name for fitNameTitle: {before, name, after}. Only the first name token is
 * treated as the name portion; the possessive suffix stays in `after`. Null if no token.
 * @param {Preset} preset
 * @param {string} name
 * @returns {{ before: string, name: string, after: string } | null}
 */
export function titleParts(preset, name) {
  const m = /\{name(?:'s)?\}/.exec(preset.title);
  if (!m) return null;
  const n = String(name ?? '').trim() || DEFAULT_NAME;
  const poss = m[0] === '{name}' ? '' : possessive(n).slice(n.length);
  const up = (/** @type {string} */ s) => s.toLocaleUpperCase('en');
  return {
    before: up(sub(preset.title.slice(0, m.index), n)),
    name: up(n),
    after: up(poss + sub(preset.title.slice(m.index + m[0].length), n)),
  };
}

/** @param {string} id */
export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) ?? null;
}

/** True if the preset title carries a name token. @param {Preset} p */
export function isNameBearing(p) {
  return /\{name(?:'s)?\}/.test(p.title);
}
