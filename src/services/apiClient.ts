import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { Asset, Budget, Expense, Income, MarketData, MarketQuote, Profile, Subscription } from '../types';
import { localApi } from '../lib/localApi';
import { MarketDataService, normalizeSymbol } from './marketData';

const API_BASE_URL_KEY = 'api_server_url';
const CONNECTION_MODE_KEY = 'connection_mode';
const AUTH_TOKEN_KEY = 'investiq_auth_token';

export type ConnectionMode = 'cloud' | 'offline';

export function getConnectionMode(): ConnectionMode {
  const saved = localStorage.getItem(CONNECTION_MODE_KEY);
  if (saved === 'cloud' || saved === 'offline') return saved;

  const origin = window.location.origin;
  const isMobile =
    origin.includes('file://') ||
    origin === 'http://localhost' ||
    (origin.includes('localhost') && !origin.includes(':3000')) ||
    origin.startsWith('capacitor://') ||
    origin.startsWith('ionic://');

  return isMobile ? 'offline' : 'cloud';
}

export function setConnectionSettings(mode: ConnectionMode, serverUrl: string): void {
  localStorage.setItem(CONNECTION_MODE_KEY, mode);
  localStorage.setItem(API_BASE_URL_KEY, serverUrl.trim().replace(/\/$/, ''));
}

export function getApiBaseUrl(): string {
  const saved = localStorage.getItem(API_BASE_URL_KEY);
  if (saved) return saved.trim().replace(/\/$/, '');
  return '';
}

export function getAuthToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

