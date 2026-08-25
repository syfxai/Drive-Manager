import React, { useState, useMemo } from 'react';
import {
  X,
  FileVideo,
  FileArchive,
  FileImage,
  FileText,
  FileAudio,
  FileSpreadsheet,
  Presentation,
  FileCode,
  File,
  Trash2,
  ArrowRight,
  PieChart,
} from 'lucide-react';
import { DriveAccount, DriveFile, StorageAnalysis, FileCategory, SizeCategory } from '../types';
import { formatBytes, getSizeCategory, getCategoryColor, getCategoryLabel } from '../utils/fileHelpers';

interface StorageAnalyzerModalProps {
  isOpen: boolean;
  account: DriveAccount | null;
  files: DriveFile[];
  analysis?: StorageAnalysis | null;
  onClose: () => void;
  onDeleteFile: (file: DriveFile) => void;
  onTransferFile: (file: DriveFile) => void;
  onEmptyTrash: () => void;
  onOpenOptimizer?: () => void;
}

export const StorageAnalyzerModal: React.FC<StorageAnalyzerModalProps> = ({
  isOpen,
  account,
  files,
  analysis,
  onClose,
  onDeleteFile,
  onTransferFile,
  onEmptyTrash,
  onOpenOptimizer,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<FileCategory>('all');
  const [selectedSizeGroup, setSelectedSizeGroup] = useState<SizeCategory>('all');

  const quota = account?.quota || {
    limit: 15 * 1024 * 1024 * 1024,
    usage: 0,
    usageInDrive: 0,
    usageInDriveTrash: 0,
  };

  const usagePercent = Math.min(100, Math.round((quota.usage / (quota.limit || 1)) * 100));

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

  if (!isOpen || !account) return null;

  // Filter and sort files
  const baseFiles = analysis?.largestFiles && analysis.largestFiles.length > 0
    ? analysis.largestFiles
    : files;

  let displayFiles = baseFiles.filter((f) => !f.isFolder);

  if (selectedCategory !== 'all') {
    displayFiles = displayFiles.filter((f) => f.category === selectedCategory);
  }

  if (selectedSizeGroup !== 'all') {
    displayFiles = displayFiles.filter((f) => getSizeCategory(f.size) === selectedSizeGroup);
  }

  displayFiles.sort((a, b) => (b.size || 0) - (a.size || 0));

  const getCategoryIcon = (category: FileCategory) => {
    switch (category) {
      case 'document':
        return <FileText className="h-4 w-4 text-[#007aff] shrink-0" />;
      case 'spreadsheet':
        return <FileSpreadsheet className="h-4 w-4 text-[#34c759] shrink-0" />;
      case 'presentation':
        return <Presentation className="h-4 w-4 text-[#ff9500] shrink-0" />;
      case 'video':
        return <FileVideo className="h-4 w-4 text-[#ff3b30] shrink-0" />;
      case 'image':
        return <FileImage className="h-4 w-4 text-[#af52de] shrink-0" />;
      case 'audio':
        return <FileAudio className="h-4 w-4 text-[#ff2d55] shrink-0" />;
      case 'archive':
        return <FileArchive className="h-4 w-4 text-[#5856d6] shrink-0" />;
      case 'code':
        return <FileCode className="h-4 w-4 text-[#00c7be] shrink-0" />;
      default:
        return <File className="h-4 w-4 text-slate-400 dark:text-zinc-400 shrink-0" />;
    }
  };

  return (
    <div
      id="storage-analyzer-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="storage-analyzer-modal"
        className="w-full max-w-2xl bg-white dark:bg-[#16171c] border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] text-xs text-slate-800 dark:text-zinc-200 backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Close */}
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/8 bg-slate-50/80 dark:bg-zinc-950/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shadow-xs">
              <PieChart className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 tracking-tight">
                Pecahan Storan &amp; Analisis
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">{account.displayName} ({account.email})</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenOptimizer && (
              <button
                onClick={() => {
                  onClose();
                  onOpenOptimizer();
                }}
                className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 font-semibold text-xs border border-slate-200 dark:border-white/8 transition-colors shadow-xs"
              >
                Had Storan
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Giant Google Drive / iCloud Style Storage Metric Section */}
        <div className="px-6 py-5 bg-white dark:bg-[#16171c] border-b border-slate-200/80 dark:border-white/6">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-100 font-mono">
                {formatBytes(quota.usage)}
              </span>
              <span className="text-sm text-slate-500 dark:text-zinc-400 ml-2 font-medium">
                daripada {formatBytes(quota.limit)} digunakan ({usagePercent}%)
              </span>
            </div>
            <span className="text-xs text-slate-400 dark:text-zinc-500 font-mono">
              {files.length} Jumlah Fail
            </span>
          </div>

          {/* Clickable Segmented Multi-Color Progress Bar */}
          <div className="mt-3.5 w-full bg-slate-200 dark:bg-zinc-800 h-2.5 rounded-full overflow-hidden flex shadow-inner cursor-pointer p-[0.5px]">
            {categoryBreakdown.activeList.map((item) => (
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
            ))}
          </div>

          {/* Clickable Dots Legend */}
          <div className="mt-3 flex items-center gap-2.5 overflow-x-auto text-xs text-slate-600 dark:text-zinc-400 font-medium no-scrollbar">
            {categoryBreakdown.activeList.map((item) => (
              <button
                key={item.category}
                onClick={() => setSelectedCategory((prev) => (prev === item.category ? 'all' : item.category))}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold shrink-0 transition-all ${
                  selectedCategory === item.category
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 shadow-xs ring-1 ring-indigo-300 dark:ring-indigo-500/40'
                    : 'hover:bg-slate-100 dark:hover:bg-white/5 opacity-80 hover:opacity-100'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span>{item.label}</span>
                <span className="font-mono text-[10px] text-slate-400 dark:text-zinc-500 font-normal">
                  ({formatBytes(item.size)})
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Size Filter Pills */}
        <div className="px-6 py-2.5 border-b border-slate-200/80 dark:border-white/5 flex items-center gap-2 overflow-x-auto text-[11px] bg-slate-50/40 dark:bg-zinc-950/20 no-scrollbar">
          <button
            onClick={() => {
              setSelectedCategory('all');
              setSelectedSizeGroup('all');
            }}
            className={`px-3 py-1 rounded-xl transition-all text-xs font-semibold ${
              selectedCategory === 'all' && selectedSizeGroup === 'all'
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:bg-white/5'
            }`}
          >
            Semua ({displayFiles.length})
          </button>
          <button
            onClick={() => setSelectedSizeGroup(selectedSizeGroup === 'huge' ? 'all' : 'huge')}
            className={`px-3 py-1 rounded-xl transition-all text-xs font-semibold ${
              selectedSizeGroup === 'huge'
                ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:bg-white/5'
            }`}
          >
            &gt;1GB
          </button>
          <button
            onClick={() => setSelectedSizeGroup(selectedSizeGroup === 'large' ? 'all' : 'large')}
            className={`px-3 py-1 rounded-xl transition-all text-xs font-semibold ${
              selectedSizeGroup === 'large'
                ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:bg-white/5'
            }`}
          >
            &gt;100MB
          </button>
        </div>

        {/* Files List */}
        <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-slate-100 dark:divide-white/[0.03]">
          {displayFiles.length === 0 ? (
            <div className="py-12 text-center text-slate-400 dark:text-zinc-500 font-medium">
              Tiada fail sepadan dengan penapis.
            </div>
          ) : (
            displayFiles.map((file) => (
              <div
                key={file.id}
                className="px-6 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {getCategoryIcon(file.category)}
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-slate-900 dark:text-zinc-200 truncate block" title={file.name}>
                      {file.name}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-mono">
                      {formatBytes(file.size)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => onTransferFile(file)}
                    title="Pindahkan Fail"
                    className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:text-zinc-400 dark:hover:text-indigo-300 dark:hover:bg-indigo-500/20 rounded-xl transition-colors"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onDeleteFile(file)}
                    title="Padam Fail"
                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:text-zinc-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/20 rounded-xl transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-4 px-6 border-t border-slate-200/80 dark:border-white/8 bg-slate-50/80 dark:bg-zinc-950/60 flex items-center justify-between">
          <button
            onClick={onEmptyTrash}
            className="px-4 py-2 rounded-2xl bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 dark:bg-zinc-800 dark:hover:bg-rose-500/20 dark:text-zinc-300 dark:hover:text-rose-300 border border-slate-200 dark:border-white/8 transition-colors flex items-center gap-2 font-bold text-xs shadow-xs"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Kosongkan Tong Sampah</span>
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-colors shadow-md shadow-indigo-600/25"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
