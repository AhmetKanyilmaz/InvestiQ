import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Profile } from '../types';
import { api } from '../services/apiClient';

interface ProfilesViewProps {
  profiles: Profile[];
  onRefresh: () => void;
}

export const ProfilesView = React.memo(function ProfilesView({ profiles, onRefresh }: ProfilesViewProps) {
  const [name, setName] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await api.addProfile(name.trim());
    setName('');
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    if (confirm('Bu profili ve ona ait tüm yatırımları silmek istediğinize emin misiniz?')) {
      await api.deleteProfile(id);
      onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-500 dark:from-white dark:to-slate-400">
        Hane Halkı Yönetimi
      </h2>
      <p className="text-slate-500 dark:text-slate-400">
        Halka arzlara eş-dost adına giriyorsanız, buradan profil ekleyerek yatırımları ayrıştırabilirsiniz.
      </p>

      <form
        onSubmit={handleAdd}
        className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50 flex gap-4 items-end"
      >
        <div className="flex-1">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Yeni Profil Adı</label>
          <input
            type="text"
            placeholder="Örn: Eşim, Kardeşim"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>
        <button
          type="submit"
          className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-md hover:shadow-lg px-6 py-2.5 rounded-xl font-medium transition-all flex items-center gap-2"
        >
          <Plus size={18} /> Ekle
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {profiles.map((p) => (
          <div
            key={p.id}
            className="bg-white/95 dark:bg-slate-900/95 p-5 rounded-xl shadow-lg border border-slate-200/60 dark:border-slate-700/50 flex items-center justify-between"
          >
            <div className="flex items-center gap-4">
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold ${
                  p.is_main
                    ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {p.name.charAt(0)}
              </div>
              <div>
                <h3 className="font-bold">{p.name}</h3>
                {p.is_main && (
                  <span className="text-xs bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-full font-medium">
                    Ana Profil
                  </span>
                )}
              </div>
            </div>
            {!p.is_main && (
              <button
                onClick={() => handleDelete(p.id)}
                className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors p-2"
                aria-label={`${p.name} profilini sil`}
              >
                <Trash2 size={18} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
});

export default ProfilesView;
