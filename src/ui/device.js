// @ts-check
// Phone detection and the "secure page" notice. The chooser is pure (unit-tested); the rest is thin DOM glue.

/**
 * Touch-primary device: coarse pointer, or a UA that is clearly a phone/tablet.
 * @param {{ coarse: boolean, userAgent?: string }} env
 */
export function isPhoneLike({ coarse, userAgent = '' }) {
  return !!coarse || /Android|iPhone|iPad|iPod/i.test(userAgent);
}

/**
 * What (if anything) to tell the user about a non-secure page. Copy and Share need a secure context;
 * Save always works. Returns null when nothing needs saying.
 * @param {{ isSecureContext: boolean, protocol?: string, hostname?: string, coarse?: boolean }} env
 * @returns {string | null}
 */
export function secureNotice({ isSecureContext, protocol = '', hostname = '', coarse = false }) {
  if (isSecureContext) return null;
  const lan = protocol === 'http:' && hostname !== '' && !['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  if (coarse || lan) return 'Copy and Share need a secure (https) page. You can still Save.';
  return 'Copy needs a secure page. Open this at http://localhost:4173 (or use https). You can still Save.';
}

/** @returns {boolean} */
export function detectCoarse() {
  try {
    return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

/** @returns {boolean} */
export function detectPhone() {
  return isPhoneLike({ coarse: detectCoarse(), userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '' });
}

let inited = false;
/**
 * Marks <html class="is-touch"> on phones (CSS hooks: .touch-only / .desktop-only) and keeps the
 * non-secure banner text and visibility honest. Safe to call more than once.
 */
export function initDevice() {
  if (inited) return;
  inited = true;
  const root = document.documentElement;
  const phone = detectPhone();
  root.classList.toggle('is-touch', phone);

  const banner = document.getElementById('banner-host');
  if (banner) {
    const msg = secureNotice({
      isSecureContext: window.isSecureContext, protocol: location.protocol, hostname: location.hostname, coarse: phone,
    });
    banner.textContent = msg ?? '';
    // The secure-context check is the real condition; an insecure page shows the banner, a secure one hides it.
    banner.classList.toggle('hidden', !msg);
  }
}
