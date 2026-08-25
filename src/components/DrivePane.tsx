import React, { useState, useMemo } from 'react';
import {
  FolderPlus,
  RefreshCw,
  Search,
  Grid,
  List,
  ChevronRight,
  ChevronDown,
  Home,
  Trash2,
  ArrowRight,
  UserPlus,
  KeyRound,
  Users,
  HardDrive,
  Calculator,
  PieChart,
  Eye,
  Check,
  UploadCloud,
} from 'lucide-react';
import { DriveAccount, DriveFile, FileCategory, SizeCategory } from '../types';
import { FileItemRow } from './FileItemRow';
import { formatBytes, getCategoryColor, getCategoryLabel } from '../utils/fileHelpers';
import { classifyFileSize } from '../utils/storageOptimizer';
import { calculateFolderDeepSize } from '../services/googleDrive';

interface BreadcrumbItem {
  id: string;
  name: string;
}

interface DrivePaneProps {
  paneId: 'left' | 'right';
  title: string;
  account: DriveAccount | null;
  allAccounts: DriveAccount[];
  files: DriveFile[];
  isLoading: boolean;
  scopeError?: string | null;
  breadcrumbs: BreadcrumbItem[];
  selectedFileIds: string[];
  oppositeAccountName?: string;
  onSelectAccount: (accountId: string) => void;
  onConnectAccount?: () => void;
  onNavigateBreadcrumb: (index: number) => void;
  onOpenFolder: (folder: DriveFile) => void;
  onPreviewFile?: (file: DriveFile) => void;
  onRefresh: () => void;
  onOpenAnalyzer: () => void;
  onOpenOptimizer: () => void;
  onOpenNewFolder: () => void;
  onToggleSelectFile: (file: DriveFile, isMulti: boolean) => void;
  onSelectAll: (files: DriveFile[]) => void;
  onClearSelection: () => void;
  onDeleteFile: (file: DriveFile) => void;
  onDeleteSelected: () => void;
  onTransferFile: (file: DriveFile) => void;
  onTransferSelected: () => void;
  onDropTransfer: (droppedFile: DriveFile) => void;
  onSelectRootType?: (type: 'root' | 'sharedWithMe') => void;
}

type TimeFilter = 'all' | '7days' | '30days' | 'this_year' | 'old_files';

