/**
 * Unit test suite for UiStateComponent.
 * Verifies loading, empty, and error state rendering, fallback Spanish copy, and action outputs.
 */
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UiStateComponent } from './ui-state.component';

describe('UiStateComponent', () => {
  let fixture: ComponentFixture<UiStateComponent>;
  let component: UiStateComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UiStateComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(UiStateComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
  });

  describe('GoodPathTests', () => {
    it('should render loading status region with custom title and message', () => {
      // Arrange
      fixture.componentRef.setInput('mode', 'loading');
      fixture.componentRef.setInput('title', 'Cargando clientes...');
      fixture.componentRef.setInput('message', 'Un momento por favor.');
      fixture.componentRef.setInput('testIdPrefix', 'clients');

      // Act
      fixture.detectChanges();
      const el = fixture.nativeElement.querySelector('[data-testid="clients-loading"]') as HTMLElement;

      // Assert
      expect(el).not.toBeNull();
      expect(el.getAttribute('role')).toBe('status');
      expect(el.getAttribute('aria-live')).toBe('polite');
      expect(el.textContent).toContain('Cargando clientes...');
      expect(el.textContent).toContain('Un momento por favor.');
    });

    it('should render empty state with action button and emit action on click', () => {
      // Arrange
      fixture.componentRef.setInput('mode', 'empty');
      fixture.componentRef.setInput('title', 'Sin productos');
      fixture.componentRef.setInput('message', 'Agrega tu primer producto.');
      fixture.componentRef.setInput('actionLabel', 'Limpiar filtros');
      fixture.componentRef.setInput('testIdPrefix', 'catalog');
      let emitted = 0;
      component.action.subscribe(() => {
        emitted += 1;
      });

      // Act
      fixture.detectChanges();
      const btn = fixture.nativeElement.querySelector('[data-testid="catalog-empty-action"]') as HTMLButtonElement;
      btn.click();

      // Assert
      expect(btn.textContent?.trim()).toBe('Limpiar filtros');
      expect(emitted).toBe(1);
    });
  });

  describe('BadPathTests', () => {
    it('should render error alert with default fallback text and emit retry action', () => {
      // Arrange
      fixture.componentRef.setInput('mode', 'error');
      fixture.componentRef.setInput('testIdPrefix', 'pos');
      let retries = 0;
      component.action.subscribe(() => {
        retries += 1;
      });

      // Act
      fixture.detectChanges();
      const alertEl = fixture.nativeElement.querySelector('[data-testid="pos-error"]') as HTMLElement;
      const retryBtn = fixture.nativeElement.querySelector('[data-testid="pos-retry-btn"]') as HTMLButtonElement;
      retryBtn.click();

      // Assert
      expect(alertEl.getAttribute('role')).toBe('alert');
      expect(alertEl.textContent).toContain('No se pudo completar la operacion');
      expect(alertEl.textContent).toContain('Ocurrio un error al consultar el servicio.');
      expect(retryBtn.textContent).toContain('Reintentar');
      expect(retries).toBe(1);
    });
  });

  describe('NeutralPathTests', () => {
    it('should use default ui-state prefix and omit empty CTA button when actionLabel is blank', () => {
      // Arrange
      fixture.componentRef.setInput('mode', 'empty');

      // Act
      fixture.detectChanges();
      const emptyEl = fixture.nativeElement.querySelector('[data-testid="ui-state-empty"]') as HTMLElement;
      const actionBtn = fixture.nativeElement.querySelector('[data-testid="ui-state-empty-action"]');

      // Assert
      expect(emptyEl).not.toBeNull();
      expect(emptyEl.textContent).toContain('Sin registros por mostrar');
      expect(actionBtn).toBeNull();
    });
  });
});
