/**
 * Unit test suite for AdminStoresPageComponent (Screen 2 Tiendas afiliadas).
 * Verifies store list/create/status mutations and the admin-affiliations-section approve/reject/error workflows.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminApiService } from '../../core/api/admin-api.service';
import { LifecycleApiService } from '../../core/api/lifecycle-api.service';
import { AuthService } from '../../core/auth/auth.service';
import {
  CreateStoreResponse,
  StoreSummary,
  UserProfile,
} from '../../core/models/domain.models';
import {
  ApproveStoreAffiliationResponse,
  StoreAffiliationStatusResponse,
} from '../../core/models/lifecycle.models';
import { OfflineConnectivityService } from '../../core/offline/offline-connectivity.service';
import { AdminStoresPageComponent } from './stores-page.component';

describe('AdminStoresPageComponent', () => {
  let fixture: ComponentFixture<AdminStoresPageComponent>;
  let component: AdminStoresPageComponent;
  let adminApiSpy: jasmine.SpyObj<AdminApiService>;
  let lifecycleApiSpy: jasmine.SpyObj<LifecycleApiService>;
  let httpMock: HttpTestingController;

  const adminUser: UserProfile = {
    id: 'admin-1',
    role: 'ADMIN_SISTEMA',
    storeId: null,
    storeName: null,
    clientId: null,
    clientCode: null,
    email: 'admin@credi.pe',
    fullName: 'Administrador Credi',
  };

  const activeStore: StoreSummary = {
    id: 'store-1',
    ruc: '20601234567',
    businessName: 'Bodega Don Jose S.A.C.',
    commercialName: 'Bodega Don Jose',
    businessLine: 'Bodega',
    address: 'Av. Los Fresnos 410, SJL',
    phone: '987654321',
    adminEmail: 'donjose@bodega.pe',
    status: 'ACTIVA',
    deactivatedAt: null,
    createdAt: '2026-10-01T10:00:00Z',
  };

  const inactiveStore: StoreSummary = {
    ...activeStore,
    id: 'store-2',
    ruc: '20609998881',
    commercialName: 'Minimarket El Sol',
    status: 'INACTIVA',
    deactivatedAt: '2026-11-10T15:30:00Z',
  };

  const pendingReviewAffiliation: StoreAffiliationStatusResponse = {
    id: 'aff-1',
    trackingCode: 'AFI-2026-001',
    commercialName: 'Bodega Santa Rosa',
    legalName: 'Santa Rosa Inversiones S.A.C.',
    ruc: '20554433221',
    category: 'Bodega',
    address: 'Jr. Union 120, Lima',
    phone: '999888777',
    ownerFullName: 'Rosa Quispe',
    ownerDni: '45678912',
    ownerEmail: 'rosa@santarosa.pe',
    status: 'PENDIENTE_REVISION',
    verified: true,
    resolutionNote: null,
    slaHours: 24,
    createdAt: '2026-11-20T09:15:00Z',
    resolvedAt: null,
  };

  const pendingVerificationAffiliation: StoreAffiliationStatusResponse = {
    ...pendingReviewAffiliation,
    id: 'aff-2',
    trackingCode: 'AFI-2026-002',
    commercialName: 'Panaderia San Martin',
    status: 'PENDIENTE_VERIFICACION',
    verified: false,
  };

  const approvedAffiliationRecord: StoreAffiliationStatusResponse = {
    ...pendingReviewAffiliation,
    id: 'aff-3',
    trackingCode: 'AFI-2026-003',
    commercialName: 'Bazar Central',
    status: 'APROBADA',
    verified: true,
    resolutionNote: 'Documentacion conforme',
    resolvedAt: '2026-11-21T12:00:00Z',
  };

  const approveResponse: ApproveStoreAffiliationResponse = {
    affiliationId: 'aff-1',
    trackingCode: 'AFI-2026-001',
    storeId: 'store-99',
    storeName: 'Bodega Santa Rosa',
    adminEmail: 'rosa@santarosa.pe',
    temporaryPassword: 'Temp#2026Safe',
    status: 'APROBADA',
  };

  const createStoreResponse: CreateStoreResponse = {
    store: activeStore,
    adminUser: {
      id: 'u-store-1',
      role: 'ADMIN_NEGOCIO',
      storeId: 'store-1',
      storeName: 'Bodega Don Jose',
      email: 'donjose@bodega.pe',
      fullName: 'Don Jose',
      status: 'ACTIVO',
      createdAt: '2026-11-22T10:00:00Z',
    },
    temporaryPassword: 'Clave#9876',
  };

  function createComponent(): void {
    fixture = TestBed.createComponent(AdminStoresPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    adminApiSpy = jasmine.createSpyObj<AdminApiService>('AdminApiService', [
      'listStores',
      'createStore',
      'updateStoreStatus',
    ]);
    lifecycleApiSpy = jasmine.createSpyObj<LifecycleApiService>('LifecycleApiService', [
      'listAdminAffiliations',
      'approveAdminAffiliation',
      'rejectAdminAffiliation',
    ]);

    adminApiSpy.listStores.and.returnValue(
      of({ items: [activeStore], activeCount: 1, inactiveCount: 1 }),
    );
    adminApiSpy.createStore.and.returnValue(of(createStoreResponse));
    adminApiSpy.updateStoreStatus.and.returnValue(of({ ...activeStore, status: 'INACTIVA' }));

    lifecycleApiSpy.listAdminAffiliations.and.returnValue(
      of([pendingReviewAffiliation, pendingVerificationAffiliation, approvedAffiliationRecord]),
    );
    lifecycleApiSpy.approveAdminAffiliation.and.returnValue(of(approveResponse));
    lifecycleApiSpy.rejectAdminAffiliation.and.returnValue(
      of({ ...pendingReviewAffiliation, status: 'RECHAZADA', resolutionNote: 'RUC observado' }),
    );

    await TestBed.configureTestingModule({
      imports: [AdminStoresPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AdminApiService, useValue: adminApiSpy },
        { provide: LifecycleApiService, useValue: lifecycleApiSpy },
        {
          provide: AuthService,
          useValue: {
            user: signal<UserProfile | null>(adminUser).asReadonly(),
            role: signal<'ADMIN_SISTEMA' | null>('ADMIN_SISTEMA').asReadonly(),
            changePassword: () => of({ message: 'ok' }),
            logout: () => undefined,
          },
        },
      ],
    }).compileComponents();

    const connectivity = TestBed.inject(OfflineConnectivityService);
    connectivity.reportNetworkState(true);
    spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    if (component) {
      component.rejectingAffiliation.set(null);
      fixture.detectChanges();
    }
    fixture?.destroy();
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should load stores and render admin-affiliations-section cards on initialization', () => {
      // Arrange
      const expectedStatus = 'ACTIVA';

      // Act
      createComponent();
      const section = fixture.nativeElement.querySelector(
        '[data-testid="admin-affiliations-section"]',
      ) as HTMLElement;
      const reviewCard = fixture.nativeElement.querySelector(
        '[data-testid="admin-affiliation-card-AFI-2026-001"]',
      ) as HTMLElement;
      const approvedCard = fixture.nativeElement.querySelector(
        '[data-testid="admin-affiliation-card-AFI-2026-003"]',
      ) as HTMLElement;

      // Assert
      expect(adminApiSpy.listStores).toHaveBeenCalledWith(expectedStatus, '');
      expect(lifecycleApiSpy.listAdminAffiliations).toHaveBeenCalledTimes(1);
      expect(section).toBeTruthy();
      expect(reviewCard.textContent).toContain('Bodega Santa Rosa');
      expect(reviewCard.textContent).toContain('Verificado');
      expect(approvedCard.textContent).toContain('Documentacion conforme');
    });

    it('should approve a pending review affiliation and show temporary password banner', () => {
      // Arrange
      createComponent();
      const approveBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-approve-affiliation-AFI-2026-001"]',
      ) as HTMLButtonElement;

      // Act
      approveBtn.click();
      fixture.detectChanges();

      // Assert
      expect(lifecycleApiSpy.approveAdminAffiliation).toHaveBeenCalledWith('aff-1');
      const banner = fixture.nativeElement.querySelector(
        '[data-testid="admin-affiliation-approved-banner"]',
      ) as HTMLElement;
      const tempPassword = fixture.nativeElement.querySelector(
        '[data-testid="admin-affiliation-temp-password"]',
      ) as HTMLElement;
      expect(banner.textContent).toContain('AFI-2026-001');
      expect(banner.textContent).toContain('rosa@santarosa.pe');
      expect(tempPassword.textContent?.trim()).toBe('Temp#2026Safe');
      expect(lifecycleApiSpy.listAdminAffiliations).toHaveBeenCalledTimes(2);
      expect(adminApiSpy.listStores).toHaveBeenCalledTimes(2);
    });

    it('should open reject modal, submit rejection reason, and reload affiliations', () => {
      // Arrange
      createComponent();
      const rejectBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-reject-affiliation-AFI-2026-001"]',
      ) as HTMLButtonElement;

      // Act
      rejectBtn.click();
      fixture.detectChanges();
      component.rejectReason = 'RUC no coincide con domicilio declarado';
      component.confirmRejectAffiliation();
      fixture.detectChanges();

      // Assert
      expect(lifecycleApiSpy.rejectAdminAffiliation).toHaveBeenCalledWith('aff-1', {
        reason: 'RUC no coincide con domicilio declarado',
      });
      expect(component.rejectingAffiliation()).toBeNull();
      expect(lifecycleApiSpy.listAdminAffiliations).toHaveBeenCalledTimes(2);
    });

    it('should refresh affiliations when clicking the refresh button', () => {
      // Arrange
      createComponent();
      const refreshBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-affiliations-refresh-btn"]',
      ) as HTMLButtonElement;

      // Act
      refreshBtn.click();
      fixture.detectChanges();

      // Assert
      expect(lifecycleApiSpy.listAdminAffiliations).toHaveBeenCalledTimes(2);
    });

    it('should create a store, display temporary password banner, and switch tabs or deactivate/reactivate stores', () => {
      // Arrange
      createComponent();
      component.storeForm.setValue({
        ruc: '20601234567',
        commercialName: 'Bodega Don Jose',
        businessLine: 'Bodega',
        address: 'Av. Los Fresnos 410, SJL',
        phone: '987654321',
        adminEmail: 'DONJOSE@BODEGA.PE',
      });

      // Act
      component.submitCreateStore();
      fixture.detectChanges();
      component.confirmDeactivate('store-1');
      fixture.detectChanges();
      adminApiSpy.listStores.and.returnValue(
        of({ items: [inactiveStore], activeCount: 0, inactiveCount: 1 }),
      );
      component.switchTab('INACTIVA');
      fixture.detectChanges();
      component.reactivateStore('store-2');
      fixture.detectChanges();

      // Assert
      expect(adminApiSpy.createStore).toHaveBeenCalledWith(
        jasmine.objectContaining({
          ruc: '20601234567',
          adminEmail: 'donjose@bodega.pe',
        }),
      );
      expect(component.createdResult()?.temporaryPassword).toBe('Clave#9876');
      expect(adminApiSpy.updateStoreStatus).toHaveBeenCalledWith('store-1', 'INACTIVA');
      expect(adminApiSpy.updateStoreStatus).toHaveBeenCalledWith('store-2', 'ACTIVA');
    });
  });

  describe('BadPathTests', () => {
    it('should render affiliation error state when listAdminAffiliations fails and reload on retry', () => {
      // Arrange
      lifecycleApiSpy.listAdminAffiliations.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 500,
              error: { message: 'Servicio de afiliaciones no disponible' },
            }),
        ),
      );
      createComponent();

      // Act
      const errorBox = fixture.nativeElement.querySelector(
        '[data-testid="admin-affiliations-error"]',
      ) as HTMLElement;
      lifecycleApiSpy.listAdminAffiliations.and.returnValue(of([pendingReviewAffiliation]));
      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-affiliations-retry-btn"]',
      ) as HTMLButtonElement;
      retryBtn.click();
      fixture.detectChanges();

      // Assert
      expect(errorBox).toBeTruthy();
      expect(component.affiliationsState()).toBe('ready');
      expect(component.affiliations().length).toBe(1);
    });

    it('should show action error banner when approveAdminAffiliation or rejectAdminAffiliation fails', () => {
      // Arrange
      lifecycleApiSpy.approveAdminAffiliation.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { message: 'El RUC ya se encuentra afiliado' },
            }),
        ),
      );
      lifecycleApiSpy.rejectAdminAffiliation.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: { message: 'No se pudo rechazar la solicitud' },
            }),
        ),
      );
      createComponent();

      // Act
      component.approveAffiliation(pendingReviewAffiliation);
      fixture.detectChanges();
      const approveErrorText = (
        fixture.nativeElement.querySelector(
          '[data-testid="admin-affiliations-action-error"]',
        ) as HTMLElement
      ).textContent;

      component.openRejectDialog(pendingReviewAffiliation);
      component.rejectReason = 'Datos inconsistentes';
      component.confirmRejectAffiliation();
      fixture.detectChanges();
      const rejectErrorText = (
        fixture.nativeElement.querySelector(
          '[data-testid="admin-affiliations-action-error"]',
        ) as HTMLElement
      ).textContent;

      // Assert
      expect(approveErrorText).toContain('El RUC ya se encuentra afiliado');
      expect(rejectErrorText).toContain('No se pudo rechazar la solicitud');
      expect(component.processingAffiliationId()).toBeNull();
    });

    it('should handle store list, create, deactivate, and reactivate API errors and invalid form submit', () => {
      // Arrange
      adminApiSpy.listStores.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 500,
              error: { message: 'Fallo al cargar tiendas' },
            }),
        ),
      );
      adminApiSpy.createStore.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { message: 'RUC duplicado' },
            }),
        ),
      );
      adminApiSpy.updateStoreStatus.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: { message: 'Estado invalido' },
            }),
        ),
      );
      createComponent();

      // Act
      component.storeForm.patchValue({
        ruc: '20601234567',
        commercialName: '   ',
        address: '   ',
        phone: '+51 987 654 321sasd',
        adminEmail: 'test@bodega.pe',
      });
      component.submitCreateStore();
      const calledOnInvalid = adminApiSpy.createStore.calls.count();
      const phoneInvalidAfterLetters = component.storeForm.controls.phone.invalid;
      const nameInvalidAfterBlank = component.storeForm.controls.commercialName.invalid;
      component.storeForm.setValue({
        ruc: '20601234567',
        commercialName: 'Bodega Test',
        businessLine: 'Bodega',
        address: 'Av. Peru 100',
        phone: '987654321',
        adminEmail: 'test@bodega.pe',
      });
      component.submitCreateStore();
      component.confirmDeactivate('store-1');
      const deactivateError = component.actionError();
      component.reactivateStore('store-2');
      const reactivateError = component.actionError();
      fixture.detectChanges();

      // Assert
      expect(component.listState()).toBe('error');
      expect(calledOnInvalid).toBe(0);
      expect(phoneInvalidAfterLetters).toBeTrue();
      expect(nameInvalidAfterBlank).toBeTrue();
      expect(component.formError()).toBe('RUC duplicado');
      expect(deactivateError).toBe('Estado invalido');
      expect(reactivateError).toBe('Estado invalido');
    });
  });

  describe('NeutralPathTests', () => {
    it('should render empty state for affiliations and hide action buttons for non-PENDIENTE_REVISION cards', () => {
      // Arrange
      lifecycleApiSpy.listAdminAffiliations.and.returnValue(
        of([pendingVerificationAffiliation, approvedAffiliationRecord]),
      );
      createComponent();

      // Act
      const approveBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-approve-affiliation-AFI-2026-002"]',
      );
      const rejectBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-reject-affiliation-AFI-2026-003"]',
      );
      lifecycleApiSpy.listAdminAffiliations.and.returnValue(of([]));
      component.loadAffiliations();
      fixture.detectChanges();
      const emptyBox = fixture.nativeElement.querySelector(
        '[data-testid="admin-affiliations-empty"]',
      ) as HTMLElement;

      // Assert
      expect(approveBtn).toBeNull();
      expect(rejectBtn).toBeNull();
      expect(emptyBox).toBeTruthy();
    });

    it('should guard approve/reject without id or blank reason and close reject modal on native close or outside click', () => {
      // Arrange
      createComponent();
      const withoutId: StoreAffiliationStatusResponse = {
        ...pendingReviewAffiliation,
        id: undefined,
      };
      const dialog = fixture.nativeElement.querySelector(
        '[data-testid="admin-reject-affiliation-dialog"]',
      ) as HTMLDialogElement;
      spyOn(dialog, 'getBoundingClientRect').and.returnValue(new DOMRect(100, 100, 200, 200));

      // Act
      component.approveAffiliation(withoutId);
      component.openRejectDialog(pendingReviewAffiliation);
      component.rejectReason = '   ';
      component.confirmRejectAffiliation();
      component.onRejectNativeClose();

      // Assert
      expect(lifecycleApiSpy.approveAdminAffiliation).not.toHaveBeenCalled();
      expect(lifecycleApiSpy.rejectAdminAffiliation).not.toHaveBeenCalled();
      expect(component.rejectingAffiliation()).toBeNull();
    });

    it('should update search term, clear search, and format dates safely', () => {
      // Arrange
      createComponent();

      // Act
      component.onSearchChange('20601234567');
      component.clearSearch();
      const formattedDate = component.formatDate('2026-11-10T15:30:00Z');
      const formattedDateTime = component.formatDateTime(null);
      component.copyTempPassword('');

      // Assert
      expect(component.searchTerm()).toBe('');
      expect(adminApiSpy.listStores).toHaveBeenCalledWith('ACTIVA', '20601234567');
      expect(formattedDate).toContain('/11/2026');
      expect(formattedDateTime).toBe('-');
    });
  });
});
