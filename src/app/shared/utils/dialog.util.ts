/**
 * Tracks whether a pointerdown outside a native <dialog> content box began on its backdrop.
 * Used as a progressive enhancement fallback when closedby="any" is unavailable.
 *
 * @param event Pointer down event fired on the dialog element.
 * @param dialog Native HTMLDialogElement instance.
 * @returns True if fallback backdrop dismissal should listen for a matching pointerup.
 */
export function startDialogOutsidePointer(
  event: PointerEvent,
  dialog: HTMLDialogElement,
): boolean {
  if ('closedBy' in HTMLDialogElement.prototype) {
    return false;
  }
  if (event.target !== dialog) {
    return false;
  }
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Completes a fallback backdrop click check on pointerup for browsers without closedby="any".
 *
 * @param startedOutside Flag previously recorded by startDialogOutsidePointer.
 * @param event Pointer up event fired on the dialog element.
 * @param dialog Native HTMLDialogElement instance.
 * @returns True when the dialog should be closed.
 */
export function finishDialogOutsidePointer(
  startedOutside: boolean,
  event: PointerEvent,
  dialog: HTMLDialogElement,
): boolean {
  if (!startedOutside || 'closedBy' in HTMLDialogElement.prototype) {
    return false;
  }
  if (event.target !== dialog) {
    return false;
  }
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const dialogCleanupMap = new WeakMap<HTMLDialogElement, () => void>();
const dialogPreviousFocusMap = new WeakMap<HTMLDialogElement, HTMLElement | null>();

/**
 * Returns visible, enabled focusable descendants within a native <dialog> element.
 *
 * @param dialog Native HTMLDialogElement instance.
 * @returns Ordered list of focusable HTMLElements inside the dialog.
 */
export function getDialogFocusableElements(dialog: HTMLDialogElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) {
      return false;
    }
    return true;
  });
}

function detachDialogTrap(dialog: HTMLDialogElement): void {
  const cleanup = dialogCleanupMap.get(dialog);
  if (cleanup) {
    cleanup();
    dialogCleanupMap.delete(dialog);
  }
}

function restorePreviousFocus(dialog: HTMLDialogElement): void {
  const prev = dialogPreviousFocusMap.get(dialog);
  dialogPreviousFocusMap.delete(dialog);
  if (prev && prev.isConnected && typeof prev.focus === 'function') {
    prev.focus();
  }
}

function attachDialogTrap(dialog: HTMLDialogElement): void {
  detachDialogTrap(dialog);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab') {
      return;
    }
    const focusables = getDialogFocusableElements(dialog);
    if (focusables.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;

    if (event.shiftKey) {
      if (!active || active === first || !dialog.contains(active)) {
        event.preventDefault();
        last.focus();
      }
      return;
    }

    if (!active || active === last || !dialog.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  const onClose = (): void => {
    detachDialogTrap(dialog);
    restorePreviousFocus(dialog);
  };

  dialog.addEventListener('keydown', onKeyDown);
  dialog.addEventListener('close', onClose);
  dialogCleanupMap.set(dialog, () => {
    dialog.removeEventListener('keydown', onKeyDown);
    dialog.removeEventListener('close', onClose);
  });
}

/**
 * Synchronizes a signal boolean with a native <dialog>'s open state via showModal() / close().
 * Installs a Tab/Shift+Tab focus trap while open and restores trigger focus on close.
 *
 * @param dialog Native HTMLDialogElement instance.
 * @param shouldOpen Desired open state.
 */
export function syncNativeDialogOpen(dialog: HTMLDialogElement | undefined, shouldOpen: boolean): void {
  if (!dialog) {
    return;
  }
  if (shouldOpen && !dialog.open) {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogPreviousFocusMap.set(dialog, trigger);
    attachDialogTrap(dialog);
    dialog.showModal();
    queueMicrotask(() => {
      const target = dialog.querySelector<HTMLElement>(
        '[autofocus], [data-dialog-autofocus], input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
      );
      if (target) {
        target.focus();
      }
    });
  } else if (!shouldOpen && dialog.open) {
    dialog.close();
    detachDialogTrap(dialog);
    restorePreviousFocus(dialog);
  }
}
