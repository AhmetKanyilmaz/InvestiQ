import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Trash2,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import type { Asset, AssetType, MarketQuote, Profile } from '../types';
import { StockAutocomplete } from '../components/StockAutocomplete';
import { TurkishNumberInput } from '../components/TurkishNumberInput';
import { getSectorForSymbol } from '../data/bistSectors';
import { api } from '../services/apiClient';
import { evaluatePortfolio, multiplyAmount, parseAppDate, roundDecimal } from '../utils/financialCalculations';
import {
  formatCurrencyTR,
  formatPercentTR,
  formatQuantityTR,
  numberToTurkishInput,
  parseTurkishNumber,
} from '../utils/numberFormat';

const COMMODITIES = [
  { id: 'USDTRY', name: 'Dolar (USD/TRY)' },
  { id: 'EURTRY', name: 'Euro (EUR/TRY)' },
  { id: 'GBPTRY', name: 'Sterlin (GBP/TRY)' },
  { id: 'ALTIN_GRAM', name: 'Altın (Gram)' },
  { id: 'GUMUS_GRAM', name: 'Gümüş (Gram)' },
  { id: 'PLATIN_GRAM', name: 'Platin (Gram)' },
  { id: 'PALADYUM_GRAM', name: 'Paladyum (Gram)' },
  { id: 'BAKIR_GRAM', name: 'Bakır (Gram)' },
];

const CRYPTO_PRESETS = [
  { id: 'BTCTRY', name: 'Bitcoin (BTC)' },
  { id: 'ETHTRY', name: 'Ethereum (ETH)' },
  { id: 'SOLTRY', name: 'Solana (SOL)' },
  { id: 'BNBTRY', name: 'BNB' },
  { id: 'XRPTRY', name: 'XRP' },
  { id: 'AVAXTRY', name: 'Avalanche (AVAX)' },
];

const GROUP_LABELS: Record<AssetType, string> = {
  STOCK: 'Hisseler',
  CRYPTO: 'Kripto Paralar',
  FUND: 'Fonlar',
  IPO: 'Halka Arzlar',
  FX_GOLD: 'Emtia / Döviz',
};

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ef4444'];
const SECTOR_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#ec4899',
  '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#06b6d4', '#d946ef',
];
const STOCK_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#f59e0b',
  '#84cc16', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6',
];

interface InvestmentsViewProps {
  isDarkMode: boolean;
  assets: Asset[];
  profiles: Profile[];
  marketPrices: Record<string, MarketQuote>;
  onRefresh: () => void;
}

