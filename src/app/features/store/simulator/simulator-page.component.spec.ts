/**
 * Unit test suite for SimulatorPageComponent (Screen 6 Simulador de cuotas).
 * Verifies OperationalClockService wiring, zero-grace mode, offline 360/30 engine fallback, queryParams, and error states.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  ClientDetail,
  ClientSummary,
  InstallmentSimulationResponse,
  UserProfile,
} from '../../../core/models/domain.models';
import { OfflineConnectivityService } from '../../../core/offline/offline-connectivity.service';
import { SimulatorPageComponent } from './simulator-page.component';

describe('SimulatorPageComponent', () => {
  let fixture: ComponentFixture<SimulatorPageComponent>;
  let component: SimulatorPageComponent;
  let clientsApiSpy: jasmine.SpyObj<StoreClientsApiService>;
  let opsApiSpy: jasmine.SpyObj<StoreOperationsApiService>;
  let connectivity: OfflineConnectivityService;
  let refreshNavSpy: jasmine.Spy<() => boolean>;
  let httpMock: HttpTestingController;
  let router: Router;
  let routeStub: { snapshot: { queryParamMap: ParamMap } };
  let clockLocalValue: string;
  let clockSyncVersion: ReturnType<typeof signal<number>>;

  const activeClient: ClientSummary = {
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
    currentDebt: 100,
    availableCredit: 400,
    overdueDays: 0,
    cutoffDay: 25,
    paymentDay: 5,
    maxInstallments: 6,
    compAnnualEffectiveRateDecimal: 0.185,
  };

  const blockedClient: ClientSummary = {
    ...activeClient,
    id: 'cli-2',
    clientCode: 'CLI-002',
    fullName: 'Luis Quispe',
    status: 'BLOQUEADO',
    healthStatus: 'BLOQUEADO',
    availableCredit: 50,
  };

  const activeDetail: ClientDetail = {
    ...activeClient,
    storeId: 'store-3',
    storeName: 'Bodega Don Jose',
    creditCondition: {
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

  const graceSimulation: InstallmentSimulationResponse = {
    currency: 'PEN',
    firstPaymentDate: '2027-01-05',
    cutOffDateTime: '2026-12-25T23:59:00',
    graceDays: 38,
    tem: 0.0142457,
    capitalizedPrincipal: 122.14,
    constantInstallment: 41.88,
    totalPayable: 125.63,
    totalInterest: 5.63,
    formulaSummary: "P' = 120.00 * (1 + TED)^38 = 122.14 · TEM = 1.4245748% · R = 41.88",
    schedule: [
      {
        period: 0,
        dueDate: '2026-12-05',
        isGrace: true,
        interest: 2.14,
        amortization: 0,
        payment: 0,
        balance: 122.14,
      },
      {
        period: 1,
        dueDate: '2027-01-05',
        isGrace: false,
        interest: 1.74,
        amortization: 40.14,
        payment: 41.88,
        balance: 82.0,
      },
      {
        period: 2,
        dueDate: '2027-02-05',
        isGrace: false,
        interest: 1.17,
        amortization: 40.71,
        payment: 41.88,
        balance: 41.29,
      },
      {
        period: 3,
        dueDate: '2027-03-05',
        isGrace: false,
        interest: 0.59,
        amortization: 41.29,
        payment: 41.87,
        balance: 0,
      },
    ],
  };

  const zeroGraceSimulation: InstallmentSimulationResponse = {
    currency: 'PEN',
    firstPaymentDate: '2026-12-28',
    cutOffDateTime: '2026-12-25T23:59:00',
    graceDays: 0,
    tem: 0.014245748,
    capitalizedPrincipal: 120.0,
    constantInstallment: 41.15,
    totalPayable: 123.44,
    totalInterest: 3.44,
    formulaSummary: 'P = 120.00 (sin gracia) · TEM = 1.4245748% · R = 41.15',
    schedule: [
      {
        period: 1,
        dueDate: '2026-12-28',
        isGrace: false,
        interest: 1.71,
        amortization: 39.44,
        payment: 41.15,
        balance: 80.56,
      },
      {
        period: 2,
        dueDate: '2027-01-28',
        isGrace: false,
        interest: 1.15,
        amortization: 40.0,
        payment: 41.15,
        balance: 40.56,
      },
      {
        period: 3,
        dueDate: '2027-02-28',
        isGrace: false,
        interest: 0.58,
        amortization: 40.56,
        payment: 41.14,
        balance: 0,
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
    localStorage.clear();
    sessionStorage.clear();
    clockLocalValue = '2026-11-28T10:00:00';
    clockSyncVersion = signal(0);
    routeStub = { snapshot: { queryParamMap: convertToParamMap({}) } };

    clientsApiSpy = jasmine.createSpyObj<StoreClientsApiService>('StoreClientsApiService', [
      'listClients',
      'getClient',
    ]);
    opsApiSpy = jasmine.createSpyObj<StoreOperationsApiService>('StoreOperationsApiService', [
      'simulateInstallments',
    ]);

    clientsApiSpy.listClients.and.returnValue(of([activeClient, blockedClient]));
    clientsApiSpy.getClient.and.returnValue(of(activeDetail));
    opsApiSpy.simulateInstallments.and.returnValue(of(graceSimulation));

    await TestBed.configureTestingModule({
      imports: [SimulatorPageComponent],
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
            nowLocalInputValue: () => clockLocalValue,
            todayLabel: () => '28/11/2026 · 10:00',
            isFixedClock: signal(true).asReadonly(),
            operationalDate: signal('2026-11-28').asReadonly(),
            operationalDateLabel: () => '28/11/2026',
            syncVersion: clockSyncVersion.asReadonly(),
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

    connectivity = TestBed.inject(OfflineConnectivityService);
    connectivity.reportNetworkState(true);
    refreshNavSpy = spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    fixture?.destroy();
    httpMock.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should display the same seven-decimal TEM in the card and the formula', () => {
      // Arrange
      opsApiSpy.simulateInstallments.and.returnValue(of({
        ...zeroGraceSimulation,
        tem: 0.0304390875,
        formulaSummary: 'P = 500.00 (sin gracia) · TEM = 3.0439087% · R = 176.91',
      }));
      fixture = TestBed.createComponent(SimulatorPageComponent);

      // Act
      fixture.detectChanges();
      const view = fixture.nativeElement as HTMLElement;
      const tem = view.querySelector('[data-testid="simulator-tem"]')?.textContent?.trim();
      const formula = view.querySelector('[data-testid="simulator-formula-box"]')?.textContent?.trim();

      // Assert
      expect(tem).toBe('3.0439088 %');
      expect(formula).toBe('P = 500.00 (sin gracia) · TEM = 3.0439088 % · R = 176.91');
    });

    it('should initialize purchaseDateTime from OperationalClockService and resync on clock syncVersion when untouched', () => {
      // Arrange
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const initialPurchaseDate = component.purchaseDateTime();
      const initialCalls = opsApiSpy.simulateInstallments.calls.count();

      clockLocalValue = '2026-11-29T14:30:01';
      clockSyncVersion.set(1);
      fixture.detectChanges();

      // Assert
      expect(initialPurchaseDate).toBe('2026-11-28T10:00:00');
      expect(component.purchaseDateTime()).toBe('2026-11-29T14:30:01');
      expect(opsApiSpy.simulateInstallments.calls.count()).toBeGreaterThan(initialCalls);
      expect(opsApiSpy.simulateInstallments.calls.mostRecent().args[0].purchaseDateTime)
        .toBe('2026-11-29T14:30:01');
      expect(
        fixture.nativeElement.querySelector('[data-testid="simulator-grace-row"]'),
      ).not.toBeNull();
    });

    it('should send applyGracePeriod: false on simulator-grace-toggle and render zero-grace schedule without grace row', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      tick();
      fixture.detectChanges();
      opsApiSpy.simulateInstallments.calls.reset();
      opsApiSpy.simulateInstallments.and.returnValue(of(zeroGraceSimulation));

      const graceToggle = fixture.nativeElement.querySelector(
        '[data-testid="simulator-grace-toggle"]',
      ) as HTMLInputElement;

      // Act
      graceToggle.click();
      tick();
      fixture.detectChanges();

      const graceDaysText = fixture.nativeElement.querySelector(
        '[data-testid="simulator-grace-days"]',
      )?.textContent;
      const graceRowEl = fixture.nativeElement.querySelector('[data-testid="simulator-grace-row"]');
      const row1Text = fixture.nativeElement.querySelector(
        '[data-testid="simulator-installment-row-1"]',
      )?.textContent;
      const row2Text = fixture.nativeElement.querySelector(
        '[data-testid="simulator-installment-row-2"]',
      )?.textContent;
      const row3Text = fixture.nativeElement.querySelector(
        '[data-testid="simulator-installment-row-3"]',
      )?.textContent;
      const totalSummaryText = fixture.nativeElement.querySelector(
        '[data-testid="simulator-total-summary"]',
      )?.textContent;
      const cycleHintText = fixture.nativeElement.querySelector(
        '[data-testid="simulator-cycle-hint"]',
      )?.textContent;

      // Assert
      expect(opsApiSpy.simulateInstallments).toHaveBeenCalledWith(
        jasmine.objectContaining({
          clientId: 'cli-1',
          amount: 120,
          installments: 3,
          applyGracePeriod: false,
        }),
      );
      expect(graceDaysText).toContain('0 dias (sin gracia)');
      expect(graceRowEl).toBeNull();
      const principalCard = (fixture.nativeElement as HTMLElement)
        .querySelector('[data-testid="simulator-capitalized-principal"]')?.parentElement;
      expect(principalCard?.textContent).toContain('Capital inicial');
      expect(row1Text).toContain('41.15');
      expect(row2Text).toContain('41.15');
      expect(row3Text).toContain('41.14');
      expect(totalSummaryText).toContain('123.44');
      expect(cycleHintText).toContain('Sin periodo de gracia');
    }));

    it('should compute zero-grace 120.00 in 3 installments at TEA 18.50% locally when offline', () => {
      // Arrange
      routeStub.snapshot.queryParamMap = convertToParamMap({
        amount: '120',
        installments: '3',
        applyGracePeriod: 'false',
        compRateType: 'EFECTIVA',
        compRatePeriod: 'ANUAL',
        compRatePercent: '18.5',
      });
      refreshNavSpy.and.returnValue(false);
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const sim = component.simulation();
      const offlineBadge = fixture.nativeElement.querySelector(
        '[data-testid="simulator-offline-badge"]',
      ) as HTMLElement;
      const graceRowEl = fixture.nativeElement.querySelector('[data-testid="simulator-grace-row"]');

      // Assert
      expect(opsApiSpy.simulateInstallments).not.toHaveBeenCalled();
      expect(component.usedOfflineEngine()).toBeTrue();
      expect(offlineBadge.textContent).toContain('Calculado sin conexion con motor local 360/30');
      expect(graceRowEl).toBeNull();
      expect(sim?.graceDays).toBe(0);
      expect(sim?.capitalizedPrincipal).toBe(120);
      expect(sim?.schedule.map((row) => row.payment)).toEqual([41.15, 41.15, 41.14]);
      expect(sim?.totalPayable).toBe(123.44);
    });

    it('simulates a single installment and displays the API rates rounded from full precision', () => {
      opsApiSpy.simulateInstallments.and.returnValue(of({
        ...zeroGraceSimulation,
        tem: 0.0001583455,
        tcea: 0.5091203205,
        displayRates: { tea: '0.1901801', tem: '0.0158345', tcea: '50.9120320' },
      }));
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      component.installments.set(1);
      component.runSimulation();
      fixture.detectChanges();
      const view = fixture.nativeElement as HTMLElement;
      expect(opsApiSpy.simulateInstallments.calls.mostRecent().args[0].installments).toBe(1);
      expect(view.querySelector('[data-testid="simulator-tem"]')?.textContent?.trim()).toBe('0.0158345 %');
      expect(view.querySelector('[data-testid="simulator-tcea"]')?.textContent?.trim()).toBe('50.9120320 %');
      expect(view.querySelector('[data-testid="simulator-confirm-pos-btn"]')).toBeNull();
    });

    it('should confirm simulation to POS with clientId, CUOTAS modality, installments, and applyGracePeriod', () => {
      // Arrange
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const navSpy = spyOn(router, 'navigate').and.resolveTo(true);
      component.onGraceToggle(false);
      fixture.detectChanges();

      const confirmBtn = fixture.nativeElement.querySelector(
        '[data-testid="simulator-confirm-pos-btn"]',
      ) as HTMLButtonElement;

      // Act
      confirmBtn.click();

      // Assert
      expect(navSpy).toHaveBeenCalledWith(['/store/pos'], {
        queryParams: {
          clientId: 'cli-1',
          modality: 'CUOTAS',
          installments: 3,
          applyGracePeriod: false,
        },
      });
    });
  });

  describe('BadPathTests', () => {
    it('should fall back to offline 360/30 engine when simulateInstallments fails with HTTP status 0', () => {
      // Arrange
      opsApiSpy.simulateInstallments.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Offline' })),
      );
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const offlineBadge = fixture.nativeElement.querySelector(
        '[data-testid="simulator-offline-badge"]',
      );

      // Assert
      expect(component.simState()).toBe('ready');
      expect(component.usedOfflineEngine()).toBeTrue();
      expect(connectivity.isOnline()).toBeFalse();
      expect(offlineBadge).not.toBeNull();
    });

    it('should show simulation error state on non-zero API error and retry cleanly', () => {
      // Arrange
      opsApiSpy.simulateInstallments.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { message: 'Plazo supera el maximo permitido' },
            }),
        ),
      );
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const errorStateBeforeRetry = component.simState();
      const errorMsgBeforeRetry = component.simError();

      // Act
      opsApiSpy.simulateInstallments.and.returnValue(of(graceSimulation));
      component.runSimulation();
      fixture.detectChanges();

      // Assert
      expect(errorStateBeforeRetry).toBe('error');
      expect(errorMsgBeforeRetry).toContain('Plazo supera el maximo permitido');
      expect(component.simState()).toBe('ready');
      expect(component.usedOfflineEngine()).toBeFalse();
    });

    it('should show initialization error when listClients fails and recover on retry', () => {
      // Arrange
      clientsApiSpy.listClients.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Falla de red' } })),
      );
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const initErrorState = component.clientsState();
      const initErrorMsg = component.clientsError();

      // Act
      clientsApiSpy.listClients.and.returnValue(of([activeClient]));
      component.loadClientsAndQuery();
      fixture.detectChanges();

      // Assert
      expect(initErrorState).toBe('error');
      expect(initErrorMsg).toContain('Falla de red');
      expect(component.clientsState()).toBe('ready');
    });

    it('should reject invalid amount <= 0 and show credit warning when amount exceeds availableCredit', () => {
      // Arrange
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      opsApiSpy.simulateInstallments.calls.reset();

      // Act
      component.amount.set(0);
      component.runSimulation();
      fixture.detectChanges();
      const zeroAmountError = component.simError();
      const zeroAmountCalls = opsApiSpy.simulateInstallments.calls.count();

      component.amount.set(450);
      component.runSimulation();
      fixture.detectChanges();
      const creditWarning = fixture.nativeElement.querySelector(
        '[data-testid="simulator-credit-warning"]',
      );
      const confirmBtn = fixture.nativeElement.querySelector(
        '[data-testid="simulator-confirm-pos-btn"]',
      );

      // Assert
      expect(zeroAmountError).toContain('Ingresa un monto mayor a 0.00');
      expect(zeroAmountCalls).toBe(0);
      expect(component.exceedsAvailable()).toBeTrue();
      expect(creditWarning).not.toBeNull();
      expect(confirmBtn).toBeNull();
    });
  });

  describe('NeutralPathTests', () => {
    it('should keep user-edited purchaseDateTime on subsequent clock syncVersion updates', () => {
      // Arrange
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.onPurchaseDateChange('2026-12-01T09:15');
      clockLocalValue = '2026-12-10T18:00:00';
      clockSyncVersion.set(2);
      fixture.detectChanges();

      // Assert
      expect(component.purchaseDateTime()).toBe('2026-12-01T09:15');
    });

    it('should switch between CUSTOM nominal params, saved client conditions, and resetToSavedClientConditions', () => {
      // Arrange
      routeStub.snapshot.queryParamMap = convertToParamMap({
        clientId: 'cli-1',
        currency: 'USD',
        creditLimit: '800',
        maxInstallments: '12',
        cutoffDay: '20',
        cutoffTime: '22:30:00',
        paymentDay: '10',
        compRateType: 'NOMINAL',
        compRatePeriod: 'MENSUAL',
        compRateDecimal: '0.02',
        compCapDays: '15',
        installments: '10',
        returnTo: '/store/clients/cli-1/edit',
      });
      clientsApiSpy.getClient.and.returnValue(throwError(() => new Error('Transient detail error')));
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const customSymbol = component.currencySymbol();
      const overrideActiveInitially = component.usingOverrideParams();

      // Act
      component.resetToSavedClientConditions();
      fixture.detectChanges();
      const overrideAfterReset = component.usingOverrideParams();

      component.onClientSelected('CUSTOM');
      fixture.detectChanges();
      const selectedCustom = component.selectedClientId();

      component.onClientSelected('cli-2');
      fixture.detectChanges();

      // Assert
      expect(customSymbol).toBe('US$');
      expect(overrideActiveInitially).toBeTrue();
      expect(overrideAfterReset).toBeFalse();
      expect(selectedCustom).toBe('CUSTOM');
      expect(component.selectedClientId()).toBe('cli-2');
      expect(component.installments()).toBe(6);
      expect(component.storeName()).toBe('Bodega Don Jose');
    });

    it('should handle navigateBack routes and empty simulation helper defaults cleanly', () => {
      // Arrange
      routeStub.snapshot.queryParamMap = convertToParamMap({
        clientId: 'cli-1',
        installments: '4',
        returnTo: '/store/pos',
      });
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const navSpy = spyOn(router, 'navigate').and.resolveTo(true);
      const navUrlSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);

      // Act
      component.navigateBack();
      component.returnTo.set('/store/clients');
      component.navigateBack();
      component.returnTo.set(null);
      component.usingOverrideParams.set(true);
      component.navigateBack();
      component.selectedClientId.set('CUSTOM');
      component.navigateBack();
      component.usingOverrideParams.set(false);
      component.navigateBack();

      component.simulation.set(null);
      const emptyGraceInterest = component.graceInterestAmount();
      const emptyGraceEnd = component.graceEndShortDate();

      // Assert
      expect(navSpy).toHaveBeenCalledWith(['/store/pos'], {
        queryParams: { clientId: 'cli-1', installments: 4 },
      });
      expect(navUrlSpy).toHaveBeenCalledWith('/store/clients');
      expect(navSpy).toHaveBeenCalledWith(['/store/clients', 'cli-1', 'edit']);
      expect(navSpy).toHaveBeenCalledWith(['/store/clients/new']);
      expect(navSpy).toHaveBeenCalledWith(['/store/pos']);
      expect(emptyGraceInterest).toBe(0);
      expect(emptyGraceEnd).toBe('-');
    });

    it('should offer paymentDay 1..30 options and keep all .credi-input controls free of text-xs (B-03, B-07)', () => {
      // Arrange
      routeStub.snapshot.queryParamMap = convertToParamMap({
        paymentDay: '30',
        compRatePercent: '18.5',
      });
      fixture = TestBed.createComponent(SimulatorPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const crediInputs = Array.from(
        fixture.nativeElement.querySelectorAll('.credi-input') as NodeListOf<HTMLElement>,
      );
      const anyTextXs = crediInputs.some((el) => el.classList.contains('text-xs'));
      const paymentOptions = Array.from(
        fixture.nativeElement.querySelectorAll('#sim-payment-day option') as NodeListOf<HTMLOptionElement>,
      ).map((opt) => opt.textContent?.trim());

      // Assert
      expect(component.customPaymentDay()).toBe(30);
      expect(component.days1To30.length).toBe(30);
      expect(paymentOptions).toContain('30');
      expect(anyTextXs).toBeFalse();
    });
  });
});
