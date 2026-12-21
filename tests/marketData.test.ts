import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MarketDataService, normalizeSymbol, type HttpFetcher } from '../src/services/marketData';

describe('MarketDataService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches live USDTRY and Gold gram price via Binance + Gold API and deduplicates concurrent USDTRY calls', async () => {
    let binanceCalls = 0;
    let goldCalls = 0;

    const fetcher: HttpFetcher = async (url) => {
      if (url.includes('binance.com') && url.includes('USDTTRY')) {
        binanceCalls++;
        return { status: 200, data: { lastPrice: '40.00', priceChangePercent: '1.25' } };
      }
      if (url.includes('gold-api.com/price/XAU')) {
        goldCalls++;
        return { status: 200, data: { price: 3110.34768, updatedAt: '2026-12-21T12:00:00Z' } };
      }
      return { status: 404, data: {} };
    };

    const service = new MarketDataService({
      fetcher,
      isNativePlatform: () => false,
      isCloudMode: () => false,
      maxRetries: 0,
    });

    // Fire USDTRY and ALTIN_GRAM concurrently -> USDTRY must be deduplicated into 1 Binance call
    const [usd, gold] = await Promise.all([service.getQuote('USDTRY'), service.getQuote('ALTIN_GRAM')]);

    expect(usd.status).toBe('live');
    expect(usd.price).toBeCloseTo(40, 2);
    expect(usd.change).toBeCloseTo(1.25, 2);
    expect(usd.source).toBe('Binance (USDT/TRY Yaklaşık)');

    expect(gold.price).toBeCloseTo(4000, 1); // (3110.34768 * 40) / 31.1034768 = 4000
    expect(gold.source).toBe('Gold API + USDT/TRY Yaklaşık');
    expect(binanceCalls).toBe(1);
    expect(goldCalls).toBe(1);
  });

  it('returns unavailable (never fake hash price) when provider is unreachable and no cache exists', async () => {
    const fetcher: HttpFetcher = async () => {
      throw new Error('ECONNREFUSED');
    };

    const service = new MarketDataService({
      fetcher,
      isNativePlatform: () => true,
      maxRetries: 0,
    });

    const quote = await service.getQuote('THYAO');
    expect(quote.symbol).toBe('THYAO.IS');
    expect(quote.price).toBeNull();
    expect(quote.status).toBe('unavailable');
    expect(quote.error).toBeTruthy();
  });

  it('handles request timeout / AbortError cleanly', async () => {
    const fetcher: HttpFetcher = async (_url, opts) => {
      return new Promise((_resolve, reject) => {
        opts?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    };

    const service = new MarketDataService({
      fetcher,
      isNativePlatform: () => true,
      maxRetries: 0,
    });

    const controller = new AbortController();
    const promise = service.getQuote('ASELS.IS', { signal: controller.signal });
    controller.abort();

    await expect(promise).rejects.toThrow();
  });

  it('handles HTTP 429 rate limit with cooldown and reports rate limit error', async () => {
    let callCount = 0;
    const fetcher: HttpFetcher = async () => {
      callCount++;
      return { status: 429, data: { error: 'Too Many Requests' }, headers: { 'retry-after': '60' } };
    };

    const service = new MarketDataService({
      fetcher,
      isNativePlatform: () => true,
      maxRetries: 0,
    });

    const first = await service.getQuote('EREGL.IS');
    expect(first.price).toBeNull();
    expect(first.status).toBe('unavailable');

    // Second call during cooldown should not hit network again
    const callsAfterFirst = callCount;
    const second = await service.getQuote('SISE.IS');
    expect(second.price).toBeNull();
    expect(callCount).toBe(callsAfterFirst);
  });

  it('rejects malformed or corrupted API responses via schema validation', async () => {
    const fetcher: HttpFetcher = async () => ({
      status: 200,
      data: { lastPrice: 'not-a-number', priceChangePercent: 'NaN' },
    });

    const service = new MarketDataService({
      fetcher,
      isNativePlatform: () => false,
      maxRetries: 0,
    });

    const quote = await service.getQuote('BTCTRY');
    expect(quote.price).toBeNull();
    expect(quote.status).toBe('unavailable');
  });

  it('serves cached quote within TTL and falls back to stale quote when provider later fails', async () => {
    let shouldFail = false;
    let calls = 0;

    const fetcher: HttpFetcher = async () => {
      calls++;
      if (shouldFail) throw new Error('Network down');
      return { status: 200, data: { lastPrice: '2500000', priceChangePercent: '-2.5' } };
    };

    const service = new MarketDataService({
      fetcher,
      isNativePlatform: () => false,
      cacheTtlMs: 60_000,
      maxRetries: 0,
    });

    const fresh1 = await service.getQuote('BTCTRY');
    expect(fresh1.price).toBe(2500000);
    expect(fresh1.isStale).toBe(false);
    expect(calls).toBe(1);

    // Within TTL -> cache hit, no extra HTTP request
    const fresh2 = await service.getQuote('BTCTRY');
    expect(fresh2.price).toBe(2500000);
    expect(calls).toBe(1);

    // Force refresh while provider fails -> returns stale last-known price
    shouldFail = true;
    const stale = await service.getQuote('BTCTRY', { forceRefresh: true });
    expect(stale.price).toBe(2500000);
    expect(stale.isStale).toBe(true);
    expect(stale.status).toBe('stale');
  });

  it('deduplicates simultaneous identical requests', async () => {
    let calls = 0;
    const fetcher: HttpFetcher = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 30));
      return {
        status: 200,
        data: {
          chart: {
            result: [
              {
                meta: {
                  regularMarketPrice: 315.5,
                  chartPreviousClose: 310.0,
                  regularMarketTime: 1766300000,
                  currency: 'TRY',
                },
              },
            ],
          },
        },
      };
    };

    const service = new MarketDataService({
      fetcher,
      isNativePlatform: () => true,
      maxRetries: 0,
    });

    const [a, b, c] = await Promise.all([
      service.getQuote('THYAO.IS'),
      service.getQuote('THYAO'),
      service.getQuote('thyao.is'),
    ]);

    expect(calls).toBe(1);
    expect(a.price).toBe(315.5);
    expect(b.price).toBe(315.5);
    expect(c.price).toBe(315.5);
    expect(normalizeSymbol('XU100')).toBe('XU100.IS');
    expect(normalizeSymbol('ALTIN_GRAM', 'FX_GOLD')).toBe('ALTIN_GRAM');
  });
});
