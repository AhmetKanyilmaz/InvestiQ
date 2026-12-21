import React, { forwardRef, useLayoutEffect, useRef } from 'react';
import {
  computeCaretPositionAfterFormat,
  countTokensBeforeCaret,
  formatLiveNumericInputTR,
  formatPastedNumericInputTR,
} from '../utils/numberFormat';

export interface TurkishNumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'inputMode'> {
  value: string;
  onChange: (formattedValue: string) => void;
  maxDecimals?: number;
}

/**
 * Turkish-formatted numeric input with:
 * - Live thousand separator (".") and decimal comma (",") formatting
 * - Separate paste handling for US-decimal ("25000.50") and TR-formatted ("₺25.000,50") values
 * - Caret position preservation during typing, deletion, and copy-paste
 * - Android numeric/decimal keyboard compatibility via inputMode="decimal"
 */
export const TurkishNumberInput = forwardRef<HTMLInputElement, TurkishNumberInputProps>(
  function TurkishNumberInput({ value, onChange, maxDecimals = 2, onKeyDown, onPaste, ...rest }, forwardedRef) {
    const innerRef = useRef<HTMLInputElement | null>(null);
    const pendingCaretTokensRef = useRef<number | null>(null);

    const setRefs = (el: HTMLInputElement | null) => {
      innerRef.current = el;
      if (typeof forwardedRef === 'function') {
        forwardedRef(el);
      } else if (forwardedRef) {
        forwardedRef.current = el;
      }
    };

    useLayoutEffect(() => {
      const el = innerRef.current;
      const targetTokens = pendingCaretTokensRef.current;
      if (!el || targetTokens === null) return;
      pendingCaretTokensRef.current = null;

      const newPos = computeCaretPositionAfterFormat(value, targetTokens);
      try {
        el.setSelectionRange(newPos, newPos);
      } catch {
        // Ignore on unsupported environments
      }
    }, [value]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      const selectionEnd = e.target.selectionEnd ?? raw.length;
      const tokensBeforeCaret = countTokensBeforeCaret(raw, selectionEnd);
      const formatted = formatLiveNumericInputTR(raw, maxDecimals);
      pendingCaretTokensRef.current = tokensBeforeCaret;
      onChange(formatted);
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
      onPaste?.(e);
      if (e.defaultPrevented) return;
      const pastedText = e.clipboardData?.getData('text') ?? '';
      if (!pastedText) return;

      e.preventDefault();
      const el = innerRef.current;
      const start = el?.selectionStart ?? value.length;
      const end = el?.selectionEnd ?? value.length;

      // If replacing entire field or empty field, use full paste parser directly
      const isFullReplace = start === 0 && end === value.length;
      if (isFullReplace || !value) {
        const formatted = formatPastedNumericInputTR(pastedText, maxDecimals);
        pendingCaretTokensRef.current = countTokensBeforeCaret(formatted, formatted.length);
        onChange(formatted);
        return;
      }

      // Partial paste inside existing value
      const cleanedPasted = formatPastedNumericInputTR(pastedText, maxDecimals);
      const combined = value.slice(0, start) + cleanedPasted + value.slice(end);
      const tokensBefore = countTokensBeforeCaret(value.slice(0, start) + cleanedPasted, start + cleanedPasted.length);
      const formatted = formatLiveNumericInputTR(combined, maxDecimals);
      pendingCaretTokensRef.current = tokensBefore;
      onChange(formatted);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      // Backspace right after a thousand-separator dot removes the digit before the dot
      if (e.key === 'Backspace' && innerRef.current) {
        const start = innerRef.current.selectionStart ?? 0;
        const end = innerRef.current.selectionEnd ?? 0;
        if (start === end && start > 1 && value[start - 1] === '.') {
          e.preventDefault();
          const withoutPrevDigit = value.slice(0, start - 2) + value.slice(start);
          pendingCaretTokensRef.current = countTokensBeforeCaret(value, start - 2);
          onChange(formatLiveNumericInputTR(withoutPrevDigit, maxDecimals));
          return;
        }
      }
      onKeyDown?.(e);
    };

    return (
      <input
        {...rest}
        ref={setRefs}
        type="text"
        inputMode={maxDecimals > 0 ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={value}
        onChange={handleChange}
        onPaste={handlePaste}
        onKeyDown={handleKeyDown}
      />
    );
  }
);
