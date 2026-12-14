/**
 * Capacitor Android Storage Access Framework (SAF) & Permission Bridge
 * Handles runtime Android storage permission requests and native SAF directory / file creation.
 */

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    Filesystem?: {
      writeFile: (options: { path: string; data: string; directory: string; encoding?: string }) => Promise<{ uri: string }>;
      requestPermissions?: () => Promise<{ publicStorage: string }>;
    };
  };
}

export async function requestAndroidStoragePermission(): Promise<boolean> {
  const cap = typeof window !== 'undefined' ? (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor : undefined;
  if (cap?.isNativePlatform?.() && cap.Plugins?.Filesystem?.requestPermissions) {
    try {
      const res = await cap.Plugins.Filesystem.requestPermissions();
      return res.publicStorage === 'granted' || res.publicStorage === 'limited';
    } catch {
      return false;
    }
  }
  return true; // Web browser always permitted
}

export async function saveFileToAndroidDeviceOrWeb(blob: Blob, filename: string): Promise<boolean> {
  const cap = typeof window !== 'undefined' ? (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor : undefined;

  // 1. Try native Capacitor Filesystem if running as Android APK
  if (cap?.isNativePlatform?.() && cap.Plugins?.Filesystem) {
    try {
      const hasPermission = await requestAndroidStoragePermission();
      if (!hasPermission) {
        throw new Error('Storage permission denied on Android device.');
      }

      // Convert blob to base64
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result ?? '');
          const comma = res.indexOf(',');
          resolve(comma > -1 ? res.slice(comma + 1) : res);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      await cap.Plugins.Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory: 'DOWNLOADS' as unknown as string,
      });
      return true;
    } catch {
      // Fallback to standard web object URL download below if native filesystem plugin encounters an issue
    }
  }

  // 2. Standard Web & Capacitor WebView anchor download fallback
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
