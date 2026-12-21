import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';

export type ConflictStrategy = 'abort' | 'overwrite-existing';

export interface LegacyTransferOptions {
  dbPath: string;
  username: string;
  confirm?: boolean;
  onConflict?: ConflictStrategy;
}

export interface LegacyTableCounts {
  profiles: number;
  assets: number;
  expenses: number;
  incomes: number;
  subscriptions: number;
  budgets: number;
  watchlist: number;
}

export interface LegacyTransferResult {
  dryRun: boolean;
  transferred: boolean;
  targetUserId: number;
  targetUsername: string;
  backupPath: string | null;
  legacyCounts: LegacyTableCounts;
  conflicts: {
    budgets: string[];
    watchlist: string[];
  };
}

const TABLES: Array<keyof LegacyTableCounts> = [
  'profiles',
  'assets',
  'expenses',
  'incomes',
  'subscriptions',
  'budgets',
  'watchlist',
];

function countByUser(db: Database.Database, userId: number): LegacyTableCounts {
  const get = (table: string) =>
    Number((db.prepare(`SELECT COUNT(*) as c FROM ${table} WHERE user_id = ?`).get(userId) as { c: number }).c);
  return {
    profiles: get('profiles'),
    assets: get('assets'),
    expenses: get('expenses'),
    incomes: get('incomes'),
    subscriptions: get('subscriptions'),
    budgets: get('budgets'),
    watchlist: get('watchlist'),
  };
}

/**
 * Operator-only local CLI migration utility for assigning pre-auth (user_id = 0) records
 * to an explicitly verified user account.
 *
 * Safety guarantees:
 * - Never auto-assigns to MIN(id) or any remote HTTP caller.
 * - Creates a verified pre-migration file backup before mutating the database.
 * - Detects conflicting unique records (budgets.category, watchlist.symbol) and aborts by default
 *   rather than silently skipping rows.
 * - Executes inside a single SQLite transaction and verifies post-transfer row count integrity.
 */
