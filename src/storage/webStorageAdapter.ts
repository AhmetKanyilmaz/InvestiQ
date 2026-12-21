import type { Asset, Budget, Expense, Income, MarketData, Profile, Subscription } from '../types';
import { normalizeSymbol } from '../services/marketData';
import { LOCAL_STORAGE_KEYS, type LocalDataSnapshot, type LocalStorageAdapter } from './types';

function loadJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, data: T): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(data));
}

export function readLegacyLocalStorageSnapshot(): LocalDataSnapshot {
  return {
    profiles: loadJson<Profile[]>(LOCAL_STORAGE_KEYS.PROFILES, []),
    assets: loadJson<Asset[]>(LOCAL_STORAGE_KEYS.ASSETS, []),
    expenses: loadJson<Expense[]>(LOCAL_STORAGE_KEYS.EXPENSES, []),
    incomes: loadJson<Income[]>(LOCAL_STORAGE_KEYS.INCOMES, []),
    subscriptions: loadJson<Subscription[]>(LOCAL_STORAGE_KEYS.SUBSCRIPTIONS, []),
    budgets: loadJson<Budget[]>(LOCAL_STORAGE_KEYS.BUDGETS, []),
    watchlist: loadJson<string[]>(LOCAL_STORAGE_KEYS.WATCHLIST, []),
  };
}

export class WebStorageAdapter implements LocalStorageAdapter {
  public readonly engine = 'localStorage' as const;
  private initialized = false;

  public async init(): Promise<void> {
    if (this.initialized) return;
    const profiles = loadJson<Profile[]>(LOCAL_STORAGE_KEYS.PROFILES, []);
    if (profiles.length === 0) {
      saveJson<Profile[]>(LOCAL_STORAGE_KEYS.PROFILES, [{ id: 1, name: 'Benim Portföyüm', is_main: true }]);
    }
    const watchlist = loadJson<string[]>(LOCAL_STORAGE_KEYS.WATCHLIST, []);
    if (watchlist.length === 0) {
      saveJson<string[]>(LOCAL_STORAGE_KEYS.WATCHLIST, ['XU100.IS', 'THYAO.IS', 'EREGL.IS', 'ASELS.IS', 'TUPRS.IS']);
    }
    this.initialized = true;
  }

  public async getProfiles(): Promise<Profile[]> {
    await this.init();
    return loadJson<Profile[]>(LOCAL_STORAGE_KEYS.PROFILES, []);
  }

  public async addProfile(name: string): Promise<Profile> {
    await this.init();
    const profiles = loadJson<Profile[]>(LOCAL_STORAGE_KEYS.PROFILES, []);
    const newProfile: Profile = { id: Date.now(), name, is_main: false };
    profiles.push(newProfile);
    saveJson(LOCAL_STORAGE_KEYS.PROFILES, profiles);
    return newProfile;
  }

  public async deleteProfile(id: number): Promise<void> {
    await this.init();
    const profiles = loadJson<Profile[]>(LOCAL_STORAGE_KEYS.PROFILES, []).filter((p) => p.id !== id || p.is_main);
    saveJson(LOCAL_STORAGE_KEYS.PROFILES, profiles);
    const assets = loadJson<Asset[]>(LOCAL_STORAGE_KEYS.ASSETS, []).filter((a) => a.profile_id !== id);
    saveJson(LOCAL_STORAGE_KEYS.ASSETS, assets);
  }

  public async getAssets(): Promise<Asset[]> {
    await this.init();
    return loadJson<Asset[]>(LOCAL_STORAGE_KEYS.ASSETS, []);
  }

  public async addAsset(asset: Omit<Asset, 'id' | 'created_at'>): Promise<Asset> {
    await this.init();
    const assets = loadJson<Asset[]>(LOCAL_STORAGE_KEYS.ASSETS, []);
    const newAsset: Asset = {
      ...asset,
      symbol: normalizeSymbol(asset.symbol, asset.type),
      id: Date.now(),
      created_at: new Date().toISOString(),
    };
    assets.push(newAsset);
    saveJson(LOCAL_STORAGE_KEYS.ASSETS, assets);
    return newAsset;
  }

