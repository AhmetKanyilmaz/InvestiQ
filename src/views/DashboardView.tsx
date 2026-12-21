import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Wallet,
  TrendingUp,
  Plus,
  Trash2,
  AlertCircle,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  ArrowDownToLine,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import type { Asset, Budget, Expense, Income, MarketData, MarketQuote, Profile } from '../types';
import { StockAutocomplete } from '../components/StockAutocomplete';
import { api } from '../services/apiClient';
import {
  calculateCashflowSummary,
  calculatePercentageChange,
  evaluateBudgetStatus,
  evaluatePortfolio,
  multiplyAmount,
  parseAppDate,
  roundDecimal,
} from '../utils/financialCalculations';
import { formatCurrencyTR, formatPercentTR } from '../utils/numberFormat';

interface DashboardViewProps {
  isDarkMode: boolean;
  totalPortfolio: number;
  assets: Asset[];
  expenses: Expense[];
  incomes: Income[];
  profiles: Profile[];
  marketPrices: Record<string, MarketQuote>;
  watchlist: MarketData[];
  budgets: Budget[];
  onRefresh: () => void;
}

export const DashboardView = React.memo(function DashboardView({
  isDarkMode,
  totalPortfolio,
  assets,
  expenses,
  incomes,
  profiles,
  marketPrices,
  watchlist,
  budgets,
  onRefresh,
}: DashboardViewProps) {
  const [newSymbol, setNewSymbol] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [periodFilter, setPeriodFilter] = useState('all');

  const { filteredIncomes, filteredExpenses } = useMemo(() => {
    if (periodFilter === 'all') {
      return { filteredIncomes: incomes, filteredExpenses: expenses };
    }
    const now = new Date();
    let startDate = new Date(0);
    let endDate = new Date();

    if (periodFilter === '3m') {
      startDate = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
    } else if (periodFilter === '6m') {
      startDate = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate());
    } else if (periodFilter === '1y') {
      startDate = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
    } else if (periodFilter === '3y') {
      startDate = new Date(now.getFullYear() - 3, now.getMonth(), now.getDate());
    } else if (periodFilter === '5y') {
      startDate = new Date(now.getFullYear() - 5, now.getMonth(), now.getDate());
    } else if (periodFilter.includes('-')) {
      const [year, month] = periodFilter.split('-');
      startDate = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
      endDate = new Date(parseInt(year, 10), parseInt(month, 10), 0, 23, 59, 59);
    } else if (periodFilter.length === 4) {
      const year = parseInt(periodFilter, 10);
      startDate = new Date(year, 0, 1);
      endDate = new Date(year, 11, 31, 23, 59, 59);
    }

    return {
      filteredIncomes: incomes.filter((i) => {
        const d = parseAppDate(i.created_at);
        return d >= startDate && d <= endDate;
      }),
      filteredExpenses: expenses.filter((e) => {
        const d = parseAppDate(e.created_at);
        return d >= startDate && d <= endDate;
      }),
    };
  }, [incomes, expenses, periodFilter]);

  const { totalIncomes: displayTotalIncomes, totalExpenses: displayTotalExpenses, netSavings: displayTotalSavings } =
    useMemo(() => calculateCashflowSummary(filteredIncomes, filteredExpenses), [filteredIncomes, filteredExpenses]);

  const periodOptions = useMemo(() => {
    const options: { value: string; label: string; disabled?: boolean }[] = [
      { value: 'all', label: 'Tüm Zamanlar' },
      { value: '3m', label: 'Son 3 Ay' },
      { value: '6m', label: 'Son 6 Ay' },
      { value: '1y', label: 'Son 1 Yıl' },
      { value: '3y', label: 'Son 3 Yıl' },
      { value: '5y', label: 'Son 5 Yıl' },
    ];

    const dates = [...incomes, ...expenses].map((item) => parseAppDate(item.created_at));
    if (dates.length === 0) return options;

    const minDate = new Date(Math.min(...dates.map((d) => d.getTime())));
    const maxDate = new Date(Math.max(...dates.map((d) => d.getTime())));

    options.push({ value: 'divider1', label: '--- Yıllar ---', disabled: true });
    for (let y = maxDate.getFullYear(); y >= minDate.getFullYear(); y--) {
      options.push({ value: y.toString(), label: `${y} Yılı` });
    }

    options.push({ value: 'divider2', label: '--- Aylar ---', disabled: true });
    const months = [
      'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
      'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
    ];
    const startYear = Math.max(minDate.getFullYear(), maxDate.getFullYear() - 1);
    for (let y = maxDate.getFullYear(); y >= startYear; y--) {
      const startMonth = y === maxDate.getFullYear() ? maxDate.getMonth() : 11;
      const endMonth = y === minDate.getFullYear() ? minDate.getMonth() : 0;
      for (let m = startMonth; m >= endMonth; m--) {
        const monthStr = (m + 1).toString().padStart(2, '0');
        options.push({ value: `${y}-${monthStr}`, label: `${months[m]} ${y}` });
      }
    }
    return options;
  }, [incomes, expenses]);

  const monthlyData = useMemo(() => {
    const months = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
    const dataMap: Record<
      string,
      { name: string; gelir: number; harcama: number; yatirim: number; tasarruf: number; monthIndex: number; year: number }
    > = {};

    const today = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      dataMap[key] = {
        name: `${months[d.getMonth()]} ${d.getFullYear().toString().slice(2)}`,
        gelir: 0,
        harcama: 0,
        yatirim: 0,
        tasarruf: 0,
        monthIndex: d.getMonth(),
        year: d.getFullYear(),
      };
    }

    for (const inc of incomes) {
      const d = parseAppDate(inc.created_at);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (dataMap[key]) dataMap[key].gelir = roundDecimal(dataMap[key].gelir + inc.amount, 2);
    }
    for (const exp of expenses) {
      const d = parseAppDate(exp.created_at);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (dataMap[key]) dataMap[key].harcama = roundDecimal(dataMap[key].harcama + exp.amount, 2);
    }
    for (const asset of assets) {
      const d = parseAppDate(asset.created_at);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (dataMap[key]) {
        dataMap[key].yatirim = roundDecimal(dataMap[key].yatirim + multiplyAmount(asset.quantity, asset.average_cost, 2), 2);
      }
    }

    return Object.values(dataMap)
      .map((data) => ({ ...data, tasarruf: roundDecimal(data.gelir - data.harcama, 2) }))
      .sort((a, b) => (a.year !== b.year ? a.year - b.year : a.monthIndex - b.monthIndex));
  }, [incomes, expenses, assets]);

  const currentMonthData = monthlyData[monthlyData.length - 1];
  const prevMonthData = monthlyData[monthlyData.length - 2];

  const incomeChange = calculatePercentageChange(currentMonthData.gelir, prevMonthData.gelir);
  const expenseChange = calculatePercentageChange(currentMonthData.harcama, prevMonthData.harcama);
  const investmentChange = calculatePercentageChange(currentMonthData.yatirim, prevMonthData.yatirim);
  const savingsChange = calculatePercentageChange(currentMonthData.tasarruf, prevMonthData.tasarruf);
  const investmentRatio = currentMonthData.gelir > 0 ? (currentMonthData.yatirim / currentMonthData.gelir) * 100 : 0;

  const budgetWarnings = useMemo(() => {
    return budgets
      .map((b) => evaluateBudgetStatus(b, expenses))
      .filter((s) => s.isExceeded || s.isNearLimit);
  }, [budgets, expenses]);

  const profileDistributions = useMemo(() => {
    return profiles.map((p) => {
      const profileAssets = assets.filter((a) => a.profile_id === p.id);
      const summary = evaluatePortfolio(profileAssets, marketPrices);
      return {
        profile: p,
        assetCount: profileAssets.length,
        value: summary.totalPortfolioValue,
      };
    });
  }, [profiles, assets, marketPrices]);

  const handleAddWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSymbol.trim()) return;
    setIsAdding(true);
    try {
      await api.addWatchlist(newSymbol.trim());
      setNewSymbol('');
      onRefresh();
    } finally {
      setIsAdding(false);
    }
  };

  const handleDeleteWatchlist = async (symbol: string) => {
    await api.deleteWatchlist(symbol);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">
          Finansal Özet
        </h2>
        <select
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-medium shadow-sm"
        >
          {periodOptions.map((opt, i) => (
            <option key={i} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {budgetWarnings.length > 0 && (
        <div className="flex flex-col gap-2">
          {budgetWarnings.map((warning) => (
            <motion.div
              key={warning.budget.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`p-4 rounded-xl flex items-start gap-4 border ${
                warning.isExceeded
                  ? 'bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800'
                  : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800'
              }`}
            >
              <div
                className={`mt-1 ${
                  warning.isExceeded ? 'text-rose-500 dark:text-rose-400' : 'text-amber-500 dark:text-amber-400'
                }`}
              >
                <AlertCircle size={24} />
              </div>
              <div>
                <h3
                  className={`font-bold ${
                    warning.isExceeded ? 'text-rose-800 dark:text-rose-300' : 'text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {warning.isExceeded ? 'Bütçe Aşıldı' : 'Bütçe Limitine Yaklaşıldı'}
                </h3>
                <p
                  className={`mt-1 text-sm ${
                    warning.isExceeded ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  <strong>{warning.budget.category}</strong> kategorisi için bu ay{' '}
                  <strong>{formatCurrencyTR(warning.spent)}</strong> harcadınız. Limitiniz{' '}
                  <strong>{formatCurrencyTR(warning.budget.limit_amount)}</strong>.
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/5 p-4 md:p-5 rounded-xl shadow-md border border-emerald-500/20">
          <div className="flex items-center gap-2 text-indigo-600 mb-2">
            <ArrowDownToLine size={18} />
            <h3 className="text-xs md:text-sm font-medium">Toplam Gelir</h3>
          </div>
          <p className="text-xl md:text-3xl font-bold tracking-tight">
            {formatCurrencyTR(displayTotalIncomes)}
          </p>
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400">
              Bu ay:{' '}
              <strong className="text-slate-700 dark:text-slate-300">
                {formatCurrencyTR(currentMonthData.gelir)}
              </strong>
            </span>
            <span
              className={`text-[10px] md:text-xs font-medium flex items-center px-1.5 py-0.5 rounded-md w-fit ${
                incomeChange >= 0
                  ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'
              }`}
            >
              {incomeChange >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(incomeChange).toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-rose-500/10 to-pink-500/5 p-4 md:p-5 rounded-xl shadow-md border border-rose-500/20">
          <div className="flex items-center gap-2 text-rose-500 mb-2">
            <TrendingDown size={18} />
            <h3 className="text-xs md:text-sm font-medium">Toplam Harcama</h3>
          </div>
          <p className="text-xl md:text-3xl font-bold tracking-tight">
            {formatCurrencyTR(displayTotalExpenses)}
          </p>
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400">
              Bu ay:{' '}
              <strong className="text-slate-700 dark:text-slate-300">
                {formatCurrencyTR(currentMonthData.harcama)}
              </strong>
            </span>
            <span
              className={`text-[10px] md:text-xs font-medium flex items-center px-1.5 py-0.5 rounded-md w-fit ${
                expenseChange <= 0
                  ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'
              }`}
            >
              {expenseChange <= 0 ? <ArrowDownRight size={12} /> : <ArrowUpRight size={12} />}
              {Math.abs(expenseChange).toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/5 p-4 md:p-5 rounded-xl shadow-md border border-indigo-500/20">
          <div className="flex items-center gap-2 text-blue-600 mb-2">
            <Wallet size={18} />
            <h3 className="text-xs md:text-sm font-medium">Net Tasarruf</h3>
          </div>
          <p className="text-xl md:text-3xl font-bold tracking-tight">
            {formatCurrencyTR(displayTotalSavings)}
          </p>
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400">
              Bu ay:{' '}
              <strong className="text-slate-700 dark:text-slate-300">
                {formatCurrencyTR(currentMonthData.tasarruf)}
              </strong>
            </span>
            <span
              className={`text-[10px] md:text-xs font-medium flex items-center px-1.5 py-0.5 rounded-md w-fit ${
                savingsChange >= 0
                  ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'
              }`}
            >
              {savingsChange >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(savingsChange).toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/5 p-4 md:p-5 rounded-xl shadow-md border border-amber-500/20">
          <div className="flex items-center gap-2 text-emerald-600 mb-2">
            <TrendingUp size={18} />
            <h3 className="text-xs md:text-sm font-medium">Hane Portföy</h3>
          </div>
          <p className="text-xl md:text-3xl font-bold tracking-tight">
            {formatCurrencyTR(totalPortfolio)}
          </p>
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400">
              Eklenen:{' '}
              <strong className="text-slate-700 dark:text-slate-300">
                {formatCurrencyTR(currentMonthData.yatirim)}
              </strong>
            </span>
            <span
              className={`text-[10px] md:text-xs font-medium flex items-center px-1.5 py-0.5 rounded-md w-fit ${
                investmentChange >= 0
                  ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'
              }`}
            >
              {investmentChange >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(investmentChange).toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <h3 className="text-lg font-bold">Aylık Nakit Akışı ve Yatırım Trendi</h3>
          <div className="text-sm text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-100 dark:border-slate-800">
            Bu Ay Yatırım Oranı: <strong className="text-emerald-600">%{investmentRatio.toFixed(1)}</strong>
          </div>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode ? '#334155' : '#f1f5f9'} />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: isDarkMode ? '#94a3b8' : '#64748b' }}
                dy={10}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: isDarkMode ? '#94a3b8' : '#64748b' }}
                tickFormatter={(value) => `₺${value}`}
              />
              <Tooltip
                cursor={{ fill: isDarkMode ? '#1e293b' : '#f8fafc' }}
                contentStyle={{
                  backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                  borderColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                  color: isDarkMode ? '#f8fafc' : '#0f172a',
                  borderRadius: '12px',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                }}
                formatter={(value: number) => [`₺${value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`, '']}
              />
              <Legend
                iconType="circle"
                wrapperStyle={{ fontSize: '12px', paddingTop: '20px', color: isDarkMode ? '#94a3b8' : '#64748b' }}
              />
              <Bar dataKey="gelir" name="Gelir" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
              <Bar dataKey="harcama" name="Harcama" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
              <Bar dataKey="yatirim" name="Yatırım (Maliyet)" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <h3 className="text-lg font-bold">Piyasa Takip Listesi</h3>
          <form onSubmit={handleAddWatchlist} className="flex items-center gap-2">
            <div className="w-48">
              <StockAutocomplete
                placeholder="Sembol veya İsim"
                value={newSymbol}
                onChange={setNewSymbol}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none uppercase text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={isAdding}
              className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:from-emerald-400 disabled:to-teal-500 text-white shadow-md hover:shadow-lg px-3 py-2 rounded-lg font-medium transition-all text-sm flex items-center gap-1 shrink-0"
            >
              <Plus size={16} /> Ekle
            </button>
          </form>
        </div>

        {watchlist && watchlist.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {watchlist.map((item) => {
              const hasPrice = item.price !== null && Number.isFinite(item.price);
              const changeVal = item.change ?? 0;
              const isPositive = changeVal >= 0;
              const displayName = item.symbol === 'XU100.IS' ? 'BIST 100' : item.symbol.replace('.IS', '');
              const updatedLabel = item.updatedAt ? format(new Date(item.updatedAt), 'HH:mm', { locale: tr }) : null;

              return (
                <div
                  key={item.symbol}
                  className="p-4 rounded-xl border border-slate-200/60 dark:border-slate-700/50 bg-slate-50/80 dark:bg-slate-950/60 flex flex-col relative group"
                >
                  <button
                    onClick={() => handleDeleteWatchlist(item.symbol)}
                    className="absolute top-2 right-2 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-label={`${displayName} sil`}
                  >
                    <Trash2 size={14} />
                  </button>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-slate-700 dark:text-slate-300 text-sm">{displayName}</span>
                    {item.status === 'live' && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                        Güncel
                      </span>
                    )}
                    {item.status === 'delayed' && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 font-semibold">
                        Gecikmeli
                      </span>
                    )}
                    {item.status === 'stale' && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-semibold">
                        Eski Veri
                      </span>
                    )}
                    {item.status === 'unavailable' && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 font-semibold">
                        Erişilemedi
                      </span>
                    )}
                  </div>
                  {hasPrice ? (
                    <>
                      <span className="text-lg font-bold mt-1">{formatCurrencyTR(item.price!)}</span>
                      {item.change !== null && (
                        <div
                          className={`flex items-center gap-1 text-sm font-medium mt-1 ${
                            isPositive ? 'text-emerald-600' : 'text-rose-500'
                          }`}
                        >
                          {isPositive ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
                          <span>%{formatPercentTR(Math.abs(changeVal), 2)}</span>
                        </div>
                      )}
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5 truncate" title={item.source}>
                        {item.source}
                        {updatedLabel ? ` • ${updatedLabel}` : ''}
                      </span>
                    </>
                  ) : (
                    <div className="mt-2">
                      <span className="text-xs font-medium text-rose-500 dark:text-rose-400">Veri alınamadı</span>
                      {item.error && <p className="text-[10px] text-slate-400 mt-0.5">{item.error}</p>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-slate-500 dark:text-slate-400 text-sm text-center py-4">
            Takip listeniz boş. Yukarıdan sembol ekleyebilirsiniz.
          </p>
        )}
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50">
        <h3 className="text-lg font-bold mb-4">Profil Bazlı Dağılım</h3>
        <div className="space-y-4">
          {profileDistributions.map(({ profile, assetCount, value }) => (
            <div
              key={profile.id}
              className="flex items-center justify-between p-4 bg-slate-50/80 dark:bg-slate-950/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-slate-200 dark:bg-slate-700 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-400 font-bold">
                  {profile.name.charAt(0)}
                </div>
                <div>
                  <p className="font-medium">{profile.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{assetCount} Varlık</p>
                </div>
              </div>
              <p className="font-bold">{formatCurrencyTR(value)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});

export default DashboardView;
