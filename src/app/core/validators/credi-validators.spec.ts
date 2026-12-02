/**
 * Unit test suite verifying production Angular reactive form validators in credi-validators.ts.
 * Covers Peruvian RUC/DNI/CE validation, catalog pricing, BCRP rate caps, and digital voucher rules.
 */
import { FormBuilder, Validators } from '@angular/forms';
import {
  creditPriceGteCashPriceValidator,
  digitalPaymentOperationValidator,
  documentNumberValidator,
  isValidDigitalOperationNumber,
  personNameValidator,
  peruvianPhoneValidator,
  productCodeValidator,
  rateCapValidator,
  rucValidator,
  trimmedNonBlankValidator,
  usernameValidator,
} from './credi-validators';

describe('Credi Production Validators', () => {
  let fb: FormBuilder;

  beforeEach(() => {
    fb = new FormBuilder();
  });

  describe('GoodPathTests', () => {
    it('should accept valid 11-digit RUC, 8-digit DNI, 9-12 alphanumeric CE, and 6-20 alphanumeric/hyphen OTRO documents', () => {
      // Arrange
      const form = fb.group({
        ruc: ['20123456789', [Validators.required, rucValidator()]],
        documentType: ['DNI', [Validators.required]],
        documentNumber: ['72819043', [Validators.required, documentNumberValidator()]],
      });
      const ceForm = fb.group({
        documentType: ['CE', [Validators.required]],
        documentNumber: ['CE00123456', [Validators.required, documentNumberValidator()]],
      });
      const otroForm = fb.group({
        documentType: ['OTRO', [Validators.required]],
        documentNumber: ['AB-123456', [Validators.required, documentNumberValidator()]],
      });

      // Act
      const storeValid = form.valid;
      const ceValid = ceForm.valid;
      const otroValid = otroForm.valid;

      // Assert
      expect(storeValid).toBeTrue();
      expect(ceValid).toBeTrue();
      expect(otroValid).toBeTrue();
      expect(form.get('ruc')?.errors).toBeNull();
      expect(form.get('documentNumber')?.errors).toBeNull();
    });

    it('should accept valid Peruvian phones, person names, usernames, product codes, and non-blank text', () => {
      // Arrange
      const phoneControl = fb.control('+51 987 654 321', [peruvianPhoneValidator()]);
      const localPhoneControl = fb.control('987654321', [peruvianPhoneValidator()]);
      const nameControl = fb.control("María José O'Connor-Pérez", [personNameValidator()]);
      const usernameControl = fb.control('maria.mendoza_01', [usernameValidator()]);
      const productCodeControl = fb.control('ELE-001', [productCodeValidator()]);
      const nonBlankControl = fb.control('  Arroz superior  ', [trimmedNonBlankValidator()]);

      // Assert
      expect(phoneControl.valid).toBeTrue();
      expect(localPhoneControl.valid).toBeTrue();
      expect(nameControl.valid).toBeTrue();
      expect(usernameControl.valid).toBeTrue();
      expect(productCodeControl.valid).toBeTrue();
      expect(nonBlankControl.valid).toBeTrue();
      expect(isValidDigitalOperationNumber('OP-778219')).toBeTrue();
    });

    it('should accept creditPrice > cashPrice and interest rate within BCRP ceiling', () => {
      // Arrange
      const catalogForm = fb.group(
        {
          cashPrice: [10.0, [Validators.required, Validators.min(0.01)]],
          creditPrice: [11.5, [Validators.required, Validators.min(0.01)]],
        },
        { validators: creditPriceGteCashPriceValidator() },
      );
      const customCatalogForm = fb.group(
        {
          contado: [23.5],
          credito: [24.5],
        },
        { validators: creditPriceGteCashPriceValidator('contado', 'credito') },
      );
      const compRateControl = fb.control(18.5, [Validators.required, rateCapValidator(114.68)]);

      // Act
      const catalogValid = catalogForm.valid;
      const customValid = customCatalogForm.valid;
      const rateValid = compRateControl.valid;

      // Assert
      expect(catalogValid).toBeTrue();
      expect(customValid).toBeTrue();
      expect(rateValid).toBeTrue();
    });

    it('should accept non-blank operation number for YAPE_PLIN and POS collections', () => {
      // Arrange
      const yapeForm = fb.group(
        {
          paymentMethod: ['YAPE_PLIN', [Validators.required]],
          operationNumber: ['OP-778219'],
        },
        { validators: digitalPaymentOperationValidator() },
      );
      const posForm = fb.group(
        {
          method: ['POS'],
          voucher: ['VOUCH-102'],
        },
        { validators: digitalPaymentOperationValidator('method', 'voucher') },
      );

      // Act
      const yapeValid = yapeForm.valid;
      const posValid = posForm.valid;

      // Assert
      expect(yapeValid).toBeTrue();
      expect(posValid).toBeTrue();
    });
  });

  describe('BadPathTests', () => {
    it('should reject malformed, short, long, or blank-spaced RUC values', () => {
      // Arrange
      const shortRuc = fb.control('2012345', [rucValidator()]);
      const longRuc = fb.control('201234567890', [rucValidator()]);
      const alphaRuc = fb.control('2012345678A', [rucValidator()]);
      const spacedRuc = fb.control('   ', [rucValidator()]);

      // Act
      const shortErr = shortRuc.errors;
      const longErr = longRuc.errors;
      const alphaErr = alphaRuc.errors;
      const spacedErr = spacedRuc.errors;

      // Assert
      expect(shortErr).toEqual({ invalidRuc: true });
      expect(longErr).toEqual({ invalidRuc: true });
      expect(alphaErr).toEqual({ invalidRuc: true });
      expect(spacedErr).toEqual({ invalidRuc: true });
    });

    it('should reject invalid DNI, CE outside 9-12 alphanumeric, and OTRO outside 6-20 alphanumeric/hyphen', () => {
      // Arrange
      const dniShortGroup = fb.group({
        documentType: ['DNI'],
        documentNumber: ['', [documentNumberValidator()]],
      });
      const dniAlphaGroup = fb.group({
        documentType: ['DNI'],
        documentNumber: ['', [documentNumberValidator()]],
      });
      const ceShortGroup = fb.group({
        documentType: ['CE'],
        documentNumber: ['', [documentNumberValidator()]],
      });
      const ceTooLongGroup = fb.group({
        documentType: ['CE'],
        documentNumber: ['', [documentNumberValidator()]],
      });
      const ceHyphenGroup = fb.group({
        documentType: ['CE'],
        documentNumber: ['', [documentNumberValidator()]],
      });
      const standaloneShort = fb.control('12345', [documentNumberValidator()]);
      const standaloneTooLong = fb.control('A'.repeat(21), [documentNumberValidator()]);
      const standaloneSymbol = fb.control('AB_123456', [documentNumberValidator()]);

      // Act
      dniShortGroup.get('documentNumber')?.setValue('7281904');
      dniAlphaGroup.get('documentNumber')?.setValue('7281904A');
      ceShortGroup.get('documentNumber')?.setValue('CE123456');
      ceTooLongGroup.get('documentNumber')?.setValue('CE12345678901');
      ceHyphenGroup.get('documentNumber')?.setValue('CE-1234567');
      const shortDniErr = dniShortGroup.get('documentNumber')?.errors;
      const alphaDniErr = dniAlphaGroup.get('documentNumber')?.errors;
      const shortCeErr = ceShortGroup.get('documentNumber')?.errors;
      const longCeErr = ceTooLongGroup.get('documentNumber')?.errors;
      const hyphenCeErr = ceHyphenGroup.get('documentNumber')?.errors;
      const standaloneShortErr = standaloneShort.errors;
      const standaloneTooLongErr = standaloneTooLong.errors;
      const standaloneSymbolErr = standaloneSymbol.errors;

      // Assert
      expect(shortDniErr).toEqual({ invalidDocumentNumber: true });
      expect(alphaDniErr).toEqual({ invalidDocumentNumber: true });
      expect(shortCeErr).toEqual({ invalidDocumentNumber: true });
      expect(longCeErr).toEqual({ invalidDocumentNumber: true });
      expect(hyphenCeErr).toEqual({ invalidDocumentNumber: true });
      expect(standaloneShortErr).toEqual({ invalidDocumentNumber: true });
      expect(standaloneTooLongErr).toEqual({ invalidDocumentNumber: true });
      expect(standaloneSymbolErr).toEqual({ invalidDocumentNumber: true });
    });

    it('should reject invalid phones with letters, malformed person names, usernames, product codes, and whitespace-only text', () => {
      // Arrange
      const phoneWithLetters = fb.control('+51 987 654 321sasd', [peruvianPhoneValidator()]);
      const landlinePhone = fb.control('014445566', [peruvianPhoneValidator()]);
      const numericName = fb.control('12345', [personNameValidator()]);
      const symbolName = fb.control('Maria @ Perez', [personNameValidator()]);
      const shortUsername = fb.control('ab', [usernameValidator()]);
      const spacedUsername = fb.control('maria mendoza', [usernameValidator()]);
      const shortCode = fb.control('A', [productCodeValidator()]);
      const invalidCode = fb.control('ABA 014!', [productCodeValidator()]);
      const blankText = fb.control('   ', [trimmedNonBlankValidator()]);

      // Assert
      expect(phoneWithLetters.errors).toEqual({ invalidPhone: true });
      expect(landlinePhone.errors).toEqual({ invalidPhone: true });
      expect(numericName.errors).toEqual({ invalidPersonName: true });
      expect(symbolName.errors).toEqual({ invalidPersonName: true });
      expect(shortUsername.errors).toEqual({ invalidUsername: true });
      expect(spacedUsername.errors).toEqual({ invalidUsername: true });
      expect(shortCode.errors).toEqual({ invalidProductCode: true });
      expect(invalidCode.errors).toEqual({ invalidProductCode: true });
      expect(blankText.errors).toEqual({ required: true });
    });

    it('should reject creditPrice < cashPrice and rates exceeding BCRP ceilings', () => {
      // Arrange
      const catalogForm = fb.group(
        {
          cashPrice: [20.0],
          creditPrice: [18.0],
        },
        { validators: creditPriceGteCashPriceValidator() },
      );
      const compRateControl = fb.control(114.69, [rateCapValidator(114.68)]);
      const moraRateControl = fb.control(17.21, [rateCapValidator(17.2)]);

      // Act
      const catalogErrors = catalogForm.errors;
      const compRateErrors = compRateControl.errors;
      const moraRateErrors = moraRateControl.errors;

      // Assert
      expect(catalogErrors).toEqual({ creditBelowCash: true });
      expect(compRateErrors).toEqual({ rateCapExceeded: { max: 114.68, actual: 114.69 } });
      expect(moraRateErrors).toEqual({ rateCapExceeded: { max: 17.2, actual: 17.21 } });
    });

    it('should reject missing, whitespace-only, or malformed operationNumber for YAPE_PLIN and POS', () => {
      // Arrange
      const yapeForm = fb.group(
        {
          paymentMethod: ['YAPE_PLIN'],
          operationNumber: [''],
        },
        { validators: digitalPaymentOperationValidator() },
      );
      const posForm = fb.group(
        {
          paymentMethod: ['POS'],
          operationNumber: ['   '],
        },
        { validators: digitalPaymentOperationValidator() },
      );
      const shortOpForm = fb.group(
        {
          paymentMethod: ['YAPE_PLIN'],
          operationNumber: ['12'],
        },
        { validators: digitalPaymentOperationValidator() },
      );
      const symbolOpForm = fb.group(
        {
          paymentMethod: ['POS'],
          operationNumber: ['OP 123@'],
        },
        { validators: digitalPaymentOperationValidator() },
      );

      // Act
      const yapeErrors = yapeForm.errors;
      const posErrors = posForm.errors;
      const shortOpErrors = shortOpForm.errors;
      const symbolOpErrors = symbolOpForm.errors;

      // Assert
      expect(yapeErrors).toEqual({ operationNumberRequired: true });
      expect(posErrors).toEqual({ operationNumberRequired: true });
      expect(shortOpErrors).toEqual({ invalidOperationNumber: true });
      expect(symbolOpErrors).toEqual({ invalidOperationNumber: true });
      expect(isValidDigitalOperationNumber('OP_12')).toBeFalse();
    });
  });

  describe('NeutralPathTests', () => {
    it('should allow equal credit/cash prices, exact BCRP boundary rates, and cash without operation number', () => {
      // Arrange
      const catalogForm = fb.group(
        {
          cashPrice: [15.0],
          creditPrice: [15.0],
        },
        { validators: creditPriceGteCashPriceValidator() },
      );
      const exactCompCap = fb.control(114.68, [rateCapValidator(114.68)]);
      const zeroRate = fb.control(0, [rateCapValidator(114.68)]);
      const cashPaymentForm = fb.group(
        {
          paymentMethod: ['EFECTIVO'],
          operationNumber: [''],
        },
        { validators: digitalPaymentOperationValidator() },
      );

      // Act
      const catalogValid = catalogForm.valid;
      const exactCapValid = exactCompCap.valid;
      const zeroRateValid = zeroRate.valid;
      const cashValid = cashPaymentForm.valid;

      // Assert
      expect(catalogValid).toBeTrue();
      expect(exactCapValid).toBeTrue();
      expect(zeroRateValid).toBeTrue();
      expect(cashValid).toBeTrue();
    });

    it('should return null on empty or non-finite values so Validators.required handles presence', () => {
      // Arrange
      const emptyRuc = fb.control('', [rucValidator()]);
      const nullDoc = fb.control(null, [documentNumberValidator()]);
      const emptyPricesForm = fb.group(
        {
          cashPrice: [20.0],
          creditPrice: [null as number | null],
        },
        { validators: creditPriceGteCashPriceValidator() },
      );
      const nanPricesForm = fb.group(
        {
          cashPrice: ['abc'],
          creditPrice: [10],
        },
        { validators: creditPriceGteCashPriceValidator() },
      );
      const emptyRate = fb.control('', [rateCapValidator(114.68)]);
      const nanRate = fb.control('invalid', [rateCapValidator(114.68)]);

      // Act
      const results = [
        emptyRuc.errors,
        nullDoc.errors,
        emptyPricesForm.errors,
        nanPricesForm.errors,
        emptyRate.errors,
        nanRate.errors,
      ];

      // Assert
      expect(results).toEqual([null, null, null, null, null, null]);
    });
  });
});
