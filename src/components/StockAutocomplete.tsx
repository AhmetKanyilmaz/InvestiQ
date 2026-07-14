import React, { useState, useRef, useEffect } from 'react';
import { BIST_STOCKS } from '../data/bistStocks';

interface Props {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}

export function StockAutocomplete({ value, onChange, placeholder, className }: Props) {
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
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filtered = BIST_STOCKS.filter(s => 
    s.symbol.toLowerCase().includes(search.toLowerCase()) || 
    s.name.toLowerCase().includes(search.toLowerCase())
  ).slice(0, 10); // Show max 10 results

  const cleanSearch = search.trim().toUpperCase();
  const hasExactMatch = BIST_STOCKS.some(s => s.symbol.replace('.IS', '').toUpperCase() === cleanSearch);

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
      {isOpen && search.trim().length > 0 && (filtered.length > 0 || !hasExactMatch) && (
        <div className="absolute z-50 w-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-60 overflow-y-auto">
          {filtered.map((stock) => (
            <button
              key={stock.symbol}
              type="button"
              className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 focus:bg-slate-100 dark:focus:bg-slate-700 outline-none transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0"
              onClick={() => {
                const symbolOnly = stock.symbol.replace('.IS', '');
                setSearch(symbolOnly);
                onChange(symbolOnly);
                setIsOpen(false);
              }}
            >
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-900 dark:text-white">{stock.symbol.replace('.IS', '')}</span>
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
}
