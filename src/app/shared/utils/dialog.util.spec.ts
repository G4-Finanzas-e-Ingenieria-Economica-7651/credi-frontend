/**
 * Unit test suite for native dialog helpers (dialog.util.ts).
 * Verifies syncNativeDialogOpen showModal/close transitions, queueMicrotask focus resolution, and outside-pointer helpers.
 */
import {
  finishDialogOutsidePointer,
  getDialogFocusableElements,
  startDialogOutsidePointer,
  syncNativeDialogOpen,
} from './dialog.util';

describe('dialog.util', () => {
  const createdDialogs: HTMLDialogElement[] = [];

  function createTestDialog(innerHtml: string): HTMLDialogElement {
    const dialog = document.createElement('dialog');
    dialog.innerHTML = innerHtml;
    document.body.appendChild(dialog);
    createdDialogs.push(dialog);
    return dialog;
  }

  afterEach(() => {
    while (createdDialogs.length > 0) {
      const dialog = createdDialogs.pop();
      if (dialog) {
        if (dialog.open) {
          dialog.close();
        }
        dialog.remove();
      }
    }
  });

  describe('GoodPathTests', () => {
    it('should open closed dialog via showModal and focus [autofocus] element on microtask', async () => {
      // Arrange
      const dialog = createTestDialog(
        '<input id="auto-input" autofocus /><input id="second-input" />',
      );
      const showModalSpy = spyOn(dialog, 'showModal').and.callThrough();
      const autoInput = dialog.querySelector<HTMLInputElement>('#auto-input')!;
      const focusSpy = spyOn(autoInput, 'focus').and.callThrough();

      // Act
      syncNativeDialogOpen(dialog, true);
      await Promise.resolve();

      // Assert
      expect(showModalSpy).toHaveBeenCalledTimes(1);
      expect(dialog.open).toBeTrue();
      expect(focusSpy).toHaveBeenCalledTimes(1);
    });

    it('should focus [data-dialog-autofocus] element on microtask when present', async () => {
      // Arrange
      const dialog = createTestDialog(
        '<button type="button">Close</button><input id="dialog-autofocus" data-dialog-autofocus />',
      );
      const target = dialog.querySelector<HTMLInputElement>('#dialog-autofocus')!;
      const focusSpy = spyOn(target, 'focus').and.callThrough();

      // Act
      syncNativeDialogOpen(dialog, true);
      await Promise.resolve();

      // Assert
      expect(focusSpy).toHaveBeenCalledTimes(1);
    });

    it('should fall back to focusing first enabled input, select, or textarea skipping disabled controls', async () => {
      // Arrange
      const dialog = createTestDialog(
        '<input id="disabled-input" disabled /><select id="enabled-select"><option value="1">One</option></select><textarea id="later-area"></textarea>',
      );
      const selectEl = dialog.querySelector<HTMLSelectElement>('#enabled-select')!;
      const disabledEl = dialog.querySelector<HTMLInputElement>('#disabled-input')!;
      const selectFocusSpy = spyOn(selectEl, 'focus').and.callThrough();
      const disabledFocusSpy = spyOn(disabledEl, 'focus').and.callThrough();

      // Act
      syncNativeDialogOpen(dialog, true);
      await Promise.resolve();

      // Assert
      expect(disabledFocusSpy).not.toHaveBeenCalled();
      expect(selectFocusSpy).toHaveBeenCalledTimes(1);
    });

    it('should close an open dialog when shouldOpen is false', () => {
      // Arrange
      const dialog = createTestDialog('<input id="field" />');
      dialog.showModal();
      const closeSpy = spyOn(dialog, 'close').and.callThrough();

      // Act
      syncNativeDialogOpen(dialog, false);

      // Assert
      expect(closeSpy).toHaveBeenCalledTimes(1);
      expect(dialog.open).toBeFalse();
    });

    it('should detect outside pointerdown and pointerup when closedBy fallback is active', () => {
      // Arrange
      const dialog = createTestDialog('<div style="width: 100px; height: 100px;">Box</div>');
      spyOn(dialog, 'getBoundingClientRect').and.returnValue(new DOMRect(100, 100, 200, 200));
      const hadClosedBy = 'closedBy' in HTMLDialogElement.prototype;
      const originalDescriptor = Object.getOwnPropertyDescriptor(
        HTMLDialogElement.prototype,
        'closedBy',
      );
      if (hadClosedBy) {
        delete (HTMLDialogElement.prototype as unknown as Record<string, unknown>)['closedBy'];
      }
      const downEvent = new PointerEvent('pointerdown', { clientX: 20, clientY: 20 });
      Object.defineProperty(downEvent, 'target', { value: dialog });
      const upEvent = new PointerEvent('pointerup', { clientX: 20, clientY: 20 });
      Object.defineProperty(upEvent, 'target', { value: dialog });

      // Act
      let startedOutside = false;
      let shouldClose = false;
      try {
        startedOutside = startDialogOutsidePointer(downEvent, dialog);
        shouldClose = finishDialogOutsidePointer(startedOutside, upEvent, dialog);
      } finally {
        if (hadClosedBy && originalDescriptor) {
          Object.defineProperty(HTMLDialogElement.prototype, 'closedBy', originalDescriptor);
        }
      }

      // Assert
      expect(startedOutside).toBeTrue();
      expect(shouldClose).toBeTrue();
    });

    it('should trap Tab and Shift+Tab inside open dialog and restore trigger focus on close', async () => {
      // Arrange
      const trigger = document.createElement('button');
      trigger.textContent = 'Abrir';
      document.body.appendChild(trigger);
      trigger.focus();

      const dialog = createTestDialog(
        '<button id="first-btn" type="button">Primero</button><input id="mid-input" /><button id="last-btn" type="button">Ultimo</button>',
      );
      const firstBtn = dialog.querySelector<HTMLButtonElement>('#first-btn')!;
      const lastBtn = dialog.querySelector<HTMLButtonElement>('#last-btn')!;

      // Act
      syncNativeDialogOpen(dialog, true);
      await Promise.resolve();
      const focusables = getDialogFocusableElements(dialog);

      lastBtn.focus();
      const tabForward = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      dialog.dispatchEvent(tabForward);
      const focusedAfterForward = document.activeElement;

      firstBtn.focus();
      const tabBackward = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      });
      dialog.dispatchEvent(tabBackward);
      const focusedAfterBackward = document.activeElement;

      syncNativeDialogOpen(dialog, false);
      const focusedAfterClose = document.activeElement;
      trigger.remove();

      // Assert
      expect(focusables.length).toBe(3);
      expect(tabForward.defaultPrevented).toBeTrue();
      expect(focusedAfterForward).toBe(firstBtn);
      expect(tabBackward.defaultPrevented).toBeTrue();
      expect(focusedAfterBackward).toBe(lastBtn);
      expect(focusedAfterClose).toBe(trigger);
    });
  });

  describe('BadPathTests', () => {
    it('should safely ignore undefined dialog without throwing', () => {
      // Arrange
      const missingDialog: HTMLDialogElement | undefined = undefined;

      // Act
      const invokeOpen = () => syncNativeDialogOpen(missingDialog, true);
      const invokeClose = () => syncNativeDialogOpen(missingDialog, false);

      // Assert
      expect(invokeOpen).not.toThrow();
      expect(invokeClose).not.toThrow();
    });

    it('should return false from outside-pointer helpers when event target is a child or pointer is inside rect', () => {
      // Arrange
      const dialog = createTestDialog('<div id="inner">Inner</div>');
      const inner = dialog.querySelector<HTMLElement>('#inner')!;
      spyOn(dialog, 'getBoundingClientRect').and.returnValue(new DOMRect(100, 100, 200, 200));
      const hadClosedBy = 'closedBy' in HTMLDialogElement.prototype;
      const originalDescriptor = Object.getOwnPropertyDescriptor(
        HTMLDialogElement.prototype,
        'closedBy',
      );
      if (hadClosedBy) {
        delete (HTMLDialogElement.prototype as unknown as Record<string, unknown>)['closedBy'];
      }
      const childEvent = new PointerEvent('pointerdown', { clientX: 20, clientY: 20 });
      Object.defineProperty(childEvent, 'target', { value: inner });
      const insideEvent = new PointerEvent('pointerdown', { clientX: 150, clientY: 150 });
      Object.defineProperty(insideEvent, 'target', { value: dialog });
      const upInsideEvent = new PointerEvent('pointerup', { clientX: 150, clientY: 150 });
      Object.defineProperty(upInsideEvent, 'target', { value: inner });

      // Act
      let childStart = true;
      let insideStart = true;
      let finishNotStarted = true;
      let finishChildTarget = true;
      try {
        childStart = startDialogOutsidePointer(childEvent, dialog);
        insideStart = startDialogOutsidePointer(insideEvent, dialog);
        finishNotStarted = finishDialogOutsidePointer(false, upInsideEvent, dialog);
        finishChildTarget = finishDialogOutsidePointer(true, upInsideEvent, dialog);
      } finally {
        if (hadClosedBy && originalDescriptor) {
          Object.defineProperty(HTMLDialogElement.prototype, 'closedBy', originalDescriptor);
        }
      }

      // Assert
      expect(childStart).toBeFalse();
      expect(insideStart).toBeFalse();
      expect(finishNotStarted).toBeFalse();
      expect(finishChildTarget).toBeFalse();
    });
  });

  describe('NeutralPathTests', () => {
    it('should be a no-op when open state already matches shouldOpen or when dialog has no focusable inputs', async () => {
      // Arrange
      const dialog = createTestDialog('<p>Informational dialog without inputs</p>');
      const showModalSpy = spyOn(dialog, 'showModal').and.callThrough();
      const closeSpy = spyOn(dialog, 'close').and.callThrough();

      // Act
      syncNativeDialogOpen(dialog, false);
      syncNativeDialogOpen(dialog, true);
      await Promise.resolve();
      syncNativeDialogOpen(dialog, true);

      // Assert
      expect(closeSpy).not.toHaveBeenCalled();
      expect(showModalSpy).toHaveBeenCalledTimes(1);
      expect(dialog.open).toBeTrue();
    });
  });
});
