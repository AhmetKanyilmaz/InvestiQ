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
});
