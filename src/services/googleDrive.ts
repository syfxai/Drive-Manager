import { DriveFile, StorageQuota, StorageAnalysis, FileCategory, ConflictStrategy } from '../types';
import { getFileCategory, formatBytes } from '../utils/fileHelpers';

/**
 * Retry helper with exponential backoff for transient network glitches
 */
export const retryWithBackoff = async <T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  initialDelay = 1000
): Promise<T> => {
  let delay = initialDelay;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      const isAuthError =
        errMsg.includes('401') ||
        errMsg.includes('UNAUTHENTICATED') ||
        errMsg.includes('tamat tempoh') ||
        errMsg.includes('invalid_token');
      if (isAuthError || attempt === maxRetries) throw err;
      console.warn(`[GoogleDrive Retry] Percubaan ${attempt}/${maxRetries} gagal (${errMsg}). Mencuba semula dalam ${delay}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= 1.8;
    }
  }
  throw new Error('Permintaan gagal selepas beberapa percubaan rangkaian.');
};

/**
 * Opaque Drive API fetcher — sends all Drive API details in a POST body to /api/q
 * so no Drive-related strings appear in the browser request URL.
 * This defeats URL-pattern-based blocking by CrossFlow, adblockers, etc.
 */
const driveFetch = async (endpoint: string, options: RequestInit = {}): Promise<Response> => {
  const isUpload = endpoint.startsWith('/upload') || endpoint.startsWith('upload');
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  // Split path from query string
  const [pathPart, ...qsParts] = cleanEndpoint.replace(/^\/upload/, '').split('?');
  const qs = qsParts.join('?');

  // Extract token from Authorization header
  const authHeader = (options.headers as Record<string, string>)?.['Authorization'] || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');

  // Extract method and body
  const method = (options.method || 'GET').toUpperCase();
  let reqBody: any = undefined;
  if (options.body && ['POST', 'PUT', 'PATCH'].includes(method)) {
    if (typeof options.body === 'string') {
      try { reqBody = JSON.parse(options.body); } catch { reqBody = options.body; }
    } else if (options.body instanceof Uint8Array || options.body instanceof ArrayBuffer) {
      // Binary — encode as base64
      const bytes = options.body instanceof ArrayBuffer ? new Uint8Array(options.body) : options.body;
      reqBody = `data:application/octet-stream;base64,${btoa(String.fromCharCode(...bytes))}`;
    } else {
      reqBody = options.body;
    }
  }

  return retryWithBackoff(async () => {
    try {
      const res = await fetch('/api/q', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: pathPart,
          qs: qs || undefined,
          method,
          body: reqBody,
          token,
          upload: isUpload,
        }),
      });
      return res;
    } catch (err: any) {
      throw new Error(
        `Gagal menyambung ke Google Drive (${err.message || 'Sila semak sambungan internet'}). Sila cuba lagi.`
      );
    }
  }, 3, 1000);
};

/**
 * Parse Google Drive API error responses cleanly
 */
const handleApiError = async (response: Response, defaultMessage: string): Promise<never> => {
  let errorDetail = defaultMessage;
  try {
    const errorJson = await response.json();
    if (errorJson.error?.message) {
      errorDetail = errorJson.error.message;
    }
  } catch {
    errorDetail = `${defaultMessage} (HTTP ${response.status})`;
  }

  if (response.status === 401 || errorDetail.toLowerCase().includes('invalid credentials') || errorDetail.toLowerCase().includes('token')) {
    throw new Error('Sesi Google Drive telah tamat tempoh. Sila klik "Log Masuk Semula" untuk menyambung.');
  }

  if (response.status === 403 && errorDetail.toLowerCase().includes('rate limit')) {
    throw new Error('Had permintaan Google Drive dicapai buat sementara waktu. Sila tunggu sebentar.');
  }

  throw new Error(errorDetail);
};

/**
 * Fetch storage quota from Google Drive
 */
export const fetchDriveQuota = async (accessToken: string): Promise<StorageQuota> => {
  const response = await driveFetch('/about?fields=storageQuota,user', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    await handleApiError(response, 'Gagal mendapatkan kuota simpanan');
  }

  const data = await response.json();
  const quota = data.storageQuota || {};

  return {
    limit: quota.limit ? parseInt(quota.limit, 10) : 15 * 1024 * 1024 * 1024,
    usage: quota.usage ? parseInt(quota.usage, 10) : 0,
    usageInDrive: quota.usageInDrive ? parseInt(quota.usageInDrive, 10) : 0,
    usageInDriveTrash: quota.usageInDriveTrash ? parseInt(quota.usageInDriveTrash, 10) : 0,
  };
};

/**
 * List files and folders inside a given folder, root, or "sharedWithMe"
 */
export const fetchDriveFiles = async (
  accessToken: string,
  folderId: string = 'root',
  searchTerm: string = '',
  categoryFilter: FileCategory = 'all'
): Promise<DriveFile[]> => {
  let query = '';
  if (folderId === 'sharedWithMe') {
    query = 'sharedWithMe = true and trashed = false';
  } else {
    query = `'${folderId}' in parents and trashed = false`;
  }

  if (searchTerm.trim()) {
    query += ` and name contains '${searchTerm.replace(/'/g, "\\'")}'`;
  }

  const allFiles: DriveFile[] = [];
  let pageToken: string | null = null;

  // Paginate through ALL pages — Google Drive root can have 500+ items
  do {
    let endpoint = `/files?q=${encodeURIComponent(query)}&pageSize=1000&fields=nextPageToken,files(id,name,mimeType,size,quotaBytesUsed,modifiedTime,thumbnailLink,iconLink,webContentLink,webViewLink,parents,trashed)&orderBy=folder,modifiedTime desc`;

    if (pageToken) {
      endpoint += `&pageToken=${encodeURIComponent(pageToken)}`;
    }

    const response = await driveFetch(endpoint, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      await handleApiError(response, 'Gagal memuatkan senarai fail');
    }

    const data = await response.json();
    const filesList: any[] = data.files || [];

    for (const f of filesList) {
      const isFolder = f.mimeType === 'application/vnd.google-apps.folder';
      const category = getFileCategory(f.mimeType, f.name);
      // Use size for binary files, quotaBytesUsed for Google-native files (Docs/Sheets/Slides/Forms)
      const sizeBytes = f.size
        ? parseInt(f.size, 10)
        : f.quotaBytesUsed
          ? parseInt(f.quotaBytesUsed, 10)
          : 0;
      allFiles.push({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        size: sizeBytes,
        modifiedTime: f.modifiedTime,
        thumbnailLink: f.thumbnailLink,
        iconLink: f.iconLink,
        webContentLink: f.webContentLink,
        webViewLink: f.webViewLink,
        parents: f.parents,
        trashed: f.trashed,
        isFolder,
        category,
      });
    }

    pageToken = data.nextPageToken || null;
  } while (pageToken);

  // Folders first, then sort files by size descending
  allFiles.sort((a, b) => {
    if (a.isFolder && !b.isFolder) return -1;
    if (!a.isFolder && b.isFolder) return 1;
    return (b.size || 0) - (a.size || 0);
  });

  if (categoryFilter !== 'all') {
    return allFiles.filter((f) => f.category === categoryFilter || f.isFolder);
  }

  return allFiles;
};

