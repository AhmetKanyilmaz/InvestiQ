/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LayoutDashboard, 
  Wallet, 
  TrendingUp, 
  Users, 
  Plus, 
  Trash2, 
  AlertCircle,
  TrendingDown,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  ArrowDownToLine,
  MonitorPlay,
  Music,
  Youtube,
  Package,
  Tv,
  Sparkles,
  Sun,
  Moon,
  Bell,
  ChevronDown,
  ChevronUp,
  Settings,
  Wifi,
  WifiOff,
  Globe,
  RefreshCw,
  Check
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { Profile, Asset, Expense, Income, OpportunityCost, MarketData, MarketQuote, Subscription, Budget, AssetType } from './types';
import { StockAutocomplete } from './components/StockAutocomplete';
import { getSectorForSymbol } from './data/bistSectors';
import { localApi } from './lib/localApi';
import { MarketDataService, normalizeSymbol } from './services/marketData';

// --- API Services ---
const API_BASE_URL_KEY = 'api_server_url';

export const getConnectionMode = (): 'cloud' | 'offline' => {
  const saved = localStorage.getItem('connection_mode');
  if (saved === 'cloud' || saved === 'offline') return saved;

  // Default to offline on mobile/capacitor devices so they work immediately
  const origin = window.location.origin;
  const isMobile = origin.includes('file://') ||
                   origin === 'http://localhost' ||
                   (origin.includes('localhost') && !origin.includes(':3000')) ||
                   origin.startsWith('capacitor://') ||
                   origin.startsWith('ionic://');

  return isMobile ? 'offline' : 'cloud';
};

export const getApiBaseUrl = () => {
  const saved = localStorage.getItem(API_BASE_URL_KEY);
  if (saved) return saved.trim().replace(/\/$/, '');
  return '';
};

const marketService = new MarketDataService({
  getApiBaseUrl,
  isCloudMode: () => getConnectionMode() === 'cloud',
});

const customFetch = (path: string, options?: RequestInit) => {
  const baseUrl = getApiBaseUrl();
  const fullUrl = baseUrl ? `${baseUrl}${path}` : path;
  return fetch(fullUrl, options);
};

