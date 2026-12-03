/**
 * Unit test suite for PosPageComponent (Screen 5 Venta a credito).
 * Verifies fractional kg quantities, permitePagoUnico=false modality enforcement, mixed-modality conflict alerts, and offline queueing.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { StoreCatalogApiService } from '../../../core/api/store-catalog-api.service';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  ClientDetail,
  ClientSummary,
  InstallmentSimulationResponse,
  ProductItem,
  PurchaseRecord,
  UserProfile,
} from '../../../core/models/domain.models';
import { OfflineConnectivityService } from '../../../core/offline/offline-connectivity.service';
import { OfflineQueueService } from '../../../core/offline/offline-queue.service';
import { environment } from '../../../../environments/environment';
import { PosPageComponent } from './pos-page.component';

describe('PosPageComponent', () => {
  let fixture: ComponentFixture<PosPageComponent>;
  let component: PosPageComponent;
  let clientsApiSpy: jasmine.SpyObj<StoreClientsApiService>;
  let catalogApiSpy: jasmine.SpyObj<StoreCatalogApiService>;
  let opsApiSpy: jasmine.SpyObj<StoreOperationsApiService>;
  let connectivity: OfflineConnectivityService;
  let offlineQueue: OfflineQueueService;
  let httpMock: HttpTestingController;
  let router: Router;
  let fixedClockSignal: ReturnType<typeof signal<boolean>>;
  let syncVersionSignal: ReturnType<typeof signal<number>>;
  let operationalDateSignal: ReturnType<typeof signal<string>>;

  const litroProduct: ProductItem = {
    id: 'prod-lt',
    storeId: 'store-3',
    code: 'BEB-010',
    description: 'Aceite vegetal x Litro',
    brand: 'Primor',
    provider: null,
    category: 'Abarrotes',
    unitOfMeasure: 'Litro',
    imageUrl: '/assets/products/aceite.jpg',
    cashPrice: 10,
    creditPrice: 11,
    allowsSinglePayment: true,
    allowsInstallments: true,
    status: 'ACTIVO',
  };

  const zeroGraceSampleProduct: ProductItem = {
    id: 'prod-120',
    storeId: 'store-3',
    code: 'ABA-120',
    description: 'Canasta familiar 120',
    brand: 'Credi',
    provider: null,
    category: 'Abarrotes',
    unitOfMeasure: 'Unidad',
    imageUrl: '/assets/products/canasta.jpg',
    cashPrice: 110,
    creditPrice: 120,
    allowsSinglePayment: false,
    allowsInstallments: true,
    status: 'ACTIVO',
  };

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
    firstName: 'Luis',
    lastName: 'Quispe',
    fullName: 'Luis Quispe',
    status: 'BLOQUEADO',
    healthStatus: 'BLOQUEADO',
    availableCredit: 0,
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

  const weightedProduct: ProductItem = {
    id: 'prod-kg',
    storeId: 'store-3',
    code: 'ABA-030',
    description: 'Lentejas bebe x Kg',
    brand: 'Granel',
    provider: null,
    category: 'Abarrotes',
    unitOfMeasure: 'Kg',
    imageUrl: '/assets/products/lentejas-bebe.jpg',
    cashPrice: 8.5,
    creditPrice: 9.5,
    allowsSinglePayment: true,
    allowsInstallments: true,
    status: 'ACTIVO',
  };

  const cuotasOnlyProduct: ProductItem = {
    id: 'prod-cuotas',
    storeId: 'store-3',
    code: 'ABA-050',
    description: 'Saco de arroz mayorista 50 kg',
    brand: 'Costeno',
    provider: null,
    category: 'Abarrotes',
    unitOfMeasure: 'Unidad',
    imageUrl: '/assets/products/saco-arroz-50kg.jpg',
    cashPrice: 155,
    creditPrice: 165,
    allowsSinglePayment: false,
    allowsInstallments: true,
    status: 'ACTIVO',
  };

  const singleOnlyProduct: ProductItem = {
    id: 'prod-single',
    storeId: 'store-3',
    code: 'PAN-001',
    description: 'Pan frances artesanal',
    brand: 'Santa Rosa',
    provider: null,
    category: 'Panadería',
    unitOfMeasure: 'Bolsa',
    imageUrl: '/assets/products/pan-frances.jpg',
    cashPrice: 3.5,
    creditPrice: 4.0,
    allowsSinglePayment: true,
    allowsInstallments: false,
    status: 'ACTIVO',
  };

  const simPreview: InstallmentSimulationResponse = {
    currency: 'PEN',
    firstPaymentDate: '2026-12-05',
    cutOffDateTime: '2026-11-25T23:59:00',
    graceDays: 16,
    tem: 0.014245748,
    capitalizedPrincipal: 166.25,
    constantInstallment: 57.0,
    totalPayable: 171.0,
    totalInterest: 6.0,
    formulaSummary: 'R = 57.00',
    schedule: [
      {
        period: 1,
        dueDate: '2026-12-05',
        isGrace: false,
        interest: 2.37,
        amortization: 54.63,
        payment: 57.0,
        balance: 111.62,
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

    clientsApiSpy = jasmine.createSpyObj<StoreClientsApiService>('StoreClientsApiService', [
      'listClients',
      'getClient',
    ]);
    catalogApiSpy = jasmine.createSpyObj<StoreCatalogApiService>('StoreCatalogApiService', [
      'listProducts',
    ]);
    opsApiSpy = jasmine.createSpyObj<StoreOperationsApiService>('StoreOperationsApiService', [
      'simulateInstallments',
      'createPurchase',
    ]);

    clientsApiSpy.listClients.and.returnValue(of([activeClient, blockedClient]));
    clientsApiSpy.getClient.and.returnValue(of(activeDetail));
    catalogApiSpy.listProducts.and.returnValue(
      of([weightedProduct, cuotasOnlyProduct, singleOnlyProduct]),
    );
    opsApiSpy.simulateInstallments.and.returnValue(of(simPreview));
    opsApiSpy.createPurchase.and.returnValue(
      of({
        id: 'pur-1',
        ticketCode: 'TCK-777',
        summaryDescription: 'Lentejas bebe x Kg',
        purchaseDateTime: '2026-11-22T10:00:00',
        currency: 'PEN',
        modality: 'PAGO_UNICO',
        installments: 1,
        totalCredit: 4.75,
        status: 'PENDIENTE',
        firstPaymentDate: '2026-12-05',
        constantInstallment: null,
        graceDays: 13,
        newAvailableCredit: 395.25,
        details: [],
        schedule: [],
      } as PurchaseRecord),
    );

    fixedClockSignal = signal<boolean>(false);
    syncVersionSignal = signal<number>(1);
    operationalDateSignal = signal<string>('2026-10-20');

    await TestBed.configureTestingModule({
      imports: [PosPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: StoreClientsApiService, useValue: clientsApiSpy },
        { provide: StoreCatalogApiService, useValue: catalogApiSpy },
        { provide: StoreOperationsApiService, useValue: opsApiSpy },
        {
          provide: OperationalClockService,
          useValue: {
            isFixedClock: fixedClockSignal.asReadonly(),
            syncVersion: syncVersionSignal.asReadonly(),
            operationalDate: operationalDateSignal.asReadonly(),
            now: () => new Date(2026, 9, 20, 10, 0, 0),
            nowLocalInputValue: () => '2026-10-20T10:00:00',
            todayLabel: () => '20/10/2026 · 10:00',
            operationalDateLabel: () => '20/10/2026',
            sync: () => of(void 0),
          },
        },
        {
          provide: AuthService,
          useValue: {
            user: signal<UserProfile | null>(userProfile).asReadonly(),
            role: signal<'ADMIN_NEGOCIO' | null>('ADMIN_NEGOCIO').asReadonly(),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    }).compileComponents();

    connectivity = TestBed.inject(OfflineConnectivityService);
    connectivity.reportNetworkState(true);
    spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
    offlineQueue = TestBed.inject(OfflineQueueService);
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
    it('should support fractional 0.500 kg quantities and submit online purchase successfully', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      tick(200);

      const addKgBtn = fixture.nativeElement.querySelector(
        '[data-testid="pos-add-product-ABA-030"]',
      ) as HTMLButtonElement;

      // Act
      addKgBtn.click();
      fixture.detectChanges();
      const qtyInput = fixture.nativeElement.querySelector(
        '[data-testid="pos-cart-qty-input-ABA-030"]',
      ) as HTMLInputElement;
      qtyInput.value = '0.500';
      qtyInput.dispatchEvent(new Event('input'));
      qtyInput.dispatchEvent(new Event('blur'));
      fixture.detectChanges();

      const computedTotalBeforeSubmit = component.cartTotal();
      const submitBtn = fixture.nativeElement.querySelector(
        '[data-testid="pos-submit-btn"]',
      ) as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();

      // Assert
      expect(qtyInput.getAttribute('min')).toBe('0.001');
      expect(qtyInput.getAttribute('step')).toBe('0.001');
      expect(computedTotalBeforeSubmit).toBe(4.75);
      expect(opsApiSpy.createPurchase).toHaveBeenCalledWith(
        jasmine.objectContaining({
          clientId: 'cli-1',
          modality: 'PAGO_UNICO',
          offlineSync: false,
          items: [{ productId: 'prod-kg', quantity: 0.5 }],
        }),
      );
      expect(
        fixture.nativeElement.querySelector('[data-testid="pos-purchase-success"]')?.textContent,
      ).toContain('TCK-777');
    }));

    it('should use step="0.001" for Litro products, share draftPurchaseDateTime across sim & submit, and toggle pos-grace-toggle', fakeAsync(() => {
      // Arrange
      catalogApiSpy.listProducts.and.returnValue(of([litroProduct, zeroGraceSampleProduct]));
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      tick(200);

      // Act
      component.addToCart(litroProduct);
      fixture.detectChanges();
      const litroQtyInput = fixture.nativeElement.querySelector(
        '[data-testid="pos-cart-qty-input-BEB-010"]',
      ) as HTMLInputElement;
      const litroStep = litroQtyInput.getAttribute('step');
      component.removeItem(litroProduct.id);

      component.addToCart(zeroGraceSampleProduct);
      component.onInstallmentsChange(3);
      fixture.detectChanges();
      tick(200);
      fixture.detectChanges();

      const graceToggle = fixture.nativeElement.querySelector(
        '[data-testid="pos-grace-toggle"]',
      ) as HTMLInputElement;
      graceToggle.click();
      fixture.detectChanges();
      tick(200);
      fixture.detectChanges();

      const expectedTimestamp = component.draftPurchaseDateTime();
      const simCallPayload = opsApiSpy.simulateInstallments.calls.mostRecent().args[0];

      const submitBtn = fixture.nativeElement.querySelector(
        '[data-testid="pos-submit-btn"]',
      ) as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();
      const purchaseCallPayload = opsApiSpy.createPurchase.calls.mostRecent().args[0];

      // Assert
      expect(litroStep).toBe('0.001');
      expect(expectedTimestamp).toBe('2026-10-20T10:00:00');
      expect(component.applyGracePeriod()).toBeFalse();
      expect(simCallPayload.purchaseDateTime).toBe(expectedTimestamp);
      expect(simCallPayload.applyGracePeriod).toBeFalse();
      expect(purchaseCallPayload.purchaseDateTime).toBe(expectedTimestamp);
      expect(purchaseCallPayload.applyGracePeriod).toBeFalse();
    }));

    it('should compute zero-grace local preview (120.00 -> 41.15, 41.15, 41.14, total 123.44) offline when applyGracePeriod is false', fakeAsync(() => {
      // Arrange
      catalogApiSpy.listProducts.and.returnValue(of([zeroGraceSampleProduct]));
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      connectivity.reportNetworkState(false);

      // Act
      component.addToCart(zeroGraceSampleProduct);
      component.onInstallmentsChange(3);
      component.onGracePeriodToggle(false);
      fixture.detectChanges();
      tick(200);
      fixture.detectChanges();
      const sim = component.simulationPreview();

      // Assert
      expect(sim).not.toBeNull();
      expect(sim?.graceDays).toBe(0);
      expect(sim?.capitalizedPrincipal).toBe(120);
      expect(sim?.schedule.some((r) => r.period === 0 || r.isGrace)).toBeFalse();
      expect(sim?.schedule.map((r) => r.payment)).toEqual([41.15, 41.15, 41.14]);
      expect(sim?.totalPayable).toBe(123.44);
      expect(sim?.schedule[2].balance).toBe(0);
    }));

    it('should transition pos-offline-queued-banner to pos-offline-synced-banner when OfflineQueueService syncs', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      opsApiSpy.createPurchase.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Offline' })),
      );
      component.addToCart(weightedProduct);
      fixture.detectChanges();
      component.submitPurchase();
      fixture.detectChanges();
      tick(200);
      clientsApiSpy.listClients.calls.reset();

      // Act
      connectivity.reportNetworkState(true);
      offlineQueue.syncAll(userProfile.id).subscribe();
      const syncReq = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);
      syncReq.flush({
        id: 'pur-sync-1',
        ticketCode: 'TCK-SYNC-99',
        summaryDescription: 'Lentejas bebe x Kg',
        purchaseDateTime: '2026-10-20T10:00:00',
        currency: 'PEN',
        modality: 'PAGO_UNICO',
        installments: 1,
        totalCredit: 9.5,
        status: 'PENDIENTE',
        firstPaymentDate: '2026-11-05',
        constantInstallment: null,
        graceDays: 16,
        newAvailableCredit: 390.5,
        details: [],
        schedule: [],
      } as PurchaseRecord);
      fixture.detectChanges();
      tick();
      fixture.detectChanges();

      const queuedBanner = fixture.nativeElement.querySelector(
        '[data-testid="pos-offline-queued-banner"]',
      );
      const syncedBanner = fixture.nativeElement.querySelector(
        '[data-testid="pos-offline-synced-banner"]',
      ) as HTMLElement;

      // Assert
      expect(queuedBanner).toBeNull();
      expect(syncedBanner).not.toBeNull();
      expect(syncedBanner.textContent).toContain('TCK-SYNC-99');
      expect(clientsApiSpy.listClients).toHaveBeenCalled();
    }));

    it('should disable PAGO_UNICO for permitePagoUnico=false items and preview CUOTAS schedule', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const addCuotasOnlyBtn = fixture.nativeElement.querySelector(
        '[data-testid="pos-add-product-ABA-050"]',
      ) as HTMLButtonElement;

      // Act
      addCuotasOnlyBtn.click();
      fixture.detectChanges();
      tick(200);
      fixture.detectChanges();

      const singlePayBtn = fixture.nativeElement.querySelector(
        '[data-testid="pos-modality-single"]',
      ) as HTMLButtonElement;
      const singlePayNote = fixture.nativeElement.querySelector(
        '[data-testid="pos-single-pay-disabled-note"]',
      ) as HTMLElement;

      // Assert
      expect(component.canUseSinglePayment()).toBeFalse();
      expect(singlePayBtn.disabled).toBeTrue();
      expect(component.modality()).toBe('CUOTAS');
      expect(singlePayNote.textContent).toContain('solo en cuotas');
      expect(opsApiSpy.simulateInstallments).toHaveBeenCalled();
      expect(component.simulationPreview()?.constantInstallment).toBe(57);
    }));

    it('should save cart draft to sessionStorage when navigating to simulator and restore on reload', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const navSpy = spyOn(router, 'navigate').and.resolveTo(true);

      // Act
      component.addToCart(cuotasOnlyProduct);
      fixture.detectChanges();
      tick(200);
      component.openSimulatorFromPos();

      const savedDraftRaw = sessionStorage.getItem('credi_pos_draft_v1');
      const secondFixture = TestBed.createComponent(PosPageComponent);
      secondFixture.detectChanges();
      tick(200);

      // Assert
      expect(savedDraftRaw).toContain('prod-cuotas');
      expect(navSpy).toHaveBeenCalledWith(['/store/simulator'], jasmine.any(Object));
      expect(secondFixture.componentInstance.cartItems().length).toBe(1);
      expect(secondFixture.componentInstance.modality()).toBe('CUOTAS');
      secondFixture.destroy();
    }));

    it('should compute installment preview locally via 360/30 engine when offline', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      connectivity.reportNetworkState(false);
      opsApiSpy.simulateInstallments.calls.reset();

      // Act
      component.addToCart(cuotasOnlyProduct);
      fixture.detectChanges();
      tick(200);
      fixture.detectChanges();

      // Assert
      expect(opsApiSpy.simulateInstallments).not.toHaveBeenCalled();
      expect(component.simulationPreview()).not.toBeNull();
      expect(component.simulationPreview()?.constantInstallment).toBeGreaterThan(0);
    }));
  });

  describe('BadPathTests', () => {
    it('should display pos-modality-conflict-alert and disable submission when mixing incompatible products', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.addToCart(cuotasOnlyProduct);
      component.addToCart(singleOnlyProduct);
      fixture.detectChanges();
      tick(200);

      const alertEl = fixture.nativeElement.querySelector(
        '[data-testid="pos-modality-conflict-alert"]',
      ) as HTMLElement;
      const submitBtn = fixture.nativeElement.querySelector(
        '[data-testid="pos-submit-btn"]',
      ) as HTMLButtonElement;

      // Assert
      expect(alertEl).not.toBeNull();
      expect(alertEl.textContent).toContain('Conflicto de modalidad en carrito');
      expect(component.canUseSinglePayment()).toBeFalse();
      expect(component.canUseInstallments()).toBeFalse();
      expect(submitBtn.disabled).toBeTrue();
    }));

    it('should block adding items for blocked client and reject carts exceeding available credit', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.addToCart(cuotasOnlyProduct);
      component.addToCart(cuotasOnlyProduct);
      component.addToCart(cuotasOnlyProduct);
      fixture.detectChanges();
      tick(200);

      const creditAlert = fixture.nativeElement.querySelector(
        '[data-testid="pos-validation-rejected"]',
      ) as HTMLElement;

      component.onClientChange('cli-2');
      fixture.detectChanges();
      const blockedAlert = fixture.nativeElement.querySelector(
        '[data-testid="pos-client-blocked-alert"]',
      ) as HTMLElement;
      component.addToCart(weightedProduct);

      // Assert
      expect(creditAlert.textContent).toContain('Linea insuficiente');
      expect(blockedAlert.textContent).toContain('BLOQUEADO');
      expect(component.cartItems().length).toBe(1);
    }));

    it('should enqueue purchase in OfflineQueueService when HTTP status 0 occurs on submit', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      opsApiSpy.createPurchase.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Offline' })),
      );

      // Act
      component.addToCart(weightedProduct);
      fixture.detectChanges();
      component.submitPurchase();
      fixture.detectChanges();
      tick(200);

      const queuedBanner = fixture.nativeElement.querySelector(
        '[data-testid="pos-offline-queued-banner"]',
      ) as HTMLElement;

      // Assert
      expect(offlineQueue.totalCount()).toBe(1);
      expect(connectivity.isOnline()).toBeFalse();
      expect(queuedBanner.textContent).toContain('Venta guardada localmente sin conexion');
      expect(component.cartItems().length).toBe(0);
    }));

    it('should render pos-page-error when initial load fails and support decrement/remove cart controls', fakeAsync(() => {
      // Arrange
      clientsApiSpy.listClients.and.returnValue(
        throwError(() => new Error('Clients load failed')),
      );
      const errFixture = TestBed.createComponent(PosPageComponent);
      errFixture.detectChanges();
      const loadFailedState = errFixture.componentInstance.pageState();
      errFixture.destroy();

      clientsApiSpy.listClients.and.returnValue(of([activeClient, blockedClient]));
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.addToCart(weightedProduct);
      component.addToCart(weightedProduct);
      component.decrementItem(weightedProduct.id);
      const afterDecQty = component.cartItems()[0].quantity;
      component.removeItem(weightedProduct.id);
      const afterRemoveLen = component.cartItems().length;
      tick(200);

      // Assert
      expect(loadFailedState).toBe('error');
      expect(afterDecQty).toBe(1);
      expect(afterRemoveLen).toBe(0);
    }));
  });

  describe('NeutralPathTests', () => {
    it('should build dynamic category chips, revert zero qty on blur, and resetSale cleanly', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.selectedCategory.set('Panadería');
      fixture.detectChanges();
      const bakeryFiltered = component.filteredProducts();

      component.selectedCategory.set('Todos');
      component.addToCart(weightedProduct);
      fixture.detectChanges();
      const qtyInput = fixture.nativeElement.querySelector(
        '[data-testid="pos-cart-qty-input-ABA-030"]',
      ) as HTMLInputElement;
      qtyInput.value = '0';
      qtyInput.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
      const revertedQty = component.cartItems()[0].quantity;

      component.resetSale();
      fixture.detectChanges();
      tick(200);

      // Assert
      expect(component.categoryChips()).toContain('Panadería');
      expect(bakeryFiltered.length).toBe(1);
      expect(bakeryFiltered[0].code).toBe('PAN-001');
      expect(revertedQty).toBe(1);
      expect(component.cartItems().length).toBe(0);
    }));

    it('should toggle pos-fixed-clock-badge and render pos-mobile-cart-bar with jumpToCart focus', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const badgeWhenLive = fixture.nativeElement.querySelector(
        '[data-testid="pos-fixed-clock-badge"]',
      );
      const mobileBarWhenEmpty = fixture.nativeElement.querySelector(
        '[data-testid="pos-mobile-cart-bar"]',
      );

      // Act
      fixedClockSignal.set(true);
      component.addToCart(weightedProduct);
      fixture.detectChanges();
      tick(200);

      const panelEl = document.getElementById('pos-cart-panel');
      const headingEl = document.getElementById('pos-cart-heading');
      const scrollSpy = panelEl ? spyOn(panelEl, 'scrollIntoView') : null;
      const focusSpy = headingEl ? spyOn(headingEl, 'focus') : null;
      const jumpBtn = fixture.nativeElement.querySelector(
        '[data-testid="pos-mobile-jump-cart-btn"]',
      ) as HTMLButtonElement;
      jumpBtn.click();

      const badgeWhenFixed = fixture.nativeElement.querySelector(
        '[data-testid="pos-fixed-clock-badge"]',
      ) as HTMLElement;
      const mobileBar = fixture.nativeElement.querySelector(
        '[data-testid="pos-mobile-cart-bar"]',
      ) as HTMLElement;

      // Assert
      expect(badgeWhenLive).toBeNull();
      expect(mobileBarWhenEmpty).toBeNull();
      expect(badgeWhenFixed).not.toBeNull();
      expect(badgeWhenFixed.textContent).toContain('20/10/2026');
      expect(mobileBar).not.toBeNull();
      expect(jumpBtn.textContent).toContain('Ver compra (1)');
      expect(scrollSpy).toHaveBeenCalled();
      expect(focusSpy).toHaveBeenCalled();
    }));

    it('should compute single-payment interest in projected available credit, enforce C-01/C-05 limits, clamp future draftPurchaseDateTime (A-01), format adjusted installments (B-01), and avoid text-xs on inputs (B-03)', fakeAsync(() => {
      // Arrange
      const tightClient: ClientSummary = {
        ...activeClient,
        id: 'cli-tight',
        creditLimit: 100,
        currentDebt: 0,
        availableCredit: 100,
        cutoffDay: 25,
        paymentDay: 5,
        maxInstallments: 12,
        compAnnualEffectiveRateDecimal: 0.185,
      };
      const tightDetail: ClientDetail = {
        ...activeDetail,
        ...tightClient,
        creditCondition: { ...activeDetail.creditCondition, creditLimit: 100, maxInstallments: 12 },
      };
      const arroz98Product: ProductItem = {
        ...weightedProduct,
        id: 'prod-98',
        code: 'ABA-098',
        description: 'Saco arroz 98',
        unitOfMeasure: 'Bolsa',
        cashPrice: 90,
        creditPrice: 98,
        allowsSinglePayment: true,
        allowsInstallments: true,
      };
      clientsApiSpy.listClients.and.returnValue(of([tightClient]));
      clientsApiSpy.getClient.and.returnValue(of(tightDetail));
      catalogApiSpy.listProducts.and.returnValue(of([arroz98Product]));

      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      tick(200);

      // Act
      component.addToCart(arroz98Product);
      component.draftPurchaseDateTime.set('2026-10-20T12:00:00');
      fixture.detectChanges();

      const singleInterest = component.singlePaymentPreview()?.interest ?? 0;
      const projectedSingle = component.projectedAvailableCredit();
      const qtyInputEl = fixture.nativeElement.querySelector(
        '[data-testid="pos-cart-qty-input-ABA-098"]',
      ) as HTMLInputElement;

      // Also test B-01 adjusted final installment & C-05 over-limit in CUOTAS
      opsApiSpy.simulateInstallments.and.returnValue(
        of({
          ...simPreview,
          constantInstallment: 35.12,
          totalPayable: 105.35,
          schedule: [
            { period: 1, dueDate: '2026-12-05', isGrace: false, interest: 1.5, amortization: 33.62, payment: 35.12, balance: 70.23 },
            { period: 2, dueDate: '2027-01-05', isGrace: false, interest: 1.0, amortization: 34.12, payment: 35.12, balance: 36.11 },
            { period: 3, dueDate: '2027-02-05', isGrace: false, interest: 0.5, amortization: 34.61, payment: 35.11, balance: 0 },
          ],
        }),
      );
      component.selectModality('CUOTAS');
      component.onInstallmentsChange(3);
      fixture.detectChanges();
      tick(200);
      fixture.detectChanges();

      const exceedsCuotas = component.exceedsAvailableCredit();
      const excessCuotas = component.creditExcessAmount();
      const modalityCuotasText = fixture.nativeElement.querySelector(
        '[data-testid="pos-modality-installments"]',
      )?.textContent;

      // Switch back to PAGO_UNICO and submit with future draft timestamp -> clamped to operationalNow
      component.selectModality('PAGO_UNICO');
      component.draftPurchaseDateTime.set('2099-01-01T10:00:00');
      fixture.detectChanges();
      component.submitPurchase();
      fixture.detectChanges();

      // Assert
      expect(singleInterest).toBe(0.74);
      expect(projectedSingle).toBe(1.26);
      expect(qtyInputEl.classList.contains('text-xs')).toBeFalse();
      expect(exceedsCuotas).toBeTrue();
      expect(excessCuotas).toBe(5.35);
      expect(modalityCuotasText).toContain('3 x S/ 35.12 (últ. S/ 35.11)');
      expect(opsApiSpy.createPurchase).toHaveBeenCalledWith(
        jasmine.objectContaining({
          offlineSync: false,
          purchaseDateTime: '2026-10-20T10:00:00',
        }),
      );
    }));

    it('should render 7-decimal TEM/TCEA audit block and inline French schedule in CUOTAS, and single-payment audit note in PAGO_UNICO', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      tick(200);

      // Act: add product and check PAGO_UNICO audit block first
      component.addToCart(weightedProduct);
      fixture.detectChanges();
      const singleAuditEl = fixture.nativeElement.querySelector(
        '[data-testid="pos-single-payment-audit"]',
      ) as HTMLElement;
      const singleAuditText = singleAuditEl?.textContent ?? '';

      // Switch to CUOTAS with full grace + 3-installment schedule
      opsApiSpy.simulateInstallments.and.returnValue(
        of({
          ...simPreview,
          graceDays: 16,
          tem: 0.014245748,
          tcea: 0.2676919009,
          capitalizedPrincipal: 9.57,
          constantInstallment: 3.28,
          totalPayable: 9.84,
          totalInterest: 0.34,
          schedule: [
            { period: 0, dueDate: '2026-11-05', isGrace: true, interest: 0.07, amortization: 0, payment: 0, balance: 9.57 },
            { period: 1, dueDate: '2026-12-05', isGrace: false, interest: 0.14, amortization: 3.14, payment: 3.28, balance: 6.43 },
            { period: 2, dueDate: '2027-01-05', isGrace: false, interest: 0.09, amortization: 3.19, payment: 3.28, balance: 3.24 },
            { period: 3, dueDate: '2027-02-05', isGrace: false, interest: 0.05, amortization: 3.24, payment: 3.29, balance: 0 },
          ],
        }),
      );
      component.selectModality('CUOTAS');
      component.onInstallmentsChange(3);
      fixture.detectChanges();
      tick(200);
      fixture.detectChanges();

      const auditBlock = fixture.nativeElement.querySelector(
        '[data-testid="pos-installment-audit-summary"]',
      ) as HTMLElement;
      const temText = fixture.nativeElement.querySelector(
        '[data-testid="pos-audit-tem"]',
      )?.textContent;
      const tceaText = fixture.nativeElement.querySelector(
        '[data-testid="pos-audit-tcea"]',
      )?.textContent;
      const scheduleToggle = fixture.nativeElement.querySelector(
        '[data-testid="pos-audit-schedule-toggle"]',
      ) as HTMLElement;
      const scheduleTable = fixture.nativeElement.querySelector(
        '[data-testid="pos-audit-schedule-table"]',
      ) as HTMLElement;

      // Assert
      expect(singleAuditEl).not.toBeNull();
      expect(singleAuditText).toContain('0 días hoy = S/ 0.00');
      expect(auditBlock).not.toBeNull();
      expect(auditBlock.textContent).toContain('16 días');
      expect(auditBlock.textContent).toContain('05/11/2026');
      expect(auditBlock.textContent).toContain('S/ 9.57');
      expect(temText).toContain('1.4245748 %');
      expect(tceaText).toContain('26.7691901 %');
      expect(scheduleToggle.textContent).toContain('Ver cronograma (3 cuotas)');
      expect(scheduleTable.textContent).toContain('Cuota 3');
      expect(scheduleTable.textContent).toContain('S/ 0.00');
    }));

    it('should refresh stale draftPurchaseDateTime on online submit and block AGOTADO products with Agotado badge', fakeAsync(() => {
      // Arrange
      const agotadoProduct: ProductItem = {
        ...weightedProduct,
        id: 'prod-agotado',
        code: 'BEB-003',
        description: 'Gaseosa Inca Kola 1.5L',
        category: 'Bebidas',
        unitOfMeasure: 'Botella',
        status: 'AGOTADO',
      };
      catalogApiSpy.listProducts.and.returnValue(of([weightedProduct, agotadoProduct]));

      fixture = TestBed.createComponent(PosPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      tick(200);

      const agotadoBadge = fixture.nativeElement.querySelector(
        '[data-testid="pos-product-agotado-badge-BEB-003"]',
      ) as HTMLElement | null;
      const agotadoAddBtn = fixture.nativeElement.querySelector(
        '[data-testid="pos-add-product-BEB-003"]',
      ) as HTMLButtonElement;

      // Act: try adding AGOTADO product, then add active product with stale draftPurchaseDateTime
      component.addToCart(agotadoProduct);
      const cartLenAfterAgotado = component.cartItems().length;

      component.addToCart(weightedProduct);
      component.draftPurchaseDateTime.set('2026-10-20T09:30:00');
      component.submitPurchase();
      fixture.detectChanges();

      // Assert
      expect(agotadoBadge?.textContent?.trim()).toBe('Agotado');
      expect(agotadoAddBtn.disabled).toBeTrue();
      expect(agotadoAddBtn.getAttribute('title')).toBe('Producto agotado');
      expect(cartLenAfterAgotado).toBe(0);
      expect(opsApiSpy.createPurchase).toHaveBeenCalledWith(
        jasmine.objectContaining({
          purchaseDateTime: '2026-10-20T10:00:00',
          offlineSync: false,
        }),
      );
      expect(component.draftPurchaseDateTime()).toBe('2026-10-20T10:00:00');
    }));
  });
});
