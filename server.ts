import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("local.db");

// Initialize database schema
db.exec(`
  CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    is_main BOOLEAN DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id INTEGER NOT NULL,
    symbol TEXT NOT NULL,
    type TEXT NOT NULL, -- 'STOCK' or 'IPO'
    quantity REAL NOT NULL,
    average_cost REAL NOT NULL,
    ipo_days INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (profile_id) REFERENCES profiles(id)
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    amount REAL NOT NULL,
    description TEXT,
    category TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS incomes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    amount REAL NOT NULL,
    description TEXT,
    category TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS watchlist (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol TEXT NOT NULL UNIQUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    amount REAL NOT NULL,
    category TEXT,
    billing_day INTEGER NOT NULL,
    last_processed_date TEXT,
    is_active BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL UNIQUE,
    limit_amount REAL NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Insert default main profile if not exists
const mainProfile = db.prepare("SELECT * FROM profiles WHERE is_main = 1").get();
if (!mainProfile) {
  db.prepare("INSERT INTO profiles (name, is_main) VALUES (?, ?)").run("Benim Portföyüm", 1);
}

// Insert default watchlist if empty
const watchlistCount = db.prepare("SELECT COUNT(*) as count FROM watchlist").get() as { count: number };
if (watchlistCount.count === 0) {
  const defaultSymbols = ["XU100.IS", "THYAO.IS", "ASELS.IS", "SISE.IS", "EREGL.IS", "SARKY.IS", "KRDMD.IS", "TUPRS.IS", "PETKM.IS", "ARCLK.IS"];
  const insertStmt = db.prepare("INSERT INTO watchlist (symbol) VALUES (?)");
  const insertMany = db.transaction((symbols: string[]) => {
    for (const sym of symbols) insertStmt.run(sym);
  });
  insertMany(defaultSymbols);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // CORS Middleware for Mobile/Capacitor Clients
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    if (req.method === "OPTIONS") {
      res.sendStatus(200);
      return;
    }
    next();
  });

  // API Routes
  
  // --- Profiles ---
  app.get("/api/profiles", (req, res) => {
    const profiles = db.prepare("SELECT * FROM profiles").all();
    res.json(profiles);
  });

  app.post("/api/profiles", (req, res) => {
    const { name } = req.body;
    const result = db.prepare("INSERT INTO profiles (name, is_main) VALUES (?, 0)").run(name);
    res.json({ id: result.lastInsertRowid, name, is_main: 0 });
  });

  app.delete("/api/profiles/:id", (req, res) => {
    const { id } = req.params;
    db.prepare("DELETE FROM assets WHERE profile_id = ?").run(id);
    db.prepare("DELETE FROM profiles WHERE id = ? AND is_main = 0").run(id);
    res.json({ success: true });
  });

  // --- Assets ---
  app.get("/api/assets", (req, res) => {
    const assets = db.prepare("SELECT * FROM assets").all();
    res.json(assets);
  });

  app.post("/api/assets", (req, res) => {
    const { profile_id, symbol, type, quantity, average_cost, ipo_days } = req.body;
    
    // BIST Veri Uyumluluğu: Ensure .IS suffix
    let formattedSymbol = symbol.toUpperCase();
    if (!formattedSymbol.endsWith('.IS')) {
      formattedSymbol += '.IS';
    }

    const result = db.prepare(
      "INSERT INTO assets (profile_id, symbol, type, quantity, average_cost, ipo_days) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(profile_id, formattedSymbol, type, quantity, average_cost, ipo_days || 0);
    
    res.json({ id: result.lastInsertRowid });
  });

  app.delete("/api/assets/:id", (req, res) => {
    const { id } = req.params;
    db.prepare("DELETE FROM assets WHERE id = ?").run(id);
    res.json({ success: true });
  });

  // --- Expenses ---
  app.get("/api/expenses", (req, res) => {
    const expenses = db.prepare("SELECT * FROM expenses ORDER BY created_at DESC").all();
    res.json(expenses);
  });

  app.post("/api/expenses", async (req, res) => {
    const { amount, description, category } = req.body;
    const result = db.prepare(
      "INSERT INTO expenses (amount, description, category) VALUES (?, ?, ?)"
    ).run(amount, description, category);
    
    // Fırsat Maliyeti Analizi (Opportunity Cost)
    const popularStocks = ['THYAO.IS', 'TUPRS.IS', 'FROTO.IS', 'ASELS.IS', 'BIMAS.IS', 'EREGL.IS', 'KCHOL.IS', 'AKBNK.IS', 'SISE.IS', 'ENKAI.IS'];
    
    const prices: { stock: string, price: number }[] = [];
    
    await Promise.all(popularStocks.map(async (stock) => {
      try {
        const yfRes = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${stock}`);
        if (yfRes.ok) {
          const data = await yfRes.json();
          const price = data.chart?.result?.[0]?.meta?.regularMarketPrice;
          if (price) prices.push({ stock, price });
        }
      } catch (e) {
        // ignore
      }
    }));

    let oppCost = null;
    if (prices.length > 0) {
      const affordableStocks = prices.filter(p => p.price <= amount);
      if (affordableStocks.length > 0) {
        // Pick a random affordable stock
        const randomStock = affordableStocks[Math.floor(Math.random() * affordableStocks.length)];
        oppCost = {
          stock: randomStock.stock,
          price: randomStock.price,
          lots: Math.floor(amount / randomStock.price)
        };
      } else {
        // Find the cheapest stock overall
        const cheapestStock = prices.reduce((min, p) => p.price < min.price ? p : min, prices[0]);
        oppCost = {
          stock: cheapestStock.stock,
          price: cheapestStock.price,
          lots: 0,
          needed: cheapestStock.price - amount
        };
      }
    }

    let budgetWarning = null;
    const budget = db.prepare("SELECT * FROM budgets WHERE category = ?").get(category) as any;
    if (budget) {
      // Calculate total expenses for this category in the current month
      const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
      const currentExpenses = db.prepare("SELECT SUM(amount) as total FROM expenses WHERE category = ? AND strftime('%Y-%m', created_at) = ?").get(category, currentMonth) as any;
      const totalSpent = (currentExpenses.total || 0);
      
      if (totalSpent > budget.limit_amount) {
        budgetWarning = `${category} kategorisi için bütçe limitini aştınız! (Limit: ₺${budget.limit_amount}, Harcanan: ₺${totalSpent})`;
      } else if (totalSpent >= budget.limit_amount * 0.8) {
        budgetWarning = `${category} kategorisi için bütçe limitine yaklaştınız. (Limit: ₺${budget.limit_amount}, Harcanan: ₺${totalSpent})`;
      }
    }

    res.json({ 
      id: result.lastInsertRowid,
      opportunity_cost: oppCost,
      budget_warning: budgetWarning
    });
  });

  app.delete("/api/expenses/:id", (req, res) => {
    const { id } = req.params;
    db.prepare("DELETE FROM expenses WHERE id = ?").run(id);
    res.json({ success: true });
  });

  // --- Incomes ---
  app.get("/api/incomes", (req, res) => {
    const incomes = db.prepare("SELECT * FROM incomes ORDER BY created_at DESC").all();
    res.json(incomes);
  });

  app.post("/api/incomes", (req, res) => {
    const { amount, description, category } = req.body;
    const stmt = db.prepare("INSERT INTO incomes (amount, description, category) VALUES (?, ?, ?)");
    const result = stmt.run(amount, description, category);
    res.json({ id: result.lastInsertRowid });
  });

  app.delete("/api/incomes/:id", (req, res) => {
    const { id } = req.params;
    db.prepare("DELETE FROM incomes WHERE id = ?").run(id);
    res.json({ success: true });
  });

  // --- Budgets ---
  app.get("/api/budgets", (req, res) => {
    const budgets = db.prepare("SELECT * FROM budgets").all();
    res.json(budgets);
  });

  app.post("/api/budgets", (req, res) => {
    const { category, limit_amount } = req.body;
    try {
      const existing = db.prepare("SELECT id FROM budgets WHERE category = ?").get(category) as any;
      if (existing) {
        db.prepare("UPDATE budgets SET limit_amount = ? WHERE id = ?").run(limit_amount, existing.id);
        res.json({ id: existing.id, category, limit_amount });
      } else {
        const stmt = db.prepare("INSERT INTO budgets (category, limit_amount) VALUES (?, ?)");
        const result = stmt.run(category, limit_amount);
        res.json({ id: result.lastInsertRowid, category, limit_amount });
      }
    } catch (e) {
      console.error("Budget save error:", e);
      res.status(500).json({ error: "Failed to save budget" });
    }
  });

  app.delete("/api/budgets/:id", (req, res) => {
    const { id } = req.params;
    db.prepare("DELETE FROM budgets WHERE id = ?").run(id);
    res.json({ success: true });
  });

  // --- Subscriptions ---
  app.get("/api/subscriptions", (req, res) => {
    const subs = db.prepare("SELECT * FROM subscriptions ORDER BY created_at DESC").all();
    res.json(subs);
  });

  app.post("/api/subscriptions", (req, res) => {
    const { name, amount, category, billing_day } = req.body;
    const stmt = db.prepare("INSERT INTO subscriptions (name, amount, category, billing_day) VALUES (?, ?, ?, ?)");
    const result = stmt.run(name, amount, category, billing_day);
    res.json({ id: result.lastInsertRowid });
  });

  app.delete("/api/subscriptions/:id", (req, res) => {
    const { id } = req.params;
    db.prepare("DELETE FROM subscriptions WHERE id = ?").run(id);
    res.json({ success: true });
  });

  app.post("/api/subscriptions/process", (req, res) => {
    // Check all active subscriptions and process them if billing day is today or passed this month
    const subs = db.prepare("SELECT * FROM subscriptions WHERE is_active = 1").all() as any[];
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth(); // 0-11
    const currentDay = today.getDate();
    
    let processedCount = 0;
    const notifications: string[] = [];

    for (const sub of subs) {
      // Determine the target billing date for the current month
      // If billing_day > days in month, clamp to last day of month
      const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
      const targetDay = Math.min(sub.billing_day, daysInMonth);
      
      const targetDate = new Date(currentYear, currentMonth, targetDay);
      
      // If today is the target day, add a notification
      if (currentDay === targetDay) {
        notifications.push(`Hatırlatıcı: Bugün ${sub.name} aboneliğinizin (₺${sub.amount}) ödeme günü!`);
      }

      // Check if we already processed it this month
      let shouldProcess = false;
      if (!sub.last_processed_date) {
        // Never processed, and today is past or equal to target day
        if (today >= targetDate) {
          shouldProcess = true;
        }
      } else {
        const lastProcessed = new Date(sub.last_processed_date);
        // If last processed month/year is older than current month/year, and today >= targetDate
        if ((lastProcessed.getFullYear() < currentYear || lastProcessed.getMonth() < currentMonth) && today >= targetDate) {
          shouldProcess = true;
        }
      }

      if (shouldProcess) {
        // Add expense
        db.prepare("INSERT INTO expenses (amount, description, category) VALUES (?, ?, ?)").run(
          sub.amount,
          `${sub.name} Aboneliği (Otomatik)`,
          sub.category || 'Abonelik'
        );
        // Update last_processed_date
        const targetDateStr = targetDate.toISOString().split('T')[0];
        db.prepare("UPDATE subscriptions SET last_processed_date = ? WHERE id = ?").run(
          targetDateStr,
          sub.id
        );
        processedCount++;
      }
    }

    res.json({ success: true, processedCount, notifications });
  });

  // --- Market Data (Proxy for Yahoo Finance) ---
  app.get("/api/market/watchlist", async (req, res) => {
    const rows = db.prepare("SELECT symbol FROM watchlist ORDER BY id ASC").all() as { symbol: string }[];
    const symbols = rows.map(r => r.symbol);
    
    try {
      const promises = symbols.map(async (sym) => {
        try {
          const yfRes = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}`);
          if (!yfRes.ok) return null;
          const data = await yfRes.json();
          const meta = data.chart?.result?.[0]?.meta;
          if (!meta) return null;
          
          const price = meta.regularMarketPrice;
          const prevClose = meta.chartPreviousClose || meta.previousClose;
          let change = 0;
          if (price && prevClose) {
            change = ((price - prevClose) / prevClose) * 100;
          }
          
          return { symbol: sym, price, change };
        } catch (e) {
          return null;
        }
      });
      
      const results = (await Promise.all(promises)).filter(Boolean);
      res.json(results);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch watchlist" });
    }
  });

  app.post("/api/market/watchlist", (req, res) => {
    try {
      let { symbol } = req.body;
      if (!symbol) return res.status(400).json({ error: "Symbol required" });
      symbol = symbol.toUpperCase();
      if (!symbol.endsWith('.IS') && symbol !== 'XU100') {
        symbol += '.IS';
      } else if (symbol === 'XU100') {
        symbol = 'XU100.IS';
      }
      
      db.prepare("INSERT INTO watchlist (symbol) VALUES (?)").run(symbol);
      res.json({ success: true, symbol });
    } catch (e: any) {
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(400).json({ error: "Symbol already exists" });
      } else {
        res.status(500).json({ error: "Failed to add symbol" });
      }
    }
  });

  app.delete("/api/market/watchlist/:symbol", (req, res) => {
    try {
      const { symbol } = req.params;
      db.prepare("DELETE FROM watchlist WHERE symbol = ?").run(symbol);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: "Failed to delete symbol" });
    }
  });

  app.get("/api/market/:symbol", async (req, res) => {
    try {
      let symbol = req.params.symbol.toUpperCase();
      if (!symbol.endsWith('.IS')) {
        symbol += '.IS';
      }
      const yfRes = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`);
      if (!yfRes.ok) throw new Error("Failed to fetch");
      const data = await yfRes.json();
      const meta = data.chart?.result?.[0]?.meta;
      const price = meta?.regularMarketPrice;
      const prevClose = meta?.chartPreviousClose || meta?.previousClose;
      let change = 0;
      if (price && prevClose) {
        change = ((price - prevClose) / prevClose) * 100;
      }
      res.json({ symbol, price, change });
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch market data" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
