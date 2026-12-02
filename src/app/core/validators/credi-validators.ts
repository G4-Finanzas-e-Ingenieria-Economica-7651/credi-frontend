import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Allowed pattern for non-cash digital payment operation numbers (Yape/Plin/POS). */
export const DIGITAL_OPERATION_NUMBER_PATTERN = /^[A-Za-z0-9-]{4,40}$/;

const DNI_PATTERN = /^\d{8}$/;
const CE_PATTERN = /^[A-Za-z0-9]{9,12}$/;
const OTHER_DOC_PATTERN = /^[A-Za-z0-9-]{6,20}$/;
const RUC_PATTERN = /^\d{11}$/;
const PERUVIAN_PHONE_PATTERN = /^(?:\+?51[\s-]?)?9\d{2}[\s-]?\d{3}[\s-]?\d{3}$/;
const PERSON_NAME_PATTERN = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü][A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]{0,119}$/;
const USERNAME_PATTERN = /^[A-Za-z0-9._@-]{3,120}$/;
const PRODUCT_CODE_PATTERN = /^[A-Za-z0-9-]{2,30}$/;

function trimmedRegexValidator(pattern: RegExp, errorKey: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw: unknown = control.value;
    if (raw === null || raw === undefined || String(raw) === '') {
      return null;
    }
    const value = String(raw).trim();
    return pattern.test(value) ? null : { [errorKey]: true };
  };
}

/**
 * Checks whether a trimmed electronic operation/voucher number satisfies Credi format rules.
 *
 * @param value Raw or trimmed operation number string.
 * @returns True when value matches 4-40 alphanumeric or hyphen characters.
 */
export function isValidDigitalOperationNumber(value: string): boolean {
  return DIGITAL_OPERATION_NUMBER_PATTERN.test(value.trim());
}

/**
 * Rejects whitespace-only non-empty strings while letting Validators.required own truly empty inputs.
 *
 * @returns Angular ValidatorFn producing `{ required: true }` for whitespace-only strings.
 */
export function trimmedNonBlankValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw: unknown = control.value;
    if (raw === null || raw === undefined || String(raw) === '') {
      return null;
    }
    return String(raw).trim().length > 0 ? null : { required: true };
  };
}

/**
 * Validates that a Peruvian taxpayer identification number (RUC) consists of exactly 11 digits.
 * Empty values pass so required enforcement remains controlled by Validators.required.
 *
 * @returns Angular ValidatorFn producing `{ invalidRuc: true }` when non-empty input is malformed.
 */
export function rucValidator(): ValidatorFn {
  return trimmedRegexValidator(RUC_PATTERN, 'invalidRuc');
}

/**
 * Validates a customer identity document number matching backend rules:
 * DNI -> 8 numeric digits; CE -> 9-12 alphanumeric chars; OTRO -> 6-20 alphanumeric/hyphen chars.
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
      return DNI_PATTERN.test(value) ? null : { invalidDocumentNumber: true };
    }
    if (docType === 'CE') {
      return CE_PATTERN.test(value) ? null : { invalidDocumentNumber: true };
    }
    return OTHER_DOC_PATTERN.test(value) ? null : { invalidDocumentNumber: true };
  };
}

/**
 * Validates a Peruvian mobile phone number (9 digits starting with 9, optional +51 prefix and spaces/hyphens).
 *
 * @returns Angular ValidatorFn producing `{ invalidPhone: true }` on invalid phone numbers.
 */
export function peruvianPhoneValidator(): ValidatorFn {
  return trimmedRegexValidator(PERUVIAN_PHONE_PATTERN, 'invalidPhone');
}

/**
 * Validates a personal name or surname supporting Spanish diacritics, spaces, apostrophes, dots, and hyphens.
 *
 * @returns Angular ValidatorFn producing `{ invalidPersonName: true }` when malformed.
 */
export function personNameValidator(): ValidatorFn {
  return trimmedRegexValidator(PERSON_NAME_PATTERN, 'invalidPersonName');
}

/**
 * Validates a portal username (3 to 120 characters: letters, digits, dot, underscore, @, hyphen).
 *
 * @returns Angular ValidatorFn producing `{ invalidUsername: true }` when malformed.
 */
export function usernameValidator(): ValidatorFn {
  return trimmedRegexValidator(USERNAME_PATTERN, 'invalidUsername');
}

/**
 * Validates a catalog product code (2 to 30 alphanumeric or hyphen characters).
 *
 * @returns Angular ValidatorFn producing `{ invalidProductCode: true }` when malformed.
 */
export function productCodeValidator(): ValidatorFn {
  return trimmedRegexValidator(PRODUCT_CODE_PATTERN, 'invalidProductCode');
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
 * Cross-field FormGroup validator requiring a valid operation/voucher number for non-cash collections.
 * Cash tenders ('EFECTIVO') do not require an electronic operation reference.
 *
 * @param methodKey Control name holding the PaymentMethod value (default 'paymentMethod').
 * @param operationKey Control name holding the electronic operation code (default 'operationNumber').
 * @returns Angular ValidatorFn producing `{ operationNumberRequired: true }` or `{ invalidOperationNumber: true }`.
 */
export function digitalPaymentOperationValidator(
  methodKey = 'paymentMethod',
  operationKey = 'operationNumber',
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const method = String(group.get(methodKey)?.value ?? '').trim();
    const operationNumber = String(group.get(operationKey)?.value ?? '').trim();
    if (method === 'YAPE_PLIN' || method === 'POS') {
      if (operationNumber.length === 0) {
        return { operationNumberRequired: true };
      }
      if (!isValidDigitalOperationNumber(operationNumber)) {
        return { invalidOperationNumber: true };
      }
    }
    return null;
  };
}
