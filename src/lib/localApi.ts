import { Profile, Asset, Expense, Income, Subscription, Budget, MarketData } from '../types';
import { normalizeSymbol } from '../services/marketData';

const KEYS = {
  PROFILES: 'local_profiles',
  ASSETS: 'local_assets',
  EXPENSES: 'local_expenses',
  INCOMES: 'local_incomes',
  SUBSCRIPTIONS: 'local_subscriptions',
  BUDGETS: 'local_budgets',
  WATCHLIST: 'local_watchlist',
};

// Helper to load/save JSON from localStorage
const load = <T>(key: string, fallback: T): T => {
  const data = localStorage.getItem(key);
  if (!data) return fallback;
  try {
    return JSON.parse(data) as T;
  } catch {
    return fallback;
  }
};

const save = <T>(key: string, data: T) => {
  localStorage.setItem(key, JSON.stringify(data));
};

// Initialize with default values if empty
export const initLocalDb = () => {
  const profiles = load<Profile[]>(KEYS.PROFILES, []);
  if (profiles.length === 0) {
    save<Profile[]>(KEYS.PROFILES, [
      { id: 1, name: 'Benim Portföyüm', is_main: true }
    ]);
  }

  const watchlist = load<string[]>(KEYS.WATCHLIST, []);
  if (watchlist.length === 0) {
    save<string[]>(KEYS.WATCHLIST, ['THYAO.IS', 'EREGL.IS', 'ASELS.IS', 'SASA.IS', 'YKBNK.IS']);
  }
};

