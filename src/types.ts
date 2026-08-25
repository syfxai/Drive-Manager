export interface DriveAccount {
  id: string;
  email: string;
  displayName: string;
  photoURL?: string;
  accessToken: string;
  tokenExpiresAt?: number; // Unix timestamp in ms when token expires
  isDemo?: boolean;
  quota?: StorageQuota;
}

export interface StorageQuota {
  limit: number; // in bytes (-1 or undefined if unlimited)
  usage: number; // in bytes
  usageInDrive: number;
  usageInDriveTrash: number;
}

export type FileCategory = 'all' | 'document' | 'spreadsheet' | 'presentation' | 'video' | 'image' | 'audio' | 'archive' | 'code' | 'folder' | 'other';

export type SizeCategory = 'all' | 'huge' | 'large' | 'medium' | 'small' | 'tiny'; 
// huge > 1GB, large > 100MB, medium > 10MB, small 1MB-10MB, tiny < 1MB

export interface StorageSuggestion {
  targetLimitBytes: number;
  targetPercentage: number;
  currentUsageBytes: number;
  excessBytes: number;
  freedBytes: number;
  projectedUsageBytes: number;
  projectedPercentage: number;
  suggestedFiles: DriveFile[];
  strategy: 'largest_first' | 'video_archives' | 'quick_win';
  reasonSummary: string;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: number; // in bytes
  modifiedTime?: string;
  thumbnailLink?: string;
  iconLink?: string;
  webContentLink?: string;
  webViewLink?: string;
  parents?: string[];
  trashed?: boolean;
  isFolder: boolean;
  category: FileCategory;
  extension?: string;
}

export type TransferStatus = 'pending' | 'downloading' | 'uploading' | 'paused' | 'token_expired' | 'completed' | 'failed' | 'cancelled';

export type ConflictStrategy = 'skip_existing' | 'overwrite' | 'keep_both';

export interface TransferJob {
  id: string;
  file: DriveFile;
  sourceAccountId: string;
  sourceAccountEmail: string;
  targetAccountId: string;
  targetAccountEmail: string;
  targetFolderId?: string;
  status: TransferStatus;
  progress: number; // 0 to 100
  bytesTransferred: number;
  totalBytes: number;
  speed?: string; // e.g. "12.4 MB/s"
  currentFileName?: string;
  processedFiles?: number;
  totalFiles?: number;
  activeItemProgress?: number;
  errorMessage?: string;
  isMove?: boolean; // if true, delete from source upon completion
  conflictStrategy?: ConflictStrategy;
  isSkipped?: boolean;
  skipReason?: string;
  createdAt: number;
  completedAt?: number;
  // ── Checkpoint system: remember exactly which files were already transferred ──
  // On resume, these IDs are skipped instantly with NO Drive API call required.
  // Cleared automatically after transfer completes successfully.
  checkpointedFileIds?: string[];   // source file IDs successfully transferred
  checkpointedFolderIds?: string[]; // source folder IDs fully processed (all children done)
}

export interface StorageAnalysis {
  totalFiles: number;
  totalSize: number;
  byCategory: {
    category: FileCategory;
    name: string;
    count: number;
    size: number;
    color: string;
  }[];
  largestFiles: DriveFile[];
}
