/**
 * Unit test suite for AdminUsersPageComponent (/admin/users).
 * Verifies user filtering/status/password reset and admin-account-requests-section ATENDIDA/RECHAZADA resolve modal and errors.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { AdminApiService } from '../../core/api/admin-api.service';
import { LifecycleApiService } from '../../core/api/lifecycle-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { AdminUserSummary, UserProfile } from '../../core/models/domain.models';
import { AdminAccountRequestItem } from '../../core/models/lifecycle.models';
import { OfflineConnectivityService } from '../../core/offline/offline-connectivity.service';
import { AdminUsersPageComponent } from './users-page.component';

describe('AdminUsersPageComponent', () => {
  let fixture: ComponentFixture<AdminUsersPageComponent>;
  let component: AdminUsersPageComponent;
  let adminApiSpy: jasmine.SpyObj<AdminApiService>;
  let lifecycleApiSpy: jasmine.SpyObj<LifecycleApiService>;
  let httpMock: HttpTestingController;
  let queryParamsSubject: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let paginationSignal = signal({ total: 2, pages: 1, page: 0, size: 30 });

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

  const storeAdminUser: AdminUserSummary = {
    id: 'user-1',
    role: 'ADMIN_NEGOCIO',
    storeId: 'store-1',
    storeName: 'Bodega Don Jose',
    email: 'donjose@bodega.pe',
    fullName: 'Don Jose',
    status: 'ACTIVO',
    createdAt: '2026-10-01T10:00:00Z',
  };

  const blockedClientUser: AdminUserSummary = {
    id: 'user-2',
    role: 'CLIENTE',
    storeId: 'store-1',
    storeName: 'Bodega Don Jose',
    email: 'maria@cliente.pe',
    fullName: 'Maria Mendoza',
    status: 'BLOQUEADO',
    createdAt: '2026-10-05T11:00:00Z',
  };

  const pendingClosureRequest: AdminAccountRequestItem = {
    id: 'req-1',
    trackingCode: 'SOL-2026-101',
    type: 'BAJA_CUENTA',
    identifier: 'maria@cliente.pe',
    userId: 'user-2',
    storeId: 'store-1',
    reason: 'Ya no utilizo credito en esta bodega',
    pendingObligationsAmount: 0,
    status: 'PENDIENTE',
    supportChannel: 'soporte@credi.pe',
    slaHours: 24,
    resolutionNote: null,
    createdAt: '2026-11-20T08:00:00Z',
    resolvedAt: null,
  };

  const pendingRecoveryRequest: AdminAccountRequestItem = {
    id: 'req-2',
    trackingCode: 'SOL-2026-102',
    type: 'RECUPERACION_CLAVE',
    identifier: 'donjose@bodega.pe',
    userId: 'user-1',
    storeId: 'store-1',
    reason: null,
    pendingObligationsAmount: 145.5,
    currency: 'USD',
    status: 'PENDIENTE',
    supportChannel: 'soporte@credi.pe',
    slaHours: 24,
    resolutionNote: null,
    createdAt: '2026-11-21T09:30:00Z',
    resolvedAt: null,
  };

  const attendedRequest: AdminAccountRequestItem = {
    ...pendingRecoveryRequest,
    id: 'req-3',
    trackingCode: 'SOL-2026-103',
    status: 'ATENDIDA',
    resolutionNote: 'Clave temporal entregada por canal validado.',
    resolvedAt: '2026-11-21T14:00:00Z',
  };

  function createComponent(): void {
    fixture = TestBed.createComponent(AdminUsersPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    queryParamsSubject = new BehaviorSubject(convertToParamMap({}));
    paginationSignal = signal({ total: 2, pages: 1, page: 0, size: 30 });
    adminApiSpy = jasmine.createSpyObj<AdminApiService>(
      'AdminApiService',
      ['listUsers', 'updateUserStatus', 'resetUserPassword'],
      { lastUsersPagination: paginationSignal.asReadonly() },
    );
    lifecycleApiSpy = jasmine.createSpyObj<LifecycleApiService>('LifecycleApiService', [
      'listAdminAccountRequests',
      'resolveAdminAccountRequest',
    ]);

    adminApiSpy.listUsers.and.returnValue(of([storeAdminUser, blockedClientUser]));
    adminApiSpy.updateUserStatus.and.returnValue(of({ ...storeAdminUser, status: 'BLOQUEADO' }));
    adminApiSpy.resetUserPassword.and.returnValue(of({ temporaryPassword: 'Reset#2026User' }));

    lifecycleApiSpy.listAdminAccountRequests.and.returnValue(
      of([pendingClosureRequest, pendingRecoveryRequest, attendedRequest]),
    );
    lifecycleApiSpy.resolveAdminAccountRequest.and.returnValue(
      of({ ...pendingClosureRequest, status: 'ATENDIDA' }),
    );

    await TestBed.configureTestingModule({
      imports: [AdminUsersPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AdminApiService, useValue: adminApiSpy },
        { provide: LifecycleApiService, useValue: lifecycleApiSpy },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamsSubject.asObservable() },
        },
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
      component.resolvingRequest.set(null);
      fixture.detectChanges();
    }
    fixture?.destroy();
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should render top tabs, activate requests tab via ?tab=requests, and format USD pending obligations', () => {
      // Arrange
      queryParamsSubject.next(convertToParamMap({ tab: 'requests' }));

      // Act
      createComponent();
      const usersTabBtn = fixture.nativeElement.querySelector(
        '[data-testid="users-tab-users"]',
      ) as HTMLButtonElement;
      const requestsTabBtn = fixture.nativeElement.querySelector(
        '[data-testid="users-tab-requests"]',
      ) as HTMLButtonElement;
      const section = fixture.nativeElement.querySelector(
        '[data-testid="admin-account-requests-section"]',
      ) as HTMLElement;
      const closureCard = fixture.nativeElement.querySelector(
        '[data-testid="admin-account-request-card-SOL-2026-101"]',
      ) as HTMLElement;
      const recoveryCard = fixture.nativeElement.querySelector(
        '[data-testid="admin-account-request-card-SOL-2026-102"]',
      ) as HTMLElement;

      // Assert
      expect(lifecycleApiSpy.listAdminAccountRequests).toHaveBeenCalledTimes(1);
      expect(usersTabBtn.textContent).toContain('Usuarios');
      expect(requestsTabBtn.textContent).toContain('Solicitudes pendientes (2)');
      expect(requestsTabBtn.getAttribute('aria-selected')).toBe('true');
      expect(section).toBeTruthy();
      expect(closureCard.textContent).toContain('Baja de cuenta');
      expect(closureCard.textContent).toContain('Ya no utilizo credito en esta bodega');
      expect(recoveryCard.textContent).toContain('Recuperación de clave');
      expect(recoveryCard.textContent).toContain('US$ 145.50');
    });

    it('should resolve a pending request as ATENDIDA via resolve modal and reload requests and users', () => {
      // Arrange
      queryParamsSubject.next(convertToParamMap({ tab: 'requests' }));
      createComponent();
      const attendBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-resolve-atendida-SOL-2026-101"]',
      ) as HTMLButtonElement;

      // Act
      attendBtn.click();
      fixture.detectChanges();
      const defaultNote = component.resolutionNote;
      component.resolutionNote = 'Cuenta desactivada sin deuda pendiente.';
      component.confirmResolveRequest();
      fixture.detectChanges();

      // Assert
      expect(defaultNote).toContain('atendida');
      expect(lifecycleApiSpy.resolveAdminAccountRequest).toHaveBeenCalledWith('req-1', {
        status: 'ATENDIDA',
        resolutionNote: 'Cuenta desactivada sin deuda pendiente.',
      });
      expect(component.resolvingRequest()).toBeNull();
      expect(lifecycleApiSpy.listAdminAccountRequests).toHaveBeenCalledTimes(2);
      expect(adminApiSpy.listUsers).toHaveBeenCalledTimes(2);
    });

    it('should resolve a pending request as RECHAZADA via resolve modal', () => {
      // Arrange
      queryParamsSubject.next(convertToParamMap({ tab: 'requests' }));
      createComponent();
      const rejectBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-resolve-rechazada-SOL-2026-102"]',
      ) as HTMLButtonElement;

      // Act
      rejectBtn.click();
      fixture.detectChanges();
      const defaultNote = component.resolutionNote;
      component.resolutionNote = 'Identidad no validada por el titular.';
      component.confirmResolveRequest();
      fixture.detectChanges();

      // Assert
      expect(defaultNote).toContain('rechazada');
      expect(lifecycleApiSpy.resolveAdminAccountRequest).toHaveBeenCalledWith('req-2', {
        status: 'RECHAZADA',
        resolutionNote: 'Identidad no validada por el titular.',
      });
      expect(component.resolvingRequest()).toBeNull();
    });

    it('should support pagination, user status updates, temporary password reset refreshing requests, and requests refresh', () => {
      // Arrange
      paginationSignal.set({ total: 45, pages: 2, page: 0, size: 30 });
      createComponent();
      const blockBtn = fixture.nativeElement.querySelector(
        '[data-testid="user-block-donjose@bodega.pe"]',
      ) as HTMLButtonElement;
      const resetBtn = fixture.nativeElement.querySelector(
        '[data-testid="user-reset-password-maria@cliente.pe"]',
      ) as HTMLButtonElement;
      const nextPageBtn = fixture.nativeElement.querySelector(
        '[data-testid="users-next-page-btn"]',
      ) as HTMLButtonElement;

      // Act
      blockBtn.click();
      resetBtn.click();
      nextPageBtn.click();
      fixture.detectChanges();

      component.selectTab('requests');
      fixture.detectChanges();
      const refreshBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-account-requests-refresh-btn"]',
      ) as HTMLButtonElement;
      refreshBtn.click();
      fixture.detectChanges();

      // Assert
      expect(adminApiSpy.updateUserStatus).toHaveBeenCalledWith('user-1', 'BLOQUEADO');
      expect(adminApiSpy.resetUserPassword).toHaveBeenCalledWith('user-2');
      expect(adminApiSpy.listUsers).toHaveBeenCalledWith({
        role: undefined,
        status: undefined,
        q: '',
        page: 1,
        size: 30,
      });
      expect(lifecycleApiSpy.listAdminAccountRequests).toHaveBeenCalledTimes(3);
    });
  });

  describe('BadPathTests', () => {
    it('should display account requests error state when listAdminAccountRequests fails and recover on retry', () => {
      // Arrange
      queryParamsSubject.next(convertToParamMap({ tab: 'requests' }));
      lifecycleApiSpy.listAdminAccountRequests.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 500,
              error: { message: 'Error consultando solicitudes de cuenta' },
            }),
        ),
      );
      createComponent();

      // Act
      const errorBox = fixture.nativeElement.querySelector(
        '[data-testid="admin-account-requests-error"]',
      ) as HTMLElement;
      lifecycleApiSpy.listAdminAccountRequests.and.returnValue(of([pendingClosureRequest]));
      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-account-requests-retry-btn"]',
      ) as HTMLButtonElement;
      retryBtn.click();
      fixture.detectChanges();

      // Assert
      expect(errorBox).toBeTruthy();
      expect(component.requestsState()).toBe('ready');
      expect(component.accountRequests().length).toBe(1);
    });

    it('should show requests action error banner when resolveAdminAccountRequest fails', () => {
      // Arrange
      queryParamsSubject.next(convertToParamMap({ tab: 'requests' }));
      lifecycleApiSpy.resolveAdminAccountRequest.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { message: 'El cliente aun mantiene obligaciones vigentes' },
            }),
        ),
      );
      createComponent();

      // Act
      component.openResolveDialog(pendingClosureRequest, 'ATENDIDA');
      component.confirmResolveRequest();
      fixture.detectChanges();

      // Assert
      const errorBanner = fixture.nativeElement.querySelector(
        '[data-testid="admin-account-requests-action-error"]',
      ) as HTMLElement;
      expect(errorBanner.textContent).toContain('El cliente aun mantiene obligaciones vigentes');
      expect(component.resolvingSubmitting()).toBeFalse();
      expect(component.resolvingRequest()).not.toBeNull();
    });

    it('should show error banners when listUsers, updateUserStatus, or resetUserPassword fails', () => {
      // Arrange
      adminApiSpy.listUsers.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 503,
              error: { message: 'Servicio de usuarios no disponible' },
            }),
        ),
      );
      adminApiSpy.updateUserStatus.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: { message: 'No se pudo cambiar el estado' },
            }),
        ),
      );
      adminApiSpy.resetUserPassword.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: { message: 'No se pudo resetear clave' },
            }),
        ),
      );
      createComponent();

      // Act
      const usersErrorState = component.state();
      component.changeStatus(storeAdminUser, 'INACTIVO');
      const statusError = component.actionError();
      component.resetPassword(blockedClientUser);
      const resetError = component.actionError();

      // Assert
      expect(usersErrorState).toBe('error');
      expect(statusError).toBe('No se pudo cambiar el estado');
      expect(resetError).toBe('No se pudo resetear clave');
    });
  });

  describe('NeutralPathTests', () => {
    it('should render empty account requests state and hide resolve buttons on already resolved items', () => {
      // Arrange
      queryParamsSubject.next(convertToParamMap({ tab: 'requests' }));
      lifecycleApiSpy.listAdminAccountRequests.and.returnValue(of([attendedRequest]));
      createComponent();

      // Act
      const resolveBtn = fixture.nativeElement.querySelector(
        '[data-testid="admin-resolve-atendida-SOL-2026-103"]',
      );
      lifecycleApiSpy.listAdminAccountRequests.and.returnValue(of([]));
      component.loadAccountRequests();
      fixture.detectChanges();
      const emptyBox = fixture.nativeElement.querySelector(
        '[data-testid="admin-account-requests-empty"]',
      ) as HTMLElement;

      // Assert
      expect(resolveBtn).toBeNull();
      expect(emptyBox).toBeTruthy();
    });

    it('should ignore confirmResolveRequest when note is blank and handle native dialog close', () => {
      // Arrange
      createComponent();

      // Act
      component.confirmResolveRequest();
      component.openResolveDialog(pendingClosureRequest, 'ATENDIDA');
      component.resolutionNote = '   ';
      component.confirmResolveRequest();
      component.onResolveNativeClose();

      // Assert
      expect(lifecycleApiSpy.resolveAdminAccountRequest).not.toHaveBeenCalled();
      expect(component.resolvingRequest()).toBeNull();
    });

    it('should reset user filters and format all UserRole values cleanly', () => {
      // Arrange
      createComponent();
      component.searchTerm.set('maria');
      component.roleFilter.set('CLIENTE');
      component.statusFilter.set('BLOQUEADO');

      // Act
      component.resetFilters();
      const sysRole = component.formatRole('ADMIN_SISTEMA');
      const storeRole = component.formatRole('ADMIN_NEGOCIO');
      const clientRole = component.formatRole('CLIENTE');
      component.copyPassword('');

      // Assert
      expect(component.searchTerm()).toBe('');
      expect(component.roleFilter()).toBe('');
      expect(component.statusFilter()).toBe('');
      expect(sysRole).toBe('Admin. sistema');
      expect(storeRole).toBe('Admin. tienda');
      expect(clientRole).toBe('Cliente');
    });
  });
});
