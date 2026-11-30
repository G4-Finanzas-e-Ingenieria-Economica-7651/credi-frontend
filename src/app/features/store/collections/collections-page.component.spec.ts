/**
 * Unit test suite for CollectionsPageComponent (Screen 9 Cobranza).
 * Verifies OperationalClockService header/fixed-clock badge, Art. 1221/1257 legal copy, payment methods, receipts, and errors.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  ClientSummary,
  CollectionPendingSummary,
  PaymentReceipt,
  UserProfile,
} from '../../../core/models/domain.models';
import { CollectionsPageComponent } from './collections-page.component';

describe('CollectionsPageComponent', () => {
  let fixture: ComponentFixture<CollectionsPageComponent>;
  let component: CollectionsPageComponent;
  let clientsApiSpy: jasmine.SpyObj<StoreClientsApiService>;
  let opsApiSpy: jasmine.SpyObj<StoreOperationsApiService>;
  let httpMock: HttpTestingController;
  let router: Router;
  let routeStub: { snapshot: { queryParamMap: ParamMap } };
  let fixedClockSignal: ReturnType<typeof signal<boolean>>;

  const debtorClient: ClientSummary = {
    id: 'cli-1',
    clientCode: 'CLI-001',
    documentType: 'DNI',
    documentNumber: '72819043',
    firstName: 'Maria',
    lastName: 'Mendoza',
    fullName: 'Maria Mendoza',
    phone: '987654321',
    address: 'Av. Los Fresnos 452',
    username: 'maria.mendoza',
    status: 'ACTIVO',
    healthStatus: 'CON_ATRASO',
    currency: 'PEN',
    creditLimit: 500,
    currentDebt: 140,
    availableCredit: 360,
    overdueDays: 4,
    cutoffDay: 25,
    paymentDay: 5,
    maxInstallments: 6,
    compAnnualEffectiveRateDecimal: 0.185,
  };

  const clearClient: ClientSummary = {
    ...debtorClient,
    id: 'cli-2',
    clientCode: 'CLI-002',
    documentNumber: '44556677',
    firstName: 'Luis',
    lastName: 'Quispe',
    fullName: 'Luis Quispe',
    healthStatus: 'AL_DIA',
    currentDebt: 0,
    availableCredit: 500,
    overdueDays: 0,
  };

  const pendingSummary: CollectionPendingSummary = {
    cutOffId: 'cut-1',
    clientId: 'cli-1',
    clientCode: 'CLI-001',
    clientName: 'Maria Mendoza',
    documentNumber: '72819043',
    clientPhone: '987654321',
    currency: 'PEN',
    paymentDueDate: '2026-11-24',
    overdueDays: 4,
    creditLimit: 500,
    availableCredit: 360,
    totalDueToday: 142.85,
    imputationBreakdown: {
      mora: 1.85,
      interesCompensatorio: 11.0,
      capital: 130.0,
      total: 142.85,
    },
    projectedRemainingCutoffBalance: 0,
    availableCreditAfterPayment: 500,
  };

  const emittedReceipt: PaymentReceipt = {
    paymentId: 'pay-900',
    cutOffId: 'cut-1',
    storeName: 'Bodega Don Jose',
    clientId: 'cli-1',
    clientCode: 'CLI-001',
    clientName: 'Maria Mendoza',
    documentNumber: '72819043',
    currency: 'PEN',
    paymentDateTime: '2026-11-28T10:00:00',
    paymentMethod: 'YAPE_PLIN',
    operationNumber: 'OP-778219',
    allocation: {
      mora: 1.85,
      interesCompensatorio: 11.0,
      capital: 130.0,
      total: 142.85,
    },
    remainingCutoffBalance: 0,
    availableCreditAfterPayment: 500,
  };

  const userProfile: UserProfile = {
    id: 'u-store',
    role: 'ADMIN_NEGOCIO',
    storeId: 'store-3',
    storeName: 'Bodega Don Jose',
    clientId: null,
    clientCode: null,
    email: 'tienda@credi.pe',
    fullName: 'Don Jose',
  };

  beforeEach(async () => {
    fixedClockSignal = signal(true);
    routeStub = { snapshot: { queryParamMap: convertToParamMap({}) } };

    clientsApiSpy = jasmine.createSpyObj<StoreClientsApiService>('StoreClientsApiService', [
      'listClients',
    ]);
    opsApiSpy = jasmine.createSpyObj<StoreOperationsApiService>('StoreOperationsApiService', [
      'getPendingCollection',
      'registerPayment',
    ]);

    clientsApiSpy.listClients.and.returnValue(of([clearClient, debtorClient]));
    opsApiSpy.getPendingCollection.and.callFake((clientId: string) =>
      clientId === 'cli-1'
        ? of(pendingSummary)
        : of({ ...pendingSummary, cutOffId: '', totalDueToday: 0 }),
    );
    opsApiSpy.registerPayment.and.returnValue(of(emittedReceipt));

    await TestBed.configureTestingModule({
      imports: [CollectionsPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: StoreClientsApiService, useValue: clientsApiSpy },
        { provide: StoreOperationsApiService, useValue: opsApiSpy },
        {
          provide: OperationalClockService,
          useValue: {
            now: () => new Date(2026, 10, 28, 10, 0, 0),
            nowLocalInputValue: () => '2026-11-28T10:00:00',
            todayLabel: () => '28/11/2026 · 10:00',
            isFixedClock: fixedClockSignal.asReadonly(),
            operationalDate: signal('2026-11-28').asReadonly(),
            operationalDateLabel: () => '28/11/2026',
            syncVersion: signal(1).asReadonly(),
          },
        },
        {
          provide: AuthService,
          useValue: {
            user: signal<UserProfile | null>(userProfile).asReadonly(),
            role: signal<'ADMIN_NEGOCIO' | null>('ADMIN_NEGOCIO').asReadonly(),
          },
        },
        { provide: ActivatedRoute, useValue: routeStub },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    fixture?.destroy();
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should render operationalClock.todayLabel() in header, show fixed-clock badge only when isFixedClock is true, and show Art. 1221/1257 legal copy', () => {
      // Arrange
      fixedClockSignal.set(true);
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const pageText = fixture.nativeElement.textContent as string;
      const fixedBadgeWhenTrue = fixture.nativeElement.querySelector(
        '[data-testid="collections-fixed-clock-badge"]',
      ) as HTMLElement;
      const amountInput = fixture.nativeElement.querySelector(
        '[data-testid="collections-amount-input"]',
      ) as HTMLInputElement;

      fixedClockSignal.set(false);
      fixture.detectChanges();
      const fixedBadgeWhenFalse = fixture.nativeElement.querySelector(
        '[data-testid="collections-fixed-clock-badge"]',
      );

      // Assert
      expect(pageText).toContain('28/11/2026 · 10:00');
      expect(fixedBadgeWhenTrue).not.toBeNull();
      expect(fixedBadgeWhenTrue.textContent).toContain('Fecha operativa: 28/11/2026');
      expect(fixedBadgeWhenFalse).toBeNull();
      expect(amountInput.readOnly).toBeTrue();
      expect(amountInput.value).toBe('142.85');
      expect(pageText).toContain('salvo autorizacion legal o contractual');
      expect(pageText).toContain('Credi no cobra gastos ni portes (S/ 0.00)');
    });

    it('should register YAPE_PLIN payment with operation number, emit official receipt, and reset for next collection', () => {
      // Arrange
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const yapeTab = fixture.nativeElement.querySelector(
        '[data-testid="collections-method-YAPE_PLIN"]',
      ) as HTMLButtonElement;

      // Act
      yapeTab.click();
      fixture.detectChanges();
      const opInput = fixture.nativeElement.querySelector(
        '[data-testid="collections-operation-input"]',
      ) as HTMLInputElement;
      opInput.value = 'OP-778219';
      opInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const submitBtn = fixture.nativeElement.querySelector(
        '[data-testid="collections-submit-btn"]',
      ) as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();

      const receiptCard = fixture.nativeElement.querySelector(
        '[data-testid="collections-receipt-card"]',
      ) as HTMLElement;
      const nextBtn = fixture.nativeElement.querySelector(
        '[data-testid="collections-next-client-btn"]',
      ) as HTMLButtonElement;
      const receiptText = receiptCard.textContent ?? '';
      nextBtn.click();
      fixture.detectChanges();

      // Assert
      expect(opsApiSpy.registerPayment).toHaveBeenCalledWith({
        cutOffId: 'cut-1',
        amountReceived: 142.85,
        paymentMethod: 'YAPE_PLIN',
        operationNumber: 'OP-778219',
      });
      expect(receiptText).toContain('Cancelado (Art. 1221 C.C.)');
      expect(receiptText).toContain('Imputación legal (Art. 1257 C.C.)');
      expect(receiptText).toContain('OP-778219');
      expect(component.receipt()).toBeNull();
    });

    it('should register EFECTIVO payment with null operationNumber and filter clients by DNI or name', () => {
      // Arrange
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.onSearchChange('44556677');
      fixture.detectChanges();
      const switchedToClearId = component.selectedClientId();

      component.onSearchChange('Maria');
      fixture.detectChanges();
      component.selectMethod('EFECTIVO');
      component.registerPayment(pendingSummary);
      fixture.detectChanges();

      // Assert
      expect(switchedToClearId).toBe('cli-2');
      expect(component.selectedClientId()).toBe('cli-1');
      expect(opsApiSpy.registerPayment).toHaveBeenCalledWith({
        cutOffId: 'cut-1',
        amountReceived: 142.85,
        paymentMethod: 'EFECTIVO',
        operationNumber: null,
      });
    });
  });

  describe('BadPathTests', () => {
    it('should require operationNumber for YAPE_PLIN or POS without calling registerPayment', () => {
      // Arrange
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.selectMethod('POS');
      component.operationNumber.set('   ');
      component.registerPayment(pendingSummary);
      fixture.detectChanges();

      const errorEl = fixture.nativeElement.querySelector(
        '[data-testid="collections-submit-error"]',
      ) as HTMLElement;

      // Assert
      expect(opsApiSpy.registerPayment).not.toHaveBeenCalled();
      expect(errorEl.textContent).toContain('Ingresa el número de operación');
    });

    it('should display submit error when registerPayment fails and pending error when getPendingCollection fails', () => {
      // Arrange
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      opsApiSpy.registerPayment.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { message: 'No se aceptan pagos parciales' },
            }),
        ),
      );

      // Act
      component.registerPayment(pendingSummary);
      fixture.detectChanges();
      const submitErr = component.submitError();

      opsApiSpy.getPendingCollection.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Fallo consulta' } })),
      );
      component.reloadPending();
      fixture.detectChanges();

      // Assert
      expect(component.submitting()).toBeFalse();
      expect(submitErr).toContain('No se aceptan pagos parciales');
      expect(component.pendingState()).toBe('error');
      expect(component.pendingError()).toContain('Fallo consulta');
    });

    it('should handle listClients failure and HTTP 404 pending collection cleanly', () => {
      // Arrange
      clientsApiSpy.listClients.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Cartera caida' } })),
      );
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const clientsErrState = component.clientsState();

      // Act
      clientsApiSpy.listClients.and.returnValue(of([debtorClient]));
      opsApiSpy.getPendingCollection.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found' })),
      );
      component.loadClients();
      fixture.detectChanges();

      // Assert
      expect(clientsErrState).toBe('error');
      expect(component.clientsState()).toBe('ready');
      expect(component.pendingState()).toBe('empty');
      expect(component.pendingSummary()).toBeNull();
    });
  });

  describe('NeutralPathTests', () => {
    it('should navigate to account statement or clients list and compute barPercent and WhatsApp URLs', () => {
      // Arrange
      routeStub.snapshot.queryParamMap = convertToParamMap({ clientId: 'cli-1' });
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const navSpy = spyOn(router, 'navigate').and.resolveTo(true);
      const printSpy = spyOn(window, 'print');

      // Act
      const zeroBar = component.barPercent(0, 100);
      const tinyBar = component.barPercent(1, 500);
      const waUrl = component.pendingWhatsappUrl(pendingSummary);
      const receiptWa = component.receiptWhatsappUrl(emittedReceipt);
      component.printTicket();
      component.goToAccountStatement();
      component.selectedClientId.set('');
      component.goToAccountStatement();
      component.goToClients();

      // Assert
      expect(zeroBar).toBe(0);
      expect(tinyBar).toBe(4);
      expect(waUrl).toContain('https://wa.me/');
      expect(receiptWa).toContain('https://wa.me/');
      expect(printSpy).toHaveBeenCalled();
      expect(navSpy).toHaveBeenCalledWith(['/store/accounts', 'cli-1']);
      expect(navSpy).toHaveBeenCalledWith(['/store/accounts']);
      expect(navSpy).toHaveBeenCalledWith(['/store/clients']);
    });

    it('should render empty state when store has zero clients', () => {
      // Arrange
      clientsApiSpy.listClients.and.returnValue(of([]));
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const emptyBanner = fixture.nativeElement.querySelector(
        '[data-testid="collections-init-empty"]',
      );

      // Assert
      expect(component.clientsState()).toBe('ready');
      expect(component.clients().length).toBe(0);
      expect(emptyBanner).not.toBeNull();
    });

    it('should render Sin listas vencidas with S/ 0.00 and informational upcoming due info without pay button when cutOffId is null (C-03) and display receiptCode PAG-XXXX (B-02)', () => {
      // Arrange
      const upcomingOnlySummary: CollectionPendingSummary = {
        ...pendingSummary,
        cutOffId: null,
        paymentDueDate: null,
        overdueDays: 0,
        totalDueToday: 0,
        imputationBreakdown: { mora: 0, interesCompensatorio: 0, capital: 0, total: 0 },
        upcomingCutOffTotal: 82.36,
        upcomingPaymentDueDate: '2026-12-05',
      };
      opsApiSpy.getPendingCollection.and.returnValue(of(upcomingOnlySummary));
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const emptyCard = fixture.nativeElement.querySelector(
        '[data-testid="collections-pending-empty"]',
      ) as HTMLElement;
      const upcomingInfo = fixture.nativeElement.querySelector(
        '[data-testid="collections-upcoming-info"]',
      ) as HTMLElement;
      const submitBtnWhenEmpty = fixture.nativeElement.querySelector(
        '[data-testid="collections-submit-btn"]',
      );

      // Also verify B-02 receiptCode display on emitted receipt
      opsApiSpy.registerPayment.and.returnValue(
        of({ ...emittedReceipt, receiptCode: 'PAG-0042' }),
      );
      component.selectMethod('EFECTIVO');
      component.registerPayment(pendingSummary);
      fixture.detectChanges();
      const receiptCodeEl = fixture.nativeElement.querySelector(
        '[data-testid="collections-receipt-code"]',
      ) as HTMLElement;

      // Assert
      expect(emptyCard.textContent).toContain('Sin listas vencidas');
      expect(emptyCard.textContent).toContain('S/ 0.00');
      expect(upcomingInfo.textContent).toContain('S/ 82.36');
      expect(upcomingInfo.textContent).toContain('05/12/2026');
      expect(submitBtnWhenEmpty).toBeNull();
      expect(receiptCodeEl.textContent).toContain('PAG-0042');
    });
  });
});
