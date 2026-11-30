import { AbstractControl } from '@angular/forms';

/**
 * Determines whether validation feedback should be shown for a form control after interaction or submit.
 *
 * @param control Reactive form control instance.
 * @param submitted Whether the enclosing form has been submitted.
 * @returns True when the control is invalid and either touched or submitted.
 */
export function shouldShowControlError(
  control: AbstractControl | null | undefined,
  submitted: boolean,
): boolean {
  return Boolean(control && control.invalid && (submitted || control.touched));
}

/**
 * Moves focus to the first enabled invalid form control inside a form container after failed submit.
 *
 * @param formEl Enclosing HTMLFormElement or container element.
 * @returns The focused invalid HTMLElement, or null when none matched.
 */
export function focusFirstInvalidControl(
  formEl: HTMLElement | null | undefined,
): HTMLElement | null {
  if (!formEl) {
    return null;
  }

  const controls = Array.from(
    formEl.querySelectorAll<HTMLElement>('input, select, textarea'),
  );

  for (const el of controls) {
    const input = el as HTMLInputElement;
    if (input.disabled || input.type === 'hidden') {
      continue;
    }

    const isInvalid =
      el.classList.contains('ng-invalid') ||
      el.getAttribute('aria-invalid') === 'true' ||
      (typeof input.validity !== 'undefined' && !input.validity.valid);

    if (isInvalid) {
      el.focus();
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      return el;
    }
  }

  return null;
}