const api = {
  getProfiles: async () => {
    if (getConnectionMode() === 'offline') return localApi.getProfiles();
    return (await customFetch('/api/profiles')).json();
  },
  addProfile: async (name: string) => {
    if (getConnectionMode() === 'offline') return localApi.addProfile(name);
    const res = await customFetch('/api/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    return res.json();
  },
  deleteProfile: async (id: number) => {
    if (getConnectionMode() === 'offline') return localApi.deleteProfile(id);
    return customFetch(`/api/profiles/${id}`, { method: 'DELETE' });
  },
  
  getAssets: async () => {
    if (getConnectionMode() === 'offline') return localApi.getAssets();
    return (await customFetch('/api/assets')).json();
  },
  addAsset: async (asset: Omit<Asset, 'id' | 'created_at'>) => {
    if (getConnectionMode() === 'offline') return localApi.addAsset(asset);
    const res = await customFetch('/api/assets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(asset)
    });
    return res.json();
  },
  deleteAsset: async (id: number) => {
    if (getConnectionMode() === 'offline') return localApi.deleteAsset(id);
    return customFetch(`/api/assets/${id}`, { method: 'DELETE' });
  },
  
  getExpenses: async () => {
    if (getConnectionMode() === 'offline') return localApi.getExpenses();
    return (await customFetch('/api/expenses')).json();
  },
  addExpense: async (expense: Omit<Expense, 'id' | 'created_at'>) => {
    if (getConnectionMode() === 'offline') return localApi.addExpense(expense);
    const res = await customFetch('/api/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(expense)
    });
    return res.json();
  },
  deleteExpense: async (id: number) => {
    if (getConnectionMode() === 'offline') return localApi.deleteExpense(id);
    return customFetch(`/api/expenses/${id}`, { method: 'DELETE' });
  },
  
  getIncomes: async () => {
    if (getConnectionMode() === 'offline') return localApi.getIncomes();
    return (await customFetch('/api/incomes')).json();
  },
  addIncome: async (income: Omit<Income, 'id' | 'created_at'>) => {
    if (getConnectionMode() === 'offline') return localApi.addIncome(income);
    const res = await customFetch('/api/incomes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(income)
    });
    return res.json();
  },
  deleteIncome: async (id: number) => {
    if (getConnectionMode() === 'offline') return localApi.deleteIncome(id);
    return customFetch(`/api/incomes/${id}`, { method: 'DELETE' }),
    customFetch(`/api/incomes/${id}`, { method: 'DELETE' });
  },

  getSubscriptions: async () => {
    if (getConnectionMode() === 'offline') return localApi.getSubscriptions();
    return (await customFetch('/api/subscriptions')).json();
  },
  addSubscription: async (sub: Omit<Subscription, 'id' | 'created_at' | 'last_processed_date' | 'is_active'>) => {
    if (getConnectionMode() === 'offline') return localApi.addSubscription(sub);
    const res = await customFetch('/api/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sub)
    });
    return res.json();
  },
  deleteSubscription: async (id: number) => {
    if (getConnectionMode() === 'offline') return localApi.deleteSubscription(id);
    return customFetch(`/api/subscriptions/${id}`, { method: 'DELETE' });
  },
  processSubscriptions: async () => {
    if (getConnectionMode() === 'offline') return localApi.processSubscriptions();
    return (await customFetch('/api/subscriptions/process', { method: 'POST' })).json();
  },

  getBudgets: async () => {
    if (getConnectionMode() === 'offline') return localApi.getBudgets();
    return (await customFetch('/api/budgets')).json();
  },
  addBudget: async (budget: { category: string, limit_amount: number }) => {
    if (getConnectionMode() === 'offline') return localApi.addBudget(budget);
    const res = await customFetch('/api/budgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(budget)
    });
    return res.json();
  },
  deleteBudget: async (id: number) => {
    if (getConnectionMode() === 'offline') return localApi.deleteBudget(id);
    return customFetch(`/api/budgets/${id}`, { method: 'DELETE' });
  },

  getWatchlist: async (): Promise<MarketData[]> => {
    if (getConnectionMode() === 'offline') {
      const symbols = await localApi.getWatchlistSymbols();
      const quotesMap = await marketService.getQuotes(symbols);
      return symbols.map((sym) => {
        const normalized = normalizeSymbol(sym);
        return quotesMap[normalized] || {
          symbol: normalized,
          price: null,
          change: null,
          currency: 'TRY',
          source: 'Erişilemedi',
          updatedAt: null,
          isDelayed: true,
          isStale: false,
          status: 'unavailable' as const,
          error: 'Veri alınamadı',
        };
      });
    }
    const res = await customFetch('/api/market/watchlist');
    if (!res.ok) return [];
    return res.json();
  },
  addWatchlist: async (symbol: string) => {
    if (getConnectionMode() === 'offline') return localApi.addWatchlist(symbol);
    const res = await customFetch('/api/market/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol })
    });
    return res.json();
  },
  deleteWatchlist: async (symbol: string) => {
    if (getConnectionMode() === 'offline') return localApi.deleteWatchlist(symbol);
    return customFetch(`/api/market/watchlist/${encodeURIComponent(symbol)}`, { method: 'DELETE' });
  },

  getMarketPrice: async (symbol: string, options?: { signal?: AbortSignal; assetType?: string; forceRefresh?: boolean }): Promise<MarketQuote> => {
    return marketService.getQuote(symbol, options);
  },

  getMarketPricesBatch: async (symbols: string[], options?: { signal?: AbortSignal; forceRefresh?: boolean }): Promise<Record<string, MarketQuote>> => {
    return marketService.getQuotes(symbols, options);
  }
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'portfolio' | 'incomes' | 'expenses' | 'profiles'>('dashboard');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [marketPrices, setMarketPrices] = useState<Record<string, MarketQuote>>({});
  const [watchlist, setWatchlist] = useState<MarketData[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<string[]>([]);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('theme');
      if (savedTheme) {
        return savedTheme === 'dark';
      }
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  // Settings & Connection States
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [tempMode, setTempMode] = useState<'cloud' | 'offline'>(getConnectionMode());
  const [tempUrl, setTempUrl] = useState(() => {
    return localStorage.getItem('api_server_url') || '';
  });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const testServerConnection = async () => {
    setTesting(true);
    setTestResult(null);
    const cleanUrl = tempUrl.trim().replace(/\/$/, '');
    if (!cleanUrl && window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
      setTestResult({ success: false, message: 'Lütfen geçerli bir sunucu API adresi girin.' });
      setTesting(false);
      return;
    }
    try {
      const targetUrl = cleanUrl;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000); // 6s timeout

      const res = await fetch(`${targetUrl}/api/profiles`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      
      if (res.ok) {
        setTestResult({ success: true, message: 'Bağlantı Başarılı! Sunucu aktif ve yanıt veriyor.' });
      } else {
        setTestResult({ success: false, message: `Sunucu hata kodu döndürdü: ${res.status}` });
      }
    } catch (e: any) {
      setTestResult({ success: false, message: 'Bağlantı Başarısız! Sunucuya erişilemiyor. Lütfen adresi veya Wi-Fi ağınızı kontrol edin.' });
    } finally {
      setTesting(false);
    }
  };

  const saveSettings = () => {
    localStorage.setItem('connection_mode', tempMode);
    localStorage.setItem('api_server_url', tempUrl.trim());
    setIsSettingsOpen(false);
    setTestResult(null);
    fetchData(true);
  };

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const lastMarketFetchRef = useRef<number>(0);

  const refreshMarketOnly = useCallback(async (assetList: Asset[], forceRefresh = false) => {
    const uniqueSymbols: string[] = Array.from(
      new Set<string>(assetList.map((asset: Asset) => normalizeSymbol(asset.symbol, asset.type)))
    );
    const [prices, w] = await Promise.all([
      api.getMarketPricesBatch(uniqueSymbols, { forceRefresh }),
      api.getWatchlist(),
    ]);
    setMarketPrices(prices);
    setWatchlist(w);
    lastMarketFetchRef.current = Date.now();
  }, []);

  const fetchData = useCallback(async (showLoading = false, scope: 'all' | 'portfolio' | 'incomes' | 'expenses' | 'profiles' | 'watchlist' = 'all') => {
    if (showLoading) setLoading(true);
    try {
      if (scope === 'incomes') {
        setIncomes(await api.getIncomes());
        return;
      }
      if (scope === 'expenses') {
        const [e, subs, b] = await Promise.all([
          api.getExpenses(),
          api.getSubscriptions(),
          api.getBudgets(),
        ]);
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
          new Set<string>(a.map((asset: Asset) => normalizeSymbol(asset.symbol, asset.type)))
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
        api.getBudgets()
      ]);

      let finalExpenses = e;
      if (processRes && processRes.processedCount > 0) {
        finalExpenses = await api.getExpenses();
      }

      if (showLoading && processRes && processRes.notifications && processRes.notifications.length > 0) {
        const todayStr = new Date().toISOString().split('T')[0];
        const lastNotifDate = localStorage.getItem('lastNotificationDate');

        if (lastNotifDate !== todayStr) {
          setNotifications(prev => [...prev, ...processRes.notifications]);

          setTimeout(() => {
            setNotifications(prev => prev.filter(n => !processRes.notifications.includes(n)));
          }, 10000);

          if ('Notification' in window) {
            Notification.requestPermission().then(permission => {
              if (permission === 'granted') {
                processRes.notifications.forEach((notif: string) => {
                  new Notification('Abonelik Hatırlatıcısı', {
                    body: notif,
                    icon: '/favicon.ico'
                  });
                });
              }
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

      const uniqueSymbols: string[] = Array.from(new Set<string>(a.map((asset: Asset) => normalizeSymbol(asset.symbol, asset.type))));
      const prices = await api.getMarketPricesBatch(uniqueSymbols);
      setMarketPrices(prices);
      lastMarketFetchRef.current = Date.now();
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(true, 'all');
  }, [fetchData]);

  // Pause background activity; on foreground resume refresh only stale market quotes (>60s)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const elapsed = Date.now() - lastMarketFetchRef.current;
        if (elapsed > 60_000) {
          refreshMarketOnly(assets, false);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [assets, refreshMarketOnly]);

  const calculateIpoProjection = (price: number, days: number) => {
    return price * Math.pow(1.10, days);
  };

  const totalPortfolioValue = useMemo(() => {
    return assets.reduce((total, asset) => {
      const quotePrice = marketPrices[normalizeSymbol(asset.symbol, asset.type)]?.price;
      let currentPrice = quotePrice !== null && quotePrice !== undefined ? quotePrice : asset.average_cost;
      if (asset.type === 'IPO') {
        currentPrice = calculateIpoProjection(asset.average_cost, asset.ipo_days);
      }
      return total + (currentPrice * asset.quantity);
    }, 0);
  }, [assets, marketPrices]);

  const totalExpensesValue = useMemo(() => expenses.reduce((sum, e) => sum + e.amount, 0), [expenses]);
  const totalIncomesValue = useMemo(() => incomes.reduce((sum, i) => sum + i.amount, 0), [incomes]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans flex flex-col md:flex-row relative overflow-hidden z-0">
      {/* Lightweight Background Accent (avoids heavy GPU blur-[120px] on mobile WebView) */}
      <div className="absolute inset-0 z-[-1] pointer-events-none bg-gradient-to-br from-indigo-50/40 via-transparent to-emerald-50/40 dark:from-indigo-950/20 dark:via-transparent dark:to-emerald-950/20" />
      
      {/* Mobile Header */}
      <div className="md:hidden bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200/50 dark:border-slate-800/50 p-4 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <img 
            src="/logo.png" 
            alt="InvestiQ" 
            className="h-9 w-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shadow-sm"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              document.getElementById('mobile-fallback-logo')!.style.display = 'flex';
            }}
          />
          <div id="mobile-fallback-logo" className="hidden w-9 h-9 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full items-center justify-center text-white shadow-md">
            <span className="font-extrabold text-sm tracking-tight">IQ</span>
          </div>
          <span className="font-extrabold text-xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500">InvestiQ</span>
        </div>
        <div className="flex items-center gap-2">
          <button 
            onClick={() => {
              setTempMode(getConnectionMode());
              setTempUrl(localStorage.getItem('api_server_url') || '');
              setIsSettingsOpen(true);
            }}
            className="p-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5"
            title="Bağlantı Ayarları"
          >
            {getConnectionMode() === 'offline' ? (
              <WifiOff size={20} className="text-amber-500 animate-pulse" />
            ) : (
              <Wifi size={20} className="text-emerald-500" />
            )}
            <Settings size={20} />
          </button>
          <button 
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:bg-slate-800 rounded-lg transition-colors"
          >
            {isDarkMode ? <Sun size={24} /> : <Moon size={24} />}
          </button>
        </div>
      </div>

      {/* Navigation */}
      <nav className="
        fixed bottom-0 left-0 right-0 z-40
        md:static md:inset-y-0 md:w-64
        bg-white/80 dark:bg-slate-900/80 bg-white/95 dark:bg-slate-900/95
        border-t md:border-t-0 md:border-r border-slate-200/50 dark:border-slate-800/50 
        p-2 md:p-4 
        flex flex-row md:flex-col gap-1 md:gap-2
        justify-around md:justify-start
        shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] md:shadow-none
      ">
        <div className="hidden md:flex flex-row items-center gap-3 px-2 py-4 mb-4">
          <img 
            src="/logo.png" 
            alt="InvestiQ" 
            className="w-12 h-12 rounded-full shadow-sm object-cover border border-slate-200 dark:border-slate-700"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              document.getElementById('fallback-logo')!.style.display = 'flex';
            }}
          />
          <div id="fallback-logo" className="hidden w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full items-center justify-center text-white shadow-md flex-col shrink-0">
            <span className="font-extrabold text-lg tracking-tight">IQ</span>
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-2xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500">InvestiQ</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Akıllı Yatırım Takipçiniz</span>
          </div>
        </div>

        <NavItem icon={<LayoutDashboard />} label="Özet" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
        <NavItem icon={<TrendingUp />} label="Yatırımlar" active={activeTab === 'portfolio'} onClick={() => setActiveTab('portfolio')} />
        <NavItem icon={<ArrowDownToLine />} label="Gelirler" active={activeTab === 'incomes'} onClick={() => setActiveTab('incomes')} />
        <NavItem icon={<Wallet />} label="Harcamalar" active={activeTab === 'expenses'} onClick={() => setActiveTab('expenses')} />
        <NavItem icon={<Users />} label="Hane" active={activeTab === 'profiles'} onClick={() => setActiveTab('profiles')} />
        
        <div className="hidden md:flex flex-col gap-2 mt-auto pt-4 border-t border-slate-200 dark:border-slate-700">
          <button
            onClick={() => {
              setTempMode(getConnectionMode());
              setTempUrl(localStorage.getItem('api_server_url') || '');
              setIsSettingsOpen(true);
            }}
            className="flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:bg-slate-800 w-full text-left"
          >
            <div className="flex items-center gap-3">
              <Settings size={20} />
              <span className="font-medium text-sm">Bağlantı Ayarları</span>
            </div>
            {getConnectionMode() === 'offline' ? (
              <span className="text-[10px] bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded font-semibold">Çevrimdışı</span>
            ) : (
              <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.5 rounded font-semibold">Çevrimiçi</span>
            )}
          </button>
          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:bg-slate-800 w-full"
          >
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
            <span className="font-medium">{isDarkMode ? 'Açık Tema' : 'Koyu Tema'}</span>
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 p-4 pb-24 md:p-8 md:pb-8 overflow-y-auto relative">
        {/* Notifications Toast */}
        {notifications.length > 0 && (
          <div className="absolute top-4 right-4 z-50 flex flex-col gap-2">
            {notifications.map((notif, idx) => (
              <motion.div 
                key={idx}
                initial={{ opacity: 0, y: -20, x: 20 }}
                animate={{ opacity: 1, y: 0, x: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="bg-white dark:bg-slate-800 border-l-4 border-emerald-500 p-4 rounded-xl shadow-lg flex items-start gap-3 max-w-sm"
              >
                <div className="text-emerald-500 mt-0.5"><Bell size={18} /></div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{notif}</p>
                </div>
                <button 
                  onClick={() => setNotifications(prev => prev.filter((_, i) => i !== idx))}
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
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
          </div>
        ) : (
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="max-w-5xl mx-auto"
          >
            {activeTab === 'dashboard' && (
              <DashboardView 
                isDarkMode={isDarkMode}
                totalPortfolio={totalPortfolioValue} 
                totalExpenses={totalExpensesValue} 
                totalIncomes={totalIncomesValue}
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
              <IncomesView 
                incomes={incomes} 
                onRefresh={() => fetchData(false, 'incomes')} 
              />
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
              <ProfilesView 
                profiles={profiles} 
                onRefresh={() => fetchData(false, 'profiles')} 
              />
            )}
          </motion.div>
        )}
      </main>

      {/* Connection Settings Modal */}
      <AnimatePresence>
        {isSettingsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 relative text-slate-800 dark:text-slate-100"
            >
              <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                <Settings className="text-emerald-500 animate-spin-slow" />
                Bağlantı Ayarları
              </h3>
              
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
                Telefonunuzda veya çevrimdışı ortamlarda çalışırken verilerinizin nereye kaydedileceğini seçin.
              </p>

              {/* Mode Selection */}
              <div className="grid grid-cols-2 gap-3 mb-5">
                <button
                  onClick={() => {
                    setTempMode('offline');
                  }}
                  className={`p-3 rounded-2xl border-2 flex flex-col items-center text-center gap-1.5 transition-all ${
                    tempMode === 'offline' 
                      ? 'border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200' 
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-400'
                  }`}
                >
                  <WifiOff size={24} className={tempMode === 'offline' ? 'text-amber-500' : 'text-slate-400'} />
                  <span className="text-xs font-bold">Çevrimdışı (Cihaz)</span>
                  <span className="text-[10px] opacity-85 leading-tight">Veriler yerel saklanır. Sunucu gerekmez.</span>
                </button>

                <button
                  onClick={() => {
                    setTempMode('cloud');
                  }}
                  className={`p-3 rounded-2xl border-2 flex flex-col items-center text-center gap-1.5 transition-all ${
                    tempMode === 'cloud' 
                      ? 'border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200' 
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-400'
                  }`}
                >
                  <Wifi size={24} className={tempMode === 'cloud' ? 'text-emerald-500' : 'text-slate-400'} />
                  <span className="text-xs font-bold">Çevrimiçi (Sunucu)</span>
                  <span className="text-[10px] opacity-85 leading-tight">Veriler merkezi veri tabanına kaydedilir.</span>
                </button>
              </div>

              {/* Cloud Connection Configuration */}
              {tempMode === 'cloud' && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="space-y-4 mb-5 overflow-hidden"
                >
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                      Sunucu API Adresi (URL)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={tempUrl}
                        onChange={(e) => setTempUrl(e.target.value)}
                        placeholder="Örn: http://192.168.1.50:3000"
                        className="flex-1 px-4 py-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={testServerConnection}
                        disabled={testing}
                        className="px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1"
                      >
                        {testing ? (
                          <RefreshCw size={14} className="animate-spin" />
                        ) : (
                          'Test'
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Test Result Message */}
                  {testResult && (
                    <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                      testResult.success 
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' 
                        : 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                    }`}>
                      {testResult.success ? <Check size={16} /> : <AlertCircle size={16} />}
                      <span className="leading-snug">{testResult.message}</span>
                    </div>
                  )}

                  <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    <span className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">Android Telefon İpuçları:</span>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      1. Kendi bilgisayarınızda çalışan sunucuya bağlanmak için bilgisayarınızın yerel IP adresini kullanın (örn: <code className="bg-slate-200 dark:bg-slate-800 px-1 rounded">http://192.168.1.50:3000</code>).<br />
                      2. Telefonunuzun ve bilgisayarınızın <strong>aynı Wi-Fi ağına</strong> bağlı olduğundan emin olun.<br />
                      3. Emulator kullanıyorsanız <code className="bg-slate-200 dark:bg-slate-800 px-1 rounded">http://10.0.2.2:3000</code> adresini girin.
                    </p>
                  </div>
                </motion.div>
              )}

              {tempMode === 'offline' && (
                <div className="bg-amber-500/10 text-amber-700 dark:text-amber-300 p-4 rounded-2xl text-xs border border-amber-500/20 mb-5 flex items-start gap-2.5">
                  <AlertCircle size={18} className="shrink-0 mt-0.5 text-amber-500" />
                  <div>
                    <p className="font-bold mb-0.5">Sunucusuz Çevrimdışı Mod</p>
                    <p className="leading-relaxed opacity-90">
                      Tüm verileriniz tamamen yerel tarayıcı hafızasında (localStorage) saklanır. Kurulum gerektirmez, hemen başlayabilirsiniz!
                    </p>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setIsSettingsOpen(false);
                    setTestResult(null);
                  }}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold rounded-2xl text-sm transition-colors"
                >
                  Kapat
                </button>
                <button
                  onClick={saveSettings}
                  className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-2xl text-sm transition-colors shadow-lg shadow-emerald-500/20"
                >
                  Kaydet ve Yenile
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NavItem({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col md:flex-row items-center justify-center md:justify-start gap-1 md:gap-3 flex-1 md:flex-none py-2 md:px-4 md:py-3 rounded-xl transition-all duration-200 ${
        active 
          ? 'text-white bg-gradient-to-r from-emerald-500 to-teal-600 shadow-md font-medium' 
          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white md:hover:bg-slate-100/50 md:dark:hover:bg-slate-800/50'
      }`}
    >
      <div className={`${active ? 'scale-110 drop-shadow-sm' : 'scale-100'} transition-transform duration-200`}>
        {icon}
      </div>
      <span className="text-[10px] md:text-base leading-none mt-1 md:mt-0">{label}</span>
    </button>
  );
}

// --- Views ---

function DashboardView({ isDarkMode, totalPortfolio, totalExpenses, totalIncomes, assets, expenses, incomes, profiles, marketPrices, watchlist, budgets, onRefresh }: any) {
  const [newSymbol, setNewSymbol] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [periodFilter, setPeriodFilter] = useState('all');

  // Tarihleri güvenli şekilde parse et (hem SQLite UTC hem ISO 8601 destekler)
  const parseDate = (dateStr: string) => {
    if (!dateStr) return new Date();
    const normalized = dateStr.includes('T')
      ? dateStr
      : dateStr.replace(' ', 'T') + (dateStr.endsWith('Z') ? '' : 'Z');
    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  };

  // Filtrelenmiş verileri getir
  const getFilteredData = () => {
    let filteredIncomes = incomes;
    let filteredExpenses = expenses;
    
    if (periodFilter !== 'all') {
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
        // Specific month: YYYY-MM
        const [year, month] = periodFilter.split('-');
        startDate = new Date(parseInt(year), parseInt(month) - 1, 1);
        endDate = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59);
      } else if (periodFilter.length === 4) {
        // Specific year: YYYY
        const year = parseInt(periodFilter);
        startDate = new Date(year, 0, 1);
        endDate = new Date(year, 11, 31, 23, 59, 59);
      }
      
      filteredIncomes = incomes.filter((i: Income) => {
        const d = parseDate(i.created_at);
        return d >= startDate && d <= endDate;
      });
      filteredExpenses = expenses.filter((e: Expense) => {
        const d = parseDate(e.created_at);
        return d >= startDate && d <= endDate;
      });
    }
    
    return { filteredIncomes, filteredExpenses };
  };

  const { filteredIncomes, filteredExpenses } = getFilteredData();
  const displayTotalIncomes = filteredIncomes.reduce((sum: number, i: Income) => sum + i.amount, 0);
  const displayTotalExpenses = filteredExpenses.reduce((sum: number, e: Expense) => sum + e.amount, 0);
  const displayTotalSavings = displayTotalIncomes - displayTotalExpenses;

  // Generate period options
  const getPeriodOptions = () => {
    const options: { value: string; label: string; disabled?: boolean }[] = [
      { value: 'all', label: 'Tüm Zamanlar' },
      { value: '3m', label: 'Son 3 Ay' },
      { value: '6m', label: 'Son 6 Ay' },
      { value: '1y', label: 'Son 1 Yıl' },
      { value: '3y', label: 'Son 3 Yıl' },
      { value: '5y', label: 'Son 5 Yıl' },
    ];
    
    const dates = [...incomes, ...expenses].map(item => parseDate(item.created_at));
    if (dates.length === 0) return options;
    
    const minDate = new Date(Math.min(...dates.map(d => d.getTime())));
    const maxDate = new Date(Math.max(...dates.map(d => d.getTime())));
    
    // Add years
    options.push({ value: 'divider1', label: '--- Yıllar ---', disabled: true });
    for (let y = maxDate.getFullYear(); y >= minDate.getFullYear(); y--) {
      options.push({ value: y.toString(), label: `${y} Yılı` });
    }
    
    // Add months
    options.push({ value: 'divider2', label: '--- Aylar ---', disabled: true });
    const months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    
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
  };

  // Son 6 ayın verilerini hazırla
  const getMonthlyData = () => {
    const months = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
    const dataMap: Record<string, { name: string, gelir: number, harcama: number, yatirim: number, tasarruf: number, monthIndex: number, year: number }> = {};
    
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
        year: d.getFullYear()
      };
    }

    if (incomes) {
      incomes.forEach((inc: Income) => {
        const d = parseDate(inc.created_at);
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        if (dataMap[key]) {
          dataMap[key].gelir += inc.amount;
        }
      });
    }

    if (expenses) {
      expenses.forEach((e: Expense) => {
        const d = parseDate(e.created_at);
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        if (dataMap[key]) {
          dataMap[key].harcama += e.amount;
        }
      });
    }

    if (assets) {
      assets.forEach((a: Asset) => {
        const d = parseDate(a.created_at);
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        if (dataMap[key]) {
          dataMap[key].yatirim += (a.average_cost * a.quantity);
        }
      });
    }

    return Object.values(dataMap).map(data => {
      data.tasarruf = data.gelir - data.harcama;
      return data;
    }).sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      return a.monthIndex - b.monthIndex;
    });
  };

  const monthlyData = getMonthlyData();
  const currentMonthData = monthlyData[monthlyData.length - 1];
  const prevMonthData = monthlyData[monthlyData.length - 2];

  const calcChange = (current: number, prev: number) => {
    if (prev === 0) return current > 0 ? 100 : 0;
    return ((current - prev) / prev) * 100;
  };

  const incomeChange = calcChange(currentMonthData.gelir, prevMonthData.gelir);
  const expenseChange = calcChange(currentMonthData.harcama, prevMonthData.harcama);
  const investmentChange = calcChange(currentMonthData.yatirim, prevMonthData.yatirim);
  const savingsChange = calcChange(currentMonthData.tasarruf, prevMonthData.tasarruf);

  const investmentRatio = currentMonthData.gelir > 0 ? (currentMonthData.yatirim / currentMonthData.gelir) * 100 : 0;

  const handleAddWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSymbol) return;
    setIsAdding(true);
    await api.addWatchlist(newSymbol);
    setNewSymbol('');
    setIsAdding(false);
    onRefresh();
  };

  const handleDeleteWatchlist = async (symbol: string) => {
    await api.deleteWatchlist(symbol);
    onRefresh();
  };

  const getBudgetWarnings = () => {
    if (!budgets || !expenses) return [];
    
    const currentMonth = new Date().toISOString().slice(0, 7);
    const currentMonthExpenses = expenses.filter((e: Expense) => e.created_at.startsWith(currentMonth));
    
    const warnings: { category: string, spent: number, limit: number, isExceeded: boolean }[] = [];
    
    budgets.forEach((budget: Budget) => {
      const spent = currentMonthExpenses
        .filter((e: Expense) => e.category === budget.category)
        .reduce((sum: number, e: Expense) => sum + e.amount, 0);
        
      if (spent > budget.limit_amount) {
        warnings.push({ category: budget.category, spent, limit: budget.limit_amount, isExceeded: true });
      } else if (spent >= budget.limit_amount * 0.8) {
        warnings.push({ category: budget.category, spent, limit: budget.limit_amount, isExceeded: false });
      }
    });
    
    return warnings;
  };

  const budgetWarnings = getBudgetWarnings();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">Finansal Özet</h2>
        <select 
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-medium shadow-sm"
        >
          {getPeriodOptions().map((opt, i) => (
            <option key={i} value={opt.value} disabled={opt.disabled}>{opt.label}</option>
          ))}
        </select>
      </div>

      {budgetWarnings.length > 0 && (
        <div className="flex flex-col gap-2">
          {budgetWarnings.map((warning, idx) => (
            <motion.div 
              key={idx}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`p-4 rounded-xl flex items-start gap-4 border ${warning.isExceeded ? 'bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800' : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800'}`}
            >
              <div className={`mt-1 ${warning.isExceeded ? 'text-rose-500 dark:text-rose-400' : 'text-amber-500 dark:text-amber-400'}`}>
                <AlertCircle size={24} />
              </div>
              <div>
                <h3 className={`font-bold ${warning.isExceeded ? 'text-rose-800 dark:text-rose-300' : 'text-amber-800 dark:text-amber-300'}`}>
                  {warning.isExceeded ? 'Bütçe Aşıldı' : 'Bütçe Limitine Yaklaşıldı'}
                </h3>
                <p className={`mt-1 text-sm ${warning.isExceeded ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                  <strong>{warning.category}</strong> kategorisi için bu ay <strong>₺{warning.spent.toLocaleString('tr-TR')}</strong> harcadınız. Limitiniz <strong>₺{warning.limit.toLocaleString('tr-TR')}</strong>.
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      )}
      
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/5 dark:from-emerald-500/10 dark:to-teal-500/5 bg-white/95 dark:bg-slate-900/95 p-4 md:p-5 rounded-xl shadow-md border border-emerald-500/20 dark:border-emerald-500/20">
          <div className="flex items-center gap-2 text-indigo-600 mb-2">
            <ArrowDownToLine size={18} />
            <h3 className="text-xs md:text-sm font-medium">Toplam Gelir</h3>
          </div>
          <p className="text-xl md:text-3xl font-bold tracking-tight">₺{displayTotalIncomes.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</p>
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400">Bu ay: <strong className="text-slate-700 dark:text-slate-300">₺{currentMonthData.gelir.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</strong></span>
            <span className={`text-[10px] md:text-xs font-medium flex items-center px-1.5 py-0.5 rounded-md w-fit ${incomeChange >= 0 ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'}`}>
              {incomeChange >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(incomeChange).toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-rose-500/10 to-pink-500/5 dark:from-rose-500/10 dark:to-pink-500/5 bg-white/95 dark:bg-slate-900/95 p-4 md:p-5 rounded-xl shadow-md border border-rose-500/20 dark:border-rose-500/20">
          <div className="flex items-center gap-2 text-rose-500 mb-2">
            <TrendingDown size={18} />
            <h3 className="text-xs md:text-sm font-medium">Toplam Harcama</h3>
          </div>
          <p className="text-xl md:text-3xl font-bold tracking-tight">₺{displayTotalExpenses.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</p>
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400">Bu ay: <strong className="text-slate-700 dark:text-slate-300">₺{currentMonthData.harcama.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</strong></span>
            <span className={`text-[10px] md:text-xs font-medium flex items-center px-1.5 py-0.5 rounded-md w-fit ${expenseChange <= 0 ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'}`}>
              {expenseChange <= 0 ? <ArrowDownRight size={12} /> : <ArrowUpRight size={12} />}
              {Math.abs(expenseChange).toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/5 dark:from-indigo-500/10 dark:to-purple-500/5 bg-white/95 dark:bg-slate-900/95 p-4 md:p-5 rounded-xl shadow-md border border-indigo-500/20 dark:border-indigo-500/20">
          <div className="flex items-center gap-2 text-blue-600 mb-2">
            <Wallet size={18} />
            <h3 className="text-xs md:text-sm font-medium">Net Tasarruf</h3>
          </div>
          <p className="text-xl md:text-3xl font-bold tracking-tight">₺{displayTotalSavings.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</p>
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400">Bu ay: <strong className="text-slate-700 dark:text-slate-300">₺{currentMonthData.tasarruf.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</strong></span>
            <span className={`text-[10px] md:text-xs font-medium flex items-center px-1.5 py-0.5 rounded-md w-fit ${savingsChange >= 0 ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'}`}>
              {savingsChange >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(savingsChange).toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/5 dark:from-amber-500/10 dark:to-orange-500/5 bg-white/95 dark:bg-slate-900/95 p-4 md:p-5 rounded-xl shadow-md border border-amber-500/20 dark:border-amber-500/20">
          <div className="flex items-center gap-2 text-emerald-600 mb-2">
            <TrendingUp size={18} />
            <h3 className="text-xs md:text-sm font-medium">Hane Portföy</h3>
          </div>
          <p className="text-xl md:text-3xl font-bold tracking-tight">₺{totalPortfolio.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</p>
          <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400">Eklenen: <strong className="text-slate-700 dark:text-slate-300">₺{currentMonthData.yatirim.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</strong></span>
            <span className={`text-[10px] md:text-xs font-medium flex items-center px-1.5 py-0.5 rounded-md w-fit ${investmentChange >= 0 ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'}`}>
              {investmentChange >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(investmentChange).toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50">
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
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: isDarkMode ? '#94a3b8' : '#64748b' }} dy={10} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: isDarkMode ? '#94a3b8' : '#64748b' }} tickFormatter={(value) => `₺${value}`} />
              <Tooltip 
                cursor={{ fill: isDarkMode ? '#1e293b' : '#f8fafc' }}
                contentStyle={{ 
                  backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                  borderColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                  color: isDarkMode ? '#f8fafc' : '#0f172a',
                  borderRadius: '12px', 
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' 
                }}
                formatter={(value: number) => [`₺${value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`, '']}
              />
              <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '20px', color: isDarkMode ? '#94a3b8' : '#64748b' }} />
              <Bar dataKey="gelir" name="Gelir" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
              <Bar dataKey="harcama" name="Harcama" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
              <Bar dataKey="yatirim" name="Yatırım (Maliyet)" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50">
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
            {watchlist.map((item: MarketData) => {
              const hasPrice = item.price !== null && Number.isFinite(item.price);
              const changeVal = item.change ?? 0;
              const isPositive = changeVal >= 0;
              const displayName = item.symbol === 'XU100.IS' ? 'BIST 100' : item.symbol.replace('.IS', '');
              const updatedLabel = item.updatedAt ? format(new Date(item.updatedAt), 'HH:mm', { locale: tr }) : null;
              return (
                <div key={item.symbol} className="p-4 rounded-xl border border-slate-200/50 dark:border-slate-700/50 bg-gradient-to-br from-slate-50/80 to-slate-100/50 dark:from-slate-900/80 dark:to-slate-950/50 flex flex-col relative group">
                  <button
                    onClick={() => handleDeleteWatchlist(item.symbol)}
                    className="absolute top-2 right-2 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-label={`${displayName} sil`}
                  >
                    <Trash2 size={14} />
                  </button>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-700 dark:text-slate-300 text-sm">{displayName}</span>
                    {item.isStale && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-semibold">Eski</span>
                    )}
                  </div>
                  {hasPrice ? (
                    <>
                      <span className="text-lg font-bold mt-1">₺{item.price!.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      {item.change !== null && (
                        <div className={`flex items-center gap-1 text-sm font-medium mt-1 ${isPositive ? 'text-emerald-600' : 'text-rose-500'}`}>
                          {isPositive ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
                          <span>{Math.abs(changeVal).toFixed(2)}%</span>
                        </div>
                      )}
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5 truncate" title={item.source}>
                        {item.source}{updatedLabel ? ` • ${updatedLabel}` : ''}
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
          <p className="text-slate-500 dark:text-slate-400 text-sm text-center py-4">Takip listeniz boş. Yukarıdan sembol ekleyebilirsiniz.</p>
        )}
      </div>

      <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50">
        <h3 className="text-lg font-bold mb-4">Profil Bazlı Dağılım</h3>
        <div className="space-y-4">
          {profiles.map((p: Profile) => {
            const profileAssets = assets.filter((a: Asset) => a.profile_id === p.id);
            const profileValue = profileAssets.reduce((sum: number, asset: Asset) => {
              let currentPrice = marketPrices[asset.symbol]?.price || asset.average_cost;
              if (asset.type === 'IPO') {
                currentPrice = asset.average_cost * Math.pow(1.10, asset.ipo_days);
              }
              return sum + (currentPrice * asset.quantity);
            }, 0);

            return (
              <div key={p.id} className="flex items-center justify-between p-4 bg-gradient-to-br from-slate-50/80 to-slate-100/50 dark:from-slate-900/80 dark:to-slate-950/50 backdrop-blur-sm rounded-xl border border-slate-200/50 dark:border-slate-700/50">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-slate-200 dark:bg-slate-700 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-400 font-bold">
                    {p.name.charAt(0)}
                  </div>
                  <div>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{profileAssets.length} Varlık</p>
                  </div>
                </div>
                <p className="font-bold">₺{profileValue.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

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

function InvestmentsView({ isDarkMode, assets, profiles, marketPrices, onRefresh }: any) {
  const [subTab, setSubTab] = useState<'assets' | 'status'>('status');
  const [symbol, setSymbol] = useState('');
  const [type, setType] = useState<AssetType>('STOCK');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [profileId, setProfileId] = useState(profiles[0]?.id || '');
  const [ipoDays, setIpoDays] = useState('0');
  const [isFetchingPrice, setIsFetchingPrice] = useState(false);
  const [liveQuote, setLiveQuote] = useState<MarketQuote | null>(null);
  
  const [plTimeframe, setPlTimeframe] = useState<'ALL_TIME' | 'TODAY'>('ALL_TIME');
  const [expandedAssetId, setExpandedAssetId] = useState<number | null>(null);
  
  const [expandedCards, setExpandedCards] = useState({
    profit: false,
    category: false,
    sector: false,
    stock: false
  });

  const toggleCard = (card: keyof typeof expandedCards) => {
    setExpandedCards(prev => ({ ...prev, [card]: !prev[card] }));
  };

  useEffect(() => {
    if (symbol.trim().length < 3 && (type === 'STOCK' || type === 'CRYPTO')) {
      setLiveQuote(null);
      return;
    }
    if (type !== 'STOCK' && type !== 'FX_GOLD' && type !== 'CRYPTO') {
      setLiveQuote(null);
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
            setPrice((prev) => prev === '' ? fetchedData.price!.toFixed(2) : prev);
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
    if (!symbol || !quantity || !price || !profileId) return;
    
    await api.addAsset({
      profile_id: Number(profileId),
      symbol: symbol.toUpperCase(),
      type,
      quantity: Number(quantity),
      average_cost: Number(price),
      ipo_days: Number(ipoDays)
    });
    
    setSymbol('');
    setQuantity('');
    setPrice('');
    setIpoDays('0');
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    await api.deleteAsset(id);
    onRefresh();
  };

  // Calculations
  let totalPortfolioValue = 0;
  let totalCostAllTime = 0;
  let totalDailyProfit = 0;
  let totalDailyCostBase = 0;

  const enrichedAssets = assets.map((asset: Asset) => {
    const marketData = marketPrices[asset.symbol];
    let currentPrice = marketData?.price || asset.average_cost;
    let dailyChangePercent = marketData?.change || 0;
    
    if (asset.type === 'IPO') {
      currentPrice = asset.average_cost * Math.pow(1.10, asset.ipo_days);
      dailyChangePercent = asset.ipo_days > 0 ? 10 : 0;
    }

    const totalCost = asset.average_cost * asset.quantity;
    const currentValue = currentPrice * asset.quantity;
    const allTimeProfit = currentValue - totalCost;
    const allTimeProfitPercent = totalCost > 0 ? (allTimeProfit / totalCost) * 100 : 0;

    const prevClose = currentPrice / (1 + dailyChangePercent / 100);
    const dailyProfit = (currentPrice - prevClose) * asset.quantity;
    const dailyCostBase = prevClose * asset.quantity;

    totalPortfolioValue += currentValue;
    totalCostAllTime += totalCost;
    totalDailyProfit += dailyProfit;
    totalDailyCostBase += dailyCostBase;

    return {
      ...asset,
      currentPrice,
      currentValue,
      totalCost,
      allTimeProfit,
      allTimeProfitPercent,
      dailyProfit,
      dailyChangePercent
    };
  });

  const totalAllTimeProfit = totalPortfolioValue - totalCostAllTime;
  const totalAllTimeProfitPercent = totalCostAllTime > 0 ? (totalAllTimeProfit / totalCostAllTime) * 100 : 0;
  const totalDailyProfitPercent = totalDailyCostBase > 0 ? (totalDailyProfit / totalDailyCostBase) * 100 : 0;

  // Yaklaşık Aylık ve Yıllık Kâr/Zarar Hesaplaması (Geçmiş veri olmadığı için oransal tahmin)
  let monthlyProfit = 0;
  let yearlyProfit = 0;
  const now = new Date();

  enrichedAssets.forEach((a: any) => {
    const assetDate = new Date(a.created_at);
    const daysDiff = Math.max((now.getTime() - assetDate.getTime()) / (1000 * 3600 * 24), 1);
    
    if (daysDiff <= 30) {
      monthlyProfit += a.allTimeProfit;
    } else {
      monthlyProfit += (30 / daysDiff) * a.allTimeProfit;
    }

    if (daysDiff <= 365) {
      yearlyProfit += a.allTimeProfit;
    } else {
      yearlyProfit += (365 / daysDiff) * a.allTimeProfit;
    }
  });

  const displayProfit = plTimeframe === 'ALL_TIME' ? totalAllTimeProfit : totalDailyProfit;
  const displayProfitPercent = plTimeframe === 'ALL_TIME' ? totalAllTimeProfitPercent : totalDailyProfitPercent;
  const isPositiveProfit = displayProfit >= 0;

  const groupedAssets = {
    STOCK: enrichedAssets.filter((a: any) => a.type === 'STOCK'),
    CRYPTO: enrichedAssets.filter((a: any) => a.type === 'CRYPTO'),
    FUND: enrichedAssets.filter((a: any) => a.type === 'FUND'),
    IPO: enrichedAssets.filter((a: any) => a.type === 'IPO'),
    FX_GOLD: enrichedAssets.filter((a: any) => a.type === 'FX_GOLD'),
  };

  const groupLabels: Record<string, string> = {
    STOCK: 'Hisseler',
    CRYPTO: 'Kripto Paralar',
    FUND: 'Fonlar',
    IPO: 'Halka Arzlar',
    FX_GOLD: 'Emtia / Döviz'
  };

  const assetsBySymbol = enrichedAssets.reduce((acc: any, asset: any) => {
    if (!acc[asset.symbol]) {
      acc[asset.symbol] = {
        symbol: asset.symbol,
        quantity: 0,
        totalValue: 0,
        totalCost: 0,
        type: asset.type
      };
    }
    acc[asset.symbol].quantity += asset.quantity;
    acc[asset.symbol].totalValue += asset.currentValue;
    acc[asset.symbol].totalCost += asset.totalCost;
    return acc;
  }, {});
  
  const sortedAssetsBySymbol = Object.values(assetsBySymbol).sort((a: any, b: any) => b.totalValue - a.totalValue);

  const categoryData = Object.keys(groupedAssets).map(key => {
    const value = groupedAssets[key as keyof typeof groupedAssets].reduce((sum: number, a: any) => sum + a.currentValue, 0);
    return { name: groupLabels[key], value };
  }).filter(d => d.value > 0);

  const sectorMap: Record<string, number> = {};
  enrichedAssets.forEach((a: any) => {
    if (a.type === 'STOCK' || a.type === 'IPO') {
      const sector = getSectorForSymbol(a.symbol);
      sectorMap[sector] = (sectorMap[sector] || 0) + a.currentValue;
    }
  });
  
  const sectorData = Object.entries(sectorMap)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .filter(d => d.value > 0);

  const stockDistributionMap: Record<string, number> = {};
  enrichedAssets.forEach((a: any) => {
    if (a.type === 'STOCK' || a.type === 'IPO') {
      stockDistributionMap[a.symbol] = (stockDistributionMap[a.symbol] || 0) + a.currentValue;
    }
  });
  
  const stockDistributionData = Object.entries(stockDistributionMap)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .filter(d => d.value > 0);

  const totalCategoryValue = categoryData.reduce((sum, item) => sum + item.value, 0);
  const totalSectorValue = sectorData.reduce((sum, item) => sum + item.value, 0);
  const totalStockDistributionValue = stockDistributionData.reduce((sum, item) => sum + item.value, 0);

  const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ef4444'];
  const SECTOR_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#06b6d4', '#d946ef'];
  const STOCK_COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#f59e0b', '#84cc16', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">Yatırımlarım</h2>
        <div className="flex bg-slate-200 dark:bg-slate-700 p-1 rounded-xl">
          <button
            onClick={() => setSubTab('status')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${subTab === 'status' ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-white'}`}
          >
            Portföy Durumu
          </button>
          <button
            onClick={() => setSubTab('assets')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${subTab === 'assets' ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-white'}`}
          >
            Varlıklarım
          </button>
        </div>
      </div>
      
      {/* Top Cards (Always visible) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
        <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/5 dark:from-indigo-500/10 dark:to-purple-500/5 bg-white/95 dark:bg-slate-900/95 p-4 md:p-5 rounded-xl shadow-md border border-indigo-500/20 dark:border-indigo-500/20 flex flex-col">
          <div>
            <h3 className="text-xs md:text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">Toplam Portföy Değeri</h3>
            <p className="text-2xl md:text-4xl font-bold tracking-tight">₺{totalPortfolioValue.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</p>
            <p className="text-[10px] md:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Toplam Yatırım: ₺{totalCostAllTime.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
            </p>
          </div>
          
          <div className="mt-4 md:mt-6 flex-1">
            <h4 className="text-[10px] md:text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 md:mb-3">Varlık Dağılımı</h4>
            <div className="space-y-2 md:space-y-3 max-h-[140px] md:max-h-[160px] overflow-y-auto pr-2 custom-scrollbar">
              {sortedAssetsBySymbol.map((asset: any) => (
                <div key={asset.symbol} className="flex items-center justify-between">
                  <div className="flex items-center gap-2 md:gap-3">
                    <div className="w-6 h-6 md:w-8 md:h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] md:text-xs font-bold text-slate-700 dark:text-slate-300">
                      {asset.symbol.substring(0, 2)}
                    </div>
                    <div>
                      <p className="text-xs md:text-sm font-bold text-slate-900 dark:text-white">{asset.symbol}</p>
                      <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">
                        {asset.quantity.toLocaleString('tr-TR')} Adet • Yatırım: ₺{asset.totalCost.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs md:text-sm font-bold text-slate-900 dark:text-white">₺{asset.totalValue.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</p>
                    <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">%{(asset.totalValue / totalPortfolioValue * 100).toFixed(1)}</p>
                  </div>
                </div>
              ))}
              {sortedAssetsBySymbol.length === 0 && (
                <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 text-center py-4">Henüz varlık bulunmuyor.</p>
              )}
            </div>
          </div>
        </div>
        <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/5 dark:from-emerald-500/10 dark:to-teal-500/5 bg-white/95 dark:bg-slate-900/95 p-4 md:p-5 rounded-xl shadow-md border border-emerald-500/20 dark:border-emerald-500/20 flex flex-col">
          <div>
            <h3 className="text-xs md:text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">
              Toplam Kâr/Zarar
            </h3>
            <div className="flex items-end gap-2 md:gap-3">
              <p className={`text-2xl md:text-4xl font-bold tracking-tight ${isPositiveProfit ? 'text-emerald-600' : 'text-rose-500'}`}>
                {isPositiveProfit ? '+' : ''}₺{displayProfit.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
              </p>
              <span className={`text-xs md:text-sm font-medium flex items-center px-1.5 py-0.5 md:px-2 md:py-1 rounded-md mb-1 ${isPositiveProfit ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400'}`}>
                {isPositiveProfit ? <ArrowUpRight size={14} className="md:w-4 md:h-4" /> : <ArrowDownRight size={14} className="md:w-4 md:h-4" />}
                {Math.abs(displayProfitPercent).toFixed(2)}%
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 md:gap-2 mt-3 md:mt-4 bg-slate-50 dark:bg-slate-950 p-1 rounded-lg w-fit">
            <button 
              onClick={() => setPlTimeframe('ALL_TIME')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${plTimeframe === 'ALL_TIME' ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white'}`}
            >
              Tüm Zamanlar
            </button>
            <button 
              onClick={() => setPlTimeframe('TODAY')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${plTimeframe === 'TODAY' ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white'}`}
            >
              Bugün
            </button>
          </div>
        </div>
      </div>

      {subTab === 'status' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Kâr/Zarar Özeti */}
            <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50">
              <button 
                onClick={() => toggleCard('profit')}
                className="w-full flex items-center justify-between text-lg font-bold mb-2 focus:outline-none"
              >
                <span>Kâr/Zarar Özeti</span>
                {expandedCards.profit ? <ChevronUp size={20} className="text-slate-400" /> : <ChevronDown size={20} className="text-slate-400" />}
              </button>
              <AnimatePresence>
                {expandedCards.profit && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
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

            {/* Kategori Dağılımı */}
            <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50">
              <button 
                onClick={() => toggleCard('category')}
                className="w-full flex items-center justify-between text-lg font-bold mb-2 focus:outline-none"
              >
                <span>Kategori Dağılımı</span>
                {expandedCards.category ? <ChevronUp size={20} className="text-slate-400" /> : <ChevronDown size={20} className="text-slate-400" />}
              </button>
              <AnimatePresence>
                {expandedCards.category && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="pt-4">
                      {categoryData.length > 0 ? (
                        <div className="h-[300px] w-full relative">
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-8">
                            <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">Toplam</span>
                            <span className="text-lg font-bold text-slate-800 dark:text-slate-200">
                              ₺{totalCategoryValue >= 1000000 ? (totalCategoryValue / 1000000).toFixed(2) + 'M' : totalCategoryValue >= 1000 ? (totalCategoryValue / 1000).toFixed(1) + 'B' : totalCategoryValue.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                            </span>
                          </div>
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={categoryData}
                                cx="50%"
                                cy="50%"
                                innerRadius={65}
                                outerRadius={85}
                                paddingAngle={4}
                                cornerRadius={6}
                                dataKey="value"
                                isAnimationActive={false}
                                animationDuration={1000}
                                animationEasing="ease-out"
                              >
                                {categoryData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip 
                                contentStyle={{ 
                                  backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                                  borderColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                  color: isDarkMode ? '#f8fafc' : '#0f172a',
                                  borderRadius: '12px', 
                                  boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
                                  padding: '8px 12px',
                                  fontWeight: 500
                                }}
                                itemStyle={{ color: isDarkMode ? '#e2e8f0' : '#334155', fontWeight: 600 }}
                                formatter={(value: number) => `₺${value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`}
                              />
                              <Legend 
                                verticalAlign="bottom" 
                                height={36} 
                                iconType="circle"
                                iconSize={8}
                                wrapperStyle={{ color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: '12px', fontWeight: 500 }} 
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-64 flex items-center justify-center text-slate-400 dark:text-slate-500">
                          Henüz varlık bulunmuyor.
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Sektörel Dağılım */}
            <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50">
              <button 
                onClick={() => toggleCard('sector')}
                className="w-full flex items-center justify-between text-lg font-bold mb-2 focus:outline-none"
              >
                <span>Sektörel Dağılım</span>
                {expandedCards.sector ? <ChevronUp size={20} className="text-slate-400" /> : <ChevronDown size={20} className="text-slate-400" />}
              </button>
              <AnimatePresence>
                {expandedCards.sector && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="pt-4">
                      {sectorData.length > 0 ? (
                        <div className="h-[300px] w-full relative">
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-8">
                            <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">Toplam</span>
                            <span className="text-lg font-bold text-slate-800 dark:text-slate-200">
                              ₺{totalSectorValue >= 1000000 ? (totalSectorValue / 1000000).toFixed(2) + 'M' : totalSectorValue >= 1000 ? (totalSectorValue / 1000).toFixed(1) + 'B' : totalSectorValue.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                            </span>
                          </div>
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={sectorData}
                                cx="50%"
                                cy="50%"
                                innerRadius={65}
                                outerRadius={85}
                                paddingAngle={4}
                                cornerRadius={6}
                                dataKey="value"
                                isAnimationActive={false}
                                animationDuration={1000}
                                animationBegin={200}
                                animationEasing="ease-out"
                              >
                                {sectorData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={SECTOR_COLORS[index % SECTOR_COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip 
                                contentStyle={{ 
                                  backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                                  borderColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                  color: isDarkMode ? '#f8fafc' : '#0f172a',
                                  borderRadius: '12px', 
                                  boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
                                  padding: '8px 12px',
                                  fontWeight: 500
                                }}
                                itemStyle={{ color: isDarkMode ? '#e2e8f0' : '#334155', fontWeight: 600 }}
                                formatter={(value: number) => `₺${value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`}
                              />
                              <Legend 
                                verticalAlign="bottom" 
                                height={36} 
                                iconType="circle"
                                iconSize={8}
                                wrapperStyle={{ color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: '11px', fontWeight: 500 }} 
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-64 flex items-center justify-center text-slate-400 dark:text-slate-500 text-center">
                          Sektörel dağılım için<br/>hisse senedi ekleyin.
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Hisse Dağılımı */}
            <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50">
              <button 
                onClick={() => toggleCard('stock')}
                className="w-full flex items-center justify-between text-lg font-bold mb-2 focus:outline-none"
              >
                <span>Hisse Dağılımı</span>
                {expandedCards.stock ? <ChevronUp size={20} className="text-slate-400" /> : <ChevronDown size={20} className="text-slate-400" />}
              </button>
              <AnimatePresence>
                {expandedCards.stock && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="pt-4">
                      {stockDistributionData.length > 0 ? (
                        <div className="h-[300px] w-full relative">
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-8">
                            <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">Toplam</span>
                            <span className="text-lg font-bold text-slate-800 dark:text-slate-200">
                              ₺{totalStockDistributionValue >= 1000000 ? (totalStockDistributionValue / 1000000).toFixed(2) + 'M' : totalStockDistributionValue >= 1000 ? (totalStockDistributionValue / 1000).toFixed(1) + 'B' : totalStockDistributionValue.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                            </span>
                          </div>
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={stockDistributionData}
                                cx="50%"
                                cy="50%"
                                innerRadius={65}
                                outerRadius={85}
                                paddingAngle={4}
                                cornerRadius={6}
                                dataKey="value"
                                isAnimationActive={false}
                                animationDuration={1000}
                                animationBegin={400}
                                animationEasing="ease-out"
                              >
                                {stockDistributionData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={STOCK_COLORS[index % STOCK_COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip 
                                contentStyle={{ 
                                  backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                                  borderColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                  color: isDarkMode ? '#f8fafc' : '#0f172a',
                                  borderRadius: '12px', 
                                  boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
                                  padding: '8px 12px',
                                  fontWeight: 500
                                }}
                                itemStyle={{ color: isDarkMode ? '#e2e8f0' : '#334155', fontWeight: 600 }}
                                formatter={(value: number) => `₺${value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`}
                              />
                              <Legend 
                                verticalAlign="bottom" 
                                height={36} 
                                iconType="circle"
                                iconSize={8}
                                wrapperStyle={{ color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: '11px', fontWeight: 500 }} 
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-64 flex items-center justify-center text-slate-400 dark:text-slate-500 text-center">
                          Hisse dağılımı için<br/>hisse senedi ekleyin.
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      )}

      {subTab === 'assets' && (
        <div className="space-y-6">
          {/* Add Asset Form */}
          <form onSubmit={handleAdd} className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Profil</label>
          <select 
            value={profileId} 
            onChange={(e) => setProfileId(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          >
            {profiles.map((p: Profile) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Varlık Tipi</label>
          <select 
            value={type} 
            onChange={(e) => setType(e.target.value as any)}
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
                placeholder={type === 'FX_GOLD' ? "Örn: USDTRY, ALTIN_GRAM" : "Örn: SASA, GLD, USD"} 
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none uppercase"
              />
            )}
            {isFetchingPrice && <span className="absolute right-3 top-3 text-xs text-slate-400 dark:text-slate-500 font-medium">Bulunuyor...</span>}
          </div>
          {liveQuote && !isFetchingPrice && (type === 'STOCK' || type === 'FX_GOLD' || type === 'CRYPTO') && (
            liveQuote.price !== null ? (
              <p className="text-xs text-emerald-600 mt-1 font-medium">
                {liveQuote.isDelayed ? 'Gecikmeli Fiyat' : 'Güncel Fiyat'}: ₺{liveQuote.price.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                <span className="text-[10px] text-slate-400 ml-1">({liveQuote.source}{liveQuote.isStale ? ' • Eski Veri' : ''})</span>
              </p>
            ) : (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1 font-medium">
                {liveQuote.error || 'Piyasa fiyatı alınamadı — maliyeti manuel girebilirsiniz.'}
              </p>
            )
          )}
          {type === 'CRYPTO' && (
            <div className="mt-2 flex flex-wrap gap-2">
              {CRYPTO_PRESETS.map(c => (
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
          {type === 'FX_GOLD' && (
            <div className="mt-2 flex flex-wrap gap-2">
              {COMMODITIES.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSymbol(c.id)}
                  className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400 text-xs font-medium rounded-md transition-colors"
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Adet / Lot</label>
          <input 
            type="number" 
            step="any"
            placeholder="Örn: 100" 
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Birim Maliyet (₺)</label>
          <input 
            type="number" 
            step="any"
            placeholder="Örn: 250.50" 
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
          {quantity && price && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
              Toplam Tutar: <span className="text-slate-700 dark:text-slate-300 font-bold">₺{(Number(quantity) * Number(price)).toFixed(2)}</span>
            </p>
          )}
        </div>

        {type === 'IPO' && (
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Tavan Günü</label>
            <input 
              type="number" 
              placeholder="Örn: 5" 
              value={ipoDays}
              onChange={(e) => setIpoDays(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
        )}

        <div className="md:col-span-2 lg:col-span-3 flex justify-end mt-2">
          <button type="submit" className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-md hover:shadow-lg px-6 py-2.5 rounded-xl font-medium transition-all flex items-center gap-2">
            <Plus size={18} /> Varlık Ekle
          </button>
        </div>
      </form>

      {/* Asset Groups */}
      <div className="space-y-6">
        {(Object.keys(groupedAssets) as Array<keyof typeof groupedAssets>).map((groupKey) => {
          const group = groupedAssets[groupKey];
          if (group.length === 0) return null;

          return (
            <div key={groupKey} className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50 overflow-hidden">
              <div className="bg-slate-50 dark:bg-slate-950 px-4 py-3 md:px-6 md:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-bold text-sm md:text-base text-slate-800 dark:text-slate-200">{groupLabels[groupKey]}</h3>
                <span className="text-[10px] md:text-xs font-medium text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700">
                  {group.length} Varlık
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {group.map((asset: any) => {
                  const isExpanded = expandedAssetId === asset.id;
                  const profile = profiles.find((p: Profile) => p.id === asset.profile_id);
                  const isPositiveReturn = asset.allTimeProfit >= 0;

                  return (
                    <div key={asset.id} className="flex flex-col">
                      <div 
                        className="px-4 py-3 md:px-6 md:py-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:bg-slate-950 transition-colors"
                        onClick={() => setExpandedAssetId(isExpanded ? null : asset.id)}
                      >
                        <div className="flex items-center gap-3 md:gap-4">
                          <div className="w-8 h-8 md:w-10 md:h-10 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-xs md:text-base font-bold text-slate-700 dark:text-slate-300">
                            {asset.symbol.substring(0, 2)}
                          </div>
                          <div>
                            <h4 className="font-bold text-sm md:text-base text-slate-900 dark:text-white">{asset.symbol}</h4>
                            <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">{profile?.name}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4 md:gap-6 text-right">
                          <div className="hidden sm:block">
                            <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">Maliyet</p>
                            <p className="text-xs md:text-sm font-medium">₺{asset.totalCost.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</p>
                          </div>
                          <div>
                            <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">Güncel Getiri</p>
                            <p className={`text-xs md:text-sm font-bold flex items-center justify-end gap-1 ${isPositiveReturn ? 'text-emerald-600' : 'text-rose-500'}`}>
                              {isPositiveReturn ? '+' : ''}{asset.allTimeProfitPercent.toFixed(2)}%
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Deep Analysis Expanded View */}
                      {isExpanded && (
                        <motion.div 
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          className="bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 px-4 py-4 md:px-6 md:py-5"
                        >
                          <h5 className="text-xs md:text-sm font-bold text-slate-700 dark:text-slate-300 mb-3 md:mb-4 flex items-center gap-2">
                            <Activity size={14} className="md:w-4 md:h-4" /> Derinlemesine Analiz
                          </h5>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4 mb-3 md:mb-4">
                            <div className="bg-white dark:bg-slate-900 p-2 md:p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                              <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 mb-0.5 md:mb-1">Miktar</p>
                              <p className="text-xs md:text-sm font-bold">{asset.quantity} Lot</p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-2 md:p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                              <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 mb-0.5 md:mb-1">Ort. Maliyet</p>
                              <p className="text-xs md:text-sm font-bold">₺{asset.average_cost.toLocaleString('tr-TR', { maximumFractionDigits: 4 })}</p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-2 md:p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                              <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 mb-0.5 md:mb-1">Güncel Fiyat</p>
                              <p className="text-xs md:text-sm font-bold">₺{asset.currentPrice.toLocaleString('tr-TR', { maximumFractionDigits: 4 })}</p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-2 md:p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                              <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 mb-0.5 md:mb-1">Güncel Değer</p>
                              <p className="text-xs md:text-sm font-bold">₺{asset.currentValue.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</p>
                            </div>
                          </div>

                          <div className="mb-3 md:mb-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-3 md:p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-600 dark:text-slate-300">Veri Kaynağı & Durumu</span>
                              {(() => {
                                const q = marketPrices[normalizeSymbol(asset.symbol, asset.type)] as MarketQuote | undefined;
                                if (asset.type === 'IPO') {
                                  return <span className="text-indigo-600 dark:text-indigo-400 font-medium">Halka Arz Tavan Projeksiyonu ({asset.ipo_days} gün)</span>;
                                }
                                if (!q || q.price === null) {
                                  return <span className="text-amber-600 dark:text-amber-400 font-medium">Piyasa fiyatı erişilemedi (Maliyet esas alındı)</span>;
                                }
                                return (
                                  <span className={q.isStale ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-emerald-600 dark:text-emerald-400 font-medium'}>
                                    {q.source} {q.isStale ? '• Eski Veri' : ''} {q.updatedAt ? `• ${format(new Date(q.updatedAt), 'dd MMM HH:mm', { locale: tr })}` : ''}
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-0">
                            <div className="flex justify-between md:justify-start md:gap-4">
                              <div>
                                <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">Tüm Zamanlar K/Z</p>
                                <p className={`text-xs md:text-sm font-bold ${asset.allTimeProfit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                                  {asset.allTimeProfit >= 0 ? '+' : ''}₺{asset.allTimeProfit.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                                </p>
                              </div>
                              <div className="text-right md:text-left">
                                <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400">Günlük K/Z</p>
                                <p className={`text-xs md:text-sm font-bold ${asset.dailyProfit >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                                  {asset.dailyProfit >= 0 ? '+' : ''}₺{asset.dailyProfit.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                                </p>
                              </div>
                            </div>
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleDelete(asset.id); }}
                              className="w-full md:w-auto justify-center text-rose-600 bg-rose-50 hover:bg-rose-100 px-3 py-2 md:px-4 md:py-2 rounded-lg text-xs md:text-sm font-medium transition-colors flex items-center gap-2"
                            >
                              <Trash2 size={14} className="md:w-4 md:h-4" /> Varlığı Sil
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        {assets.length === 0 && (
          <div className="bg-white/80 dark:bg-slate-900/80 bg-white/95 dark:bg-slate-900/95 p-8 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50 text-center">
            <p className="text-slate-500 dark:text-slate-400">Henüz varlık eklenmemiş. Yukarıdaki formdan yatırım ekleyebilirsiniz.</p>
          </div>
        )}
      </div>
      </div>
      )}
    </div>
  );
}

const INCOME_CATEGORIES = [
  'Maaş',
  'Kira Geliri',
  'Yatırım Getirisi',
  'Ek İş / Freelance',
  'Borç Ödemesi',
  'Diğer'
];

function IncomesView({ incomes, onRefresh }: any) {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(INCOME_CATEGORIES[0]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount) return;
    
    await api.addIncome({
      amount: Number(amount),
      description: description.trim() || category,
      category
    });
    
    setAmount('');
    setDescription('');
    setCategory(INCOME_CATEGORIES[0]);
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    await api.deleteIncome(id);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">Gelirler</h2>
      
      <form onSubmit={handleAdd} className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50 grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Tutar (₺)</label>
          <input 
            type="number" 
            step="0.01"
            placeholder="Örn: 50000" 
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Kategori</label>
          <select 
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          >
            {INCOME_CATEGORIES.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Açıklama</label>
          <input 
            type="text" 
            placeholder="Örn: Maaş, Kira Geliri" 
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>

        <div className="flex items-end">
          <button type="submit" className="w-full bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-md hover:shadow-lg px-6 py-2.5 rounded-xl font-medium transition-all flex items-center justify-center gap-2">
            <Plus size={18} /> Gelir Ekle
          </button>
        </div>
      </form>

      <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="p-4">Tarih</th>
                <th className="p-4">Kategori</th>
                <th className="p-4">Açıklama</th>
                <th className="p-4">Tutar</th>
                <th className="p-4 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {incomes.map((income: Income) => (
                <tr key={income.id} className="hover:bg-slate-50 dark:bg-slate-950 transition-colors">
                  <td className="p-4 text-slate-500 dark:text-slate-400">
                    {format(new Date(income.created_at), 'dd MMM yyyy HH:mm', { locale: tr })}
                  </td>
                  <td className="p-4 font-medium text-slate-600 dark:text-slate-400">{income.category || 'Maaş'}</td>
                  <td className="p-4 font-medium">{income.description}</td>
                  <td className="p-4 font-bold text-emerald-600">₺{income.amount.toFixed(2)}</td>
                  <td className="p-4 text-right">
                    <button onClick={() => handleDelete(income.id)} className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors p-2">
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
              {incomes.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-slate-500 dark:text-slate-400">Henüz gelir eklenmemiş.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const POPULAR_SUBSCRIPTIONS = [
  { name: 'Netflix', color: 'bg-red-600', icon: MonitorPlay },
  { name: 'Spotify', color: 'bg-green-500', icon: Music },
  { name: 'YouTube Premium', color: 'bg-red-500', icon: Youtube },
  { name: 'Amazon Prime', color: 'bg-blue-500', icon: Package },
  { name: 'Exxen', color: 'bg-yellow-500', icon: Tv },
  { name: 'Disney+', color: 'bg-blue-700', icon: Sparkles },
];

const EXPENSE_CATEGORIES = [
  'Market & Gıda',
  'Yeme & İçme (Restoran/Kafe)',
  'Ulaşım & Araç',
  'Eğlence & Sosyal',
  'Fatura & Aidat',
  'Giyim & Kozmetik',
  'Sağlık',
  'Eğitim',
  'Ev & Eşya',
  'Tatil & Seyahat',
  'Teknoloji & Elektronik',
  'Diğer'
];

function ExpensesView({ expenses, subscriptions, budgets, onRefresh }: any) {
  const [subTab, setSubTab] = useState<'expenses' | 'subscriptions' | 'budgets'>('expenses');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [billingDay, setBillingDay] = useState('1');
  const [lastOppCost, setLastOppCost] = useState<OpportunityCost | null>(null);
  const [budgetWarning, setBudgetWarning] = useState<string | null>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount) return;
    
    if (subTab === 'subscriptions') {
      await api.addSubscription({
        name: description.trim() || 'Yeni Abonelik',
        amount: Number(amount),
        category: 'Abonelik',
        billing_day: Number(billingDay)
      });
    } else if (subTab === 'budgets') {
      await api.addBudget({
        category: category,
        limit_amount: Number(amount)
      });
    } else {
      const res = await api.addExpense({
        amount: Number(amount),
        description: description.trim() || category,
        category
      });
      
      if (res.opportunity_cost) {
        setLastOppCost(res.opportunity_cost);
      } else {
        setLastOppCost(null);
      }
      if (res.budget_warning) {
        setBudgetWarning(res.budget_warning);
      } else {
        setBudgetWarning(null);
      }
    }
    
    setAmount('');
    setDescription('');
    setBillingDay('1');
    onRefresh();
  };

  const handleDeleteExpense = async (id: number) => {
    await api.deleteExpense(id);
    onRefresh();
  };

  const handleDeleteSubscription = async (id: number) => {
    await api.deleteSubscription(id);
    onRefresh();
  };

  const handleDeleteBudget = async (id: number) => {
    await api.deleteBudget(id);
    onRefresh();
  };

  const handleTemplateClick = (name: string) => {
    setDescription(`${name} Aboneliği`);
    setCategory('Abonelik');
    setAmount('');
    amountInputRef.current?.focus();
  };

  const filteredExpenses = expenses.filter((e: Expense) => 
    subTab === 'subscriptions' ? e.category === 'Abonelik' : e.category !== 'Abonelik'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">Harcamalar & Fırsat Maliyeti</h2>
        <div className="flex bg-slate-200 dark:bg-slate-700 p-1 rounded-xl">
          <button
            onClick={() => { setSubTab('expenses'); setCategory(EXPENSE_CATEGORIES[0]); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${subTab === 'expenses' ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-white'}`}
          >
            Harcamalar
          </button>
          <button
            onClick={() => { setSubTab('subscriptions'); setCategory('Abonelik'); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${subTab === 'subscriptions' ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-white'}`}
          >
            Aboneliklerim
          </button>
          <button
            onClick={() => { setSubTab('budgets'); setCategory(EXPENSE_CATEGORIES[0]); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${subTab === 'budgets' ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-white'}`}
          >
            Bütçeler
          </button>
        </div>
      </div>
      
      {budgetWarning && (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 p-4 rounded-xl flex items-start gap-4"
        >
          <div className="text-rose-500 dark:text-rose-400 mt-1"><AlertCircle size={24} /></div>
          <div>
            <h3 className="font-bold text-rose-800 dark:text-rose-300">Bütçe Uyarısı</h3>
            <p className="text-rose-700 dark:text-rose-400 mt-1">
              {budgetWarning}
            </p>
          </div>
        </motion.div>
      )}

      {lastOppCost && (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 rounded-xl flex items-start gap-4"
        >
          <div className="text-amber-500 dark:text-amber-400 mt-1"><AlertCircle size={24} /></div>
          <div>
            <h3 className="font-bold text-amber-800 dark:text-amber-300">Fırsat Maliyeti Analizi</h3>
            <p className="text-amber-700 dark:text-amber-400 mt-1">
              {lastOppCost.lots > 0 ? (
                <>
                  Bu harcama yerine <strong>{lastOppCost.stock}</strong> hissesi alsaydınız, 
                  şu anki fiyatıyla (₺{lastOppCost.price.toFixed(2)}) yaklaşık <strong>{lastOppCost.lots} lot</strong> alabilirdiniz!
                </>
              ) : (
                <>
                  Bu tutarı harcamak yerine <strong>₺{lastOppCost.needed?.toFixed(2)}</strong> daha biriktirseydiniz, 
                  şu anki fiyatıyla (₺{lastOppCost.price.toFixed(2)}) <strong>1 lot {lastOppCost.stock}</strong> hissesi alabilirdiniz!
                </>
              )}
            </p>
          </div>
        </motion.div>
      )}

      {subTab === 'subscriptions' && (
        <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50">
          <h3 className="text-lg font-bold mb-4">Popüler Abonelikler (Seç ve Fiyat Gir)</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {POPULAR_SUBSCRIPTIONS.map(sub => {
              const Icon = sub.icon;
              return (
                <button
                  key={sub.name}
                  onClick={() => handleTemplateClick(sub.name)}
                  className="flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200/50 dark:border-slate-700/50 bg-gradient-to-br from-slate-50/50 to-slate-100/30 dark:from-slate-800/50 dark:to-slate-900/30 hover:border-emerald-500/50 hover:from-emerald-50/50 hover:to-emerald-100/30 dark:hover:from-emerald-900/20 dark:hover:to-emerald-800/20 transition-all group backdrop-blur-sm"
                >
                  <div className={`w-12 h-12 rounded-full ${sub.color} flex items-center justify-center text-white dark:text-slate-900 mb-3 shadow-sm group-hover:scale-110 transition-transform`}>
                    <Icon size={24} />
                  </div>
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-300 text-center">{sub.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <form onSubmit={handleAdd} className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50 grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-3">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Tutar (₺)</label>
          <input 
            ref={amountInputRef}
            type="number" 
            step="0.01"
            placeholder="Örn: 500" 
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>
        
        {subTab !== 'subscriptions' && (
          <div className={subTab === 'budgets' ? "md:col-span-6" : "md:col-span-3"}>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Kategori</label>
            <select 
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            >
              {EXPENSE_CATEGORIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        )}

        {subTab !== 'budgets' && (
          <div className={subTab === 'subscriptions' ? "md:col-span-4" : "md:col-span-3"}>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {subTab === 'subscriptions' ? 'Abonelik Adı' : 'Açıklama'}
            </label>
            <input 
              type="text" 
              placeholder={subTab === 'subscriptions' ? "Örn: Netflix Aboneliği" : "Örn: Market Alışverişi"} 
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
        )}

        {subTab === 'subscriptions' && (
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ödeme Günü</label>
            <select 
              value={billingDay}
              onChange={(e) => setBillingDay(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            >
              {Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                <option key={day} value={day}>Ayın {day}. günü</option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-end md:col-span-3">
          <button type="submit" className="w-full bg-gradient-to-r from-slate-800 to-slate-900 dark:from-white dark:to-slate-200 hover:from-slate-700 hover:to-slate-800 dark:hover:from-slate-100 dark:hover:to-white text-white dark:text-slate-900 shadow-md hover:shadow-lg px-6 py-2.5 rounded-xl font-medium transition-all flex items-center justify-center gap-2">
            <Plus size={18} /> {subTab === 'subscriptions' ? 'Abonelik Ekle' : (subTab === 'budgets' ? 'Bütçe Ekle/Güncelle' : 'Harcama Ekle')}
          </button>
        </div>
      </form>

      <div className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50 overflow-hidden">
        <div className="overflow-x-auto">
          {subTab === 'expenses' ? (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="p-4">Tarih</th>
                  <th className="p-4">Kategori</th>
                  <th className="p-4">Açıklama</th>
                  <th className="p-4">Tutar</th>
                  <th className="p-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.map((expense: Expense) => (
                  <tr key={expense.id} className="hover:bg-slate-50 dark:bg-slate-950 transition-colors">
                    <td className="p-4 text-slate-500 dark:text-slate-400">
                      {format(new Date(expense.created_at), 'dd MMM yyyy HH:mm', { locale: tr })}
                    </td>
                    <td className="p-4 font-medium text-slate-600 dark:text-slate-400">{expense.category}</td>
                    <td className="p-4 font-medium">{expense.description}</td>
                    <td className="p-4 font-bold text-rose-500">₺{expense.amount.toFixed(2)}</td>
                    <td className="p-4 text-right">
                      <button onClick={() => handleDeleteExpense(expense.id)} className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors p-2">
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredExpenses.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400">Henüz harcama eklenmemiş.</td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : subTab === 'subscriptions' ? (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="p-4">Abonelik Adı</th>
                  <th className="p-4">Ödeme Günü</th>
                  <th className="p-4">Sonraki Ödeme</th>
                  <th className="p-4">Tutar</th>
                  <th className="p-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subscriptions.map((sub: Subscription) => {
                  const today = new Date();
                  let nextDate = new Date(today.getFullYear(), today.getMonth(), sub.billing_day);
                  if (today.getDate() > sub.billing_day) {
                    nextDate = new Date(today.getFullYear(), today.getMonth() + 1, sub.billing_day);
                  }
                  
                  return (
                    <tr key={sub.id} className="hover:bg-slate-50 dark:bg-slate-950 transition-colors">
                      <td className="p-4 font-medium">{sub.name}</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">Ayın {sub.billing_day}. günü</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">
                        {format(nextDate, 'dd MMMM yyyy', { locale: tr })}
                      </td>
                      <td className="p-4 font-bold text-rose-500">₺{sub.amount.toFixed(2)}</td>
                      <td className="p-4 text-right">
                        <button onClick={() => handleDeleteSubscription(sub.id)} className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors p-2">
                          <Trash2 size={18} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {subscriptions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400">Henüz abonelik eklenmemiş.</td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <div className="p-5">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {budgets.map((budget: any) => {
                  const now = new Date();
                  const currentMonthExpenses = expenses.filter((e: Expense) => {
                    const d = new Date(e.created_at.replace(' ', 'T') + 'Z');
                    return e.category === budget.category && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
                  });
                  const spent = currentMonthExpenses.reduce((sum: number, e: Expense) => sum + e.amount, 0);
                  const progress = Math.min((spent / budget.limit_amount) * 100, 100);
                  const isNearLimit = progress >= 80;
                  const isOverLimit = progress >= 100;

                  return (
                    <div key={budget.id} className="bg-gradient-to-br from-slate-50/80 to-slate-100/50 dark:from-slate-900/80 dark:to-slate-950/50 backdrop-blur-sm p-4 rounded-xl border border-slate-200/50 dark:border-slate-700/50 relative group">
                      <button 
                        onClick={() => handleDeleteBudget(budget.id)}
                        className="absolute top-2 right-2 text-slate-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 size={16} />
                      </button>
                      <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2">{budget.category}</h4>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-slate-500 dark:text-slate-400">Harcanan: ₺{spent.toFixed(2)}</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">Limit: ₺{budget.limit_amount.toFixed(2)}</span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2.5 mb-2">
                        <div 
                          className={`h-2.5 rounded-full ${isOverLimit ? 'bg-rose-500' : isNearLimit ? 'bg-amber-500' : 'bg-emerald-500'}`} 
                          style={{ width: `${progress}%` }}
                        ></div>
                      </div>
                      <div className="flex justify-between items-center mt-2">
                        <span className={`text-xs font-medium ${isOverLimit ? 'text-rose-500' : isNearLimit ? 'text-amber-500' : 'text-emerald-500'}`}>
                          %{progress.toFixed(1)}
                        </span>
                        {isNearLimit && !isOverLimit && (
                          <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                            <AlertCircle size={12} /> Limite yaklaştınız
                          </span>
                        )}
                        {isOverLimit && (
                          <span className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                            <AlertCircle size={12} /> Limit aşıldı!
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                {budgets.length === 0 && (
                  <div className="col-span-full py-8 text-center text-slate-500 dark:text-slate-400">
                    Henüz bütçe limiti eklenmemiş. Yukarıdan kategori bazlı bütçe ekleyebilirsiniz.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProfilesView({ profiles, onRefresh }: any) {
  const [name, setName] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;
    await api.addProfile(name);
    setName('');
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    if (confirm("Bu profili ve ona ait tüm yatırımları silmek istediğinize emin misiniz?")) {
      await api.deleteProfile(id);
      onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">Hane Halkı Yönetimi</h2>
      <p className="text-slate-500 dark:text-slate-400">Halka arzlara eş-dost adına giriyorsanız, buradan profil ekleyerek yatırımları ayrıştırabilirsiniz.</p>
      
      <form onSubmit={handleAdd} className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50 flex gap-4 items-end">
        <div className="flex-1">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Yeni Profil Adı</label>
          <input 
            type="text" 
            placeholder="Örn: Eşim, Kardeşim" 
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>
        <button type="submit" className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-md hover:shadow-lg px-6 py-2.5 rounded-xl font-medium transition-all flex items-center gap-2">
          <Plus size={18} /> Ekle
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {profiles.map((p: Profile) => (
          <div key={p.id} className="bg-gradient-to-br from-white/90 to-slate-50/80 dark:from-slate-900/90 dark:to-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-white/20 dark:border-slate-700/50 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold ${p.is_main ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}`}>
                {p.name.charAt(0)}
              </div>
              <div>
                <h3 className="font-bold">{p.name}</h3>
                {p.is_main && <span className="text-xs bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-full font-medium">Ana Profil</span>}
              </div>
            </div>
            {!p.is_main && (
              <button onClick={() => handleDelete(p.id)} className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors p-2">
                <Trash2 size={18} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

