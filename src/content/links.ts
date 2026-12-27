import type { Link } from './types';

/** Whitespace, control characters and backslashes are how unsafe URLs disguise themselves. */
// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[\u0000-\u0020\u007f-\u009f\u2028\u2029\\]/;

/**
 * Allows `https:`, `mailto:`, same-origin absolute paths and `#hash`.
 * Everything else (javascript:, data:, http:, protocol-relative, relative paths) is rejected.
 */
export function isSafeHref(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || FORBIDDEN.test(value)) return false;
  if (value.startsWith('#')) return value.length > 1;
  if (value.startsWith('/')) return !value.startsWith('//');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol === 'https:') {
    return /^https:\/\/[^/]/i.test(value) && url.hostname !== '' && url.username === '' && url.password === '';
  }
  return url.protocol === 'mailto:' && /^[^@/?]+@[^@/?]+$/.test(url.pathname);
}

export function isExternalHref(href: string): boolean {
  return /^https:/i.test(href);
}

/** Builds a link and fails loudly at module load (dev, test and prerender) if the URL is unsafe. */
export function link(id: string, label: string, href: string, detail?: string): Link {
  if (!isSafeHref(href)) throw new Error(`Unsafe or malformed URL for link "${id}"`);
  return detail === undefined ? { id, label, href } : { id, label, href, detail };
}
