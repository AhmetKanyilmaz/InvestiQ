import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { MarketQuote } from '../types';

export interface HttpResponse {
  status: number;
  data: unknown;
  headers?: Record<string, string>;
}

export type HttpFetcher = (
  url: string,
  options?: { signal?: AbortSignal; timeoutMs?: number; headers?: Record<string, string> }
) => Promise<HttpResponse>;

export interface MarketServiceConfig {
  fetcher?: HttpFetcher;
  getApiBaseUrl?: () => string;
  isCloudMode?: () => boolean;
  isNativePlatform?: () => boolean;
  cacheTtlMs?: number;
  timeoutMs?: number;
  maxRetries?: number;
  maxConcurrency?: number;
  storageKey?: string;
}

const TROY_OUNCE_TO_GRAMS = 31.1034768;
const POUND_TO_GRAMS = 453.59237;

export const METAL_GOLD_API_MAP: Record<string, string> = {
  ALTIN_GRAM: 'XAU',
  GUMUS_GRAM: 'XAG',
  PLATIN_GRAM: 'XPT',
  PALADYUM_GRAM: 'XPD',
};

export const FX_YAHOO_MAP: Record<string, string> = {
  USDTRY: 'USDTRY=X',
  EURTRY: 'EURTRY=X',
  GBPTRY: 'GBPTRY=X',
};

export const KNOWN_CRYPTO_BASES = new Set([
  'BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'AVAX', 'DOGE', 'ADA', 'TRX', 'DOT', 'LINK', 'MATIC', 'ARB', 'OP', 'USDT', 'USDC'
]);

export function normalizeSymbol(rawSymbol: string, assetType?: string): string {
  const clean = rawSymbol.trim().toUpperCase();
  if (!clean) return '';
  if (clean === 'XU100') return 'XU100.IS';
  if (METAL_GOLD_API_MAP[clean] || clean === 'BAKIR_GRAM' || FX_YAHOO_MAP[clean]) {
    return clean;
  }
  if (assetType === 'CRYPTO' || clean.endsWith('USDT') || clean.endsWith('TRY') && KNOWN_CRYPTO_BASES.has(clean.slice(0, -3))) {
    if (clean.endsWith('TRY') || clean.endsWith('USDT')) return clean;
    return `${clean}TRY`;
  }
  if (KNOWN_CRYPTO_BASES.has(clean)) {
    return `${clean}TRY`;
  }
  if (assetType === 'FX_GOLD' || assetType === 'FUND') {
    return clean;
  }
  if (clean.endsWith('.IS') || clean.includes('=') || clean.includes('-')) {
    return clean;
  }
  return `${clean}.IS`;
}

export function isCryptoSymbol(symbol: string): boolean {
  const s = symbol.toUpperCase();
  if (s === 'USDTRY' || s === 'EURTRY' || s === 'GBPTRY') return false;
  if (s.endsWith('TRY') && KNOWN_CRYPTO_BASES.has(s.slice(0, -3))) return true;
  if (s.endsWith('USDT') && KNOWN_CRYPTO_BASES.has(s.slice(0, -4))) return true;
  return KNOWN_CRYPTO_BASES.has(s);
}

// --- Runtime Schema Validators ---

export function parseBinance24hr(data: unknown): { price: number; change: number } | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  const price = Number(obj.lastPrice ?? obj.price);
  const changeRaw = obj.priceChangePercent !== undefined ? Number(obj.priceChangePercent) : 0;
  if (!Number.isFinite(price) || price <= 0) return null;
  const change = Number.isFinite(changeRaw) ? changeRaw : 0;
  return { price, change };
}

export function parseGoldApiResponse(data: unknown): { priceUsd: number; updatedAt: string | null } | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  const priceUsd = Number(obj.price);
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return null;
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : null;
  return { priceUsd, updatedAt };
}

