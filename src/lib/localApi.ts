import type { Asset, Budget, Expense, Income, MarketData, Profile, Subscription } from '../types';
import { getLocalStorageAdapter } from '../storage';

export const localApi = {
  getProfiles: async (): Promise<Profile[]> => (await getLocalStorageAdapter()).getProfiles(),
  addProfile: async (name: string): Promise<Profile> => (await getLocalStorageAdapter()).addProfile(name),
  deleteProfile: async (id: number): Promise<void> => (await getLocalStorageAdapter()).deleteProfile(id),

  getAssets: async (): Promise<Asset[]> => (await getLocalStorageAdapter()).getAssets(),
  addAsset: async (asset: Omit<Asset, 'id' | 'created_at'>): Promise<Asset> =>
    (await getLocalStorageAdapter()).addAsset(asset),
  deleteAsset: async (id: number): Promise<void> => (await getLocalStorageAdapter()).deleteAsset(id),

  getExpenses: async (): Promise<Expense[]> => (await getLocalStorageAdapter()).getExpenses(),
  addExpense: async (expense: Omit<Expense, 'id' | 'created_at'>): Promise<Expense> =>
    (await getLocalStorageAdapter()).addExpense(expense),
  deleteExpense: async (id: number): Promise<void> => (await getLocalStorageAdapter()).deleteExpense(id),

  getIncomes: async (): Promise<Income[]> => (await getLocalStorageAdapter()).getIncomes(),
  addIncome: async (income: Omit<Income, 'id' | 'created_at'>): Promise<Income> =>
    (await getLocalStorageAdapter()).addIncome(income),
  deleteIncome: async (id: number): Promise<void> => (await getLocalStorageAdapter()).deleteIncome(id),

  getBudgets: async (): Promise<Budget[]> => (await getLocalStorageAdapter()).getBudgets(),
  addBudget: async (budget: { category: string; limit_amount: number }): Promise<Budget> =>
    (await getLocalStorageAdapter()).addBudget(budget),
  deleteBudget: async (id: number): Promise<void> => (await getLocalStorageAdapter()).deleteBudget(id),

  getSubscriptions: async (): Promise<Subscription[]> => (await getLocalStorageAdapter()).getSubscriptions(),
  addSubscription: async (
    sub: Omit<Subscription, 'id' | 'created_at' | 'last_processed_date' | 'is_active'>
  ): Promise<Subscription> => (await getLocalStorageAdapter()).addSubscription(sub),
  deleteSubscription: async (id: number): Promise<void> => (await getLocalStorageAdapter()).deleteSubscription(id),
  processSubscriptions: async (): Promise<{ processedCount: number; notifications: string[] }> =>
    (await getLocalStorageAdapter()).processSubscriptions(),

  getWatchlistSymbols: async (): Promise<string[]> => (await getLocalStorageAdapter()).getWatchlistSymbols(),
  getWatchlist: async (): Promise<MarketData[]> => (await getLocalStorageAdapter()).getWatchlist(),
  addWatchlist: async (symbol: string): Promise<MarketData> => (await getLocalStorageAdapter()).addWatchlist(symbol),
  deleteWatchlist: async (symbol: string): Promise<void> => (await getLocalStorageAdapter()).deleteWatchlist(symbol),
};
