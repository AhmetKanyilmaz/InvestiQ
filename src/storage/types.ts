import type { Asset, Budget, Expense, Income, MarketData, Profile, Subscription } from '../types';

export interface LocalDataSnapshot {
  profiles: Profile[];
  assets: Asset[];
  expenses: Expense[];
  incomes: Income[];
  subscriptions: Subscription[];
  budgets: Budget[];
  watchlist: string[];
}

export interface LocalStorageAdapter {
  readonly engine: 'sqlite' | 'localStorage';
  init(): Promise<void>;

  getProfiles(): Promise<Profile[]>;
  addProfile(name: string): Promise<Profile>;
  deleteProfile(id: number): Promise<void>;

  getAssets(): Promise<Asset[]>;
  addAsset(asset: Omit<Asset, 'id' | 'created_at'>): Promise<Asset>;
  deleteAsset(id: number): Promise<void>;

  getExpenses(): Promise<Expense[]>;
  addExpense(expense: Omit<Expense, 'id' | 'created_at'>): Promise<Expense>;
  deleteExpense(id: number): Promise<void>;

  getIncomes(): Promise<Income[]>;
  addIncome(income: Omit<Income, 'id' | 'created_at'>): Promise<Income>;
  deleteIncome(id: number): Promise<void>;

  getBudgets(): Promise<Budget[]>;
  addBudget(budget: { category: string; limit_amount: number }): Promise<Budget>;
  deleteBudget(id: number): Promise<void>;

  getSubscriptions(): Promise<Subscription[]>;
  addSubscription(
    sub: Omit<Subscription, 'id' | 'created_at' | 'last_processed_date' | 'is_active'>
  ): Promise<Subscription>;
  deleteSubscription(id: number): Promise<void>;
  processSubscriptions(): Promise<{ processedCount: number; notifications: string[] }>;

  getWatchlistSymbols(): Promise<string[]>;
  getWatchlist(): Promise<MarketData[]>;
  addWatchlist(symbol: string): Promise<MarketData>;
  deleteWatchlist(symbol: string): Promise<void>;
}

export const LOCAL_STORAGE_KEYS = {
  PROFILES: 'local_profiles',
  ASSETS: 'local_assets',
  EXPENSES: 'local_expenses',
  INCOMES: 'local_incomes',
  SUBSCRIPTIONS: 'local_subscriptions',
  BUDGETS: 'local_budgets',
  WATCHLIST: 'local_watchlist',
  MIGRATION_V1: 'investiq_sqlite_migrated_v1',
} as const;
