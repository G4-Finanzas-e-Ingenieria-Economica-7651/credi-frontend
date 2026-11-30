/**
 * Unit test suite for HelpCenterModalComponent.
 * Verifies native dialog open/close lifecycle, initial role tab sync, and tab switching.
 */
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HelpCenterModalComponent } from './help-center-modal.component';

describe('HelpCenterModalComponent', () => {
  let fixture: ComponentFixture<HelpCenterModalComponent>;
  let component: HelpCenterModalComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HelpCenterModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(HelpCenterModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', false);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.componentRef.setInput('isOpen', false);
    fixture.detectChanges();
    fixture.destroy();
  });

  describe('GoodPathTests', () => {
    it('should open native dialog via showModal() with initialRole selected and switch role tabs', () => {
      // Arrange
      fixture.componentRef.setInput('initialRole', 'CLIENTE');
      fixture.componentRef.setInput('isOpen', true);

      // Act
      fixture.detectChanges();
      const dialog = fixture.nativeElement.querySelector('[data-testid="help-center-modal"]') as HTMLDialogElement;
      const clientTab = fixture.nativeElement.querySelector('[data-testid="help-tab-client"]') as HTMLButtonElement;
      const adminTab = fixture.nativeElement.querySelector('[data-testid="help-tab-admin"]') as HTMLButtonElement;
      const storeTab = fixture.nativeElement.querySelector('[data-testid="help-tab-store"]') as HTMLButtonElement;

      const initialGuidesCount = component.currentGuides().length;
      adminTab.click();
      fixture.detectChanges();
      const adminTitle = fixture.nativeElement.textContent;
      storeTab.click();
      fixture.detectChanges();

      // Assert
      expect(dialog.open).toBeTrue();
      expect(initialGuidesCount).toBe(4);
      expect(clientTab.getAttribute('aria-selected')).toBe('false');
      expect(adminTab.getAttribute('aria-selected')).toBe('false');
      expect(storeTab.getAttribute('aria-selected')).toBe('true');
      expect(adminTitle).toContain('Topes de tasa BCRP');
      expect(component.activeTab()).toBe('ADMIN_NEGOCIO');
      expect(component.currentFaqs().length).toBeGreaterThan(0);
    });

    it('should autofocus the active role tab instead of Cerrar when opened', async () => {
      // Arrange
      fixture.componentRef.setInput('initialRole', 'CLIENTE');
      fixture.componentRef.setInput('isOpen', true);

      // Act
      fixture.detectChanges();
      await Promise.resolve();
      const clientTab = fixture.nativeElement.querySelector(
        '[data-testid="help-tab-client"]',
      ) as HTMLButtonElement;

      // Assert
      expect(document.activeElement).toBe(clientTab);
    });

    it('should close dialog and emit closed when close or Entendido button is clicked', () => {
      // Arrange
      let closedCount = 0;
      component.closed.subscribe(() => {
        closedCount += 1;
      });
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();
      const dialog = fixture.nativeElement.querySelector('[data-testid="help-center-modal"]') as HTMLDialogElement;
      const closeBtn = fixture.nativeElement.querySelector('[data-testid="help-center-close-btn"]') as HTMLButtonElement;
      const doneBtn = fixture.nativeElement.querySelector('[data-testid="help-center-done-btn"]') as HTMLButtonElement;

      // Act
      closeBtn.click();
      fixture.detectChanges();
      const openAfterCloseBtn = dialog.open;

      fixture.componentRef.setInput('isOpen', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();
      doneBtn.click();
      fixture.detectChanges();

      // Assert
      expect(openAfterCloseBtn).toBeFalse();
      expect(dialog.open).toBeFalse();
      expect(closedCount).toBe(2);
    });

    it('should display refined Art. 1221 and Art. 1257 legal copy in Store and Client guides', () => {
      // Arrange
      fixture.componentRef.setInput('initialRole', 'ADMIN_NEGOCIO');
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      // Act
      const storeText = fixture.nativeElement.textContent as string;
      const clientTab = fixture.nativeElement.querySelector(
        '[data-testid="help-tab-client"]',
      ) as HTMLButtonElement;
      clientTab.click();
      fixture.detectChanges();
      const clientText = fixture.nativeElement.textContent as string;

      // Assert
      expect(storeText).toContain('salvo autorizacion legal o contractual');
      expect(storeText).toContain('Credi no cobra gastos ni portes (S/ 0.00)');
      expect(clientText).toContain('salvo autorizacion legal o contractual');
      expect(clientText).toContain('Credi no cobra gastos ni portes (S/ 0.00)');
    });
  });

  describe('BadPathTests', () => {
    it('should emit closed on native dialog close event when isOpen is true and ignore duplicate close events', () => {
      // Arrange
      let closedCount = 0;
      component.closed.subscribe(() => {
        closedCount += 1;
      });
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();
      const dialog = fixture.nativeElement.querySelector('[data-testid="help-center-modal"]') as HTMLDialogElement;

      // Act
      dialog.dispatchEvent(new Event('close'));
      fixture.componentRef.setInput('isOpen', false);
      fixture.detectChanges();
      dialog.dispatchEvent(new Event('close'));

      // Assert
      expect(closedCount).toBe(1);
    });
  });

  describe('NeutralPathTests', () => {
    it('should start closed and handle pointer handlers safely without closing on inner clicks', () => {
      // Arrange
      let closedCount = 0;
      component.closed.subscribe(() => {
        closedCount += 1;
      });
      const dialog = fixture.nativeElement.querySelector('[data-testid="help-center-modal"]') as HTMLDialogElement;

      // Act
      const initialOpen = dialog.open;
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();
      const innerTab = fixture.nativeElement.querySelector('[data-testid="help-tab-store"]') as HTMLButtonElement;
      component.onDialogPointerDown(new PointerEvent('pointerdown', { bubbles: true }));
      component.onDialogPointerUp(new PointerEvent('pointerup', { bubbles: true }));
      innerTab.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      innerTab.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));

      // Assert
      expect(initialOpen).toBeFalse();
      expect(dialog.open).toBeTrue();
      expect(closedCount).toBe(0);
    });
  });
});
