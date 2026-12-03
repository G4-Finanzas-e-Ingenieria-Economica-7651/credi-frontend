/**
 * Unit test suite for ClientFormPageComponent (Screen 3 credit client registration and edit form).
 * Verifies per-field errors, aria-invalid, dynamic aria-describedby, polite summary banner,
 * invalid-control focus, rate previews/BCRP caps, create and edit flows, and API error handling.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminApiService } from '../../../core/api/admin-api.service';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import {
  ActiveRateCapSummary,
  ClientDetail,
  CreateClientResponse,
  CurrencyCode,
  RatePeriod,
  RateType,
  UserProfile,
} from '../../../core/models/domain.models';
import vectors from '../../../core/offline/financial-math-vectors.json';
import { ClientFormPageComponent } from './client-form-page.component';

describe('ClientFormPageComponent', () => {
  let fixture: ComponentFixture<ClientFormPageComponent>;
  let component: ClientFormPageComponent;
  let adminApiSpy: jasmine.SpyObj<AdminApiService>;
  let clientsApiSpy: jasmine.SpyObj<StoreClientsApiService>;
  let httpMock: HttpTestingController;
  let router: Router;
  let routeParams: Record<string, string>;
  let userSignal: WritableSignal<UserProfile | null>;

  const storeUser: UserProfile = {
    id: 'u-store-1',
    role: 'ADMIN_NEGOCIO',
    storeId: 'store-3',
    storeName: 'Bodega Don Jose',
    clientId: null,
    clientCode: null,
    email: 'tienda@credi.pe',
    fullName: 'Don Jose',
  };

  const penRateCap: ActiveRateCapSummary = {
    currency: 'PEN',
    compensatoriaMaxTea: 1.1468,
    moratoriaMaxTea: 0.17202,
    vigenteDesde: '2026-11-01',
    fuente: 'BCRP',
  };

  const usdRateCap: ActiveRateCapSummary = {
    currency: 'USD',
    compensatoriaMaxTea: 0.9234,
    moratoriaMaxTea: 0.13851,
    vigenteDesde: '2026-11-01',
    fuente: 'BCRP',
  };

  const existingClientDetail: ClientDetail = {
    id: 'cli-1',
    clientCode: 'CLI-001',
    documentType: 'DNI',
    documentNumber: '72819043',
    firstName: 'Maria',
    lastName: 'Mendoza',
    fullName: 'Maria Mendoza',
    phone: '+51 987 654 321',
    address: 'Av. Los Fresnos 452',
    username: 'maria.mendoza',
    status: 'ACTIVO',
    healthStatus: 'AL_DIA',
    currency: 'PEN',
    creditLimit: 750,
    currentDebt: 120,
    availableCredit: 630,
    overdueDays: 0,
    cutoffDay: 20,
    paymentDay: 5,
    maxInstallments: 6,
    compAnnualEffectiveRateDecimal: 0.185,
    storeId: 'store-3',
    storeName: 'Bodega Don Jose',
    creditCondition: {
      currency: 'PEN',
      creditLimit: 750,
      maxInstallments: 6,
      cutoffDay: 20,
      cutoffTime: '22:30:17',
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

  const createdClientResponse: CreateClientResponse = {
    client: existingClientDetail,
    temporaryPassword: 'Temp#Password2026',
  };

  function populateValidIdentityFields(): void {
    component.form.patchValue({
      documentType: 'CE',
      documentNumber: ' 001234567 ',
      firstName: ' Maria Isabel ',
      lastName: ' Mendoza Flores ',
      phone: ' +51 987 654 321 ',
      address: ' Av. Los Fresnos 452 ',
      username: ' Maria.Mendoza ',
    });
  }

  beforeEach(async () => {
    routeParams = {};
    userSignal = signal<UserProfile | null>(storeUser);

    adminApiSpy = jasmine.createSpyObj<AdminApiService>('AdminApiService', ['getActiveRateCaps']);
    clientsApiSpy = jasmine.createSpyObj<StoreClientsApiService>('StoreClientsApiService', [
      'getClient',
      'createClient',
      'updateClient',
    ]);

    adminApiSpy.getActiveRateCaps.and.callFake((currency: CurrencyCode) =>
      of(currency === 'USD' ? usdRateCap : penRateCap),
    );
    clientsApiSpy.getClient.and.returnValue(of(existingClientDetail));
    clientsApiSpy.createClient.and.returnValue(of(createdClientResponse));
    clientsApiSpy.updateClient.and.returnValue(of(existingClientDetail));

    await TestBed.configureTestingModule({
      imports: [ClientFormPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AdminApiService, useValue: adminApiSpy },
        { provide: StoreClientsApiService, useValue: clientsApiSpy },
        {
          provide: AuthService,
          useValue: {
            user: userSignal.asReadonly(),
            role: signal<'ADMIN_NEGOCIO' | null>('ADMIN_NEGOCIO').asReadonly(),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get paramMap() {
                return convertToParamMap(routeParams);
              },
            },
          },
        },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    fixture?.destroy();
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should create a new credit client with trimmed payload and display temporary credentials', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      populateValidIdentityFields();
      component.form.patchValue({
        creditLimit: 800,
        maxInstallments: 6,
        cutoffDay: 25,
        cutoffTime: '23:59',
        paymentDay: 5,
        acceptsLaw27291: true,
      });
      fixture.detectChanges();
      const saveBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-save-btn"]',
      ) as HTMLButtonElement;

      // Act
      saveBtn.click();
      fixture.detectChanges();

      // Assert
      expect(clientsApiSpy.createClient).toHaveBeenCalledWith({
        documentType: 'CE',
        documentNumber: '001234567',
        firstName: 'Maria Isabel',
        lastName: 'Mendoza Flores',
        phone: '+51 987 654 321',
        address: 'Av. Los Fresnos 452',
        username: 'maria.mendoza',
        creditCondition: {
          currency: 'PEN',
          creditLimit: 800,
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
      });
      expect(component.saving()).toBeFalse();
      expect(component.submitted()).toBeFalse();
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-created-banner"]')?.textContent,
      ).toContain('CLI-001');
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-temp-password"]')?.textContent,
      ).toContain('Temp#Password2026');
    });

    it('should copy temporary password to clipboard and reset copied state after 2 seconds', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      populateValidIdentityFields();
      component.submitForm();
      fixture.detectChanges();
      const writeTextSpy = navigator.clipboard
        ? spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve())
        : jasmine.createSpy('writeText').and.returnValue(Promise.resolve());
      if (!navigator.clipboard) {
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: writeTextSpy },
          configurable: true,
        });
      }
      const copyBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-copy-password-btn"]',
      ) as HTMLButtonElement;

      // Act
      copyBtn.click();
      tick();
      fixture.detectChanges();
      const copiedTextWhileActive = copyBtn.textContent;
      tick(2000);
      fixture.detectChanges();

      // Assert
      expect(writeTextSpy).toHaveBeenCalledWith('Temp#Password2026');
      expect(copiedTextWhileActive).toContain('Copiado');
      expect(component.copied()).toBeFalse();
      expect(copyBtn.textContent).toContain('Copiar');
    }));

    it('should load existing client from route id param, disable identity fields, and update conditions', () => {
      // Arrange
      routeParams = { id: 'cli-1' };
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.form.patchValue({
        firstName: ' Maria Updated ',
        address: '   ',
        creditLimit: 1200,
        cutoffTime: '21:15:00',
      });
      component.submitForm();
      fixture.detectChanges();

      // Assert
      expect(clientsApiSpy.getClient).toHaveBeenCalledWith('cli-1');
      expect(component.isEditMode()).toBeTrue();
      expect(component.loadState()).toBe('ready');
      expect(component.form.controls.documentType.disabled).toBeTrue();
      expect(component.form.controls.documentNumber.disabled).toBeTrue();
      expect(component.form.controls.username.disabled).toBeTrue();
      expect(clientsApiSpy.updateClient).toHaveBeenCalledWith(
        'cli-1',
        jasmine.objectContaining({
          firstName: 'Maria Updated',
          lastName: 'Mendoza',
          phone: '+51 987 654 321',
          address: null,
          creditCondition: jasmine.objectContaining({
            creditLimit: 1200,
            cutoffTime: '21:15:00',
          }),
        }),
      );
      expect(component.savedSuccess()).toBeTrue();
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-updated-banner"]')?.textContent,
      ).toContain('actualizadas correctamente');
    });

    it('should toggle nominal capitalization controls, compute rate previews, and switch BCRP currency caps', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      populateValidIdentityFields();
      const nominalBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-comp-type-nominal"]',
      ) as HTMLButtonElement;
      const efectivaBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-comp-type-efectiva"]',
      ) as HTMLButtonElement;

      // Act
      nominalBtn.click();
      component.form.controls.compCapDays.setValue(30);
      component.form.controls.moraRateType.setValue('NOMINAL');
      component.syncMoraCapitalizationState();
      component.form.controls.moraCapDays.setValue(30);
      component.form.controls.currency.setValue('USD');
      fixture.detectChanges();

      const nominalCompCapEnabled = component.form.controls.compCapDays.enabled;
      const nominalMoraCapEnabled = component.form.controls.moraCapDays.enabled;
      const usdCap = component.activeRateCaps();
      const compTem = component.compPreview().tem;
      const moraTea = component.moraPreview().tea;

      component.submitForm();
      efectivaBtn.click();
      component.form.controls.moraRateType.setValue('EFECTIVA');
      component.syncMoraCapitalizationState();
      fixture.detectChanges();

      // Assert
      expect(nominalCompCapEnabled).toBeTrue();
      expect(nominalMoraCapEnabled).toBeTrue();
      expect(usdCap?.currency).toBe('USD');
      expect(compTem).toBeGreaterThan(0);
      expect(moraTea).toBeGreaterThan(0);
      expect(clientsApiSpy.createClient).toHaveBeenCalledWith(
        jasmine.objectContaining({
          creditCondition: jasmine.objectContaining({
            currency: 'USD',
            compRateType: 'NOMINAL',
            compCapDays: 30,
            moraRateType: 'NOMINAL',
            moraCapDays: 30,
          }),
        }),
      );
      expect(component.form.controls.compCapDays.disabled).toBeTrue();
      expect(component.form.controls.moraCapDays.disabled).toBeTrue();
    });

  it('displays Decimal-equivalent rates for both charges across all periods and capitalizations', () => {
    fixture = TestBed.createComponent(ClientFormPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const ted = vectors.horizons.indexOf(1);
    const tem = vectors.horizons.indexOf(30);
    const tea = vectors.horizons.indexOf(360);
    let combinations = 0;
    for (const [i, vector] of vectors.rates.entries()) {
      if (i % 7 !== 6) {
        continue;
      }
      const [currency, use, spec] = vector;
      const [type, period, capDays, fraction] = spec as [RateType, RatePeriod, number, string];
      const expected = vector[4] as string[];
      const entered = Number(fraction) * 100;
      component.form.patchValue({ currency: currency as CurrencyCode });
      if (use === 'comp') {
        component.form.patchValue({ compRateType: type, compRatePeriod: period,
          compCapDays: capDays, compRatePercent: entered });
      } else {
        component.form.patchValue({ moraRateType: type, moraRatePeriod: period,
          moraCapDays: capDays, moraRatePercent: entered });
      }
      fixture.detectChanges();
      const context = JSON.stringify([currency, use, spec]);
      const preview = use === 'comp' ? component.compPreview() : component.moraPreview();
      expect(preview.displayRates).withContext(context).toEqual({ ted: expected[ted],
        tem: expected[tem], tea: expected[tea] });
      const values = fixture.nativeElement as HTMLElement;
      for (const [rate, exact] of [['tem', expected[tem]], ['tea', expected[tea]]]) {
        const field = values.querySelector(`[data-testid="client-${use}-${rate}-value"]`);
        expect(field?.textContent?.trim()).withContext(context).toBe(exact + ' %');
      }
      combinations++;
    }
    expect(combinations).toBe(288);
  });

  it('preserves cutoff seconds when editing a stored credit condition', () => {
    routeParams = { id: existingClientDetail.id };
    fixture = TestBed.createComponent(ClientFormPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const cutoff = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#client-cutoff-time');
    expect(cutoff?.value).toBe('22:30:17');
    expect(component.form.controls.cutoffTime.value).toBe('22:30:17');
  });

  it('should navigate to simulator with current credit parameters in create and edit modes', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const navSpy = spyOn(router, 'navigate').and.resolveTo(true);
      component.setCompRateType('NOMINAL');
      component.form.controls.compCapDays.setValue(15);
      const simBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-simulate-btn"]',
      ) as HTMLButtonElement;

      // Act
      simBtn.click();
      component.clientId.set('cli-99');
      component.setCompRateType('EFECTIVA');
      component.openSimulator();

      // Assert
      expect(navSpy).toHaveBeenCalledWith(['/store/simulator'], {
        queryParams: jasmine.objectContaining({
          clientId: undefined,
          currency: 'PEN',
          compRateType: 'NOMINAL',
          compCapDays: 15,
          compRateDecimal: 0.185,
        }),
      });
      expect(navSpy).toHaveBeenCalledWith(['/store/simulator'], {
        queryParams: jasmine.objectContaining({
          clientId: 'cli-99',
          compRateType: 'EFECTIVA',
          compCapDays: undefined,
        }),
      });
    });
  });

  describe('BadPathTests', () => {
    it('should show polite summary banner, per-field errors, aria-invalid, dynamic aria-describedby, and focus first invalid control on submit', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const docNumInput = fixture.nativeElement.querySelector(
        '[data-testid="client-doc-number-input"]',
      ) as HTMLInputElement;
      const firstNameInput = fixture.nativeElement.querySelector(
        '[data-testid="client-first-name-input"]',
      ) as HTMLInputElement;
      const lastNameInput = fixture.nativeElement.querySelector(
        '[data-testid="client-last-name-input"]',
      ) as HTMLInputElement;
      const phoneInput = fixture.nativeElement.querySelector(
        '[data-testid="client-phone-input"]',
      ) as HTMLInputElement;
      const usernameInput = fixture.nativeElement.querySelector(
        '[data-testid="client-username-input"]',
      ) as HTMLInputElement;
      const docFocusSpy = spyOn(docNumInput, 'focus').and.callThrough();

      // Act
      component.submitForm();
      fixture.detectChanges();
      tick();

      const summaryBanner = fixture.nativeElement.querySelector(
        '[data-testid="client-form-error"]',
      ) as HTMLElement;

      // Assert
      expect(summaryBanner).not.toBeNull();
      expect(summaryBanner.getAttribute('role')).toBe('status');
      expect(summaryBanner.getAttribute('aria-live')).toBe('polite');
      expect(summaryBanner.textContent).toContain('Revisa los campos obligatorios');
      expect(docNumInput.getAttribute('aria-invalid')).toBe('true');
      expect(docNumInput.getAttribute('aria-describedby')).toBe('client-doc-number-error');
      expect(firstNameInput.getAttribute('aria-invalid')).toBe('true');
      expect(firstNameInput.getAttribute('aria-describedby')).toBe('client-first-name-error');
      expect(lastNameInput.getAttribute('aria-invalid')).toBe('true');
      expect(lastNameInput.getAttribute('aria-describedby')).toBe('client-last-name-error');
      expect(phoneInput.getAttribute('aria-invalid')).toBe('true');
      expect(phoneInput.getAttribute('aria-describedby')).toBe('client-phone-error');
      expect(usernameInput.getAttribute('aria-invalid')).toBe('true');
      expect(usernameInput.getAttribute('aria-describedby')).toBe('client-username-error');
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-doc-number-error"]'),
      ).not.toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-first-name-error"]'),
      ).not.toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-last-name-error"]'),
      ).not.toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-phone-error"]'),
      ).not.toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-username-error"]'),
      ).not.toBeNull();
      expect(docFocusSpy).toHaveBeenCalled();
      expect(clientsApiSpy.createClient).not.toHaveBeenCalled();
    }));

    it('should show per-field errors, aria-invalid, dynamic aria-describedby, and focus creditLimit for invalid credit parameters', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      populateValidIdentityFields();
      component.form.patchValue({
        creditLimit: 0,
        compRatePercent: -1,
        moraRatePercent: -2,
        acceptsLaw27291: false,
      });
      const limitInput = fixture.nativeElement.querySelector(
        '[data-testid="client-limit-input"]',
      ) as HTMLInputElement;
      const compInput = fixture.nativeElement.querySelector(
        '[data-testid="client-comp-value-input"]',
      ) as HTMLInputElement;
      const moraInput = fixture.nativeElement.querySelector(
        '[data-testid="client-mora-value-input"]',
      ) as HTMLInputElement;
      const lawCheckbox = fixture.nativeElement.querySelector(
        '[data-testid="client-law27291-checkbox"]',
      ) as HTMLInputElement;
      const limitFocusSpy = spyOn(limitInput, 'focus').and.callThrough();

      // Act
      component.form.controls.creditLimit.markAsTouched();
      fixture.detectChanges();
      const limitAriaWhenTouchedOnly = limitInput.getAttribute('aria-invalid');
      component.submitForm();
      fixture.detectChanges();
      tick();

      // Assert
      expect(limitAriaWhenTouchedOnly).toBe('true');
      expect(limitInput.getAttribute('aria-describedby')).toBe('client-limit-error');
      expect(compInput.getAttribute('aria-invalid')).toBe('true');
      expect(compInput.getAttribute('aria-describedby')).toBe('client-comp-value-error');
      expect(moraInput.getAttribute('aria-invalid')).toBe('true');
      expect(moraInput.getAttribute('aria-describedby')).toBe('client-mora-value-error');
      expect(lawCheckbox.getAttribute('aria-invalid')).toBe('true');
      expect(lawCheckbox.getAttribute('aria-describedby')).toBe('client-law27291-error');
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-limit-error"]')?.textContent,
      ).toContain('mayor a 0.00');
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-comp-value-error"]')?.textContent,
      ).toContain('tasa compensatoria');
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-mora-value-error"]')?.textContent,
      ).toContain('tasa moratoria');
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-law27291-error"]')?.textContent,
      ).toContain('Ley 27291');
      expect(limitFocusSpy).toHaveBeenCalled();
      expect(clientsApiSpy.createClient).not.toHaveBeenCalled();
    }));

    it('should skip disabled identity controls and focus first enabled invalid control in edit mode', fakeAsync(() => {
      // Arrange
      routeParams = { id: 'cli-1' };
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const docNumInput = fixture.nativeElement.querySelector(
        '[data-testid="client-doc-number-input"]',
      ) as HTMLInputElement;
      const firstNameInput = fixture.nativeElement.querySelector(
        '[data-testid="client-first-name-input"]',
      ) as HTMLInputElement;
      const docFocusSpy = spyOn(docNumInput, 'focus').and.callThrough();
      const firstNameFocusSpy = spyOn(firstNameInput, 'focus').and.callThrough();

      // Act
      component.form.controls.firstName.setValue('');
      component.submitForm();
      fixture.detectChanges();
      tick();

      // Assert
      expect(docNumInput.disabled).toBeTrue();
      expect(docFocusSpy).not.toHaveBeenCalled();
      expect(firstNameFocusSpy).toHaveBeenCalled();
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-form-error"]')?.textContent,
      ).toContain('Revisa los campos obligatorios');
      expect(clientsApiSpy.updateClient).not.toHaveBeenCalled();
    }));

    it('should block submission when compensatory or moratory rate exceeds active BCRP cap', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      populateValidIdentityFields();

      // Act
      component.form.controls.compRatePercent.setValue(150);
      fixture.detectChanges();
      const compExceeded = component.compExceedsBcrp();
      const compBadgeText = fixture.nativeElement.querySelector(
        '[data-testid="client-comp-bcrp-status"]',
      )?.textContent;
      component.submitForm();
      fixture.detectChanges();
      const compSubmitError = component.submitError();

      component.form.controls.compRatePercent.setValue(18.5);
      component.form.controls.moraRatePercent.setValue(25);
      fixture.detectChanges();
      const moraExceeded = component.moraExceedsBcrp();
      const moraBadgeText = fixture.nativeElement.querySelector(
        '[data-testid="client-mora-bcrp-status"]',
      )?.textContent;
      component.submitForm();
      fixture.detectChanges();

      // Assert
      expect(compExceeded).toBeTrue();
      expect(compBadgeText).toContain('Supera el tope BCRP vigente');
      expect(compSubmitError).toBe('Las tasas pactadas no pueden superar el tope vigente del BCRP.');
      expect(moraExceeded).toBeTrue();
      expect(moraBadgeText).toContain('supera tope BCRP');
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-form-error"]')?.textContent,
      ).toContain('tope vigente del BCRP');
      expect(clientsApiSpy.createClient).not.toHaveBeenCalled();
    });

    it('should display extracted API error messages when createClient or updateClient fails', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      populateValidIdentityFields();
      clientsApiSpy.createClient.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: {
                status: 409,
                message: 'Conflicto',
                fieldErrors: { documentNumber: 'El documento ya existe en tu tienda.' },
              },
            }),
        ),
      );

      // Act
      component.submitForm();
      fixture.detectChanges();
      const createFieldErr = fixture.nativeElement.querySelector(
        '[data-testid="client-form-error"]',
      )?.textContent;

      clientsApiSpy.createClient.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Offline' })),
      );
      component.submitForm();
      fixture.detectChanges();
      const createOfflineErr = component.submitError();

      component.clientId.set('cli-1');
      clientsApiSpy.updateClient.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 500 })),
      );
      component.submitForm();
      fixture.detectChanges();

      // Assert
      expect(createFieldErr).toContain('El documento ya existe en tu tienda.');
      expect(createOfflineErr).toContain('No se pudo conectar con el servidor de Credi');
      expect(component.submitError()).toBe('No se pudieron actualizar las condiciones del cliente.');
      expect(component.saving()).toBeFalse();
      expect(component.savedSuccess()).toBeFalse();
    });

    it('should render load error state on getClient failure and recover on retry', () => {
      // Arrange
      routeParams = { id: 'cli-1' };
      clientsApiSpy.getClient.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 404,
              error: { status: 404, message: 'Ficha de cliente no encontrada.' },
            }),
        ),
      );
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const failedState = component.loadState();
      const failedMessage = component.loadError();
      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="client-form-retry-btn"]',
      ) as HTMLButtonElement;

      // Act
      clientsApiSpy.getClient.and.returnValue(
        of({
          ...existingClientDetail,
          address: null,
          creditCondition: {
            ...existingClientDetail.creditCondition,
            compRateType: 'NOMINAL',
            compCapDays: null,
            moraRateType: 'NOMINAL',
            moraCapDays: null,
          },
        }),
      );
      retryBtn.click();
      fixture.detectChanges();

      // Assert
      expect(failedState).toBe('error');
      expect(failedMessage).toBe('Ficha de cliente no encontrada.');
      expect(component.loadState()).toBe('ready');
      expect(component.form.controls.address.value).toBe('');
      expect(component.form.controls.compCapDays.value).toBe(1);
      expect(component.form.controls.moraCapDays.value).toBe(1);
    });
  });

  describe('NeutralPathTests', () => {
    it('should keep aria-invalid false and aria-describedby null when untouched and update paymentRuleHelper', () => {
      // Arrange
      userSignal.set({ ...storeUser, storeName: null });
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const docNumInput = fixture.nativeElement.querySelector(
        '[data-testid="client-doc-number-input"]',
      ) as HTMLInputElement;
      const limitInput = fixture.nativeElement.querySelector(
        '[data-testid="client-limit-input"]',
      ) as HTMLInputElement;

      // Act
      component.form.patchValue({ cutoffDay: 25, paymentDay: 5 });
      const nextMonthHelper = component.paymentRuleHelper();
      component.form.patchValue({ cutoffDay: 10, paymentDay: 28 });
      const sameMonthHelper = component.paymentRuleHelper();
      component.loadClientForEdit();
      component.copyTempPassword('');

      // Assert
      expect(component.storeName()).toBe('Mi tienda');
      expect(docNumInput.getAttribute('aria-invalid')).toBe('false');
      expect(docNumInput.getAttribute('aria-describedby')).toBeNull();
      expect(limitInput.getAttribute('aria-invalid')).toBe('false');
      expect(limitInput.getAttribute('aria-describedby')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="client-form-error"]')).toBeNull();
      expect(nextMonthHelper).toBe('Del mes siguiente al corte. Desde el día 06 corre la mora.');
      expect(sameMonthHelper).toBe('Del mismo mes del corte. Desde el día 29 corre la mora.');
      expect(clientsApiSpy.getClient).not.toHaveBeenCalled();
    });

    it('should degrade gracefully when active BCRP rate caps endpoint fails', () => {
      // Arrange
      adminApiSpy.getActiveRateCaps.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 503 })),
      );
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      populateValidIdentityFields();
      component.form.controls.compRatePercent.setValue(150);
      const compExceededWithoutCap = component.compExceedsBcrp();
      const moraExceededWithoutCap = component.moraExceedsBcrp();
      component.submitForm();
      fixture.detectChanges();

      // Assert
      expect(component.loadState()).toBe('ready');
      expect(component.activeRateCaps()).toBeNull();
      expect(compExceededWithoutCap).toBeFalse();
      expect(moraExceededWithoutCap).toBeFalse();
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-comp-bcrp-status"]'),
      ).toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="client-mora-bcrp-status"]'),
      ).toBeNull();
      expect(clientsApiSpy.createClient).toHaveBeenCalled();
    });

    it('should enforce DNI 8-digit validation on documentType change (M-07), sync #client-comp-type and nominal capDays > 0 (M-08), support paymentDay 30 (B-07), and expose inputmode/autocomplete (B-05)', () => {
      // Arrange
      fixture = TestBed.createComponent(ClientFormPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const docInput = fixture.nativeElement.querySelector(
        '[data-testid="client-doc-number-input"]',
      ) as HTMLInputElement;
      const phoneInput = fixture.nativeElement.querySelector(
        '[data-testid="client-phone-input"]',
      ) as HTMLInputElement;
      const firstNameInput = fixture.nativeElement.querySelector(
        '[data-testid="client-first-name-input"]',
      ) as HTMLInputElement;
      const lastNameInput = fixture.nativeElement.querySelector(
        '[data-testid="client-last-name-input"]',
      ) as HTMLInputElement;
      const addressInput = fixture.nativeElement.querySelector(
        '[data-testid="client-address-input"]',
      ) as HTMLInputElement;
      const usernameInput = fixture.nativeElement.querySelector(
        '[data-testid="client-username-input"]',
      ) as HTMLInputElement;
      const compTypeSelect = fixture.nativeElement.querySelector(
        '[data-testid="client-comp-type-select"]',
      ) as HTMLSelectElement;

      // Act: M-07 invalid short DNI
      component.form.patchValue({ documentType: 'DNI', documentNumber: '123' });
      component.form.controls.documentNumber.markAsTouched();
      fixture.detectChanges();
      const dniInvalidMsg = component.documentNumberErrorMessage();
      const dniInvalid = component.form.controls.documentNumber.invalid;

      component.form.controls.documentNumber.setValue('12345678');
      fixture.detectChanges();
      const dniValid = component.form.controls.documentNumber.valid;

      // Switch to CE with 9 chars -> valid, then back to DNI with alpha -> invalid
      component.form.patchValue({ documentType: 'CE', documentNumber: 'AB1234567' });
      fixture.detectChanges();
      const ceValid = component.form.controls.documentNumber.valid;
      const ceMaxLen = docInput.getAttribute('maxlength');
      component.form.patchValue({ documentType: 'OTRO', documentNumber: 'AB-123456' });
      fixture.detectChanges();
      const otroValid = component.form.controls.documentNumber.valid;
      const otroMaxLen = docInput.getAttribute('maxlength');
      component.form.controls.documentType.setValue('DNI');
      fixture.detectChanges();
      const revalidatedInvalidOnDni = component.form.controls.documentNumber.invalid;
      const dniMaxLen = docInput.getAttribute('maxlength');

      // Reject letters inside phone and invalid characters inside names/username
      component.form.patchValue({
        phone: '+51 987 654 321sasd',
        firstName: 'Maria 123',
        username: 'ab',
      });
      component.form.controls.phone.markAsTouched();
      component.form.controls.firstName.markAsTouched();
      component.form.controls.username.markAsTouched();
      fixture.detectChanges();
      const invalidPhoneMsg = component.phoneErrorMessage();
      const invalidNameMsg = component.personNameErrorMessage('firstName', 'los nombres');
      const invalidUserMsg = component.usernameErrorMessage();

      // Act: M-08 #client-comp-type select & capDays > 0 when NOMINAL
      compTypeSelect.value = 'NOMINAL';
      compTypeSelect.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      component.form.controls.compCapDays.setValue(0);
      fixture.detectChanges();
      const zeroCapInvalid = component.form.controls.compCapDays.invalid;
      component.form.controls.compCapDays.setValue(30);
      fixture.detectChanges();

      // Act: B-07 paymentDay 30
      component.form.patchValue({ cutoffDay: 25, paymentDay: 30 });
      fixture.detectChanges();
      const day30Helper = component.paymentRuleHelper();

      // Assert
      expect(dniInvalid).toBeTrue();
      expect(dniInvalidMsg).toContain('8 dígitos');
      expect(dniValid).toBeTrue();
      expect(ceValid).toBeTrue();
      expect(ceMaxLen).toBe('12');
      expect(otroValid).toBeTrue();
      expect(otroMaxLen).toBe('20');
      expect(revalidatedInvalidOnDni).toBeTrue();
      expect(dniMaxLen).toBe('8');
      expect(component.form.controls.phone.invalid).toBeTrue();
      expect(invalidPhoneMsg).toContain('celular peruano válido');
      expect(component.form.controls.firstName.invalid).toBeTrue();
      expect(invalidNameMsg).toContain('solo pueden contener letras');
      expect(component.form.controls.username.invalid).toBeTrue();
      expect(invalidUserMsg).toContain('entre 3 y 120');
      expect(component.form.controls.compRateType.value).toBe('NOMINAL');
      expect(component.form.controls.compCapDays.enabled).toBeTrue();
      expect(zeroCapInvalid).toBeTrue();
      expect(component.form.controls.compCapDays.valid).toBeTrue();
      expect(component.form.controls.paymentDay.valid).toBeTrue();
      expect(day30Helper).toContain('30');
      expect(docInput.getAttribute('inputmode')).toBe('numeric');
      expect(docInput.getAttribute('autocomplete')).toBe('off');
      expect(phoneInput.getAttribute('inputmode')).toBe('tel');
      expect(phoneInput.getAttribute('autocomplete')).toBe('tel');
      expect(firstNameInput.getAttribute('autocomplete')).toBe('given-name');
      expect(lastNameInput.getAttribute('autocomplete')).toBe('family-name');
      expect(addressInput.getAttribute('autocomplete')).toBe('street-address');
      expect(usernameInput.getAttribute('autocomplete')).toBe('username');
    });
  });
});
