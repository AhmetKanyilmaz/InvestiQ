import type { Asset, Budget, Expense, Income, MarketQuote } from '../types';
import { normalizeSymbol } from '../services/marketData';

/**
 * Decimal-safe rounding to prevent IEEE-754 floating-point drift (e.g. 0.1 + 0.2 = 0.30000000000000004).
 * Uses scale factor with Number.EPSILON adjustment.
 */
export function roundDecimal(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON * Math.sign(value || 1)) * factor) / factor;
}

/**
 * Sum an array of monetary values using integer minor units (kuruş / cents) to avoid float accumulation drift.
 */
export function sumCurrency(values: number[], decimals = 2): number {
  const factor = Math.pow(10, decimals);
  let totalMinor = 0;
  for (const v of values) {
    if (Number.isFinite(v)) {
      totalMinor += Math.round(v * factor);
    }
  }
  return totalMinor / factor;
}

/**
 * Multiply quantity (supports fractional shares/crypto/grams up to 8 decimals) by unit price safely.
 */
export function multiplyAmount(quantity: number, unitPrice: number, resultDecimals = 2): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
  return roundDecimal(quantity * unitPrice, resultDecimals);
}

/**
 * Calculate weighted average cost across multiple lots of the same asset.
 */
export function calculateWeightedAverageCost(
  lots: Array<{ quantity: number; unitCost: number }>
): { totalQuantity: number; totalCost: number; averageCost: number } {
  let totalQuantity = 0;
  let totalCost = 0;
  for (const lot of lots) {
    if (!Number.isFinite(lot.quantity) || !Number.isFinite(lot.unitCost) || lot.quantity <= 0 || lot.unitCost < 0) {
      continue;
    }
    totalQuantity = roundDecimal(totalQuantity + lot.quantity, 8);
    totalCost = roundDecimal(totalCost + lot.quantity * lot.unitCost, 6);
  }
  const averageCost = totalQuantity > 0 ? roundDecimal(totalCost / totalQuantity, 6) : 0;
  return {
    totalQuantity,
    totalCost: roundDecimal(totalCost, 2),
    averageCost,
  };
}

/**
 * Convert an amount from one currency to TRY using a validated exchange rate.
 * Returns null if the exchange rate is missing or invalid (never silently treats missing rate as 0).
 */
export function convertToTry(amount: number, exchangeRate: number | null | undefined): number | null {
  if (!Number.isFinite(amount)) return null;
  if (exchangeRate === null || exchangeRate === undefined || !Number.isFinite(exchangeRate) || exchangeRate <= 0) {
    return null;
  }
  return roundDecimal(amount * exchangeRate, 2);
}

export function calculateIpoProjection(averageCost: number, ipoDays: number): number {
  if (!Number.isFinite(averageCost) || averageCost < 0) return 0;
  const safeDays = Number.isFinite(ipoDays) && ipoDays > 0 ? Math.min(Math.floor(ipoDays), 60) : 0;
  return roundDecimal(averageCost * Math.pow(1.1, safeDays), 4);
}

export function calculatePercentageChange(current: number, base: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(base)) return 0;
  if (base === 0) return current > 0 ? 100 : 0;
  return roundDecimal(((current - base) / Math.abs(base)) * 100, 2);
}

export interface EnrichedAsset extends Asset {
  normalizedSymbol: string;
  hasLivePrice: boolean;
  isStalePrice: boolean;
  priceSource: string;
  priceUpdatedAt: string | null;
  currentPrice: number | null;
  valuationPrice: number;
  currentValue: number;
  totalCost: number;
  allTimeProfit: number;
  allTimeProfitPercent: number;
  dailyProfit: number;
  dailyChangePercent: number;
}

export interface PortfolioSummary {
  enrichedAssets: EnrichedAsset[];
  totalPortfolioValue: number;
  totalCostAllTime: number;
  totalAllTimeProfit: number;
  totalAllTimeProfitPercent: number;
  totalDailyProfit: number;
  totalDailyProfitPercent: number;
  missingPriceCount: number;
  stalePriceCount: number;
}

/**
 * Evaluates portfolio holdings without treating missing market prices as 0.
 * When a market price is unavailable:
 * - `currentPrice` is `null` and `hasLivePrice` is `false`
 * - `valuationPrice` falls back to `average_cost` (cost-basis valuation) so total value is never corrupted to 0,
 *   and `missingPriceCount` is incremented so the UI can explicitly inform the user.
 */
