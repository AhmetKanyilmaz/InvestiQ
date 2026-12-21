import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import { WebStorageAdapter } from '../src/storage/webStorageAdapter';
import { migrateSnapshotToSqlite, SQLITE_SCHEMA_SQL, type SqlExecutor } from '../src/storage/migration';
import type { LocalDataSnapshot } from '../src/storage/types';

function createMemoryLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

function createBetterSqliteExecutor(db: Database.Database): SqlExecutor {
  return {
    execute: async (sql: string) => {
      db.exec(sql);
    },
    run: async (sql: string, values: unknown[] = []) => {
      const res = db.prepare(sql).run(...values);
      return { changes: res.changes, lastId: Number(res.lastInsertRowid) };
    },
    query: async <T = Record<string, unknown>>(sql: string, values: unknown[] = []) => {
      return db.prepare(sql).all(...values) as T[];
    },
  };
}

describe('Offline Storage & Lossless SQLite Migration', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = createMemoryLocalStorage();
  });

  it('supports full offline portfolio, income, expense, budget, subscription, and watchlist operations', async () => {
    const adapter = new WebStorageAdapter();
    await adapter.init();

    const profiles = await adapter.getProfiles();
    expect(profiles).toHaveLength(1);
    expect(profiles[0].is_main).toBe(true);

    const p2 = await adapter.addProfile('Aile');
    expect((await adapter.getProfiles())).toHaveLength(2);

    const asset = await adapter.addAsset({
      profile_id: p2.id,
      symbol: 'thyao',
      type: 'STOCK',
      quantity: 15,
      average_cost: 310,
      ipo_days: 0,
    });
    expect(asset.symbol).toBe('THYAO.IS');

    await adapter.addIncome({ amount: 45000, description: 'Maaş', category: 'Maaş' });
    await adapter.addExpense({ amount: 1200, description: 'Market', category: 'Market & Gıda' });
    await adapter.addBudget({ category: 'Market & Gıda', limit_amount: 5000 });
    await adapter.addSubscription({ name: 'Netflix', amount: 200, category: 'Abonelik', billing_day: 1 });

    const processed = await adapter.processSubscriptions();
    expect(processed.processedCount).toBe(1);
    expect((await adapter.getExpenses())).toHaveLength(2);

    // Deleting profile cascades its assets
    await adapter.deleteProfile(p2.id);
    expect((await adapter.getAssets())).toHaveLength(0);
    expect((await adapter.getProfiles())).toHaveLength(1);
  });

  it('migrates localStorage snapshot to SQLite losslessly, idempotently, and rolls back on failure', async () => {
    const db = new Database(':memory:');
    const executor = createBetterSqliteExecutor(db);
    await executor.execute(SQLITE_SCHEMA_SQL);

    const snapshot: LocalDataSnapshot = {
      profiles: [
        { id: 1, name: 'Benim Portföyüm', is_main: true },
        { id: 2, name: 'Eşim', is_main: false },
      ],
      assets: [
        { id: 10, profile_id: 1, symbol: 'THYAO.IS', type: 'STOCK', quantity: 50, average_cost: 290, ipo_days: 0, created_at: '2026-11-01T10:00:00Z' },
        { id: 11, profile_id: 999, symbol: 'ALTIN_GRAM', type: 'FX_GOLD', quantity: 3.5, average_cost: 5200, ipo_days: 0, created_at: '2026-11-02T10:00:00Z' }, // orphan profile_id -> safely remapped to main
      ],
      expenses: [{ id: 20, amount: 500, description: 'Market', category: 'Market & Gıda', created_at: '2026-12-01T10:00:00Z' }],
      incomes: [{ id: 30, amount: 60000, description: 'Maaş', category: 'Maaş', created_at: '2026-12-01T08:00:00Z' }],
      subscriptions: [{ id: 40, name: 'Spotify', amount: 60, category: 'Abonelik', billing_day: 15, last_processed_date: null, is_active: true, created_at: '2026-11-01T08:00:00Z' }],
      budgets: [{ id: 50, category: 'Market & Gıda', limit_amount: 4000, created_at: '2026-11-01T08:00:00Z' }],
      watchlist: ['XU100.IS', 'THYAO.IS', 'THYAO.IS'],
    };

    const res1 = await migrateSnapshotToSqlite(executor, snapshot);
    expect(res1.migrated).toBe(true);
    expect(res1.error).toBeUndefined();
    expect(res1.counts).toEqual({
      profiles: 2,
      assets: 2,
      expenses: 1,
      incomes: 1,
      subscriptions: 1,
      budgets: 1,
      watchlist: 2,
    });

    // Idempotent second run skips without duplicating rows
    const res2 = await migrateSnapshotToSqlite(executor, snapshot);
    expect(res2.migrated).toBe(false);
    expect(res2.skipped).toBe(true);

    // Simulated mid-migration failure rolls back cleanly
    const db2 = new Database(':memory:');
    const baseExec = createBetterSqliteExecutor(db2);
    await baseExec.execute(SQLITE_SCHEMA_SQL);
    let failCount = 0;
    const failingExec: SqlExecutor = {
      execute: (sql) => baseExec.execute(sql),
      query: (sql, vals) => baseExec.query(sql, vals),
      run: async (sql, vals) => {
        if (sql.includes('INSERT OR REPLACE INTO expenses')) {
          failCount++;
          throw new Error('DISK_FULL_SIMULATED');
        }
        return baseExec.run(sql, vals);
      },
    };
    const failedRes = await migrateSnapshotToSqlite(failingExec, snapshot);
    expect(failCount).toBe(1);
    expect(failedRes.migrated).toBe(false);
    expect(failedRes.error).toContain('DISK_FULL_SIMULATED');
    // Rollback verified: 0 rows committed to profiles/assets
    expect((await baseExec.query('SELECT * FROM profiles'))).toHaveLength(0);
    expect((await baseExec.query('SELECT * FROM assets'))).toHaveLength(0);

    db.close();
    db2.close();
  });
});
