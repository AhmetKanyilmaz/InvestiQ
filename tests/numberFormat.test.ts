import { describe, it, expect } from 'vitest';
import {
  formatCurrencyTR,
  formatLiveNumericInputTR,
  formatNumberTR,
  formatPercentTR,
  formatQuantityTR,
  numberToTurkishInput,
  parseTurkishNumber,
} from '../src/utils/numberFormat';

describe('Turkish (tr-TR) Number & Currency Formatting', () => {
  it('formats integers, decimals, and TRY currency using tr-TR conventions', () => {
    expect(formatNumberTR(25000)).toBe('25.000');
    expect(formatNumberTR(1250000)).toBe('1.250.000');
    expect(formatNumberTR(25000.5, { minimumFractionDigits: 2, maximumFractionDigits: 2 })).toBe('25.000,50');

    expect(formatCurrencyTR(25000)).toBe('₺25.000,00');
    expect(formatCurrencyTR(25000.5)).toBe('₺25.000,50');
    expect(formatCurrencyTR(-1250.75)).toBe('-₺1.250,75');
    expect(formatCurrencyTR(500, { showSign: true })).toBe('+₺500,00');
    expect(formatPercentTR(1.25)).toBe('1,25');
  });

  it('preserves high decimal precision for crypto and fractional investment quantities', () => {
    expect(formatQuantityTR(0.0025, 8)).toBe('0,0025');
    expect(formatQuantityTR(0.00001234, 8)).toBe('0,00001234');
    expect(formatQuantityTR(1250.5, 8)).toBe('1.250,5');
  });

  it('formats live user input with thousand separators and decimal comma', () => {
    expect(formatLiveNumericInputTR('25000', 2)).toBe('25.000');
    expect(formatLiveNumericInputTR('1250000', 2)).toBe('1.250.000');
    expect(formatLiveNumericInputTR('25000,', 2)).toBe('25.000,');
    expect(formatLiveNumericInputTR('25000,5', 2)).toBe('25.000,5');
    expect(formatLiveNumericInputTR('25000,50', 2)).toBe('25.000,50');
    expect(formatLiveNumericInputTR('25000,5099', 2)).toBe('25.000,50');
    expect(formatLiveNumericInputTR('0,0025', 8)).toBe('0,0025');
    // Pasted US decimal format
    expect(formatLiveNumericInputTR('25000.50', 2)).toBe('25.000,50');
    expect(formatLiveNumericInputTR('0.0025', 8)).toBe('0,0025');
    // Pasted Turkish formatted string with ₺
    expect(formatLiveNumericInputTR('₺1.250.000,75', 2)).toBe('1.250.000,75');
    // Strips letters
    expect(formatLiveNumericInputTR('25a000b', 2)).toBe('25.000');
  });

  it('parses Turkish formatted strings back into exact numeric values for DB storage', () => {
    expect(parseTurkishNumber('25.000')).toBe(25000);
    expect(parseTurkishNumber('1.250.000')).toBe(1250000);
    expect(parseTurkishNumber('25.000,50')).toBe(25000.5);
    expect(parseTurkishNumber('₺25.000,00')).toBe(25000);
    expect(parseTurkishNumber('0,0025')).toBe(0.0025);
    expect(parseTurkishNumber('0,00001234')).toBe(0.00001234);
    expect(parseTurkishNumber('')).toBeNull();
    expect(parseTurkishNumber('abc')).toBeNull();
    expect(numberToTurkishInput(25000.5, 2)).toBe('25.000,5');
  });
});
