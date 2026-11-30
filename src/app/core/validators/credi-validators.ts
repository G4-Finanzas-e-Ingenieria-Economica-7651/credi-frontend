import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Validates that a Peruvian taxpayer identification number (RUC) consists of exactly 11 digits.
 * Empty values pass so required enforcement remains controlled by Validators.required.
 *
 * @returns Angular ValidatorFn producing `{ invalidRuc: true }` when non-empty input is malformed.
 */
export function rucValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw: unknown = control.value;
    if (raw === null || raw === undefined || String(raw) === '') {
      return null;
    }
    const value = String(raw).trim();
    return /^\d{11}$/.test(value) ? null : { invalidRuc: true };
  };
}

/**
 * Validates a customer identity document number according to Peruvian DNI (8 numeric digits)
 * or foreign card / passport rules (8 to 20 alphanumeric characters).
 * When attached inside a FormGroup holding a document type control, DNI enforces 8 digits strictly.
 *
 * @param docTypeKey Optional sibling control name holding the document type ('DNI' | 'CE' | 'OTRO').
 * @returns Angular ValidatorFn producing `{ invalidDocumentNumber: true }` on format violation.
 */
export function documentNumberValidator(docTypeKey = 'documentType'): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw: unknown = control.value;
    if (raw === null || raw === undefined || String(raw) === '') {
      return null;
    }
    const value = String(raw).trim();
    const docType = String(control.parent?.get(docTypeKey)?.value ?? '').trim();
    if (docType === 'DNI') {
      return /^\d{8}$/.test(value) ? null : { invalidDocumentNumber: true };
    }
    return /^[A-Za-z0-9]{8,20}$/.test(value) ? null : { invalidDocumentNumber: true };
  };
}

/**
 * Cross-field FormGroup validator enforcing that credit list price is greater than or equal to cash price.
 * Matches catalog pricing rules where financing markup cannot undercut immediate cash settlement.
 *
 * @param cashKey Control name for the cash unit price (default 'cashPrice').
 * @param creditKey Control name for the credit list price (default 'creditPrice').
 * @returns Angular ValidatorFn producing `{ creditBelowCash: true }` when credit < cash.
 */
export function creditPriceGteCashPriceValidator(
  cashKey = 'cashPrice',
  creditKey = 'creditPrice',
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const cashRaw: unknown = group.get(cashKey)?.value;
    const creditRaw: unknown = group.get(creditKey)?.value;
    if (
      cashRaw === null ||
      cashRaw === undefined ||
      cashRaw === '' ||
      creditRaw === null ||
      creditRaw === undefined ||
      creditRaw === ''
    ) {
      return null;
    }
    const cash = Number(cashRaw);
    const credit = Number(creditRaw);
    if (!Number.isFinite(cash) || !Number.isFinite(credit)) {
      return null;
    }
    return credit < cash ? { creditBelowCash: true } : null;
  };
}

/**
 * Validates that a percentage interest rate does not exceed the active BCRP regulatory ceiling.
 * Exact boundary equality with maxTeaPercent is permitted under Circular 0008-2021-BCRP rules.
 *
 * @param maxTeaPercent Maximum permitted annual effective rate expressed as a percentage (e.g. 114.68).
 * @returns Angular ValidatorFn producing `{ rateCapExceeded: { max, actual } }` when exceeded.
 */
export function rateCapValidator(maxTeaPercent: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw: unknown = control.value;
    if (raw === null || raw === undefined || String(raw).trim() === '') {
      return null;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || !Number.isFinite(maxTeaPercent)) {
      return null;
    }
    return value > maxTeaPercent ? { rateCapExceeded: { max: maxTeaPercent, actual: value } } : null;
  };
}

/**
 * Cross-field FormGroup validator requiring an operation/voucher number for non-cash collections.
 * Cash tenders ('EFECTIVO') do not require an electronic operation reference.
 *
 * @param methodKey Control name holding the PaymentMethod value (default 'paymentMethod').
 * @param operationKey Control name holding the electronic operation code (default 'operationNumber').
 * @returns Angular ValidatorFn producing `{ operationNumberRequired: true }` when missing on YAPE_PLIN/POS.
 */
export function digitalPaymentOperationValidator(
  methodKey = 'paymentMethod',
  operationKey = 'operationNumber',
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const method = String(group.get(methodKey)?.value ?? '').trim();
    const operationNumber = String(group.get(operationKey)?.value ?? '').trim();
    if ((method === 'YAPE_PLIN' || method === 'POS') && operationNumber.length === 0) {
      return { operationNumberRequired: true };
    }
    return null;
  };
}
