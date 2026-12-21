import React, { useState, useRef, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Plus,
  Trash2,
  AlertCircle,
  MonitorPlay,
  Music,
  Youtube,
  Package,
  Tv,
  Sparkles,
} from 'lucide-react';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import type { Budget, Expense, OpportunityCost, Subscription } from '../types';
import { api } from '../services/apiClient';
import { evaluateBudgetStatus, getNextBillingDate, parseAppDate } from '../utils/financialCalculations';

const POPULAR_SUBSCRIPTIONS = [
  { name: 'Netflix', color: 'bg-red-600', icon: MonitorPlay },
  { name: 'Spotify', color: 'bg-green-500', icon: Music },
  { name: 'YouTube Premium', color: 'bg-red-500', icon: Youtube },
  { name: 'Amazon Prime', color: 'bg-blue-500', icon: Package },
  { name: 'Exxen', color: 'bg-yellow-500', icon: Tv },
  { name: 'Disney+', color: 'bg-blue-700', icon: Sparkles },
];

const EXPENSE_CATEGORIES = [
  'Market & Gıda',
  'Yeme & İçme (Restoran/Kafe)',
  'Ulaşım & Araç',
  'Eğlence & Sosyal',
  'Fatura & Aidat',
  'Giyim & Kozmetik',
  'Sağlık',
  'Eğitim',
  'Ev & Eşya',
  'Tatil & Seyahat',
  'Teknoloji & Elektronik',
  'Diğer',
];

interface ExpensesViewProps {
  expenses: Expense[];
  subscriptions: Subscription[];
  budgets: Budget[];
  onRefresh: () => void;
}

