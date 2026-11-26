// @ts-check
// Form sections 1-4 (Who / Face / What / Look). Reads and writes the store only; no export logic.
import { PRESETS, getPreset, isNameBearing, possessive, TITLE_CAP, BODY_CAP } from '../presets/presets.js';
import { applyPreset, editField, setName, displayName } from '../state.js';
import { loadImageFromFile, attachDropZone, attachPaste, AvatarError } from '../avatar/load.js';
import { createCropEditor, applyZoom, zoomToSlider, sliderToZoom } from '../avatar/cropEditor.js';
import { defaultCrop } from '../avatar/crop.js';
import { drawAvatarTile } from '../render/card.js';
import { drawBackdrop } from '../render/backdrop.js';
import { byId, h } from './dom.js';
import { initDevice } from './device.js';

/** @typedef {import('../state.js').State} State */

const TEMPLATES = /** @type {const} */ ([
  { id: 'flat', label: 'Flat navy' },
  { id: 'map', label: 'Map' },
]);

/**
 * Sentence-case chip label from a preset title template, with the name filled in (shortened for chips).
 * @param {import('../presets/presets.js').Preset} p
 * @param {string} name
 */
function chipLabel(p, name) {
  const chars = Array.from(name);
  const short = chars.length > 10 ? `${chars.slice(0, 9).join('')}…` : name;
  const lower = p.title.toLowerCase();
  const sentence = lower.charAt(0).toUpperCase() + lower.slice(1);
  return sentence.replace(/\{name's\}/g, () => possessive(short));
}

/**
 * Arrow-key navigation for a radiogroup of role=radio buttons (roving tabindex). Arrow keys move focus
 * and select, like native radios.
 * @param {HTMLElement} group
 */
function wireRadioKeys(group) {
  group.addEventListener('keydown', (e) => {
    const radios = /** @type {HTMLElement[]} */ ([...group.querySelectorAll('[role="radio"]')]);
    const i = radios.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (i < 0) return;
    let n = i;
    switch (e.key) {
      case 'ArrowRight': case 'ArrowDown': n = (i + 1) % radios.length; break;
      case 'ArrowLeft': case 'ArrowUp': n = (i - 1 + radios.length) % radios.length; break;
      case 'Home': n = 0; break;
      case 'End': n = radios.length - 1; break;
      default: return;
    }
    e.preventDefault();
    radios[n].focus();
    radios[n].click();
  });
}

/**
 * @param {{ store: ReturnType<typeof import('../state.js').createStore> }} deps
 * @returns {{ render: (s: State) => void }}
 */
export function createForm({ store }) {
  const nameIn = /** @type {HTMLInputElement} */ (byId('f-name'));
  const nameHint = byId('name-hint');
  const titleIn = /** @type {HTMLInputElement} */ (byId('f-title'));
  const bodyIn = /** @type {HTMLTextAreaElement} */ (byId('f-body'));
  const titleCount = byId('title-count');
  const bodyCount = byId('body-count');
  const chipsHost = byId('preset-chips');
  const tplHost = byId('template-picker');
  const optTitle = /** @type {HTMLInputElement} */ (byId('opt-title'));
  const optBody = /** @type {HTMLInputElement} */ (byId('opt-body'));
  const avatarCanvas = /** @type {HTMLCanvasElement} */ (byId('avatar-canvas'));
  const avatarDrop = byId('avatar-drop');
  const avatarError = byId('avatar-error');
  const fileIn = /** @type {HTMLInputElement} */ (byId('file-input'));
  const btnUpload = /** @type {HTMLButtonElement} */ (byId('btn-upload'));
  const btnRemove = /** @type {HTMLButtonElement} */ (byId('btn-remove'));
  const zoomIn = /** @type {HTMLInputElement} */ (byId('zoom'));
  const btnSelfie = /** @type {HTMLButtonElement} */ (byId('btn-selfie'));
  const selfieIn = /** @type {HTMLInputElement} */ (byId('selfie-input'));
  initDevice(); // sets html.is-touch, which un-hides the .touch-only selfie button

  // ---- 1 WHO
  nameIn.addEventListener('input', () => store.set(setName(store.get(), nameIn.value)));

  // ---- 3 WHAT: chips
  /** @type {Map<string, HTMLElement>} */
  const chips = new Map();
  for (const p of PRESETS) {
    const b = h('button', { type: 'button', role: 'radio', class: 'chip', 'data-id': p.id });
    b.append(
      h('span', { class: 'chip-label' }),
      h('span', { class: 'chip-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'visually-hidden chip-edited' }, ' (edited)'),
    );
    b.addEventListener('click', () => store.set(applyPreset(store.get(), p.id)));
    chipsHost.append(b);
    chips.set(p.id, b);
  }
  const ownChip = h('button', { type: 'button', role: 'radio', class: 'chip chip-own', 'data-id': '' });
  ownChip.append(h('span', { class: 'chip-label' }, 'Write your own'));
  ownChip.addEventListener('click', () => store.set({ presetId: null, presetDirty: false }));
  chipsHost.append(ownChip);
  wireRadioKeys(chipsHost);

  // ---- 3 WHAT: fields (caps are enforced by state.editField, then echoed back into the input)
  titleIn.addEventListener('input', () => {
    const next = editField(store.get(), 'title', titleIn.value);
    store.set(next);
    if (titleIn.value !== next.title) titleIn.value = next.title;
  });
  bodyIn.addEventListener('input', () => {
    const clean = bodyIn.value.replace(/[\r\n]+/g, ' ');
    const next = editField(store.get(), 'body', clean);
    store.set(next);
    if (bodyIn.value !== next.body) bodyIn.value = next.body;
  });

  // ---- 4 LOOK
  /** @type {Map<string, HTMLElement>} */
  const tplButtons = new Map();
  for (const t of TEMPLATES) {
    const b = h('button', { type: 'button', role: 'radio', class: 'tpl', 'data-template': t.id });
    const sw = /** @type {HTMLCanvasElement} */ (h('canvas', { class: 'tpl-swatch', width: '170', height: '68', 'aria-hidden': 'true' }));
    drawSwatch(sw, t.id);
    b.append(sw, h('span', { class: 'tpl-label' }, t.label));
    b.addEventListener('click', () => store.set({ template: t.id }));
    tplHost.append(b);
    tplButtons.set(t.id, b);
  }
  wireRadioKeys(tplHost);
  optTitle.addEventListener('change', () => store.set({ showTitle: optTitle.checked }));
  optBody.addEventListener('change', () => store.set({ showBody: optBody.checked }));

  // ---- 2 FACE
  const editor = createCropEditor({
    canvas: avatarCanvas,
    getBitmap: () => store.get().avatar.bitmap,
    getCrop: () => store.get().avatar.crop,
    onCrop: (crop) => store.set({ avatar: { ...store.get().avatar, crop } }),
    drawTile: drawAvatarTile,
  });

  /** @param {File} file */
  async function handleFile(file) {
    try {
      const bitmap = await loadImageFromFile(file);
      avatarError.textContent = '';
      store.set({ avatar: { bitmap, crop: defaultCrop() } });
    } catch (e) {
      avatarError.textContent = e instanceof AvatarError ? e.message : "Couldn't open that file. Try a JPG or PNG.";
    }
  }
  btnUpload.addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', () => {
    const f = fileIn.files && fileIn.files[0];
    if (f) void handleFile(f);
    fileIn.value = '';
  });
  // Phones: front camera, same path as an upload (EXIF + downscale + crop editor).
  btnSelfie.addEventListener('click', () => selfieIn.click());
  selfieIn.addEventListener('change', () => {
    const f = selfieIn.files && selfieIn.files[0];
    if (f) void handleFile(f);
    selfieIn.value = '';
  });
  attachDropZone(avatarDrop, (f) => void handleFile(f));
  attachPaste((f) => void handleFile(f));
  btnRemove.addEventListener('click', () => {
    avatarError.textContent = '';
    store.set({ avatar: { bitmap: null, crop: defaultCrop() } });
  });
  zoomIn.addEventListener('input', () => {
    const { bitmap, crop } = store.get().avatar;
    if (!bitmap) return;
    store.set({ avatar: { bitmap, crop: applyZoom(crop, bitmap.width, bitmap.height, sliderToZoom(Number(zoomIn.value))) } });
  });

  /**
   * @param {HTMLElement} out
   * @param {number} len
   * @param {number} cap
   */
  function setCounter(out, len, cap) {
    const atMax = len >= cap;
    const near = len >= Math.ceil(cap * 0.9);
    out.textContent = atMax ? `${len}/${cap} Max` : `${len}/${cap}`;
    out.classList.toggle('counter-near', near && !atMax);
    out.classList.toggle('counter-max', atMax);
  }

  /** @param {State} s */
  function render(s) {
    if (nameIn.value !== s.name) nameIn.value = s.name;
    nameHint.textContent = s.name.trim() ? '' : `Leave it blank and the card says "${displayName(s)}".`;

    if (titleIn.value !== s.title) titleIn.value = s.title;
    if (bodyIn.value !== s.body) bodyIn.value = s.body;
    const preset = s.presetId ? getPreset(s.presetId) : null;
    const titleExempt = !!preset && isNameBearing(preset) && !s.presetDirty;
    if (titleExempt) {
      titleCount.textContent = 'Fits to the card';
      titleCount.classList.remove('counter-near', 'counter-max');
    } else {
      setCounter(titleCount, Array.from(s.title).length, TITLE_CAP);
    }
    setCounter(bodyCount, Array.from(s.body).length, BODY_CAP);

    const name = displayName(s);
    for (const [id, b] of chips) {
      const p = /** @type {import('../presets/presets.js').Preset} */ (getPreset(id));
      const lab = /** @type {HTMLElement} */ (b.querySelector('.chip-label'));
      const text = chipLabel(p, name);
      if (lab.textContent !== text) lab.textContent = text;
      const on = s.presetId === id;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
      b.classList.toggle('is-edited', on && s.presetDirty);
    }
    const ownOn = !s.presetId;
    ownChip.setAttribute('aria-checked', String(ownOn));
    ownChip.tabIndex = ownOn ? 0 : -1;

    for (const [id, b] of tplButtons) {
      const on = s.template === id;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    optTitle.checked = s.showTitle;
    optBody.checked = s.showBody;

    const has = !!s.avatar.bitmap;
    btnRemove.disabled = !has;
    zoomIn.disabled = !has;
    const z = zoomToSlider(s.avatar.crop.zoom);
    if (Math.abs(Number(zoomIn.value) - z) > 0.01) zoomIn.value = String(z);
    editor.redraw();
  }

  render(store.get());
  store.subscribe(render);
  return { render };
}

/**
 * Small thumbnail of a backdrop with a mock card panel on top.
 * @param {HTMLCanvasElement} canvas
 * @param {string} template
 */
function drawSwatch(canvas, template) {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const k = canvas.width / 1700;
    ctx.save();
    ctx.scale(k, k);
    drawBackdrop(ctx, template === 'map' ? 'map' : 'flat', 1700, 680);
    ctx.fillStyle = template === 'map' ? 'rgba(14,18,48,0.82)' : 'rgb(14,18,48)';
    ctx.fillRect(330, 200, 1040, 290);
    ctx.fillStyle = '#e06ab8';
    ctx.fillRect(330, 200, 1040, 18);
    ctx.fillStyle = '#d84a86';
    ctx.fillRect(380, 250, 140, 140);
    ctx.fillStyle = '#f5f3f7';
    ctx.fillRect(560, 260, 520, 44);
    ctx.fillRect(560, 330, 380, 26);
    ctx.fillRect(380, 410, 800, 22);
    ctx.restore();
  } catch {
    canvas.style.background = '#10203d';
  }
}
