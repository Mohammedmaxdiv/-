import { useEffect, useState } from 'react';
import { Cpu, HardDrive, Info, Network, RefreshCw, Shield } from 'lucide-react';
import { useAppStore } from '@/src/stores/useAppStore';
import { clusterManager } from '@/src/cluster/ClusterManager';
import { distributedInferenceCoordinator } from '@/src/inference/DistributedInferenceCoordinator';
import type { LocalResourceSnapshot, NetworkSnapshot } from '@/src/cluster/types';
import { t } from '@/src/utils/i18n';

export function MultiDevicePage() {
  const lang = useAppStore((s) => s.settings.language);
  const [resources, setResources] = useState<LocalResourceSnapshot | null>(null);
  const [network, setNetwork] = useState<NetworkSnapshot | null>(null);

  const sampleNow = async () => {
    const [res, net] = await Promise.all([
      clusterManager.resourceMonitor.sampleLocalResources(),
      Promise.resolve(clusterManager.networkMonitor.getSnapshot()),
    ]);
    setResources(res);
    setNetwork(net);
  };

  useEffect(() => {
    void sampleNow();
  }, []);

  const clusterModules = clusterManager.getModuleReadiness();
  const inferenceModules = distributedInferenceCoordinator.getModuleStatus();

  const unavailableLabel = lang === 'ar' ? 'غير متاح في بيئة المتصفح' : 'Unavailable in browser runtime';

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {t(lang, 'multiDeviceTitle')}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t(lang, 'multiDeviceSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void sampleNow()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
            <span>{lang === 'ar' ? 'تحديث القياسات الفعلية' : 'Refresh Telemetry'}</span>
          </button>
        </div>

        {/* Honest Phase 1 Boundary Notice */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Info className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span>{t(lang, 'phase1BoundaryTitle')}</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {t(lang, 'phase1BoundaryBody')}
          </p>
          <p className="mt-3 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
            {t(lang, 'honestRamNote')}
          </p>
        </div>

        {/* Real Local Device Telemetry */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">
            {t(lang, 'localDeviceTelemetry')}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Cpu className="h-4 w-4" />
                <span>{lang === 'ar' ? 'الأنوية المنطقية للمعالج' : 'CPU Logical Cores'}</span>
              </div>
              <div className="mt-2 tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                {resources?.cpuLogicalCores ?? unavailableLabel}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <HardDrive className="h-4 w-4" />
                <span>{lang === 'ar' ? 'تلميح ذاكرة المتصفح (deviceMemory)' : 'Browser Device Memory Hint'}</span>
              </div>
              <div className="mt-2 tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                {resources?.deviceMemoryApproxGb != null
                  ? `~${resources.deviceMemoryApproxGb} GB`
                  : unavailableLabel}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Network className="h-4 w-4" />
                <span>{lang === 'ar' ? 'حالة الشبكة المحلية' : 'Network State'}</span>
              </div>
              <div className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
                {network?.online
                  ? lang === 'ar'
                    ? 'متصل'
                    : 'Online'
                  : lang === 'ar'
                  ? 'غير متصل'
                  : 'Offline'}
                {network?.effectiveType ? ` (${network.effectiveType})` : ''}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'البطارية' : 'Battery'}
              </div>
              <div className="mt-2 tabular-nums text-sm font-medium text-slate-900 dark:text-white">
                {resources?.batteryLevelPercent != null
                  ? `${resources.batteryLevelPercent}% ${resources.batteryCharging ? '⚡' : ''}`
                  : unavailableLabel}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'درجة حرارة المعالج' : 'Thermal Sensor'}
              </div>
              <div className="mt-2 text-sm font-medium text-slate-500 dark:text-slate-400">
                {resources?.thermalCelsius != null
                  ? `${resources.thermalCelsius}°C`
                  : lang === 'ar'
                  ? 'يتطلب Android Native (المرحلة 2)'
                  : 'Requires Android Native (Phase 2)'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Shield className="h-4 w-4" />
                <span>{lang === 'ar' ? 'أمان المفاتيح' : 'Key Isolation'}</span>
              </div>
              <div className="mt-2 text-sm font-medium text-teal-700 dark:text-teal-400">
                {lang === 'ar' ? 'لا تُرسل المفاتيح للأقران' : 'Keys excluded from peer sync'}
              </div>
            </div>
          </div>
        </section>

        {/* Architecture Readiness */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
          <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t(lang, 'architectureReadiness')}
            </h2>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {[...clusterModules, ...inferenceModules].map((mod) => (
              <div
                key={mod.name}
                className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
              >
                <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                  {mod.name}
                </span>
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span>{mod.phase}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {mod.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
