export type ProviderId = 'gemini' | 'grok' | 'local';

export type AppPage = 'chat' | 'chats' | 'multi-device' | 'api-keys' | 'files' | 'settings';

export type AppLanguage = 'ar' | 'en';
export type AppTheme = 'light' | 'dark';

export type KeyStatus = 'untested' | 'valid' | 'quota_exceeded' | 'invalid' | 'error';

export interface ApiKeyEntry {
  id: string;
  providerId: Exclude<ProviderId, 'local'>;
  label: string;
  secretKey: string;
  maskedPreview: string;
  enabled: boolean;
  priority: number; // Lower number = higher priority (1 is highest)
  status: KeyStatus;
  lastError?: string;
  lastTestedAt?: number;
  lastUsedAt?: number;
  createdAt: number;
}

export interface ModelInfo {
  id: string;
  providerId: ProviderId;
  name: string;
  contextWindowTokens: number;
  supportsStreaming: boolean;
  supportsVision: boolean;
  phaseAvailable: boolean;
  descriptionAr: string;
  descriptionEn: string;
}

export interface MessageAttachment {
  fileId: string;
  name: string;
  mimeType: string;
  category: FileCategory;
  sizeBytes: number;
}

export interface ToolActivityItem {
  id: string;
  toolName: string;
  label: string;
  detail?: string;
  status: 'running' | 'completed' | 'error';
}

export interface GeneratedArtifact {
  id: string;
  fileId?: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  format?: string;
  source: 'ai_created' | 'web_download' | 'archive_extract';
  sourceUrl?: string;
  downloadUrl?: string;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinkingContent?: string;
  thinkingDurationMs?: number;
  toolActivities?: ToolActivityItem[];
  generatedArtifacts?: GeneratedArtifact[];
  createdAt: number;
  providerId?: ProviderId;
  modelId?: string;
  attachments?: MessageAttachment[];
  isError?: boolean;
  errorCode?: string;
  tokenEstimate?: number;
  usedKeyId?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  providerId: ProviderId;
  modelId: string;
  contextSummary?: string;
  summarizedUpToIndex?: number;
  estimatedTokens: number;
}

export type FileCategory =
  | 'document'
  | 'code'
  | 'data'
  | 'image'
  | 'archive'
  | 'unknown';

export type FileParseStatus =
  | 'parsed'
  | 'partial'
  | 'unsupported'
  | 'blocked_security'
  | 'error';

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  sizeBytes?: number;
  compressedSizeBytes?: number;
  extension?: string;
  children?: FileTreeNode[];
}

export interface ProjectAnalysis {
  detectedLanguages: string[];
  primaryLanguage?: string;
  configFiles: string[];
  dependencyFiles: string[];
  totalFiles: number;
  totalDirs: number;
}

export interface StoredFile {
  id: string;
  name: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  category: FileCategory;
  parseStatus: FileParseStatus;
  parseMessage?: string;
  extractedText?: string;
  imageDataUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
  archiveTree?: FileTreeNode[];
  projectAnalysis?: ProjectAnalysis;
  rawBlob?: Blob;
  createdAt: number;
}

export interface AppSettings {
  language: AppLanguage;
  theme: AppTheme;
  defaultProviderId: ProviderId;
  defaultModelId: string;
  systemPrompt: string;
  streamingEnabled: boolean;
  showThinkingProcess: boolean;
  autoSummarizeContext: boolean;
  contextThresholdRatio: number; // e.g. 0.78
  useServerGeminiFallback: boolean;
}

export interface StreamEvent {
  type:
    | 'thought_delta'
    | 'delta'
    | 'tool_start'
    | 'tool_end'
    | 'artifact_created'
    | 'done'
    | 'error'
    | 'key_rotated';
  text?: string;
  toolCallId?: string;
  toolName?: string;
  toolLabel?: string;
  toolDetail?: string;
  toolStatus?: 'running' | 'completed' | 'error';
  artifact?: GeneratedArtifact & { base64?: string };
  error?: string;
  errorCode?: 'QUOTA_EXCEEDED' | 'INVALID_KEY' | 'NETWORK' | 'BAD_REQUEST' | 'PROVIDER_ERROR' | 'ABORTED';
  rotatedFromKeyId?: string;
  rotatedToKeyId?: string;
  usedKeyId?: string;
}
