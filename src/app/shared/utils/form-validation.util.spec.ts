/**
 * Unit test suite for accessible form validation helpers (form-validation.util.ts).
 * Verifies shouldShowControlError visibility logic and focusFirstInvalidControl DOM targeting.
 */
import { FormControl, Validators } from '@angular/forms';
import { focusFirstInvalidControl, shouldShowControlError } from './form-validation.util';

describe('form-validation.util', () => {
  const createdForms: HTMLElement[] = [];

  function createFormContainer(innerHtml: string): HTMLFormElement {
    const form = document.createElement('form');
    form.innerHTML = innerHtml;
    document.body.appendChild(form);
    createdForms.push(form);
    return form;
  }

  afterEach(() => {
    while (createdForms.length > 0) {
      createdForms.pop()?.remove();
    }
  });

  describe('GoodPathTests', () => {
    it('should return true for invalid control when touched or when form is submitted', () => {
      // Arrange
      const touchedInvalid = new FormControl('', Validators.required);
      touchedInvalid.markAsTouched();
      const untouchedInvalid = new FormControl('', Validators.required);

      // Act
      const showTouched = shouldShowControlError(touchedInvalid, false);
      const showSubmitted = shouldShowControlError(untouchedInvalid, true);

      // Assert
      expect(showTouched).toBeTrue();
      expect(showSubmitted).toBeTrue();
    });

    it('should focus and scroll to the first invalid enabled control matching ng-invalid or aria-invalid', () => {
      // Arrange
      const form = createFormContainer(
        '<input id="valid-input" class="ng-valid" /><input id="first-invalid" class="ng-invalid" /><input id="second-invalid" aria-invalid="true" />',
      );
      const firstInvalid = form.querySelector<HTMLInputElement>('#first-invalid')!;
      const secondInvalid = form.querySelector<HTMLInputElement>('#second-invalid')!;
      const focusFirstSpy = spyOn(firstInvalid, 'focus').and.callThrough();
      const scrollSpy = spyOn(firstInvalid, 'scrollIntoView').and.callFake(() => undefined);
      const focusSecondSpy = spyOn(secondInvalid, 'focus').and.callThrough();

      // Act
      const result = focusFirstInvalidControl(form);

      // Assert
      expect(result).toBe(firstInvalid);
      expect(focusFirstSpy).toHaveBeenCalledTimes(1);
      expect(scrollSpy).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
      expect(focusSecondSpy).not.toHaveBeenCalled();
    });

    it('should detect controls marked invalid via aria-invalid or native constraint validity', () => {
      // Arrange
      const form = createFormContainer(
        '<select id="aria-select" aria-invalid="true"><option value="">Choose</option></select><textarea id="native-area" required></textarea>',
      );
      const ariaSelect = form.querySelector<HTMLSelectElement>('#aria-select')!;
      const focusSelectSpy = spyOn(ariaSelect, 'focus').and.callThrough();
      const formNativeOnly = createFormContainer('<textarea id="required-area" required></textarea>');
      const nativeArea = formNativeOnly.querySelector<HTMLTextAreaElement>('#required-area')!;
      const focusAreaSpy = spyOn(nativeArea, 'focus').and.callThrough();

      // Act
      const ariaResult = focusFirstInvalidControl(form);
      const nativeResult = focusFirstInvalidControl(formNativeOnly);

      // Assert
      expect(ariaResult).toBe(ariaSelect);
      expect(focusSelectSpy).toHaveBeenCalledTimes(1);
      expect(nativeResult).toBe(nativeArea);
      expect(focusAreaSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('BadPathTests', () => {
    it('should return false when control is null, undefined, valid, or invalid without touch/submit', () => {
      // Arrange
      const validControl = new FormControl('72819043', Validators.required);
      validControl.markAsTouched();
      const untouchedInvalid = new FormControl('', Validators.required);

      // Act
      const nullResult = shouldShowControlError(null, true);
      const undefResult = shouldShowControlError(undefined, true);
      const validResult = shouldShowControlError(validControl, true);
      const untouchedResult = shouldShowControlError(untouchedInvalid, false);

      // Assert
      expect(nullResult).toBeFalse();
      expect(undefResult).toBeFalse();
      expect(validResult).toBeFalse();
      expect(untouchedResult).toBeFalse();
    });

    it('should return null when form container is null or undefined', () => {
      // Arrange
      const nullForm: HTMLElement | null = null;
      const undefinedForm: HTMLElement | undefined = undefined;

      // Act
      const resNull = focusFirstInvalidControl(nullForm);
      const resUndef = focusFirstInvalidControl(undefinedForm);

      // Assert
      expect(resNull).toBeNull();
      expect(resUndef).toBeNull();
    });

    it('should skip disabled and hidden invalid inputs and return null if no enabled invalid controls exist', () => {
      // Arrange
      const form = createFormContainer(
        '<input id="disabled-bad" class="ng-invalid" disabled /><input id="hidden-bad" type="hidden" aria-invalid="true" /><input id="good-input" class="ng-valid" />',
      );
      const disabledBad = form.querySelector<HTMLInputElement>('#disabled-bad')!;
      const hiddenBad = form.querySelector<HTMLInputElement>('#hidden-bad')!;
      const disabledFocusSpy = spyOn(disabledBad, 'focus');
      const hiddenFocusSpy = spyOn(hiddenBad, 'focus');

      // Act
      const result = focusFirstInvalidControl(form);

      // Assert
      expect(result).toBeNull();
      expect(disabledFocusSpy).not.toHaveBeenCalled();
      expect(hiddenFocusSpy).not.toHaveBeenCalled();
    });
  });

  describe('NeutralPathTests', () => {
    it('should return null for a form containing only valid enabled controls or missing scrollIntoView', () => {
      // Arrange
      const validForm = createFormContainer('<input id="ok-1" /><select id="ok-2"></select>');
      const customScrollForm = createFormContainer('<input id="no-scroll" class="ng-invalid" />');
      const noScrollInput = customScrollForm.querySelector<HTMLInputElement>('#no-scroll')!;
      Object.defineProperty(noScrollInput, 'scrollIntoView', { value: undefined, configurable: true });
      const focusSpy = spyOn(noScrollInput, 'focus').and.callThrough();

      // Act
      const validResult = focusFirstInvalidControl(validForm);
      const noScrollResult = focusFirstInvalidControl(customScrollForm);

      // Assert
      expect(validResult).toBeNull();
      expect(noScrollResult).toBe(noScrollInput);
      expect(focusSpy).toHaveBeenCalledTimes(1);
    });
  });
});
