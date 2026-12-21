/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense, lazy } from 'react';
import { motion } from 'motion/react';
import {
  LayoutDashboard,
  Wallet,
  TrendingUp,
  Users,
  Trash2,
  ArrowDownToLine,
  Sun,
  Moon,
  Bell,
  Settings,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { Profile, Asset, Expense, Income, MarketData, MarketQuote, Subscription, Budget } from './types';
import { api, getConnectionMode } from './services/apiClient';
import { normalizeSymbol } from './services/marketData';
import { evaluatePortfolio } from './utils/financialCalculations';
import { SettingsModal } from './components/SettingsModal';

const DashboardView = lazy(() => import('./views/DashboardView'));
const InvestmentsView = lazy(() => import('./views/InvestmentsView'));
const IncomesView = lazy(() => import('./views/IncomesView'));
const ExpensesView = lazy(() => import('./views/ExpensesView'));
const ProfilesView = lazy(() => import('./views/ProfilesView'));

type ActiveTab = 'dashboard' | 'portfolio' | 'incomes' | 'expenses' | 'profiles';
type RefreshScope = 'all' | 'portfolio' | 'incomes' | 'expenses' | 'profiles' | 'watchlist';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [marketPrices, setMarketPrices] = useState<Record<string, MarketQuote>>({});
  const [watchlist, setWatchlist] = useState<MarketData[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<string[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('theme');
      if (savedTheme) return savedTheme === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  const lastMarketFetchRef = useRef<number>(0);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const refreshMarketOnly = useCallback(async (assetList: Asset[], forceRefresh = false) => {
    const uniqueSymbols: string[] = Array.from(
      new Set<string>(assetList.map((asset) => normalizeSymbol(asset.symbol, asset.type)))
    );
    const [prices, w] = await Promise.all([
      api.getMarketPricesBatch(uniqueSymbols, { forceRefresh }),
      api.getWatchlist(),
    ]);
    setMarketPrices(prices);
    setWatchlist(w);
    lastMarketFetchRef.current = Date.now();
  }, []);

  const fetchData = useCallback(async (showLoading = false, scope: RefreshScope = 'all') => {
    if (showLoading) setLoading(true);
    try {
      if (scope === 'incomes') {
        setIncomes(await api.getIncomes());
        return;
      }
      if (scope === 'expenses') {
        const [e, subs, b] = await Promise.all([api.getExpenses(), api.getSubscriptions(), api.getBudgets()]);
        setExpenses(e);
        setSubscriptions(subs);
        setBudgets(b);
        return;
      }
      if (scope === 'profiles') {
        const [p, a] = await Promise.all([api.getProfiles(), api.getAssets()]);
        setProfiles(p);
        setAssets(a);
        return;
      }
      if (scope === 'watchlist') {
        setWatchlist(await api.getWatchlist());
        return;
      }
      if (scope === 'portfolio') {
        const a = await api.getAssets();
        setAssets(a);
        const uniqueSymbols: string[] = Array.from(
          new Set<string>(a.map((asset) => normalizeSymbol(asset.symbol, asset.type)))
        );
        setMarketPrices(await api.getMarketPricesBatch(uniqueSymbols));
        lastMarketFetchRef.current = Date.now();
        return;
      }

      const [p, a, e, inc, w, subs, processRes, b] = await Promise.all([
        api.getProfiles(),
        api.getAssets(),
        api.getExpenses(),
        api.getIncomes(),
        api.getWatchlist(),
        api.getSubscriptions(),
        api.processSubscriptions(),
        api.getBudgets(),
      ]);

      let finalExpenses = e;
      if (processRes && processRes.processedCount > 0) {
        finalExpenses = await api.getExpenses();
      }

      if (showLoading && processRes?.notifications?.length) {
        const todayStr = new Date().toISOString().split('T')[0];
        const lastNotifDate = localStorage.getItem('lastNotificationDate');
        if (lastNotifDate !== todayStr) {
          setNotifications((prev) => [...prev, ...processRes.notifications]);
          setTimeout(() => {
            setNotifications((prev) => prev.filter((n) => !processRes.notifications.includes(n)));
          }, 10000);
          if ('Notification' in window && Notification.permission === 'granted') {
            processRes.notifications.forEach((notif) => {
              new Notification('Abonelik Hatırlatıcısı', { body: notif, icon: '/favicon.ico' });
            });
          }
          localStorage.setItem('lastNotificationDate', todayStr);
        }
      }

      setProfiles(p);
      setAssets(a);
      setExpenses(finalExpenses);
      setSubscriptions(subs);
      setIncomes(inc);
      setBudgets(b);
      setWatchlist(w);

      const uniqueSymbols: string[] = Array.from(
        new Set<string>(a.map((asset) => normalizeSymbol(asset.symbol, asset.type)))
      );
      const prices = await api.getMarketPricesBatch(uniqueSymbols);
      setMarketPrices(prices);
      lastMarketFetchRef.current = Date.now();
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(true, 'all');
  }, [fetchData]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastMarketFetchRef.current > 60_000) {
        refreshMarketOnly(assets, false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [assets, refreshMarketOnly]);

  const totalPortfolioValue = useMemo(
    () => evaluatePortfolio(assets, marketPrices).totalPortfolioValue,
    [assets, marketPrices]
  );

  const connectionMode = getConnectionMode();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans flex flex-col md:flex-row relative overflow-hidden z-0">
      <div className="absolute inset-0 z-[-1] pointer-events-none bg-gradient-to-br from-indigo-50/40 via-transparent to-emerald-50/40 dark:from-indigo-950/20 dark:via-transparent dark:to-emerald-950/20" />

      {/* Mobile Header */}
      <div className="md:hidden bg-white/95 dark:bg-slate-900/95 border-b border-slate-200/50 dark:border-slate-800/50 p-4 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="InvestiQ"
            className="h-9 w-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shadow-sm"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              const fb = document.getElementById('mobile-fallback-logo');
              if (fb) fb.style.display = 'flex';
            }}
          />
          <div
            id="mobile-fallback-logo"
            className="hidden w-9 h-9 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full items-center justify-center text-white shadow-md"
          >
            <span className="font-extrabold text-sm tracking-tight">IQ</span>
          </div>
          <span className="font-extrabold text-xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500">
            InvestiQ
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="p-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5"
            title="Bağlantı Ayarları"
          >
            {connectionMode === 'offline' ? (
              <WifiOff size={20} className="text-amber-500" />
            ) : (
              <Wifi size={20} className="text-emerald-500" />
            )}
            <Settings size={20} />
          </button>
          <button
            onClick={() => setIsDarkMode((d) => !d)}
            className="p-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:bg-slate-800 rounded-lg transition-colors"
            aria-label="Tema değiştir"
          >
            {isDarkMode ? <Sun size={24} /> : <Moon size={24} />}
          </button>
        </div>
      </div>

      {/* Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 md:static md:inset-y-0 md:w-64 bg-white/95 dark:bg-slate-900/95 border-t md:border-t-0 md:border-r border-slate-200/50 dark:border-slate-800/50 p-2 md:p-4 flex flex-row md:flex-col gap-1 md:gap-2 justify-around md:justify-start shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] md:shadow-none">
        <div className="hidden md:flex flex-row items-center gap-3 px-2 py-4 mb-4">
          <img
            src="/logo.png"
            alt="InvestiQ"
            className="w-12 h-12 rounded-full shadow-sm object-cover border border-slate-200 dark:border-slate-700"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              const fb = document.getElementById('fallback-logo');
              if (fb) fb.style.display = 'flex';
            }}
          />
          <div
            id="fallback-logo"
            className="hidden w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full items-center justify-center text-white shadow-md flex-col shrink-0"
          >
            <span className="font-extrabold text-lg tracking-tight">IQ</span>
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-2xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500">
              InvestiQ
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Akıllı Yatırım Takipçiniz
            </span>
          </div>
        </div>

        <NavItem icon={<LayoutDashboard />} label="Özet" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
        <NavItem icon={<TrendingUp />} label="Yatırımlar" active={activeTab === 'portfolio'} onClick={() => setActiveTab('portfolio')} />
        <NavItem icon={<ArrowDownToLine />} label="Gelirler" active={activeTab === 'incomes'} onClick={() => setActiveTab('incomes')} />
        <NavItem icon={<Wallet />} label="Harcamalar" active={activeTab === 'expenses'} onClick={() => setActiveTab('expenses')} />
        <NavItem icon={<Users />} label="Hane" active={activeTab === 'profiles'} onClick={() => setActiveTab('profiles')} />

        <div className="hidden md:flex flex-col gap-2 mt-auto pt-4 border-t border-slate-200 dark:border-slate-700">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 w-full text-left"
          >
            <div className="flex items-center gap-3">
              <Settings size={20} />
              <span className="font-medium text-sm">Bağlantı Ayarları</span>
            </div>
            {connectionMode === 'offline' ? (
              <span className="text-[10px] bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded font-semibold">
                Çevrimdışı
              </span>
            ) : (
              <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.5 rounded font-semibold">
                Çevrimiçi
              </span>
            )}
          </button>
          <button
            onClick={() => setIsDarkMode((d) => !d)}
            className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 w-full"
          >
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
            <span className="font-medium">{isDarkMode ? 'Açık Tema' : 'Koyu Tema'}</span>
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 p-4 pb-24 md:p-8 md:pb-8 overflow-y-auto relative">
        {notifications.length > 0 && (
          <div className="absolute top-4 right-4 z-50 flex flex-col gap-2">
            {notifications.map((notif, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-slate-800 border-l-4 border-emerald-500 p-4 rounded-xl shadow-lg flex items-start gap-3 max-w-sm"
              >
                <div className="text-emerald-500 mt-0.5">
                  <Bell size={18} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{notif}</p>
                </div>
                <button
                  onClick={() => setNotifications((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <Trash2 size={16} />
                </button>
              </motion.div>
            ))}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500" />
          </div>
        ) : (
          <div className="max-w-5xl mx-auto">
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-20">
                  <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-emerald-500" />
                </div>
              }
            >
              {activeTab === 'dashboard' && (
                <DashboardView
                  isDarkMode={isDarkMode}
                  totalPortfolio={totalPortfolioValue}
                  assets={assets}
                  expenses={expenses}
                  incomes={incomes}
                  profiles={profiles}
                  marketPrices={marketPrices}
                  watchlist={watchlist}
                  budgets={budgets}
                  onRefresh={() => fetchData(false, 'watchlist')}
                />
              )}
              {activeTab === 'portfolio' && (
                <InvestmentsView
                  isDarkMode={isDarkMode}
                  assets={assets}
                  profiles={profiles}
                  marketPrices={marketPrices}
                  onRefresh={() => fetchData(false, 'portfolio')}
                />
              )}
              {activeTab === 'incomes' && (
                <IncomesView incomes={incomes} onRefresh={() => fetchData(false, 'incomes')} />
              )}
              {activeTab === 'expenses' && (
                <ExpensesView
                  expenses={expenses}
                  subscriptions={subscriptions}
                  budgets={budgets}
                  onRefresh={() => fetchData(false, 'expenses')}
                />
              )}
              {activeTab === 'profiles' && (
                <ProfilesView profiles={profiles} onRefresh={() => fetchData(false, 'profiles')} />
              )}
            </Suspense>
          </div>
        )}
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSaved={() => {
          setIsSettingsOpen(false);
          fetchData(true, 'all');
        }}
      />
    </div>
  );
}

const NavItem = React.memo(function NavItem({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col md:flex-row items-center justify-center md:justify-start gap-1 md:gap-3 flex-1 md:flex-none py-2 md:px-4 md:py-3 rounded-xl transition-all duration-150 ${
        active
          ? 'text-white bg-gradient-to-r from-emerald-500 to-teal-600 shadow-md font-medium'
          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white md:hover:bg-slate-100/50 md:dark:hover:bg-slate-800/50'
      }`}
    >
      <div className={`${active ? 'scale-110' : 'scale-100'} transition-transform duration-150`}>{icon}</div>
      <span className="text-[10px] md:text-base leading-none mt-1 md:mt-0">{label}</span>
    </button>
  );
});
