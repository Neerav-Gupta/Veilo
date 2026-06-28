export interface Project {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  modifiedAt: string;
  files: ProjectFile[];
  encryptionEnabled: boolean;
  carriers: CarrierImage[];
  algorithm: StegAlgorithm;
  tags: string[];
  totalSize: number;
  status: 'active' | 'encoded' | 'archived';
}

export interface ProjectFile {
  id: string;
  name: string;
  path: string;
  size: number;
  type: string;
  hash?: string;
  addedAt: string;
}

export interface CarrierImage {
  id: string;
  name: string;
  path: string;
  size: number;
  width: number;
  height: number;
  capacity: number; // bytes
  usedCapacity: number;
  psnr?: number;
  ssim?: number;
  outputPath?: string;
  originalFormat?: string;
  encodedSize?: number;
  encodedAt?: string;
  groupId?: string;
  partIndex?: number;
  totalParts?: number;
}

export type StegAlgorithm =
  | 'lsb'
  | 'lsb-random'
  | 'lsb-edge'
  | 'dct'
  | 'dwt';

export interface EncryptionConfig {
  enabled: boolean;
  algorithm: 'AES-256-GCM';
  keyDerivation: 'PBKDF2';
  iterations: number;
}

export interface ExperimentConfig {
  id: string;
  name: string;
  algorithms: StegAlgorithm[];
  imageSizes: string[];
  payloadSizes: number[];
  iterations: number;
  createdAt: string;
}

export interface ExperimentResult {
  id: string;
  experimentId: string;
  algorithm: StegAlgorithm;
  imageSize: string;
  payloadSize: number;
  encodeTime: number; // ms
  decodeTime: number; // ms
  psnr: number;
  ssim: number;
  compressionRatio: number;
  success: boolean;
  error?: string;
  timestamp: string;
}

export interface BenchmarkResult {
  algorithm: StegAlgorithm;
  avgEncodeTime: number;
  avgDecodeTime: number;
  avgPSNR: number;
  avgSSIM: number;
  avgCompressionRatio: number;
  successRate: number;
  throughput: number; // bytes/sec
}

export interface CapacityAnalysis {
  totalPixels: number;
  availableBytes: number;
  requiredBytes: number;
  usagePercent: number;
  canFit: boolean;
  bitsPerChannel: number;
}

export interface HistogramData {
  channel: 'R' | 'G' | 'B';
  original: number[];
  encoded: number[];
}

export interface EntropyAnalysis {
  originalEntropy: number;
  encodedEntropy: number;
  difference: number;
  detectabilityScore: number; // 0-100, lower is better
}

export interface NotificationTypePrefs {
  success: boolean;
  error: boolean;
  warning: boolean;
  info: boolean;
}

export interface AppSettings {
  theme: 'dark' | 'light' | 'system';
  vaultName: string;
  autoLockMinutes: number;
  defaultAlgorithm: StegAlgorithm;
  defaultEncryption: boolean;
  dataDir: string;
  notifications: boolean;
  notificationTypes: NotificationTypePrefs;
  compressionEnabled: boolean;
  cipher: string;
  kdf: string;
}

export interface AuthState {
  isSetup: boolean;
  isLocked: boolean;
  lastActivity: number;
}

export interface Notification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
  timestamp: number;
}

export interface EncodeOptions {
  projectId: string;
  carrierId: string;
  password?: string;
  algorithm: StegAlgorithm;
  compress: boolean;
  seed?: number; // for randomized LSB
}

export interface DecodeOptions {
  imagePath: string;
  password?: string;
  algorithm: StegAlgorithm;
}

export interface OperationProgress {
  operation: string;
  current: number;
  total: number;
  percent: number;
  message: string;
}

export interface StegExplorerData {
  imagePath: string;
  modifiedPixels: Array<{ x: number; y: number; intensity: number }>;
  heatmapData: number[][];
  width: number;
  height: number;
}

export interface RecoveryInfo {
  hasPayload: boolean;
  algorithm?: StegAlgorithm;
  payloadSize?: number;
  isEncrypted?: boolean;
  projectName?: string;
  fileCount?: number;
  createdAt?: string;
}
