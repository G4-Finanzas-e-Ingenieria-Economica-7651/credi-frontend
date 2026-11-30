/**
 * Unit test suite for LoginPageComponent.
 * Verifies login flow, login-public-onboarding card with Afiliar mi tienda link,
 * track-request-dialog for AFI- and SOL- codes, recover-modal trackingCode/supportChannel/slaHours, and error paths.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { LoginProfileKey, UserProfile, UserRole } from '../../core/models/domain.models';
import {
  PublicAccountRequestStatus,
  RecoverPasswordTrackingResponse,
  StoreAffiliationStatusResponse,
} from '../../core/models/lifecycle.models';
import { LoginPageComponent } from './login-page.component';

describe('LoginPageComponent', () => {
  let fixture: ComponentFixture<LoginPageComponent>;
  let component: LoginPageComponent;
  let authSpy: jasmine.SpyObj<AuthService>;
  let httpMock: HttpTestingController;
  let router: Router;
  let queryParamsSubject: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const storeProfile: UserProfile = {
    id: 'usr-store-1',
    role: 'ADMIN_NEGOCIO',
    storeId: 'store-3',
    storeName: 'Bodega Don Jose',
    clientId: null,
    clientCode: null,
    email: 'admin@donjose.pe',
    fullName: 'Don Jose',
  };

  const recoveryResponse: RecoverPasswordTrackingResponse = {
    message: 'Solicitud de recuperacion registrada.',
    supportNote: 'Un administrador verificara tu identidad.',
    trackingCode: 'SOL-2026-0105',
    supportChannel: 'Mesa de ayuda Credi (WhatsApp)',
    slaHours: 12,
  };

  const afiStatus: StoreAffiliationStatusResponse = {
    id: 'aff-1',
    trackingCode: 'AFI-2026-0011',
    commercialName: 'Bodega El Sol',
    legalName: 'Inversiones El Sol S.A.C.',
    ruc: '20601234567',
    ownerFullName: 'Rosa Quispe',
    ownerEmail: 'rosa@elsol.pe',
    status: 'PENDIENTE_REVISION',
    verified: true,
    resolutionNote: 'En cola de revision',
    slaHours: 24,
    createdAt: '2026-11-28T10:00:00Z',
    resolvedAt: null,
  };

  const solStatus: PublicAccountRequestStatus = {
    trackingCode: 'SOL-2026-0105',
    type: 'RECUPERACION_CLAVE',
    status: 'ATENDIDA',
    supportChannel: 'Mesa de ayuda Credi (WhatsApp)',
    slaHours: 12,
    resolutionNote: 'Clave temporal entregada.',
    createdAt: '2026-11-28T10:05:00Z',
    resolvedAt: '2026-11-28T11:30:00Z',
  };

  beforeEach(async () => {
    authSpy = jasmine.createSpyObj<AuthService>('AuthService', [
      'login',
      'requestPasswordRecovery',
      'getDefaultRouteForRole',
      'toLoginProfileKey',
    ]);
    authSpy.toLoginProfileKey.and.callFake((role: UserRole): LoginProfileKey => {
      if (role === 'ADMIN_NEGOCIO') {
        return 'TIENDA';
      }
      if (role === 'CLIENTE') {
        return 'CLIENTE';
      }
      return 'ADMIN';
    });
    authSpy.getDefaultRouteForRole.and.callFake((role: UserRole): string => {
      if (role === 'ADMIN_SISTEMA') {
        return '/admin/stores';
      }
      if (role === 'CLIENTE') {
        return '/client/account';
      }
      return '/store/clients';
    });
    authSpy.login.and.returnValue(of(storeProfile));
    authSpy.requestPasswordRecovery.and.returnValue(of(recoveryResponse));
    queryParamsSubject = new BehaviorSubject(convertToParamMap({}));

    await TestBed.configureTestingModule({
      imports: [LoginPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: authSpy },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamsSubject.asObservable() },
        },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(LoginPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    component.recoverModalOpen.set(false);
    component.trackDialogOpen.set(false);
    component.helpModalOpen.set(false);
    fixture.detectChanges();
    fixture.destroy();
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should authenticate valid credentials via AuthService and navigate to role landing route', () => {
      // Arrange
      component.selectProfile('ADMIN_NEGOCIO');
      component.loginForm.setValue({
        identifier: '  admin@donjose.pe  ',
        password: 'TiendaDonJose2026!',
        rememberMe: true,
      });

      // Act
      component.submitLogin();

      // Assert
      expect(authSpy.login).toHaveBeenCalledOnceWith({
        profile: 'TIENDA',
        identifier: 'admin@donjose.pe',
        password: 'TiendaDonJose2026!',
        rememberMe: true,
      });
      expect(router.navigate).toHaveBeenCalledWith(['/store/clients']);
      expect(component.isSubmitting()).toBeFalse();
    });

    it('should redirect to /cambiar-clave when login returns mustChangePassword true and accept non-policy passwords', () => {
      // Arrange
      authSpy.login.and.returnValue(of({ ...storeProfile, mustChangePassword: true }));
      component.loginForm.setValue({
        identifier: 'admin@donjose.pe',
        password: 'simple',
        rememberMe: false,
      });

      // Act
      const validWithoutPolicy = component.loginForm.valid;
      component.submitLogin();

      // Assert
      expect(validWithoutPolicy).toBeTrue();
      expect(authSpy.login).toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/cambiar-clave']);
    });

    it('should display session expired alert banner for ?reason=session_expired and OTP link in trackDialog', () => {
      // Arrange
      queryParamsSubject.next(convertToParamMap({ reason: 'session_expired' }));
      fixture.detectChanges();

      const expiredBanner = fixture.nativeElement.querySelector(
        '[data-testid="login-session-expired-banner"]',
      ) as HTMLElement;

      // Act
      component.openTrackRequestDialog('AFI-2026-0099');
      httpMock
        .expectOne(`${environment.apiUrl}/public/affiliations/AFI-2026-0099`)
        .flush({ ...afiStatus, trackingCode: 'AFI-2026-0099', status: 'PENDIENTE_VERIFICACION', verified: false });
      fixture.detectChanges();

      const otpLink = fixture.nativeElement.querySelector(
        '[data-testid="track-complete-otp-btn"]',
      ) as HTMLAnchorElement;

      // Assert
      expect(expiredBanner.getAttribute('role')).toBe('alert');
      expect(expiredBanner.textContent).toContain('expiró');
      expect(otpLink).not.toBeNull();
      expect(otpLink.textContent).toContain('Completar verificación OTP');
    });

    it('should render login-public-onboarding card with Afiliar mi tienda link and track AFI- and SOL- requests', () => {
      // Arrange
      const onboardingCard = fixture.nativeElement.querySelector(
        '[data-testid="login-public-onboarding"]',
      ) as HTMLElement;
      const affiliateLink = fixture.nativeElement.querySelector(
        '[data-testid="login-affiliate-store-link"]',
      ) as HTMLAnchorElement;
      const trackBtn = fixture.nativeElement.querySelector(
        '[data-testid="login-track-request-btn"]',
      ) as HTMLButtonElement;

      // Act
      trackBtn.click();
      fixture.detectChanges();
      const trackDialog = fixture.nativeElement.querySelector(
        '[data-testid="track-request-dialog"]',
      ) as HTMLDialogElement;
      const openedTrack = trackDialog.open;

      component.trackForm.controls.code.setValue('  afi-2026-0011  ');
      component.submitTrackRequest();
      const afiReq = httpMock.expectOne(`${environment.apiUrl}/public/affiliations/AFI-2026-0011`);
      afiReq.flush(afiStatus);
      fixture.detectChanges();
      const afiResultText = (
        fixture.nativeElement.querySelector('[data-testid="track-request-result"]') as HTMLElement
      ).textContent;

      component.trackForm.controls.code.setValue('sol-2026-0105');
      component.submitTrackRequest();
      const solReq = httpMock.expectOne(
        `${environment.apiUrl}/public/account-requests/SOL-2026-0105`,
      );
      solReq.flush(solStatus);
      fixture.detectChanges();
      const solResultText = (
        fixture.nativeElement.querySelector('[data-testid="track-request-result"]') as HTMLElement
      ).textContent;

      // Assert
      expect(onboardingCard).not.toBeNull();
      expect(affiliateLink.textContent).toContain('Afiliar mi tienda');
      expect(affiliateLink.getAttribute('href')).toBe('/afiliar-tienda');
      expect(openedTrack).toBeTrue();
      expect(afiResultText).toContain('Bodega El Sol');
      expect(afiResultText).toContain('En cola de revision');
      expect(solResultText).toContain('SOL-2026-0105');
      expect(solResultText).toContain('Clave temporal entregada.');
    });

    it('should open recover-modal showing trackingCode, supportChannel, and slaHours and inspect SOL status', () => {
      // Arrange
      component.loginForm.controls.identifier.setValue('  carlos.ramos ');
      const forgotBtn = fixture.nativeElement.querySelector(
        '[data-testid="login-forgot-password-btn"]',
      ) as HTMLButtonElement;

      // Act
      forgotBtn.click();
      fixture.detectChanges();
      const recoverModal = fixture.nativeElement.querySelector(
        '[data-testid="recover-modal"]',
      ) as HTMLDialogElement;
      const recoverOpened = recoverModal.open;
      const prefilledIdentifier = component.recoverForm.controls.identifier.value;

      component.submitRecovery();
      fixture.detectChanges();

      const trackingCodeText = (
        fixture.nativeElement.querySelector('[data-testid="recover-tracking-code"]') as HTMLElement
      ).textContent?.trim();
      const supportChannelText = (
        fixture.nativeElement.querySelector(
          '[data-testid="recover-support-channel"]',
        ) as HTMLElement
      ).textContent;
      const successBannerText = (
        fixture.nativeElement.querySelector(
          '[data-testid="recover-success-banner"]',
        ) as HTMLElement
      ).textContent;

      const inspectBtn = fixture.nativeElement.querySelector(
        '[data-testid="recover-inspect-status-btn"]',
      ) as HTMLButtonElement;
      inspectBtn.click();
      fixture.detectChanges();

      const solReq = httpMock.expectOne(
        `${environment.apiUrl}/public/account-requests/SOL-2026-0105`,
      );
      solReq.flush(solStatus);
      fixture.detectChanges();

      // Assert
      expect(recoverOpened).toBeTrue();
      expect(prefilledIdentifier).toBe('carlos.ramos');
      expect(authSpy.requestPasswordRecovery).toHaveBeenCalledOnceWith({
        identifier: 'carlos.ramos',
      });
      expect(trackingCodeText).toBe('SOL-2026-0105');
      expect(supportChannelText).toContain('Mesa de ayuda Credi (WhatsApp)');
      expect(successBannerText).toContain('12 h');
      expect(component.recoverModalOpen()).toBeFalse();
      expect(component.trackDialogOpen()).toBeTrue();
      expect(component.trackedAccountRequest()?.trackingCode).toBe('SOL-2026-0105');
    });
  });

  describe('BadPathTests', () => {
    it('should show field errors on invalid login submit and error banner on AuthService.login failure', () => {
      // Arrange
      authSpy.login.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              error: { message: 'Acceso denegado' },
              status: 401,
              statusText: 'Unauthorized',
            }),
        ),
      );

      // Act
      component.submitLogin();
      fixture.detectChanges();
      const identifierErr = fixture.nativeElement.querySelector(
        '[data-testid="login-identifier-error"]',
      ) as HTMLElement;
      const passwordErr = fixture.nativeElement.querySelector(
        '[data-testid="login-password-error"]',
      ) as HTMLElement;

      component.loginForm.setValue({
        identifier: 'maria.mendoza',
        password: 'ValidPassword1!',
        rememberMe: false,
      });
      component.submitLogin();
      fixture.detectChanges();
      const errorBanner = fixture.nativeElement.querySelector(
        '[data-testid="login-error-banner"]',
      ) as HTMLElement;

      // Assert
      expect(identifierErr.getAttribute('role')).toBe('alert');
      expect(passwordErr.getAttribute('role')).toBe('alert');
      expect(passwordErr.textContent).toContain('Ingresa tu contraseña.');
      expect(
        (fixture.nativeElement.querySelector('#login-identifier') as HTMLInputElement).getAttribute(
          'aria-invalid',
        ),
      ).toBe('false');
      expect(authSpy.login).toHaveBeenCalledTimes(1);
      expect(errorBanner.textContent).toContain('Acceso denegado');
      expect(component.isSubmitting()).toBeFalse();
    });

    it('should set aria-invalid, aria-describedby, and focus first invalid control on empty submit', () => {
      // Arrange
      const identifierInput = fixture.nativeElement.querySelector(
        '#login-identifier',
      ) as HTMLInputElement;
      const passwordInput = fixture.nativeElement.querySelector(
        '#login-password',
      ) as HTMLInputElement;

      // Act
      component.submitLogin();
      fixture.detectChanges();

      // Assert
      expect(document.activeElement).toBe(identifierInput);
      expect(identifierInput.getAttribute('aria-invalid')).toBe('true');
      expect(identifierInput.getAttribute('aria-describedby')).toContain('login-identifier-error');
      expect(passwordInput.getAttribute('aria-invalid')).toBe('true');
      expect(passwordInput.getAttribute('aria-describedby')).toContain('login-password-error');
    });

    it('should show errors in recover-modal and track-request-dialog for empty inputs and API failures', () => {
      // Arrange
      authSpy.requestPasswordRecovery.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              error: { message: 'Servicio no disponible' },
              status: 503,
              statusText: 'Service Unavailable',
            }),
        ),
      );

      // Act
      component.openRecoverModal();
      component.recoverForm.controls.identifier.setValue('');
      component.submitRecovery();
      fixture.detectChanges();
      const emptyRecoverErr = (
        fixture.nativeElement.querySelector('[data-testid="recover-error-banner"]') as HTMLElement
      ).textContent;

      component.recoverForm.controls.identifier.setValue('maria.mendoza');
      component.submitRecovery();
      fixture.detectChanges();
      const apiRecoverErr = (
        fixture.nativeElement.querySelector('[data-testid="recover-error-banner"]') as HTMLElement
      ).textContent;

      component.openTrackRequestDialog();
      component.submitTrackRequest();
      fixture.detectChanges();
      const emptyTrackErr = (
        fixture.nativeElement.querySelector('[data-testid="track-request-error"]') as HTMLElement
      ).textContent;

      component.trackForm.controls.code.setValue('AFI-404');
      component.submitTrackRequest();
      httpMock
        .expectOne(`${environment.apiUrl}/public/affiliations/AFI-404`)
        .flush({ message: 'Codigo AFI no encontrado' }, { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();
      const afiTrackErr = (
        fixture.nativeElement.querySelector('[data-testid="track-request-error"]') as HTMLElement
      ).textContent;

      component.trackForm.controls.code.setValue('SOL-404');
      component.submitTrackRequest();
      httpMock
        .expectOne(`${environment.apiUrl}/public/account-requests/SOL-404`)
        .flush({ message: 'Codigo SOL no encontrado' }, { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();
      const solTrackErr = (
        fixture.nativeElement.querySelector('[data-testid="track-request-error"]') as HTMLElement
      ).textContent;

      // Assert
      expect(emptyRecoverErr).toContain('Ingresa tu usuario o correo');
      expect(apiRecoverErr).toContain('Servicio no disponible');
      expect(emptyTrackErr).toContain('Ingresa un código de seguimiento');
      expect(afiTrackErr).toContain('Codigo AFI no encontrado');
      expect(solTrackErr).toContain('Codigo SOL no encontrado');
    });
  });

  describe('NeutralPathTests', () => {
    it('should switch profile placeholders, toggle password visibility, apply demo account, and open help modal', () => {
      // Arrange
      const pwdToggle = fixture.nativeElement.querySelector(
        '[data-testid="login-toggle-password-btn"]',
      ) as HTMLButtonElement;
      const demoToggle = fixture.nativeElement.querySelector(
        '[data-testid="login-demo-toggle"]',
      ) as HTMLButtonElement;

      // Act
      component.selectProfile('ADMIN_NEGOCIO');
      const storePlaceholder = component.identifierPlaceholder();
      component.selectProfile('CLIENTE');
      const clientPlaceholder = component.identifierPlaceholder();
      component.selectProfile('ADMIN_SISTEMA');
      const adminPlaceholder = component.identifierPlaceholder();

      pwdToggle.click();
      demoToggle.click();
      fixture.detectChanges();
      const demoPresetBtn = fixture.nativeElement.querySelector(
        '[data-testid="demo-fill-maria.mendoza"]',
      ) as HTMLButtonElement;
      demoPresetBtn.click();
      component.helpModalOpen.set(true);
      fixture.detectChanges();

      // Assert
      expect(storePlaceholder).toBe('juan.perez@bodega.pe');
      expect(clientPlaceholder).toBe('maria.mendoza');
      expect(adminPlaceholder).toBe('admin@credi.pe');
      expect(component.showPassword()).toBeTrue();
      expect(component.selectedProfile()).toBe('CLIENTE');
      expect(component.loginForm.controls.identifier.value).toBe('maria.mendoza');
      expect(component.helpModalOpen()).toBeTrue();
    });

    it('should handle native dialog close events, pointer backdrop callbacks, and formatDateTime', () => {
      // Arrange
      component.openRecoverModal();
      component.openTrackRequestDialog();
      fixture.detectChanges();

      const recoverDialog = fixture.nativeElement.querySelector(
        '[data-testid="recover-modal"]',
      ) as HTMLDialogElement;
      const trackDialog = fixture.nativeElement.querySelector(
        '[data-testid="track-request-dialog"]',
      ) as HTMLDialogElement;
      spyOn(recoverDialog, 'getBoundingClientRect').and.returnValue(new DOMRect(50, 50, 300, 300));
      spyOn(trackDialog, 'getBoundingClientRect').and.returnValue(new DOMRect(50, 50, 300, 300));

      // Act
      component.onRecoverPointerDown(new PointerEvent('pointerdown', { clientX: 5, clientY: 5 }));
      component.onRecoverPointerUp(new PointerEvent('pointerup', { clientX: 5, clientY: 5 }));
      const recoverClosedByBackdrop = !component.recoverModalOpen();

      component.onTrackPointerDown(new PointerEvent('pointerdown', { clientX: 5, clientY: 5 }));
      component.onTrackPointerUp(new PointerEvent('pointerup', { clientX: 5, clientY: 5 }));
      const trackClosedByBackdrop = !component.trackDialogOpen();

      component.recoverModalOpen.set(true);
      component.trackDialogOpen.set(true);
      component.onRecoverNativeClose();
      component.onTrackNativeClose();

      const formatted = component.formatDateTime('2026-11-28T10:00:00Z');
      const expectedBackdropClosed = !('closedBy' in HTMLDialogElement.prototype);

      // Assert
      expect(recoverClosedByBackdrop).toBe(expectedBackdropClosed);
      expect(trackClosedByBackdrop).toBe(expectedBackdropClosed);
      expect(component.recoverModalOpen()).toBeFalse();
      expect(component.trackDialogOpen()).toBeFalse();
      expect(formatted.length).toBeGreaterThan(0);
    });
  });
});
