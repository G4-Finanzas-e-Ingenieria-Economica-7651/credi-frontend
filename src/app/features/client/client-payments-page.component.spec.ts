/**
 * Unit test suite for ClientPaymentsPageComponent (Screen 10 Payments View).
 * Verifies online payment history rendering, Art. 1257 breakdown, printable receipt modal, offline empty-cache UX, generic errors, and retry reloads.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ClientPortalApiService } from '../../core/api/client-portal-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { ClientPaymentRecord, UserProfile } from '../../core/models/domain.models';
import { OfflineConnectivityService } from '../../core/offline/offline-connectivity.service';
import { ClientPaymentsPageComponent } from './client-payments-page.component';

describe('ClientPaymentsPageComponent', () => {
  let fixture: ComponentFixture<ClientPaymentsPageComponent>;
  let component: ClientPaymentsPageComponent;
  let clientApiSpy: jasmine.SpyObj<ClientPortalApiService>;
  let connectivity: OfflineConnectivityService;
  let httpMock: HttpTestingController;
  let userSignal: ReturnType<typeof signal<UserProfile | null>>;

  const clientUser: UserProfile = {
    id: 'u-client-1',
    role: 'CLIENTE',
    storeId: 'store-1',
    storeName: 'Bodega El Sol',
    clientId: 'cli-1',
    clientCode: 'CLI-001',
    email: 'cliente@credi.pe',
    fullName: 'Maria Mendoza',
  };

  const yapePayment: ClientPaymentRecord = {
    paymentId: 'pay-1',
    cutoffDate: '2026-11-25',
    paymentDateTime: '2026-11-26T14:35:00',
    currency: 'PEN',
    totalAmount: 120.5,
    mora: 2.5,
    interesCompensatorio: 8,
    capital: 110,
    paymentMethod: 'YAPE_PLIN',
    operationNumber: 'OP-9912',
  };

  const cashPayment: ClientPaymentRecord = {
    paymentId: 'pay-2',
    cutoffDate: '2026-10-25',
    paymentDateTime: '2026-10-28T09:15:00',
    currency: 'PEN',
    totalAmount: 65,
    mora: 0,
    interesCompensatorio: 5,
    capital: 60,
    paymentMethod: 'EFECTIVO',
    operationNumber: null,
  };

  const posUsdPayment: ClientPaymentRecord = {
    paymentId: 'pay-3',
    cutoffDate: '2026-09-25',
    paymentDateTime: '2026-09-27T18:05:00',
    currency: 'USD',
    totalAmount: 45,
    mora: 0,
    interesCompensatorio: 3.2,
    capital: 41.8,
    paymentMethod: 'POS',
    operationNumber: 'POS-4401',
  };

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();

    userSignal = signal<UserProfile | null>(clientUser);
    clientApiSpy = jasmine.createSpyObj<ClientPortalApiService>('ClientPortalApiService', [
      'getMyPayments',
    ]);
    clientApiSpy.getMyPayments.and.returnValue(of([yapePayment, cashPayment, posUsdPayment]));

    await TestBed.configureTestingModule({
      imports: [ClientPaymentsPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ClientPortalApiService, useValue: clientApiSpy },
        {
          provide: AuthService,
          useValue: {
            user: userSignal.asReadonly(),
            role: signal<'CLIENTE' | null>('CLIENTE').asReadonly(),
          },
        },
      ],
    }).compileComponents();

    connectivity = TestBed.inject(OfflineConnectivityService);
    connectivity.reportNetworkState(true);
    spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    if (component) {
      component.selectedReceipt.set(null);
      fixture?.detectChanges();
    }
    fixture?.destroy();
    httpMock.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should render online payment cards with Art. 1257 breakdown, payment methods, and currencies', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientPaymentsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();

      const listEl = fixture.nativeElement.querySelector(
        '[data-testid="client-payments-list"]',
      ) as HTMLElement;
      const yapeCard = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-card-pay-1"]',
      ) as HTMLElement;
      const cashCard = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-card-pay-2"]',
      ) as HTMLElement;
      const posCard = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-card-pay-3"]',
      ) as HTMLElement;

      // Assert
      expect(component.state()).toBe('ready');
      expect(listEl).not.toBeNull();
      expect(yapeCard.textContent).toContain('Yape / Plin');
      expect(yapeCard.textContent).toContain('OP-9912');
      expect(yapeCard.textContent).toContain('S/ 120.50');
      expect(yapeCard.textContent).toContain('S/ 2.50');
      expect(cashCard.textContent).toContain('Efectivo');
      expect(cashCard.textContent).not.toContain('N.º op.');
      expect(posCard.textContent).toContain('POS');
      expect(posCard.textContent).toContain('US$ 45.00');
    });

    it('should open printable receipt dialog, call window.print(), and close via header and footer buttons', () => {
      // Arrange
      const printSpy = spyOn(window, 'print');
      fixture = TestBed.createComponent(ClientPaymentsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const openBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-receipt-btn-pay-1"]',
      ) as HTMLButtonElement;

      // Act
      openBtn.click();
      fixture.detectChanges();

      const dialog = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-receipt-modal"]',
      ) as HTMLDialogElement;
      const modalText = dialog.textContent ?? '';
      const printBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-print-btn"]',
      ) as HTMLButtonElement;
      const closeBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-close-btn"]',
      ) as HTMLButtonElement;

      printBtn.click();
      closeBtn.click();
      fixture.detectChanges();
      const closedAfterHeaderBtn = !dialog.open && component.selectedReceipt() === null;

      openBtn.click();
      fixture.detectChanges();
      const footerCloseBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-footer-close-btn"]',
      ) as HTMLButtonElement;
      footerCloseBtn.click();
      fixture.detectChanges();

      // Assert
      expect(modalText).toContain('Comprobante de pago');
      expect(modalText).toContain('Bodega El Sol');
      expect(modalText).toContain('Maria Mendoza');
      expect(modalText).toContain('Ref. pay-1');
      expect(modalText).toContain('OP-9912');
      expect(printSpy).toHaveBeenCalledTimes(1);
      expect(closedAfterHeaderBtn).toBeTrue();
      expect(dialog.open).toBeFalse();
      expect(component.selectedReceipt()).toBeNull();
    });

    it('should reload payments when retry button is clicked after an initial failure', () => {
      // Arrange
      clientApiSpy.getMyPayments.and.returnValues(
        throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Server Error' })),
        of([yapePayment]),
      );
      fixture = TestBed.createComponent(ClientPaymentsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-payments-retry-btn"]',
      ) as HTMLButtonElement;

      // Act
      retryBtn.click();
      fixture.detectChanges();

      const cardEl = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-card-pay-1"]',
      ) as HTMLElement;

      // Assert
      expect(clientApiSpy.getMyPayments).toHaveBeenCalledTimes(2);
      expect(component.state()).toBe('ready');
      expect(cardEl).not.toBeNull();
    });
  });

  describe('BadPathTests', () => {
    it('should render offline empty-cache error UX when HTTP status 0 occurs while offline', () => {
      // Arrange
      connectivity.reportNetworkState(false);
      clientApiSpy.getMyPayments.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' })),
      );
      fixture = TestBed.createComponent(ClientPaymentsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();

      const offlineWrapper = fixture.nativeElement.querySelector(
        '[data-testid="client-payments-offline-empty-cache"]',
      ) as HTMLElement;
      const errorBox = fixture.nativeElement.querySelector(
        '[data-testid="client-payments-error"]',
      ) as HTMLElement;
      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-payments-retry-btn"]',
      ) as HTMLButtonElement;

      // Assert
      expect(component.state()).toBe('error');
      expect(component.offlineEmptyCache()).toBeTrue();
      expect(offlineWrapper).not.toBeNull();
      expect(errorBox.textContent).toContain('Historial de pagos aún no guardado sin conexión');
      expect(errorBox.textContent).toContain('no perderas tu sesion');
      expect(retryBtn).not.toBeNull();
    });

    it('should render generic error state for HTTP 500 and for status 0 while online', () => {
      // Arrange
      connectivity.reportNetworkState(true);
      clientApiSpy.getMyPayments.and.returnValues(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 500,
              error: { message: 'Servicio de pagos no disponible' },
            }),
        ),
        throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Network Error' })),
      );
      fixture = TestBed.createComponent(ClientPaymentsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const firstOfflineFlag = component.offlineEmptyCache();
      const firstWrapper = fixture.nativeElement.querySelector(
        '[data-testid="client-payments-offline-empty-cache"]',
      );
      const firstErrorText =
        fixture.nativeElement.querySelector('[data-testid="client-payments-error"]')?.textContent ?? '';

      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-payments-retry-btn"]',
      ) as HTMLButtonElement;
      retryBtn.click();
      fixture.detectChanges();
      const secondOfflineFlag = component.offlineEmptyCache();
      const secondErrorText =
        fixture.nativeElement.querySelector('[data-testid="client-payments-error"]')?.textContent ?? '';

      // Assert
      expect(firstOfflineFlag).toBeFalse();
      expect(firstWrapper).toBeNull();
      expect(firstErrorText).toContain('No se pudo consultar tu historial de pagos');
      expect(firstErrorText).toContain('Servicio de pagos no disponible');
      expect(secondOfflineFlag).toBeFalse();
      expect(secondErrorText).toContain('Verifica tu conexión');
    });
  });

  describe('NeutralPathTests', () => {
    it('should display loading state while pending and empty state when client has no payments', () => {
      // Arrange
      const pendingPayments$ = new Subject<ClientPaymentRecord[]>();
      clientApiSpy.getMyPayments.and.returnValue(pendingPayments$.asObservable());
      fixture = TestBed.createComponent(ClientPaymentsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const loadingEl = fixture.nativeElement.querySelector(
        '[data-testid="client-payments-loading"]',
      ) as HTMLElement;
      const loadingState = component.state();

      pendingPayments$.next([]);
      pendingPayments$.complete();
      fixture.detectChanges();
      const emptyEl = fixture.nativeElement.querySelector(
        '[data-testid="client-payments-empty"]',
      ) as HTMLElement;

      // Assert
      expect(loadingState).toBe('loading');
      expect(loadingEl).not.toBeNull();
      expect(component.state()).toBe('ready');
      expect(emptyEl.textContent).toContain('Aún no registras pagos');
    });

    it('should handle fallback labels, receipt without operationNumber, and dialog close/pointer handlers', () => {
      // Arrange
      userSignal.set(null);
      clientApiSpy.getMyPayments.and.returnValue(of([cashPayment]));
      fixture = TestBed.createComponent(ClientPaymentsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const dialog = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-receipt-modal"]',
      ) as HTMLDialogElement;

      // Act
      component.openReceipt(cashPayment);
      fixture.detectChanges();
      const modalTextWithoutOp = dialog.textContent ?? '';

      component.onReceiptPointerDown(new PointerEvent('pointerdown', { clientX: -10, clientY: -10 }));
      component.onReceiptPointerUp(new PointerEvent('pointerup', { clientX: -10, clientY: -10 }));
      component.onReceiptNativeClose();
      fixture.detectChanges();
      const afterNativeClose = component.selectedReceipt();
      component.onReceiptNativeClose();

      // Assert
      expect(component.storeContext()).toBe('Mi tienda Credi');
      expect(component.clientFullName()).toBe('Cliente Credi');
      expect(component.formatMoney(12.5)).toBe('S/ 12.50');
      expect(modalTextWithoutOp).not.toContain('N.o operacion');
      expect(afterNativeClose).toBeNull();
      expect(component.selectedReceipt()).toBeNull();
    });

    it('should display receiptCode PAG-XXXX prominently in payment card and receipt dialog (B-02)', () => {
      // Arrange
      const folioPayment: ClientPaymentRecord = {
        ...yapePayment,
        paymentId: 'pay-uuid-9',
        receiptCode: 'PAG-0009',
      };
      clientApiSpy.getMyPayments.and.returnValue(of([folioPayment]));
      fixture = TestBed.createComponent(ClientPaymentsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const codeEl = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-code-pay-uuid-9"]',
      ) as HTMLElement;
      component.openReceipt(folioPayment);
      fixture.detectChanges();
      const dialogCodeEl = fixture.nativeElement.querySelector(
        '[data-testid="client-payment-receipt-code"]',
      ) as HTMLElement;

      // Assert
      expect(codeEl.textContent).toContain('PAG-0009');
      expect(dialogCodeEl.textContent).toContain('Ref. PAG-0009');
    });
  });
});
