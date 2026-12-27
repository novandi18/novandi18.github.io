/** Elements in which Home and End already mean something else. */
const OWN_KEYS = 'input, textarea, select, [contenteditable], dialog, [popover]';

/**
 * Home and End go where they always go, but at once. Browsers glide there over a second or more,
 * which would fly the camera backwards through every scene in between; a jump is a cut (ADR 020).
 */
export function jumpWithHomeAndEnd(): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Home' && event.key !== 'End') return;
    if (event.defaultPrevented || event.altKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof Element && event.target.closest(OWN_KEYS)) return;
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    window.scrollTo({ top: event.key === 'Home' ? 0 : document.documentElement.scrollHeight, behavior: 'instant' });
  };
  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
