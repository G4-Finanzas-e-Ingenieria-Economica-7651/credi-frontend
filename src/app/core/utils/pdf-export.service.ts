import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AccountPurchaseItem,
  AccountStatement,
  ClientAccountView,
  CurrencyCode,
  CutoffDetail,
  PaymentReceipt,
} from '../models/domain.models';
import { formatInstallmentPlanLabel } from '../../shared/utils/ops-format.util';
import {
  formatCurrency,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatRatePercent,
} from './format.util';

/**
 * Service responsible for exporting real paper-ledger PDF statements using jsPDF.
 */
@Injectable({ providedIn: 'root' })
export class PdfExportService {
  /**
   * Downloads a cutoff payment statement PDF matching the store's generated cutoff list.
   *
   * @param detail Cutoff statement detail returned by the backend.
   */
  public exportCutoffStatement(detail: CutoffDetail): void {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(17, 106, 75);
    doc.text('Credi · Lista de pago al corte', 40, 44);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(17, 24, 39);
    doc.text(`Comercio: ${detail.storeName}`, 40, 66);
    doc.text(`Cliente: ${detail.clientName} (${detail.clientCode})`, 40, 82);
    doc.text(
      `Corte: ${formatDateTimeDDMMYYYY(detail.cutoffDateTime)}   ·   Pagar hasta: ${formatDateDDMMYYYY(detail.paymentDueDate)}`,
      40,
      98,
    );
    doc.text(
      `TEA Compensatoria: ${formatRatePercent(detail.compAnnualRateDecimal, 2)}   ·   TEA Moratoria: ${formatRatePercent(detail.moraAnnualRateDecimal, 2)}`,
      40,
      114,
    );

    autoTable(doc, {
      startY: 132,
      head: [['Fecha', 'Ticket', 'Concepto', 'Capital', 'Interés', 'Total']],
      body: detail.items.map((item) => [
        formatDateDDMMYYYY(item.purchaseDate),
        item.ticketCode,
        `${item.description} (${item.modalityLabel})`,
        formatCurrency(item.principal, detail.currency),
        formatCurrency(item.interest, detail.currency),
        formatCurrency(item.total, detail.currency),
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [17, 106, 75], textColor: 255 },
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
      },
    });

    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 240;
    let cursorY = finalY + 24;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    if ((detail.overdueCompensatoryInterest ?? 0) > 0) {
      doc.text(
        `Interés compensatorio por atraso: ${formatCurrency(detail.overdueCompensatoryInterest ?? 0, detail.currency)}`,
        40,
        cursorY,
      );
      cursorY += 18;
    }
    doc.text(
      `Intereses por mora (ítem aparte): ${formatCurrency(detail.lateFeeInterest, detail.currency)}`,
      40,
      cursorY,
    );
    cursorY += 20;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Total a pagar: ${formatCurrency(detail.totalPayable, detail.currency)}`, 40, cursorY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(75, 85, 99);
    doc.text(
      'Base comercial 360 días. Pago total obligatorio (Art. 1221 C.C.). Prelación legal: mora, interés y capital (Art. 1257 C.C.).',
      40,
      cursorY + 22,
    );

    doc.save(`lista-corte-${detail.clientCode}-${detail.paymentDueDate}.pdf`);
  }

  /**
   * Downloads a merchant-view client account statement PDF.
   *
   * @param statement Account statement returned by /api/store/clients/:id/statement.
   */
  public exportAccountStatement(statement: AccountStatement): void {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(17, 106, 75);
    doc.text('Credi · Estado de cuenta', 40, 44);

    const currency = statement.client.currency;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(17, 24, 39);
    doc.text(`Comercio: ${statement.storeName}`, 40, 66);
    doc.text(
      `Cliente: ${statement.client.fullName} (${statement.client.clientCode}) · Doc.: ${statement.client.documentNumber}`,
      40,
      82,
    );
    doc.text(`Consulta: ${formatDateDDMMYYYY(statement.queryDate)}`, 40, 98);
    doc.text(
      `Línea: ${formatCurrency(statement.creditLine, currency)}   ·   Disponible: ${formatCurrency(statement.availableCredit, currency)}`,
      40,
      114,
    );

    autoTable(doc, {
      startY: 132,
      head: [['Orden legal de imputación (Art. 1257 C.C.)', 'Importe']],
      body: [
        ['1. Interés moratorio', formatCurrency(statement.imputationBreakdown.mora, currency)],
        ['2. Interés compensatorio', formatCurrency(statement.imputationBreakdown.interesCompensatorio, currency)],
        ['3. Capital exigible', formatCurrency(statement.imputationBreakdown.capital, currency)],
        ['Total a pagar hoy', formatCurrency(statement.totalDueToday, currency)],
      ],
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [17, 106, 75], textColor: 255 },
      columnStyles: { 1: { halign: 'right' } },
    });

    const afterBreakdownY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260;
    let nextTableY = afterBreakdownY + 18;
    if ((statement.upcomingCutoffsTotal ?? 0) > 0) {
      const dueSuffix = statement.nextUpcomingDueDate
        ? ` (Vence ${formatDateDDMMYYYY(statement.nextUpcomingDueDate)})`
        : '';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(75, 85, 99);
      doc.text(
        `Por vencer${dueSuffix}: ${formatCurrency(statement.upcomingCutoffsTotal ?? 0, currency)}`,
        40,
        afterBreakdownY + 16,
      );
      nextTableY = afterBreakdownY + 30;
    } else if ((statement.projectedUpcomingTotal ?? 0) > 0) {
      const dueSuffix = statement.projectedUpcomingDueDate
        ? ` (${formatDateDDMMYYYY(statement.projectedUpcomingDueDate)})`
        : '';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(75, 85, 99);
      doc.text(
        `Próximo vencimiento${dueSuffix}: ${formatCurrency(statement.projectedUpcomingTotal ?? 0, currency)}`,
        40,
        afterBreakdownY + 16,
      );
      nextTableY = afterBreakdownY + 30;
    }

    autoTable(doc, {
      startY: nextTableY,
      head: [['Fecha', 'Ticket', 'Detalle', 'Modalidad', 'Total crédito', 'Estado']],
      body: statement.purchases.map((p) => [
        formatDateDDMMYYYY(p.purchaseDate),
        p.ticketCode,
        p.summaryDescription,
        this.formatPurchaseModality(p, currency),
        formatCurrency(p.totalCredit, currency),
        p.statusLabel,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [17, 24, 39], textColor: 255 },
      columnStyles: { 4: { halign: 'right' } },
    });

    if (statement.payments.length > 0) {
      const afterPurchasesY =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 360;
      autoTable(doc, {
        startY: afterPurchasesY + 18,
        head: [['Comprobante', 'Fecha', 'Medio', 'Total pagado']],
        body: statement.payments.map((pay) => [
          pay.receiptCode || pay.paymentId,
          formatDateTimeDDMMYYYY(pay.paymentDateTime),
          pay.paymentMethod,
          formatCurrency(pay.totalAmount, pay.currency),
        ]),
        styles: { fontSize: 9, cellPadding: 6 },
        headStyles: { fillColor: [17, 106, 75], textColor: 255 },
        columnStyles: { 3: { halign: 'right' } },
      });
    }

    doc.save(`estado-cuenta-${statement.client.clientCode}.pdf`);
  }

  /**
   * Downloads the client-facing account statement PDF from Mi Cuenta.
   *
   * @param account Client account portal snapshot.
   */
  public exportClientAccountStatement(account: ClientAccountView): void {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(17, 106, 75);
    doc.text('Credi · Mi estado de cuenta', 40, 44);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(17, 24, 39);
    doc.text(`Tienda: ${account.storeName}`, 40, 66);
    doc.text(`Titular: ${account.clientFullName} (${account.clientCode}) · Doc.: ${account.documentNumber}`, 40, 82);
    doc.text(
      `Línea: ${formatCurrency(account.creditLimit, account.currency)}   ·   Disponible: ${formatCurrency(account.availableCredit, account.currency)}`,
      40,
      98,
    );

    autoTable(doc, {
      startY: 118,
      head: [['Concepto exigible hoy', 'Monto']],
      body: [
        ['Interés por mora', formatCurrency(account.imputationBreakdown.mora, account.currency)],
        ['Interés compensatorio', formatCurrency(account.imputationBreakdown.interesCompensatorio, account.currency)],
        ['Capital', formatCurrency(account.imputationBreakdown.capital, account.currency)],
        ['Total a pagar hoy', formatCurrency(account.totalDueToday, account.currency)],
      ],
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [17, 106, 75], textColor: 255 },
      columnStyles: { 1: { halign: 'right' } },
    });

    const afterY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 250;
    let nextTableY = afterY + 18;
    if ((account.upcomingCutoffsTotal ?? 0) > 0) {
      const dueSuffix = account.nextUpcomingDueDate
        ? ` (Vence ${formatDateDDMMYYYY(account.nextUpcomingDueDate)})`
        : '';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(75, 85, 99);
      doc.text(
        `Por vencer${dueSuffix}: ${formatCurrency(account.upcomingCutoffsTotal ?? 0, account.currency)}`,
        40,
        afterY + 16,
      );
      nextTableY = afterY + 30;
    } else if ((account.projectedUpcomingTotal ?? 0) > 0) {
      const dueSuffix = account.projectedUpcomingDueDate
        ? ` (${formatDateDDMMYYYY(account.projectedUpcomingDueDate)})`
        : '';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(75, 85, 99);
      doc.text(
        `Próximo vencimiento${dueSuffix}: ${formatCurrency(account.projectedUpcomingTotal ?? 0, account.currency)}`,
        40,
        afterY + 16,
      );
      nextTableY = afterY + 30;
    }

    autoTable(doc, {
      startY: nextTableY,
      head: [['Fecha', 'Ticket', 'Compra', 'Modalidad', 'Total', 'Estado']],
      body: account.purchases.map((p) => [
        formatDateDDMMYYYY(p.purchaseDate),
        p.ticketCode,
        p.summaryDescription,
        this.formatPurchaseModality(p, account.currency),
        formatCurrency(p.totalCredit, account.currency),
        p.statusLabel,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [17, 24, 39], textColor: 255 },
      columnStyles: { 4: { halign: 'right' } },
    });

    doc.save(`mi-estado-cuenta-${account.clientCode}.pdf`);
  }

  /**
   * Downloads an official payment receipt PDF displaying the human-readable folio (PAG-XXXX).
   *
   * @param receipt Official payment confirmation receipt.
   */
  public exportPaymentReceipt(receipt: PaymentReceipt): void {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const folio = receipt.receiptCode || receipt.paymentId;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(17, 106, 75);
    doc.text(`Credi · Comprobante de pago ${folio}`, 40, 44);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(17, 24, 39);
    doc.text(`Comercio: ${receipt.storeName}`, 40, 66);
    doc.text(`Cliente: ${receipt.clientName} (${receipt.clientCode}) · Doc.: ${receipt.documentNumber}`, 40, 82);
    doc.text(
      `Fecha: ${formatDateTimeDDMMYYYY(receipt.paymentDateTime)}   ·   Medio: ${receipt.paymentMethod}`,
      40,
      98,
    );

    autoTable(doc, {
      startY: 118,
      head: [['Imputación legal (Art. 1257 C.C.)', 'Importe']],
      body: [
        ['1. Interés moratorio', formatCurrency(receipt.allocation.mora, receipt.currency)],
        ['2. Interés compensatorio', formatCurrency(receipt.allocation.interesCompensatorio, receipt.currency)],
        ['3. Capital', formatCurrency(receipt.allocation.capital, receipt.currency)],
        ['Total recibido', formatCurrency(receipt.allocation.total, receipt.currency)],
      ],
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [17, 106, 75], textColor: 255 },
      columnStyles: { 1: { halign: 'right' } },
    });

    doc.save(`comprobante-${folio}.pdf`);
  }

  private formatPurchaseModality(purchase: AccountPurchaseItem, currency: CurrencyCode): string {
    if (purchase.modality !== 'CUOTAS') {
      return 'Pago único';
    }
    if (purchase.constantInstallment !== null && purchase.constantInstallment !== undefined) {
      const nonGrace = (purchase.schedule ?? []).filter((row) => !row.isGrace);
      const last = nonGrace.length > 0 ? nonGrace[nonGrace.length - 1].payment : null;
      return formatInstallmentPlanLabel(purchase.installments, purchase.constantInstallment, last, currency);
    }
    return `${purchase.installments} cuotas`;
  }
}
