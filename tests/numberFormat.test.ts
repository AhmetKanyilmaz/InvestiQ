import { describe, it, expect } from 'vitest';
import {
  computeCaretPositionAfterFormat,
  countTokensBeforeCaret,
  formatCurrencyTR,
  formatLiveNumericInputTR,
  formatNumberTR,
  formatPastedNumericInputTR,
  formatPercentTR,
  formatQuantityTR,
  numberToTurkishInput,
  parseTurkishNumber,
} from '../src/utils/numberFormat';

/**
 * Simulates sequential character-by-character keyboard typing into TurkishNumberInput,
 * keeping track of the live formatted string and caret position after every keystroke.
 */
function simulateSequentialTyping(keys: string, maxDecimals = 2): { steps: string[]; finalValue: string; caret: number } {
  let value = '';
  let caret = 0;
  const steps: string[] = [];

  for (const ch of keys) {
    const raw = value.slice(0, caret) + ch + value.slice(caret);
    const tokensBefore = countTokensBeforeCaret(raw, caret + 1);
    value = formatLiveNumericInputTR(raw, maxDecimals);
    caret = computeCaretPositionAfterFormat(value, tokensBefore);
    steps.push(value);
  }

  return { steps, finalValue: value, caret };
}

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

  it('handles sequential keyboard typing for 25000 without misinterpreting thousand dots as decimals', () => {
    const res = simulateSequentialTyping('25000', 2);
    expect(res.steps).toEqual(['2', '25', '250', '2.500', '25.000']);
    expect(res.finalValue).toBe('25.000');
    expect(res.caret).toBe(6);
    expect(parseTurkishNumber(res.finalValue)).toBe(25000);
  });

  it('handles sequential keyboard typing for 1250000, 25000,50, and 0,00001234', () => {
    const million = simulateSequentialTyping('1250000', 2);
    expect(million.steps).toEqual(['1', '12', '125', '1.250', '12.500', '125.000', '1.250.000']);
    expect(parseTurkishNumber(million.finalValue)).toBe(1250000);

    const dec = simulateSequentialTyping('25000,50', 2);
    expect(dec.steps).toEqual(['2', '25', '250', '2.500', '25.000', '25.000,', '25.000,5', '25.000,50']);
    expect(parseTurkishNumber(dec.finalValue)).toBe(25000.5);

    const crypto = simulateSequentialTyping('0,00001234', 8);
    expect(crypto.finalValue).toBe('0,00001234');
    expect(parseTurkishNumber(crypto.finalValue)).toBe(0.00001234);
  });

  it('preserves caret position during mid-string insertion and backspace deletion', () => {
    // Starting with "25.000", insert "9" right after "2" (index 1) -> raw "295.000" -> "295.000", caret after "9" (index 2)
    const insertedRaw = '2' + '9' + '5.000';
    const insertedTokens = countTokensBeforeCaret(insertedRaw, 2);
    const insertedFormatted = formatLiveNumericInputTR(insertedRaw, 2);
    expect(insertedFormatted).toBe('295.000');
    expect(computeCaretPositionAfterFormat(insertedFormatted, insertedTokens)).toBe(2);

    // Starting with "25.000", backspace immediately after the dot (caret at index 3 -> deletes "5")
    const afterDotBackspace = '25.000'.slice(0, 1) + '25.000'.slice(3); // "2000"
    const delTokens = countTokensBeforeCaret('25.000', 1);
    const delFormatted = formatLiveNumericInputTR(afterDotBackspace, 2);
    expect(delFormatted).toBe('2.000');
    expect(computeCaretPositionAfterFormat(delFormatted, delTokens)).toBe(1);
  });

  it('handles pasted US-decimal and Turkish-formatted strings separately from live typing', () => {
    expect(formatPastedNumericInputTR('25000.50', 2)).toBe('25.000,50');
    expect(formatPastedNumericInputTR('0.00001234', 8)).toBe('0,00001234');
    expect(formatPastedNumericInputTR('₺1.250.000,75', 2)).toBe('1.250.000,75');
    expect(formatPastedNumericInputTR('25.000', 2)).toBe('25.000');
    expect(formatPastedNumericInputTR('1.250.000', 2)).toBe('1.250.000');

    // Live typing strips non-numeric letters and treats dots strictly as thousand separators
    expect(formatLiveNumericInputTR('2.5000', 2)).toBe('25.000');
    expect(formatLiveNumericInputTR('25a000b', 2)).toBe('25.000');
    expect(formatLiveNumericInputTR('25000,5099', 2)).toBe('25.000,50');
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
