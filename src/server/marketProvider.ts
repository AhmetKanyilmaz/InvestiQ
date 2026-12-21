import type { MarketQuote } from '../types';
import {
  METAL_GOLD_API_MAP,
  FX_YAHOO_MAP,
  isCryptoSymbol,
  normalizeSymbol,
  parseBinance24hr,
  parseGoldApiResponse,
  parseYahooChartResponse,
} from '../services/marketData';

const TROY_OUNCE_TO_GRAMS = 31.1034768;
const POUND_TO_GRAMS = 453.59237;
const CACHE_TTL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 7_000;
const MAX_RETRIES = 2;

interface CacheEntry {
  quote: MarketQuote;
  cachedAt: number;
}

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<MarketQuote>>();
const cooldownUntil = new Map<string, number>();

async function fetchJsonWithRetry(provider: string, url: string): Promise<{ status: number; data: unknown }> {
  const until = cooldownUntil.get(provider);
  if (until && Date.now() < until) {
    throw new Error(`RATE_LIMITED:${provider}`);
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'InvestiQ-Server/1.0',
        },
        signal: controller.signal,
      });

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after'));
        cooldownUntil.set(
          provider,
          Date.now() + (Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 120_000) : 30_000)
        );
        if (attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
          continue;
        }
        return { status: 429, data: null };
      }

      if (res.status >= 500 && attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 300 * Math.pow(2, attempt)));
        continue;
      }

      let data: unknown = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      return { status: res.status, data };
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 300 * Math.pow(2, attempt)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`NETWORK_ERROR:${provider}`);
}

function staleOrUnavailable(symbol: string, reason: string): MarketQuote {
  const cached = cache.get(symbol);
  if (cached && cached.quote.price !== null) {
    return {
      ...cached.quote,
      isStale: true,
      status: 'stale',
      error: reason,
    };
  }
  return {
    symbol,
    price: null,
    change: null,
    currency: 'TRY',
    source: 'Erişilemedi',
    updatedAt: null,
    isDelayed: true,
    isStale: false,
    status: 'unavailable',
    error: reason,
  };
}

async function fetchYahooDirect(yahooSymbol: string, outputSymbol: string): Promise<MarketQuote | null> {
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  for (const host of hosts) {
    try {
      const res = await fetchJsonWithRetry(
        'yahoo',
        `https://${host}/v8/finance/chart/${encodeURIComponent(yahooSymbol)}`
      );
      if (res.status === 200) {
        const parsed = parseYahooChartResponse(res.data);
        if (parsed) {
          return {
            symbol: outputSymbol,
            price: parsed.price,
            change: parsed.change,
            currency: parsed.currency,
            source: 'Yahoo Finance (Gecikmeli)',
            updatedAt: parsed.updatedAt,
            isDelayed: true,
            isStale: false,
            status: 'delayed',
          };
        }
      }
    } catch {
      // try next host
    }
  }
  return null;
}