export class ApiError extends Error {
  public readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const fullUrl = baseUrl ? `${baseUrl}${path}` : path;
  const token = getAuthToken();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  // On native Android/iOS, use CapacitorHttp to avoid WebView Mixed Content blocks when connecting to local servers
  if (Capacitor.isNativePlatform() && /^https?:\/\//i.test(fullUrl)) {
    let parsedBody: unknown = undefined;
    if (typeof options.body === 'string') {
      try {
        parsedBody = JSON.parse(options.body);
      } catch {
        parsedBody = options.body;
      }
    }
    const nativeRes = await CapacitorHttp.request({
      url: fullUrl,
      method: (options.method || 'GET').toUpperCase(),
      headers,
      data: parsedBody,
      connectTimeout: 12_000,
      readTimeout: 12_000,
    });
    let payload: any = nativeRes.data;
    if (typeof payload === 'string') {
      try {
        payload = JSON.parse(payload);
      } catch {
        // leave as string
      }
    }
    if (nativeRes.status < 200 || nativeRes.status >= 300) {
      const msg = (payload && typeof payload.error === 'string' && payload.error) || `HTTP ${nativeRes.status}`;
      throw new ApiError(msg, nativeRes.status);
    }
    return payload as T;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  try {
    const res = await fetch(fullUrl, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

    if (!res.ok) {
      const msg = (payload && typeof payload.error === 'string' && payload.error) || `HTTP ${res.status}`;
      throw new ApiError(msg, res.status);
    }

    return payload as T;
  } finally {
    clearTimeout(timer);
  }
}

export const marketService = new MarketDataService({
  getApiBaseUrl,
  isCloudMode: () => getConnectionMode() === 'cloud',
});

export const api = {
  // --- Auth (Cloud mode) ---
  register: async (username: string, password: string): Promise<{ token: string; user: { id: number; username: string } }> => {
    const data = await requestJson<{ token: string; user: { id: number; username: string } }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(data.token);
    return data;
  },

  login: async (username: string, password: string): Promise<{ token: string; user: { id: number; username: string } }> => {
    const data = await requestJson<{ token: string; user: { id: number; username: string } }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(data.token);
    return data;
  },

  logout: () => {
    setAuthToken(null);
  },

  // --- Profiles ---
  getProfiles: async (): Promise<Profile[]> => {
    if (getConnectionMode() === 'offline') return localApi.getProfiles();
    return requestJson<Profile[]>('/api/profiles');
  },
  addProfile: async (name: string): Promise<Profile> => {
    if (getConnectionMode() === 'offline') return localApi.addProfile(name);
    return requestJson<Profile>('/api/profiles', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },
  deleteProfile: async (id: number): Promise<void> => {
    if (getConnectionMode() === 'offline') return localApi.deleteProfile(id);
    await requestJson(`/api/profiles/${id}`, { method: 'DELETE' });
  },

  // --- Assets ---
  getAssets: async (): Promise<Asset[]> => {
    if (getConnectionMode() === 'offline') return localApi.getAssets();
    return requestJson<Asset[]>('/api/assets');
  },
  addAsset: async (asset: Omit<Asset, 'id' | 'created_at'>): Promise<{ id: number }> => {
    if (getConnectionMode() === 'offline') return localApi.addAsset(asset);
    return requestJson<{ id: number }>('/api/assets', {
      method: 'POST',
      body: JSON.stringify(asset),
    });
  },
  deleteAsset: async (id: number): Promise<void> => {
    if (getConnectionMode() === 'offline') return localApi.deleteAsset(id);
    await requestJson(`/api/assets/${id}`, { method: 'DELETE' });
  },

  // --- Expenses ---
  getExpenses: async (): Promise<Expense[]> => {
    if (getConnectionMode() === 'offline') return localApi.getExpenses();
    return requestJson<Expense[]>('/api/expenses');
  },
  addExpense: async (expense: Omit<Expense, 'id' | 'created_at'>): Promise<any> => {
    if (getConnectionMode() === 'offline') return localApi.addExpense(expense);
    return requestJson('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(expense),
    });
  },
  deleteExpense: async (id: number): Promise<void> => {
    if (getConnectionMode() === 'offline') return localApi.deleteExpense(id);
    await requestJson(`/api/expenses/${id}`, { method: 'DELETE' });
  },

  // --- Incomes (Fixed duplicate DELETE bug!) ---
  getIncomes: async (): Promise<Income[]> => {
    if (getConnectionMode() === 'offline') return localApi.getIncomes();
    return requestJson<Income[]>('/api/incomes');
  },
  addIncome: async (income: Omit<Income, 'id' | 'created_at'>): Promise<{ id: number }> => {
    if (getConnectionMode() === 'offline') return localApi.addIncome(income);
    return requestJson<{ id: number }>('/api/incomes', {
      method: 'POST',
      body: JSON.stringify(income),
    });
  },
  deleteIncome: async (id: number): Promise<void> => {
    if (getConnectionMode() === 'offline') return localApi.deleteIncome(id);
    await requestJson(`/api/incomes/${id}`, { method: 'DELETE' });
  },

  // --- Subscriptions ---
  getSubscriptions: async (): Promise<Subscription[]> => {
    if (getConnectionMode() === 'offline') return localApi.getSubscriptions();
    return requestJson<Subscription[]>('/api/subscriptions');
  },
  addSubscription: async (
    sub: Omit<Subscription, 'id' | 'created_at' | 'last_processed_date' | 'is_active'>
  ): Promise<{ id: number }> => {
    if (getConnectionMode() === 'offline') return localApi.addSubscription(sub);
    return requestJson<{ id: number }>('/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify(sub),
    });
  },
  deleteSubscription: async (id: number): Promise<void> => {
    if (getConnectionMode() === 'offline') return localApi.deleteSubscription(id);
    await requestJson(`/api/subscriptions/${id}`, { method: 'DELETE' });
  },
  processSubscriptions: async (): Promise<{ processedCount: number; notifications: string[] }> => {
    if (getConnectionMode() === 'offline') return localApi.processSubscriptions();
    return requestJson<{ processedCount: number; notifications: string[] }>('/api/subscriptions/process', {
      method: 'POST',
    });
  },

  // --- Budgets ---
  getBudgets: async (): Promise<Budget[]> => {
    if (getConnectionMode() === 'offline') return localApi.getBudgets();
    return requestJson<Budget[]>('/api/budgets');
  },
  addBudget: async (budget: { category: string; limit_amount: number }): Promise<Budget> => {
    if (getConnectionMode() === 'offline') return localApi.addBudget(budget);
    return requestJson<Budget>('/api/budgets', {
      method: 'POST',
      body: JSON.stringify(budget),
    });
  },
  deleteBudget: async (id: number): Promise<void> => {
    if (getConnectionMode() === 'offline') return localApi.deleteBudget(id);
    await requestJson(`/api/budgets/${id}`, { method: 'DELETE' });
  },

  // --- Watchlist & Market Data ---
  getWatchlist: async (): Promise<MarketData[]> => {
    if (getConnectionMode() === 'offline') {
      const symbols = await localApi.getWatchlistSymbols();
      const quotesMap = await marketService.getQuotes(symbols);
      return symbols.map((sym) => {
        const normalized = normalizeSymbol(sym);
        return (
          quotesMap[normalized] || {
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
          }
        );
      });
    }
    return requestJson<MarketData[]>('/api/market/watchlist');
  },
  addWatchlist: async (symbol: string): Promise<any> => {
    if (getConnectionMode() === 'offline') return localApi.addWatchlist(symbol);
    return requestJson('/api/market/watchlist', {
      method: 'POST',
      body: JSON.stringify({ symbol }),
    });
  },
  deleteWatchlist: async (symbol: string): Promise<void> => {
    if (getConnectionMode() === 'offline') return localApi.deleteWatchlist(symbol);
    await requestJson(`/api/market/watchlist/${encodeURIComponent(symbol)}`, { method: 'DELETE' });
  },
  getMarketPrice: async (
    symbol: string,
    options?: { signal?: AbortSignal; assetType?: string; forceRefresh?: boolean }
  ): Promise<MarketQuote> => {
    return marketService.getQuote(symbol, options);
  },
  getMarketPricesBatch: async (
    symbols: string[],
    options?: { signal?: AbortSignal; forceRefresh?: boolean }
  ): Promise<Record<string, MarketQuote>> => {
    return marketService.getQuotes(symbols, options);
  },
};
