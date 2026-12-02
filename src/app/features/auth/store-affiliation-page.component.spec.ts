/**
 * Unit test suite for StoreAffiliationPageComponent (/afiliar-tienda).
 * Verifies accessible sign-up validation (aria-invalid + focusFirstInvalidControl),
 * demo OTP banner and verification, AFI-... status lookup, and API error handling.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CreateStoreAffiliationResponse,
  StoreAffiliationStatusResponse,
} from '../../core/models/lifecycle.models';
import { StoreAffiliationPageComponent } from './store-affiliation-page.component';

describe('StoreAffiliationPageComponent', () => {
  let fixture: ComponentFixture<StoreAffiliationPageComponent>;
  let component: StoreAffiliationPageComponent;
  let httpMock: HttpTestingController;
  let queryParamsSubject: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const createdResponse: CreateStoreAffiliationResponse = {
    trackingCode: 'AFI-2026-0088',
    status: 'PENDIENTE_VERIFICACION',
    demoVerificationCode: '654321',
    message: 'Solicitud de afiliacion registrada.',
    slaHours: 24,
    createdAt: '2026-11-28T11:00:00Z',
  };

  const pendingVerificationStatus: StoreAffiliationStatusResponse = {
    id: 'aff-88',
    trackingCode: 'AFI-2026-0088',
    commercialName: 'Bodega El Sol',
    legalName: 'Inversiones El Sol S.A.C.',
    ruc: '20601234567',
    ownerFullName: 'Rosa Quispe',
    ownerEmail: 'rosa@elsol.pe',
    status: 'PENDIENTE_VERIFICACION',
    verified: false,
    resolutionNote: null,
    slaHours: 24,
    createdAt: '2026-11-28T11:00:00Z',
    resolvedAt: null,
  };

  const verifiedStatus: StoreAffiliationStatusResponse = {
    ...pendingVerificationStatus,
    status: 'PENDIENTE_REVISION',
    verified: true,
  };

  function fillValidAffiliationForm(): void {
    component.affiliationForm.setValue({
      ruc: '20601234567',
      legalName: ' Inversiones El Sol S.A.C. ',
      commercialName: ' Bodega El Sol ',
      category: 'Bodega',
      address: ' Av. Los Alamos 245 ',
      ownerFullName: ' Rosa Quispe ',
      ownerDni: '41234567',
      phone: ' +51 987 654 321 ',
      ownerEmail: 'ROSA@ELSOL.PE',
    });
  }

  beforeEach(async () => {
    queryParamsSubject = new BehaviorSubject(convertToParamMap({}));

    await TestBed.configureTestingModule({
      imports: [StoreAffiliationPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamsSubject.asObservable() },
        },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StoreAffiliationPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should render intro card, submit affiliation, display demoVerificationCode banner, and verify OTP', () => {
      // Arrange
      fillValidAffiliationForm();
      let postBody: unknown = undefined;
      let verifyBody: unknown = undefined;

      // Act
      component.submitAffiliation();
      const postReq = httpMock.expectOne(`${environment.apiUrl}/public/affiliations`);
      postBody = postReq.request.body;
      postReq.flush(createdResponse);

      const initialTrackReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0088`,
      );
      initialTrackReq.flush(pendingVerificationStatus);
      fixture.detectChanges();

      const demoBanner = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-demo-otp-banner"]',
      ) as HTMLElement;
      const demoCodeEl = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-demo-otp-code"]',
      ) as HTMLElement;
      const fillBtn = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-fill-demo-otp-btn"]',
      ) as HTMLButtonElement;

      fillBtn.click();
      fixture.detectChanges();
      const filledCode = component.verifyForm.controls.code.value;

      component.submitVerification();
      const verifyReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0088/verify`,
      );
      verifyBody = verifyReq.request.body;
      verifyReq.flush(verifiedStatus);
      fixture.detectChanges();

      const verifiedBanner = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-verified-banner"]',
      ) as HTMLElement;
      const backLink = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-back-login-link"]',
      ) as HTMLAnchorElement;

      // Assert
      expect(backLink.getAttribute('href')).toBe('/login');
      expect(postBody).toEqual({
        ruc: '20601234567',
        legalName: 'Inversiones El Sol S.A.C.',
        commercialName: 'Bodega El Sol',
        category: 'Bodega',
        address: 'Av. Los Alamos 245',
        phone: '+51 987 654 321',
        ownerFullName: 'Rosa Quispe',
        ownerDni: '41234567',
        ownerEmail: 'rosa@elsol.pe',
      });
      expect(demoBanner).not.toBeNull();
      expect(demoCodeEl.textContent?.trim()).toBe('654321');
      expect(filledCode).toBe('654321');
      expect(verifyBody).toEqual({ code: '654321' });
      expect(verifiedBanner.textContent).toContain('AFI-2026-0088');
      expect(verifiedBanner.textContent).toContain('En revisión');
    });

    it('should look up AFI-... affiliation status with normalized uppercase code and display resolution note', () => {
      // Arrange
      const approvedStatus: StoreAffiliationStatusResponse = {
        ...verifiedStatus,
        status: 'APROBADA',
        resolutionNote: 'Comercio activado correctamente.',
        resolvedAt: '2026-11-28T13:00:00Z',
      };
      component.trackForm.controls.trackingCode.setValue('  afi-2026-0088  ');
      let getMethod = '';

      // Act
      component.lookupAffiliation();
      const getReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0088`,
      );
      getMethod = getReq.request.method;
      getReq.flush(approvedStatus);
      fixture.detectChanges();

      const resultCard = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-track-result"]',
      ) as HTMLElement;
      const statusBadge = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-track-status-badge"]',
      ) as HTMLElement;

      // Assert
      expect(getMethod).toBe('GET');
      expect(resultCard.textContent).toContain('Bodega El Sol');
      expect(resultCard.textContent).toContain('Comercio activado correctamente.');
      expect(statusBadge.textContent?.trim()).toBe('Aprobada');
    });

    it('should auto-lookup ?code=AFI-... query param and support OTP resend and verify inside lookup card', () => {
      // Arrange
      queryParamsSubject.next(convertToParamMap({ code: 'afi-2026-0088' }));
      const initReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0088`,
      );
      initReq.flush(pendingVerificationStatus);
      fixture.detectChanges();

      const resendBtn = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-lookup-resend-btn"]',
      ) as HTMLButtonElement;

      // Act
      resendBtn.click();
      const resendReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0088/resend-code`,
      );
      expect(resendReq.request.method).toBe('POST');
      resendReq.flush({
        ...pendingVerificationStatus,
        demoVerificationCode: '778899',
        message: 'Nuevo código enviado.',
      });
      fixture.detectChanges();

      const fillBtn = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-lookup-fill-otp-btn"]',
      ) as HTMLButtonElement;
      fillBtn.click();
      fixture.detectChanges();

      component.submitLookupVerification();
      const verifyReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0088/verify`,
      );
      expect(verifyReq.request.body).toEqual({ code: '778899' });
      verifyReq.flush(verifiedStatus);
      fixture.detectChanges();

      // Assert
      expect(component.trackedAffiliation()?.status).toBe('PENDIENTE_REVISION');
      expect(
        fixture.nativeElement.querySelector('[data-testid="affiliation-lookup-otp-box"]'),
      ).toBeNull();
    });
  });

  describe('BadPathTests', () => {
    it('should show inline validation errors, set aria-invalid, and focusFirstInvalidControl on invalid submit', fakeAsync(() => {
      // Arrange
      component.affiliationForm.patchValue({
        ruc: '123',
        legalName: '',
        ownerDni: 'abc',
        ownerEmail: 'not-an-email',
      });

      // Act
      component.affiliationForm.patchValue({
        ownerFullName: 'Rosa 123',
        phone: '+51 987 654 321sasd',
      });
      component.submitAffiliation();
      fixture.detectChanges();
      tick();

      const rucInput = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-ruc-input"]',
      ) as HTMLInputElement;
      const legalInput = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-legal-name-input"]',
      ) as HTMLInputElement;
      const ownerNameErr = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-owner-name-error"]',
      ) as HTMLElement;
      const phoneErr = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-phone-error"]',
      ) as HTMLElement;
      const formErrorEl = fixture.nativeElement.querySelector(
        '[data-testid="affiliation-form-error"]',
      ) as HTMLElement;

      // Assert
      expect(formErrorEl.textContent).toContain('Revisa los campos marcados');
      expect(rucInput.getAttribute('aria-invalid')).toBe('true');
      expect(legalInput.getAttribute('aria-invalid')).toBe('true');
      expect(ownerNameErr.textContent).toContain('solo letras');
      expect(phoneErr.textContent).toContain('celular peruano válido');
      expect(document.activeElement).toBe(rucInput);
      httpMock.expectNone(`${environment.apiUrl}/public/affiliations`);
    }));

    it('should surface API errors for affiliation submit, OTP format/verification, and empty/404 status lookup', () => {
      // Arrange
      fillValidAffiliationForm();

      // Act
      component.submitAffiliation();
      const postFailReq = httpMock.expectOne(`${environment.apiUrl}/public/affiliations`);
      postFailReq.flush(
        { message: 'El RUC ya se encuentra registrado.' },
        { status: 409, statusText: 'Conflict' },
      );
      fixture.detectChanges();
      const submitErrText = (
        fixture.nativeElement.querySelector(
          '[data-testid="affiliation-form-error"]',
        ) as HTMLElement
      ).textContent;

      component.createdAffiliation.set(createdResponse);
      fixture.detectChanges();

      component.verifyForm.controls.code.setValue('12');
      component.submitVerification();
      fixture.detectChanges();
      const invalidOtpErr = (
        fixture.nativeElement.querySelector(
          '[data-testid="affiliation-verify-error"]',
        ) as HTMLElement
      ).textContent;

      component.verifyForm.controls.code.setValue('999999');
      component.submitVerification();
      const verifyFailReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0088/verify`,
      );
      verifyFailReq.flush(
        { message: 'Codigo OTP expirado o incorrecto.' },
        { status: 400, statusText: 'Bad Request' },
      );
      fixture.detectChanges();
      const apiVerifyErr = (
        fixture.nativeElement.querySelector(
          '[data-testid="affiliation-verify-error"]',
        ) as HTMLElement
      ).textContent;

      component.trackForm.controls.trackingCode.setValue('   ');
      component.lookupAffiliation();
      fixture.detectChanges();
      const emptyTrackErr = (
        fixture.nativeElement.querySelector(
          '[data-testid="affiliation-track-error"]',
        ) as HTMLElement
      ).textContent;

      component.trackForm.controls.trackingCode.setValue('AFI-9999');
      component.lookupAffiliation();
      const trackFailReq = httpMock.expectOne(`${environment.apiUrl}/public/affiliations/AFI-9999`);
      trackFailReq.flush({ message: 'No encontrado.' }, { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();
      const apiTrackErr = (
        fixture.nativeElement.querySelector(
          '[data-testid="affiliation-track-error"]',
        ) as HTMLElement
      ).textContent;

      // Assert
      expect(submitErrText).toContain('El RUC ya se encuentra registrado.');
      expect(invalidOtpErr).toContain('6 dígitos');
      expect(apiVerifyErr).toContain('Codigo OTP expirado');
      expect(emptyTrackErr).toContain('Ingresa tu código de seguimiento');
      expect(apiTrackErr).toContain('No encontrado.');
    });
  });

  describe('NeutralPathTests', () => {
    it('should reset sign-up flow via startNewAffiliation and map all StoreAffiliationStatus labels', () => {
      // Arrange
      component.createdAffiliation.set(createdResponse);
      component.verifiedResult.set(verifiedStatus);
      component.affiliationForm.controls.commercialName.setValue('Tienda Temporal');
      fixture.detectChanges();

      // Act
      component.startNewAffiliation();
      fixture.detectChanges();

      const rejectedStatus: StoreAffiliationStatusResponse = {
        ...verifiedStatus,
        status: 'RECHAZADA',
        resolutionNote: 'Documentos ilegibles',
      };
      component.trackedAffiliation.set(rejectedStatus);
      fixture.detectChanges();

      const labels = [
        component.statusLabel('PENDIENTE_VERIFICACION'),
        component.statusLabel('PENDIENTE_REVISION'),
        component.statusLabel('APROBADA'),
        component.statusLabel('RECHAZADA'),
      ];
      const formattedDate = component.formatDateTime('2026-11-28T11:00:00Z');

      // Assert
      expect(component.createdAffiliation()).toBeNull();
      expect(component.verifiedResult()).toBeNull();
      expect(component.affiliationForm.controls.category.value).toBe('Bodega');
      expect(component.affiliationForm.controls.commercialName.value).toBe('');
      expect(labels).toEqual(['Pendiente verificación', 'En revisión', 'Aprobada', 'Rechazada']);
      expect(formattedDate.length).toBeGreaterThan(0);
    });

    it('should ignore duplicate submitAffiliation or submitVerification calls when busy or uninitialized', () => {
      // Arrange
      fillValidAffiliationForm();
      component.submitting.set(true);

      // Act
      component.submitAffiliation();
      component.submitting.set(false);

      component.createdAffiliation.set(null);
      component.submitVerification();

      component.createdAffiliation.set(createdResponse);
      component.verifying.set(true);
      component.submitVerification();
      component.verifying.set(false);

      // Assert
      httpMock.expectNone(`${environment.apiUrl}/public/affiliations`);
      httpMock.expectNone(`${environment.apiUrl}/public/affiliations/AFI-2026-0088/verify`);
      expect(component.createdAffiliation()).not.toBeNull();
    });
  });
});