  public async deleteAsset(id: number): Promise<void> {
    await this.init();
    const assets = loadJson<Asset[]>(LOCAL_STORAGE_KEYS.ASSETS, []).filter((a) => a.id !== id);
    saveJson(LOCAL_STORAGE_KEYS.ASSETS, assets);
  }

  public async getExpenses(): Promise<Expense[]> {
    await this.init();
    return loadJson<Expense[]>(LOCAL_STORAGE_KEYS.EXPENSES, []);
  }

  public async addExpense(expense: Omit<Expense, 'id' | 'created_at'>): Promise<Expense> {
    await this.init();
    const expenses = loadJson<Expense[]>(LOCAL_STORAGE_KEYS.EXPENSES, []);
    const newExpense: Expense = {
      ...expense,
      id: Date.now(),
      created_at: new Date().toISOString(),
    };
    expenses.push(newExpense);
    saveJson(LOCAL_STORAGE_KEYS.EXPENSES, expenses);
    return newExpense;
  }

  public async deleteExpense(id: number): Promise<void> {
    await this.init();
    const expenses = loadJson<Expense[]>(LOCAL_STORAGE_KEYS.EXPENSES, []).filter((e) => e.id !== id);
    saveJson(LOCAL_STORAGE_KEYS.EXPENSES, expenses);
  }

  public async getIncomes(): Promise<Income[]> {
    await this.init();
    return loadJson<Income[]>(LOCAL_STORAGE_KEYS.INCOMES, []);
  }

  public async addIncome(income: Omit<Income, 'id' | 'created_at'>): Promise<Income> {
    await this.init();
    const incomes = loadJson<Income[]>(LOCAL_STORAGE_KEYS.INCOMES, []);
    const newIncome: Income = {
      ...income,
      id: Date.now(),
      created_at: new Date().toISOString(),
    };
    incomes.push(newIncome);
    saveJson(LOCAL_STORAGE_KEYS.INCOMES, incomes);
    return newIncome;
  }

  public async deleteIncome(id: number): Promise<void> {
    await this.init();
    const incomes = loadJson<Income[]>(LOCAL_STORAGE_KEYS.INCOMES, []).filter((i) => i.id !== id);
    saveJson(LOCAL_STORAGE_KEYS.INCOMES, incomes);
  }

  public async getBudgets(): Promise<Budget[]> {
    await this.init();
    return loadJson<Budget[]>(LOCAL_STORAGE_KEYS.BUDGETS, []);
  }

  public async addBudget(budget: { category: string; limit_amount: number }): Promise<Budget> {
    await this.init();
    const budgets = loadJson<Budget[]>(LOCAL_STORAGE_KEYS.BUDGETS, []);
    const existingIdx = budgets.findIndex((b) => b.category === budget.category);
    if (existingIdx > -1) {
      budgets[existingIdx].limit_amount = budget.limit_amount;
      saveJson(LOCAL_STORAGE_KEYS.BUDGETS, budgets);
      return budgets[existingIdx];
    }
    const newBudget: Budget = {
      id: Date.now(),
      category: budget.category,
      limit_amount: budget.limit_amount,
      created_at: new Date().toISOString(),
    };
    budgets.push(newBudget);
    saveJson(LOCAL_STORAGE_KEYS.BUDGETS, budgets);
    return newBudget;
  }

  public async deleteBudget(id: number): Promise<void> {
    await this.init();
    const budgets = loadJson<Budget[]>(LOCAL_STORAGE_KEYS.BUDGETS, []).filter((b) => b.id !== id);
    saveJson(LOCAL_STORAGE_KEYS.BUDGETS, budgets);
  }

  public async getSubscriptions(): Promise<Subscription[]> {
    await this.init();
    return loadJson<Subscription[]>(LOCAL_STORAGE_KEYS.SUBSCRIPTIONS, []);
  }

