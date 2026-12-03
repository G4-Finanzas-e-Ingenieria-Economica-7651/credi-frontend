/**
 * Unit test suite for CutoffsPageComponent (Screen 7 Listas de pago al corte).
 * Verifies cycle-aware generation payload, button labels, cycle selection preservation, detail rendering, and errors.
 */
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { StoreOperationsApiService } from '../../../core/api/store-operations-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  CutoffDetail,
  CutoffOverview,
  UserProfile,
} from '../../../core/models/domain.models';
import { PdfExportService } from '../../../core/utils/pdf-export.service';
import { CutoffsPageComponent } from './cutoffs-page.component';

describe('CutoffsPageComponent', () => {
  let fixture: ComponentFixture<CutoffsPageComponent>;
  let component: CutoffsPageComponent;
  let opsApiSpy: jasmine.SpyObj<StoreOperationsApiService>;
  let pdfExportSpy: jasmine.SpyObj<PdfExportService>;
  let httpMock: HttpTestingController;
  let operationalDate: WritableSignal<string>;

  const sampleOverview: CutoffOverview = {
    cycleDateTime: '2026-11-25T23:59:00',
    paymentDueDate: '2026-12-05',
    availableCycles: ['2026-11-25T23:59:00', '2026-10-25T23:59:00'],
    generatedListsCount: 2,
    totalReceivable: 280.5,
    currency: 'PEN',
    clients: [
      {
        cutoffId: 'cut-1',
        clientId: 'cli-1',
        clientCode: 'CLI-001',
        clientName: 'Maria Mendoza',
        healthStatus: 'AL_DIA',
        dueDate: '2026-12-05',
        totalDue: 142.78,
        status: 'GENERADO',
      },
      {
        cutoffId: 'cut-2',
        clientId: 'cli-2',
        clientCode: 'CLI-002',
        clientName: 'Luis Quispe',
        healthStatus: 'BLOQUEADO',
        dueDate: '2026-10-05',
        totalDue: 137.72,
        status: 'BLOQUEADO',
      },
    ],
  };

  const sampleDetail: CutoffDetail = {
    cutoffId: 'cut-1',
    storeName: 'Bodega Don Jose',
    clientId: 'cli-1',
    clientCode: 'CLI-001',
    clientName: 'Maria Mendoza',
    clientPhone: '987654321',
    currency: 'PEN',
    cutoffDateTime: '2026-11-25T23:59:00',
    paymentDueDate: '2026-12-05',
    compAnnualRateDecimal: 0.185,
    moraAnnualRateDecimal: 0.035,
    items: [
      {
        purchaseDate: '2026-11-10',
        ticketCode: 'TCK-101',
        description: 'Arroz y aceite',
        modalityLabel: 'Pago unico',
        principal: 140.0,
        interest: 2.78,
        total: 142.78,
        elapsedDays: 15,
      },
    ],
    lateFeeInterest: 0,
    totalPayable: 142.78,
    status: 'GENERADO',
  };

  const secondDetail: CutoffDetail = {
    ...sampleDetail,
    cutoffId: 'cut-2',
    clientId: 'cli-2',
    clientCode: 'CLI-002',
    clientName: 'Luis Quispe',
    overdueCompensatoryInterest: 0.34,
    lateFeeInterest: 0.07,
    totalPayable: 143.19,
    status: 'VENCIDO',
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
    operationalDate = signal('2026-11-30');
    opsApiSpy = jasmine.createSpyObj<StoreOperationsApiService>('StoreOperationsApiService', [
      'getCutoffs',
      'generateCutoffs',
      'getCutoffDetail',
    ]);
    pdfExportSpy = jasmine.createSpyObj<PdfExportService>('PdfExportService', [
      'exportCutoffStatement',
    ]);

    opsApiSpy.getCutoffs.and.returnValue(of(sampleOverview));
    opsApiSpy.generateCutoffs.and.returnValue(of(sampleOverview));
    opsApiSpy.getCutoffDetail.and.callFake((cutoffId: string) =>
      of(cutoffId === 'cut-2' ? secondDetail : sampleDetail),
    );

    await TestBed.configureTestingModule({
      imports: [CutoffsPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: StoreOperationsApiService, useValue: opsApiSpy },
        { provide: PdfExportService, useValue: pdfExportSpy },
        {
          provide: OperationalClockService,
          useValue: {
            operationalDate: operationalDate.asReadonly(),
            isFixedClock: signal(true).asReadonly(),
          },
        },
        {
          provide: AuthService,
          useValue: {
            user: signal<UserProfile | null>(userProfile).asReadonly(),
            role: signal<'ADMIN_NEGOCIO' | null>('ADMIN_NEGOCIO').asReadonly(),
          },
        },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture?.destroy();
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should resolve a date-only request to the canonical select option for that day', async () => {
      // Arrange
      const canonical = '2026-12-01T23:59:00';
      operationalDate.set('2026-12-03');
      opsApiSpy.getCutoffs.withArgs('2026-12-01').and.returnValue(of({
        ...sampleOverview,
        cycleDateTime: canonical,
        paymentDueDate: '2026-12-11',
        availableCycles: ['2026-12-01', ...sampleOverview.availableCycles],
      }));
      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.loadCutoffs('2026-12-01');
      fixture.detectChanges();
      await fixture.whenStable();
      const select = (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLSelectElement>('[data-testid="cutoffs-cycle-select"]');

      // Assert
      expect(component.cycleOptions()).toContain(canonical);
      expect(component.selectedCycle()).toBe(canonical);
      expect(select?.value).toBe(canonical);
      expect(select?.selectedOptions[0]?.textContent?.trim()).toBe('01/12/2026 · pago 11/12');
    });

    it('should load overview and first detail, label button with selected cycle, and send { cycleDate } on generate', () => {
      // Arrange
      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const generateBtn = fixture.nativeElement.querySelector(
        '[data-testid="cutoffs-generate-btn"]',
      ) as HTMLButtonElement;
      const initialLabel = generateBtn.textContent?.trim();

      // Act
      generateBtn.click();
      fixture.detectChanges();
      const bannerText = fixture.nativeElement.querySelector(
        '[data-testid="cutoffs-generate-banner"]',
      )?.textContent;

      // Assert
      expect(initialLabel).toContain('Actualizar corte del 25/11/2026');
      expect(opsApiSpy.generateCutoffs).toHaveBeenCalledWith({ cycleDate: '2026-11-25' });
      expect(component.selectedCycle()).toBe('2026-11-25T23:59:00');
      expect(bannerText).toContain('Listas actualizadas para el corte 25/11/2026');
      expect(fixture.nativeElement.querySelector('[data-testid="cutoff-detail-client"]')?.textContent).toContain(
        'Maria Mendoza',
      );
    });

    it('should stay on selected cycle after cycle change and adopt response cycleDateTime when provided', () => {
      // Arrange
      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const octOverview: CutoffOverview = {
        ...sampleOverview,
        cycleDateTime: '2026-10-25T23:59:00',
        paymentDueDate: '2026-11-05',
      };
      opsApiSpy.getCutoffs.and.returnValue(of(octOverview));

      // Act
      component.onCycleChange('2026-10-25T23:59:00');
      fixture.detectChanges();
      const octBtnLabel = fixture.nativeElement.querySelector(
        '[data-testid="cutoffs-generate-btn"]',
      )?.textContent;

      opsApiSpy.generateCutoffs.and.returnValue(
        of({
          ...octOverview,
          cycleDateTime: '',
          generatedListsCount: 3,
        }),
      );
      component.generateCutoffs();
      fixture.detectChanges();

      // Assert
      expect(opsApiSpy.getCutoffs).toHaveBeenCalledWith('2026-10-25T23:59:00');
      expect(octBtnLabel).toContain('Actualizar corte del 25/10/2026');
      expect(opsApiSpy.generateCutoffs).toHaveBeenCalledWith({ cycleDate: '2026-10-25' });
      expect(component.selectedCycle()).toBe('2026-10-25T23:59:00');
      expect(component.generateFeedback()).toContain('3 listas registradas');
    });

    it('should select another client cutoff row, export PDF, and build WhatsApp link', () => {
      // Arrange
      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const secondRow = fixture.nativeElement.querySelector(
        '[data-testid="cutoff-row-CLI-002"]',
      ) as HTMLButtonElement;

      // Act
      secondRow.click();
      fixture.detectChanges();
      const pdfBtn = fixture.nativeElement.querySelector(
        '[data-testid="cutoffs-pdf-btn"]',
      ) as HTMLButtonElement;
      pdfBtn.click();
      const waHref = (
        fixture.nativeElement.querySelector('[data-testid="cutoffs-whatsapp-btn"]') as HTMLAnchorElement
      ).getAttribute('href');

      // Assert
      expect(opsApiSpy.getCutoffDetail).toHaveBeenCalledWith('cut-2');
      expect(component.selectedDetail()?.clientName).toBe('Luis Quispe');
      expect(
        fixture.nativeElement.querySelector('[data-testid="cutoff-detail-overdue-comp"]')?.textContent,
      ).toContain('Interés compensatorio por atraso');
      expect(
        fixture.nativeElement.querySelector('[data-testid="cutoff-detail-overdue-comp"]')?.textContent,
      ).toContain('S/ 0.34');
      expect(
        fixture.nativeElement.querySelector('[data-testid="cutoff-detail-total"]')?.textContent,
      ).toContain('S/ 143.19');
      expect(pdfExportSpy.exportCutoffStatement).toHaveBeenCalledWith(secondDetail);
      expect(waHref).toContain('https://wa.me/');
    });
  });

  describe('BadPathTests', () => {
    it('should show generateError banner when generateCutoffs fails and keep selectedCycle intact', () => {
      // Arrange
      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      opsApiSpy.generateCutoffs.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { message: 'No corresponde cierre para la fecha elegida' },
            }),
        ),
      );

      // Act
      component.generateCutoffs();
      fixture.detectChanges();
      const errBanner = fixture.nativeElement.querySelector(
        '[data-testid="cutoffs-generate-error"]',
      ) as HTMLElement;

      // Assert
      expect(component.generating()).toBeFalse();
      expect(errBanner.textContent).toContain('No corresponde cierre para la fecha elegida');
      expect(component.selectedCycle()).toBe('2026-11-25T23:59:00');
    });

    it('should render overview error state on getCutoffs failure and detail error state on getCutoffDetail failure', () => {
      // Arrange
      opsApiSpy.getCutoffs.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Error servidor' } })),
      );
      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const overviewFailed = component.overviewState();

      // Act
      opsApiSpy.getCutoffs.and.returnValue(of(sampleOverview));
      opsApiSpy.getCutoffDetail.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Detalle caido' } })),
      );
      component.loadCutoffs();
      fixture.detectChanges();
      const detailFailed = component.detailState();

      opsApiSpy.getCutoffDetail.and.returnValue(of(sampleDetail));
      component.reloadSelectedDetail();
      fixture.detectChanges();

      // Assert
      expect(overviewFailed).toBe('error');
      expect(detailFailed).toBe('error');
      expect(component.detailState()).toBe('ready');
    });
  });

  describe('NeutralPathTests', () => {
    it('should show loading button label while generating and fallback labels when no cycle or clients exist', () => {
      // Arrange
      const pendingGenerate$ = new Subject<CutoffOverview>();
      const emptyOverview: CutoffOverview = {
        cycleDateTime: '',
        paymentDueDate: '',
        availableCycles: [],
        generatedListsCount: 0,
        totalReceivable: 0,
        currency: 'PEN',
        clients: [],
      };
      opsApiSpy.getCutoffs.and.returnValue(of(emptyOverview));
      opsApiSpy.generateCutoffs.and.returnValue(pendingGenerate$.asObservable());

      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const idleLabelNoCycle = component.generateButtonLabel();

      // Act
      component.generateCutoffs();
      fixture.detectChanges();
      const loadingLabel = component.generateButtonLabel();
      const buttonDisabled = (
        fixture.nativeElement.querySelector('[data-testid="cutoffs-generate-btn"]') as HTMLButtonElement
      ).disabled;

      pendingGenerate$.next(emptyOverview);
      pendingGenerate$.complete();
      fixture.detectChanges();

      // Assert
      expect(idleLabelNoCycle).toBe('Generar listas del corte');
      expect(loadingLabel).toBe('Actualizando listas...');
      expect(buttonDisabled).toBeTrue();
      expect(opsApiSpy.generateCutoffs).toHaveBeenCalledWith({ cycleDate: undefined });
      expect(component.generateFeedback()).toContain('0 listas registradas en el ciclo');
      expect(component.detailState()).toBe('idle');
    });

    it('should format subtitles, status badges, cycle options, and handle entries without cutoffId', () => {
      // Arrange
      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.selectCutoffEntry({
        cutoffId: null,
        clientId: 'cli-3',
        clientCode: 'CLI-003',
        clientName: 'Sin Corte',
        healthStatus: 'AL_DIA',
        dueDate: '2026-12-05',
        totalDue: 0,
        status: 'GENERADO',
      });
      const paidSub = component.entrySubtitle({
        cutoffId: 'c1',
        clientId: 'c',
        clientCode: 'C1',
        clientName: 'N',
        healthStatus: 'AL_DIA',
        dueDate: '2026-12-05',
        totalDue: 0,
        status: 'PAGADO',
      });
      const lateSub = component.entrySubtitle({
        cutoffId: 'c2',
        clientId: 'c',
        clientCode: 'C2',
        clientName: 'N',
        healthStatus: 'CON_ATRASO',
        dueDate: '2026-12-05',
        totalDue: 50,
        status: 'VENCIDO',
      });

      // Assert
      expect(component.selectedCutoffId()).toBeNull();
      expect(component.detailState()).toBe('idle');
      expect(paidSub).toBe('Pagado');
      expect(lateSub).toBe('Con atraso');
      expect(component.detailStatusLabel('PAGADO')).toBe('Pagado');
      expect(component.detailStatusLabel('VENCIDO')).toBe('Vencido');
      expect(component.detailStatusLabel('GENERADO')).toBe('Generado');
      expect(component.formatCycleLabel('2026-11-25T23:59:00', sampleOverview)).toBe(
        '25/11/2026 · pago 05/12',
      );
      expect(
        component.formatCycleLabel('2026-11-25T23:59:00', {
          ...sampleOverview,
          generatedListsCount: 0,
        }),
      ).toBe('25/11/2026 23:59');
      expect(component.formatCycleLabel('2026-10-25T23:59:00', sampleOverview)).not.toContain('pago');
    });

    it('should filter out future cycle dates beyond operationalDate (C-04)', () => {
      // Arrange
      opsApiSpy.getCutoffs.and.returnValue(
        of({
          ...sampleOverview,
          cycleDateTime: '2026-11-25T23:59:00',
          availableCycles: [
            '2028-03-25T23:59:00',
            '2026-12-25T23:59:00',
            '2026-11-25T23:59:00',
            '2026-10-25T23:59:00',
          ],
        }),
      );
      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      component.loadCutoffs('2028-03-25');

      // Assert
      expect(component.cycleOptions()).toEqual([
        '2026-11-25T23:59:00',
        '2026-10-25T23:59:00',
      ]);
      expect(component.selectedCycle()).toBe('2026-11-25T23:59:00');
    });

    it('should deduplicate cycleOptions by calendar date preferring cycleDateTime timestamp', () => {
      // Arrange
      opsApiSpy.getCutoffs.and.returnValue(
        of({
          ...sampleOverview,
          cycleDateTime: '2026-11-25T23:59:00',
          availableCycles: [
            '2026-11-25',
            '2026-11-25T23:59:00',
            '2026-10-25T23:59:00',
            '2026-10-25',
          ],
        }),
      );
      fixture = TestBed.createComponent(CutoffsPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();
      const optionEls = Array.from(
        fixture.nativeElement.querySelectorAll('[data-testid="cutoffs-cycle-select"] option'),
      ) as HTMLOptionElement[];

      // Assert
      expect(component.cycleOptions()).toEqual([
        '2026-11-25T23:59:00',
        '2026-10-25T23:59:00',
      ]);
      expect(optionEls.length).toBe(2);
    });
  });
});