export function evaluatePortfolio(
  assets: Asset[],
  marketPrices: Record<string, MarketQuote>
): PortfolioSummary {
  let totalPortfolioValueMinor = 0;
  let totalCostMinor = 0;
  let totalDailyProfitMinor = 0;
  let totalDailyCostBaseMinor = 0;
  let missingPriceCount = 0;
  let stalePriceCount = 0;

  const enrichedAssets: EnrichedAsset[] = assets.map((asset) => {
    const normalizedSymbol = normalizeSymbol(asset.symbol, asset.type);
    const quote = marketPrices[normalizedSymbol] || marketPrices[asset.symbol];
    const totalCost = multiplyAmount(asset.quantity, asset.average_cost, 2);

    let hasLivePrice = false;
    let isStalePrice = false;
    let priceSource = 'Maliyet Bazlı';
    let priceUpdatedAt: string | null = null;
    let currentPrice: number | null = null;
    let valuationPrice = asset.average_cost;
    let dailyChangePercent = 0;

    if (asset.type === 'IPO') {
      const projected = calculateIpoProjection(asset.average_cost, asset.ipo_days);
      currentPrice = projected;
      valuationPrice = projected;
      hasLivePrice = true;
      priceSource = `Halka Arz Projeksiyonu (${asset.ipo_days} gün)`;
      dailyChangePercent = asset.ipo_days > 0 ? 10 : 0;
    } else if (quote && quote.price !== null && Number.isFinite(quote.price) && quote.price > 0) {
      currentPrice = quote.price;
      valuationPrice = quote.price;
      hasLivePrice = true;
      isStalePrice = Boolean(quote.isStale);
      if (isStalePrice) stalePriceCount++;
      priceSource = quote.source;
      priceUpdatedAt = quote.updatedAt;
      dailyChangePercent = quote.change !== null && Number.isFinite(quote.change) ? quote.change : 0;
    } else {
      missingPriceCount++;
      priceSource = quote?.error || 'Piyasa fiyatı alınamadı';
    }

    const currentValue = multiplyAmount(asset.quantity, valuationPrice, 2);
    const allTimeProfit = roundDecimal(currentValue - totalCost, 2);
    const allTimeProfitPercent = totalCost > 0 ? roundDecimal((allTimeProfit / totalCost) * 100, 2) : 0;

    let dailyProfit = 0;
    let dailyCostBase = currentValue;
    if (hasLivePrice && dailyChangePercent !== 0 && 1 + dailyChangePercent / 100 > 0) {
      const prevClose = valuationPrice / (1 + dailyChangePercent / 100);
      dailyProfit = roundDecimal((valuationPrice - prevClose) * asset.quantity, 2);
      dailyCostBase = multiplyAmount(asset.quantity, prevClose, 2);
    }

    totalPortfolioValueMinor += Math.round(currentValue * 100);
    totalCostMinor += Math.round(totalCost * 100);
    totalDailyProfitMinor += Math.round(dailyProfit * 100);
    totalDailyCostBaseMinor += Math.round(dailyCostBase * 100);

    return {
      ...asset,
      normalizedSymbol,
      hasLivePrice,
      isStalePrice,
      priceSource,
      priceUpdatedAt,
      currentPrice,
      valuationPrice,
      currentValue,
      totalCost,
      allTimeProfit,
      allTimeProfitPercent,
      dailyProfit,
      dailyChangePercent,
    };
  });

  const totalPortfolioValue = totalPortfolioValueMinor / 100;
  const totalCostAllTime = totalCostMinor / 100;
  const totalAllTimeProfit = roundDecimal(totalPortfolioValue - totalCostAllTime, 2);
  const totalAllTimeProfitPercent =
    totalCostAllTime > 0 ? roundDecimal((totalAllTimeProfit / totalCostAllTime) * 100, 2) : 0;

  const totalDailyProfit = totalDailyProfitMinor / 100;
  const totalDailyCostBase = totalDailyCostBaseMinor / 100;
  const totalDailyProfitPercent =
    totalDailyCostBase > 0 ? roundDecimal((totalDailyProfit / totalDailyCostBase) * 100, 2) : 0;

  return {
    enrichedAssets,
    totalPortfolioValue,
    totalCostAllTime,
    totalAllTimeProfit,
    totalAllTimeProfitPercent,
    totalDailyProfit,
    totalDailyProfitPercent,
    missingPriceCount,
    stalePriceCount,
  };
}

/**
 * Parse both SQLite UTC timestamps ("YYYY-MM-DD HH:MM:SS") and ISO-8601 strings ("...Z").
 */
