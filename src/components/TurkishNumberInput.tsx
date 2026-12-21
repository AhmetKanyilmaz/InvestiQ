import React, { forwardRef, useLayoutEffect, useRef } from 'react';
import { formatLiveNumericInputTR } from '../utils/numberFormat';

export interface TurkishNumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'inputMode'> {
  value: string;
  onChange: (formattedValue: string) => void;
  maxDecimals?: number;
}

/**
 * Turkish-formatted numeric input with:
 * - Live thousand separator (".") and decimal comma (",") formatting
 * - Caret position preservation during typing, deletion, and copy-paste
 * - Android numeric/decimal keyboard compatibility via inputMode="decimal"
 */
export const TurkishNumberInput = forwardRef<HTMLInputElement, TurkishNumberInputProps>(
  function TurkishNumberInput({ value, onChange, maxDecimals = 2, onKeyDown, ...rest }, forwardedRef) {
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

      // Map digit/comma token count back to exact character index in formatted string
      let tokensSeen = 0;
      let newPos = 0;
      for (let i = 0; i < value.length; i++) {
        if (tokensSeen >= targetTokens) break;
        const ch = value[i];
        if ((ch >= '0' && ch <= '9') || ch === ',') {
          tokensSeen++;
        }
        newPos = i + 1;
      }
      try {
        el.setSelectionRange(newPos, newPos);
      } catch {
        // Ignore on unsupported input types
      }
    }, [value]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      const selectionEnd = e.target.selectionEnd ?? raw.length;

      // Count significant characters (digits and comma) before caret
      let tokensBeforeCaret = 0;
      for (let i = 0; i < selectionEnd; i++) {
        const ch = raw[i];
        if ((ch >= '0' && ch <= '9') || ch === ',') {
          tokensBeforeCaret++;
        }
      }

      const formatted = formatLiveNumericInputTR(raw, maxDecimals);
      pendingCaretTokensRef.current = tokensBeforeCaret;
      onChange(formatted);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      // If user presses Backspace right after a thousand-separator dot, remove the digit before the dot
      if (e.key === 'Backspace' && innerRef.current) {
        const start = innerRef.current.selectionStart ?? 0;
        const end = innerRef.current.selectionEnd ?? 0;
        if (start === end && start > 1 && value[start - 1] === '.') {
          e.preventDefault();
          const withoutPrevDigit = value.slice(0, start - 2) + value.slice(start);
          let tokensBefore = 0;
          for (let i = 0; i < start - 2; i++) {
            const ch = value[i];
            if ((ch >= '0' && ch <= '9') || ch === ',') tokensBefore++;
          }
          pendingCaretTokensRef.current = tokensBefore;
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
        onKeyDown={handleKeyDown}
      />
    );
  }
);
