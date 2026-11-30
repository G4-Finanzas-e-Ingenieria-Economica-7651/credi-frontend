/**
 * Unit test suite for ShellLayoutComponent.
 * Verifies #main-content skip link, offline banner and queue sync button, and change-password native dialog.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { UserProfile, UserRole } from '../../../core/models/domain.models';
import { OfflineConnectivityService } from '../../../core/offline/offline-connectivity.service';
import { OfflineQueueService } from '../../../core/offline/offline-queue.service';
import { ShellLayoutComponent } from './shell-layout.component';

describe('ShellLayoutComponent', () => {
  let fixture: ComponentFixture<ShellLayoutComponent>;
  let component: ShellLayoutComponent;
  let httpMock: HttpTestingController;
  let connectivity: OfflineConnectivityService;
  let offlineQueue: OfflineQueueService;
  let userSignal = signal<UserProfile | null>(null);
  let roleSignal = signal<UserRole | null>(null);
  let authSpy: jasmine.SpyObj<AuthService>;

  const storeUser: UserProfile = {
    id: 'user-store-1',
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
    userSignal = signal<UserProfile | null>(storeUser);
    roleSignal = signal<UserRole | null>('ADMIN_NEGOCIO');
    authSpy = jasmine.createSpyObj<AuthService>('AuthService', ['changePassword', 'logout'], {
      user: userSignal.asReadonly(),
      role: roleSignal.asReadonly(),
    });
    authSpy.changePassword.and.returnValue(of({ message: 'Contrasena actualizada correctamente.' }));

    await TestBed.configureTestingModule({
      imports: [ShellLayoutComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: authSpy },
      ],
    }).compileComponents();

    connectivity = TestBed.inject(OfflineConnectivityService);
    connectivity.reportNetworkState(true);
    spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);

    offlineQueue = TestBed.inject(OfflineQueueService);
    httpMock = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(ShellLayoutComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('pageTitle', 'Clientes');
    fixture.detectChanges();
  });

  afterEach(() => {
    component.closeChangePasswordDialog();
    component.closeMoreSheet();
    component.helpModalOpen.set(false);
    component.profileModalOpen.set(false);
    fixture.detectChanges();
    fixture.destroy();
    httpMock.verify();
    localStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should render #main-content skip link, role navigation, and trigger manual offline queue sync', () => {
      // Arrange
      offlineQueue.enqueuePurchase({
        userId: 'user-store-1',
        storeId: 'store-3',
        clientName: 'Maria Mendoza',
        totalAmount: 24.5,
        currency: 'PEN',
        payload: {
          clientId: 'cli-1',
          modality: 'PAGO_UNICO',
          installments: 1,
          items: [{ productId: 'prod-1', quantity: 1 }],
        },
      });
      fixture.detectChanges();

      const skipLink = fixture.nativeElement.querySelector('a.visually-hidden') as HTMLAnchorElement;
      const mainEl = fixture.nativeElement.querySelector('main#main-content') as HTMLElement;
      const queueBadge = fixture.nativeElement.querySelector('[data-testid="offline-queue-badge"]') as HTMLElement;
      const syncBtn = fixture.nativeElement.querySelector('[data-testid="offline-sync-btn"]') as HTMLButtonElement;

      // Act
      syncBtn.click();
      const req = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);
      req.flush({ id: 'pur-1' });
      fixture.detectChanges();

      // Assert
      expect(skipLink.getAttribute('href')).toBe('#main-content');
      expect(mainEl).not.toBeNull();
      expect(queueBadge.textContent).toContain('1 pendiente');
      expect(offlineQueue.totalCount()).toBe(0);
      expect(fixture.nativeElement.querySelector('[data-testid="nav-sidebar-pos"]')).not.toBeNull();
    });

    it('should render Solicitudes nav item linking to /admin/users?tab=requests for ADMIN_SISTEMA', () => {
      // Arrange
      roleSignal.set('ADMIN_SISTEMA');

      // Act
      fixture.detectChanges();
      const requestsNav = fixture.nativeElement.querySelector(
        '[data-testid="nav-sidebar-requests"]',
      ) as HTMLAnchorElement;

      // Assert
      expect(requestsNav).not.toBeNull();
      expect(requestsNav.textContent).toContain('Solicitudes');
      expect(requestsNav.getAttribute('href')).toContain('/admin/users?tab=requests');
    });

    it('should open native change-password dialog and submit valid password update via AuthService', () => {
      // Arrange
      const openBtn = fixture.nativeElement.querySelector(
        '[data-testid="shell-change-password-btn"]',
      ) as HTMLButtonElement;

      // Act
      openBtn.click();
      fixture.detectChanges();
      const dialog = fixture.nativeElement.querySelector(
        '[data-testid="change-password-dialog"]',
      ) as HTMLDialogElement;

      component.currentPassword = 'OldPassword1!';
      component.newPassword = 'NewPassword2@';
      component.confirmPassword = 'NewPassword2@';
      component.submitChangePassword();
      fixture.detectChanges();

      const successBanner = fixture.nativeElement.querySelector(
        '[data-testid="change-password-success"]',
      ) as HTMLElement;

      // Assert
      expect(dialog.open).toBeTrue();
      expect(authSpy.changePassword).toHaveBeenCalledOnceWith({
        currentPassword: 'OldPassword1!',
        newPassword: 'NewPassword2@',
      });
      expect(successBanner.textContent).toContain('Contrasena actualizada correctamente.');
      expect(component.currentPassword).toBe('');
      expect(component.newPassword).toBe('');
    });

    it('should open Help Center modal and trigger logout on sidebar buttons', () => {
      // Arrange
      const helpBtn = fixture.nativeElement.querySelector('[data-testid="nav-sidebar-help"]') as HTMLButtonElement;
      const logoutBtn = fixture.nativeElement.querySelector('[data-testid="nav-sidebar-logout"]') as HTMLButtonElement;

      // Act
      helpBtn.click();
      fixture.detectChanges();
      const helpOpened = component.helpModalOpen();
      logoutBtn.click();

      // Assert
      expect(helpOpened).toBeTrue();
      expect(authSpy.logout).toHaveBeenCalledWith(true);
    });

    it('should open profile modal when shell-profile-btn is clicked and close it on closed event', () => {
      // Arrange
      const profileBtn = fixture.nativeElement.querySelector(
        '[data-testid="shell-profile-btn"]',
      ) as HTMLButtonElement;

      // Act
      profileBtn.click();
      fixture.detectChanges();

      const profileReq = httpMock.expectOne(`${environment.apiUrl}/account/me`);
      profileReq.flush({
        userId: 'user-store-1',
        role: 'ADMIN_NEGOCIO',
        identifier: 'tienda@credi.pe',
        fullName: 'Don Jose',
        email: 'tienda@credi.pe',
        phone: '987654321',
        address: 'Av. Principal 123',
        storeName: 'Bodega Don Jose',
        documentNumber: '12345678',
        pendingObligationsAmount: 0,
        currency: 'PEN',
        canRequestClosure: true,
        blockingReason: null,
        activeClosureTrackingCode: null,
        dataRetentionNotice: 'Ley N. 29733: datos protegidos.',
      });
      fixture.detectChanges();

      const profileDialog = fixture.nativeElement.querySelector(
        '[data-testid="profile-account-dialog"]',
      ) as HTMLDialogElement;
      const openedDuringClick = component.profileModalOpen() && profileDialog.open;

      const closeBtn = fixture.nativeElement.querySelector(
        '[data-testid="profile-account-close-btn"]',
      ) as HTMLButtonElement;
      closeBtn.click();
      fixture.detectChanges();

      // Assert
      expect(openedDuringClick).toBeTrue();
      expect(component.profileModalOpen()).toBeFalse();
      expect(profileDialog.open).toBeFalse();
    });
  });

  describe('BadPathTests', () => {
    it('should validate empty, weak, reused, and mismatched passwords inside change-password dialog', () => {
      // Arrange
      component.openChangePasswordDialog();
      fixture.detectChanges();

      // Act
      component.submitChangePassword();
      const emptyErr = component.changePwdError();

      component.currentPassword = 'OldPassword1!';
      component.newPassword = 'weak';
      component.confirmPassword = 'weak';
      component.submitChangePassword();
      const weakErr = component.changePwdError();

      component.currentPassword = 'SamePassword1!';
      component.newPassword = 'SamePassword1!';
      component.confirmPassword = 'SamePassword1!';
      component.submitChangePassword();
      const reuseErr = component.changePwdError();

      component.currentPassword = 'OldPassword1!';
      component.newPassword = 'NewPassword2@';
      component.confirmPassword = 'OtherPassword2@';
      component.submitChangePassword();
      const mismatchErr = component.changePwdError();

      // Assert
      expect(emptyErr).toContain('Completa los tres campos');
      expect(weakErr).toContain('al menos 8 caracteres');
      expect(reuseErr).toContain('distinta a la actual');
      expect(mismatchErr).toContain('confirmacion no coincide');
      expect(authSpy.changePassword).not.toHaveBeenCalled();
    });

    it('should show API error message on changePassword failure and disable sync button while offline', () => {
      // Arrange
      authSpy.changePassword.and.returnValue(
        throwError(() => new Error('Network or validation failure')),
      );
      offlineQueue.enqueuePurchase({
        userId: 'user-store-1',
        storeId: 'store-3',
        clientName: 'Maria Mendoza',
        totalAmount: 12,
        currency: 'PEN',
        payload: {
          clientId: 'cli-1',
          modality: 'PAGO_UNICO',
          installments: 1,
          items: [{ productId: 'prod-1', quantity: 1 }],
        },
      });
      connectivity.reportNetworkState(false);
      component.openChangePasswordDialog();
      component.currentPassword = 'OldPassword1!';
      component.newPassword = 'NewPassword2@';
      component.confirmPassword = 'NewPassword2@';

      // Act
      component.submitChangePassword();
      fixture.detectChanges();
      const offlineBanner = fixture.nativeElement.querySelector(
        '[data-testid="offline-mode-banner"]',
      ) as HTMLElement;
      const syncBtn = fixture.nativeElement.querySelector(
        '[data-testid="offline-sync-btn"]',
      ) as HTMLButtonElement;
      const errBanner = fixture.nativeElement.querySelector(
        '[data-testid="change-password-error"]',
      ) as HTMLElement;

      // Assert
      expect(offlineBanner.textContent).toContain('Modo sin conexion activo');
      expect(syncBtn.disabled).toBeTrue();
      expect(errBanner.textContent).toContain('No se pudo actualizar la contrasena');
    });
  });

  describe('NeutralPathTests', () => {
    it('should toggle password visibility states and switch nav entries across user roles', () => {
      // Arrange
      component.openChangePasswordDialog();
      fixture.detectChanges();
      const currToggle = fixture.nativeElement.querySelector(
        '[data-testid="change-password-current-toggle"]',
      ) as HTMLButtonElement;
      const newToggle = fixture.nativeElement.querySelector(
        '[data-testid="change-password-new-toggle"]',
      ) as HTMLButtonElement;
      const confirmToggle = fixture.nativeElement.querySelector(
        '[data-testid="change-password-confirm-toggle"]',
      ) as HTMLButtonElement;

      // Act
      currToggle.click();
      newToggle.click();
      confirmToggle.click();
      roleSignal.set('CLIENTE');
      fixture.detectChanges();

      // Assert
      expect(currToggle.getAttribute('aria-pressed')).toBe('true');
      expect(newToggle.getAttribute('aria-pressed')).toBe('true');
      expect(confirmToggle.getAttribute('aria-pressed')).toBe('true');
      expect(component.roleLabel()).toBe('Cliente');
      expect(component.navEntries().map((item) => item.id)).toEqual([
        'account',
        'purchases',
        'payments',
      ]);
    });

    it('should open mobile more sheet and auto-sync queued purchases when connectivity recovers', () => {
      // Arrange
      const moreBtn = fixture.nativeElement.querySelector('[data-testid="nav-mobile-more"]') as HTMLButtonElement;
      const moreDialog = fixture.nativeElement.querySelector('[data-testid="mobile-more-sheet"]') as HTMLDialogElement;

      // Act
      moreBtn.click();
      fixture.detectChanges();
      const openedMore = moreDialog.open;
      component.closeMoreSheet();
      fixture.detectChanges();

      connectivity.reportNetworkState(false);
      fixture.detectChanges();
      offlineQueue.enqueuePurchase({
        userId: 'user-store-1',
        storeId: 'store-3',
        clientName: 'Carlos',
        totalAmount: 18,
        currency: 'PEN',
        payload: {
          clientId: 'cli-1',
          modality: 'PAGO_UNICO',
          installments: 1,
          items: [{ productId: 'prod-1', quantity: 1 }],
        },
      });
      connectivity.reportNetworkState(true);
      fixture.detectChanges();

      const syncReq = httpMock.expectOne(`${environment.apiUrl}/store/purchases`);
      syncReq.flush({ id: 'pur-auto' });

      // Assert
      expect(openedMore).toBeTrue();
      expect(moreDialog.open).toBeFalse();
      expect(offlineQueue.totalCount()).toBe(0);
    });

    it('should handle native dialog close events, pointer backdrop callbacks, and ADMIN_SISTEMA navigation', () => {
      // Arrange
      roleSignal.set('ADMIN_SISTEMA');
      component.moreSheetOpen.set(true);
      component.openChangePasswordDialog();
      fixture.detectChanges();

      // Act
      component.onMorePointerDown(new PointerEvent('pointerdown'));
      component.onMorePointerUp(new PointerEvent('pointerup'));
      component.onPwdPointerDown(new PointerEvent('pointerdown'));
      component.onPwdPointerUp(new PointerEvent('pointerup'));
      component.onMoreSheetNativeClose();
      component.onChangePwdNativeClose();
      fixture.detectChanges();

      // Assert
      expect(component.moreSheetOpen()).toBeFalse();
      expect(component.changePwdOpen()).toBeFalse();
      expect(component.roleLabel()).toBe('Administrador del sistema');
      expect(component.navEntries().map((entry) => entry.id)).toEqual([
        'stores',
        'users',
        'requests',
        'rate-caps',
        'audit',
      ]);
    });
  });
});