export function parseAppDate(dateStr: string | null | undefined): Date {
  if (!dateStr) return new Date();
  const normalized = dateStr.includes('T')
    ? dateStr
    : dateStr.replace(' ', 'T') + (dateStr.endsWith('Z') ? '' : 'Z');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export interface BudgetStatus {
  budget: Budget;
  spent: number;
  remaining: number;
  progressPercent: number;
  isNearLimit: boolean;
  isExceeded: boolean;
}

export function evaluateBudgetStatus(
  budget: Budget,
  expenses: Expense[],
  referenceDate: Date = new Date()
): BudgetStatus {
  const month = referenceDate.getMonth();
  const year = referenceDate.getFullYear();

  const matchingAmounts = expenses
    .filter((e) => {
      if (e.category !== budget.category) return false;
      const d = parseAppDate(e.created_at);
      return d.getMonth() === month && d.getFullYear() === year;
    })
    .map((e) => e.amount);

  const spent = sumCurrency(matchingAmounts, 2);
  const limit = Number.isFinite(budget.limit_amount) && budget.limit_amount > 0 ? budget.limit_amount : 0;
  const remaining = roundDecimal(limit - spent, 2);
  const rawProgress = limit > 0 ? (spent / limit) * 100 : 0;
  const progressPercent = roundDecimal(Math.min(rawProgress, 100), 1);
  const isExceeded = limit > 0 && spent > limit;
  const isNearLimit = limit > 0 && !isExceeded && spent >= limit * 0.8;

  return {
    budget,
    spent,
    remaining,
    progressPercent,
    isNearLimit,
    isExceeded,
  };
}

/**
 * Compute next billing date for a monthly subscription, safely clamping billing_day to the target month's length
 * (e.g., billing_day 31 in February -> Feb 28/29 instead of overflowing to March 3).
 */
export function getNextBillingDate(billingDay: number, referenceDate: Date = new Date()): Date {
  const safeDay = Math.max(1, Math.min(31, Math.floor(billingDay)));
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();

  const daysInCurrentMonth = new Date(year, month + 1, 0).getDate();
  const clampedCurrent = Math.min(safeDay, daysInCurrentMonth);

  if (referenceDate.getDate() <= clampedCurrent) {
    return new Date(year, month, clampedCurrent);
  }

  const nextMonthDate = new Date(year, month + 1, 1);
  const daysInNextMonth = new Date(nextMonthDate.getFullYear(), nextMonthDate.getMonth() + 1, 0).getDate();
  return new Date(nextMonthDate.getFullYear(), nextMonthDate.getMonth(), Math.min(safeDay, daysInNextMonth));
}

/**
 * Convert an amount between two currencies using their TRY (or common base) exchange rates.
 * Returns null if either rate is missing or non-positive (never silently returns 0).
 */
export function convertCurrency(
  amount: number,
  fromRateToBase: number | null | undefined,
  toRateToBase: number | null | undefined,
  decimals = 2
): number | null {
  if (!Number.isFinite(amount)) return null;
  if (
    fromRateToBase === null ||
    fromRateToBase === undefined ||
    !Number.isFinite(fromRateToBase) ||
    fromRateToBase <= 0 ||
    toRateToBase === null ||
    toRateToBase === undefined ||
    !Number.isFinite(toRateToBase) ||
    toRateToBase <= 0
  ) {
    return null;
  }
  return roundDecimal((amount * fromRateToBase) / toRateToBase, decimals);
}

/**
 * Compute monthly and annualized totals for active subscriptions using minor-unit summation.
 */
export function calculateSubscriptionTotals(
  subscriptions: Array<{ amount: number; is_active: boolean }>
): { monthlyTotal: number; annualTotal: number; activeCount: number } {
  const active = subscriptions.filter((s) => s.is_active && Number.isFinite(s.amount) && s.amount > 0);
  const monthlyTotal = sumCurrency(active.map((s) => s.amount), 2);
  const annualTotal = multiplyAmount(monthlyTotal, 12, 2);
  return {
    monthlyTotal,
    annualTotal,
    activeCount: active.length,
  };
}

export function calculateCashflowSummary(incomes: Income[], expenses: Expense[]) {
  const totalIncomes = sumCurrency(incomes.map((i) => i.amount), 2);
  const totalExpenses = sumCurrency(expenses.map((e) => e.amount), 2);
  const netSavings = roundDecimal(totalIncomes - totalExpenses, 2);
  return { totalIncomes, totalExpenses, netSavings };
}
