import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import { createApp } from '../src/server/app';
import { resolveAuthSecret } from '../src/server/auth';

describe('Express Server Security & Multi-User Isolation', () => {
  let server: http.Server;
  let baseUrl: string;
  let closeDb: () => void;

  beforeAll(async () => {
    const { app, db } = createApp({
      dbPath: ':memory:',
      authSecret: 'test-secret-key-with-more-than-32-characters-0123456789',
      enableRateLimit: false,
    });
    closeDb = () => db.close();
    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    closeDb();
  });

  it('refuses production startup without a strong AUTH_SECRET', () => {
    expect(() => resolveAuthSecret('', 'production')).toThrow();
    expect(() => resolveAuthSecret('short-secret', 'production')).toThrow();
    expect(resolveAuthSecret('a'.repeat(32), 'production')).toBe('a'.repeat(32));
  });

  it('blocks unauthorized access (401) to all financial endpoints', async () => {
    const endpoints = [
      '/api/profiles',
      '/api/assets',
      '/api/expenses',
      '/api/incomes',
      '/api/budgets',
      '/api/subscriptions',
      '/api/market/watchlist',
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep}`);
      expect(res.status).toBe(401);
    }

    const forged = await fetch(`${baseUrl}/api/profiles`, {
      headers: { Authorization: 'Bearer invalid.token.here' },
    });
    expect(forged.status).toBe(401);
  });

  it('enforces strict cross-user data isolation and CRUD validation', async () => {
    // Register User A and User B
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice_user', password: 'StrongPassword123!' }),
    });
    expect(regA.status).toBe(201);
    const { token: tokenA } = await regA.json();

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'bob_user', password: 'StrongPassword456!' }),
    });
    expect(regB.status).toBe(201);
    const { token: tokenB } = await regB.json();

    // User A creates a profile, asset, income, expense
    const profRes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ name: 'Alice Yatırım' }),
    });
    expect(profRes.status).toBe(201);
    const profileA = await profRes.json();

    const assetRes = await fetch(`${baseUrl}/api/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        profile_id: profileA.id,
        symbol: 'THYAO',
        type: 'STOCK',
        quantity: 20,
        average_cost: 300,
      }),
    });
    expect(assetRes.status).toBe(201);
    const assetA = await assetRes.json();

    const incRes = await fetch(`${baseUrl}/api/incomes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ amount: 50000, description: 'Maaş', category: 'Maaş' }),
    });
    expect(incRes.status).toBe(201);
    const incomeA = await incRes.json();

    // Validation rejects invalid negative income
    const badInc = await fetch(`${baseUrl}/api/incomes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ amount: -500, description: 'Bad', category: 'Maaş' }),
    });
    expect(badInc.status).toBe(400);

    // User B CANNOT see User A's assets or incomes
    const assetsB = await (
      await fetch(`${baseUrl}/api/assets`, { headers: { Authorization: `Bearer ${tokenB}` } })
    ).json();
    expect(assetsB).toHaveLength(0);

    const incomesB = await (
      await fetch(`${baseUrl}/api/incomes`, { headers: { Authorization: `Bearer ${tokenB}` } })
    ).json();
    expect(incomesB).toHaveLength(0);

    // User B CANNOT create an asset under User A's profile_id (IDOR prevention)
    const idorAsset = await fetch(`${baseUrl}/api/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        profile_id: profileA.id,
        symbol: 'ASELS',
        type: 'STOCK',
        quantity: 10,
        average_cost: 60,
      }),
    });
    expect(idorAsset.status).toBe(404);

    // User B CANNOT delete User A's asset, income, or profile
    expect(
      (await fetch(`${baseUrl}/api/assets/${assetA.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tokenB}` } })).status
    ).toBe(404);
    expect(
      (await fetch(`${baseUrl}/api/incomes/${incomeA.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tokenB}` } })).status
    ).toBe(404);
    expect(
      (await fetch(`${baseUrl}/api/profiles/${profileA.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tokenB}` } })).status
    ).toBe(404);

    // User A still has their data intact and can delete it themselves
    const assetsA = await (
      await fetch(`${baseUrl}/api/assets`, { headers: { Authorization: `Bearer ${tokenA}` } })
    ).json();
    expect(assetsA).toHaveLength(1);
    expect(
      (await fetch(`${baseUrl}/api/incomes/${incomeA.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tokenA}` } })).status
    ).toBe(200);
  });

  it('prevents any HTTP user (including MIN(id)) from claiming legacy user_id=0 rows and supports safe operator CLI transfer with backup and conflict checks', async () => {
    const Database = (await import('better-sqlite3')).default;
    const os = await import('os');
    const path = await import('path');
    const fs = await import('fs');
    const { claimLegacyDataForOperator } = await import('../src/server/claimLegacyData');
    const tmpDbPath = path.join(os.tmpdir(), `investiq_legacy_cli_${Date.now()}.db`);

    // Create a legacy v1.0.0 database WITHOUT user_id columns
    const legacyDb = new Database(tmpDbPath);
    legacyDb.exec(`
      CREATE TABLE profiles (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, is_main BOOLEAN DEFAULT 0);
      CREATE TABLE assets (id INTEGER PRIMARY KEY AUTOINCREMENT, profile_id INTEGER NOT NULL, symbol TEXT NOT NULL, type TEXT NOT NULL, quantity REAL NOT NULL, average_cost REAL NOT NULL, ipo_days INTEGER DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE expenses (id INTEGER PRIMARY KEY AUTOINCREMENT, amount REAL NOT NULL, description TEXT, category TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE incomes (id INTEGER PRIMARY KEY AUTOINCREMENT, amount REAL NOT NULL, description TEXT, category TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE watchlist (id INTEGER PRIMARY KEY AUTOINCREMENT, symbol TEXT NOT NULL UNIQUE, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, amount REAL NOT NULL, category TEXT, billing_day INTEGER NOT NULL, last_processed_date TEXT, is_active BOOLEAN DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE budgets (id INTEGER PRIMARY KEY AUTOINCREMENT, category TEXT NOT NULL UNIQUE, limit_amount REAL NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
      INSERT INTO profiles (name, is_main) VALUES ('Eski Portföy', 1);
      INSERT INTO incomes (amount, description, category) VALUES (42000, 'Eski Maaş', 'Maaş');
      INSERT INTO expenses (amount, description, category) VALUES (900, 'Eski Market', 'Market & Gıda');
      INSERT INTO budgets (category, limit_amount) VALUES ('Market & Gıda', 5000);
      INSERT INTO watchlist (symbol) VALUES ('THYAO.IS');
    `);
    legacyDb.close();

    const { app: upgradedApp, db: upgradedDb } = createApp({
      dbPath: tmpDbPath,
      authSecret: 'legacy-test-secret-key-with-at-least-32-chars-012345',
      enableRateLimit: false,
    });
    const srv = await new Promise<http.Server>((resolve) => {
      const s = upgradedApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    const url = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
    let backupPath: string | null = null;

    try {
      // Register first user (MIN(id)) and second user
      const firstReg = await (
        await fetch(`${url}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'first_user', password: 'StrongPassword123!' }),
        })
      ).json();
      const targetReg = await (
        await fetch(`${url}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'verified_owner', password: 'StrongPassword456!' }),
        })
      ).json();

      // 1. Neither first user (MIN(id)) nor any other user can claim legacy data over HTTP
      expect(
        (await fetch(`${url}/api/auth/legacy-status`, { headers: { Authorization: `Bearer ${firstReg.token}` } })).status
      ).toBe(404);
      expect(
        (
          await fetch(`${url}/api/auth/claim-legacy-data`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${firstReg.token}` },
            body: JSON.stringify({ confirm: true }),
          })
        ).status
      ).toBe(404);

      // First user sees 0 legacy incomes
      const firstIncomes = await (
        await fetch(`${url}/api/incomes`, { headers: { Authorization: `Bearer ${firstReg.token}` } })
      ).json();
      expect(firstIncomes).toHaveLength(0);

      // 2. Operator CLI transfers all legacy rows atomically to verified_owner with verified backup
      const res = claimLegacyDataForOperator({
        dbPath: tmpDbPath,
        username: 'verified_owner',
        confirm: true,
        onConflict: 'abort',
      });
      backupPath = res.backupPath;
      expect(res.transferred).toBe(true);
      expect(res.targetUsername).toBe('verified_owner');
      expect(backupPath && fs.existsSync(backupPath)).toBe(true);
      expect(res.legacyCounts.incomes).toBe(1);
      expect(res.legacyCounts.budgets).toBe(1);

      // verified_owner now accesses the legacy income, while first_user STILL sees 0
      const ownerIncomes = await (
        await fetch(`${url}/api/incomes`, { headers: { Authorization: `Bearer ${targetReg.token}` } })
      ).json();
      expect(ownerIncomes.some((i: any) => i.description === 'Eski Maaş' && i.amount === 42000)).toBe(true);

      const firstIncomesAfter = await (
        await fetch(`${url}/api/incomes`, { headers: { Authorization: `Bearer ${firstReg.token}` } })
      ).json();
      expect(firstIncomesAfter).toHaveLength(0);

      // 3. Verify conflict detection aborts by default (never silently skips conflicting budgets/watchlist)
      const conflictDbPath = path.join(os.tmpdir(), `investiq_conflict_cli_${Date.now()}.db`);
      const { db: conflictDb } = createApp({
        dbPath: conflictDbPath,
        authSecret: 'conflict-test-secret-key-at-least-32-chars-012345',
        enableRateLimit: false,
      });
      conflictDb.pragma('foreign_keys = OFF');
      conflictDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (1, ?, ?)').run('alice', 'hash');
      conflictDb.prepare('INSERT INTO budgets (user_id, category, limit_amount) VALUES (1, ?, ?)').run('Market & Gıda', 3000);
      conflictDb.prepare('INSERT INTO budgets (user_id, category, limit_amount) VALUES (0, ?, ?)').run('Market & Gıda', 5000);
      conflictDb.prepare('INSERT INTO watchlist (user_id, symbol) VALUES (1, ?)').run('THYAO.IS');
      conflictDb.prepare('INSERT INTO watchlist (user_id, symbol) VALUES (0, ?)').run('THYAO.IS');
      conflictDb.close();

      let conflictBackup: string | null = null;
      try {
        expect(() =>
          claimLegacyDataForOperator({ dbPath: conflictDbPath, username: 'alice', confirm: true, onConflict: 'abort' })
        ).toThrow(/Conflict detected.*Market & Gıda.*THYAO\.IS/);

        const resolved = claimLegacyDataForOperator({
          dbPath: conflictDbPath,
          username: 'alice',
          confirm: true,
          onConflict: 'overwrite-existing',
        });
        conflictBackup = resolved.backupPath;
        expect(resolved.transferred).toBe(true);
        expect(resolved.conflicts.budgets).toEqual(['Market & Gıda']);
        expect(resolved.conflicts.watchlist).toEqual(['THYAO.IS']);
      } finally {
        fs.rmSync(conflictDbPath, { force: true });
        if (conflictBackup) fs.rmSync(conflictBackup, { force: true });
      }
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
      upgradedDb.close();
      fs.rmSync(tmpDbPath, { force: true });
      if (backupPath) fs.rmSync(backupPath, { force: true });
    }
  });
});
