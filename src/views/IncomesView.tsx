import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import type { Income } from '../types';
import { api } from '../services/apiClient';
import { parseAppDate } from '../utils/financialCalculations';

const INCOME_CATEGORIES = [
  'Maaş',
  'Kira Geliri',
  'Yatırım Getirisi',
  'Ek İş / Freelance',
  'Borç Ödemesi',
  'Diğer',
];

interface IncomesViewProps {
  incomes: Income[];
  onRefresh: () => void;
}

export const IncomesView = React.memo(function IncomesView({ incomes, onRefresh }: IncomesViewProps) {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(INCOME_CATEGORIES[0]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) return;

    await api.addIncome({
      amount: numAmount,
      description: description.trim() || category,
      category,
    });

    setAmount('');
    setDescription('');
    setCategory(INCOME_CATEGORIES[0]);
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    await api.deleteIncome(id);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">
        Gelirler
      </h2>

      <form
        onSubmit={handleAdd}
        className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50 grid grid-cols-1 md:grid-cols-4 gap-4"
      >
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Tutar (₺)</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Örn: 50000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Kategori</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          >
            {INCOME_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Açıklama</label>
          <input
            type="text"
            placeholder="Örn: Maaş, Kira Geliri"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            className="w-full bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-md hover:shadow-lg px-6 py-2.5 rounded-xl font-medium transition-all flex items-center justify-center gap-2"
          >
            <Plus size={18} /> Gelir Ekle
          </button>
        </div>
      </form>

      <div className="bg-white/95 dark:bg-slate-900/95 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50 overflow-hidden">
        <div className="overflow-x-auto">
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
              {incomes.map((income) => (
                <tr key={income.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <td className="p-4 text-slate-500 dark:text-slate-400">
                    {format(parseAppDate(income.created_at), 'dd MMM yyyy HH:mm', { locale: tr })}
                  </td>
                  <td className="p-4 font-medium text-slate-600 dark:text-slate-400">{income.category || 'Maaş'}</td>
                  <td className="p-4 font-medium">{income.description}</td>
                  <td className="p-4 font-bold text-emerald-600">
                    ₺{income.amount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => handleDelete(income.id)}
                      className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors p-2"
                      aria-label="Geliri sil"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
              {incomes.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400">
                    Henüz gelir eklenmemiş.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
});

export default IncomesView;