/**
 * Fetch ALL child files and subfolders inside a parent folder (handles pagination)
 */
export const fetchAllFolderChildren = async (
  accessToken: string,
  folderId: string
): Promise<DriveFile[]> => {
  let allFiles: DriveFile[] = [];
  let pageToken: string | null = null;
  let pageCount = 0;

  do {
    pageCount++;
    const query = `'${folderId}' in parents and trashed = false`;
    let endpoint = `/files?q=${encodeURIComponent(
      query
    )}&pageSize=500&fields=nextPageToken,files(id,name,mimeType,size,quotaBytesUsed,modifiedTime)`;

    if (pageToken) {
      endpoint += `&pageToken=${encodeURIComponent(pageToken)}`;
    }

    try {
      const response = await driveFetch(endpoint, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        if (response.status === 401) {
          await handleApiError(response, 'Sesi Google Drive telah tamat tempoh');
        }
        break;
      }

      const data = await response.json();
      const filesList: any[] = data.files || [];

      for (const f of filesList) {
        const isFolder = f.mimeType === 'application/vnd.google-apps.folder';
        const sizeBytes = f.size
          ? parseInt(f.size, 10)
          : f.quotaBytesUsed
            ? parseInt(f.quotaBytesUsed, 10)
            : 0;
        allFiles.push({
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          size: sizeBytes,
          modifiedTime: f.modifiedTime,
          isFolder,
          category: getFileCategory(f.mimeType, f.name),
        });
      }

      pageToken = data.nextPageToken || null;
    } catch (err: any) {
      const errMsg = err?.message || '';
      if (errMsg.includes('401') || errMsg.includes('tamat tempoh')) throw err;
      console.warn(`Amaran semasa memuat fail folder ${folderId}:`, err);
      break;
    }
  } while (pageToken && pageCount < 50);

  return allFiles;
};

