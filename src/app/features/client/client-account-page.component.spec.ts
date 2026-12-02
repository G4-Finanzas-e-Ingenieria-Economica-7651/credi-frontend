/**
 * Unit test suite for ClientAccountPageComponent (Screen 10 Mi Cuenta).
 * Verifies C-02 due-today vs upcoming cutoffs separation, A-02 pagination controls, B-01 adjusted installment labels,
 * PDF download, and error/retry states.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ClientPortalApiService } from '../../core/api/client-portal-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { ClientAccountView, UserProfile } from '../../core/models/domain.models';
import { OfflineConnectivityService } from '../../core/offline/offline-connectivity.service';
import { PdfExportService } from '../../core/utils/pdf-export.service';
import { ClientAccountPageComponent } from './client-account-page.component';

describe('ClientAccountPageComponent', () => {
  let fixture: ComponentFixture<ClientAccountPageComponent>;
  let component: ClientAccountPageComponent;
  let clientApiSpy: jasmine.SpyObj<ClientPortalApiService>;
  let pdfExportSpy: jasmine.SpyObj<PdfExportService>;
  let connectivity: OfflineConnectivityService;

  const clientUser: UserProfile = {
    id: 'u-client',
    role: 'CLIENTE',
    storeId: 'store-3',
    storeName: 'Bodega Don Jose',
    clientId: 'cli-1',
    clientCode: 'CLI-001',
    email: 'maria.mendoza@credi.pe',
    fullName: 'Maria Mendoza',
  };

  const sampleAccount: ClientAccountView = {
    storeName: 'Bodega Don Jose',
    clientFirstName: 'Maria',
    clientFullName: 'Maria Mendoza',
    clientCode: 'CLI-001',
    documentNumber: '72819043',
    currency: 'PEN',
    dueDate: null,
    overdueDays: 0,
    totalDueToday: 0,
    imputationBreakdown: { mora: 0, interesCompensatorio: 0, capital: 0, total: 0 },
    creditLimit: 500,
    totalDebt: 281.98,
    availableCredit: 218.02,
    upcomingCutoffsTotal: 281.98,
    nextUpcomingDueDate: '2026-12-05',
    purchasesPage: 0,
    purchasesSize: 20,
    purchasesTotalElements: 24,
    purchasesTotalPages: 2,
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
  };

  beforeEach(async () => {
    clientApiSpy = jasmine.createSpyObj<ClientPortalApiService>('ClientPortalApiService', [
      'getMyAccount',
      'getMyPurchases',
      'getMyPayments',
    ]);
    pdfExportSpy = jasmine.createSpyObj<PdfExportService>('PdfExportService', [
      'exportClientAccountStatement',
    ]);

    clientApiSpy.getMyAccount.and.returnValue(of(sampleAccount));
    clientApiSpy.getMyPurchases.and.returnValue(of([]));
    clientApiSpy.getMyPayments.and.returnValue(of([]));

    await TestBed.configureTestingModule({
      imports: [ClientAccountPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ClientPortalApiService, useValue: clientApiSpy },
        { provide: PdfExportService, useValue: pdfExportSpy },
        {
          provide: AuthService,
          useValue: {
            user: signal<UserProfile | null>(clientUser).asReadonly(),
            role: signal<'CLIENTE' | null>('CLIENTE').asReadonly(),
          },
        },
      ],
    }).compileComponents();

    connectivity = TestBed.inject(OfflineConnectivityService);
    connectivity.reportNetworkState(true);
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('GoodPathTests', () => {
    it('should display S/ 0.00 due today plus separate Por vencer card (C-02), adjusted installment label (B-01), and paginate purchases (A-02)', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientAccountPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const totalDueEl = fixture.nativeElement.querySelector(
        '[data-testid="client-total-due"]',
      ) as HTMLElement;
      const upcomingCard = fixture.nativeElement.querySelector(
        '[data-testid="client-upcoming-card"]',
      ) as HTMLElement;
      const purchaseRow = fixture.nativeElement.querySelector(
        '[data-testid="client-summary-purchase-REC-9013"]',
      ) as HTMLElement;
      const nextBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-account-next-btn"]',
      ) as HTMLButtonElement;

      clientApiSpy.getMyAccount.and.returnValue(of({ ...sampleAccount, purchasesPage: 1 }));
      nextBtn.click();
      fixture.detectChanges();

      // Assert
      expect(totalDueEl.textContent).toContain('S/ 0.00');
      expect(upcomingCard.textContent).toContain('Por vencer');
      expect(upcomingCard.textContent).toContain('S/ 281.98');
      expect(upcomingCard.textContent).toContain('05/12/2026');
      expect(purchaseRow.textContent).toContain('3 x S/ 10.92 (últ. S/ 10.91)');
      expect(clientApiSpy.getMyAccount).toHaveBeenCalledWith(0, 20);
      expect(clientApiSpy.getMyAccount).toHaveBeenCalledWith(1, 20);
      expect(component.purchasesPage()).toBe(1);
    });

    it('should show the upcoming card from projected fields when there are no billed upcoming cutoffs', () => {
      // Arrange
      clientApiSpy.getMyAccount.and.returnValue(
        of({
          ...sampleAccount,
          upcomingCutoffsTotal: 0,
          nextUpcomingDueDate: null,
          projectedUpcomingTotal: 128.61,
          projectedUpcomingDueDate: '2026-12-05',
          projectedUpcomingItemCount: 2,
        }),
      );
      fixture = TestBed.createComponent(ClientAccountPageComponent);

      // Act
      fixture.detectChanges();
      const card = fixture.nativeElement.querySelector(
        '[data-testid="client-upcoming-card"]',
      ) as HTMLElement;

      // Assert
      expect(card).not.toBeNull();
      expect(card.textContent).toContain('S/ 128.61');
      expect(card.textContent).toContain('05/12/2026');
      expect(card.textContent).toContain('Proyectado · 2 obligaciones');
    });
  });

  describe('BadPathTests', () => {
    it('should display error UI state when getMyAccount fails and recover on retry', () => {
      // Arrange
      clientApiSpy.getMyAccount.and.returnValues(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Error cuenta' } })),
        of(sampleAccount),
      );
      fixture = TestBed.createComponent(ClientAccountPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const failedState = component.state();
      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-account-retry-btn"]',
      ) as HTMLButtonElement;
      retryBtn.click();
      fixture.detectChanges();

      // Assert
      expect(failedState).toBe('error');
      expect(component.state()).toBe('ready');
    });
  });

  describe('NeutralPathTests', () => {
    it('should export client PDF and clamp available credit percentage', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientAccountPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.downloadPdf(sampleAccount);
      const pct = component.availablePercent(218.02, 500);
      const zeroPct = component.availablePercent(100, 0);

      // Assert
      expect(pdfExportSpy.exportClientAccountStatement).toHaveBeenCalledWith(sampleAccount);
      expect(pct).toBeCloseTo(43.604, 2);
      expect(zeroPct).toBe(0);
    });
  });
});
