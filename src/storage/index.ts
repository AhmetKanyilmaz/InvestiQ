import { Capacitor } from '@capacitor/core';
import type { LocalStorageAdapter } from './types';
import { WebStorageAdapter } from './webStorageAdapter';

let activeAdapterPromise: Promise<LocalStorageAdapter> | null = null;

/**
 * Selects the appropriate offline storage adapter:
 * - Native Android/iOS (Capacitor): SQLite via @capacitor-community/sqlite with lossless localStorage migration.
 * - Web / Fallback (if SQLite init fails): WebStorageAdapter (localStorage), preserving all existing data.
 */
export function getLocalStorageAdapter(): Promise<LocalStorageAdapter> {
  if (!activeAdapterPromise) {
    activeAdapterPromise = (async () => {
      if (Capacitor.isNativePlatform()) {
        try {
          const { SqliteStorageAdapter } = await import('./sqliteAdapter');
          const sqliteAdapter = new SqliteStorageAdapter();
          await sqliteAdapter.init();
          return sqliteAdapter;
        } catch (err) {
          console.error('SQLite initialization failed, falling back to localStorage safely:', err);
        }
      }
      const webAdapter = new WebStorageAdapter();
      await webAdapter.init();
      return webAdapter;
    })();
  }
  return activeAdapterPromise;
}

export function resetLocalStorageAdapterForTests(): void {
  activeAdapterPromise = null;
}
