import type { LocalDataSnapshot } from './types';

export interface SqlExecutor {
  execute(sql: string): Promise<void>;
  run(sql: string, values?: unknown[]): Promise<{ changes?: number; lastId?: number }>;
  query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<T[]>;
}

export interface MigrationResult {
  migrated: boolean;
  skipped: boolean;
  counts: {
    profiles: number;
    assets: number;
    expenses: number;
    incomes: number;
    subscriptions: number;
    budgets: number;
    watchlist: number;
  };
  error?: string;
}

export const SQLITE_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  is_main INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id INTEGER NOT NULL,
  symbol TEXT NOT NULL,
  type TEXT NOT NULL,
  quantity REAL NOT NULL,
  average_cost REAL NOT NULL,
  ipo_days INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  amount REAL NOT NULL,
  description TEXT,
  category TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incomes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  amount REAL NOT NULL,
  description TEXT,
  category TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  amount REAL NOT NULL,
  category TEXT,
  billing_day INTEGER NOT NULL,
  last_processed_date TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL UNIQUE,
  limit_amount REAL NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS watchlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
`;

/**
 * Lossless, idempotent, transactional migration from legacy localStorage JSON snapshot to SQLite.
 * - Never deletes source localStorage keys so data is preserved even if anything fails.
 * - Verifies post-migration row counts inside the transaction before committing.
 * - Rolls back completely on any error.
 */
export async function migrateSnapshotToSqlite(
  executor: SqlExecutor,
  snapshot: LocalDataSnapshot
): Promise<MigrationResult> {
  const MIGRATION_VERSION = 'localStorage_v1';

  const existingMigration = await executor.query<{ version: string }>(
    'SELECT version FROM schema_migrations WHERE version = ?',
    [MIGRATION_VERSION]
  );

  if (existingMigration.length > 0) {
    return {
      migrated: false,
      skipped: true,
      counts: {
        profiles: 0,
        assets: 0,
        expenses: 0,
        incomes: 0,
        subscriptions: 0,
        budgets: 0,
        watchlist: 0,
      },
    };
  }

  const hasAnyLegacyData =
    snapshot.profiles.length > 0 ||
    snapshot.assets.length > 0 ||
    snapshot.expenses.length > 0 ||
    snapshot.incomes.length > 0 ||
    snapshot.subscriptions.length > 0 ||
    snapshot.budgets.length > 0 ||
    snapshot.watchlist.length > 0;

  if (!hasAnyLegacyData) {
    await executor.run('INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)', [
      MIGRATION_VERSION,
      new Date().toISOString(),
    ]);
    return {
      migrated: false,
      skipped: true,
      counts: { profiles: 0, assets: 0, expenses: 0, incomes: 0, subscriptions: 0, budgets: 0, watchlist: 0 },
    };
  }

  await executor.execute('BEGIN TRANSACTION;');
  try {
    const validProfileIds = new Set<number>();

    for (const p of snapshot.profiles) {
      await executor.run('INSERT OR REPLACE INTO profiles (id, name, is_main) VALUES (?, ?, ?)', [
        p.id,
        p.name,
        p.is_main ? 1 : 0,
      ]);
      validProfileIds.add(p.id);
    }

    // Ensure at least one main profile exists for any orphan assets
    if (validProfileIds.size === 0) {
      await executor.run('INSERT OR IGNORE INTO profiles (id, name, is_main) VALUES (?, ?, ?)', [
        1,
        'Benim Portföyüm',
        1,
      ]);
      validProfileIds.add(1);
    }
    const fallbackProfileId = snapshot.profiles.find((p) => p.is_main)?.id ?? [...validProfileIds][0];

    for (const a of snapshot.assets) {
      const targetProfileId = validProfileIds.has(a.profile_id) ? a.profile_id : fallbackProfileId;
      await executor.run(
        'INSERT OR REPLACE INTO assets (id, profile_id, symbol, type, quantity, average_cost, ipo_days, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          a.id,
          targetProfileId,
          a.symbol,
          a.type,
          a.quantity,
          a.average_cost,
          a.ipo_days ?? 0,
          a.created_at || new Date().toISOString(),
        ]
      );
    }

    for (const e of snapshot.expenses) {
      await executor.run(
        'INSERT OR REPLACE INTO expenses (id, amount, description, category, created_at) VALUES (?, ?, ?, ?, ?)',
        [e.id, e.amount, e.description ?? '', e.category ?? 'Diğer', e.created_at || new Date().toISOString()]
      );
    }

    for (const i of snapshot.incomes) {
      await executor.run(
        'INSERT OR REPLACE INTO incomes (id, amount, description, category, created_at) VALUES (?, ?, ?, ?, ?)',
        [i.id, i.amount, i.description ?? '', i.category ?? 'Diğer', i.created_at || new Date().toISOString()]
      );
    }

    for (const s of snapshot.subscriptions) {
      await executor.run(
        'INSERT OR REPLACE INTO subscriptions (id, name, amount, category, billing_day, last_processed_date, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          s.id,
          s.name,
          s.amount,
          s.category ?? 'Abonelik',
          s.billing_day,
          s.last_processed_date ?? null,
          s.is_active ? 1 : 0,
          s.created_at || new Date().toISOString(),
        ]
      );
    }

    const uniqueBudgets = new Map<string, (typeof snapshot.budgets)[number]>();
    for (const b of snapshot.budgets) {
      uniqueBudgets.set(b.category, b);
    }
    for (const b of uniqueBudgets.values()) {
      await executor.run(
        'INSERT OR REPLACE INTO budgets (id, category, limit_amount, created_at) VALUES (?, ?, ?, ?)',
        [b.id, b.category, b.limit_amount, b.created_at || new Date().toISOString()]
      );
    }

    const uniqueWatchlist = [...new Set(snapshot.watchlist.filter(Boolean))];
    for (const sym of uniqueWatchlist) {
      await executor.run('INSERT OR IGNORE INTO watchlist (symbol, created_at) VALUES (?, ?)', [
        sym,
        new Date().toISOString(),
      ]);
    }

    // Post-migration integrity verification
    const countOf = async (table: string) => {
      const rows = await executor.query<{ c: number }>(`SELECT COUNT(*) as c FROM ${table}`);
      return Number(rows[0]?.c ?? 0);
    };

    const counts = {
      profiles: await countOf('profiles'),
      assets: await countOf('assets'),
      expenses: await countOf('expenses'),
      incomes: await countOf('incomes'),
      subscriptions: await countOf('subscriptions'),
      budgets: await countOf('budgets'),
      watchlist: await countOf('watchlist'),
    };

    if (
      counts.assets < snapshot.assets.length ||
      counts.expenses < snapshot.expenses.length ||
      counts.incomes < snapshot.incomes.length ||
      counts.subscriptions < snapshot.subscriptions.length ||
      counts.budgets < uniqueBudgets.size ||
      counts.watchlist < uniqueWatchlist.length
    ) {
      throw new Error('MIGRATION_INTEGRITY_CHECK_FAILED');
    }

    await executor.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [
      MIGRATION_VERSION,
      new Date().toISOString(),
    ]);

    await executor.execute('COMMIT;');
    return { migrated: true, skipped: false, counts };
  } catch (err) {
    try {
      await executor.execute('ROLLBACK;');
    } catch {
      // ignore rollback error
    }
    return {
      migrated: false,
      skipped: false,
      counts: { profiles: 0, assets: 0, expenses: 0, incomes: 0, subscriptions: 0, budgets: 0, watchlist: 0 },
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
