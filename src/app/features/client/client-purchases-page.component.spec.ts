/**
 * Unit test suite for ClientPurchasesPageComponent (Screen 10 Purchases View).
 * Verifies online purchase rendering, modality filters, expandable schedules, offline empty-cache UX, generic errors, and retry reloads.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ClientPortalApiService } from '../../core/api/client-portal-api.service';
import { AuthService } from '../../core/auth/auth.service';
import {
  ClientAccountView,
  ClientPurchaseItem,
  UserProfile,
} from '../../core/models/domain.models';
import { OfflineConnectivityService } from '../../core/offline/offline-connectivity.service';
import { ClientPurchasesPageComponent } from './client-purchases-page.component';

describe('ClientPurchasesPageComponent', () => {
  let fixture: ComponentFixture<ClientPurchasesPageComponent>;
  let component: ClientPurchasesPageComponent;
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

  const accountViewUsd: ClientAccountView = {
    storeName: 'Bodega El Sol',
    clientFirstName: 'Maria',
    clientFullName: 'Maria Mendoza',
    clientCode: 'CLI-001',
    documentNumber: '72819043',
    currency: 'USD',
    dueDate: '2026-12-05',
    overdueDays: 0,
    totalDueToday: 45,
    imputationBreakdown: {
      mora: 0,
      interesCompensatorio: 3.2,
      capital: 41.8,
      total: 45,
    },
    creditLimit: 500,
    totalDebt: 150,
    availableCredit: 350,
    purchases: [],
    activeCondition: {
      currency: 'USD',
      creditLimit: 500,
      maxInstallments: 6,
      cutoffDay: 25,
      cutoffTime: '23:59:00',
      paymentDay: 5,
      compRateType: 'EFECTIVA',
      compRatePeriod: 'ANUAL',
      compRateDecimal: 0.185,
      compCapDays: null,
      moraRateType: 'EFECTIVA',
      moraRatePeriod: 'ANUAL',
      moraRateDecimal: 0.035,
      moraCapDays: null,
      acceptsLaw27291: true,
    },
  };

  const cuotasPurchase: ClientPurchaseItem = {
    id: 'pur-cuotas-1',
    ticketCode: 'TCK-101',
    purchaseDate: '2026-11-18',
    summaryDescription: 'Saco de arroz mayorista 50 kg',
    modality: 'CUOTAS',
    totalCredit: 130,
    installments: 3,
    constantInstallment: 45,
    singlePaymentTotalWithInterest: null,
    singlePaymentDueDate: null,
    nextDueDate: '2026-12-05',
    overdueInstallmentNumber: null,
    statusLabel: 'Al dia',
    schedule: [
      {
        period: 0,
        dueDate: '2026-11-25',
        isGrace: true,
        interest: 1.25,
        amortization: 0,
        payment: 0,
        balance: 131.25,
      },
      {
        period: 1,
        dueDate: '2026-12-05',
        isGrace: false,
        interest: 1.85,
        amortization: 43.15,
        payment: 45,
        balance: 88.1,
        status: 'PENDIENTE',
      },
    ],
  };

  const singlePurchase: ClientPurchaseItem = {
    id: 'pur-single-1',
    ticketCode: 'TCK-102',
    purchaseDate: '2026-11-20',
    summaryDescription: 'Lentejas bebe x Kg',
    modality: 'PAGO_UNICO',
    totalCredit: 25,
    installments: 1,
    constantInstallment: null,
    singlePaymentTotalWithInterest: 26.5,
    singlePaymentDueDate: '2026-12-05',
    nextDueDate: '2026-12-05',
    overdueInstallmentNumber: null,
    statusLabel: 'Pendiente',
    schedule: [],
  };

  const overduePurchase: ClientPurchaseItem = {
    id: 'pur-overdue-1',
    ticketCode: 'TCK-103',
    purchaseDate: '2026-10-10',
    summaryDescription: 'Aceite vegetal pack',
    modality: 'CUOTAS',
    totalCredit: 80,
    installments: 2,
    constantInstallment: null,
    singlePaymentTotalWithInterest: null,
    singlePaymentDueDate: null,
    nextDueDate: '2026-11-05',
    overdueInstallmentNumber: 1,
    statusLabel: 'Cuota vencida',
    schedule: [],
  };

  const settledPurchase: ClientPurchaseItem = {
    id: 'pur-settled-1',
    ticketCode: 'TCK-104',
    purchaseDate: '2026-09-12',
    summaryDescription: 'Azucar rubia 5 kg',
    modality: 'PAGO_UNICO',
    totalCredit: 22,
    installments: 1,
    constantInstallment: null,
    singlePaymentTotalWithInterest: null,
    singlePaymentDueDate: null,
    nextDueDate: null,
    overdueInstallmentNumber: null,
    statusLabel: 'Pagado',
    schedule: [],
  };

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();

    userSignal = signal<UserProfile | null>(clientUser);
    clientApiSpy = jasmine.createSpyObj<ClientPortalApiService>('ClientPortalApiService', [
      'getMyPurchases',
      'getMyAccount',
    ]);
    clientApiSpy.getMyPurchases.and.returnValue(of([cuotasPurchase, singlePurchase]));
    clientApiSpy.getMyAccount.and.returnValue(of(accountViewUsd));

    await TestBed.configureTestingModule({
      imports: [ClientPurchasesPageComponent],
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
    fixture?.destroy();
    httpMock.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should render online purchases list with account currency, store context, and modality summaries', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();

      const listEl = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-list"]',
      ) as HTMLElement;
      const cuotasCard = fixture.nativeElement.querySelector(
        '[data-testid="client-purchase-card-TCK-101"]',
      ) as HTMLElement;
      const singleCard = fixture.nativeElement.querySelector(
        '[data-testid="client-purchase-card-TCK-102"]',
      ) as HTMLElement;

      // Assert
      expect(component.state()).toBe('ready');
      expect(component.storeContext()).toBe('Tu cuenta en Bodega El Sol');
      expect(component.currency()).toBe('USD');
      expect(listEl).not.toBeNull();
      expect(cuotasCard.textContent).toContain('Saco de arroz mayorista 50 kg');
      expect(cuotasCard.textContent).toContain('3 x US$ 45.00');
      expect(singleCard.textContent).toContain('Lentejas bebe x Kg');
      expect(singleCard.textContent).toContain('Pago único · US$ 26.50 con interés al 05/12');
    });

    it('should filter purchases across CUOTAS, PAGO_UNICO, and TODAS chips', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const cuotasBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-filter-CUOTAS"]',
      ) as HTMLButtonElement;
      const singleBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-filter-PAGO_UNICO"]',
      ) as HTMLButtonElement;
      const allBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-filter-TODAS"]',
      ) as HTMLButtonElement;

      // Act
      cuotasBtn.click();
      fixture.detectChanges();
      const afterCuotasCount = component.filteredPurchases().length;
      const cuotasSelected = cuotasBtn.getAttribute('aria-selected');

      singleBtn.click();
      fixture.detectChanges();
      const afterSingleCount = component.filteredPurchases().length;
      const singleCode = component.filteredPurchases()[0]?.ticketCode;

      allBtn.click();
      fixture.detectChanges();
      const afterAllCount = component.filteredPurchases().length;

      // Assert
      expect(afterCuotasCount).toBe(1);
      expect(cuotasSelected).toBe('true');
      expect(afterSingleCount).toBe(1);
      expect(singleCode).toBe('TCK-102');
      expect(afterAllCount).toBe(2);
    });

    it('should expand and collapse installment schedule with grace period and regular quota rows', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const expandBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-purchase-expand-TCK-101"]',
      ) as HTMLButtonElement;

      // Act
      expandBtn.click();
      fixture.detectChanges();
      const scheduleEl = fixture.nativeElement.querySelector(
        '[data-testid="client-purchase-schedule-TCK-101"]',
      ) as HTMLElement;
      const expandedText = scheduleEl?.textContent ?? '';
      const expandedAttr = expandBtn.getAttribute('aria-expanded');

      expandBtn.click();
      fixture.detectChanges();
      const collapsedEl = fixture.nativeElement.querySelector(
        '[data-testid="client-purchase-schedule-TCK-101"]',
      );

      // Assert
      expect(scheduleEl).not.toBeNull();
      expect(expandedAttr).toBe('true');
      expect(expandedText).toContain('Periodo de gracia');
      expect(expandedText).toContain('Sin pago');
      expect(expandedText).toContain('Cuota 1');
      expect(expandedText).toContain('PENDIENTE');
      expect(collapsedEl).toBeNull();
      expect(expandBtn.getAttribute('aria-expanded')).toBe('false');
    });

    it('should reload purchases when retry button is clicked after an initial failure', () => {
      // Arrange
      clientApiSpy.getMyPurchases.and.returnValues(
        throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Server Error' })),
        of([cuotasPurchase]),
      );
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-retry-btn"]',
      ) as HTMLButtonElement;

      // Act
      retryBtn.click();
      fixture.detectChanges();

      const cardEl = fixture.nativeElement.querySelector(
        '[data-testid="client-purchase-card-TCK-101"]',
      ) as HTMLElement;

      // Assert
      expect(clientApiSpy.getMyPurchases).toHaveBeenCalledTimes(2);
      expect(component.state()).toBe('ready');
      expect(cardEl).not.toBeNull();
    });
  });

  describe('BadPathTests', () => {
    it('should render offline empty-cache error UX when HTTP status 0 occurs while offline', () => {
      // Arrange
      connectivity.reportNetworkState(false);
      clientApiSpy.getMyPurchases.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' })),
      );
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();

      const offlineWrapper = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-offline-empty-cache"]',
      ) as HTMLElement;
      const errorBox = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-error"]',
      ) as HTMLElement;
      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-retry-btn"]',
      ) as HTMLButtonElement;

      // Assert
      expect(component.state()).toBe('error');
      expect(component.offlineEmptyCache()).toBeTrue();
      expect(offlineWrapper).not.toBeNull();
      expect(errorBox.textContent).toContain('Historial de compras aún no guardado sin conexión');
      expect(errorBox.textContent).toContain('no perderas tu sesion');
      expect(retryBtn).not.toBeNull();
    });

    it('should render generic error state for HTTP 500 and for status 0 while online', () => {
      // Arrange
      connectivity.reportNetworkState(true);
      clientApiSpy.getMyPurchases.and.returnValues(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 500,
              error: { message: 'Error interno al consultar compras' },
            }),
        ),
        throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Network Error' })),
      );
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const firstOfflineFlag = component.offlineEmptyCache();
      const firstWrapper = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-offline-empty-cache"]',
      );
      const firstErrorText =
        fixture.nativeElement.querySelector('[data-testid="client-purchases-error"]')?.textContent ?? '';

      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-retry-btn"]',
      ) as HTMLButtonElement;
      retryBtn.click();
      fixture.detectChanges();
      const secondOfflineFlag = component.offlineEmptyCache();
      const secondErrorText =
        fixture.nativeElement.querySelector('[data-testid="client-purchases-error"]')?.textContent ?? '';

      // Assert
      expect(firstOfflineFlag).toBeFalse();
      expect(firstWrapper).toBeNull();
      expect(firstErrorText).toContain('No se pudieron consultar tus compras');
      expect(firstErrorText).toContain('Error interno al consultar compras');
      expect(secondOfflineFlag).toBeFalse();
      expect(secondErrorText).toContain('Verifica tu conexión');
    });

    it('should show filtered empty state with Ver todas action and reset filter when clicked', () => {
      // Arrange
      clientApiSpy.getMyPurchases.and.returnValue(of([singlePurchase]));
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const cuotasBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-filter-CUOTAS"]',
      ) as HTMLButtonElement;

      // Act
      cuotasBtn.click();
      fixture.detectChanges();
      const emptyBox = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-empty"]',
      ) as HTMLElement;
      const emptyActionBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-empty-action"]',
      ) as HTMLButtonElement;
      const emptyMessage = emptyBox?.textContent ?? '';

      emptyActionBtn.click();
      fixture.detectChanges();

      // Assert
      expect(emptyBox).not.toBeNull();
      expect(emptyMessage).toContain('No tienes compras registradas bajo esta modalidad.');
      expect(emptyActionBtn.textContent).toContain('Ver todas');
      expect(component.modalityFilter()).toBe('TODAS');
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-purchase-card-TCK-102"]'),
      ).not.toBeNull();
    });
  });

  describe('NeutralPathTests', () => {
    it('should display loading state while pending and base empty state when client has no purchases', () => {
      // Arrange
      const pendingPurchases$ = new Subject<ClientPurchaseItem[]>();
      clientApiSpy.getMyPurchases.and.returnValue(pendingPurchases$.asObservable());
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const loadingEl = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-loading"]',
      ) as HTMLElement;
      const loadingState = component.state();

      pendingPurchases$.next([]);
      pendingPurchases$.complete();
      fixture.detectChanges();
      const emptyEl = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-empty"]',
      ) as HTMLElement;
      const emptyAction = fixture.nativeElement.querySelector(
        '[data-testid="client-purchases-empty-action"]',
      );

      // Assert
      expect(loadingState).toBe('loading');
      expect(loadingEl).not.toBeNull();
      expect(component.state()).toBe('ready');
      expect(emptyEl.textContent).toContain('Sin compras en esta vista');
      expect(emptyAction).toBeNull();
    });

    it('should handle account metadata failure, absent user context, and overdue/settled status badges', () => {
      // Arrange
      userSignal.set(null);
      clientApiSpy.getMyAccount.and.returnValue(throwError(() => new Error('Account unavailable')));
      clientApiSpy.getMyPurchases.and.returnValue(
        of([overduePurchase, settledPurchase, singlePurchase]),
      );
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const overdueCard = fixture.nativeElement.querySelector(
        '[data-testid="client-purchase-card-TCK-103"]',
      ) as HTMLElement;
      const settledCard = fixture.nativeElement.querySelector(
        '[data-testid="client-purchase-card-TCK-104"]',
      ) as HTMLElement;

      // Assert
      expect(component.state()).toBe('ready');
      expect(component.currency()).toBe('PEN');
      expect(component.storeContext()).toBe('Credi · Cliente');
      expect(component.isOverdue(overduePurchase)).toBeTrue();
      expect(component.isSettled(settledPurchase)).toBeTrue();
      expect(component.isOverdue(singlePurchase)).toBeFalse();
      expect(component.isSettled(singlePurchase)).toBeFalse();
      expect(overdueCard.textContent).toContain('2 x S/ 0.00');
      expect(overdueCard.querySelector('.bg-danger-bg')).not.toBeNull();
      expect(settledCard.textContent).toContain('Pago único · S/ 22.00 con interés al -');
      expect(settledCard.querySelector('.bg-emerald-soft')).not.toBeNull();
    });

    it('should display adjusted final installment suffix via formatInstallmentPlanLabel (B-01)', () => {
      // Arrange
      const adjustedPurchase: ClientPurchaseItem = {
        ...cuotasPurchase,
        id: 'pur-adj',
        ticketCode: 'REC-9013',
        installments: 3,
        constantInstallment: 10.92,
        schedule: [
          { period: 1, dueDate: '2026-12-05', isGrace: false, interest: 0.4, amortization: 10.52, payment: 10.92, balance: 21.83 },
          { period: 2, dueDate: '2027-01-05', isGrace: false, interest: 0.25, amortization: 10.67, payment: 10.92, balance: 11.16 },
          { period: 3, dueDate: '2027-02-05', isGrace: false, interest: 0.1, amortization: 10.81, payment: 10.91, balance: 0 },
        ],
      };
      clientApiSpy.getMyPurchases.and.returnValue(of([adjustedPurchase]));
      fixture = TestBed.createComponent(ClientPurchasesPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const card = fixture.nativeElement.querySelector(
        '[data-testid="client-purchase-card-REC-9013"]',
      ) as HTMLElement;

      // Assert
      expect(card.textContent).toContain('3 x US$ 10.92 (últ. US$ 10.91)');
    });
  });
});
