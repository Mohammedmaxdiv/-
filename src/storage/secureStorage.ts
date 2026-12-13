import type { ApiKeyEntry } from '@/src/types';
import { dbStorage } from '@/src/storage/indexedDb';

interface NativeSecureStoragePlugin {
  saveKeys(options: { payload: string }): Promise<void>;
  loadKeys(): Promise<{ payload: string | null }>;
  isHardwareBacked(): Promise<{ backed: boolean; mechanism: string }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    AetherSecureStorage?: NativeSecureStoragePlugin;
  };
}

function getNativePlugin(): NativeSecureStoragePlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  if (cap?.isNativePlatform?.() && cap.Plugins?.AetherSecureStorage) {
    return cap.Plugins.AetherSecureStorage;
  }
  return null;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) {
    return '••••' + trimmed.slice(-2);
  }
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

export const secureKeyStorage = {
  getStorageBackendInfo(): { isNativeAndroidKeystore: boolean; label: string } {
    const plugin = getNativePlugin();
    if (plugin) {
      return {
        isNativeAndroidKeystore: true,
        label: 'Android Keystore (EncryptedSharedPreferences)',
      };
    }
    return {
      isNativeAndroidKeystore: false,
      label: 'Browser IndexedDB (Local Sandbox)',
    };
  },

  async loadAllKeys(): Promise<ApiKeyEntry[]> {
    const native = getNativePlugin();
    if (native) {
      try {
        const res = await native.loadKeys();
        if (res?.payload) {
          const parsed = JSON.parse(res.payload) as ApiKeyEntry[];
          return parsed.sort((a, b) => a.priority - b.priority || a.createdAt - b.createdAt);
        }
        return [];
      } catch {
        // Fallback to IndexedDB if native bridge fails
      }
    }
    return dbStorage.listApiKeys();
  },

  async saveAllKeys(keys: ApiKeyEntry[]): Promise<void> {
    const native = getNativePlugin();
    if (native) {
      await native.saveKeys({ payload: JSON.stringify(keys) });
      // Never store raw secrets in IndexedDB when native Keystore succeeds; store only masked metadata if needed.
      return;
    }
    // In browser preview, persist entries in IndexedDB
    const existing = await dbStorage.listApiKeys();
    const nextIds = new Set(keys.map((k) => k.id));
    for (const old of existing) {
      if (!nextIds.has(old.id)) {
        await dbStorage.deleteApiKey(old.id);
      }
    }
    for (const entry of keys) {
      await dbStorage.saveApiKey(entry);
    }
  },
};