export const localApi = {
  getProfiles: async (): Promise<Profile[]> => {
    initLocalDb();
    return load<Profile[]>(KEYS.PROFILES, []);
  },

  addProfile: async (name: string): Promise<Profile> => {
    const profiles = load<Profile[]>(KEYS.PROFILES, []);
    const newProfile: Profile = {
      id: Date.now(),
      name,
      is_main: false,
    };
    profiles.push(newProfile);
    save(KEYS.PROFILES, profiles);
    return newProfile;
  },

  deleteProfile: async (id: number): Promise<void> => {
    let profiles = load<Profile[]>(KEYS.PROFILES, []);
    profiles = profiles.filter(p => p.id !== id || p.is_main); // Don't delete main profile
    save(KEYS.PROFILES, profiles);

    // Also delete associated assets
    let assets = load<Asset[]>(KEYS.ASSETS, []);
    assets = assets.filter(a => a.profile_id !== id);
    save(KEYS.ASSETS, assets);
  },

  getAssets: async (): Promise<Asset[]> => {
    return load<Asset[]>(KEYS.ASSETS, []);
  },

  addAsset: async (asset: Omit<Asset, 'id' | 'created_at'>): Promise<Asset> => {
    const assets = load<Asset[]>(KEYS.ASSETS, []);
    const newAsset: Asset = {
      ...asset,
      id: Date.now(),
      created_at: new Date().toISOString(),
    };
    assets.push(newAsset);
    save(KEYS.ASSETS, assets);
    return newAsset;
  },

  deleteAsset: async (id: number): Promise<void> => {
    let assets = load<Asset[]>(KEYS.ASSETS, []);
    assets = assets.filter(a => a.id !== id);
    save(KEYS.ASSETS, assets);
  },

  getExpenses: async (): Promise<Expense[]> => {
    return load<Expense[]>(KEYS.EXPENSES, []);
  },

  addExpense: async (expense: Omit<Expense, 'id' | 'created_at'>): Promise<Expense> => {
    const expenses = load<Expense[]>(KEYS.EXPENSES, []);
    const newExpense: Expense = {
      ...expense,
      id: Date.now(),
      created_at: new Date().toISOString(),
    };
    expenses.push(newExpense);
    save(KEYS.EXPENSES, expenses);
    return newExpense;
  },

  deleteExpense: async (id: number): Promise<void> => {
    let expenses = load<Expense[]>(KEYS.EXPENSES, []);
    expenses = expenses.filter(e => e.id !== id);
    save(KEYS.EXPENSES, expenses);
  },

  getIncomes: async (): Promise<Income[]> => {
    return load<Income[]>(KEYS.INCOMES, []);
  },

  addIncome: async (income: Omit<Income, 'id' | 'created_at'>): Promise<Income> => {
    const incomes = load<Income[]>(KEYS.INCOMES, []);
    const newIncome: Income = {
      ...income,
      id: Date.now(),
      created_at: new Date().toISOString(),
    };
    incomes.push(newIncome);
    save(KEYS.INCOMES, incomes);
    return newIncome;
  },

  deleteIncome: async (id: number): Promise<void> => {
    let incomes = load<Income[]>(KEYS.INCOMES, []);
    incomes = incomes.filter(i => i.id !== id);
    save(KEYS.INCOMES, incomes);
  },

  getBudgets: async (): Promise<Budget[]> => {
    return load<Budget[]>(KEYS.BUDGETS, []);
  },

  addBudget: async (budget: { category: string, limit_amount: number }): Promise<Budget> => {
    const budgets = load<Budget[]>(KEYS.BUDGETS, []);
    const existingIdx = budgets.findIndex(b => b.category === budget.category);
    
    if (existingIdx > -1) {
      budgets[existingIdx].limit_amount = budget.limit_amount;
      save(KEYS.BUDGETS, budgets);
      return budgets[existingIdx];
    } else {
      const newBudget: Budget = {
        id: Date.now(),
        category: budget.category,
        limit_amount: budget.limit_amount,
        created_at: new Date().toISOString(),
      };
      budgets.push(newBudget);
      save(KEYS.BUDGETS, budgets);
      return newBudget;
    }
  },

  deleteBudget: async (id: number): Promise<void> => {
    let budgets = load<Budget[]>(KEYS.BUDGETS, []);
    budgets = budgets.filter(b => b.id !== id);
    save(KEYS.BUDGETS, budgets);
  },

  getSubscriptions: async (): Promise<Subscription[]> => {
    return load<Subscription[]>(KEYS.SUBSCRIPTIONS, []);
  },

  addSubscription: async (sub: Omit<Subscription, 'id' | 'created_at' | 'last_processed_date' | 'is_active'>): Promise<Subscription> => {
    const subs = load<Subscription[]>(KEYS.SUBSCRIPTIONS, []);
    const newSub: Subscription = {
      ...sub,
      id: Date.now(),
      is_active: true,
      last_processed_date: null,
      created_at: new Date().toISOString(),
    };
    subs.push(newSub);
    save(KEYS.SUBSCRIPTIONS, subs);
    return newSub;
  },

  deleteSubscription: async (id: number): Promise<void> => {
    let subs = load<Subscription[]>(KEYS.SUBSCRIPTIONS, []);
    subs = subs.filter(s => s.id !== id);
    save(KEYS.SUBSCRIPTIONS, subs);
  },

  processSubscriptions: async (): Promise<{ processedCount: number; notifications: string[] }> => {
    const subs = load<Subscription[]>(KEYS.SUBSCRIPTIONS, []);
    let expenses = load<Expense[]>(KEYS.EXPENSES, []);
    
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let processedCount = 0;
    const notifications: string[] = [];

    const updatedSubs = subs.map(sub => {
      if (!sub.is_active) return sub;

      const billingDay = sub.billing_day;
      const lastProcessed = sub.last_processed_date; // e.g., "2026-07"
      
      // Determine if it should be processed this month
      const isDueThisMonth = now.getDate() >= billingDay;
      const alreadyProcessedThisMonth = lastProcessed === currentMonthStr;

      if (isDueThisMonth && !alreadyProcessedThisMonth) {
        // Add expense
        const newExpense: Expense = {
          id: Date.now() + Math.floor(Math.random() * 1000),
          amount: sub.amount,
          description: `${sub.name} (Otomatik Abonelik)`,
          category: 'Abonelik',
          created_at: now.toISOString(),
        };
        expenses.push(newExpense);
        processedCount++;
        notifications.push(`${sub.name} abonelik ödemesi (${sub.amount} TL) otomatik olarak harcamalara eklendi.`);

        return {
          ...sub,
          last_processed_date: currentMonthStr,
        };
      } else if (!isDueThisMonth && !alreadyProcessedThisMonth && billingDay - now.getDate() <= 3) {
        // Notify if due within 3 days
        notifications.push(`${sub.name} aboneliğinizin ödeme günü yaklaşıyor (Kalan: ${billingDay - now.getDate()} gün).`);
      }

      return sub;
    });

    if (processedCount > 0) {
      save(KEYS.EXPENSES, expenses);
      save(KEYS.SUBSCRIPTIONS, updatedSubs);
    }

    return {
      processedCount,
      notifications,
    };
  },

  getWatchlistSymbols: async (): Promise<string[]> => {
    initLocalDb();
    return load<string[]>(KEYS.WATCHLIST, []);
  },

  getWatchlist: async (): Promise<MarketData[]> => {
    initLocalDb();
    const symbols = load<string[]>(KEYS.WATCHLIST, []);
    return symbols.map(s => ({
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
  },

  addWatchlist: async (rawSymbol: string): Promise<MarketData> => {
    initLocalDb();
    const symbol = normalizeSymbol(rawSymbol);
    const symbols = load<string[]>(KEYS.WATCHLIST, []);
    if (symbol && !symbols.includes(symbol)) {
      symbols.push(symbol);
      save(KEYS.WATCHLIST, symbols);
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
  },

  deleteWatchlist: async (symbol: string): Promise<void> => {
    initLocalDb();
    let symbols = load<string[]>(KEYS.WATCHLIST, []);
    symbols = symbols.filter(s => s !== symbol);
    save(KEYS.WATCHLIST, symbols);
  }
};
