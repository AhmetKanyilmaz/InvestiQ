import React, { useState, useRef, useEffect, useMemo } from 'react';
import { BIST_STOCKS } from '../data/bistStocks';

interface Props {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}

// Precompute lowercase index once at module load to avoid repeated allocations on every keystroke
const INDEXED_STOCKS = BIST_STOCKS.map((s) => ({
  ...s,
  symbolClean: s.symbol.replace('.IS', '').toUpperCase(),
  symbolLower: s.symbol.toLowerCase(),
  nameLower: s.name.toLowerCase(),
}));

const EXACT_SYMBOL_SET = new Set(INDEXED_STOCKS.map((s) => s.symbolClean));

export const StockAutocomplete = React.memo(function StockAutocomplete({
  value,
  onChange,
  placeholder,
  className,
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState(value);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSearch(value);
  }, [value]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const { filtered, cleanSearch, hasExactMatch } = useMemo(() => {
    const trimmed = search.trim();
    const lower = trimmed.toLowerCase();
    const clean = trimmed.toUpperCase();

    if (!lower) {
      return { filtered: [], cleanSearch: clean, hasExactMatch: false };
    }

    const matches: typeof INDEXED_STOCKS = [];
    for (let i = 0; i < INDEXED_STOCKS.length; i++) {
      const stock = INDEXED_STOCKS[i];
      if (stock.symbolLower.includes(lower) || stock.nameLower.includes(lower)) {
        matches.push(stock);
        if (matches.length >= 10) break;
      }
    }

    return {
      filtered: matches,
      cleanSearch: clean,
      hasExactMatch: EXACT_SYMBOL_SET.has(clean),
    };
  }, [search]);

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <input
        type="text"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        placeholder={placeholder}
        className={className}
      />
      {isOpen && cleanSearch.length > 0 && (filtered.length > 0 || !hasExactMatch) && (
        <div className="absolute z-50 w-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-60 overflow-y-auto">
          {filtered.map((stock) => (
            <button
              key={stock.symbol}
              type="button"
              className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 focus:bg-slate-100 dark:focus:bg-slate-700 outline-none transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0"
              onClick={() => {
                setSearch(stock.symbolClean);
                onChange(stock.symbolClean);
                setIsOpen(false);
              }}
            >
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-900 dark:text-white">{stock.symbolClean}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400 truncate ml-2">{stock.name}</span>
              </div>
            </button>
          ))}
          {cleanSearch.length > 0 && !hasExactMatch && (
            <button
              type="button"
              className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 focus:bg-emerald-50 dark:focus:bg-emerald-950/30 outline-none transition-colors text-emerald-600 dark:text-emerald-400 border-t border-slate-100 dark:border-slate-700 font-medium text-xs flex items-center justify-between"
              onClick={() => {
                setSearch(cleanSearch);
                onChange(cleanSearch);
                setIsOpen(false);
              }}
            >
              <span>🔍 Yeni/Özel Sembol Olarak Ekle: "{cleanSearch}"</span>
              <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900/40 px-1.5 py-0.5 rounded text-emerald-800 dark:text-emerald-300 font-semibold">Manuel</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
});
