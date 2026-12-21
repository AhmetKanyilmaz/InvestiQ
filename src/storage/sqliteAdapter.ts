import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { Asset, Budget, Expense, Income, MarketData, Profile, Subscription } from '../types';
import { normalizeSymbol } from '../services/marketData';
import type { LocalStorageAdapter } from './types';
import { readLegacyLocalStorageSnapshot } from './webStorageAdapter';
import { migrateSnapshotToSqlite, SQLITE_SCHEMA_SQL, type SqlExecutor } from './migration';

const DB_NAME = 'investiq_local';

export class SqliteStorageAdapter implements LocalStorageAdapter {
  public readonly engine = 'sqlite' as const;
  private sqlite = new SQLiteConnection(CapacitorSQLite);
  private db: SQLiteDBConnection | null = null;
  private initPromise: Promise<void> | null = null;

  public async init(): Promise<void> {
    if (this.db) return;
    if (!this.initPromise) {
      this.initPromise = this.openAndMigrate().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async openAndMigrate(): Promise<void> {
    const ret = await this.sqlite.checkConnectionsConsistency();
    const isConn = (await this.sqlite.isConnection(DB_NAME, false)).result;
    this.db =
      ret.result && isConn
        ? await this.sqlite.retrieveConnection(DB_NAME, false)
        : await this.sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);

    await this.db.open();
    await this.db.execute(SQLITE_SCHEMA_SQL, false);

    const executor = this.getExecutor();
    const snapshot = readLegacyLocalStorageSnapshot();
    const migration = await migrateSnapshotToSqlite(executor, snapshot);
    if (migration.error) {
      throw new Error(`SQLite migration failed: ${migration.error}`);
    }

    // Seed defaults if empty
    const profiles = await this.getProfilesRaw();
    if (profiles.length === 0) {
      await this.db.run('INSERT INTO profiles (name, is_main) VALUES (?, 1)', ['Benim Portföyüm']);
    }

    const watchlist = await this.getWatchlistSymbolsRaw();
    if (watchlist.length === 0) {
      const defaults = ['XU100.IS', 'THYAO.IS', 'EREGL.IS', 'ASELS.IS', 'TUPRS.IS'];
      const now = new Date().toISOString();
      for (const sym of defaults) {
        await this.db.run('INSERT OR IGNORE INTO watchlist (symbol, created_at) VALUES (?, ?)', [sym, now]);
      }
    }
  }

  private getExecutor(): SqlExecutor {
    const db = this.db!;
    return {
      execute: async (sql: string) => {
        await db.execute(sql, false);
      },
      run: async (sql: string, values: unknown[] = []) => {
        const res = await db.run(sql, values, false);
        return { changes: res.changes?.changes, lastId: res.changes?.lastId };
      },
      query: async <T = Record<string, unknown>>(sql: string, values: unknown[] = []) => {
        const res = await db.query(sql, values);
        return (res.values ?? []) as T[];
      },
    };
  }

  private async getProfilesRaw(): Promise<Profile[]> {
    const res = await this.db!.query('SELECT id, name, is_main FROM profiles ORDER BY is_main DESC, id ASC');
    return (res.values ?? []).map((r: any) => ({
      id: Number(r.id),
      name: String(r.name),
      is_main: Boolean(r.is_main),
    }));
  }

  private async getWatchlistSymbolsRaw(): Promise<string[]> {
    const res = await this.db!.query('SELECT symbol FROM watchlist ORDER BY id ASC');
    return (res.values ?? []).map((r: any) => String(r.symbol));
  }

  public async getProfiles(): Promise<Profile[]> {
    await this.init();
    return this.getProfilesRaw();
  }

  public async addProfile(name: string): Promise<Profile> {
    await this.init();
    const res = await this.db!.run('INSERT INTO profiles (name, is_main) VALUES (?, 0)', [name]);
    return { id: Number(res.changes?.lastId ?? Date.now()), name, is_main: false };
  }

  public async deleteProfile(id: number): Promise<void> {
    await this.init();
    await this.db!.run('DELETE FROM profiles WHERE id = ? AND is_main = 0', [id]);
  }

  public async getAssets(): Promise<Asset[]> {
    await this.init();
    const res = await this.db!.query('SELECT * FROM assets ORDER BY created_at DESC');
    return (res.values ?? []) as Asset[];
  }

  public async addAsset(asset: Omit<Asset, 'id' | 'created_at'>): Promise<Asset> {
    await this.init();
    const symbol = normalizeSymbol(asset.symbol, asset.type);
    const createdAt = new Date().toISOString();
    const res = await this.db!.run(
      'INSERT INTO assets (profile_id, symbol, type, quantity, average_cost, ipo_days, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [asset.profile_id, symbol, asset.type, asset.quantity, asset.average_cost, asset.ipo_days || 0, createdAt]
    );
    return {
      ...asset,
      symbol,
      id: Number(res.changes?.lastId ?? Date.now()),
      created_at: createdAt,
    };
  }

  public async deleteAsset(id: number): Promise<void> {
    await this.init();
    await this.db!.run('DELETE FROM assets WHERE id = ?', [id]);
  }

  public async getExpenses(): Promise<Expense[]> {
    await this.init();
    const res = await this.db!.query('SELECT * FROM expenses ORDER BY created_at DESC');
    return (res.values ?? []) as Expense[];
  }

  public async addExpense(expense: Omit<Expense, 'id' | 'created_at'>): Promise<Expense> {
    await this.init();
    const createdAt = new Date().toISOString();
    const res = await this.db!.run(
      'INSERT INTO expenses (amount, description, category, created_at) VALUES (?, ?, ?, ?)',
      [expense.amount, expense.description, expense.category, createdAt]
    );
    return { ...expense, id: Number(res.changes?.lastId ?? Date.now()), created_at: createdAt };
  }

  public async deleteExpense(id: number): Promise<void> {
    await this.init();
    await this.db!.run('DELETE FROM expenses WHERE id = ?', [id]);
  }

  public async getIncomes(): Promise<Income[]> {
    await this.init();
    const res = await this.db!.query('SELECT * FROM incomes ORDER BY created_at DESC');
    return (res.values ?? []) as Income[];
  }

  public async addIncome(income: Omit<Income, 'id' | 'created_at'>): Promise<Income> {
    await this.init();
    const createdAt = new Date().toISOString();
    const res = await this.db!.run(
      'INSERT INTO incomes (amount, description, category, created_at) VALUES (?, ?, ?, ?)',
      [income.amount, income.description, income.category, createdAt]
    );
    return { ...income, id: Number(res.changes?.lastId ?? Date.now()), created_at: createdAt };
  }

  public async deleteIncome(id: number): Promise<void> {
    await this.init();
    await this.db!.run('DELETE FROM incomes WHERE id = ?', [id]);
  }

  public async getBudgets(): Promise<Budget[]> {
    await this.init();
    const res = await this.db!.query('SELECT * FROM budgets ORDER BY id ASC');
    return (res.values ?? []) as Budget[];
  }

  public async addBudget(budget: { category: string; limit_amount: number }): Promise<Budget> {
    await this.init();
    const existing = await this.db!.query('SELECT id, created_at FROM budgets WHERE category = ?', [budget.category]);
    if (existing.values && existing.values.length > 0) {
      const row = existing.values[0] as any;
      await this.db!.run('UPDATE budgets SET limit_amount = ? WHERE id = ?', [budget.limit_amount, row.id]);
      return { id: Number(row.id), category: budget.category, limit_amount: budget.limit_amount, created_at: row.created_at };
    }
    const createdAt = new Date().toISOString();
    const res = await this.db!.run('INSERT INTO budgets (category, limit_amount, created_at) VALUES (?, ?, ?)', [
      budget.category,
      budget.limit_amount,
      createdAt,
    ]);
    return {
      id: Number(res.changes?.lastId ?? Date.now()),
      category: budget.category,
      limit_amount: budget.limit_amount,
      created_at: createdAt,
    };
  }

  public async deleteBudget(id: number): Promise<void> {
    await this.init();
    await this.db!.run('DELETE FROM budgets WHERE id = ?', [id]);
  }

  public async getSubscriptions(): Promise<Subscription[]> {
    await this.init();
    const res = await this.db!.query('SELECT * FROM subscriptions ORDER BY created_at DESC');
    return (res.values ?? []).map((r: any) => ({
      ...r,
      id: Number(r.id),
      amount: Number(r.amount),
      billing_day: Number(r.billing_day),
      is_active: Boolean(r.is_active),
    }));
  }

  public async addSubscription(
    sub: Omit<Subscription, 'id' | 'created_at' | 'last_processed_date' | 'is_active'>
  ): Promise<Subscription> {
    await this.init();
    const createdAt = new Date().toISOString();
    const res = await this.db!.run(
      'INSERT INTO subscriptions (name, amount, category, billing_day, last_processed_date, is_active, created_at) VALUES (?, ?, ?, ?, NULL, 1, ?)',
      [sub.name, sub.amount, sub.category, sub.billing_day, createdAt]
    );
    return {
      ...sub,
      id: Number(res.changes?.lastId ?? Date.now()),
      is_active: true,
      last_processed_date: null,
      created_at: createdAt,
    };
  }

  public async deleteSubscription(id: number): Promise<void> {
    await this.init();
    await this.db!.run('DELETE FROM subscriptions WHERE id = ?', [id]);
  }

  public async processSubscriptions(): Promise<{ processedCount: number; notifications: string[] }> {
    await this.init();
    const subs = await this.getSubscriptions();
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

    let processedCount = 0;
    const notifications: string[] = [];

    for (const sub of subs) {
      if (!sub.is_active) continue;
      const targetDay = Math.min(sub.billing_day, daysInMonth);
      const isDue = now.getDate() >= targetDay;
      const alreadyProcessed = sub.last_processed_date === currentMonthStr;

      if (isDue && !alreadyProcessed) {
        await this.db!.run(
          'INSERT INTO expenses (amount, description, category, created_at) VALUES (?, ?, ?, ?)',
          [sub.amount, `${sub.name} (Otomatik Abonelik)`, 'Abonelik', now.toISOString()]
        );
        await this.db!.run('UPDATE subscriptions SET last_processed_date = ? WHERE id = ?', [
          currentMonthStr,
          sub.id,
        ]);
        processedCount++;
        notifications.push(`${sub.name} abonelik ödemesi (₺${sub.amount}) otomatik olarak harcamalara eklendi.`);
      } else if (!isDue && !alreadyProcessed && targetDay - now.getDate() <= 3) {
        notifications.push(
          `${sub.name} aboneliğinizin ödeme günü yaklaşıyor (Kalan: ${targetDay - now.getDate()} gün).`
        );
      }
    }

    return { processedCount, notifications };
  }

  public async getWatchlistSymbols(): Promise<string[]> {
    await this.init();
    return this.getWatchlistSymbolsRaw();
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
    if (symbol) {
      await this.db!.run('INSERT OR IGNORE INTO watchlist (symbol, created_at) VALUES (?, ?)', [
        symbol,
        new Date().toISOString(),
      ]);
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
    await this.db!.run('DELETE FROM watchlist WHERE symbol = ?', [symbol]);
  }
}
