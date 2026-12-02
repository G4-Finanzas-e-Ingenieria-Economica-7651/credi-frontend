/**
 * Unit test suite for AccountStatementPageComponent (Screen 8 Estado de cuenta).
 * Verifies C-02 due-today vs upcoming cutoffs separation, A-02 purchase pagination, B-01 adjusted installment labels,
 * Vista comercio / Vista cliente toggle, inline payment submission, and error/empty states.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import {
  AccountStatement,
  ClientSummary,
  PaymentReceipt,
  UserProfile,
} from '../../../core/models/domain.models';
import { PdfExportService } from '../../../core/utils/pdf-export.service';
import { AccountStatementPageComponent } from './account-statement-page.component';

describe('AccountStatementPageComponent', () => {
  let fixture: ComponentFixture<AccountStatementPageComponent>;
  let component: AccountStatementPageComponent;
  let clientsApiSpy: jasmine.SpyObj<StoreClientsApiService>;
  let opsApiSpy: jasmine.SpyObj<StoreOperationsApiService>;
  let pdfExportSpy: jasmine.SpyObj<PdfExportService>;

  const sampleClient: ClientSummary = {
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
    healthStatus: 'AL_DIA',
    currency: 'PEN',
    creditLimit: 500,
    currentDebt: 281.98,
    availableCredit: 218.02,
    overdueDays: 0,
    cutoffDay: 25,
    paymentDay: 5,
    maxInstallments: 6,
    compAnnualEffectiveRateDecimal: 0.185,
  };

  const upcomingOnlyStatement: AccountStatement = {
    client: sampleClient,
    storeName: 'Bodega Don Jose',
    queryDate: '2026-11-30',
    overdueDays: 0,
    cutOffDateTime: '2026-11-25T23:59:00',
    paymentDueDate: null,
    statusBadge: 'AL_DIA',
    totalDueToday: 0,
    statementBaseTotal: 0,
    imputationBreakdown: { mora: 0, interesCompensatorio: 0, capital: 0, total: 0 },
    creditLine: 500,
    totalDebt: 281.98,
    availableCredit: 218.02,
    oldestUnpaidCutOffId: null,
    upcomingCutoffsTotal: 281.98,
    nextUpcomingDueDate: '2026-12-05',
    purchasesPage: 0,
    purchasesSize: 20,
    purchasesTotalElements: 25,
    purchasesTotalPages: 2,
    activeCondition: {
      currency: 'PEN',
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
    purchases: [
      {
        id: 'pur-1',
        ticketCode: 'REC-9013',
        purchaseDate: '2026-11-10',
        summaryDescription: 'Canasta familiar',
        modality: 'CUOTAS',
        totalCredit: 32.0,
        installments: 3,
        constantInstallment: 10.92,
        singlePaymentTotalWithInterest: null,
        singlePaymentDueDate: null,
        nextDueDate: '2026-12-05',
        overdueInstallmentNumber: null,
        statusLabel: 'Al dia',
        schedule: [
          { period: 1, dueDate: '2026-12-05', isGrace: false, interest: 0.4, amortization: 10.52, payment: 10.92, balance: 21.83 },
          { period: 2, dueDate: '2027-01-05', isGrace: false, interest: 0.25, amortization: 10.67, payment: 10.92, balance: 11.16 },
          { period: 3, dueDate: '2027-02-05', isGrace: false, interest: 0.1, amortization: 10.81, payment: 10.91, balance: 0 },
        ],
      },
    ],
    payments: [
      {
        paymentId: 'pay-1',
        receiptCode: 'PAG-0001',
        cutoffDate: '2026-10-25',
        paymentDateTime: '2026-11-10T10:00:00',
        currency: 'PEN',
        totalAmount: 143.19,
        mora: 0.07,
        interesCompensatorio: 5.09,
        capital: 138.03,
        paymentMethod: 'EFECTIVO',
        operationNumber: null,
      },
    ],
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
    clientsApiSpy = jasmine.createSpyObj<StoreClientsApiService>('StoreClientsApiService', [
      'listClients',
      'getAccountStatement',
    ]);
    opsApiSpy = jasmine.createSpyObj<StoreOperationsApiService>('StoreOperationsApiService', [
      'registerPayment',
    ]);
    pdfExportSpy = jasmine.createSpyObj<PdfExportService>('PdfExportService', [
      'exportAccountStatement',
    ]);

    clientsApiSpy.listClients.and.returnValue(of([sampleClient]));
    clientsApiSpy.getAccountStatement.and.returnValue(of(upcomingOnlyStatement));

    await TestBed.configureTestingModule({
      imports: [AccountStatementPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: StoreClientsApiService, useValue: clientsApiSpy },
        { provide: StoreOperationsApiService, useValue: opsApiSpy },
        { provide: PdfExportService, useValue: pdfExportSpy },
        {
          provide: AuthService,
          useValue: {
            user: signal<UserProfile | null>(userProfile).asReadonly(),
            role: signal<'ADMIN_NEGOCIO' | null>('ADMIN_NEGOCIO').asReadonly(),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({})),
            snapshot: {
              paramMap: convertToParamMap({}),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('GoodPathTests', () => {
    it('should separate S/ 0.00 totalDueToday from Por vencer card (C-02), format adjusted installments (B-01), display PAG-0001 (B-02), and paginate purchases (A-02)', () => {
      // Arrange
      fixture = TestBed.createComponent(AccountStatementPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const totalDueEl = fixture.nativeElement.querySelector(
        '[data-testid="account-total-due"]',
      ) as HTMLElement;
      const upcomingCard = fixture.nativeElement.querySelector(
        '[data-testid="account-upcoming-card"]',
      ) as HTMLElement;
      const purchaseCard = fixture.nativeElement.querySelector(
        '[data-testid="account-purchase-REC-9013"]',
      ) as HTMLElement;
      const paymentsCard = fixture.nativeElement.querySelector(
        '[data-testid="account-payments-history"]',
      ) as HTMLElement;
      const nextBtn = fixture.nativeElement.querySelector(
        '[data-testid="account-purchases-next-btn"]',
      ) as HTMLButtonElement;

      clientsApiSpy.getAccountStatement.and.returnValue(
        of({ ...upcomingOnlyStatement, purchasesPage: 1 }),
      );
      nextBtn.click();
      fixture.detectChanges();

      // Assert
      expect(totalDueEl.textContent).toContain('S/ 0.00');
      expect(upcomingCard.textContent).toContain('Por vencer');
      expect(upcomingCard.textContent).toContain('S/ 281.98');
      expect(upcomingCard.textContent).toContain('05/12/2026');
      expect(purchaseCard.textContent).toContain('3 x S/ 10.92 (últ. S/ 10.91)');
      expect(paymentsCard.textContent).toContain('PAG-0001');
      expect(clientsApiSpy.getAccountStatement).toHaveBeenCalledWith('cli-1', 0, 20);
      expect(clientsApiSpy.getAccountStatement).toHaveBeenCalledWith('cli-1', 1, 20);
      expect(component.purchasesPage()).toBe(1);
    });

    it('should fall back to the projected next due amount when no billed cutoff is upcoming', () => {
      // Arrange
      clientsApiSpy.getAccountStatement.and.returnValue(
        of({
          ...upcomingOnlyStatement,
          upcomingCutoffsTotal: 0,
          nextUpcomingDueDate: null,
          projectedUpcomingTotal: 128.61,
          projectedUpcomingDueDate: '2026-12-05',
          projectedUpcomingItemCount: 2,
        }),
      );
      fixture = TestBed.createComponent(AccountStatementPageComponent);

      // Act
      fixture.detectChanges();
      const upcomingCard = fixture.nativeElement.querySelector(
        '[data-testid="account-upcoming-card"]',
      ) as HTMLElement;

      // Assert
      expect(upcomingCard.textContent).toContain('S/ 128.61');
      expect(upcomingCard.textContent).toContain('Vence 05/12/2026');
      expect(upcomingCard.textContent).toContain('Proyectado · 2');
      expect(upcomingCard.textContent).toContain('obligaciones');
    });

    it('should submit inline payment when oldestUnpaidCutOffId is present and switch to Vista cliente', () => {
      // Arrange
      const dueStatement: AccountStatement = {
        ...upcomingOnlyStatement,
        overdueDays: 5,
        paymentDueDate: '2026-11-05',
        totalDueToday: 143.19,
        statementBaseTotal: 142.78,
        imputationBreakdown: { mora: 0.07, interesCompensatorio: 5.09, capital: 138.03, total: 143.19 },
        oldestUnpaidCutOffId: 'cut-1',
        upcomingCutoffsTotal: 0,
      };
      const receipt: PaymentReceipt = {
        paymentId: 'pay-99',
        receiptCode: 'PAG-0099',
        cutOffId: 'cut-1',
        storeName: 'Bodega Don Jose',
        clientId: 'cli-1',
        clientCode: 'CLI-001',
        clientName: 'Maria Mendoza',
        documentNumber: '72819043',
        currency: 'PEN',
        paymentDateTime: '2026-11-10T10:00:00',
        paymentMethod: 'EFECTIVO',
        operationNumber: null,
        allocation: { mora: 0.07, interesCompensatorio: 5.09, capital: 138.03, total: 143.19 },
        remainingCutoffBalance: 0,
        availableCreditAfterPayment: 360.87,
      };
      clientsApiSpy.getAccountStatement.and.returnValue(of(dueStatement));
      opsApiSpy.registerPayment.and.returnValue(of(receipt));
      fixture = TestBed.createComponent(AccountStatementPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.submitInlinePayment();
      fixture.detectChanges();
      component.viewMode.set('CLIENT');
      fixture.detectChanges();

      // Assert
      expect(opsApiSpy.registerPayment).toHaveBeenCalledWith({
        cutOffId: 'cut-1',
        amountReceived: 143.19,
        paymentMethod: 'EFECTIVO',
        operationNumber: null,
      });
      expect(component.paymentSuccess()?.receiptCode).toBe('PAG-0099');
      expect(
        fixture.nativeElement.querySelector('[data-testid="account-client-preview"]'),
      ).not.toBeNull();
    });
  });

  describe('BadPathTests', () => {
    it('should render error UI state when getAccountStatement fails', () => {
      // Arrange
      clientsApiSpy.getAccountStatement.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Fallo estado' } })),
      );
      fixture = TestBed.createComponent(AccountStatementPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();

      // Assert
      expect(component.statementState()).toBe('error');
      expect(component.statementError()).toContain('Fallo estado');
    });

    it('should reject missing or malformed digital operation numbers on inline payment', () => {
      // Arrange
      const dueStatement: AccountStatement = {
        ...upcomingOnlyStatement,
        oldestUnpaidCutOffId: 'cut-1',
        totalDueToday: 143.19,
      };
      clientsApiSpy.getAccountStatement.and.returnValue(of(dueStatement));
      fixture = TestBed.createComponent(AccountStatementPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.onMethodChange('YAPE_PLIN');
      component.operationNumber.set('  ');
      component.submitInlinePayment();
      const missingErr = component.paymentError();

      component.operationNumber.set('OP@1');
      component.submitInlinePayment();
      const invalidErr = component.paymentError();

      // Assert
      expect(missingErr).toContain('Ingresa el número de operación');
      expect(invalidErr).toContain('entre 4 y 40 caracteres');
      expect(opsApiSpy.registerPayment).not.toHaveBeenCalled();
    });
  });

  describe('NeutralPathTests', () => {
    it('should style Pendiente al corte as sky-blue while keeping Al día green, Con atraso amber, and Vencida red', () => {
      // Arrange
      const basePurchase = upcomingOnlyStatement.purchases[0];
      clientsApiSpy.getAccountStatement.and.returnValue(
        of({
          ...upcomingOnlyStatement,
          purchases: [
            { ...basePurchase, id: 'p-1', ticketCode: 'REC-1', statusLabel: 'Pendiente al corte' },
            { ...basePurchase, id: 'p-2', ticketCode: 'REC-2', statusLabel: 'Al día' },
            { ...basePurchase, id: 'p-3', ticketCode: 'REC-3', statusLabel: 'Con atraso' },
            { ...basePurchase, id: 'p-4', ticketCode: 'REC-4', statusLabel: 'Vencida' },
          ],
        }),
      );
      fixture = TestBed.createComponent(AccountStatementPageComponent);

      // Act
      fixture.detectChanges();
      const pendingBadge = fixture.nativeElement.querySelector(
        '[data-testid="account-purchase-badge-REC-1"]',
      ) as HTMLElement;
      const onTimeBadge = fixture.nativeElement.querySelector(
        '[data-testid="account-purchase-badge-REC-2"]',
      ) as HTMLElement;
      const lateBadge = fixture.nativeElement.querySelector(
        '[data-testid="account-purchase-badge-REC-3"]',
      ) as HTMLElement;
      const overdueBadge = fixture.nativeElement.querySelector(
        '[data-testid="account-purchase-badge-REC-4"]',
      ) as HTMLElement;

      // Assert
      expect(pendingBadge.className).toContain('bg-sky-50');
      expect(pendingBadge.className).toContain('text-sky-700');
      expect(onTimeBadge.className).toContain('bg-emerald-soft');
      expect(lateBadge.className).toContain('bg-grace-bg');
      expect(overdueBadge.className).toContain('bg-danger-bg');
    });
    it('should export statement PDF and compute available credit percentage cleanly', () => {
      // Arrange
      fixture = TestBed.createComponent(AccountStatementPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.downloadPdf(upcomingOnlyStatement);
      const pct = component.availablePercent(250, 500);
      const zeroPct = component.availablePercent(100, 0);

      // Assert
      expect(pdfExportSpy.exportAccountStatement).toHaveBeenCalledWith(upcomingOnlyStatement);
      expect(pct).toBe(50);
      expect(zeroPct).toBe(0);
    });
  });
});