export function parseYahooChartResponse(data: unknown): { price: number; change: number; currency: string; updatedAt: string | null } | null {
  if (!data || typeof data !== 'object') return null;
  const chart = (data as Record<string, unknown>).chart as Record<string, unknown> | undefined;
  const result = Array.isArray(chart?.result) ? (chart.result[0] as Record<string, unknown> | undefined) : undefined;
  const meta = result?.meta as Record<string, unknown> | undefined;
  if (!meta) return null;

  const price = Number(meta.regularMarketPrice);
  if (!Number.isFinite(price) || price <= 0) return null;

  const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose);
  let change = 0;
  if (Number.isFinite(prevClose) && prevClose > 0) {
    change = ((price - prevClose) / prevClose) * 100;
  }

  const marketTime = Number(meta.regularMarketTime);
  const updatedAt = Number.isFinite(marketTime) && marketTime > 0
    ? new Date(marketTime * 1000).toISOString()
    : new Date().toISOString();

  const currency = typeof meta.currency === 'string' ? meta.currency : 'TRY';
  return { price, change, currency, updatedAt };
}

export function parseServerMarketResponse(data: unknown): MarketQuote | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  if (typeof obj.symbol !== 'string') return null;
  const price = obj.price === null || obj.price === undefined ? null : Number(obj.price);
  if (price !== null && (!Number.isFinite(price) || price <= 0)) return null;
  const change = obj.change === null || obj.change === undefined ? null : Number(obj.change);
  return {
    symbol: obj.symbol,
    price,
    change: change !== null && Number.isFinite(change) ? change : null,
    currency: typeof obj.currency === 'string' ? obj.currency : 'TRY',
    source: typeof obj.source === 'string' ? obj.source : 'Sunucu',
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    isDelayed: Boolean(obj.isDelayed),
    isStale: Boolean(obj.isStale),
    status: (obj.status as MarketQuote['status']) || (price !== null ? 'delayed' : 'unavailable'),
    error: typeof obj.error === 'string' ? obj.error : undefined,
  };
}

// --- Default HTTP Fetcher ---

async function defaultHttpFetcher(
  url: string,
  options?: { signal?: AbortSignal; timeoutMs?: number; headers?: Record<string, string> }
): Promise<HttpResponse> {
  const timeoutMs = options?.timeoutMs ?? 8000;
  const isNative = Capacitor.isNativePlatform();

  // On Android/iOS native Capacitor, use CapacitorHttp for external URLs to avoid WebView CORS blocks
  if (isNative && /^https?:\/\//i.test(url)) {
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const response = await CapacitorHttp.get({
      url,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'InvestiQ/1.0',
        ...(options?.headers || {}),
      },
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });
    let parsedData = response.data;
    if (typeof parsedData === 'string') {
      try {
        parsedData = JSON.parse(parsedData);
      } catch {
        // leave as string; validator will reject if invalid
      }
    }
    return {
      status: response.status,
      data: parsedData,
      headers: response.headers as Record<string, string>,
    };
  }

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  options?.signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...(options?.headers || {}),
      },
      signal: controller.signal,
    });
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    const headers: Record<string, string> = {};
    const retryAfter = res.headers.get('retry-after');
    if (retryAfter) headers['retry-after'] = retryAfter;
    return { status: res.status, data, headers };
  } finally {
    clearTimeout(timer);
    options?.signal?.removeEventListener('abort', onAbort);
  }
}

interface CacheEntry {
  quote: MarketQuote;
  cachedAt: number;
}

export class MarketDataService {
  private readonly fetcher: HttpFetcher;
  private readonly getApiBaseUrl: () => string;
  private readonly isCloudMode: () => boolean;
  private readonly isNativePlatform: () => boolean;
  private readonly cacheTtlMs: number;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly maxConcurrency: number;
  private readonly storageKey: string;