export const ExpensesView = React.memo(function ExpensesView({
  expenses,
  subscriptions,
  budgets,
  onRefresh,
}: ExpensesViewProps) {
  const [subTab, setSubTab] = useState<'expenses' | 'subscriptions' | 'budgets'>('expenses');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [billingDay, setBillingDay] = useState('1');
  const [lastOppCost, setLastOppCost] = useState<OpportunityCost | null>(null);
  const [budgetWarning, setBudgetWarning] = useState<string | null>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) return;

    if (subTab === 'subscriptions') {
      await api.addSubscription({
        name: description.trim() || 'Yeni Abonelik',
        amount: numAmount,
        category: 'Abonelik',
        billing_day: Number(billingDay),
      });
    } else if (subTab === 'budgets') {
      await api.addBudget({
        category,
        limit_amount: numAmount,
      });
    } else {
      const res = await api.addExpense({
        amount: numAmount,
        description: description.trim() || category,
        category,
      });

      setLastOppCost(res?.opportunity_cost ?? null);
      setBudgetWarning(res?.budget_warning ?? null);
    }

    setAmount('');
    setDescription('');
    setBillingDay('1');
    onRefresh();
  };

  const handleDeleteExpense = async (id: number) => {
    await api.deleteExpense(id);
    onRefresh();
  };

  const handleDeleteSubscription = async (id: number) => {
    await api.deleteSubscription(id);
    onRefresh();
  };

  const handleDeleteBudget = async (id: number) => {
    await api.deleteBudget(id);
    onRefresh();
  };

  const handleTemplateClick = (name: string) => {
    setDescription(`${name} Aboneliği`);
    setCategory('Abonelik');
    setAmount('');
    amountInputRef.current?.focus();
  };

  const filteredExpenses = useMemo(
    () =>
      expenses.filter((e) =>
        subTab === 'subscriptions' ? e.category === 'Abonelik' : e.category !== 'Abonelik'
      ),
    [expenses, subTab]
  );

  const budgetStatuses = useMemo(
    () => budgets.map((budget) => evaluateBudgetStatus(budget, expenses)),
    [budgets, expenses]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">
          Harcamalar & Fırsat Maliyeti
        </h2>
        <div className="flex bg-slate-200 dark:bg-slate-700 p-1 rounded-xl">
          <button
            onClick={() => {
              setSubTab('expenses');
              setCategory(EXPENSE_CATEGORIES[0]);
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              subTab === 'expenses'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Harcamalar
          </button>
          <button
            onClick={() => {
              setSubTab('subscriptions');
              setCategory('Abonelik');
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              subTab === 'subscriptions'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Aboneliklerim
          </button>
          <button
            onClick={() => {
              setSubTab('budgets');
              setCategory(EXPENSE_CATEGORIES[0]);
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              subTab === 'budgets'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Bütçeler
          </button>
        </div>
      </div>

      {budgetWarning && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 p-4 rounded-xl flex items-start gap-4"
        >
          <div className="text-rose-500 dark:text-rose-400 mt-1">
            <AlertCircle size={24} />
          </div>
          <div>
            <h3 className="font-bold text-rose-800 dark:text-rose-300">Bütçe Uyarısı</h3>
            <p className="text-rose-700 dark:text-rose-400 mt-1">{budgetWarning}</p>
          </div>
        </motion.div>
      )}

      {lastOppCost && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 rounded-xl flex items-start gap-4"
        >
          <div className="text-amber-500 dark:text-amber-400 mt-1">
            <AlertCircle size={24} />
          </div>
          <div>
            <h3 className="font-bold text-amber-800 dark:text-amber-300">Fırsat Maliyeti Analizi</h3>
            <p className="text-amber-700 dark:text-amber-400 mt-1">
              {lastOppCost.lots > 0 ? (
                <>
                  Bu harcama yerine <strong>{lastOppCost.stock}</strong> hissesi alsaydınız, güncel fiyatıyla (₺
                  {lastOppCost.price.toFixed(2)}) yaklaşık <strong>{lastOppCost.lots} lot</strong> alabilirdiniz!
                </>
              ) : (
                <>
                  Bu tutarı harcamak yerine <strong>₺{lastOppCost.needed?.toFixed(2)}</strong> daha biriktirseydiniz,
                  güncel fiyatıyla (₺{lastOppCost.price.toFixed(2)}) <strong>1 lot {lastOppCost.stock}</strong> hissesi
                  alabilirdiniz!
                </>
              )}
            </p>
          </div>
        </motion.div>
      )}

      {subTab === 'subscriptions' && (
        <div className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50">
          <h3 className="text-lg font-bold mb-4">Popüler Abonelikler (Seç ve Fiyat Gir)</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {POPULAR_SUBSCRIPTIONS.map((sub) => {
              const Icon = sub.icon;
              return (
                <button
                  key={sub.name}
                  type="button"
                  onClick={() => handleTemplateClick(sub.name)}
                  className="flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200/50 dark:border-slate-700/50 bg-slate-50/70 dark:bg-slate-800/50 hover:border-emerald-500/50 transition-all group"
                >
                  <div
                    className={`w-12 h-12 rounded-full ${sub.color} flex items-center justify-center text-white mb-3 shadow-sm group-hover:scale-105 transition-transform`}
                  >
                    <Icon size={24} />
                  </div>
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-300 text-center">{sub.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50 grid grid-cols-1 md:grid-cols-12 gap-4"
      >
        <div className="md:col-span-3">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Tutar (₺)</label>
          <input
            ref={amountInputRef}
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Örn: 500"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>

        {subTab !== 'subscriptions' && (
          <div className={subTab === 'budgets' ? 'md:col-span-6' : 'md:col-span-3'}>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Kategori</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

        {subTab !== 'budgets' && (
          <div className={subTab === 'subscriptions' ? 'md:col-span-4' : 'md:col-span-3'}>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {subTab === 'subscriptions' ? 'Abonelik Adı' : 'Açıklama'}
            </label>
            <input
              type="text"
              placeholder={subTab === 'subscriptions' ? 'Örn: Netflix Aboneliği' : 'Örn: Market Alışverişi'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
        )}

        {subTab === 'subscriptions' && (
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ödeme Günü</label>
            <select
              value={billingDay}
              onChange={(e) => setBillingDay(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            >
              {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                <option key={day} value={day}>
                  Ayın {day}. günü
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-end md:col-span-3">
          <button
            type="submit"
            className="w-full bg-gradient-to-r from-slate-800 to-slate-900 dark:from-white dark:to-slate-200 hover:from-slate-700 hover:to-slate-800 dark:hover:from-slate-100 dark:hover:to-white text-white dark:text-slate-900 shadow-md hover:shadow-lg px-6 py-2.5 rounded-xl font-medium transition-all flex items-center justify-center gap-2"
          >
            <Plus size={18} />{' '}
            {subTab === 'subscriptions'
              ? 'Abonelik Ekle'
              : subTab === 'budgets'
              ? 'Bütçe Ekle/Güncelle'
              : 'Harcama Ekle'}
          </button>
        </div>
      </form>

      <div className="bg-white/95 dark:bg-slate-900/95 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50 overflow-hidden">
        <div className="overflow-x-auto">
          {subTab === 'expenses' ? (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="p-4">Tarih</th>
                  <th className="p-4">Kategori</th>
                  <th className="p-4">Açıklama</th>
                  <th className="p-4">Tutar</th>
                  <th className="p-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredExpenses.map((expense) => (
                  <tr key={expense.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="p-4 text-slate-500 dark:text-slate-400">
                      {format(parseAppDate(expense.created_at), 'dd MMM yyyy HH:mm', { locale: tr })}
                    </td>
                    <td className="p-4 font-medium text-slate-600 dark:text-slate-400">{expense.category}</td>
                    <td className="p-4 font-medium">{expense.description}</td>
                    <td className="p-4 font-bold text-rose-500">
                      ₺{expense.amount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => handleDeleteExpense(expense.id)}
                        className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors p-2"
                        aria-label="Harcamayı sil"
                      >
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredExpenses.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400">
                      Henüz harcama eklenmemiş.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : subTab === 'subscriptions' ? (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="p-4">Abonelik Adı</th>
                  <th className="p-4">Ödeme Günü</th>
                  <th className="p-4">Sonraki Ödeme</th>
                  <th className="p-4">Tutar</th>
                  <th className="p-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {subscriptions.map((sub) => {
                  const nextDate = getNextBillingDate(sub.billing_day);
                  return (
                    <tr key={sub.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="p-4 font-medium">{sub.name}</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">Ayın {sub.billing_day}. günü</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">
                        {format(nextDate, 'dd MMMM yyyy', { locale: tr })}
                      </td>
                      <td className="p-4 font-bold text-rose-500">
                        ₺{sub.amount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => handleDeleteSubscription(sub.id)}
                          className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors p-2"
                          aria-label="Aboneliği sil"
                        >
                          <Trash2 size={18} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {subscriptions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400">
                      Henüz abonelik eklenmemiş.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <div className="p-5">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {budgetStatuses.map(({ budget, spent, remaining, progressPercent, isNearLimit, isExceeded }) => (
                  <div
                    key={budget.id}
                    className="bg-slate-50/80 dark:bg-slate-900/80 p-4 rounded-xl border border-slate-200/60 dark:border-slate-700/50 relative group"
                  >
                    <button
                      onClick={() => handleDeleteBudget(budget.id)}
                      className="absolute top-2 right-2 text-slate-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                      aria-label="Bütçeyi sil"
                    >
                      <Trash2 size={16} />
                    </button>
                    <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2">{budget.category}</h4>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-500 dark:text-slate-400">Harcanan: ₺{spent.toFixed(2)}</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Limit: ₺{budget.limit_amount.toFixed(2)}
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2.5 mb-2">
                      <div
                        className={`h-2.5 rounded-full ${
                          isExceeded ? 'bg-rose-500' : isNearLimit ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center mt-2">
                      <span
                        className={`text-xs font-medium ${
                          isExceeded ? 'text-rose-500' : isNearLimit ? 'text-amber-500' : 'text-emerald-500'
                        }`}
                      >
                        %{progressPercent.toFixed(1)} • Kalan: ₺{remaining.toFixed(2)}
                      </span>
                      {isNearLimit && (
                        <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                          <AlertCircle size={12} /> Limite yaklaştınız
                        </span>
                      )}
                      {isExceeded && (
                        <span className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                          <AlertCircle size={12} /> Limit aşıldı!
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {budgetStatuses.length === 0 && (
                  <div className="col-span-full py-8 text-center text-slate-500 dark:text-slate-400">
                    Henüz bütçe limiti eklenmemiş. Yukarıdan kategori bazlı bütçe ekleyebilirsiniz.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default ExpensesView;
