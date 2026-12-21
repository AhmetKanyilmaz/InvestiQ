export interface Profile {
  id: number;
  name: string;
  is_main: boolean;
}

export type AssetType = 'STOCK' | 'IPO' | 'FUND' | 'FX_GOLD' | 'CRYPTO';

export interface Asset {
  id: number;
  profile_id: number;
  symbol: string;
  type: AssetType;
  quantity: number;
  average_cost: number;
  ipo_days: number;
  created_at: string;
}

export interface Expense {
  id: number;
  amount: number;
  description: string;
  category: string;
  created_at: string;
}

export interface Income {
  id: number;
  amount: number;
  description: string;
  category: string;
  created_at: string;
}

export interface Subscription {
  id: number;
  name: string;
  amount: number;
  category: string;
  billing_day: number;
  last_processed_date: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Budget {
  id: number;
  category: string;
  limit_amount: number;
  created_at: string;
}

export interface OpportunityCost {
  stock: string;
  price: number;
  lots: number;
  needed?: number;
}

export type QuoteStatus = 'live' | 'delayed' | 'stale' | 'unavailable';

export interface MarketQuote {
  symbol: string;
  price: number | null;
  change: number | null;
  currency: string;
  source: string;
  updatedAt: string | null;
  isDelayed: boolean;
  isStale: boolean;
  status: QuoteStatus;
  error?: string;
}

export interface MarketData extends MarketQuote {}
