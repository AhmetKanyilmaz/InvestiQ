import express, { type Request, type Response, type NextFunction } from 'express';
import Database from 'better-sqlite3';
import { getServerMarketQuote, getServerMarketQuotes } from './marketProvider';
import { normalizeSymbol } from '../services/marketData';
import { hashPassword, resolveAuthSecret, signAuthToken, verifyAuthToken, verifyPassword } from './auth';

export interface ServerAppOptions {
  dbPath?: string;
  authSecret?: string;
  allowedOrigins?: string[];
  nodeEnv?: string;
  enableRateLimit?: boolean;
}

interface AuthedRequest extends Request {
  userId?: number;
  username?: string;
}

const VALID_ASSET_TYPES = new Set(['STOCK', 'IPO', 'FUND', 'FX_GOLD', 'CRYPTO']);

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  'ionic://localhost',
];

function createRateLimiter(windowMs: number, maxRequests: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const record = hits.get(key);

    if (!record || now >= record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (record.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please try again later.' });
      return;
    }

    record.count++;
    next();
  };
}

function parsePositiveInt(raw: unknown): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function parsePositiveNumber(raw: unknown): number | null {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function parseNonEmptyString(raw: unknown, maxLen = 120): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  return trimmed;
}

function initDatabase(db: Database.Database): void {
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      is_main INTEGER DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      profile_id INTEGER NOT NULL,
      symbol TEXT NOT NULL,
      type TEXT NOT NULL,
      quantity REAL NOT NULL,
      average_cost REAL NOT NULL,
      ipo_days INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      description TEXT,
      category TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS incomes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      description TEXT,
      category TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS watchlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      symbol TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, symbol),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT,
      billing_day INTEGER NOT NULL,
      last_processed_date TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      limit_amount REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, category),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Safe migration for pre-existing local.db tables that lacked user_id
  const tablesToEnsureUserId = ['profiles', 'assets', 'expenses', 'incomes', 'watchlist', 'subscriptions', 'budgets'];
  for (const table of tablesToEnsureUserId) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'user_id')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN user_id INTEGER NOT NULL DEFAULT 0;`);
    }
  }
}

export function createApp(options: ServerAppOptions = {}) {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const authSecret = resolveAuthSecret(options.authSecret ?? process.env.AUTH_SECRET, nodeEnv);
  const db = new Database(options.dbPath ?? process.env.DB_PATH ?? 'local.db');
  initDatabase(db);

  const envOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowedOrigins = new Set(options.allowedOrigins ?? [...DEFAULT_ALLOWED_ORIGINS, ...envOrigins]);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Restricted CORS allowlist
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(origin && allowedOrigins.has(origin) ? 204 : 403);
      return;
    }
    next();
  });

  if (options.enableRateLimit !== false) {
    app.use('/api/auth', createRateLimiter(15 * 60_000, 30));
    app.use('/api', createRateLimiter(60_000, 120));
  }

  // Authentication middleware for user-owned resources
  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const token = header.slice('Bearer '.length).trim();
    const payload = verifyAuthToken(token, authSecret);
    if (!payload) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }
    req.userId = payload.sub;
    req.username = payload.username;
    next();
  };

  // --- Health ---
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // --- Auth ---
  app.post('/api/auth/register', (req, res) => {
    const username = parseNonEmptyString(req.body?.username, 50);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !/^[a-zA-Z0-9_.-]{3,50}$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3-50 alphanumeric characters' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters' });
      return;
    }

    try {
      const passwordHash = hashPassword(password);
      const result = db
        .prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
        .run(username.toLowerCase(), passwordHash);
      const userId = Number(result.lastInsertRowid);

      // Create default main profile and starter watchlist for this user
      db.prepare('INSERT INTO profiles (user_id, name, is_main) VALUES (?, ?, 1)').run(userId, 'Benim Portföyüm');
      const defaultSymbols = ['XU100.IS', 'THYAO.IS', 'ASELS.IS', 'EREGL.IS', 'TUPRS.IS'];
      const insertWl = db.prepare('INSERT OR IGNORE INTO watchlist (user_id, symbol) VALUES (?, ?)');
      const seedWl = db.transaction((syms: string[]) => {
        for (const sym of syms) insertWl.run(userId, sym);
      });
      seedWl(defaultSymbols);

      const token = signAuthToken(userId, username.toLowerCase(), authSecret);
      res.status(201).json({ token, user: { id: userId, username: username.toLowerCase() } });
    } catch (e: any) {
      if (e?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(409).json({ error: 'Username already exists' });
        return;
      }
      res.status(500).json({ error: 'Registration failed' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const username = parseNonEmptyString(req.body?.username, 50);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    const user = db
      .prepare('SELECT id, username, password_hash FROM users WHERE username = ?')
      .get(username.toLowerCase()) as { id: number; username: string; password_hash: string } | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const token = signAuthToken(user.id, user.username, authSecret);
    res.json({ token, user: { id: user.id, username: user.username } });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ id: req.userId, username: req.username });
  });

  // Safe inspection and explicit owner claim for legacy pre-auth (user_id = 0) records.
  // Never deletes legacy rows and never assigns them to arbitrary accounts — only the first
  // registered server owner (MIN(id)) can explicitly claim legacy rows in a single transaction.
  const getLegacyCounts = () => {
    const countTable = (table: string) =>
      Number((db.prepare(`SELECT COUNT(*) as c FROM ${table} WHERE user_id = 0`).get() as { c: number }).c);
    const counts = {
      profiles: countTable('profiles'),
      assets: countTable('assets'),
      expenses: countTable('expenses'),
      incomes: countTable('incomes'),
      subscriptions: countTable('subscriptions'),
      budgets: countTable('budgets'),
      watchlist: countTable('watchlist'),
    };
    const total = Object.values(counts).reduce((sum, c) => sum + c, 0);
    return { counts, total };
  };

  app.get('/api/auth/legacy-status', requireAuth, (req: AuthedRequest, res) => {
    const firstUser = db.prepare('SELECT MIN(id) as minId FROM users').get() as { minId: number | null };
    const isOwner = firstUser.minId !== null && firstUser.minId === req.userId;
    if (!isOwner) {
      res.json({ hasLegacyData: false, canClaim: false });
      return;
    }
    const { counts, total } = getLegacyCounts();
    res.json({ hasLegacyData: total > 0, canClaim: total > 0, counts });
  });

  app.post('/api/auth/claim-legacy-data', requireAuth, (req: AuthedRequest, res) => {
    if (req.body?.confirm !== true) {
      res.status(400).json({ error: 'Explicit confirmation (confirm: true) is required' });
      return;
    }
    const firstUser = db.prepare('SELECT MIN(id) as minId FROM users').get() as { minId: number | null };
    if (!firstUser.minId || firstUser.minId !== req.userId) {
      res.status(403).json({ error: 'Only the primary server owner can claim legacy data' });
      return;
    }

    const { counts, total } = getLegacyCounts();
    if (total === 0) {
      res.json({ claimed: false, message: 'No legacy data found', counts });
      return;
    }

    const claimTx = db.transaction((ownerId: number) => {
      // Avoid duplicate is_main=1 profiles when owner already has a main profile
      const ownerHasMain = Boolean(
        db.prepare('SELECT id FROM profiles WHERE user_id = ? AND is_main = 1').get(ownerId)
      );
      if (ownerHasMain) {
        db.prepare('UPDATE profiles SET user_id = ?, is_main = 0 WHERE user_id = 0').run(ownerId);
      } else {
        db.prepare('UPDATE profiles SET user_id = ? WHERE user_id = 0').run(ownerId);
      }
      db.prepare('UPDATE assets SET user_id = ? WHERE user_id = 0').run(ownerId);
      db.prepare('UPDATE expenses SET user_id = ? WHERE user_id = 0').run(ownerId);
      db.prepare('UPDATE incomes SET user_id = ? WHERE user_id = 0').run(ownerId);
      db.prepare('UPDATE subscriptions SET user_id = ? WHERE user_id = 0').run(ownerId);
      // Respect UNIQUE(user_id, category) and UNIQUE(user_id, symbol)
      db.prepare('UPDATE OR IGNORE budgets SET user_id = ? WHERE user_id = 0').run(ownerId);
      db.prepare('UPDATE OR IGNORE watchlist SET user_id = ? WHERE user_id = 0').run(ownerId);
    });

    claimTx(req.userId!);
    res.json({ claimed: true, counts });
  });

  // --- Profiles (Authenticated & User-Isolated) ---
  app.get('/api/profiles', requireAuth, (req: AuthedRequest, res) => {
    const profiles = db
      .prepare('SELECT id, name, is_main FROM profiles WHERE user_id = ? ORDER BY is_main DESC, id ASC')
      .all(req.userId);
    res.json(profiles);
  });

  app.post('/api/profiles', requireAuth, (req: AuthedRequest, res) => {
    const name = parseNonEmptyString(req.body?.name, 80);
    if (!name) {
      res.status(400).json({ error: 'Valid profile name is required' });
      return;
    }
    const result = db.prepare('INSERT INTO profiles (user_id, name, is_main) VALUES (?, ?, 0)').run(req.userId, name);
    res.status(201).json({ id: Number(result.lastInsertRowid), name, is_main: 0 });
  });

  app.delete('/api/profiles/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid profile id' });
      return;
    }
    const existing = db
      .prepare('SELECT id, is_main FROM profiles WHERE id = ? AND user_id = ?')
      .get(id, req.userId) as { id: number; is_main: number } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    if (existing.is_main) {
      res.status(400).json({ error: 'Cannot delete main profile' });
      return;
    }
    db.prepare('DELETE FROM assets WHERE profile_id = ? AND user_id = ?').run(id, req.userId);
    db.prepare('DELETE FROM profiles WHERE id = ? AND user_id = ? AND is_main = 0').run(id, req.userId);
    res.json({ success: true });
  });

  // --- Assets ---
  app.get('/api/assets', requireAuth, (req: AuthedRequest, res) => {
    const assets = db
      .prepare('SELECT id, profile_id, symbol, type, quantity, average_cost, ipo_days, created_at FROM assets WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.userId);
    res.json(assets);
  });

  app.post('/api/assets', requireAuth, (req: AuthedRequest, res) => {
    const profileId = parsePositiveInt(req.body?.profile_id);
    const symbolRaw = parseNonEmptyString(req.body?.symbol, 30);
    const type = typeof req.body?.type === 'string' ? req.body.type : '';
    const quantity = parsePositiveNumber(req.body?.quantity);
    const averageCost = parsePositiveNumber(req.body?.average_cost);
    const ipoDaysRaw = req.body?.ipo_days ?? 0;
    const ipoDays = Number.isInteger(Number(ipoDaysRaw)) && Number(ipoDaysRaw) >= 0 && Number(ipoDaysRaw) <= 60 ? Number(ipoDaysRaw) : 0;

    if (!profileId || !symbolRaw || !VALID_ASSET_TYPES.has(type) || !quantity || !averageCost) {
      res.status(400).json({ error: 'Invalid asset payload' });
      return;
    }

    // Verify profile ownership
    const profile = db
      .prepare('SELECT id FROM profiles WHERE id = ? AND user_id = ?')
      .get(profileId, req.userId);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }

    const formattedSymbol = normalizeSymbol(symbolRaw, type);
    const result = db
      .prepare(
        'INSERT INTO assets (user_id, profile_id, symbol, type, quantity, average_cost, ipo_days) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(req.userId, profileId, formattedSymbol, type, quantity, averageCost, ipoDays);

    res.status(201).json({ id: Number(result.lastInsertRowid), symbol: formattedSymbol });
  });

  app.delete('/api/assets/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid asset id' });
      return;
    }
    const info = db.prepare('DELETE FROM assets WHERE id = ? AND user_id = ?').run(id, req.userId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    res.json({ success: true });
  });

  // --- Expenses ---
  app.get('/api/expenses', requireAuth, (req: AuthedRequest, res) => {
    const expenses = db
      .prepare('SELECT id, amount, description, category, created_at FROM expenses WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.userId);
    res.json(expenses);
  });

  app.post('/api/expenses', requireAuth, async (req: AuthedRequest, res) => {
    const amount = parsePositiveNumber(req.body?.amount);
    const category = parseNonEmptyString(req.body?.category, 80);
    const description = parseNonEmptyString(req.body?.description ?? category, 200);
    if (!amount || !category || !description) {
      res.status(400).json({ error: 'Invalid expense payload' });
      return;
    }

    const result = db
      .prepare('INSERT INTO expenses (user_id, amount, description, category) VALUES (?, ?, ?, ?)')
      .run(req.userId, amount, description, category);

    let oppCost = null;
    try {
      const popularStocks = ['THYAO.IS', 'TUPRS.IS', 'ASELS.IS', 'EREGL.IS', 'SISE.IS'];
      const quotes = await getServerMarketQuotes(popularStocks, 4);
      const prices = quotes
        .filter((q): q is typeof q & { price: number } => q.price !== null && q.price > 0)
        .map((q) => ({ stock: q.symbol, price: q.price }));

      if (prices.length > 0) {
        const affordable = prices.filter((p) => p.price <= amount);
        if (affordable.length > 0) {
          const picked = affordable[Math.floor(Math.random() * affordable.length)];
          oppCost = { stock: picked.stock, price: picked.price, lots: Math.floor(amount / picked.price) };
        } else {
          const cheapest = prices.reduce((min, p) => (p.price < min.price ? p : min), prices[0]);
          oppCost = { stock: cheapest.stock, price: cheapest.price, lots: 0, needed: cheapest.price - amount };
        }
      }
    } catch {
      // Non-blocking opportunity cost lookup
    }

    let budgetWarning = null;
    const budget = db
      .prepare('SELECT limit_amount FROM budgets WHERE user_id = ? AND category = ?')
      .get(req.userId, category) as { limit_amount: number } | undefined;
    if (budget) {
      const currentMonth = new Date().toISOString().slice(0, 7);
      const currentExpenses = db
        .prepare(
          "SELECT SUM(amount) as total FROM expenses WHERE user_id = ? AND category = ? AND strftime('%Y-%m', created_at) = ?"
        )
        .get(req.userId, category, currentMonth) as { total: number | null };
      const totalSpent = currentExpenses.total || 0;
      if (totalSpent > budget.limit_amount) {
        budgetWarning = `${category} kategorisi için bütçe limitini aştınız! (Limit: ₺${budget.limit_amount}, Harcanan: ₺${totalSpent})`;
      } else if (totalSpent >= budget.limit_amount * 0.8) {
        budgetWarning = `${category} kategorisi için bütçe limitine yaklaştınız. (Limit: ₺${budget.limit_amount}, Harcanan: ₺${totalSpent})`;
      }
    }

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      opportunity_cost: oppCost,
      budget_warning: budgetWarning,
    });
  });

  app.delete('/api/expenses/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid expense id' });
      return;
    }
    const info = db.prepare('DELETE FROM expenses WHERE id = ? AND user_id = ?').run(id, req.userId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Expense not found' });
      return;
    }
    res.json({ success: true });
  });

  // --- Incomes ---
  app.get('/api/incomes', requireAuth, (req: AuthedRequest, res) => {
    const incomes = db
      .prepare('SELECT id, amount, description, category, created_at FROM incomes WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.userId);
    res.json(incomes);
  });

  app.post('/api/incomes', requireAuth, (req: AuthedRequest, res) => {
    const amount = parsePositiveNumber(req.body?.amount);
    const category = parseNonEmptyString(req.body?.category, 80);
    const description = parseNonEmptyString(req.body?.description ?? category, 200);
    if (!amount || !category || !description) {
      res.status(400).json({ error: 'Invalid income payload' });
      return;
    }
    const result = db
      .prepare('INSERT INTO incomes (user_id, amount, description, category) VALUES (?, ?, ?, ?)')
      .run(req.userId, amount, description, category);
    res.status(201).json({ id: Number(result.lastInsertRowid) });
  });

  app.delete('/api/incomes/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid income id' });
      return;
    }
    const info = db.prepare('DELETE FROM incomes WHERE id = ? AND user_id = ?').run(id, req.userId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Income not found' });
      return;
    }
    res.json({ success: true });
  });

  // --- Budgets ---
  app.get('/api/budgets', requireAuth, (req: AuthedRequest, res) => {
    const budgets = db
      .prepare('SELECT id, category, limit_amount, created_at FROM budgets WHERE user_id = ?')
      .all(req.userId);
    res.json(budgets);
  });

  app.post('/api/budgets', requireAuth, (req: AuthedRequest, res) => {
    const category = parseNonEmptyString(req.body?.category, 80);
    const limitAmount = parsePositiveNumber(req.body?.limit_amount);
    if (!category || !limitAmount) {
      res.status(400).json({ error: 'Invalid budget payload' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM budgets WHERE user_id = ? AND category = ?')
      .get(req.userId, category) as { id: number } | undefined;
    if (existing) {
      db.prepare('UPDATE budgets SET limit_amount = ? WHERE id = ? AND user_id = ?').run(
        limitAmount,
        existing.id,
        req.userId
      );
      res.json({ id: existing.id, category, limit_amount: limitAmount });
      return;
    }
    const result = db
      .prepare('INSERT INTO budgets (user_id, category, limit_amount) VALUES (?, ?, ?)')
      .run(req.userId, category, limitAmount);
    res.status(201).json({ id: Number(result.lastInsertRowid), category, limit_amount: limitAmount });
  });

  app.delete('/api/budgets/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid budget id' });
      return;
    }
    const info = db.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?').run(id, req.userId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Budget not found' });
      return;
    }
    res.json({ success: true });
  });

  // --- Subscriptions ---
  app.get('/api/subscriptions', requireAuth, (req: AuthedRequest, res) => {
    const subs = db
      .prepare(
        'SELECT id, name, amount, category, billing_day, last_processed_date, is_active, created_at FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC'
      )
      .all(req.userId);
    res.json(subs);
  });

  app.post('/api/subscriptions', requireAuth, (req: AuthedRequest, res) => {
    const name = parseNonEmptyString(req.body?.name, 100);
    const amount = parsePositiveNumber(req.body?.amount);
    const category = parseNonEmptyString(req.body?.category ?? 'Abonelik', 80);
    const billingDay = parsePositiveInt(req.body?.billing_day);
    if (!name || !amount || !category || !billingDay || billingDay > 31) {
      res.status(400).json({ error: 'Invalid subscription payload' });
      return;
    }
    const result = db
      .prepare('INSERT INTO subscriptions (user_id, name, amount, category, billing_day) VALUES (?, ?, ?, ?, ?)')
      .run(req.userId, name, amount, category, billingDay);
    res.status(201).json({ id: Number(result.lastInsertRowid) });
  });

  app.delete('/api/subscriptions/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid subscription id' });
      return;
    }
    const info = db.prepare('DELETE FROM subscriptions WHERE id = ? AND user_id = ?').run(id, req.userId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Subscription not found' });
      return;
    }
    res.json({ success: true });
  });

  app.post('/api/subscriptions/process', requireAuth, (req: AuthedRequest, res) => {
    const subs = db
      .prepare('SELECT * FROM subscriptions WHERE user_id = ? AND is_active = 1')
      .all(req.userId) as any[];
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();
    const currentDay = today.getDate();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

    let processedCount = 0;
    const notifications: string[] = [];

    for (const sub of subs) {
      const targetDay = Math.min(sub.billing_day, daysInMonth);
      const targetDate = new Date(currentYear, currentMonth, targetDay);

      if (currentDay === targetDay) {
        notifications.push(`Hatırlatıcı: Bugün ${sub.name} aboneliğinizin (₺${sub.amount}) ödeme günü!`);
      }

      let shouldProcess = false;
      if (!sub.last_processed_date) {
        if (today >= targetDate) shouldProcess = true;
      } else {
        const lastProcessed = new Date(sub.last_processed_date);
        if (
          (lastProcessed.getFullYear() < currentYear || lastProcessed.getMonth() < currentMonth) &&
          today >= targetDate
        ) {
          shouldProcess = true;
        }
      }

      if (shouldProcess) {
        db.prepare('INSERT INTO expenses (user_id, amount, description, category) VALUES (?, ?, ?, ?)').run(
          req.userId,
          sub.amount,
          `${sub.name} Aboneliği (Otomatik)`,
          sub.category || 'Abonelik'
        );
        const targetDateStr = targetDate.toISOString().split('T')[0];
        db.prepare('UPDATE subscriptions SET last_processed_date = ? WHERE id = ? AND user_id = ?').run(
          targetDateStr,
          sub.id,
          req.userId
        );
        processedCount++;
      }
    }

    res.json({ success: true, processedCount, notifications });
  });

  // --- Watchlist (User-Isolated) ---
  app.get('/api/market/watchlist', requireAuth, async (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT symbol FROM watchlist WHERE user_id = ? ORDER BY id ASC')
      .all(req.userId) as { symbol: string }[];
    try {
      const results = await getServerMarketQuotes(
        rows.map((r) => r.symbol),
        5
      );
      res.json(results);
    } catch {
      res.status(500).json({ error: 'Failed to fetch watchlist' });
    }
  });

  app.post('/api/market/watchlist', requireAuth, (req: AuthedRequest, res) => {
    const rawSymbol = parseNonEmptyString(req.body?.symbol, 30);
    if (!rawSymbol) {
      res.status(400).json({ error: 'Valid symbol is required' });
      return;
    }
    const symbol = normalizeSymbol(rawSymbol);
    try {
      db.prepare('INSERT INTO watchlist (user_id, symbol) VALUES (?, ?)').run(req.userId, symbol);
      res.status(201).json({ success: true, symbol });
    } catch (e: any) {
      if (e?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(409).json({ error: 'Symbol already exists' });
        return;
      }
      res.status(500).json({ error: 'Failed to add symbol' });
    }
  });

  app.delete('/api/market/watchlist/:symbol', requireAuth, (req: AuthedRequest, res) => {
    const symbol = parseNonEmptyString(req.params.symbol, 30);
    if (!symbol) {
      res.status(400).json({ error: 'Invalid symbol' });
      return;
    }
    db.prepare('DELETE FROM watchlist WHERE user_id = ? AND symbol = ?').run(req.userId, symbol);
    res.json({ success: true });
  });

  // --- Public Market Quote Proxy (Read-only, Rate-limited) ---
  app.get('/api/market/batch', async (req, res) => {
    const raw = typeof req.query.symbols === 'string' ? req.query.symbols : '';
    const symbols = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 25)
      .slice(0, 30);
    if (symbols.length === 0) {
      res.json([]);
      return;
    }
    try {
      res.json(await getServerMarketQuotes(symbols, 5));
    } catch {
      res.status(500).json({ error: 'Failed to fetch market batch' });
    }
  });

  app.get('/api/market/:symbol', async (req, res) => {
    const rawSymbol = parseNonEmptyString(req.params.symbol, 30);
    if (!rawSymbol) {
      res.status(400).json({ error: 'Invalid symbol' });
      return;
    }
    try {
      const quote = await getServerMarketQuote(rawSymbol);
      if (quote.price === null) {
        res.status(503).json(quote);
        return;
      }
      res.json(quote);
    } catch {
      res.status(500).json({ error: 'Failed to fetch market data' });
    }
  });

  // Global error handler (no stack trace or sensitive detail leakage)
  app.use((_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, db };
}