  public async addSubscription(
    sub: Omit<Subscription, 'id' | 'created_at' | 'last_processed_date' | 'is_active'>
  ): Promise<Subscription> {
    await this.init();
    const subs = loadJson<Subscription[]>(LOCAL_STORAGE_KEYS.SUBSCRIPTIONS, []);
    const newSub: Subscription = {
      ...sub,
      id: Date.now(),
      is_active: true,
      last_processed_date: null,
      created_at: new Date().toISOString(),
    };
    subs.push(newSub);
    saveJson(LOCAL_STORAGE_KEYS.SUBSCRIPTIONS, subs);
    return newSub;
  }

  public async deleteSubscription(id: number): Promise<void> {
    await this.init();
    const subs = loadJson<Subscription[]>(LOCAL_STORAGE_KEYS.SUBSCRIPTIONS, []).filter((s) => s.id !== id);
    saveJson(LOCAL_STORAGE_KEYS.SUBSCRIPTIONS, subs);
  }

  public async processSubscriptions(): Promise<{ processedCount: number; notifications: string[] }> {
    await this.init();
    const subs = loadJson<Subscription[]>(LOCAL_STORAGE_KEYS.SUBSCRIPTIONS, []);
    const expenses = loadJson<Expense[]>(LOCAL_STORAGE_KEYS.EXPENSES, []);

    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    let processedCount = 0;
    const notifications: string[] = [];

    const updatedSubs = subs.map((sub) => {
      if (!sub.is_active) return sub;
      const targetDay = Math.min(sub.billing_day, daysInMonth);
      const isDueThisMonth = now.getDate() >= targetDay;
      const alreadyProcessedThisMonth = sub.last_processed_date === currentMonthStr;

      if (isDueThisMonth && !alreadyProcessedThisMonth) {
        expenses.push({
          id: Date.now() + Math.floor(Math.random() * 1000),
          amount: sub.amount,
          description: `${sub.name} (Otomatik Abonelik)`,
          category: 'Abonelik',
          created_at: now.toISOString(),
        });
        processedCount++;
        notifications.push(`${sub.name} abonelik ödemesi (₺${sub.amount}) otomatik olarak harcamalara eklendi.`);
        return { ...sub, last_processed_date: currentMonthStr };
      } else if (!isDueThisMonth && !alreadyProcessedThisMonth && targetDay - now.getDate() <= 3) {
        notifications.push(
          `${sub.name} aboneliğinizin ödeme günü yaklaşıyor (Kalan: ${targetDay - now.getDate()} gün).`
        );
      }
      return sub;
    });

    if (processedCount > 0) {
      saveJson(LOCAL_STORAGE_KEYS.EXPENSES, expenses);
      saveJson(LOCAL_STORAGE_KEYS.SUBSCRIPTIONS, updatedSubs);
    }

    return { processedCount, notifications };
  }

  public async getWatchlistSymbols(): Promise<string[]> {
    await this.init();
    return loadJson<string[]>(LOCAL_STORAGE_KEYS.WATCHLIST, []);
  }

  public async getWatchlist(): Promise<MarketData[]> {
    const symbols = await this.getWatchlistSymbols();
    return symbols.map((s) => ({
      symbol: s,
      price: null,
      change: null,
      currency: 'TRY',
      source: 'Yükleniyor',
      updatedAt: null,
      isDelayed: true,
      isStale: false,
      status: 'unavailable' as const,
    }));
  }

  public async addWatchlist(rawSymbol: string): Promise<MarketData> {
    await this.init();
    const symbol = normalizeSymbol(rawSymbol);
    const symbols = loadJson<string[]>(LOCAL_STORAGE_KEYS.WATCHLIST, []);
    if (symbol && !symbols.includes(symbol)) {
      symbols.push(symbol);
      saveJson(LOCAL_STORAGE_KEYS.WATCHLIST, symbols);
    }
    return {
      symbol,
      price: null,
      change: null,
      currency: 'TRY',
      source: 'Yükleniyor',
      updatedAt: null,
      isDelayed: true,
      isStale: false,
      status: 'unavailable',
    };
  }

  public async deleteWatchlist(symbol: string): Promise<void> {
    await this.init();
    const symbols = loadJson<string[]>(LOCAL_STORAGE_KEYS.WATCHLIST, []).filter((s) => s !== symbol);
    saveJson(LOCAL_STORAGE_KEYS.WATCHLIST, symbols);
  }
}
