/**
 * Unit test suite for ProfileAccountModalComponent.
 * Verifies GET /api/account/me loading, PUT profile updates, Ley N. 29733 retention notice,
 * pending obligations display, !canRequestClosure guard, and SOL- deactivation submission.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import {
  AccountProfileResponse,
  DeactivationRequestResponse,
} from '../../../core/models/lifecycle.models';
import { ProfileAccountModalComponent } from './profile-account-modal.component';

describe('ProfileAccountModalComponent', () => {
  let fixture: ComponentFixture<ProfileAccountModalComponent>;
  let component: ProfileAccountModalComponent;
  let httpMock: HttpTestingController;

  const baseProfile: AccountProfileResponse = {
    userId: 'user-1',
    role: 'CLIENTE',
    identifier: 'carlos.ramos',
    fullName: 'Carlos Ramos',
    email: 'carlos@credi.pe',
    phone: '987654321',
    address: 'Av. Los Olivos 120',
    storeName: 'Bodega Don Jose',
    documentNumber: '44556677',
    pendingObligationsAmount: 0,
    currency: 'PEN',
    canRequestClosure: true,
    blockingReason: null,
    activeClosureTrackingCode: null,
    dataRetentionNotice:
      'Ley N. 29733: tus comprobantes y movimientos se conservan segun el plazo regulatorio vigente.',
  };

  function openAndFlushProfile(profile: AccountProfileResponse = baseProfile): void {
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
    const req = httpMock.expectOne(`${environment.apiUrl}/account/me`);
    req.flush(profile);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileAccountModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProfileAccountModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', false);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.componentRef.setInput('isOpen', false);
    fixture.detectChanges();
    fixture.destroy();
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should load GET /api/account/me on open, focus #profile-fullname when ready, and display notice', async () => {
      // Arrange
      let requestedMethod = '';

      // Act
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();
      const req = httpMock.expectOne(`${environment.apiUrl}/account/me`);
      requestedMethod = req.request.method;
      req.flush(baseProfile);
      fixture.detectChanges();
      await Promise.resolve();

      const dialog = fixture.nativeElement.querySelector(
        '[data-testid="profile-account-dialog"]',
      ) as HTMLDialogElement;
      const fullNameInput = fixture.nativeElement.querySelector(
        '#profile-fullname',
      ) as HTMLInputElement;
      const obligationsEl = fixture.nativeElement.querySelector(
        '[data-testid="profile-pending-obligations"]',
      ) as HTMLElement;
      const retentionEl = fixture.nativeElement.querySelector(
        '[data-testid="profile-retention-notice"]',
      ) as HTMLElement;

      // Assert
      expect(requestedMethod).toBe('GET');
      expect(dialog.open).toBeTrue();
      expect(document.activeElement).toBe(fullNameInput);
      expect(obligationsEl.textContent).toContain('0.00');
      expect(retentionEl.textContent).toContain('Ley N. 29733');
      expect(component.profileForm.controls.fullName.value).toBe('Carlos Ramos');
    });

    it('should update contact fields via PUT /api/account/me with trimmed values', () => {
      // Arrange
      openAndFlushProfile();
      component.profileForm.setValue({
        fullName: '  Carlos A. Ramos  ',
        phone: '  999888777  ',
        address: '  Jr. Las Flores 450  ',
      });
      const updatedProfile: AccountProfileResponse = {
        ...baseProfile,
        fullName: 'Carlos A. Ramos',
        phone: '999888777',
        address: 'Jr. Las Flores 450',
      };
      let putMethod = '';
      let putBody: unknown = undefined;

      // Act
      component.saveProfile();
      const putReq = httpMock.expectOne(`${environment.apiUrl}/account/me`);
      putMethod = putReq.request.method;
      putBody = putReq.request.body;
      putReq.flush(updatedProfile);
      fixture.detectChanges();

      const successBanner = fixture.nativeElement.querySelector(
        '[data-testid="profile-save-success"]',
      ) as HTMLElement;

      // Assert
      expect(putMethod).toBe('PUT');
      expect(putBody).toEqual({
        fullName: 'Carlos A. Ramos',
        phone: '999888777',
        address: 'Jr. Las Flores 450',
      });
      expect(component.profile()?.fullName).toBe('Carlos A. Ramos');
      expect(successBanner.textContent).toContain('actualizados correctamente');
    });

    it('should submit debt-free account deactivation and render SOL- tracking code banner', () => {
      // Arrange
      openAndFlushProfile();
      component.closureForm.controls.reason.setValue('  Cierre voluntario de cuenta  ');
      const deactivationRes: DeactivationRequestResponse = {
        trackingCode: 'SOL-2026-0042',
        status: 'PENDIENTE',
        slaHours: 48,
        message: 'Solicitud de baja registrada correctamente.',
      };
      let postMethod = '';
      let postBody: unknown = undefined;

      // Act
      component.submitClosure();
      const postReq = httpMock.expectOne(`${environment.apiUrl}/account/me/deactivation-request`);
      postMethod = postReq.request.method;
      postBody = postReq.request.body;
      postReq.flush(deactivationRes);
      fixture.detectChanges();

      const successBanner = fixture.nativeElement.querySelector(
        '[data-testid="profile-closure-success-banner"]',
      ) as HTMLElement;
      const trackingCodeEl = fixture.nativeElement.querySelector(
        '[data-testid="profile-closure-tracking-code"]',
      ) as HTMLElement;

      // Assert
      expect(postMethod).toBe('POST');
      expect(postBody).toEqual({ reason: 'Cierre voluntario de cuenta' });
      expect(successBanner.textContent).toContain('48 h');
      expect(trackingCodeEl.textContent?.trim()).toBe('SOL-2026-0042');
    });
  });

  describe('BadPathTests', () => {
    it('should render profile-closure-blocked-banner and disable closure button when !canRequestClosure', () => {
      // Arrange
      const indebtedProfile: AccountProfileResponse = {
        ...baseProfile,
        pendingObligationsAmount: 142.85,
        canRequestClosure: false,
        blockingReason: 'Tienes S/ 142.85 en obligaciones pendientes de pago.',
      };

      // Act
      openAndFlushProfile(indebtedProfile);
      const blockedBanner = fixture.nativeElement.querySelector(
        '[data-testid="profile-closure-blocked-banner"]',
      ) as HTMLElement;
      const submitBtn = fixture.nativeElement.querySelector(
        '[data-testid="profile-closure-submit-btn"]',
      ) as HTMLButtonElement;
      const obligationsEl = fixture.nativeElement.querySelector(
        '[data-testid="profile-pending-obligations"]',
      ) as HTMLElement;

      // Assert
      expect(blockedBanner).not.toBeNull();
      expect(blockedBanner.textContent).toContain('142.85');
      expect(submitBtn.disabled).toBeTrue();
      expect(obligationsEl.textContent).toContain('142.85');
    });

    it('should validate invalid profile form, set aria-invalid, and focus first invalid input', fakeAsync(() => {
      // Arrange
      openAndFlushProfile();
      component.profileForm.setValue({
        fullName: '',
        phone: '123',
        address: '',
      });

      // Act
      component.saveProfile();
      fixture.detectChanges();
      tick();

      const fullNameInput = fixture.nativeElement.querySelector(
        '[data-testid="profile-fullname-input"]',
      ) as HTMLInputElement;
      const phoneInput = fixture.nativeElement.querySelector(
        '[data-testid="profile-phone-input"]',
      ) as HTMLInputElement;
      const saveErrorEl = fixture.nativeElement.querySelector(
        '[data-testid="profile-save-error"]',
      ) as HTMLElement;

      // Assert
      expect(saveErrorEl.textContent).toContain('Completa los campos obligatorios');
      expect(fullNameInput.getAttribute('aria-invalid')).toBe('true');
      expect(phoneInput.getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(fullNameInput);
      httpMock.expectNone(`${environment.apiUrl}/account/me`);
    }));

    it('should display error state on GET failure, saveError on PUT failure, and closureError on empty or failed deactivation', () => {
      // Arrange
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      // Act
      const getFailReq = httpMock.expectOne(`${environment.apiUrl}/account/me`);
      getFailReq.flush({ message: 'Error del servidor' }, { status: 500, statusText: 'Error' });
      fixture.detectChanges();
      const loadFailedState = component.loadState();

      component.loadProfile();
      const retryReq = httpMock.expectOne(`${environment.apiUrl}/account/me`);
      retryReq.flush(baseProfile);
      fixture.detectChanges();

      component.saveProfile();
      const putFailReq = httpMock.expectOne(`${environment.apiUrl}/account/me`);
      putFailReq.flush(
        { message: 'Telefono no valido' },
        { status: 400, statusText: 'Bad Request' },
      );
      fixture.detectChanges();

      component.closureForm.controls.reason.setValue('');
      component.submitClosure();
      fixture.detectChanges();
      const reasonInput = fixture.nativeElement.querySelector(
        '[data-testid="profile-closure-reason-input"]',
      ) as HTMLInputElement;
      const emptyReasonInvalid = reasonInput.getAttribute('aria-invalid');

      component.closureForm.controls.reason.setValue('Solicitud valida');
      component.submitClosure();
      const closureFailReq = httpMock.expectOne(
        `${environment.apiUrl}/account/me/deactivation-request`,
      );
      closureFailReq.flush(
        { message: 'Existen cuotas vigentes' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
      fixture.detectChanges();

      const saveErrBanner = fixture.nativeElement.querySelector(
        '[data-testid="profile-save-error"]',
      ) as HTMLElement;
      const closureErrBanner = fixture.nativeElement.querySelector(
        '[data-testid="profile-closure-error"]',
      ) as HTMLElement;

      // Assert
      expect(loadFailedState).toBe('error');
      expect(component.loadState()).toBe('ready');
      expect(saveErrBanner.textContent).toContain('Telefono no valido');
      expect(emptyReasonInvalid).toBe('true');
      expect(closureErrBanner.textContent).toContain('Existen cuotas vigentes');
    });
  });

  describe('NeutralPathTests', () => {
    it('should render active closure banner when activeClosureTrackingCode exists and fallback blocking reason when null', () => {
      // Arrange
      const activeClosureProfile: AccountProfileResponse = {
        ...baseProfile,
        storeName: null,
        documentNumber: null,
        activeClosureTrackingCode: 'SOL-2026-0015',
      };

      // Act
      openAndFlushProfile(activeClosureProfile);
      const activeBanner = fixture.nativeElement.querySelector(
        '[data-testid="profile-closure-active-banner"]',
      ) as HTMLElement;

      component.profile.set({
        ...baseProfile,
        activeClosureTrackingCode: null,
        canRequestClosure: false,
        blockingReason: null,
      });
      fixture.detectChanges();
      const fallbackBlocked = fixture.nativeElement.querySelector(
        '[data-testid="profile-closure-blocked-banner"]',
      ) as HTMLElement;

      // Assert
      expect(activeBanner.textContent).toContain('SOL-2026-0015');
      expect(fallbackBlocked.textContent).toContain('No es posible solicitar la baja');
      expect(component.formatMoney(15)).toContain('15.00');
    });

    it('should emit closed on close(), onNativeClose() while open, and backdrop pointer events, and ignore concurrent submits', () => {
      // Arrange
      openAndFlushProfile();
      let closedCount = 0;
      component.closed.subscribe(() => {
        closedCount += 1;
      });
      const dialog = fixture.nativeElement.querySelector(
        '[data-testid="profile-account-dialog"]',
      ) as HTMLDialogElement;
      spyOn(dialog, 'getBoundingClientRect').and.returnValue(new DOMRect(100, 100, 300, 300));

      // Act
      component.saving.set(true);
      component.saveProfile();
      component.saving.set(false);

      component.closureSubmitting.set(true);
      component.submitClosure();
      component.closureSubmitting.set(false);

      component.close();
      component.onNativeClose();

      component.onPointerDown(new PointerEvent('pointerdown', { clientX: 10, clientY: 10 }));
      component.onPointerUp(new PointerEvent('pointerup', { clientX: 10, clientY: 10 }));

      fixture.componentRef.setInput('isOpen', false);
      fixture.detectChanges();
      component.onNativeClose();

      const expectedClosedCount = 'closedBy' in HTMLDialogElement.prototype ? 2 : 3;

      // Assert
      expect(closedCount).toBe(expectedClosedCount);
      httpMock.expectNone(`${environment.apiUrl}/account/me/deactivation-request`);
    });
  });
});
