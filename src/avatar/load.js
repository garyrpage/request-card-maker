// @ts-check
// Photo input: decode, orient (EXIF), downscale; plus drop / paste wiring. No DOM needed except in the
// attach helpers and the canvas downscale. The file picker (<input type=file accept="image/*">) is owned by the UI.
// Class names used: `avatar-drop-active` is toggled on the drop zone while a drag is over it.

export const MAX_EDGE = 2048;
export const MAX_BYTES = 25 * 1024 * 1024;

const MESSAGES = {
  'not-image': "That doesn't look like a picture. Try JPG or PNG.",
  heic: "This browser can't open HEIC. Export it as JPG/PNG and try again.",
  'too-large': "That one's very large - try a smaller photo.",
  decode: "That doesn't look like a picture. Try JPG or PNG.",
};

export class AvatarError extends Error {
  /** @param {'not-image'|'heic'|'too-large'|'decode'} code */
  constructor(code) {
    super(MESSAGES[code]);
    this.name = 'AvatarError';
    /** @type {'not-image'|'heic'|'too-large'|'decode'} */
    this.code = code;
  }
}

/** @param {File|Blob} file */
function isHeic(file) {
  const type = (file.type || '').toLowerCase();
  const f = /** @type {File} */ (file);
  const name = f.name ? String(f.name).toLowerCase() : '';
  return type === 'image/heic' || type === 'image/heif' || /\.(heic|heif)$/.test(name);
}

/**
 * Size after downscaling so the long edge is <= maxEdge. Never upscales.
 * @param {number} w @param {number} h @param {number} [maxEdge] @returns {{w:number,h:number}}
 */
export function fitWithin(w, h, maxEdge = MAX_EDGE) {
  const long = Math.max(w, h);
  if (long <= maxEdge) return { w, h };
  const k = maxEdge / long;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/**
 * @param {File|Blob} file
 * @returns {Promise<ImageBitmap>}
 * @throws {AvatarError}
 */
export async function loadImageFromFile(file) {
  if (!file) throw new AvatarError('not-image');
  const heic = isHeic(file);
  if (!heic && !(file.type || '').startsWith('image/')) throw new AvatarError('not-image');
  if (file.size > MAX_BYTES) throw new AvatarError('too-large');

  /** @type {ImageBitmap} */
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new AvatarError(heic ? 'heic' : 'decode');
  }

  const { w, h } = fitWithin(bmp.width, bmp.height);
  if (w === bmp.width && h === bmp.height) return bmp;
  try {
    const canvas = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, w, h);
    const small = await createImageBitmap(canvas);
    bmp.close();
    return small;
  } catch {
    bmp.close();
    throw new AvatarError('decode');
  }
}

/**
 * First image file on a paste event, or null (caller ignores silently).
 * @param {{clipboardData?: {files?: ArrayLike<File>, items?: ArrayLike<{kind:string,type:string,getAsFile:()=>File|null}>}|null}} e
 * @returns {File|null}
 */
export function imageFromClipboardEvent(e) {
  const cd = e && e.clipboardData;
  if (!cd) return null;
  if (cd.files) {
    for (let i = 0; i < cd.files.length; i++) {
      const f = cd.files[i];
      if (f && (f.type || '').startsWith('image/')) return f;
    }
  }
  if (cd.items) {
    for (let i = 0; i < cd.items.length; i++) {
      const it = cd.items[i];
      if (it && it.kind === 'file' && (it.type || '').startsWith('image/')) {
        const f = it.getAsFile();
        if (f) return f;
      }
    }
  }
  return null;
}

/**
 * Wire dragover/drop on an element. Takes the first dropped file (type validation happens in loadImageFromFile).
 * Returns a detach function.
 * @param {HTMLElement} el @param {(file: File) => void} onFile @returns {() => void}
 */
export function attachDropZone(el, onFile) {
  /** @param {DragEvent} e */
  const over = (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    el.classList.add('avatar-drop-active');
  };
  const leave = () => el.classList.remove('avatar-drop-active');
  /** @param {DragEvent} e */
  const drop = (e) => {
    e.preventDefault();
    el.classList.remove('avatar-drop-active');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) onFile(f);
  };
  el.addEventListener('dragover', over);
  el.addEventListener('dragleave', leave);
  el.addEventListener('drop', drop);
  return () => {
    el.removeEventListener('dragover', over);
    el.removeEventListener('dragleave', leave);
    el.removeEventListener('drop', drop);
    el.classList.remove('avatar-drop-active');
  };
}

/**
 * Listen for paste on the document; calls onFile only when an image is present (otherwise ignored, so
 * pasting text into the form still works). Returns a detach function.
 * @param {(file: File) => void} onFile @returns {() => void}
 */
export function attachPaste(onFile) {
  /** @param {ClipboardEvent} e */
  const handler = (e) => {
    const f = imageFromClipboardEvent(e);
    if (f) {
      e.preventDefault();
      onFile(f);
    }
  };
  document.addEventListener('paste', handler);
  return () => document.removeEventListener('paste', handler);
}