  private memoryCache = new Map<string, CacheEntry>();
  private inFlight = new Map<string, Promise<MarketQuote>>();
  private providerCooldownUntil = new Map<string, number>();

  constructor(config: MarketServiceConfig = {}) {
    this.fetcher = config.fetcher ?? defaultHttpFetcher;
    this.getApiBaseUrl = config.getApiBaseUrl ?? (() => '');
    this.isCloudMode = config.isCloudMode ?? (() => false);
    this.isNativePlatform = config.isNativePlatform ?? (() => Capacitor.isNativePlatform());
    this.cacheTtlMs = config.cacheTtlMs ?? 60_000;
    this.timeoutMs = config.timeoutMs ?? 8_000;
    this.maxRetries = config.maxRetries ?? 2;
    this.maxConcurrency = config.maxConcurrency ?? 5;
    this.storageKey = config.storageKey ?? 'investiq_quote_cache_v1';
    this.hydrateFromStorage();
  }

  private hydrateFromStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
      if (!parsed || typeof parsed !== 'object') return;
      for (const [sym, entry] of Object.entries(parsed)) {
        if (entry && entry.quote && typeof entry.cachedAt === 'number' && entry.quote.price !== null) {
          this.memoryCache.set(sym, entry);
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  private persistToStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const obj: Record<string, CacheEntry> = {};
      for (const [sym, entry] of this.memoryCache.entries()) {
        if (entry.quote.price !== null) {
          obj[sym] = entry;
        }
      }
      localStorage.setItem(this.storageKey, JSON.stringify(obj));
    } catch {
      // Ignore storage quota errors
    }
  }

