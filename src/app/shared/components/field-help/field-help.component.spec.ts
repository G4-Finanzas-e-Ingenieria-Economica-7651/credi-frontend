/**
 * Unit test suite for FieldHelpComponent verifying accessible contextual "?" help popovers.
 * Ensures CDK overlay opens with real domain help text and closes via button, backdrop, toggle, and Escape key.
 */
import { OverlayContainer } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FieldHelpComponent } from './field-help.component';

describe('FieldHelpComponent', () => {
  let fixture: ComponentFixture<FieldHelpComponent>;
  let component: FieldHelpComponent;
  let overlayContainer: OverlayContainer;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FieldHelpComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(FieldHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('title', 'Tasa efectiva');
    fixture.componentRef.setInput('description', 'Ingresa la TEA o TEM según contrato.');
    fixture.componentRef.setInput('fieldKey', 'rate-input');
    fixture.detectChanges();

    overlayContainer = TestBed.inject(OverlayContainer);
  });

  afterEach(() => {
    fixture.destroy();
  });

  describe('GoodPathTests', () => {
    it('should open contextual popover with title and description on "?" button click', () => {
      // Arrange
      const triggerBtn = fixture.nativeElement.querySelector(
        '[data-testid="help-btn-rate-input"]',
      ) as HTMLButtonElement;

      // Act
      triggerBtn.click();
      fixture.detectChanges();

      // Assert
      const popover = overlayContainer
        .getContainerElement()
        .querySelector('[data-testid="help-popover-rate-input"]');
      expect(component.isOpen()).toBeTrue();
      expect(triggerBtn.getAttribute('aria-expanded')).toBe('true');
      expect(popover).not.toBeNull();
      expect(popover?.textContent).toContain('Tasa efectiva');
      expect(popover?.textContent).toContain('Ingresa la TEA o TEM según contrato.');
    });

    it('should close popover cleanly and restore focus when clicking the Cerrar button', () => {
      // Arrange
      const triggerBtn = fixture.nativeElement.querySelector(
        '[data-testid="help-btn-rate-input"]',
      ) as HTMLButtonElement;
      const focusSpy = spyOn(triggerBtn, 'focus');
      triggerBtn.click();
      fixture.detectChanges();
      const closeBtn = overlayContainer
        .getContainerElement()
        .querySelector('[data-testid="help-close-rate-input"]') as HTMLButtonElement;

      // Act
      closeBtn.click();
      fixture.detectChanges();

      // Assert
      const popover = overlayContainer
        .getContainerElement()
        .querySelector('[data-testid="help-popover-rate-input"]');
      expect(component.isOpen()).toBeFalse();
      expect(triggerBtn.getAttribute('aria-expanded')).toBe('false');
      expect(popover).toBeNull();
      expect(focusSpy).toHaveBeenCalled();
    });
  });

  describe('BadPathTests', () => {
    it('should close popover when clicking the CDK backdrop', () => {
      // Arrange
      component.toggle();
      fixture.detectChanges();
      const backdrop = overlayContainer
        .getContainerElement()
        .querySelector('.cdk-overlay-backdrop') as HTMLElement;

      // Act
      backdrop.click();
      fixture.detectChanges();

      // Assert
      expect(component.isOpen()).toBeFalse();
      expect(
        overlayContainer.getContainerElement().querySelector('[data-testid="help-popover-rate-input"]'),
      ).toBeNull();
    });

    it('should close popover on Escape keydown event', () => {
      // Arrange
      component.toggle();
      fixture.detectChanges();

      // Act
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      // Assert
      expect(component.isOpen()).toBeFalse();
      expect(
        overlayContainer.getContainerElement().querySelector('[data-testid="help-popover-rate-input"]'),
      ).toBeNull();
    });
  });

  describe('NeutralPathTests', () => {
    it('should start closed with aria-expanded="false" and no popover rendered', () => {
      // Arrange
      const triggerBtn = fixture.nativeElement.querySelector(
        '[data-testid="help-btn-rate-input"]',
      ) as HTMLButtonElement;

      // Act
      const expanded = triggerBtn.getAttribute('aria-expanded');
      const popover = overlayContainer
        .getContainerElement()
        .querySelector('[data-testid="help-popover-rate-input"]');

      // Assert
      expect(component.isOpen()).toBeFalse();
      expect(expanded).toBe('false');
      expect(popover).toBeNull();
    });

    it('should keep popover open on non-Escape keydown and toggle closed on second "?" click', () => {
      // Arrange
      const triggerBtn = fixture.nativeElement.querySelector(
        '[data-testid="help-btn-rate-input"]',
      ) as HTMLButtonElement;
      triggerBtn.click();
      fixture.detectChanges();

      // Act
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const openAfterEnter = component.isOpen();
      triggerBtn.click();
      fixture.detectChanges();

      // Assert
      expect(openAfterEnter).toBeTrue();
      expect(component.isOpen()).toBeFalse();
    });
  });
});
