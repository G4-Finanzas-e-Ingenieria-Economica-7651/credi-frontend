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
    paymentDueDate: '2026-11-05',
    overdueDays: 5,
    creditLimit: 500,
    availableCredit: 356.81,
    totalDueToday: 143.19,
    imputationBreakdown: {
      mora: 0.07,
      interesCompensatorio: 5.09,
      capital: 138.03,
      total: 143.19,
    },
    projectedRemainingCutoffBalance: 0,
    availableCreditAfterPayment: 500,
    evaluationDate: '2026-11-10',
    compensatoryRateLabel: 'TEA 18.50%',
    moratoryRateLabel: 'TEA 3.50%',
    originalCompensatoryInterest: 4.75,
    overdueCompensatoryInterest: 0.34,
    items: [
      {
        ticketCode: 'REC-9001',
        description: 'Canasta semanal',
        itemType: 'COMPRA',
        purchaseDate: '2026-10-05',
        dueDate: '2026-11-05',
        originalDays: 31,
        overdueDays: 5,
        capital: 138.03,
        originalCompensatory: 4.75,
        overdueCompensatory: 0.34,
        totalDue: 143.12,
      },
    ],
  };

  const emittedReceipt: PaymentReceipt = {
    paymentId: 'pay-900',
    receiptCode: 'PAG-0900',
    cutOffId: 'cut-1',
    storeName: 'Bodega Don Jose',
    clientId: 'cli-1',
    clientCode: 'CLI-001',
    clientName: 'Maria Mendoza',
    documentNumber: '72819043',
    currency: 'PEN',
    paymentDateTime: '2026-11-10T10:00:00',
    paymentMethod: 'YAPE_PLIN',
    operationNumber: 'OP-778219',
    allocation: {
      mora: 0.07,
      interesCompensatorio: 5.09,
      capital: 138.03,
      total: 143.19,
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
      'registerEarlySettlement',
    ]);

    clientsApiSpy.listClients.and.returnValue(of([clearClient, debtorClient]));
    opsApiSpy.getPendingCollection.and.callFake((clientId: string) =>
      clientId === 'cli-1'
        ? of(pendingSummary)
        : of({ ...pendingSummary, cutOffId: '', totalDueToday: 0 }),
    );
    opsApiSpy.registerPayment.and.returnValue(of(emittedReceipt));
    opsApiSpy.registerEarlySettlement.and.returnValue(of(emittedReceipt));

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
      expect(amountInput.value).toBe('143.19');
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
        amountReceived: 143.19,
        paymentMethod: 'YAPE_PLIN',
        operationNumber: 'OP-778219',
      });
      expect(receiptText).toContain('Cancelado (Art. 1221 C.C.)');
      expect(receiptText).toContain('Imputación legal (Art. 1257 C.C.)');
      expect(receiptText).toContain('OP-778219');
      expect(component.receipt()).toBeNull();
    });

    it('should render the print-only pending debt ticket with the total and hide it once a receipt is emitted', () => {
      // Arrange
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const selector = '[data-testid="collections-pending-print-ticket"]';

      // Act
      const ticketBefore = fixture.nativeElement.querySelector(selector) as HTMLElement;
      (
        fixture.nativeElement.querySelector('[data-testid="collections-submit-btn"]') as HTMLButtonElement
      ).click();
      fixture.detectChanges();
      const ticketAfter = fixture.nativeElement.querySelector(selector);

      // Assert
      expect(ticketBefore).not.toBeNull();
      expect(ticketBefore.textContent).toContain('Ticket de deuda pendiente');
      expect(ticketBefore.textContent).toContain('143.19');
      expect(component.receipt()).not.toBeNull();
      expect(ticketAfter).toBeNull();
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
        amountReceived: 143.19,
        paymentMethod: 'EFECTIVO',
        operationNumber: null,
      });
    });

    it('should recalculate pending collection by paymentDate, display rate badge, Art. 1257 comp breakdown, and items table', () => {
      // Arrange
      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const dateInput = fixture.nativeElement.querySelector(
        '[data-testid="collections-payment-date-input"]',
      ) as HTMLInputElement;
      const recalcBtn = fixture.nativeElement.querySelector(
        '[data-testid="collections-recalculate-btn"]',
      ) as HTMLButtonElement;
      const rateBadge = fixture.nativeElement.querySelector(
        '[data-testid="collections-rate-badge"]',
      ) as HTMLElement;
      const compBreakdown = fixture.nativeElement.querySelector(
        '[data-testid="collections-comp-breakdown"]',
      ) as HTMLElement;
      const itemsTable = fixture.nativeElement.querySelector(
        '[data-testid="collections-items-table"]',
      ) as HTMLElement;

      // Act
      dateInput.value = '2026-11-05';
      dateInput.dispatchEvent(new Event('input'));
      component.onPaymentDateChange('2026-11-05');
      recalcBtn.click();
      fixture.detectChanges();

      component.selectMethod('EFECTIVO');
      component.registerPayment(pendingSummary);
      fixture.detectChanges();

      // Assert
      expect(rateBadge.textContent).toContain('TEA 18.50%');
      expect(rateBadge.textContent).toContain('TEA 3.50%');
      expect(compBreakdown.textContent).toContain('Original S/ 4.75 + atraso');
      expect(compBreakdown.textContent).toContain('5 días');
      expect(compBreakdown.textContent).toContain('S/ 0.34');
      expect(itemsTable.textContent).toContain('REC-9001');
      expect(itemsTable.textContent).toContain('05/10/2026');
      expect(opsApiSpy.getPendingCollection).toHaveBeenCalledWith('cli-1', '2026-11-05');
      expect(opsApiSpy.registerPayment).toHaveBeenCalledWith({
        cutOffId: 'cut-1',
        amountReceived: 143.19,
        paymentMethod: 'EFECTIVO',
        operationNumber: null,
        paymentDate: '2026-11-05',
      });
    });

    it('should render early settlement options for 0-day and non-zero-day targets, require op number for digital, and emit PAG-XXXX receipt', () => {
      // Arrange
      const earlySummary: CollectionPendingSummary = {
        ...pendingSummary,
        cutOffId: null,
        paymentDueDate: null,
        overdueDays: 0,
        totalDueToday: 0,
        imputationBreakdown: { mora: 0, interesCompensatorio: 0, capital: 0, total: 0 },
        compensatoryRateLabel: 'TNA 24.00% cap. diaria (TEA 27.11%)',
        moratoryRateLabel: 'TNA 12.00% cap. diaria (TEA 12.75%)',
        earlySettlementOptions: [
          {
            targetType: 'COMPRA',
            targetId: 'comp-zero',
            ticketCode: 'REC-9110',
            description: 'Compra mismo día',
            purchaseDate: '2026-11-10',
            scheduledDueDate: '2026-12-05',
            elapsedDays: 0,
            scheduledDays: 25,
            capital: 100.0,
            accruedInterest: 0.0,
            scheduledInterest: 1.68,
            savings: 1.68,
            totalToPayToday: 100.0,
          },
          {
            targetType: 'COMPRA',
            targetId: 'comp-elena',
            ticketCode: 'REC-9105',
            description: 'Licuadora Oster 600W',
            purchaseDate: '2026-11-01',
            scheduledDueDate: '2026-12-05',
            elapsedDays: 9,
            scheduledDays: 34,
            capital: 240.0,
            accruedInterest: 1.44,
            scheduledInterest: 5.5,
            savings: 4.06,
            totalToPayToday: 241.44,
          },
        ],
      };
      opsApiSpy.getPendingCollection.and.returnValue(of(earlySummary));
      opsApiSpy.registerEarlySettlement.and.returnValue(
        of({
          ...emittedReceipt,
          receiptCode: 'PAG-0105',
          allocation: { mora: 0, interesCompensatorio: 1.44, capital: 240.0, total: 241.44 },
        }),
      );

      fixture = TestBed.createComponent(CollectionsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const emptyCard = fixture.nativeElement.querySelector(
        '[data-testid="collections-pending-empty"]',
      ) as HTMLElement;
      const rateBadge = emptyCard.querySelector(
        '[data-testid="collections-rate-badge"]',
      ) as HTMLElement;
      const earlySection = fixture.nativeElement.querySelector(
        '[data-testid="collections-early-settlement-section"]',
      ) as HTMLElement;
      const zeroBadge = fixture.nativeElement.querySelector(
        '[data-testid="collections-early-zero-days-badge"]',
      ) as HTMLElement;

      // Act: open Elena's early settlement and validate required op number on POS
      component.onPaymentDateChange('2026-11-10');
      component.recalculatePending();
      fixture.detectChanges();

      const settleBtn = fixture.nativeElement.querySelector(
        '[data-testid="collections-early-settle-btn-comp-elena"]',
      ) as HTMLButtonElement;
      settleBtn.click();
      fixture.detectChanges();

      const posTab = fixture.nativeElement.querySelector(
        '[data-testid="collections-early-method-POS"]',
      ) as HTMLButtonElement;
      posTab.click();
      fixture.detectChanges();

      const confirmBtn = fixture.nativeElement.querySelector(
        '[data-testid="collections-early-confirm-btn"]',
      ) as HTMLButtonElement;
      confirmBtn.click();
      fixture.detectChanges();
      const missingOpError = fixture.nativeElement.querySelector(
        '[data-testid="collections-early-error"]',
      )?.textContent;

      const opInput = fixture.nativeElement.querySelector(
        '[data-testid="collections-early-operation-input"]',
      ) as HTMLInputElement;
      opInput.value = 'POS-8821';
      opInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      confirmBtn.click();
      fixture.detectChanges();

      // Assert
      expect(emptyCard.textContent).toContain('S/ 0.00');
      expect(rateBadge.textContent).toContain('TNA 24.00% cap. diaria');
      expect(earlySection.textContent).toContain('REC-9105');
      expect(earlySection.textContent).toContain('S/ 4.06');
      expect(earlySection.textContent).toContain('S/ 241.44');
      expect(zeroBadge.textContent).toContain('0 días = S/ 0.00 interés');
      expect(missingOpError).toContain('Ingresa el número de operación');
      expect(opsApiSpy.registerEarlySettlement).toHaveBeenCalledWith({
        targetType: 'COMPRA',
        targetId: 'comp-elena',
        amountReceived: 241.44,
        paymentMethod: 'POS',
        operationNumber: 'POS-8821',
        paymentDate: '2026-11-10',
      });
      expect(
        fixture.nativeElement.querySelector('[data-testid="collections-receipt-code"]')?.textContent,
      ).toContain('PAG-0105');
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

      const missingOpText = fixture.nativeElement.querySelector(
        '[data-testid="collections-submit-error"]',
      )?.textContent;

      component.operationNumber.set('OP@1');
      component.registerPayment(pendingSummary);
      fixture.detectChanges();
      const formatErrorMsg = component.submitError();

      // Assert
      expect(opsApiSpy.registerPayment).not.toHaveBeenCalled();
      expect(missingOpText).toContain('Ingresa el número de operación');
      expect(formatErrorMsg).toContain('entre 4 y 40 caracteres');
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
