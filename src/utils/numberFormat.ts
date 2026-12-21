/**
 * Centralized Turkish (tr-TR) number & currency formatting and parsing utilities.
 * - Thousands separator: "." (dot)
 * - Decimal separator: "," (comma)
 * - Database storage ALWAYS uses plain JavaScript numbers (never formatted strings).
 */

export interface FormatNumberOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export function formatNumberTR(value: number, options: FormatNumberOptions = {}): string {
  if (!Number.isFinite(value)) return '0';
  const { minimumFractionDigits = 0, maximumFractionDigits = 2 } = options;
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits,
    maximumFractionDigits: Math.max(minimumFractionDigits, maximumFractionDigits),
  }).format(value);
}

export function formatCurrencyTR(
  value: number,
  options: { minimumFractionDigits?: number; maximumFractionDigits?: number; showSign?: boolean } = {}
): string {
  if (!Number.isFinite(value)) return '₺0,00';
  const { minimumFractionDigits = 2, maximumFractionDigits = 2, showSign = false } = options;
  const absFormatted = formatNumberTR(Math.abs(value), {
    minimumFractionDigits,
    maximumFractionDigits,
  });
  if (value < 0) return `-₺${absFormatted}`;
  if (showSign && value > 0) return `+₺${absFormatted}`;
  return `₺${absFormatted}`;
}

export function formatQuantityTR(value: number, maxDecimals = 8): string {
  return formatNumberTR(value, { minimumFractionDigits: 0, maximumFractionDigits: maxDecimals });
}

export function formatPercentTR(value: number, decimals = 2): string {
  return formatNumberTR(value, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/**
 * Format live keyboard input in tr-TR format.
 * IMPORTANT: During normal keyboard typing, "." is ALWAYS treated as a thousand separator
 * (never as a decimal point) so sequential typing like:
 *   "2" -> "25" -> "250" -> "2.500" -> ("2.5000") -> "25.000" -> "250.000" -> "1.250.000"
 * never misinterprets an existing thousand-separator dot as a decimal point.
 * Decimal entry uses "," (comma).
 */
export function formatLiveNumericInputTR(raw: string, maxDecimals = 2): string {
  if (!raw) return '';
  // Strip everything except digits and commas (dots are thousand separators during typing)
  const cleaned = raw.replace(/[^\d,]/g, '');
  if (!cleaned) return '';

  const firstCommaIdx = cleaned.indexOf(',');
  let intRaw = firstCommaIdx >= 0 ? cleaned.slice(0, firstCommaIdx) : cleaned;
  const decRaw = firstCommaIdx >= 0 ? cleaned.slice(firstCommaIdx + 1).replace(/,/g, '') : '';

  if (intRaw.length > 1) {
    intRaw = intRaw.replace(/^0+/, '') || '0';
  }
  if (!intRaw && firstCommaIdx >= 0) {
    intRaw = '0';
  }

  const intFormatted = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  if (maxDecimals <= 0) {
    return intFormatted;
  }

  if (firstCommaIdx >= 0) {
    const clampedDec = decRaw.slice(0, maxDecimals);
    return `${intFormatted},${clampedDec}`;
  }

  return intFormatted;
}

/**
 * Format pasted text in tr-TR format.
 * Handled separately from live typing so pasted US-decimal values (e.g. "25000.50", "0.00001234")
 * AND pasted Turkish-formatted values (e.g. "₺25.000,50", "1.250.000") both parse accurately.
 */
export function formatPastedNumericInputTR(pasted: string, maxDecimals = 2): string {
  if (!pasted) return '';
  let cleaned = pasted.trim().replace(/\s+/g, '').replace(/₺/g, '');
  if (!cleaned) return '';

  // If no comma is present and there is a single dot, distinguish US decimal vs TR thousands
  if (!cleaned.includes(',') && cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length === 2) {
      const [intPart, fracPart] = parts;
      const digitsOnlyInt = intPart.replace(/\D/g, '');
      const digitsOnlyFrac = fracPart.replace(/\D/g, '');
      const looksLikeUsDecimal =
        digitsOnlyInt === '0' ||
        digitsOnlyFrac.length !== 3 ||
        digitsOnlyInt.length > 3;
      if (looksLikeUsDecimal) {
        cleaned = `${digitsOnlyInt},${digitsOnlyFrac}`;
      }
    }
  }

  return formatLiveNumericInputTR(cleaned, maxDecimals);
}

/**
 * Compute caret position in a formatted tr-TR string given the count of significant tokens
 * (digits and comma) that appeared before the caret prior to formatting.
 */
export function computeCaretPositionAfterFormat(formatted: string, tokensBeforeCaret: number): number {
  let tokensSeen = 0;
  let newPos = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (tokensSeen >= tokensBeforeCaret) break;
    const ch = formatted[i];
    if ((ch >= '0' && ch <= '9') || ch === ',') {
      tokensSeen++;
    }
    newPos = i + 1;
  }
  return newPos;
}

/**
 * Count significant tokens (digits and comma) before a given index in an input string.
 */
export function countTokensBeforeCaret(raw: string, caretIndex: number): number {
  let count = 0;
  const limit = Math.min(Math.max(caretIndex, 0), raw.length);
  for (let i = 0; i < limit; i++) {
    const ch = raw[i];
    if ((ch >= '0' && ch <= '9') || ch === ',') {
      count++;
    }
  }
  return count;
}

/**
 * Parse a Turkish-formatted (or plain numeric) string into a finite JavaScript number.
 * Returns null for empty or invalid strings.
 */
export function parseTurkishNumber(input: string | number | null | undefined): number | null {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? input : null;
  }
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().replace(/\s+/g, '').replace(/₺/g, '');
  if (!trimmed) return null;

  let normalized: string;
  if (trimmed.includes(',')) {
    normalized = trimmed.replace(/\./g, '').replace(',', '.');
  } else {
    const dotParts = trimmed.split('.');
    if (dotParts.length > 2 || (dotParts.length === 2 && dotParts[1].length === 3 && dotParts[0] !== '0')) {
      normalized = trimmed.replace(/\./g, '');
    } else {
      normalized = trimmed;
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

export function numberToTurkishInput(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '';
  return formatNumberTR(value, { minimumFractionDigits: 0, maximumFractionDigits: maxDecimals });
}