/**
 * Recursively calculate the total size and file count of a folder
 */
export const calculateFolderDeepSize = async (
  accessToken: string,
  folderId: string
): Promise<{ totalSize: number; fileCount: number; folderCount: number }> => {
  let totalSize = 0;
  let fileCount = 0;
  let folderCount = 0;

  // BFS without race condition: process one level at a time
  let currentLevel: string[] = [folderId];

  while (currentLevel.length > 0) {
    const nextLevel: string[] = [];

    // Process current level in parallel batches of 6
    const BATCH = 6;
    for (let i = 0; i < currentLevel.length; i += BATCH) {
      const batch = currentLevel.slice(i, i + BATCH);
      const results = await Promise.allSettled(
        batch.map((id) => fetchAllFolderChildren(accessToken, id))
      );

      for (const result of results) {
        if (result.status !== 'fulfilled') continue;
        for (const item of result.value) {
          if (item.isFolder) {
            folderCount += 1;
            nextLevel.push(item.id);
          } else {
            fileCount += 1;
            totalSize += item.size || 0;
          }
        }
      }
    }

    currentLevel = nextLevel;
  }

  return { totalSize, fileCount, folderCount };
};


/**
 * Instant server-side copy of a file within Google's cloud infrastructure
 */
export const copyDriveFileInternal = async (
  accessToken: string,
  fileId: string,
  targetFolderId: string = 'root'
): Promise<DriveFile> => {
  const response = await driveFetch(`/files/${fileId}/copy?supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      parents: [targetFolderId],
    }),
  });

  if (!response.ok) {
    await handleApiError(response, 'Gagal menyalin fail di pelayan Google Drive');
  }

  const created = await response.json();
  return {
    id: created.id,
    name: created.name,
    mimeType: created.mimeType,
    size: created.size ? parseInt(created.size, 10) : 0,
    modifiedTime: created.modifiedTime,
    isFolder: false,
    category: getFileCategory(created.mimeType),
  };
};

/**
 * Analyze entire storage breakdown for an account
 */
export const fetchDriveStorageAnalysis = async (accessToken: string): Promise<StorageAnalysis> => {
  let allFiles: any[] = [];
  let pageToken: string | null = null;
  let pageCount = 0;

  do {
    pageCount++;
    const query = 'trashed = false';
    let endpoint = `/files?pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=nextPageToken,files(id,name,mimeType,size,quotaBytesUsed,modifiedTime,trashed)&q=${encodeURIComponent(
      query
    )}`;

    if (pageToken) {
      endpoint += `&pageToken=${encodeURIComponent(pageToken)}`;
    }

    const response = await driveFetch(endpoint, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      break;
    }

    const data = await response.json();
    const filesList: any[] = data.files || [];
    allFiles.push(...filesList);

    pageToken = data.nextPageToken || null;
  } while (pageToken && pageCount < 50);

  let totalSize = 0;
  const categoryMap: Record<FileCategory, { count: number; size: number }> = {
    document: { count: 0, size: 0 },
    spreadsheet: { count: 0, size: 0 },
    presentation: { count: 0, size: 0 },
    video: { count: 0, size: 0 },
    image: { count: 0, size: 0 },
    audio: { count: 0, size: 0 },
    archive: { count: 0, size: 0 },
    code: { count: 0, size: 0 },
    folder: { count: 0, size: 0 },
    other: { count: 0, size: 0 },
    all: { count: 0, size: 0 },
  };

  const parsedNonFolders: DriveFile[] = [];

  for (const f of allFiles) {
    const isFolder = f.mimeType === 'application/vnd.google-apps.folder';
    const cat = getFileCategory(f.mimeType, f.name);
    const sz = f.quotaBytesUsed
      ? parseInt(f.quotaBytesUsed, 10)
      : f.size
      ? parseInt(f.size, 10)
      : 0;

    totalSize += sz;
    if (categoryMap[cat]) {
      categoryMap[cat].count += 1;
      categoryMap[cat].size += sz;
    }

    if (!isFolder) {
      parsedNonFolders.push({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        size: sz,
        modifiedTime: f.modifiedTime,
        isFolder: false,
        category: cat,
      });
    }
  }

  parsedNonFolders.sort((a, b) => (b.size || 0) - (a.size || 0));

  const byCategory = [
    { category: 'document' as FileCategory, name: 'Dokumen & PDF', count: categoryMap.document.count, size: categoryMap.document.size, color: '#007aff' },
    { category: 'spreadsheet' as FileCategory, name: 'Hamparan & Excel', count: categoryMap.spreadsheet.count, size: categoryMap.spreadsheet.size, color: '#34c759' },
    { category: 'presentation' as FileCategory, name: 'Persembahan & Slaid', count: categoryMap.presentation.count, size: categoryMap.presentation.size, color: '#ff9500' },
    { category: 'video' as FileCategory, name: 'Video & Media', count: categoryMap.video.count, size: categoryMap.video.size, color: '#ff3b30' },
    { category: 'image' as FileCategory, name: 'Gambar & Grafik', count: categoryMap.image.count, size: categoryMap.image.size, color: '#af52de' },
    { category: 'audio' as FileCategory, name: 'Audio & Muzik', count: categoryMap.audio.count, size: categoryMap.audio.size, color: '#ff2d55' },
    { category: 'archive' as FileCategory, name: 'Arkib & ZIP', count: categoryMap.archive.count, size: categoryMap.archive.size, color: '#5856d6' },
    { category: 'code' as FileCategory, name: 'Kod & Sumber', count: categoryMap.code.count, size: categoryMap.code.size, color: '#00c7be' },
    { category: 'other' as FileCategory, name: 'Lain-lain', count: categoryMap.other.count, size: categoryMap.other.size, color: '#8e8e93' },
  ].filter((c) => c.count > 0 || c.size > 0);

  return {
    totalFiles: allFiles.length,
    totalSize,
    byCategory,
    largestFiles: parsedNonFolders,
  };
};

/**
 * Create a new folder
 */
export const createDriveFolder = async (accessToken: string, name: string, parentFolderId: string = 'root'): Promise<DriveFile> => {
  const parents = parentFolderId && parentFolderId !== 'sharedWithMe' ? [parentFolderId] : ['root'];
  const metadata = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
    parents,
  };

  const response = await driveFetch('/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(metadata),
  });

  if (!response.ok) {
    await handleApiError(response, 'Gagal mencipta folder');
  }

  const created = await response.json();
  return {
    id: created.id,
    name: created.name,
    mimeType: created.mimeType,
    isFolder: true,
    category: 'folder',
  };
};

/**
 * Delete a file or send to trash
 */
export const deleteDriveFile = async (accessToken: string, fileId: string, permanent: boolean = false): Promise<void> => {
  if (permanent) {
    const response = await driveFetch(`/files/${fileId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      await handleApiError(response, 'Gagal memadam fail secara kekal');
    }
  } else {
    const response = await driveFetch(`/files/${fileId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trashed: true }),
    });

    if (!response.ok) {
      await handleApiError(response, 'Gagal memasukkan fail ke tong sampah');
    }
  }
};

/**
 * Empty the Drive trash to immediately recover storage
 */
export const emptyDriveTrash = async (accessToken: string): Promise<void> => {
  const response = await driveFetch('/files/trash', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    await handleApiError(response, 'Gagal mengosongkan tong sampah');
  }
};

/**
 * Search if an item with the exact name already exists in the target folder
 */
export const findExistingDriveItem = async (
  accessToken: string,
  parentFolderId: string,
  name: string,
  isFolder: boolean
): Promise<DriveFile | null> => {
  const safeParent = parentFolderId === 'sharedWithMe' ? 'root' : parentFolderId;
  const escapedName = name.replace(/'/g, "\\'");
  const folderCondition = isFolder
    ? "mimeType = 'application/vnd.google-apps.folder'"
    : "mimeType != 'application/vnd.google-apps.folder'";

  const query = `'${safeParent}' in parents and name = '${escapedName}' and ${folderCondition} and trashed = false`;
  const endpoint = `/files?q=${encodeURIComponent(
    query
  )}&pageSize=1&fields=files(id,name,mimeType,size,modifiedTime,parents)&supportsAllDrives=true`;

  try {
    const response = await driveFetch(endpoint, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) return null;
    const data = await response.json();
    const files: any[] = data.files || [];
    if (files.length > 0) {
      const f = files[0];
      return {
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        size: f.size ? parseInt(f.size, 10) : 0,
        modifiedTime: f.modifiedTime,
        isFolder,
        category: getFileCategory(f.mimeType),
      };
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Get existing folder if present, or create a new one (prevents duplicate folder nesting)
 */
export const getOrCreateDriveFolder = async (
  accessToken: string,
  name: string,
  parentFolderId: string = 'root',
  conflictStrategy: ConflictStrategy = 'skip_existing'
): Promise<{ folder: DriveFile; isExisting: boolean }> => {
  if (conflictStrategy !== 'keep_both') {
    const existing = await findExistingDriveItem(accessToken, parentFolderId, name, true);
    if (existing) {
      return { folder: existing, isExisting: true };
    }
  }
  const created = await createDriveFolder(accessToken, name, parentFolderId);
  return { folder: created, isExisting: false };
};

export interface RecursiveTransferTracker {
  totalFiles: number;
  processedFiles: number;
  totalBytes: number;
  transferredBytes: number;
  skippedFiles: number;
  copiedFiles: number;
}

export type TransferProgressCallback = (
  overallProgress: number,
  bytesTransferred: number,
  totalBytes: number,
  speed?: string,
  details?: {
    currentFileName?: string;
    processedFiles?: number;
    totalFiles?: number;
    activeItemProgress?: number;
  }
) => void;

/**
 * Recursively copy an entire folder and all its contents / subfolders
 * Supports smart duplicate detection: reuses existing folders & skips already backed-up files
 * Provides monotonic, accurate overall percentage across the entire directory tree
 *
 * Checkpoint system: pass checkpointedFileIds / checkpointedFolderIds to skip already-done
 * items instantly on resume — NO Drive API calls for checkpointed items.
 */
export const transferFolderRecursively = async (
  sourceAccessToken: string,
  targetAccessToken: string,
  sourceFolder: DriveFile,
  targetParentFolderId: string = 'root',
  targetEmail?: string,
  conflictStrategy: ConflictStrategy = 'skip_existing',
  onProgress?: TransferProgressCallback,
  tracker?: RecursiveTransferTracker,
  checkpointedFileIds?: Set<string>,
  checkpointedFolderIds?: Set<string>,
  onCheckpoint?: (type: 'file' | 'folder', id: string) => void
): Promise<DriveFile> => {
  const safeTargetFolder = targetParentFolderId === 'sharedWithMe' ? 'root' : targetParentFolderId;
  const isRootCall = !tracker;

  // If this is the root folder of the transfer, initialize overall progress tracker
  if (isRootCall) {
    onProgress?.(2, 0, 0, `Mengimbas jumlah keseluruhan fail di "${sourceFolder.name}"...`, {
      currentFileName: sourceFolder.name,
      processedFiles: 0,
      totalFiles: 1,
    });
    try {
      const scanResult = await calculateFolderDeepSize(sourceAccessToken, sourceFolder.id);
      tracker = {
        totalFiles: Math.max(1, scanResult.fileCount, checkpointedFileIds?.size || 0),
        processedFiles: 0, // start at 0, accurate increment happens as each item is visited
        totalBytes: scanResult.totalSize,
        transferredBytes: 0,
        skippedFiles: 0,
        copiedFiles: 0,
      };
    } catch {
      tracker = {
        totalFiles: Math.max(1, checkpointedFileIds?.size || 1),
        processedFiles: 0,
        totalBytes: 0,
        transferredBytes: 0,
        skippedFiles: 0,
        copiedFiles: 0,
      };
    }
  }

  // 1. Share root source folder ONCE with target email (all subfolders & files inherit read access automatically)
  let folderPermId: string | null = null;
  if (isRootCall && targetEmail) {
    folderPermId = await grantDriveFilePermission(sourceAccessToken, sourceFolder.id, targetEmail);
  }

  // If entire subfolder is checkpointed, skip it completely — no API calls needed
  if (!isRootCall && checkpointedFolderIds?.has(sourceFolder.id)) {
    return sourceFolder as DriveFile; // Return placeholder; parent already has target folder ref
  }

  // 2. Get or create target folder (re-uses existing folder if present to avoid duplicates)
  const { folder: targetFolder } = await getOrCreateDriveFolder(
    targetAccessToken,
    sourceFolder.name,
    safeTargetFolder,
    conflictStrategy
  );

  // 3. Fetch children from source
  const children = await fetchAllFolderChildren(sourceAccessToken, sourceFolder.id);

  const subFolders = children.filter((c) => c.isFolder);
  const regularFiles = children.filter((c) => !c.isFolder);

  // Split: files already checkpointed (skip immediately) vs files still to process
  const pendingFiles = regularFiles.filter((f) => !checkpointedFileIds?.has(f.id));
  const alreadyDoneFiles = regularFiles.filter((f) => checkpointedFileIds?.has(f.id));

  // Count already-done files in tracker without any API call
  if (alreadyDoneFiles.length > 0) {
    tracker!.processedFiles += alreadyDoneFiles.length;
    tracker!.skippedFiles += alreadyDoneFiles.length;
    tracker!.transferredBytes += alreadyDoneFiles.reduce((sum, f) => sum + (f.size || 0), 0);
  }

  // Only fetch existing target files if there are pending files to process
  const existingNames = new Set<string>();
  if (pendingFiles.length > 0) {
    const existingTargetFiles = await fetchAllFolderChildren(targetAccessToken, targetFolder.id);
    existingTargetFiles.filter((f) => !f.isFolder).forEach((f) => existingNames.add(f.name));
  }


  // Controlled worker pool: 3 parallel workers for maximum stability on browser connection pool
  const CONCURRENCY_LIMIT = 3;

  const processChild = async (child: DriveFile) => {
    try {
      if (conflictStrategy === 'skip_existing' && existingNames.has(child.name)) {
        tracker!.skippedFiles++;
        tracker!.processedFiles++;
        tracker!.transferredBytes += child.size || 0;
        // Checkpoint: mark as done so future resumes skip this file too
        onCheckpoint?.('file', child.id);
      } else {
        if (conflictStrategy === 'overwrite' && existingNames.has(child.name)) {
          // Find by name from existingNames lookup (existingTargetFiles is no longer in scope)
          const existingTargetFiles = await fetchAllFolderChildren(targetAccessToken, targetFolder.id);
          const existingFile = existingTargetFiles.find((f) => f.name === child.name && !f.isFolder);
          if (existingFile) {
            try { await deleteDriveFile(targetAccessToken, existingFile.id, true); } catch { /* ignore */ }
          }
        }

        // Retry transfer with backoff for network drops
        await retryWithBackoff(async () => {
          return transferFileBetweenDrives(
            sourceAccessToken,
            targetAccessToken,
            child,
            targetFolder.id,
            targetEmail,
            'keep_both',
            undefined
          );
        }, 2, 1000);

        tracker!.processedFiles++;
        tracker!.copiedFiles++;
        tracker!.transferredBytes += child.size || 0;
        // Checkpoint: file successfully transferred — remember it for future resumes
        onCheckpoint?.('file', child.id);
      }

      // Dynamically adjust total if more real files are discovered during recursion
      tracker!.totalFiles = Math.max(tracker!.totalFiles, tracker!.processedFiles);
      tracker!.totalBytes = Math.max(tracker!.totalBytes, tracker!.transferredBytes);

      const currentPct = Math.min(99, Math.round((tracker!.processedFiles / tracker!.totalFiles) * 100));
      onProgress?.(
        currentPct,
        tracker!.transferredBytes,
        tracker!.totalBytes,
        `[${tracker!.processedFiles}/${tracker!.totalFiles} fail (${currentPct}%)] • ${formatBytes(tracker!.transferredBytes)}/${formatBytes(tracker!.totalBytes)}`,
        {
          currentFileName: child.name,
          processedFiles: tracker!.processedFiles,
          totalFiles: tracker!.totalFiles,
          activeItemProgress: 100,
        }
      );
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      if (errMsg.includes('401') || errMsg.includes('UNAUTHENTICATED') || errMsg.includes('authError') || errMsg.includes('tamat tempoh')) {
        throw new Error('Sesi Google Drive telah tamat tempoh (401). Sila perbaharui sesi untuk menyambung.');
      }
      console.warn(`Gagal menyalin "${child.name}":`, err);
      tracker!.processedFiles++;
      tracker!.totalFiles = Math.max(tracker!.totalFiles, tracker!.processedFiles);
    }
  };

  // Worker pool drains only pendingFiles — checkpointed files are already counted above
  const sharedQueue = [...pendingFiles];
  const worker = async () => {
    while (sharedQueue.length > 0) {
      const child = sharedQueue.shift();
      if (child) {
        await processChild(child);
        // Micro-throttle to prevent saturating browser TCP buffers
        await new Promise((r) => setTimeout(r, 20));
      }
    }
  };
  const workerCount = Math.min(CONCURRENCY_LIMIT, pendingFiles.length);
  if (workerCount > 0) {
    await Promise.all(Array.from({ length: workerCount }, worker));
  }

  // Recursively process subfolders — pass checkpoint state through
  for (const subFolder of subFolders) {
    tracker!.totalFiles = Math.max(tracker!.totalFiles, tracker!.processedFiles);
    tracker!.totalBytes = Math.max(tracker!.totalBytes, tracker!.transferredBytes);
    const currentPct = Math.min(98, Math.max(5, Math.round((tracker!.processedFiles / tracker!.totalFiles) * 100)));
    onProgress?.(
      currentPct,
      tracker!.transferredBytes,
      tracker!.totalBytes,

      `[${tracker!.processedFiles}/${tracker!.totalFiles} fail (${currentPct}%)] Menyegerak folder "${subFolder.name}"...`,
      {
        currentFileName: subFolder.name,
        processedFiles: tracker!.processedFiles,
        totalFiles: tracker!.totalFiles,
      }
    );

    try {
      await transferFolderRecursively(
        sourceAccessToken,
        targetAccessToken,
        subFolder,
        targetFolder.id,
        targetEmail,
        conflictStrategy,
        onProgress,
        tracker,
        checkpointedFileIds,   // pass through so sub-level skips checkpointed files
        checkpointedFolderIds, // pass through so fully-done subfolders are skipped instantly
        onCheckpoint           // pass through so checkpoints are recorded at any depth
      );
      // Mark entire subfolder as done — next resume will skip it completely
      onCheckpoint?.('folder', subFolder.id);
    } catch (subErr: any) {
      const subErrMsg = subErr?.message || '';
      if (subErrMsg.includes('401') || subErrMsg.includes('tamat tempoh')) {
        throw subErr;
      }
      console.warn(`Amaran sub-folder "${subFolder.name}":`, subErr);
    }
  }

  // Auto-cleanup: Unshare root folder once entire transfer completes
  if (isRootCall && targetEmail) {
    revokeDriveFilePermission(sourceAccessToken, sourceFolder.id, folderPermId, targetEmail).catch(() => {});
  }

  // ONLY the top-level root caller reports 100% completion
  if (isRootCall) {
    const resultSummary = tracker!.skippedFiles > 0
      ? `Selesai 100% (${tracker!.copiedFiles} disalin, ${tracker!.skippedFiles} dilangkau kerana sudah wujud)`
      : `Selesai 100% (${tracker!.processedFiles} fail disalin ke "${sourceFolder.name}")`;

    onProgress?.(100, tracker!.transferredBytes, tracker!.totalBytes, resultSummary, {
      currentFileName: sourceFolder.name,
      processedFiles: tracker!.totalFiles,
      totalFiles: tracker!.totalFiles,
      activeItemProgress: 100,
    });
  }

  return targetFolder;
};

/**
 * Grant read access to a file so the target account can clone it instantly via Google Cloud
 */
export const grantDriveFilePermission = async (
  sourceAccessToken: string,
  fileId: string,
  targetEmail?: string
): Promise<string | null> => {
  if (!targetEmail) return null;
  try {
    const permBody = { role: 'reader', type: 'user', emailAddress: targetEmail };

    const res = await driveFetch(`/files/${fileId}/permissions?supportsAllDrives=true&sendNotificationEmail=false`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sourceAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(permBody),
    });
    if (res.ok) {
      const data = await res.json();
      return data.id || null;
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Revoke (unshare) temporary read access to keep "Shared with me" clean and prevent clutter
 */
export const revokeDriveFilePermission = async (
  sourceAccessToken: string,
  fileId: string,
  permissionId?: string | null,
  targetEmail?: string
): Promise<void> => {
  try {
    if (permissionId) {
      await driveFetch(`/files/${fileId}/permissions/${permissionId}?supportsAllDrives=true`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${sourceAccessToken}`,
        },
      });
    } else if (targetEmail) {
      const listRes = await driveFetch(
        `/files/${fileId}/permissions?supportsAllDrives=true&fields=permissions(id,emailAddress)`,
        {
          headers: {
            Authorization: `Bearer ${sourceAccessToken}`,
          },
        }
      );
      if (listRes.ok) {
        const data = await listRes.json();
        const match = (data.permissions || []).find(
          (p: any) => p.emailAddress?.toLowerCase() === targetEmail.toLowerCase()
        );
        if (match?.id) {
          await driveFetch(`/files/${fileId}/permissions/${match.id}?supportsAllDrives=true`, {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${sourceAccessToken}`,
            },
          });
        }
      }
    }
  } catch {
    // Non-fatal: Ignore workspace or inherited permissions silently
  }
};

/**
 * Download/copy a file from source Drive and upload it to target Drive
 * Uses the server-side transfer engine for high-speed cloud-to-cloud execution
 * Includes smart duplicate detection and conflict management (skip / overwrite / duplicate)
 */
export const transferFileBetweenDrives = async (
  sourceAccessToken: string,
  targetAccessToken: string,
  file: DriveFile,
  targetParentFolderId: string = 'root',
  targetEmail?: string,
  conflictStrategy: ConflictStrategy = 'skip_existing',
  onProgress?: TransferProgressCallback,
  checkpointedFileIds?: Set<string>,
  checkpointedFolderIds?: Set<string>,
  onCheckpoint?: (type: 'file' | 'folder', id: string) => void
): Promise<DriveFile> => {
  const startTime = Date.now();
  const safeTargetFolder = targetParentFolderId === 'sharedWithMe' ? 'root' : targetParentFolderId;

  // If the item is a folder, recursively copy all children and sub-folders
  if (file.isFolder) {
    return await transferFolderRecursively(
      sourceAccessToken,
      targetAccessToken,
      file,
      safeTargetFolder,
      targetEmail,
      conflictStrategy,
      onProgress,
      undefined,            // tracker (initialized internally on root call)
      checkpointedFileIds,
      checkpointedFolderIds,
      onCheckpoint
    );
  }

  // Check file conflict if not already handled
  if (conflictStrategy === 'skip_existing') {
    const existing = await findExistingDriveItem(targetAccessToken, safeTargetFolder, file.name, false);
    if (existing) {
      onProgress?.(100, file.size || 0, file.size || 0, 'Dilangkau (Sudah wujud)', {
        currentFileName: file.name,
        processedFiles: 1,
        totalFiles: 1,
        activeItemProgress: 100,
      });
      return existing;
    }
  } else if (conflictStrategy === 'overwrite') {
    const existing = await findExistingDriveItem(targetAccessToken, safeTargetFolder, file.name, false);
    if (existing) {
      try {
        await deleteDriveFile(targetAccessToken, existing.id, true);
      } catch (delErr) {
        console.warn('Gagal memadam fail sedia ada semasa overwrite:', delErr);
      }
    }
  }

  onProgress?.(30, 0, file.size || 0, 'Menyalin secara terus di pelayan Google Drive...', {
    currentFileName: file.name,
    processedFiles: 0,
    totalFiles: 1,
    activeItemProgress: 30,
  });

  const response = await fetch('/api/drive-transfer/copy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sourceAccessToken,
      targetAccessToken,
      file,
      targetFolderId: safeTargetFolder,
      targetEmail,
    }),
  });

  if (!response.ok) {
    let errMessage = `Gagal memindahkan "${file.name}"`;
    try {
      const errJson = await response.json();
      if (errJson.error?.message) {
        errMessage = errJson.error.message;
      }
    } catch {
      errMessage = `${errMessage} (HTTP ${response.status})`;
    }
    throw new Error(errMessage);
  }

  const data = await response.json();
  const totalSize = file.size || data.file?.size || 0;
  const durationSec = (Date.now() - startTime) / 1000;
  const speedMbps = durationSec > 0 && totalSize > 0 ? ((totalSize / (1024 * 1024)) / durationSec).toFixed(1) + ' MB/s' : 'Pantas (Cloud)';

  onProgress?.(100, totalSize, totalSize, speedMbps, {
    currentFileName: file.name,
    processedFiles: 1,
    totalFiles: 1,
    activeItemProgress: 100,
  });

  return {
    id: data.file.id,
    name: data.file.name,
    mimeType: data.file.mimeType,
    size: data.file.size,
    modifiedTime: data.file.modifiedTime,
    isFolder: false,
    category: getFileCategory(data.file.mimeType),
  };
};
