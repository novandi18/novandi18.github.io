import { useCallback, useRef } from 'react';

/**
 * Native modal dialog with explicit focus restoration. Browsers restore focus only to an
 * element that had it, and Safari does not focus a button on click, so the opener is kept.
 */
export function useModalDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const open = useCallback((opener: HTMLElement) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    openerRef.current = opener;
    if (!dialog.open) dialog.showModal();
  }, []);

  const close = useCallback(() => dialogRef.current?.close(), []);

  const restoreFocus = useCallback(() => {
    const opener = openerRef.current;
    openerRef.current = null;
    // `close` arrives a task late: never pull focus back from wherever the visitor already went.
    const idle = document.activeElement === null || document.activeElement === document.body;
    if (opener?.isConnected && idle) opener.focus({ preventScroll: true });
  }, []);

  return { dialogRef, open, close, restoreFocus };
}