async function fetchFrankfurterFx(baseCurrency: string, outputSymbol: string): Promise<MarketQuote | null> {
  try {
    const res = await fetchJsonWithRetry(
      'frankfurter',
      `https://api.frankfurter.app/latest?from=${encodeURIComponent(baseCurrency)}&to=TRY`
    );
    if (res.status === 200 && res.data && typeof res.data === 'object') {
      const rates = (res.data as Record<string, unknown>).rates as Record<string, unknown> | undefined;
      const rate = Number(rates?.TRY);
      if (Number.isFinite(rate) && rate > 0) {
        return {
          symbol: outputSymbol,
          price: rate,
          change: null,
          currency: 'TRY',
          source: 'Frankfurter (ECB Günlük Kur)',
          updatedAt: new Date().toISOString(),
          isDelayed: true,
          isStale: false,
          status: 'delayed',
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function resolveServerQuote(symbol: string): Promise<MarketQuote> {
  try {
    if (symbol === 'USDTRY') {
      // 1. Primary: Official FX pair USDTRY=X via Yahoo Finance
      const yf = await fetchYahooDirect('USDTRY=X', 'USDTRY');
      if (yf) {
        return { ...yf, source: 'Yahoo Finance (USD/TRY Gecikmeli)' };
      }
      // 2. Secondary: Frankfurter ECB daily reference FX rate (aligned with client)
      const ff = await fetchFrankfurterFx('USD', 'USDTRY');
      if (ff) return ff;

      // 3. Fallback proxy: Binance USDT/TRY explicitly labeled as approximate
      try {
        const res = await fetchJsonWithRetry('binance', 'https://api.binance.com/api/v3/ticker/24hr?symbol=USDTTRY');
        if (res.status === 200) {
          const parsed = parseBinance24hr(res.data);
          if (parsed) {
            return {
              symbol: 'USDTRY',
              price: parsed.price,
              change: parsed.change,
              currency: 'TRY',
              source: 'Binance (USDT/TRY Yaklaşık)',
              updatedAt: new Date().toISOString(),
              isDelayed: false,
              isStale: false,
              status: 'live',
            };
          }
        }
      } catch {
        // fallback below
      }
      return staleOrUnavailable('USDTRY', 'USD/TRY verisi alınamadı');
    }

    if (FX_YAHOO_MAP[symbol]) {
      const yf = await fetchYahooDirect(FX_YAHOO_MAP[symbol], symbol);
      if (yf) return yf;
      const ff = await fetchFrankfurterFx(symbol.slice(0, 3), symbol);
      if (ff) return ff;
      return staleOrUnavailable(symbol, `${symbol} verisi alınamadı`);
    }

    if (METAL_GOLD_API_MAP[symbol]) {
      const code = METAL_GOLD_API_MAP[symbol];
      const [usdTry, metalRes] = await Promise.all([
        getServerMarketQuote('USDTRY'),
        fetchJsonWithRetry('gold-api', `https://api.gold-api.com/price/${code}`),
      ]);
      if (usdTry.price === null) {
        return staleOrUnavailable(symbol, 'Döviz kuru alınamadı');
      }
      if (metalRes.status === 200) {
        const parsed = parseGoldApiResponse(metalRes.data);
        if (parsed) {
          const fxSuffix = usdTry.source.includes('Yaklaşık') ? 'USDT/TRY Yaklaşık' : 'USD/TRY';
          return {
            symbol,
            price: (parsed.priceUsd * usdTry.price) / TROY_OUNCE_TO_GRAMS,
            change: usdTry.change,
            currency: 'TRY',
            source: `Gold API + ${fxSuffix}`,
            updatedAt: parsed.updatedAt ?? new Date().toISOString(),
            isDelayed: true,
            isStale: usdTry.isStale,
            status: usdTry.isStale ? 'stale' : 'delayed',
          };
        }
      }
      return staleOrUnavailable(symbol, `${code} verisi alınamadı`);
    }

    if (symbol === 'BAKIR_GRAM') {
      const [usdTry, copper] = await Promise.all([
        getServerMarketQuote('USDTRY'),
        fetchYahooDirect('HG=F', 'HG=F'),
      ]);
      if (usdTry.price === null || !copper || copper.price === null) {
        return staleOrUnavailable('BAKIR_GRAM', 'Bakır verisi alınamadı');
      }
      return {
        symbol: 'BAKIR_GRAM',
        price: (copper.price * usdTry.price) / POUND_TO_GRAMS,
        change: copper.change,
        currency: 'TRY',
        source: 'Yahoo Finance (COMEX USD/lb → g/TL Gecikmeli)',
        updatedAt: copper.updatedAt,
        isDelayed: true,
        isStale: usdTry.isStale || copper.isStale,
        status: usdTry.isStale || copper.isStale ? 'stale' : 'delayed',
      };
    }

    if (isCryptoSymbol(symbol)) {
      const pair = symbol.endsWith('TRY') || symbol.endsWith('USDT') ? symbol : `${symbol}TRY`;
      const res = await fetchJsonWithRetry(
        'binance',
        `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(pair)}`
      );
      if (res.status === 200) {
        const parsed = parseBinance24hr(res.data);
        if (parsed) {
          if (pair.endsWith('USDT')) {
            const usdTry = await getServerMarketQuote('USDTRY');
            if (usdTry.price !== null) {
              return {
                symbol,
                price: parsed.price * usdTry.price,
                change: parsed.change,
                currency: 'TRY',
                source: 'Binance',
                updatedAt: new Date().toISOString(),
                isDelayed: false,
                isStale: usdTry.isStale,
                status: usdTry.isStale ? 'stale' : 'live',
              };
            }
          }
          return {
            symbol,
            price: parsed.price,
            change: parsed.change,
            currency: 'TRY',
            source: 'Binance',
            updatedAt: new Date().toISOString(),
            isDelayed: false,
            isStale: false,
            status: 'live',
          };
        }
      }
      return staleOrUnavailable(symbol, 'Kripto verisi alınamadı');
    }

    const yf = await fetchYahooDirect(symbol, symbol);
    return yf ?? staleOrUnavailable(symbol, 'Piyasa verisi alınamadı');
  } catch (err) {
    const msg = err instanceof Error && err.message.startsWith('RATE_LIMITED')
      ? 'Sağlayıcı hız limitine ulaşıldı'
      : 'Piyasa verisi alınamadı';
    return staleOrUnavailable(symbol, msg);
  }
}

export async function getServerMarketQuote(rawSymbol: string): Promise<MarketQuote> {
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) return staleOrUnavailable('', 'Geçersiz sembol');

  const cached = cache.get(symbol);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS && cached.quote.price !== null) {
    return cached.quote;
  }

  const existing = inFlight.get(symbol);
  if (existing) return existing;

  const promise = resolveServerQuote(symbol)
    .then((quote) => {
      if (quote.price !== null && !quote.isStale) {
        cache.set(symbol, { quote, cachedAt: Date.now() });
      }
      return quote;
    })
    .finally(() => {
      if (inFlight.get(symbol) === promise) {
        inFlight.delete(symbol);
      }
    });

  inFlight.set(symbol, promise);
  return promise;
}

export async function getServerMarketQuotes(rawSymbols: string[], concurrency = 5): Promise<MarketQuote[]> {
  const unique = [...new Set(rawSymbols.map((s) => normalizeSymbol(s)).filter(Boolean))];
  const results: MarketQuote[] = new Array(unique.length);
  let idx = 0;

  const worker = async () => {
    while (idx < unique.length) {
      const current = idx++;
      results[current] = await getServerMarketQuote(unique[current]);
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, unique.length) }, () => worker()));
  return results;
}