export const DrivePane: React.FC<DrivePaneProps> = ({
  paneId,
  title,
  account,
  allAccounts,
  files,
  isLoading,
  scopeError,
  breadcrumbs,
  selectedFileIds,
  oppositeAccountName,
  onSelectAccount,
  onConnectAccount,
  onNavigateBreadcrumb,
  onOpenFolder,
  onPreviewFile,
  onRefresh,
  onOpenAnalyzer,
  onOpenOptimizer,
  onOpenNewFolder,
  onToggleSelectFile,
  onSelectAll,
  onClearSelection,
  onDeleteFile,
  onDeleteSelected,
  onTransferFile,
  onTransferSelected,
  onDropTransfer,
  onSelectRootType,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FileCategory>('all');
  const [selectedSizeFilter, setSelectedSizeFilter] = useState<SizeCategory>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  // Custom date range: filter files before/after a specific date
  const [dateFrom, setDateFrom] = useState(''); // ISO date string e.g. "2024-01-01"
  const [dateTo, setDateTo] = useState('');
  // Custom size range: filter files larger/smaller than MB values
  const [minSizeMB, setMinSizeMB] = useState('');
  const [maxSizeMB, setMaxSizeMB] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [isDragOver, setIsDragOver] = useState(false);
  const [folderSizes, setFolderSizes] = useState<Record<string, { size: number; count: number; loading?: boolean }>>({});
  const [isScanningFolderSizes, setIsScanningFolderSizes] = useState(false);

  // Clear search & filters when navigating into a different folder
  // so stale search terms don't hide files in the new folder
  React.useEffect(() => {
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedSizeFilter('all');
    setTimeFilter('all');
    setDateFrom('');
    setDateTo('');
    setMinSizeMB('');
    setMaxSizeMB('');
  }, [breadcrumbs]);

  // Dropdown open states for Studio pill filters
  const [openDropdown, setOpenDropdown] = useState<'type' | 'modified' | 'size' | 'source' | null>(null);

  // Sort state — folders always float to top
  type SortBy = 'name' | 'size' | 'modified';
  type SortDir = 'asc' | 'desc';
  const [sortBy, setSortBy] = useState<SortBy>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const toggleSort = (col: SortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'modified' ? 'desc' : 'asc'); // newest first for dates by default
    }
  };

  const handleCalculateSingleFolder = async (folderId: string) => {
    if (!account?.accessToken) return;
    setFolderSizes((prev) => ({
      ...prev,
      [folderId]: { size: 0, count: 0, loading: true },
    }));

    const result = await calculateFolderDeepSize(account.accessToken, folderId);
    setFolderSizes((prev) => ({
      ...prev,
      [folderId]: { size: result.totalSize, count: result.fileCount, loading: false },
    }));
  };

  const handleCalculateAllFolders = async () => {
    if (!account?.accessToken || isScanningFolderSizes) return;
    const foldersToScan = files.filter((f) => f.isFolder && (!folderSizes[f.id] || folderSizes[f.id].size === 0));
    if (foldersToScan.length === 0) return;

    setIsScanningFolderSizes(true);

    const BATCH_SIZE = 4;
    for (let i = 0; i < foldersToScan.length; i += BATCH_SIZE) {
      const batch = foldersToScan.slice(i, i + BATCH_SIZE);

      setFolderSizes((prev) => {
        const next = { ...prev };
        batch.forEach((folder) => {
          next[folder.id] = { size: prev[folder.id]?.size || 0, count: prev[folder.id]?.count || 0, loading: true };
        });
        return next;
      });

      await Promise.all(
        batch.map(async (folder) => {
          try {
            const result = await calculateFolderDeepSize(account.accessToken, folder.id);
            setFolderSizes((prev) => ({
              ...prev,
              [folder.id]: { size: result.totalSize, count: result.fileCount, loading: false },
            }));
          } catch {
            setFolderSizes((prev) => ({
              ...prev,
              [folder.id]: { size: 0, count: 0, loading: false },
            }));
          }
        })
      );
    }

    setIsScanningFolderSizes(false);
  };

  // Filtered + sorted files
  const filteredFiles = useMemo(() => {
    const filtered = files.filter((file) => {
      // 1. Search term matches both files and folders
      if (searchTerm.trim() && !file.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;

      // 2. Category filter: when filtering by a specific file category (e.g. archive, document), filter out folders
      if (selectedCategory !== 'all' && file.category !== selectedCategory) return false;

      // 3. Preset Size filter
      if (selectedSizeFilter !== 'all') {
        if (file.isFolder) return false;
        const sizeClass = classifyFileSize(file.size).category;
        if (selectedSizeFilter === 'huge' && sizeClass !== 'huge') return false;
        if (selectedSizeFilter === 'large' && sizeClass !== 'large') return false;
        if (selectedSizeFilter === 'small' && sizeClass !== 'small' && sizeClass !== 'tiny') return false;
      }

      // 4. Custom size range (MB)
      if (minSizeMB !== '' || maxSizeMB !== '') {
        if (file.isFolder) return false;
        const fileSizeMB = (file.size || 0) / (1024 * 1024);
        if (minSizeMB !== '' && fileSizeMB < parseFloat(minSizeMB)) return false;
        if (maxSizeMB !== '' && fileSizeMB > parseFloat(maxSizeMB)) return false;
      }

      // 5. Quick time filter (applies to both files and folders with modifiedTime)
      if (timeFilter !== 'all') {
        if (!file.modifiedTime) return false;
        const fileDate = new Date(file.modifiedTime).getTime();
        const now = Date.now();
        const daysDiff = (now - fileDate) / (1000 * 60 * 60 * 24);
        if (timeFilter === '7days' && daysDiff > 7) return false;
        if (timeFilter === '30days' && daysDiff > 30) return false;
        if (timeFilter === 'this_year') {
          const currentYear = new Date().getFullYear();
          if (new Date(file.modifiedTime).getFullYear() !== currentYear) return false;
        }
        if (timeFilter === 'old_files' && daysDiff < 730) return false;
      }

      // 6. Custom date range — "sebelum" and "selepas" tarikh tertentu
      if (dateFrom !== '' || dateTo !== '') {
        if (!file.modifiedTime) return false;
        const fileTs = new Date(file.modifiedTime).getTime();
        if (dateFrom !== '') {
          const fromTs = new Date(dateFrom).getTime();
          if (fileTs < fromTs) return false;
        }
        if (dateTo !== '') {
          // Include the full "to" day (up to 23:59:59)
          const toTs = new Date(dateTo).getTime() + 24 * 60 * 60 * 1000 - 1;
          if (fileTs > toTs) return false;
        }
      }
      return true;
    });

    // Sort: folders always float to top, then apply chosen sort
    return [...filtered].sort((a, b) => {
      // Folders always before files
      if (a.isFolder && !b.isFolder) return -1;
      if (!a.isFolder && b.isFolder) return 1;

      let cmp = 0;
      if (sortBy === 'name') {
        cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      } else if (sortBy === 'size') {
        cmp = (a.size || 0) - (b.size || 0);
      } else if (sortBy === 'modified') {
        const aT = a.modifiedTime ? new Date(a.modifiedTime).getTime() : 0;
        const bT = b.modifiedTime ? new Date(b.modifiedTime).getTime() : 0;
        cmp = aT - bT;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [files, searchTerm, selectedCategory, selectedSizeFilter, minSizeMB, maxSizeMB, timeFilter, dateFrom, dateTo, sortBy, sortDir]);

  const selectedFiles = useMemo(() => files.filter((f) => selectedFileIds.includes(f.id)), [files, selectedFileIds]);
  const selectedTotalBytes = useMemo(() => {
    return selectedFiles.reduce((acc, f) => {
      if (f.isFolder) return acc + (folderSizes[f.id]?.size || 0);
      return acc + (f.size || 0);
    }, 0);
  }, [selectedFiles, folderSizes]);

  const quota = account?.quota || {
    limit: 15 * 1024 * 1024 * 1024,
    usage: 0,
    usageInDrive: 0,
    usageInDriveTrash: 0,
  };

  const usagePercent = Math.min(100, Math.round((quota.usage / (quota.limit || 1)) * 100));
  const isSharedWithMeView = breadcrumbs[0]?.id === 'sharedWithMe';

  // Dynamic Category Stats Breakdown for All Google Drive Types
  const categoryBreakdown = useMemo(() => {
    const stats: Record<FileCategory, { count: number; size: number }> = {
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

    let totalNonFolderSize = 0;
    files.forEach((f) => {
      if (!f.isFolder) {
        const sz = f.size || 0;
        totalNonFolderSize += sz;
        if (stats[f.category]) {
          stats[f.category].count += 1;
          stats[f.category].size += sz;
        } else {
          stats.other.count += 1;
          stats.other.size += sz;
        }
      }
    });

    const categoriesOrder: FileCategory[] = [
      'document',
      'spreadsheet',
      'presentation',
      'video',
      'image',
      'archive',
      'audio',
      'code',
      'other',
    ];

    const activeList = categoriesOrder
      .map((cat) => {
        const itemStats = stats[cat] || { count: 0, size: 0 };
        const pct = totalNonFolderSize > 0 ? (itemStats.size / totalNonFolderSize) * 100 : 0;
        return {
          category: cat,
          label: getCategoryLabel(cat),
          color: getCategoryColor(cat),
          count: itemStats.count,
          size: itemStats.size,
          pct,
        };
      })
      .filter((item) => item.count > 0 || item.size > 0);

    return {
      activeList,
      totalNonFolderSize,
    };
  }, [files]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    try {
      const dataStr = e.dataTransfer.getData('application/json');
      if (dataStr) {
        const droppedFile: DriveFile = JSON.parse(dataStr);
        onDropTransfer(droppedFile);
      }
    } catch (err) {
      console.error('Drop error:', err);
    }
  };

  // If no account is connected
  if (!account) {
    return (
      <div
        id={`drive-pane-${paneId}`}
        className="flex flex-col items-center justify-center h-[calc(100vh-140px)] min-h-[580px] max-h-[860px] bg-white dark:bg-[#16171c] rounded-3xl border border-black/5 dark:border-white/8 p-8 text-center shadow-xl backdrop-blur-xl"
      >
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-indigo-500/15 to-sky-500/15 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4 shadow-lg shadow-indigo-500/10">
          <HardDrive className="w-8 h-8" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100 tracking-tight">
          {paneId === 'left' ? 'Pilih atau Sambung Google Drive Utama' : 'Sambungkan Google Drive Kedua'}
        </h3>
        <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mt-1.5 mb-5 leading-relaxed">
          {paneId === 'left'
            ? 'Sambungkan akaun Google Drive anda untuk memulakan pengurusan fail dan pemindahan.'
            : 'Pilih akaun kedua daripada senarai atau sambung emel baharu untuk memindahkan fail antara dua akaun.'}
        </p>

        {allAccounts.length > 0 ? (
          <div className="w-full max-w-xs space-y-2.5">
            <select
              onChange={(e) => onSelectAccount(e.target.value)}
              defaultValue=""
              className="w-full text-xs font-semibold text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-zinc-800/90 border border-slate-200 dark:border-white/10 rounded-2xl px-3.5 py-3 outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
            >
              <option value="" disabled>Pilih daripada akaun sedia ada...</option>
              {allAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.displayName} ({acc.email})
                </option>
              ))}
            </select>

            <button
              id={`btn-connect-pane-${paneId}`}
              onClick={onConnectAccount}
              className="w-full py-3 bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 transition-all border border-slate-200 dark:border-white/8 shadow-xs"
            >
              <UserPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>+ Sambung Akaun Baharu</span>
            </button>
          </div>
        ) : (
          <button
            id={`btn-connect-pane-${paneId}`}
            onClick={onConnectAccount}
            className="px-6 py-3 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-2xl text-xs font-semibold flex items-center gap-2 transition-all shadow-xl shadow-indigo-600/25 active:scale-95"
          >
            <UserPlus className="w-4 h-4" />
            <span>Sambungkan Google Drive</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      id={`drive-pane-${paneId}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative flex flex-col h-[calc(100vh-140px)] min-h-[580px] max-h-[860px] bg-white dark:bg-[#16171c] rounded-3xl border transition-all duration-200 overflow-hidden shadow-xl dark:shadow-2xl backdrop-blur-xl ${
        isDragOver
          ? 'border-indigo-500 ring-4 ring-indigo-500/25 bg-indigo-50/40 dark:bg-zinc-900/90'
          : 'border-black/[0.06] dark:border-white/8 hover:border-black/10 dark:hover:border-white/15'
      }`}
    >
      {/* Floating Drag & Drop Overlay */}
      {isDragOver && (
        <div className="absolute inset-0 z-40 bg-indigo-600/10 dark:bg-indigo-950/60 backdrop-blur-xs flex flex-col items-center justify-center pointer-events-none p-6 text-center animate-in fade-in duration-150 border-2 border-dashed border-indigo-500 rounded-3xl">
          <div className="w-16 h-16 rounded-3xl bg-indigo-600 text-white flex items-center justify-center shadow-xl shadow-indigo-600/40 mb-3 animate-bounce">
            <UploadCloud className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-indigo-900 dark:text-indigo-100">
            Lepaskan Fail Di Sini
          </h3>
          <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-1 max-w-xs font-medium">
            Fail akan disalin terus ke dalam folder <span className="font-bold">"{breadcrumbs.slice(-1)[0]?.name || 'My Drive'}"</span>
          </p>
        </div>
      )}

      {/* Pane Header: Account Selection & Clickable Multi-Color Bar */}
      <div className="p-4 border-b border-black/[0.05] dark:border-white/6 bg-slate-50/60 dark:bg-zinc-950/40">
        <div className="flex items-center justify-between gap-3">
          {/* Account Dropdown & Switcher */}
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 p-[1px] shrink-0 shadow-sm">
              <div className="w-full h-full rounded-[11px] bg-white dark:bg-zinc-900 flex items-center justify-center text-[11px] font-bold text-indigo-600 dark:text-indigo-300 uppercase">
                {account.displayName ? account.displayName.charAt(0) : 'G'}
              </div>
            </div>

            {/* Custom Styled Account Select */}
            <div className="relative min-w-0 max-w-[140px] sm:max-w-[180px] shrink">
              <select
                id={`select-account-${paneId}`}
                value={account.id}
                onChange={(e) => onSelectAccount(e.target.value)}
                className="w-full text-xs font-bold text-slate-900 dark:text-zinc-100 bg-white dark:bg-zinc-800/90 hover:bg-slate-50 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/10 rounded-xl pl-2.5 pr-6 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 truncate cursor-pointer transition-all shadow-xs appearance-none"
              >
                {allAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.displayName || acc.email}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Storage Quota Badge */}
            <div
              title={
                quota.limit > 10 * 1024 * 1024 * 1024 * 1024
                  ? 'Storan gabungan institusi KPTM. Klik "Pecahan Storan" untuk analisis fail anda.'
                  : 'Penggunaan storan Google Drive'
              }
              className="text-[10px] text-slate-500 dark:text-zinc-400 font-mono shrink-0 cursor-help hidden xl:flex items-center gap-1.5 bg-slate-100/80 dark:bg-zinc-800/60 px-2.5 py-1 rounded-xl border border-slate-200/60 dark:border-white/5"
            >
              <HardDrive className="w-3 h-3 text-slate-400 shrink-0" />
              <span>
                {quota.limit > 10 * 1024 * 1024 * 1024 * 1024
                  ? `${formatBytes(quota.usage)} / ${formatBytes(quota.limit)} (Institusi)`
                  : `${formatBytes(quota.usage)} / ${formatBytes(quota.limit)} (${usagePercent}%)`}
              </span>
            </div>
          </div>

          {/* Quick Tools Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              id={`btn-analyzer-${paneId}`}
              onClick={onOpenAnalyzer}
              title="Pecahan Storan Mengikut Kategori Fail"
              className="px-3 py-1.5 text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 rounded-xl border border-indigo-200 dark:border-indigo-500/20 transition-all flex items-center gap-1.5 font-semibold active:scale-95 shadow-xs"
            >
              <PieChart className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="hidden md:inline">Pecahan Storan</span>
            </button>

            <button
              id={`btn-optimizer-${paneId}`}
              onClick={onOpenOptimizer}
              title="Hadkan Storan Drive"
              className="px-2.5 py-1.5 text-xs text-slate-700 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white bg-white hover:bg-slate-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 rounded-xl border border-slate-200 dark:border-white/8 transition-colors active:scale-95 hidden sm:inline font-medium shadow-xs"
            >
              Had Storan
            </button>

            <button
              id={`btn-new-folder-${paneId}`}
              onClick={onOpenNewFolder}
              title="Folder Baharu"
              className="p-2 text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 rounded-xl transition-colors active:scale-95"
            >
              <FolderPlus className="w-4 h-4" />
            </button>

            <button
              id={`btn-refresh-${paneId}`}
              onClick={onRefresh}
              title="Muat Semula"
              className={`p-2 text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 rounded-xl transition-colors active:scale-95 ${
                isLoading ? 'animate-spin text-indigo-600 dark:text-indigo-400' : ''
              }`}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clickable Multi-Color Segmented Storage Bar */}
        <div className="mt-3 w-full bg-slate-200/80 dark:bg-zinc-800 h-2.5 rounded-full overflow-hidden flex shadow-inner cursor-pointer p-[0.5px]">
          {categoryBreakdown.activeList.length > 0 ? (
            categoryBreakdown.activeList.map((item) => (
              <div
                key={item.category}
                onClick={() => setSelectedCategory((prev) => (prev === item.category ? 'all' : item.category))}
                title={`${item.label}: ${item.count} fail (${formatBytes(item.size)}) — Klik untuk tapis`}
                className={`h-full transition-all duration-300 hover:brightness-110 ${
                  selectedCategory === item.category ? 'ring-2 ring-white z-10' : ''
                }`}
                style={{
                  width: `${Math.max(2, item.pct * (usagePercent / 100))}%`,
                  backgroundColor: item.color,
                }}
              />
            ))
          ) : (
            <div className="bg-indigo-500 h-full w-full opacity-40" />
          )}
        </div>

        {/* Dynamic & Clickable Category Legend Dots */}
        <div className="mt-2.5 flex items-center gap-2.5 overflow-x-auto text-[11px] text-slate-600 dark:text-zinc-400 font-medium no-scrollbar">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold transition-all shrink-0 ${
              selectedCategory === 'all'
                ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200'
            }`}
          >
            Semua ({files.length})
          </button>

          {categoryBreakdown.activeList.map((item) => {
            const isSelected = selectedCategory === item.category;
            return (
              <button
                key={item.category}
                onClick={() => setSelectedCategory((prev) => (prev === item.category ? 'all' : item.category))}
                title={`${item.label}: ${item.count} fail (${formatBytes(item.size)})`}
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[10px] font-semibold shrink-0 transition-all ${
                  isSelected
                    ? 'bg-white text-slate-900 dark:bg-zinc-800 dark:text-white shadow-xs ring-1 ring-black/10 dark:ring-white/20'
                    : 'hover:bg-slate-200/50 dark:hover:bg-white/5 opacity-85 hover:opacity-100'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0 shadow-xs"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
                <span className="font-mono text-[9px] text-slate-400 dark:text-zinc-500 font-normal">
                  ({item.count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* If Pane has Scope / Auth Expired Error */}
      {scopeError ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-3 shadow-lg shadow-rose-500/10">
            <KeyRound className="w-7 h-7" />
          </div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
            Sesi Akaun Tamat Tempoh
          </h4>
          <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-xs mt-1 mb-4 leading-relaxed">
            Sesi akaun <span className="font-semibold text-slate-900 dark:text-zinc-200">({account.email})</span> telah luput atau memerlukan kebenaran semula.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              id={`btn-reauth-pane-${paneId}`}
              onClick={onConnectAccount}
              className="px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-600/25 active:scale-95"
            >
              <UserPlus className="w-4 h-4" />
              <span>Log Masuk Semula ({account.email.split('@')[0]})</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Breadcrumb Path & Search & View Toggle */}
          <div className="px-4 py-2.5 border-b border-black/[0.04] dark:border-white/5 flex items-center justify-between gap-3 text-xs bg-slate-50/40 dark:bg-zinc-900/40">
            {/* Breadcrumb */}
            <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1 text-slate-500 dark:text-zinc-400 no-scrollbar">
              <button
                onClick={() => onNavigateBreadcrumb(0)}
                className="hover:text-slate-900 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/5 transition-colors"
                title={breadcrumbs[0]?.name || 'Utama'}
              >
                {isSharedWithMeView ? <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> : <Home className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
              </button>

              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.id + idx}>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-zinc-600 shrink-0" />
                  <button
                    onClick={() => onNavigateBreadcrumb(idx)}
                    className={`truncate max-w-[130px] hover:text-slate-900 dark:hover:text-white transition-colors text-xs ${
                      idx === breadcrumbs.length - 1
                        ? 'font-bold text-slate-900 dark:text-zinc-100'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
            </div>

            {/* Search Box & View Mode Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2 text-slate-400 dark:text-zinc-400" />
                <input
                  type="text"
                  placeholder="Cari fail..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-32 sm:w-44 pl-8 pr-3 py-1 bg-white dark:bg-zinc-800/90 border border-slate-200 dark:border-white/8 rounded-xl text-xs text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all shadow-xs"
                />
              </div>

              <div className="flex items-center bg-slate-100 dark:bg-zinc-800/80 p-0.5 rounded-xl border border-slate-200 dark:border-white/8">
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded-lg transition-colors ${
                    viewMode === 'list'
                      ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                  }`}
                  title="Paparan Senarai"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-lg transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                  }`}
                  title="Paparan Grid"
                >
                  <Grid className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Studio Pill Dropdown Filters — flex-wrap so dropdown panels are NOT clipped by overflow */}
          <div className="px-4 py-2 border-b border-black/[0.04] dark:border-white/5 flex items-center flex-wrap gap-2 text-xs bg-slate-50/20 dark:bg-zinc-950/20 relative z-20">
            {/* 1. Type Dropdown Pill */}
            <div className="relative">
              <button
                onClick={() => setOpenDropdown(openDropdown === 'type' ? null : 'type')}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs ${
                  selectedCategory !== 'all'
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/40'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 dark:text-zinc-300 dark:border-white/8'
                }`}
              >
                <span>{selectedCategory !== 'all' ? getCategoryLabel(selectedCategory) : 'Semua Jenis'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
              </button>

              {openDropdown === 'type' && (
                <div className="absolute left-0 mt-1.5 w-52 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl p-1.5 space-y-0.5 z-30 animate-in fade-in duration-150">
                  {[
                    { label: 'Semua Jenis', val: 'all', color: '#6366f1' },
                    { label: 'Dokumen & PDF', val: 'document', color: '#007aff' },
                    { label: 'Hamparan & Excel', val: 'spreadsheet', color: '#34c759' },
                    { label: 'Persembahan & Slaid', val: 'presentation', color: '#ff9500' },
                    { label: 'Video & Media', val: 'video', color: '#ff3b30' },
                    { label: 'Gambar & Grafik', val: 'image', color: '#af52de' },
                    { label: 'Audio & Muzik', val: 'audio', color: '#ff2d55' },
                    { label: 'Arkib & ZIP', val: 'archive', color: '#5856d6' },
                    { label: 'Kod & Sumber', val: 'code', color: '#00c7be' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      onClick={() => {
                        setSelectedCategory(opt.val as FileCategory);
                        setOpenDropdown(null);
                      }}
                      className={`w-full px-3 py-1.5 text-left text-xs rounded-xl flex items-center justify-between transition-colors ${
                        selectedCategory === opt.val
                          ? 'bg-indigo-50 text-indigo-700 font-bold dark:bg-indigo-500/20 dark:text-indigo-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: opt.color }} />
                        <span>{opt.label}</span>
                      </span>
                      {selectedCategory === opt.val && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Modified Dropdown Pill */}
            <div className="relative">
              <button
                onClick={() => setOpenDropdown(openDropdown === 'modified' ? null : 'modified')}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs ${
                  timeFilter !== 'all' || dateFrom || dateTo
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/40'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 dark:text-zinc-300 dark:border-white/8'
                }`}
              >
                <span>
                  {dateFrom && dateTo
                    ? `${dateFrom} – ${dateTo}`
                    : dateFrom
                    ? `Dari ${dateFrom}`
                    : dateTo
                    ? `Hingga ${dateTo}`
                    : 'Tarikh Diubah'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
              </button>

              {openDropdown === 'modified' && (
                <div className="absolute left-0 mt-1.5 w-64 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl p-3 z-30 animate-in fade-in duration-150 space-y-3">
                  {/* Quick presets */}
                  <div className="space-y-0.5">
                    <p className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider px-1 mb-1">Pilihan Cepat</p>
                    {[
                      { label: 'Semua Masa', val: 'all' },
                      { label: '7 Hari Lepas', val: '7days' },
                      { label: '30 Hari Lepas', val: '30days' },
                      { label: 'Tahun Ini (2026)', val: 'this_year' },
                      { label: 'Fail Lapuk (>2 Tahun)', val: 'old_files' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        onClick={() => {
                          setTimeFilter(opt.val as TimeFilter);
                          setDateFrom('');
                          setDateTo('');
                        }}
                        className={`w-full px-3 py-1.5 text-left text-xs rounded-xl flex items-center justify-between transition-colors ${
                          timeFilter === opt.val && !dateFrom && !dateTo
                            ? 'bg-indigo-50 text-indigo-700 font-bold dark:bg-indigo-500/20 dark:text-indigo-300'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {timeFilter === opt.val && !dateFrom && !dateTo && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                      </button>
                    ))}
                  </div>

                  {/* Custom date range */}
                  <div className="border-t border-slate-100 dark:border-white/5 pt-3 space-y-2">
                    <p className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider px-1">Julat Tarikh Tersuai</p>
                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-slate-500 dark:text-zinc-400 px-1">Dari (selepas tarikh ini)</label>
                      <input
                        type="date"
                        value={dateFrom}
                        onChange={(e) => { setDateFrom(e.target.value); setTimeFilter('all'); }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-slate-500 dark:text-zinc-400 px-1">Hingga (sebelum tarikh ini)</label>
                      <input
                        type="date"
                        value={dateTo}
                        onChange={(e) => { setDateTo(e.target.value); setTimeFilter('all'); }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                      />
                    </div>
                    {(dateFrom || dateTo) && (
                      <button
                        onClick={() => { setDateFrom(''); setDateTo(''); }}
                        className="w-full text-[11px] text-rose-500 dark:text-rose-400 hover:underline text-center py-0.5"
                      >
                        Kosongkan julat tarikh
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 2b. Size Range Dropdown Pill */}
            <div className="relative">
              <button
                onClick={() => setOpenDropdown(openDropdown === 'size' ? null : 'size')}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs ${
                  selectedSizeFilter !== 'all' || minSizeMB || maxSizeMB
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/40'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 dark:text-zinc-300 dark:border-white/8'
                }`}
              >
                <span>
                  {minSizeMB && maxSizeMB
                    ? `${minSizeMB}–${maxSizeMB} MB`
                    : minSizeMB
                    ? `> ${minSizeMB} MB`
                    : maxSizeMB
                    ? `< ${maxSizeMB} MB`
                    : selectedSizeFilter !== 'all'
                    ? selectedSizeFilter === 'huge' ? 'Sangat Besar' : selectedSizeFilter === 'large' ? 'Besar' : 'Kecil'
                    : 'Saiz'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
              </button>

              {openDropdown === 'size' && (
                <div className="absolute left-0 mt-1.5 w-60 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl p-3 z-30 animate-in fade-in duration-150 space-y-3">
                  {/* Quick presets */}
                  <div className="space-y-0.5">
                    <p className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider px-1 mb-1">Pilihan Cepat</p>
                    {[
                      { label: 'Semua Saiz', val: 'all' },
                      { label: 'Sangat Besar (> 1 GB)', val: 'huge' },
                      { label: 'Besar (100 MB – 1 GB)', val: 'large' },
                      { label: 'Kecil (< 100 MB)', val: 'small' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        onClick={() => {
                          setSelectedSizeFilter(opt.val as SizeCategory);
                          setMinSizeMB('');
                          setMaxSizeMB('');
                        }}
                        className={`w-full px-3 py-1.5 text-left text-xs rounded-xl flex items-center justify-between transition-colors ${
                          selectedSizeFilter === opt.val && !minSizeMB && !maxSizeMB
                            ? 'bg-indigo-50 text-indigo-700 font-bold dark:bg-indigo-500/20 dark:text-indigo-300'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {selectedSizeFilter === opt.val && !minSizeMB && !maxSizeMB && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                      </button>
                    ))}
                  </div>

                  {/* Custom MB range */}
                  <div className="border-t border-slate-100 dark:border-white/5 pt-3 space-y-2">
                    <p className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider px-1">Julat Saiz Tersuai (MB)</p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <label className="block text-[11px] text-slate-500 dark:text-zinc-400 px-1 mb-1">Min (MB)</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="Contoh: 10"
                          value={minSizeMB}
                          onChange={(e) => { setMinSizeMB(e.target.value); setSelectedSizeFilter('all'); }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="block text-[11px] text-slate-500 dark:text-zinc-400 px-1 mb-1">Maks (MB)</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="Contoh: 500"
                          value={maxSizeMB}
                          onChange={(e) => { setMaxSizeMB(e.target.value); setSelectedSizeFilter('all'); }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        />
                      </div>
                    </div>
                    {(minSizeMB || maxSizeMB) && (
                      <button
                        onClick={() => { setMinSizeMB(''); setMaxSizeMB(''); }}
                        className="w-full text-[11px] text-rose-500 dark:text-rose-400 hover:underline text-center py-0.5"
                      >
                        Kosongkan julat saiz
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 3. Source Location Pill */}
            <div className="relative">
              <button
                onClick={() => setOpenDropdown(openDropdown === 'source' ? null : 'source')}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs ${
                  isSharedWithMeView
                    ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 dark:text-zinc-300 dark:border-white/8'
                }`}
              >
                <span>{isSharedWithMeView ? 'Dikongsi' : 'My Drive'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
              </button>

              {openDropdown === 'source' && (
                <div className="absolute left-0 mt-1.5 w-44 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl p-1.5 space-y-0.5 z-30 animate-in fade-in duration-150">
                  <button
                    onClick={() => {
                      onSelectRootType?.('root');
                      setOpenDropdown(null);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-xs rounded-xl flex items-center justify-between transition-colors ${
                      !isSharedWithMeView
                        ? 'bg-indigo-50 text-indigo-700 font-bold dark:bg-indigo-500/20 dark:text-indigo-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span>My Drive</span>
                    {!isSharedWithMeView && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                  </button>
                  <button
                    onClick={() => {
                      onSelectRootType?.('sharedWithMe');
                      setOpenDropdown(null);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-xs rounded-xl flex items-center justify-between transition-colors ${
                      isSharedWithMeView
                        ? 'bg-indigo-50 text-indigo-700 font-bold dark:bg-indigo-500/20 dark:text-indigo-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span>Dikongsi Dengan Saya</span>
                    {isSharedWithMeView && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                  </button>
                </div>
              )}
            </div>

            {/* Folder Deep Scan Button */}
            <button
              onClick={handleCalculateAllFolders}
              disabled={isScanningFolderSizes}
              title="Kira saiz semua folder dalam senarai ini secara automatik"
              className={`ml-auto px-3 py-1.5 rounded-xl transition-all text-xs font-semibold flex items-center gap-1.5 shrink-0 shadow-xs ${
                isScanningFolderSizes
                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 animate-pulse border border-indigo-300 dark:border-indigo-500/40'
                  : 'bg-white hover:bg-slate-50 text-slate-700 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 dark:text-zinc-300 border border-slate-200 dark:border-white/8'
              }`}
            >
              <Calculator className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{isScanningFolderSizes ? 'Mengira Saiz...' : 'Kira Saiz Folder'}</span>
            </button>
          </div>

          {/* Files List / Grid Body */}
          <div
            onClick={() => openDropdown && setOpenDropdown(null)}
            className="flex-1 overflow-y-auto overflow-x-hidden min-h-0"
          >
            {isLoading ? (
              <div className="flex flex-col items-center justify-center h-52 text-slate-500 dark:text-zinc-400 text-xs gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20 flex items-center justify-center shadow-xs">
                  <RefreshCw className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" />
                </div>
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Memuatkan fail Google Drive...</span>
              </div>
            ) : filteredFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-52 text-slate-400 dark:text-zinc-500 text-xs text-center p-6">
                <div className="w-12 h-12 rounded-3xl bg-slate-100 dark:bg-zinc-800/60 border border-slate-200 dark:border-white/5 flex items-center justify-center mb-3">
                  <HardDrive className="w-6 h-6 text-slate-400 dark:text-zinc-600" />
                </div>
                <span className="font-semibold text-slate-700 dark:text-zinc-400">
                  {isSharedWithMeView
                    ? 'Tiada fail dikongsi dijumpai.'
                    : 'Tiada fail dijumpai di dalam folder atau penapis ini.'}
                </span>
                {selectedCategory !== 'all' && (
                  <button
                    onClick={() => setSelectedCategory('all')}
                    className="mt-2 text-indigo-600 dark:text-indigo-400 text-xs font-semibold underline"
                  >
                    Tunjuk semua fail
                  </button>
                )}
              </div>
            ) : viewMode === 'list' ? (
              <table className="w-full text-left border-collapse table-fixed select-none">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-zinc-950/90 backdrop-blur-md text-[11px] font-semibold text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/5">
                  <tr>
                    <th className="py-2.5 px-4 w-[46%]">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={
                            filteredFiles.length > 0 && selectedFileIds.length === filteredFiles.length
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              onSelectAll(filteredFiles);
                            } else {
                              onClearSelection();
                            }
                          }}
                          className="rounded-md border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-0 w-4 h-4 cursor-pointer"
                        />
                        {selectedFileIds.length > 0 ? (
                          <span className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1.5 flex-wrap">
                            <span>{selectedFileIds.length} item dipilih</span>
                            <span className="font-mono bg-indigo-100 text-indigo-800 border border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/25 px-2 py-0.5 rounded-lg text-[10px]">
                              {formatBytes(selectedTotalBytes)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onClearSelection();
                              }}
                              className="text-[10px] text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 underline ml-1 font-normal"
                            >
                              Nyahpilih
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleSort('name')}
                            className="flex items-center gap-1 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors"
                          >
                            <span>Nama Fail / Folder ({filteredFiles.length})</span>
                            <span className="text-slate-400 dark:text-zinc-500">
                              {sortBy === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}
                            </span>
                          </button>
                        )}
                      </div>
                    </th>
                    <th className="py-2.5 px-3 w-[22%]">
                      <button
                        type="button"
                        onClick={() => toggleSort('modified')}
                        className="w-full flex items-center justify-start gap-1 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors font-semibold"
                      >
                        <span>Tarikh Diubah</span>
                        <span className="text-slate-400 dark:text-zinc-500">
                          {sortBy === 'modified' ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2.5 px-3 w-[16%]">
                      <button
                        type="button"
                        onClick={() => toggleSort('size')}
                        className="w-full flex items-center justify-end gap-1 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors font-semibold font-mono"
                      >
                        <span className="text-slate-400 dark:text-zinc-500">
                          {sortBy === 'size' ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </span>
                        <span>Saiz</span>
                      </button>
                    </th>
                    <th className="py-2.5 px-3 w-[16%] text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.02]">
                  {filteredFiles.map((file) => (
                    <FileItemRow
                      key={file.id}
                      file={file}
                      isSelected={selectedFileIds.includes(file.id)}
                      viewMode="list"
                      folderSizeInfo={folderSizes[file.id]}
                      onCalculateFolderSize={handleCalculateSingleFolder}
                      onSelect={(f, e) => onToggleSelectFile(f, e.shiftKey || e.metaKey || e.ctrlKey)}
                      onOpenFolder={onOpenFolder}
                      onPreview={onPreviewFile}
                      onDelete={onDeleteFile}
                      onQuickTransfer={onTransferFile}
                      onDragStart={() => {}}
                    />
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {filteredFiles.map((file) => (
                  <FileItemRow
                    key={file.id}
                    file={file}
                    isSelected={selectedFileIds.includes(file.id)}
                    viewMode="grid"
                    folderSizeInfo={folderSizes[file.id]}
                    onCalculateFolderSize={handleCalculateSingleFolder}
                    onSelect={(f, e) => onToggleSelectFile(f, e.shiftKey || e.metaKey || e.ctrlKey)}
                    onOpenFolder={onOpenFolder}
                    onPreview={onPreviewFile}
                    onDelete={onDeleteFile}
                    onQuickTransfer={onTransferFile}
                    onDragStart={() => {}}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Floating Selected Action Bar */}
          {selectedFiles.length > 0 && (
            <div className="p-3.5 bg-white dark:bg-zinc-950/95 backdrop-blur-xl border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 text-xs shadow-2xl">
              <span className="font-semibold truncate flex items-center gap-1.5 text-slate-800 dark:text-zinc-200">
                {selectedFiles.length} item&nbsp;(
                {isScanningFolderSizes ? (
                  <span className="text-indigo-600 dark:text-indigo-400 font-mono animate-pulse">Mengira…</span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">{formatBytes(selectedTotalBytes)}</span>
                )}
                )
              </span>

              <div className="flex items-center gap-2 shrink-0">
                {selectedFiles.length === 1 && !selectedFiles[0].isFolder && onPreviewFile && (
                  <button
                    id={`btn-preview-selected-${paneId}`}
                    onClick={() => onPreviewFile(selectedFiles[0])}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-slate-100 font-semibold flex items-center gap-1.5 transition-all border border-slate-200 dark:border-white/8"
                    title="Pratonton Fail Ini"
                  >
                    <Eye className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Pratonton</span>
                  </button>
                )}

                <button
                  id={`btn-transfer-selected-${paneId}`}
                  onClick={onTransferSelected}
                  className="px-4 py-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-bold flex items-center gap-2 transition-all shadow-lg shadow-indigo-600/30 active:scale-95"
                >
                  <span>{isSharedWithMeView ? 'Salin ke My Drive' : `Pindah ke ${oppositeAccountName || 'Drive Sebelah'}`}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  id={`btn-delete-selected-${paneId}`}
                  onClick={onDeleteSelected}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 dark:bg-zinc-800 dark:hover:bg-rose-500/20 dark:text-zinc-400 dark:hover:text-rose-400 transition-colors border border-slate-200 dark:border-white/8"
                  title="Padam Pilihan"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <button
                  onClick={onClearSelection}
                  className="px-3 py-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white text-xs font-semibold"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
