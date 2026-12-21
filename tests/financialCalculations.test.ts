import { describe, it, expect } from 'vitest';
import {
  calculateCashflowSummary,
  calculatePercentageChange,
  calculateSubscriptionTotals,
  calculateWeightedAverageCost,
  convertCurrency,
  convertToTry,
  evaluateBudgetStatus,
  evaluatePortfolio,
  getNextBillingDate,
  multiplyAmount,
  parseAppDate,
  sumCurrency,
} from '../src/utils/financialCalculations';
import type { Asset, Budget, Expense, Income, MarketQuote } from '../src/types';

describe('Financial Calculations Accuracy', () => {
  it('avoids IEEE-754 floating point drift in currency sums and multiplications', () => {
    expect(sumCurrency([0.1, 0.2])).toBe(0.3);
    expect(sumCurrency([19.99, 19.99, 19.99])).toBe(59.97);
    expect(multiplyAmount(0.0025, 2400000, 2)).toBe(6000);
    expect(multiplyAmount(1.525, 5979.1, 2)).toBe(9118.13);
  });

  it('computes weighted average cost accurately across fractional lots', () => {
    const res = calculateWeightedAverageCost([
      { quantity: 10, unitCost: 100 },
      { quantity: 5.5, unitCost: 120 },
    ]);
    expect(res.totalQuantity).toBe(15.5);
    expect(res.totalCost).toBe(1660);
    expect(res.averageCost).toBeCloseTo(107.096774, 5);
  });

  it('never treats missing market prices as 0 and reports missingPriceCount & stalePriceCount', () => {
    const assets: Asset[] = [
      {
        id: 1,
        profile_id: 1,
        symbol: 'THYAO.IS',
        type: 'STOCK',
        quantity: 10,
        average_cost: 300,
        ipo_days: 0,
        created_at: '2026-12-01T10:00:00Z',
      },
      {
        id: 2,
        profile_id: 1,
        symbol: 'UNKNOWN.IS',
        type: 'STOCK',
        quantity: 5,
        average_cost: 50,
        ipo_days: 0,
        created_at: '2026-12-01T10:00:00Z',
      },
      {
        id: 3,
        profile_id: 1,
        symbol: 'ALTIN_GRAM',
        type: 'FX_GOLD',
        quantity: 2.5,
        average_cost: 5000,
        ipo_days: 0,
        created_at: '2026-12-01T10:00:00Z',
      },
    ];

    const quotes: Record<string, MarketQuote> = {
      'THYAO.IS': {
        symbol: 'THYAO.IS',
        price: 330,
        change: 10,
        currency: 'TRY',
        source: 'Yahoo Finance',
        updatedAt: '2026-12-21T10:00:00Z',
        isDelayed: true,
        isStale: false,
        status: 'delayed',
      },
      'UNKNOWN.IS': {
        symbol: 'UNKNOWN.IS',
        price: null,
        change: null,
        currency: 'TRY',
        source: 'Erişilemedi',
        updatedAt: null,
        isDelayed: true,
        isStale: false,
        status: 'unavailable',
        error: 'Veri alınamadı',
      },
      ALTIN_GRAM: {
        symbol: 'ALTIN_GRAM',
        price: 6000,
        change: 0,
        currency: 'TRY',
        source: 'Gold API + Binance',
        updatedAt: '2026-12-20T10:00:00Z',
        isDelayed: true,
        isStale: true,
        status: 'stale',
      },
    };

    const summary = evaluatePortfolio(assets, quotes);
    // THYAO: 10 * 330 = 3300 (cost 3000, profit +300)
    // UNKNOWN: missing price -> cost-basis 5 * 50 = 250 (NOT 0!)
    // ALTIN_GRAM: 2.5 * 6000 = 15000 (cost 12500, profit +2500, stale)
    expect(summary.totalPortfolioValue).toBe(18550);
    expect(summary.totalCostAllTime).toBe(15750);
    expect(summary.totalAllTimeProfit).toBe(2800);
    expect(summary.missingPriceCount).toBe(1);
    expect(summary.stalePriceCount).toBe(1);
    expect(summary.enrichedAssets[1].currentPrice).toBeNull();
    expect(summary.enrichedAssets[1].hasLivePrice).toBe(false);
  });

  it('computes cashflow, budgets, percentage change, and currency conversions safely', () => {
    const incomes: Income[] = [
      { id: 1, amount: 50000.1, description: 'Maaş', category: 'Maaş', created_at: '2026-12-01T08:00:00Z' },
      { id: 2, amount: 1000.2, description: 'Ek', category: 'Ek İş', created_at: '2026-12-05T08:00:00Z' },
    ];
    const expenses: Expense[] = [
      { id: 1, amount: 850.5, description: 'Market', category: 'Market & Gıda', created_at: '2026-12-10T12:00:00Z' },
      { id: 2, amount: 250.25, description: 'Manav', category: 'Market & Gıda', created_at: '2026-12-12 14:30:00' },
    ];

    const cashflow = calculateCashflowSummary(incomes, expenses);
    expect(cashflow.totalIncomes).toBe(51000.3);
    expect(cashflow.totalExpenses).toBe(1100.75);
    expect(cashflow.netSavings).toBe(49899.55);

    const budget: Budget = { id: 1, category: 'Market & Gıda', limit_amount: 1000, created_at: '2026-12-01T00:00:00Z' };
    const status = evaluateBudgetStatus(budget, expenses, new Date('2026-12-21T12:00:00Z'));
    expect(status.spent).toBe(1100.75);
    expect(status.remaining).toBe(-100.75);
    expect(status.isExceeded).toBe(true);

    expect(calculatePercentageChange(150, 100)).toBe(50);
    expect(calculatePercentageChange(100, 0)).toBe(100);
    expect(convertToTry(100, 51.4)).toBe(5140);
    expect(convertToTry(100, null)).toBeNull();
    expect(convertCurrency(100, 55.0, 50.0, 2)).toBe(110);
    expect(convertCurrency(100, 0, 50.0)).toBeNull();
  });

  it('clamps subscription billing day on short months and computes subscription totals', () => {
    const febDate = getNextBillingDate(31, new Date(2026, 1, 10)); // Feb 2026 has 28 days
    expect(febDate.getFullYear()).toBe(2026);
    expect(febDate.getMonth()).toBe(1);
    expect(febDate.getDate()).toBe(28);

    const totals = calculateSubscriptionTotals([
      { amount: 149.99, is_active: true },
      { amount: 59.99, is_active: true },
      { amount: 500, is_active: false },
    ]);
    expect(totals.activeCount).toBe(2);
    expect(totals.monthlyTotal).toBe(209.98);
    expect(totals.annualTotal).toBe(2519.76);

    expect(Number.isNaN(parseAppDate('2026-12-21T10:00:00Z').getTime())).toBe(false);
    expect(Number.isNaN(parseAppDate('2026-12-21 10:00:00').getTime())).toBe(false);
  });
});
