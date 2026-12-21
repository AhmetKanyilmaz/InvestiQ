import React, { useState, useEffect } from 'react';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { motion, AnimatePresence } from 'motion/react';
import { Settings, Wifi, WifiOff, RefreshCw, Check, AlertCircle } from 'lucide-react';
import { ConnectionMode, getApiBaseUrl, getConnectionMode, setConnectionSettings } from '../services/apiClient';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export const SettingsModal = React.memo(function SettingsModal({ isOpen, onClose, onSaved }: SettingsModalProps) {
  const [tempMode, setTempMode] = useState<ConnectionMode>(getConnectionMode());
  const [tempUrl, setTempUrl] = useState(() => getApiBaseUrl());
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTempMode(getConnectionMode());
      setTempUrl(getApiBaseUrl());
      setTestResult(null);
    }
  }, [isOpen]);

  const testServerConnection = async () => {
    setTesting(true);
    setTestResult(null);
    const cleanUrl = tempUrl.trim().replace(/\/$/, '');
    if (!cleanUrl && window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
      setTestResult({ success: false, message: 'Lütfen geçerli bir sunucu API adresi girin.' });
      setTesting(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    try {
      let ok = false;
      let status = 0;
      const healthUrl = `${cleanUrl}/api/health`;
      if (Capacitor.isNativePlatform() && /^https?:\/\//i.test(healthUrl)) {
        const nativeRes = await CapacitorHttp.get({
          url: healthUrl,
          headers: { Accept: 'application/json' },
          connectTimeout: 6000,
          readTimeout: 6000,
        });
        status = nativeRes.status;
        ok = status >= 200 && status < 300;
      } else {
        const res = await fetch(healthUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        status = res.status;
        ok = res.ok;
      }
      if (ok) {
        setTestResult({ success: true, message: 'Bağlantı Başarılı! Sunucu aktif ve yanıt veriyor.' });
      } else {
        setTestResult({ success: false, message: `Sunucu hata kodu döndürdü: ${status}` });
      }
    } catch {
      setTestResult({
        success: false,
        message: 'Bağlantı Başarısız! Sunucuya erişilemiyor. Lütfen adresi veya Wi-Fi ağınızı kontrol edin.',
      });
    } finally {
      clearTimeout(timeoutId);
      setTesting(false);
    }
  };

  const handleSave = () => {
    setConnectionSettings(tempMode, tempUrl);
    setTestResult(null);
    onSaved();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.15 }}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 relative text-slate-800 dark:text-slate-100"
          >
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
              <Settings className="text-emerald-500" />
              Bağlantı Ayarları
            </h3>

            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
              Telefonunuzda veya çevrimdışı ortamlarda çalışırken verilerinizin nereye kaydedileceğini seçin.
            </p>

            <div className="grid grid-cols-2 gap-3 mb-5">
              <button
                type="button"
                onClick={() => setTempMode('offline')}
                className={`p-3 rounded-2xl border-2 flex flex-col items-center text-center gap-1.5 transition-all ${
                  tempMode === 'offline'
                    ? 'border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-400'
                }`}
              >
                <WifiOff size={24} className={tempMode === 'offline' ? 'text-amber-500' : 'text-slate-400'} />
                <span className="text-xs font-bold">Çevrimdışı (Cihaz)</span>
                <span className="text-[10px] opacity-85 leading-tight">Veriler yerel saklanır. Sunucu gerekmez.</span>
              </button>

              <button
                type="button"
                onClick={() => setTempMode('cloud')}
                className={`p-3 rounded-2xl border-2 flex flex-col items-center text-center gap-1.5 transition-all ${
                  tempMode === 'cloud'
                    ? 'border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-400'
                }`}
              >
                <Wifi size={24} className={tempMode === 'cloud' ? 'text-emerald-500' : 'text-slate-400'} />
                <span className="text-xs font-bold">Çevrimiçi (Sunucu)</span>
                <span className="text-[10px] opacity-85 leading-tight">Kendi sunucunuzdaki veritabanına bağlanır.</span>
              </button>
            </div>

            {tempMode === 'cloud' && (
              <div className="space-y-4 mb-5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                    Sunucu API Adresi (URL)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={tempUrl}
                      onChange={(e) => setTempUrl(e.target.value)}
                      placeholder="Örn: http://192.168.1.50:3000"
                      className="flex-1 px-4 py-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={testServerConnection}
                      disabled={testing}
                      className="px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1"
                    >
                      {testing ? <RefreshCw size={14} className="animate-spin" /> : 'Test'}
                    </button>
                  </div>
                </div>

                {testResult && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                      testResult.success
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                        : 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                    }`}
                  >
                    {testResult.success ? <Check size={16} /> : <AlertCircle size={16} />}
                    <span className="leading-snug">{testResult.message}</span>
                  </div>
                )}

                <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                    Android Telefon İpuçları:
                  </span>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    1. Yerel ağdaki sunucunuz için IP adresini girin (örn: <code className="bg-slate-200 dark:bg-slate-800 px-1 rounded">http://192.168.1.50:3000</code>).<br />
                    2. Android Emülatör için <code className="bg-slate-200 dark:bg-slate-800 px-1 rounded">http://10.0.2.2:3000</code> kullanın.<br />
                    3. Otomatik bulut senkronizasyonu yoktur; çevrimdışı ve sunucu verileri ayrıdır.
                  </p>
                </div>
              </div>
            )}

            {tempMode === 'offline' && (
              <div className="bg-amber-500/10 text-amber-700 dark:text-amber-300 p-4 rounded-2xl text-xs border border-amber-500/20 mb-5 flex items-start gap-2.5">
                <AlertCircle size={18} className="shrink-0 mt-0.5 text-amber-500" />
                <div>
                  <p className="font-bold mb-0.5">Yerel Çevrimdışı Depolama</p>
                  <p className="leading-relaxed opacity-90">
                    Portföy, gelir, gider, bütçe ve abonelik verileriniz cihazınızda yerel olarak saklanır. İnternet yalnızca güncel piyasa fiyatları için kullanılır.
                  </p>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold rounded-2xl text-sm transition-colors"
              >
                Kapat
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-2xl text-sm transition-colors shadow-lg shadow-emerald-500/20"
              >
                Kaydet ve Yenile
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
});
