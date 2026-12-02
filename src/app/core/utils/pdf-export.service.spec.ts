/**
 * Unit test suite for PdfExportService.
 * Verifies PDF generation for cutoffs, store account statements, and client portal statements using intercepted jsPDF calls.
 */
import { TestBed } from '@angular/core/testing';
import jsPDF from 'jspdf';
import {
  AccountStatement,
  ClientAccountView,
  CutoffDetail,
} from '../models/domain.models';
import { PdfExportService } from './pdf-export.service';

describe('PdfExportService', () => {
  let service: PdfExportService;
  let saveCalls: string[];
  let outputCalls: string[];
  let textCalls: Array<{ text: string | string[]; x: number; y: number }>;
  let initHookEntry: [string, (this: jsPDF) => void];

  const sampleCutoff: CutoffDetail = {
    cutoffId: 'cut-1',
    storeName: 'Bodega Don Jose',
    clientId: 'cli-1',
    clientCode: 'CLI-001',
    clientName: 'Maria Mendoza',
    clientPhone: '987654321',
    currency: 'PEN',
    cutoffDateTime: '2026-10-25T23:59:00',
    paymentDueDate: '2026-11-05',
    compAnnualRateDecimal: 0.185,
    moraAnnualRateDecimal: 0.035,
    items: [
      {
        purchaseDate: '2026-10-20',
        ticketCode: 'TCK-101',
        description: 'Arroz superior 5 kg',
        modalityLabel: 'Pago unico',
        principal: 24.5,
        interest: 0.45,
        total: 24.95,
        elapsedDays: 16,
      },
    ],
    lateFeeInterest: 0.07,
    totalPayable: 25.02,
    status: 'VENCIDO',
  };

  const sampleStatement: AccountStatement = {
    client: {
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
      healthStatus: 'CON_ATRASO',
      currency: 'PEN',
      creditLimit: 500,
      currentDebt: 142.85,
      availableCredit: 357.15,
      overdueDays: 5,
      cutoffDay: 25,
      paymentDay: 5,
      maxInstallments: 6,
      compAnnualEffectiveRateDecimal: 0.185,
    },
    storeName: 'Bodega Don Jose',
    queryDate: '2026-11-10',
    overdueDays: 5,
    cutOffDateTime: '2026-10-25T23:59:00',
    paymentDueDate: '2026-11-05',
    statusBadge: 'CON_ATRASO',
    totalDueToday: 142.85,
    statementBaseTotal: 142.78,
    imputationBreakdown: {
      mora: 0.07,
      interesCompensatorio: 4.75,
      capital: 138.03,
      total: 142.85,
    },
    creditLine: 500,
    totalDebt: 142.85,
    availableCredit: 357.15,
    oldestUnpaidCutOffId: 'cut-1',
    activeCondition: {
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
    purchases: [
      {
        id: 'pur-1',
        ticketCode: 'TCK-101',
        purchaseDate: '2026-10-20',
        summaryDescription: 'Canasta familiar',
        modality: 'CUOTAS',
        totalCredit: 120,
        installments: 3,
        constantInstallment: 41.46,
        singlePaymentTotalWithInterest: null,
        singlePaymentDueDate: null,
        nextDueDate: '2026-12-05',
        overdueInstallmentNumber: null,
        statusLabel: 'Al dia',
        schedule: [],
      },
      {
        id: 'pur-2',
        ticketCode: 'TCK-102',
        purchaseDate: '2026-10-22',
        summaryDescription: 'Pan frances',
        modality: 'PAGO_UNICO',
        totalCredit: 22.78,
        installments: 1,
        constantInstallment: null,
        singlePaymentTotalWithInterest: 23.0,
        singlePaymentDueDate: '2026-11-05',
        nextDueDate: '2026-11-05',
        overdueInstallmentNumber: null,
        statusLabel: 'Vencido',
        schedule: [],
      },
    ],
    payments: [],
  };

  const sampleClientAccount: ClientAccountView = {
    storeName: 'Bodega Don Jose',
    clientFirstName: 'Maria',
    clientFullName: 'Maria Mendoza',
    clientCode: 'CLI-001',
    documentNumber: '72819043',
    currency: 'PEN',
    dueDate: '2026-11-05',
    overdueDays: 0,
    totalDueToday: 41.46,
    imputationBreakdown: {
      mora: 0,
      interesCompensatorio: 1.72,
      capital: 39.74,
      total: 41.46,
    },
    creditLimit: 500,
    totalDebt: 120,
    availableCredit: 380,
    purchases: sampleStatement.purchases,
    activeCondition: sampleStatement.activeCondition,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PdfExportService);
    saveCalls = [];
    outputCalls = [];
    textCalls = [];

    initHookEntry = [
      'initialized',
      function (this: jsPDF): void {
        const origOutput = this.output.bind(this);
        const origText = this.text.bind(this);

        (spyOn(this, 'output') as jasmine.Spy).and.callFake(
          (type?: string, options?: unknown) => {
            outputCalls.push(type ?? 'default');
            return origOutput(type as never, options as never);
          },
        );
        (spyOn(this, 'save') as jasmine.Spy).and.callFake((filename?: string) => {
          saveCalls.push(filename ?? 'document.pdf');
          this.output('arraybuffer');
          return this;
        });
        (spyOn(this, 'text') as jasmine.Spy).and.callFake(
          (text: string | string[], x: number, y: number, options?: unknown, transform?: unknown) => {
            textCalls.push({ text, x, y });
            return origText(text, x, y, options as never, transform as never);
          },
        );
      },
    ];
    jsPDF.API.events.push(initHookEntry);
  });

  afterEach(() => {
    const idx = jsPDF.API.events.indexOf(initHookEntry);
    if (idx >= 0) {
      jsPDF.API.events.splice(idx, 1);
    }
  });

  describe('GoodPathTests', () => {
    it('should generate and intercept PDF save/output for cutoff payment statement', () => {
      // Arrange
      const detail = sampleCutoff;

      // Act
      service.exportCutoffStatement(detail);

      // Assert
      expect(saveCalls).toEqual(['lista-corte-CLI-001-2026-11-05.pdf']);
      expect(outputCalls).toEqual(['arraybuffer']);
      expect(
        textCalls.some((c) => c.text === 'Credi · Lista de pago al corte' && c.x === 40 && c.y === 44),
      ).toBeTrue();
      expect(
        textCalls.some((c) => c.text === 'Total a pagar: S/ 25.02' && c.x === 40),
      ).toBeTrue();

      textCalls = [];
      service.exportCutoffStatement({
        ...detail,
        overdueCompensatoryInterest: 0.34,
        totalPayable: 25.36,
      });
      expect(
        textCalls.some((c) => c.text === 'Interés compensatorio por atraso: S/ 0.34' && c.x === 40),
      ).toBeTrue();
    });

    it('should generate and intercept PDF save/output for store account statement with CUOTAS and PAGO_UNICO rows', () => {
      // Arrange
      const statement = sampleStatement;

      // Act
      service.exportAccountStatement(statement);

      // Assert
      expect(saveCalls).toEqual(['estado-cuenta-CLI-001.pdf']);
      expect(outputCalls).toEqual(['arraybuffer']);
      expect(
        textCalls.some((c) => c.text === 'Credi · Estado de cuenta' && c.x === 40 && c.y === 44),
      ).toBeTrue();
      expect(
        textCalls.some(
          (c) =>
            c.text === 'Cliente: Maria Mendoza (CLI-001) · Doc.: 72819043' &&
            c.x === 40 &&
            c.y === 82,
        ),
      ).toBeTrue();
    });

    it('should generate and intercept PDF save/output for client portal account statement', () => {
      // Arrange
      const account = sampleClientAccount;

      // Act
      service.exportClientAccountStatement(account);

      // Assert
      expect(saveCalls).toEqual(['mi-estado-cuenta-CLI-001.pdf']);
      expect(outputCalls).toEqual(['arraybuffer']);
      expect(
        textCalls.some((c) => c.text === 'Credi · Mi estado de cuenta' && c.x === 40 && c.y === 44),
      ).toBeTrue();
      expect(
        textCalls.some(
          (c) =>
            c.text === 'Titular: Maria Mendoza (CLI-001) · Doc.: 72819043' &&
            c.x === 40 &&
            c.y === 82,
        ),
      ).toBeTrue();
    });
  });

  describe('BadPathTests', () => {
    it('should render cutoff, account, and client statements without throwing when line item lists are empty', () => {
      // Arrange
      const emptyCutoff: CutoffDetail = { ...sampleCutoff, items: [] };
      const emptyStatement: AccountStatement = { ...sampleStatement, purchases: [] };
      const emptyClientAccount: ClientAccountView = { ...sampleClientAccount, purchases: [] };

      // Act
      const exportAll = () => {
        service.exportCutoffStatement(emptyCutoff);
        service.exportAccountStatement(emptyStatement);
        service.exportClientAccountStatement(emptyClientAccount);
      };

      // Assert
      expect(exportAll).not.toThrow();
      expect(saveCalls.length).toBe(3);
      expect(outputCalls.length).toBe(3);
    });
  });

  describe('NeutralPathTests', () => {
    it('should format USD currency labels cleanly across exported PDF documents', () => {
      // Arrange
      const usdCutoff: CutoffDetail = {
        ...sampleCutoff,
        currency: 'USD',
        totalPayable: 99.5,
      };
      const usdAccount: ClientAccountView = {
        ...sampleClientAccount,
        currency: 'USD',
        creditLimit: 1000,
        availableCredit: 900.5,
      };

      // Act
      service.exportCutoffStatement(usdCutoff);
      service.exportClientAccountStatement(usdAccount);

      // Assert
      expect(
        textCalls.some((c) => c.text === 'Total a pagar: US$ 99.50' && c.x === 40),
      ).toBeTrue();
      expect(
        textCalls.some(
          (c) =>
            c.text === 'Línea: US$ 1,000.00   ·   Disponible: US$ 900.50' &&
            c.x === 40 &&
            c.y === 98,
        ),
      ).toBeTrue();
    });

    it('should print Por vencer line when upcomingCutoffsTotal > 0 and export receiptCode folio (C-02, B-02)', () => {
      // Arrange
      const stmtWithUpcoming: AccountStatement = {
        ...sampleStatement,
        totalDueToday: 0,
        upcomingCutoffsTotal: 281.98,
        nextUpcomingDueDate: '2026-12-05',
        payments: [
          {
            paymentId: 'pay-uuid-1',
            receiptCode: 'PAG-0001',
            cutoffDate: '2026-10-25',
            paymentDateTime: '2026-11-10T10:00:00',
            currency: 'PEN',
            totalAmount: 142.85,
            mora: 0.07,
            interesCompensatorio: 4.75,
            capital: 138.03,
            paymentMethod: 'EFECTIVO',
            operationNumber: null,
          },
        ],
      };
      const clientWithUpcoming: ClientAccountView = {
        ...sampleClientAccount,
        totalDueToday: 0,
        upcomingCutoffsTotal: 281.98,
        nextUpcomingDueDate: '2026-12-05',
      };

      // Act
      service.exportAccountStatement(stmtWithUpcoming);
      service.exportClientAccountStatement(clientWithUpcoming);
      service.exportPaymentReceipt({
        paymentId: 'pay-uuid-1',
        receiptCode: 'PAG-0001',
        cutOffId: 'cut-1',
        storeName: 'Bodega Don Jose',
        clientId: 'cli-1',
        clientCode: 'CLI-001',
        clientName: 'Maria Mendoza',
        documentNumber: '72819043',
        currency: 'PEN',
        paymentDateTime: '2026-11-10T10:00:00',
        paymentMethod: 'EFECTIVO',
        operationNumber: null,
        allocation: { mora: 0.07, interesCompensatorio: 4.75, capital: 138.03, total: 142.85 },
        remainingCutoffBalance: 0,
        availableCreditAfterPayment: 218.02,
      });

      // Assert
      expect(
        textCalls.some((c) => c.text === 'Por vencer (Vence 05/12/2026): S/ 281.98'),
      ).toBeTrue();
      expect(
        textCalls.some((c) => c.text === 'Credi · Comprobante de pago PAG-0001'),
      ).toBeTrue();
      expect(saveCalls).toContain('comprobante-PAG-0001.pdf');
    });
  });
});