  public clearCache(): void {
    this.memoryCache.clear();
    this.providerCooldownUntil.clear();
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(this.storageKey);
      } catch {
        // ignore
      }
    }
  }

  public getCachedQuote(rawSymbol: string): MarketQuote | null {
    const symbol = normalizeSymbol(rawSymbol);
    const entry = this.memoryCache.get(symbol);
    if (!entry) return null;
    const isFresh = Date.now() - entry.cachedAt < this.cacheTtlMs;
    return {
      ...entry.quote,
      isStale: !isFresh || entry.quote.isStale,
      status: !isFresh ? 'stale' : entry.quote.status,
    };
  }

  private isProviderCoolingDown(provider: string): boolean {
    const until = this.providerCooldownUntil.get(provider);
    if (!until) return false;
    if (Date.now() >= until) {
      this.providerCooldownUntil.delete(provider);
      return false;
    }
    return true;
  }

  private markRateLimited(provider: string, retryAfterHeader?: string): void {
    const retrySec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
    const cooldownMs = Number.isFinite(retrySec) && retrySec > 0
      ? Math.min(retrySec * 1000, 120_000)
      : 30_000;
    this.providerCooldownUntil.set(provider, Date.now() + cooldownMs);
  }

  private async fetchWithRetry(
    provider: string,
    url: string,
    signal?: AbortSignal
  ): Promise<HttpResponse> {
    if (this.isProviderCoolingDown(provider)) {
      throw new Error(`RATE_LIMITED:${provider}`);
    }

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      try {
        const res = await this.fetcher(url, { signal, timeoutMs: this.timeoutMs });

        if (res.status === 429) {
          this.markRateLimited(provider, res.headers?.['retry-after']);
          if (attempt < this.maxRetries) {
            await this.sleep(Math.min(500 * Math.pow(2, attempt), 2500), signal);
            continue;
          }
          throw new Error(`RATE_LIMITED:${provider}`);
        }

        if (res.status >= 500 && attempt < this.maxRetries) {
          await this.sleep(300 * Math.pow(2, attempt), signal);
          continue;
        }

        return res;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          throw err;
        }
        lastError = err;
        if (attempt < this.maxRetries) {
          await this.sleep(300 * Math.pow(2, attempt), signal);
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error(`NETWORK_ERROR:${provider}`);
  }

  private sleep(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  private buildStaleOrUnavailable(symbol: string, reason: string): MarketQuote {
    const cached = this.memoryCache.get(symbol);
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

  public async getQuote(
    rawSymbol: string,
    options?: { forceRefresh?: boolean; signal?: AbortSignal; assetType?: string }
  ): Promise<MarketQuote> {
    const symbol = normalizeSymbol(rawSymbol, options?.assetType);
    if (!symbol) {
      return this.buildStaleOrUnavailable('', 'Geçersiz sembol');
    }

    // 1. Fresh cache check
    if (!options?.forceRefresh) {
      const cached = this.memoryCache.get(symbol);
      if (cached && Date.now() - cached.cachedAt < this.cacheTtlMs && cached.quote.price !== null) {
        return cached.quote;
      }
    }

    // 2. Request deduplication (when no custom abort signal or shared key)
    const existing = this.inFlight.get(symbol);
    if (existing && !options?.signal) {
      return existing;
    }

    const promise = this.resolveQuote(symbol, options?.signal)
      .then((quote) => {
        if (quote.price !== null && !quote.isStale) {
          this.memoryCache.set(symbol, { quote, cachedAt: Date.now() });
          this.persistToStorage();
        }
        return quote;
      })
      .finally(() => {
        if (this.inFlight.get(symbol) === promise) {
          this.inFlight.delete(symbol);
        }
      });

    if (!options?.signal) {
      this.inFlight.set(symbol, promise);
    }

    return promise;
  }

  public async getQuotes(
    rawSymbols: string[],
    options?: { forceRefresh?: boolean; signal?: AbortSignal }
  ): Promise<Record<string, MarketQuote>> {
    const uniqueSymbols = [...new Set(rawSymbols.map((s) => normalizeSymbol(s)).filter(Boolean))];
    const results: Record<string, MarketQuote> = {};
    if (uniqueSymbols.length === 0) return results;

    let cursor = 0;
    const workerCount = Math.min(this.maxConcurrency, uniqueSymbols.length);

    const worker = async () => {
      while (cursor < uniqueSymbols.length) {
        if (options?.signal?.aborted) return;
        const sym = uniqueSymbols[cursor++];
        try {
          results[sym] = await this.getQuote(sym, options);
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') return;
          results[sym] = this.buildStaleOrUnavailable(sym, 'Veri alınamadı');
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    return results;
  }

  private async resolveQuote(symbol: string, signal?: AbortSignal): Promise<MarketQuote> {
    try {
      // A. USD/TRY
      if (symbol === 'USDTRY') {
        return await this.fetchUsdTry(signal);
      }

      // B. Other FX (EURTRY, GBPTRY)
      if (FX_YAHOO_MAP[symbol]) {
        return await this.fetchFxQuote(symbol, signal);
      }

      // C. Precious Metals via Gold API + USDTRY
      if (METAL_GOLD_API_MAP[symbol]) {
        return await this.fetchMetalGramQuote(symbol, METAL_GOLD_API_MAP[symbol], signal);
      }

      // D. Copper (Gold API does not support XCU; use Yahoo Finance HG=F)
      if (symbol === 'BAKIR_GRAM') {
        return await this.fetchCopperGramQuote(signal);
      }

      // E. Crypto via Binance
      if (isCryptoSymbol(symbol)) {
        return await this.fetchCryptoQuote(symbol, signal);
      }

      // F. BIST Stocks & Indices (Yahoo Finance via native HTTP or server proxy)
      return await this.fetchEquityQuote(symbol, signal);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        throw err;
      }
      const message = err instanceof Error && err.message.startsWith('RATE_LIMITED')
        ? 'Sağlayıcı hız limitine ulaşıldı'
        : 'Piyasa verisi şu an alınamıyor';
      return this.buildStaleOrUnavailable(symbol, message);
    }
  }

  private async fetchUsdTry(signal?: AbortSignal): Promise<MarketQuote> {
    // 1. Primary: Official FX pair USDTRY=X via Yahoo Finance (native or server proxy)
    const yahooFx = await this.fetchYahooOrServer('USDTRY=X', 'USDTRY', signal);
    if (yahooFx) {
      return {
        ...yahooFx,
        source: 'Yahoo Finance (USD/TRY Gecikmeli)',
      };
    }

    // 2. Secondary: Frankfurter ECB daily reference FX rate
    try {
      const ffRes = await this.fetchWithRetry(
        'frankfurter',
        'https://api.frankfurter.app/latest?from=USD&to=TRY',
        signal
      );
      if (ffRes.status === 200 && ffRes.data && typeof ffRes.data === 'object') {
        const rates = (ffRes.data as Record<string, unknown>).rates as Record<string, unknown> | undefined;
        const rate = Number(rates?.TRY);
        if (Number.isFinite(rate) && rate > 0) {
          return {
            symbol: 'USDTRY',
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
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
    }

    // 3. Fallback proxy: Binance USDT/TRY — explicitly labeled as approximate (not official USD/TRY FX)
    try {
      const res = await this.fetchWithRetry(
        'binance',
        'https://api.binance.com/api/v3/ticker/24hr?symbol=USDTTRY',
        signal
      );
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
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
    }

    return this.buildStaleOrUnavailable('USDTRY', 'USD/TRY verisi alınamadı');
  }

  private async fetchFxQuote(symbol: string, signal?: AbortSignal): Promise<MarketQuote> {
    const yahooSymbol = FX_YAHOO_MAP[symbol];
    const quote = await this.fetchYahooOrServer(yahooSymbol, symbol, signal);
    if (quote) return quote;

    // Fallback: Frankfurter (ECB daily reference rate, free & no key)
    const baseCurrency = symbol.slice(0, 3);
    try {
      const res = await this.fetchWithRetry(
        'frankfurter',
        `https://api.frankfurter.app/latest?from=${baseCurrency}&to=TRY`,
        signal
      );
      if (res.status === 200 && res.data && typeof res.data === 'object') {
        const rates = (res.data as Record<string, unknown>).rates as Record<string, unknown> | undefined;
        const rate = Number(rates?.TRY);
        if (Number.isFinite(rate) && rate > 0) {
          return {
            symbol,
            price: rate,
            change: null,
            currency: 'TRY',
            source: 'Frankfurter (ECB Günlük)',
            updatedAt: new Date().toISOString(),
            isDelayed: true,
            isStale: false,
            status: 'delayed',
          };
        }
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
    }

    return this.buildStaleOrUnavailable(symbol, `${symbol} kuru alınamadı`);
  }

  private async fetchMetalGramQuote(
    symbol: string,
    metalCode: string,
    signal?: AbortSignal
  ): Promise<MarketQuote> {
    // Reuse deduplicated USDTRY quote!
    const [usdTryQuote, metalRes] = await Promise.all([
      this.getQuote('USDTRY', { signal }),
      this.fetchWithRetry('gold-api', `https://api.gold-api.com/price/${metalCode}`, signal),
    ]);

    if (usdTryQuote.price === null) {
      return this.buildStaleOrUnavailable(symbol, 'Döviz kuru alınamadığı için gram fiyat hesaplanamadı');
    }

    if (metalRes.status === 200) {
      const parsed = parseGoldApiResponse(metalRes.data);
      if (parsed) {
        const gramTry = (parsed.priceUsd * usdTryQuote.price) / TROY_OUNCE_TO_GRAMS;
        const fxSuffix = usdTryQuote.source.includes('Yaklaşık') ? 'USDT/TRY Yaklaşık' : 'USD/TRY';
        return {
          symbol,
          price: gramTry,
          change: usdTryQuote.change,
          currency: 'TRY',
          source: `Gold API + ${fxSuffix}`,
          updatedAt: parsed.updatedAt ?? new Date().toISOString(),
          isDelayed: true,
          isStale: usdTryQuote.isStale,
          status: usdTryQuote.isStale ? 'stale' : 'delayed',
        };
      }
    }

    return this.buildStaleOrUnavailable(symbol, `${metalCode} emtia verisi alınamadı`);
  }

  private async fetchCopperGramQuote(signal?: AbortSignal): Promise<MarketQuote> {
    const [usdTryQuote, copperQuote] = await Promise.all([
      this.getQuote('USDTRY', { signal }),
      this.fetchYahooOrServer('HG=F', 'HG=F', signal),
    ]);

    if (usdTryQuote.price === null || !copperQuote || copperQuote.price === null) {
      return this.buildStaleOrUnavailable('BAKIR_GRAM', 'Bakır emtia verisi şu an erişilemiyor');
    }

    // COMEX HG=F is quoted in USD per pound (1 lb = 453.59237 g)
    const gramTry = (copperQuote.price * usdTryQuote.price) / POUND_TO_GRAMS;
    return {
      symbol: 'BAKIR_GRAM',
      price: gramTry,
      change: copperQuote.change,
      currency: 'TRY',
      source: 'Yahoo Finance (COMEX USD/lb → g/TL Gecikmeli)',
      updatedAt: copperQuote.updatedAt,
      isDelayed: true,
      isStale: usdTryQuote.isStale || copperQuote.isStale,
      status: usdTryQuote.isStale || copperQuote.isStale ? 'stale' : 'delayed',
    };
  }

  private async fetchCryptoQuote(symbol: string, signal?: AbortSignal): Promise<MarketQuote> {
    const pair = symbol.endsWith('TRY') || symbol.endsWith('USDT') ? symbol : `${symbol}TRY`;

    const res = await this.fetchWithRetry(
      'binance',
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(pair)}`,
      signal
    );

    if (res.status === 200) {
      const parsed = parseBinance24hr(res.data);
      if (parsed) {
        if (pair.endsWith('USDT')) {
          const usdTry = await this.getQuote('USDTRY', { signal });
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

    return this.buildStaleOrUnavailable(symbol, 'Kripto verisi alınamadı');
  }

  private async fetchEquityQuote(symbol: string, signal?: AbortSignal): Promise<MarketQuote> {
    const quote = await this.fetchYahooOrServer(symbol, symbol, signal);
    if (quote) return quote;
    return this.buildStaleOrUnavailable(symbol, 'Borsa verisi alınamadı');
  }

  private async fetchYahooOrServer(
    yahooSymbol: string,
    outputSymbol: string,
    signal?: AbortSignal
  ): Promise<MarketQuote | null> {
    // On Native Capacitor (Android/iOS), query Yahoo Finance directly via native HTTP (no CORS restriction)
    if (this.isNativePlatform()) {
      const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
      for (const host of hosts) {
        try {
          const res = await this.fetchWithRetry(
            'yahoo',
            `https://${host}/v8/finance/chart/${encodeURIComponent(yahooSymbol)}`,
            signal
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
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') throw err;
        }
      }
    }

    // On Web or when Cloud server URL is configured, use backend proxy
    const baseUrl = this.getApiBaseUrl();
    const canUseProxy = this.isCloudMode() || Boolean(baseUrl) || (!this.isNativePlatform() && typeof window !== 'undefined' && window.location.protocol.startsWith('http'));
    if (canUseProxy) {
      const url = `${baseUrl}/api/market/${encodeURIComponent(yahooSymbol)}`;
      try {
        const res = await this.fetchWithRetry('backend-market', url, signal);
        if (res.status === 200) {
          const parsed = parseServerMarketResponse(res.data);
          if (parsed && parsed.price !== null) {
            return { ...parsed, symbol: outputSymbol };
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
      }
    }

    return null;
  }
}
