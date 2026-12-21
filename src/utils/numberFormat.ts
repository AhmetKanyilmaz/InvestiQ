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

/**
 * Format a numeric value in tr-TR locale.
 * Examples:
 * - formatNumberTR(25000) -> "25.000"
 * - formatNumberTR(1250000) -> "1.250.000"
 * - formatNumberTR(25000.5, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) -> "25.000,50"
 */
export function formatNumberTR(value: number, options: FormatNumberOptions = {}): string {
  if (!Number.isFinite(value)) return '0';
  const { minimumFractionDigits = 0, maximumFractionDigits = 2 } = options;
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits,
    maximumFractionDigits: Math.max(minimumFractionDigits, maximumFractionDigits),
  }).format(value);
}

/**
 * Format a TRY monetary value with ₺ prefix and 2 decimal places by default.
 * Example: 25000 -> "₺25.000,00", -1250.5 -> "-₺1.250,50"
 */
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

/**
 * Format investment/crypto quantities preserving high decimal precision without trailing noise.
 * Example: 0.0025 -> "0,0025", 1250 -> "1.250"
 */
export function formatQuantityTR(value: number, maxDecimals = 8): string {
  return formatNumberTR(value, { minimumFractionDigits: 0, maximumFractionDigits: maxDecimals });
}

/**
 * Format a percentage value in tr-TR locale (e.g. 1.25 -> "1,25").
 */
export function formatPercentTR(value: number, decimals = 2): string {
  return formatNumberTR(value, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/**
 * Format raw user input string live in tr-TR format as the user types or pastes.
 * - Inserts "." thousand separators into the integer part.
 * - Uses "," as the decimal separator.
 * - Handles pasted US-format decimals like "25000.50" (single dot followed by 1-2 digits when no comma exists)
 *   as well as Turkish formatted strings like "25.000,50" and "1.250.000".
 * - Preserves trailing comma while user is mid-entry (e.g. "25000," -> "25.000,").
 */
export function formatLiveNumericInputTR(raw: string, maxDecimals = 2): string {
  if (!raw) return '';
  let cleaned = raw.replace(/\s+/g, '').replace(/₺/g, '');

  // If user pasted a US-decimal string like "25000.50" or "0.0025" (no comma, single dot,
  // and either starts with "0." or fractional part length !== 3 or maxDecimals > 2 with <= maxDecimals)
  if (!cleaned.includes(',') && cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length === 2) {
      const [intPart, fracPart] = parts;
      const looksLikeDecimal =
        intPart === '0' ||
        fracPart.length !== 3 ||
        (intPart.length > 3 && fracPart.length <= maxDecimals);
      if (looksLikeDecimal) {
        cleaned = `${intPart},${fracPart}`;
      }
    }
  }

  // Keep only digits and commas
  cleaned = cleaned.replace(/[^\d,]/g, '');
  if (!cleaned) return '';

  const firstCommaIdx = cleaned.indexOf(',');
  let intRaw = firstCommaIdx >= 0 ? cleaned.slice(0, firstCommaIdx) : cleaned;
  let decRaw = firstCommaIdx >= 0 ? cleaned.slice(firstCommaIdx + 1).replace(/,/g, '') : '';

  // Normalize leading zeros in integer part (keep single "0" if needed)
  if (intRaw.length > 1) {
    intRaw = intRaw.replace(/^0+/, '') || '0';
  }
  if (!intRaw && firstCommaIdx >= 0) {
    intRaw = '0';
  }

  // Insert "." every 3 digits from right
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
 * Parse a Turkish-formatted (or plain numeric) string into a finite JavaScript number.
 * Returns null for empty or invalid strings.
 * Examples:
 * - "25.000" -> 25000
 * - "1.250.000" -> 1250000
 * - "25.000,50" -> 25000.5
 * - "0,0025" -> 0.0025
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
    // Turkish format: dots are thousand separators, comma is decimal separator
    normalized = trimmed.replace(/\./g, '').replace(',', '.');
  } else {
    // No comma: check if dots are thousand separators (e.g. "25.000" or "1.250.000")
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

/**
 * Convert a numeric value (e.g. auto-filled live quote) into a Turkish input display string.
 */
export function numberToTurkishInput(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '';
  return formatNumberTR(value, { minimumFractionDigits: 0, maximumFractionDigits: maxDecimals });
}