export const InvestmentsView = React.memo(function InvestmentsView({
  isDarkMode,
  assets,
  profiles,
  marketPrices,
  onRefresh,
}: InvestmentsViewProps) {
  const [subTab, setSubTab] = useState<'assets' | 'status'>('status');
  const [symbol, setSymbol] = useState('');
  const [type, setType] = useState<AssetType>('STOCK');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [profileId, setProfileId] = useState<string>(String(profiles[0]?.id || ''));
  const [ipoDays, setIpoDays] = useState('0');
  const [isFetchingPrice, setIsFetchingPrice] = useState(false);
  const [liveQuote, setLiveQuote] = useState<MarketQuote | null>(null);

  const [plTimeframe, setPlTimeframe] = useState<'ALL_TIME' | 'TODAY'>('ALL_TIME');
  const [expandedAssetId, setExpandedAssetId] = useState<number | null>(null);
  const [expandedCards, setExpandedCards] = useState({
    profit: false,
    category: false,
    sector: false,
    stock: false,
  });

  useEffect(() => {
    if (!profileId && profiles[0]?.id) {
      setProfileId(String(profiles[0].id));
    }
  }, [profiles, profileId]);

  const toggleCard = (card: keyof typeof expandedCards) => {
    setExpandedCards((prev) => ({ ...prev, [card]: !prev[card] }));
  };

  useEffect(() => {
    setLiveQuote(null);
    if (symbol.trim().length < 3 && (type === 'STOCK' || type === 'CRYPTO')) {
      setIsFetchingPrice(false);
      return;
    }
    if (type !== 'STOCK' && type !== 'FX_GOLD' && type !== 'CRYPTO') {
      setIsFetchingPrice(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsFetchingPrice(true);
      try {
        const fetchedData = await api.getMarketPrice(symbol, { signal: controller.signal, assetType: type });
        if (!controller.signal.aborted) {
          setLiveQuote(fetchedData);
          if (fetchedData.price !== null) {
            setPrice((prev) => (prev === '' ? numberToTurkishInput(fetchedData.price!, 4) : prev));
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError' && !controller.signal.aborted) {
          setLiveQuote(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsFetchingPrice(false);
        }
      }
    }, 500);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [symbol, type]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const numQty = parseTurkishNumber(quantity);
    const numPrice = parseTurkishNumber(price);
    if (!symbol.trim() || numQty === null || numQty <= 0 || numPrice === null || numPrice <= 0 || !profileId) {
      return;
    }

    await api.addAsset({
      profile_id: Number(profileId),
      symbol: symbol.trim().toUpperCase(),
      type,
      quantity: numQty,
      average_cost: numPrice,
      ipo_days: Number(ipoDays) || 0,
    });

    setSymbol('');
    setQuantity('');
    setPrice('');
    setIpoDays('0');
    setLiveQuote(null);
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    await api.deleteAsset(id);
    onRefresh();
  };

  const portfolio = useMemo(() => evaluatePortfolio(assets, marketPrices), [assets, marketPrices]);

  const {
    enrichedAssets,
    totalPortfolioValue,
    totalCostAllTime,
    totalAllTimeProfit,
    totalAllTimeProfitPercent,
    totalDailyProfit,
    totalDailyProfitPercent,
    missingPriceCount,
    stalePriceCount,
  } = portfolio;

  const { monthlyProfit, yearlyProfit } = useMemo(() => {
    let monthly = 0;
    let yearly = 0;
    const now = Date.now();
    for (const a of enrichedAssets) {
      const assetTime = parseAppDate(a.created_at).getTime();
      const daysDiff = Math.max((now - assetTime) / (1000 * 3600 * 24), 1);
      monthly += daysDiff <= 30 ? a.allTimeProfit : (30 / daysDiff) * a.allTimeProfit;
      yearly += daysDiff <= 365 ? a.allTimeProfit : (365 / daysDiff) * a.allTimeProfit;
    }
    return { monthlyProfit: roundDecimal(monthly, 2), yearlyProfit: roundDecimal(yearly, 2) };
  }, [enrichedAssets]);

  const groupedAssets = useMemo(
    () => ({
      STOCK: enrichedAssets.filter((a) => a.type === 'STOCK'),
      CRYPTO: enrichedAssets.filter((a) => a.type === 'CRYPTO'),
      FUND: enrichedAssets.filter((a) => a.type === 'FUND'),
      IPO: enrichedAssets.filter((a) => a.type === 'IPO'),
      FX_GOLD: enrichedAssets.filter((a) => a.type === 'FX_GOLD'),
    }),
    [enrichedAssets]
  );

  const sortedAssetsBySymbol = useMemo(() => {
    const map: Record<string, { symbol: string; quantity: number; totalValue: number; totalCost: number; type: AssetType }> = {};
    for (const asset of enrichedAssets) {
      if (!map[asset.symbol]) {
        map[asset.symbol] = { symbol: asset.symbol, quantity: 0, totalValue: 0, totalCost: 0, type: asset.type };
      }
      map[asset.symbol].quantity = roundDecimal(map[asset.symbol].quantity + asset.quantity, 8);
      map[asset.symbol].totalValue = roundDecimal(map[asset.symbol].totalValue + asset.currentValue, 2);
      map[asset.symbol].totalCost = roundDecimal(map[asset.symbol].totalCost + asset.totalCost, 2);
    }
    return Object.values(map).sort((a, b) => b.totalValue - a.totalValue);
  }, [enrichedAssets]);

  const { categoryData, totalCategoryValue, sectorData, totalSectorValue, stockDistributionData, totalStockDistributionValue } =
    useMemo(() => {
      const catData = (Object.keys(groupedAssets) as AssetType[])
        .map((key) => ({
          name: GROUP_LABELS[key],
          value: roundDecimal(groupedAssets[key].reduce((sum, a) => sum + a.currentValue, 0), 2),
        }))
        .filter((d) => d.value > 0);

      const sectorMap: Record<string, number> = {};
      const stockMap: Record<string, number> = {};
      for (const a of enrichedAssets) {
        if (a.type === 'STOCK' || a.type === 'IPO') {
          const sector = getSectorForSymbol(a.symbol);
          sectorMap[sector] = roundDecimal((sectorMap[sector] || 0) + a.currentValue, 2);
          stockMap[a.symbol] = roundDecimal((stockMap[a.symbol] || 0) + a.currentValue, 2);
        }
      }

      const secData = Object.entries(sectorMap)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .filter((d) => d.value > 0);

      const stkData = Object.entries(stockMap)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .filter((d) => d.value > 0);

      return {
        categoryData: catData,
        totalCategoryValue: catData.reduce((s, i) => s + i.value, 0),
        sectorData: secData,
        totalSectorValue: secData.reduce((s, i) => s + i.value, 0),
        stockDistributionData: stkData,
        totalStockDistributionValue: stkData.reduce((s, i) => s + i.value, 0),
      };
    }, [groupedAssets, enrichedAssets]);

  const displayProfit = plTimeframe === 'ALL_TIME' ? totalAllTimeProfit : totalDailyProfit;
  const displayProfitPercent = plTimeframe === 'ALL_TIME' ? totalAllTimeProfitPercent : totalDailyProfitPercent;
  const isPositiveProfit = displayProfit >= 0;

  const formatCompactTotal = (val: number) =>
    val >= 1_000_000
      ? `${(val / 1_000_000).toFixed(2)}M`
      : val >= 1_000
      ? `${(val / 1_000).toFixed(1)}B`
      : val.toLocaleString('tr-TR', { maximumFractionDigits: 0 });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">
          Yatırımlarım
        </h2>
        <div className="flex bg-slate-200 dark:bg-slate-700 p-1 rounded-xl">
          <button
            onClick={() => setSubTab('status')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              subTab === 'status'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Portföy Durumu
          </button>
          <button
            onClick={() => setSubTab('assets')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              subTab === 'assets'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Varlıklarım
          </button>
        </div>
      </div>

      {(missingPriceCount > 0 || stalePriceCount > 0) && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0 text-amber-500" />
          <span>
            {missingPriceCount > 0
              ? `${missingPriceCount} varlık için güncel piyasa verisi alınamadı (maliyet bazlı değerleniyor). `
              : ''}
            {stalePriceCount > 0 ? `${stalePriceCount} varlık önbellekteki son bilinen eski fiyatla gösteriliyor.` : ''}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
        <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/5 p-4 md:p-5 rounded-xl shadow-md border border-indigo-500/20 flex flex-col">
          <div>
            <h3 className="text-xs md:text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">Toplam Portföy Değeri</h3>
            <p className="text-2xl md:text-4xl font-bold tracking-tight">
              {formatCurrencyTR(totalPortfolioValue)}
            </p>
            <p className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Toplam Yatırım: {formatCurrencyTR(totalCostAllTime)}
            </p>
          </div>

          <div className="mt-4 md:mt-6 flex-1">
            <h4 className="text-[10px] md:text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 md:mb-3">
              Varlık Dağılımı
            </h4>
            <div className="space-y-2 md:space-y-3 max-h-[140px] md:max-h-[160px] overflow-y-auto pr-2">
              {sortedAssetsBySymbol.map((asset) => {
                const weight = totalPortfolioValue > 0 ? (asset.totalValue / totalPortfolioValue) * 100 : 0;
                return (
                  <div key={asset.symbol} className="flex items-center justify-between">
                    <div className="flex items-center gap-2 md:gap-3">
                      <div className="w-6 h-6 md:w-8 md:h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] md:text-xs font-bold text-slate-700 dark:text-slate-300">
                        {asset.symbol.substring(0, 2)}
                      </div>
                      <div>
                        <p className="text-xs md:text-sm font-bold text-slate-900 dark:text-white">{asset.symbol}</p>
                        <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">
                          {formatQuantityTR(asset.quantity)} Adet • Yatırım: {formatCurrencyTR(asset.totalCost)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs md:text-sm font-bold text-slate-900 dark:text-white">
                        {formatCurrencyTR(asset.totalValue)}
                      </p>
                      <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">%{formatPercentTR(weight, 1)}</p>
                    </div>
                  </div>
                );
              })}
              {sortedAssetsBySymbol.length === 0 && (
                <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 text-center py-4">
                  Henüz varlık bulunmuyor.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/5 p-4 md:p-5 rounded-xl shadow-md border border-emerald-500/20 flex flex-col">
          <div>
            <h3 className="text-xs md:text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">Toplam Kâr/Zarar</h3>
            <div className="flex items-end gap-2 md:gap-3">
              <p className={`text-2xl md:text-4xl font-bold tracking-tight ${isPositiveProfit ? 'text-emerald-600' : 'text-rose-500'}`}>
                {formatCurrencyTR(displayProfit, { showSign: true })}
              </p>
              <span
                className={`text-xs md:text-sm font-medium flex items-center px-1.5 py-0.5 md:px-2 md:py-1 rounded-md mb-1 ${
                  isPositiveProfit
                    ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'
                    : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'
                }`}
              >
                {isPositiveProfit ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                %{formatPercentTR(Math.abs(displayProfitPercent), 2)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 md:gap-2 mt-3 md:mt-4 bg-slate-50 dark:bg-slate-950 p-1 rounded-lg w-fit">
            <button
              onClick={() => setPlTimeframe('ALL_TIME')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                plTimeframe === 'ALL_TIME'
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Tüm Zamanlar
            </button>
            <button
              onClick={() => setPlTimeframe('TODAY')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                plTimeframe === 'TODAY'
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Bugün
            </button>
          </div>
        </div>
      </div>

      {subTab === 'status' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50">
            <button
              onClick={() => toggleCard('profit')}
              className="w-full flex items-center justify-between text-lg font-bold mb-2 focus:outline-none"
            >
              <span>Kâr/Zarar Özeti</span>
              {expandedCards.profit ? <ChevronUp size={20} className="text-slate-400" /> : <ChevronDown size={20} className="text-slate-400" />}
            </button>
            <AnimatePresence>
              {expandedCards.profit && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="space-y-4 pt-4">
                    <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-950 rounded-xl">
                      <span className="font-medium text-slate-600 dark:text-slate-400">Günlük</span>
                      <span className={`font-bold ${totalDailyProfit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                        {totalDailyProfit >= 0 ? '+' : ''}₺{totalDailyProfit.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-950 rounded-xl">
                      <span className="font-medium text-slate-600 dark:text-slate-400">Aylık (Tahmini)</span>
                      <span className={`font-bold ${monthlyProfit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                        {monthlyProfit >= 0 ? '+' : ''}₺{monthlyProfit.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-950 rounded-xl">
                      <span className="font-medium text-slate-600 dark:text-slate-400">Yıllık (Tahmini)</span>
                      <span className={`font-bold ${yearlyProfit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                        {yearlyProfit >= 0 ? '+' : ''}₺{yearlyProfit.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                      <span className="font-bold text-slate-800 dark:text-slate-200">Tüm Zamanlar</span>
                      <span className={`font-bold ${totalAllTimeProfit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                        {totalAllTimeProfit >= 0 ? '+' : ''}₺{totalAllTimeProfit.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {(
            [
              { key: 'category', title: 'Kategori Dağılımı', data: categoryData, total: totalCategoryValue, colors: COLORS, empty: 'Henüz varlık bulunmuyor.' },
              { key: 'sector', title: 'Sektörel Dağılım', data: sectorData, total: totalSectorValue, colors: SECTOR_COLORS, empty: 'Sektörel dağılım için hisse senedi ekleyin.' },
              { key: 'stock', title: 'Hisse Dağılımı', data: stockDistributionData, total: totalStockDistributionValue, colors: STOCK_COLORS, empty: 'Hisse dağılımı için hisse senedi ekleyin.' },
            ] as const
          ).map((chart) => (
            <div key={chart.key} className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50">
              <button
                onClick={() => toggleCard(chart.key)}
                className="w-full flex items-center justify-between text-lg font-bold mb-2 focus:outline-none"
              >
                <span>{chart.title}</span>
                {expandedCards[chart.key] ? <ChevronUp size={20} className="text-slate-400" /> : <ChevronDown size={20} className="text-slate-400" />}
              </button>
              <AnimatePresence>
                {expandedCards[chart.key] && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="pt-4">
                      {chart.data.length > 0 ? (
                        <div className="h-[300px] w-full relative">
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-8">
                            <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">Toplam</span>
                            <span className="text-lg font-bold text-slate-800 dark:text-slate-200">
                              ₺{formatCompactTotal(chart.total)}
                            </span>
                          </div>
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={chart.data}
                                cx="50%"
                                cy="50%"
                                innerRadius={65}
                                outerRadius={85}
                                paddingAngle={4}
                                cornerRadius={6}
                                dataKey="value"
                                isAnimationActive={false}
                              >
                                {chart.data.map((_, index) => (
                                  <Cell key={`cell-${index}`} fill={chart.colors[index % chart.colors.length]} />
                                ))}
                              </Pie>
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                                  borderColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                  color: isDarkMode ? '#f8fafc' : '#0f172a',
                                  borderRadius: '12px',
                                }}
                                formatter={(value: number) => `₺${value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`}
                              />
                              <Legend verticalAlign="bottom" height={36} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '11px' }} />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-64 flex items-center justify-center text-slate-400 dark:text-slate-500 text-center">
                          {chart.empty}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      )}

      {subTab === 'assets' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAdd}
            className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Profil</label>
              <select
                value={profileId}
                onChange={(e) => setProfileId(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Varlık Tipi</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AssetType)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                <option value="STOCK">Hisse Senedi (BIST)</option>
                <option value="CRYPTO">Kripto Para</option>
                <option value="FUND">Yatırım Fonu</option>
                <option value="IPO">Halka Arz</option>
                <option value="FX_GOLD">Emtia / Döviz</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Sembol / İsim</label>
              <div className="relative">
                {type === 'STOCK' ? (
                  <StockAutocomplete
                    placeholder="Örn: THYAO veya Türk Hava Yolları"
                    value={symbol}
                    onChange={setSymbol}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none uppercase"
                  />
                ) : (
                  <input
                    type="text"
                    placeholder={type === 'FX_GOLD' ? 'Örn: USDTRY, ALTIN_GRAM' : type === 'CRYPTO' ? 'Örn: BTCTRY, ETHTRY' : 'Örn: SASA, GLD'}
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none uppercase"
                  />
                )}
                {isFetchingPrice && <span className="absolute right-3 top-3 text-xs text-slate-400 font-medium">Bulunuyor...</span>}
              </div>

              {liveQuote && !isFetchingPrice && (type === 'STOCK' || type === 'FX_GOLD' || type === 'CRYPTO') && (
                liveQuote.price !== null ? (
                  <p className="text-xs text-emerald-600 mt-1 font-medium">
                    {liveQuote.status === 'stale'
                      ? 'Eski Fiyat'
                      : liveQuote.isDelayed
                      ? 'Gecikmeli Fiyat'
                      : 'Güncel Fiyat'}
                    : {formatCurrencyTR(liveQuote.price, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                    <span className="text-[10px] text-slate-400 ml-1">
                      ({liveQuote.source}
                      {liveQuote.isStale ? ' • Eski Veri' : ''})
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-1 font-medium">
                    {liveQuote.error || 'Piyasa fiyatı alınamadı — maliyeti manuel girebilirsiniz.'}
                  </p>
                )
              )}

              {type === 'FX_GOLD' && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {COMMODITIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSymbol(c.id)}
                      className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 text-xs font-medium rounded-md transition-colors"
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}

              {type === 'CRYPTO' && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {CRYPTO_PRESETS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSymbol(c.id)}
                      className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 text-xs font-medium rounded-md transition-colors"
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Adet / Lot</label>
              <TurkishNumberInput
                maxDecimals={8}
                placeholder={type === 'CRYPTO' ? 'Örn: 0,025' : 'Örn: 100'}
                value={quantity}
                onChange={setQuantity}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Birim Maliyet (₺)</label>
              <TurkishNumberInput
                maxDecimals={4}
                placeholder="Örn: 25.000,50"
                value={price}
                onChange={setPrice}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
              />
              {(() => {
                const q = parseTurkishNumber(quantity);
                const p = parseTurkishNumber(price);
                if (q === null || p === null || q <= 0 || p <= 0) return null;
                return (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                    Toplam Tutar:{' '}
                    <span className="text-slate-700 dark:text-slate-300 font-bold">
                      {formatCurrencyTR(multiplyAmount(q, p, 2))}
                    </span>
                  </p>
                );
              })()}
            </div>

            {type === 'IPO' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Tavan Günü</label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  placeholder="Örn: 5"
                  value={ipoDays}
                  onChange={(e) => setIpoDays(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            )}

            <div className="md:col-span-2 lg:col-span-3 flex justify-end mt-2">
              <button
                type="submit"
                className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-md hover:shadow-lg px-6 py-2.5 rounded-xl font-medium transition-all flex items-center gap-2"
              >
                <Plus size={18} /> Varlık Ekle
              </button>
            </div>
          </form>

          <div className="space-y-6">
            {(Object.keys(groupedAssets) as AssetType[]).map((groupKey) => {
              const group = groupedAssets[groupKey];
              if (group.length === 0) return null;

              return (
                <div
                  key={groupKey}
                  className="bg-white/95 dark:bg-slate-900/95 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50 overflow-hidden"
                >
                  <div className="bg-slate-50 dark:bg-slate-950 px-4 py-3 md:px-6 md:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <h3 className="font-bold text-sm md:text-base text-slate-800 dark:text-slate-200">{GROUP_LABELS[groupKey]}</h3>
                    <span className="text-[10px] md:text-xs font-medium text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700">
                      {group.length} Varlık
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {group.map((asset) => {
                      const isExpanded = expandedAssetId === asset.id;
                      const profile = profiles.find((p) => p.id === asset.profile_id);
                      const isPositiveReturn = asset.allTimeProfit >= 0;

                      return (
                        <div key={asset.id} className="flex flex-col">
                          <div
                            className="px-4 py-3 md:px-6 md:py-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                            onClick={() => setExpandedAssetId(isExpanded ? null : asset.id)}
                          >
                            <div className="flex items-center gap-3 md:gap-4">
                              <div className="w-8 h-8 md:w-10 md:h-10 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-xs md:text-base font-bold text-slate-700 dark:text-slate-300">
                                {asset.symbol.substring(0, 2)}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <h4 className="font-bold text-sm md:text-base text-slate-900 dark:text-white">{asset.symbol}</h4>
                                  {!asset.hasLivePrice && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-semibold">
                                      Fiyat Yok
                                    </span>
                                  )}
                                  {asset.isStalePrice && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-semibold">
                                      Eski Veri
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">{profile?.name}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-4 md:gap-6 text-right">
                              <div className="hidden sm:block">
                                <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">Maliyet</p>
                                <p className="text-xs md:text-sm font-medium">
                                  ₺{asset.totalCost.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">Güncel Getiri</p>
                                <p
                                  className={`text-xs md:text-sm font-bold flex items-center justify-end gap-1 ${
                                    isPositiveReturn ? 'text-emerald-600' : 'text-rose-500'
                                  }`}
                                >
                                  {isPositiveReturn ? '+' : ''}
                                  {asset.allTimeProfitPercent.toFixed(2)}%
                                </p>
                              </div>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 px-4 py-4 md:px-6 md:py-5">
                              <h5 className="text-xs md:text-sm font-bold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                                <Activity size={14} /> Varlık Detayları
                              </h5>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4 mb-3">
                                <div className="bg-white dark:bg-slate-900 p-2 md:p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                                  <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 mb-0.5">Miktar</p>
                                  <p className="text-xs md:text-sm font-bold">{asset.quantity.toLocaleString('tr-TR')}</p>
                                </div>
                                <div className="bg-white dark:bg-slate-900 p-2 md:p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                                  <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 mb-0.5">Ort. Maliyet</p>
                                  <p className="text-xs md:text-sm font-bold">
                                    ₺{asset.average_cost.toLocaleString('tr-TR', { maximumFractionDigits: 4 })}
                                  </p>
                                </div>
                                <div className="bg-white dark:bg-slate-900 p-2 md:p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                                  <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 mb-0.5">Güncel Fiyat</p>
                                  <p className="text-xs md:text-sm font-bold">
                                    {asset.currentPrice !== null
                                      ? `₺${asset.currentPrice.toLocaleString('tr-TR', { maximumFractionDigits: 4 })}`
                                      : 'Erişilemedi'}
                                  </p>
                                </div>
                                <div className="bg-white dark:bg-slate-900 p-2 md:p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                                  <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 mb-0.5">Değer</p>
                                  <p className="text-xs md:text-sm font-bold">
                                    ₺{asset.currentValue.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                                  </p>
                                </div>
                              </div>

                              <div className="mb-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">Veri Kaynağı</span>
                                <span
                                  className={
                                    !asset.hasLivePrice || asset.isStalePrice
                                      ? 'text-amber-600 dark:text-amber-400 font-medium'
                                      : 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  }
                                >
                                  {asset.priceSource}
                                  {asset.isStalePrice ? ' • Eski Veri' : ''}
                                  {asset.priceUpdatedAt
                                    ? ` • ${format(new Date(asset.priceUpdatedAt), 'dd MMM HH:mm', { locale: tr })}`
                                    : ''}
                                </span>
                              </div>

                              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                <div className="flex justify-between md:justify-start md:gap-4">
                                  <div>
                                    <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">Tüm Zamanlar K/Z</p>
                                    <p className={`text-xs md:text-sm font-bold ${asset.allTimeProfit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                                      {asset.allTimeProfit >= 0 ? '+' : ''}₺
                                      {asset.allTimeProfit.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                                    </p>
                                  </div>
                                  <div className="text-right md:text-left">
                                    <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">Günlük K/Z</p>
                                    <p className={`text-xs md:text-sm font-bold ${asset.dailyProfit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                                      {asset.dailyProfit >= 0 ? '+' : ''}₺
                                      {asset.dailyProfit.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDelete(asset.id);
                                  }}
                                  className="w-full md:w-auto justify-center text-rose-600 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 px-3 py-2 md:px-4 rounded-lg text-xs md:text-sm font-medium transition-colors flex items-center gap-2"
                                >
                                  <Trash2 size={14} /> Varlığı Sil
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {assets.length === 0 && (
              <div className="bg-white/95 dark:bg-slate-900/95 p-8 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50 text-center">
                <p className="text-slate-500 dark:text-slate-400">
                  Henüz varlık eklenmemiş. Yukarıdaki formdan yatırım ekleyebilirsiniz.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

export default InvestmentsView;