export function claimLegacyDataForOperator(options: LegacyTransferOptions): LegacyTransferResult {
  const { dbPath, username, confirm = false, onConflict = 'abort' } = options;
  const normalizedUser = username.trim().toLowerCase();
  if (!normalizedUser) {
    throw new Error('Target username is required.');
  }
  if (!fs.existsSync(dbPath)) {
    throw new Error(`Database file not found: ${dbPath}`);
  }

  const db = new Database(dbPath);
  try {
    db.pragma('foreign_keys = ON');

    const targetUser = db
      .prepare('SELECT id, username FROM users WHERE username = ?')
      .get(normalizedUser) as { id: number; username: string } | undefined;

    if (!targetUser) {
      throw new Error(`Target user "${normalizedUser}" does not exist in users table.`);
    }

    const legacyCounts = countByUser(db, 0);
    const totalLegacy = Object.values(legacyCounts).reduce((sum, n) => sum + n, 0);

    const budgetConflicts = (
      db
        .prepare(
          `SELECT l.category FROM budgets l
           INNER JOIN budgets e ON e.category = l.category AND e.user_id = ?
           WHERE l.user_id = 0`
        )
        .all(targetUser.id) as Array<{ category: string }>
    ).map((r) => r.category);

    const watchlistConflicts = (
      db
        .prepare(
          `SELECT l.symbol FROM watchlist l
           INNER JOIN watchlist e ON e.symbol = l.symbol AND e.user_id = ?
           WHERE l.user_id = 0`
        )
        .all(targetUser.id) as Array<{ symbol: string }>
    ).map((r) => r.symbol);

    const conflicts = { budgets: budgetConflicts, watchlist: watchlistConflicts };

    if (!confirm || totalLegacy === 0) {
      return {
        dryRun: !confirm,
        transferred: false,
        targetUserId: targetUser.id,
        targetUsername: targetUser.username,
        backupPath: null,
        legacyCounts,
        conflicts,
      };
    }

    if ((budgetConflicts.length > 0 || watchlistConflicts.length > 0) && onConflict === 'abort') {
      throw new Error(
        `Conflict detected for user "${targetUser.username}". ` +
          `Conflicting budgets: [${budgetConflicts.join(', ')}], ` +
          `conflicting watchlist symbols: [${watchlistConflicts.join(', ')}]. ` +
          `Resolve conflicts or re-run with --on-conflict=overwrite-existing.`
      );
    }

    // Create verified pre-migration backup before any write
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = `${dbPath}.backup-${timestamp}.db`;
    fs.copyFileSync(dbPath, backupPath);
    const origSize = fs.statSync(dbPath).size;
    const backupSize = fs.statSync(backupPath).size;
    if (!fs.existsSync(backupPath) || backupSize !== origSize) {
      throw new Error('Pre-migration backup verification failed; aborting without modifying database.');
    }

    const beforeOwnerCounts = countByUser(db, targetUser.id);

    const tx = db.transaction(() => {
      if (onConflict === 'overwrite-existing') {
        for (const cat of budgetConflicts) {
          db.prepare('DELETE FROM budgets WHERE user_id = ? AND category = ?').run(targetUser.id, cat);
        }
        for (const sym of watchlistConflicts) {
          db.prepare('DELETE FROM watchlist WHERE user_id = ? AND symbol = ?').run(targetUser.id, sym);
        }
      }

      const ownerHasMain = Boolean(
        db.prepare('SELECT id FROM profiles WHERE user_id = ? AND is_main = 1').get(targetUser.id)
      );
      if (ownerHasMain) {
        db.prepare('UPDATE profiles SET user_id = ?, is_main = 0 WHERE user_id = 0').run(targetUser.id);
      } else {
        db.prepare('UPDATE profiles SET user_id = ? WHERE user_id = 0').run(targetUser.id);
      }

      db.prepare('UPDATE assets SET user_id = ? WHERE user_id = 0').run(targetUser.id);
      db.prepare('UPDATE expenses SET user_id = ? WHERE user_id = 0').run(targetUser.id);
      db.prepare('UPDATE incomes SET user_id = ? WHERE user_id = 0').run(targetUser.id);
      db.prepare('UPDATE subscriptions SET user_id = ? WHERE user_id = 0').run(targetUser.id);
      db.prepare('UPDATE budgets SET user_id = ? WHERE user_id = 0').run(targetUser.id);
      db.prepare('UPDATE watchlist SET user_id = ? WHERE user_id = 0').run(targetUser.id);

      // Post-transfer integrity verification inside the same transaction
      const remainingLegacy = countByUser(db, 0);
      const afterOwnerCounts = countByUser(db, targetUser.id);

      for (const table of TABLES) {
        if (remainingLegacy[table] !== 0) {
          throw new Error(`Integrity check failed: ${remainingLegacy[table]} legacy rows remain in ${table}`);
        }
        const replaced =
          table === 'budgets'
            ? budgetConflicts.length
            : table === 'watchlist'
            ? watchlistConflicts.length
            : 0;
        const expected = beforeOwnerCounts[table] - replaced + legacyCounts[table];
        if (afterOwnerCounts[table] !== expected) {
          throw new Error(
            `Integrity check failed for ${table}: expected ${expected} rows for owner, got ${afterOwnerCounts[table]}`
          );
        }
      }
    });

    tx();

    return {
      dryRun: false,
      transferred: true,
      targetUserId: targetUser.id,
      targetUsername: targetUser.username,
      backupPath,
      legacyCounts,
      conflicts,
    };
  } finally {
    db.close();
  }
}

// CLI entrypoint
if (process.argv[1] && path.resolve(process.argv[1]).endsWith('claimLegacyData.ts')) {
  const args = process.argv.slice(2);
  const getFlag = (name: string) => {
    const idx = args.indexOf(name);
    return idx >= 0 && args[idx + 1] ? args[idx + 1] : undefined;
  };
  const dbPath = getFlag('--db') || process.env.DB_PATH || 'local.db';
  const username = getFlag('--username') || '';
  const confirm = args.includes('--confirm');
  const onConflict = (getFlag('--on-conflict') as ConflictStrategy) || 'abort';

  if (!username) {
    console.error('Usage: npx tsx src/server/claimLegacyData.ts --username <user> [--db local.db] [--confirm] [--on-conflict abort|overwrite-existing]');
    process.exit(1);
  }

  try {
    const result = claimLegacyDataForOperator({ dbPath, username, confirm, onConflict });
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
