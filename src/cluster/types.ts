export type DeviceRole = 'coordinator' | 'worker';
export type DeviceConnectionState = 'discovered' | 'connected' | 'ready' | 'executing' | 'offline';

export interface LocalResourceSnapshot {
  timestamp: number;
  cpuLogicalCores: number | null;
  deviceMemoryApproxGb: number | null; // navigator.deviceMemory (coarse browser hint, NOT exact physical free RAM)
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
  batteryLevelPercent: number | null;
  batteryCharging: boolean | null;
  thermalCelsius: number | null; // Unavailable in standard WebView; populated via Android native Thermal API in Phase 2
  platformLabel: string;
}

export interface NetworkSnapshot {
  online: boolean;
  effectiveType: string | null;
  downlinkMbps: number | null;
  rttMs: number | null;
  transportMode: 'web' | 'capacitor-android';
}

export interface ClusterNode {
  nodeId: string;
  deviceName: string;
  role: DeviceRole;
  host: string | null;
  port: number | null;
  state: DeviceConnectionState;
  resources: LocalResourceSnapshot;
  lastHeartbeatAt: number;
  isLocalDevice: boolean;
  workerSoftwareVerified: boolean;
}

export interface ClusterTask {
  taskId: string;
  kind: string;
  targetNodeId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  createdAt: number;
}
