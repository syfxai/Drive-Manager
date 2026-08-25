import React, { useState, useMemo } from 'react';
import {
  SlidersHorizontal,
  X,
  ArrowRight,
  FileVideo,
  FileArchive,
  FileImage,
  FileText,
  File,
  RefreshCw,
  HardDrive,
  Search,
  Eye,
} from 'lucide-react';
import { DriveAccount, DriveFile, StorageSuggestion } from '../types';
import { calculateStorageSuggestion, classifyFileSize } from '../utils/storageOptimizer';
import { formatBytes } from '../utils/fileHelpers';

interface StorageSuggestionModalProps {
  isOpen: boolean;
  sourceAccount: DriveAccount | null;
  targetAccount: DriveAccount | null;
  files: DriveFile[];
  isLoading?: boolean;
  onClose: () => void;
  onPreviewFile?: (file: DriveFile) => void;
  onTransferSuggestedFiles: (files: DriveFile[], isMove: boolean) => void;
  onDeleteSuggestedFiles: (files: DriveFile[]) => void;
  onSelectInExplorer: (fileIds: string[]) => void;
}

type ActiveTab = 'optimizer' | 'large_files';

const SIZE_FILTERS = [
  { label: 'Semua', min: 0 },
  { label: '>10 MB', min: 10 * 1024 * 1024 },
  { label: '>100 MB', min: 100 * 1024 * 1024 },
  { label: '>1 GB', min: 1024 * 1024 * 1024 },
];

const CATEGORY_FILTERS = [
  { label: 'Semua', value: 'all' },
  { label: 'Video', value: 'video' },
  { label: 'Gambar', value: 'image' },
  { label: 'Dokumen', value: 'document' },
  { label: 'Arkib', value: 'archive' },
  { label: 'Audio', value: 'audio' },
];

export const StorageSuggestionModal: React.FC<StorageSuggestionModalProps> = ({
  isOpen,
  sourceAccount,
  targetAccount,
  files,
  isLoading,
  onClose,
  onPreviewFile,
  onTransferSuggestedFiles,
  onDeleteSuggestedFiles,
  onSelectInExplorer,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('optimizer');
  const [targetPercent, setTargetPercent] = useState<number>(70);
  const [strategy, setStrategy] = useState<'largest_first' | 'video_archives'>('largest_first');
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);

  // Large files tab state
  const [sizeFilterMin, setSizeFilterMin] = useState(10 * 1024 * 1024);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [largeFileSearch, setLargeFileSearch] = useState('');
  const [largeSelectedIds, setLargeSelectedIds] = useState<string[]>([]);

  const quota = sourceAccount?.quota || {
    limit: 15 * 1024 * 1024 * 1024,
    usage: 14.18 * 1024 * 1024 * 1024,
    usageInDrive: 0,
    usageInDriveTrash: 0,
  };

  const isInstitutionalPool = (quota.limit || 0) > 10 * 1024 * 1024 * 1024 * 1024;
  const nonFolderFiles = useMemo(() => files.filter((f) => !f.isFolder && (f.size || 0) > 0), [files]);
  const totalUserFilesBytes = useMemo(() => nonFolderFiles.reduce((acc, f) => acc + (f.size || 0), 0), [nonFolderFiles]);

  const baselineUsage = isInstitutionalPool ? totalUserFilesBytes : quota.usage;
  const baselineLimit = isInstitutionalPool ? totalUserFilesBytes : quota.limit;

  const suggestion: StorageSuggestion = useMemo(() => {
    return calculateStorageSuggestion(files, baselineUsage, baselineLimit, targetPercent, strategy);
  }, [files, baselineUsage, baselineLimit, targetPercent, strategy]);

  const effectiveSelectedFiles = useMemo(() => {
    if (selectedFileIds.length === 0) return suggestion.suggestedFiles;
    return files.filter((f) => selectedFileIds.includes(f.id));
  }, [selectedFileIds, suggestion.suggestedFiles, files]);

  const selectedTotalBytes = effectiveSelectedFiles.reduce((sum, f) => sum + (f.size || 0), 0);
  const currentPercent = isInstitutionalPool ? 100 : Math.min(100, Math.round((quota.usage / (quota.limit || 1)) * 100));
  const simulatedUsageBytes = Math.max(0, baselineUsage - selectedTotalBytes);
  const simulatedPercent = isInstitutionalPool
    ? baselineUsage > 0 ? Math.round((simulatedUsageBytes / baselineUsage) * 100) : 0
    : Math.min(100, Math.round((simulatedUsageBytes / (quota.limit || 1)) * 100));

  // Large files tab computed data
  const largeFiles = useMemo(() => {
    return nonFolderFiles
      .filter((f) => {
        if ((f.size || 0) < sizeFilterMin) return false;
        if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
        if (largeFileSearch.trim() && !f.name.toLowerCase().includes(largeFileSearch.toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => (b.size || 0) - (a.size || 0));
  }, [nonFolderFiles, sizeFilterMin, categoryFilter, largeFileSearch]);

  const largeTotalBytes = useMemo(() => largeFiles.reduce((s, f) => s + (f.size || 0), 0), [largeFiles]);
  const largeSelectedBytes = useMemo(
    () => largeFiles.filter((f) => largeSelectedIds.includes(f.id)).reduce((s, f) => s + (f.size || 0), 0),
    [largeFiles, largeSelectedIds]
  );
  const largeSelectedFiles = useMemo(
    () => largeFiles.filter((f) => largeSelectedIds.includes(f.id)),
    [largeFiles, largeSelectedIds]
  );

  if (!isOpen || !sourceAccount) return null;

  const toggleFile = (fileId: string) => {
    const currentList = selectedFileIds.length === 0 ? suggestion.suggestedFiles.map((f) => f.id) : selectedFileIds;
    if (currentList.includes(fileId)) {
      setSelectedFileIds(currentList.filter((id) => id !== fileId));
    } else {
      setSelectedFileIds([...currentList, fileId]);
    }
  };

  const toggleLargeFile = (fileId: string) => {
    setLargeSelectedIds((prev) =>
      prev.includes(fileId) ? prev.filter((id) => id !== fileId) : [...prev, fileId]
    );
  };

  const getFileCategoryIcon = (file: DriveFile) => {
    switch (file.category) {
      case 'video': return <FileVideo className="h-4 w-4 text-rose-500 shrink-0" />;
      case 'archive': return <FileArchive className="h-4 w-4 text-amber-500 shrink-0" />;
      case 'image': return <FileImage className="h-4 w-4 text-blue-500 shrink-0" />;
      case 'document': return <FileText className="h-4 w-4 text-emerald-500 shrink-0" />;
      default: return <File className="h-4 w-4 text-slate-400 shrink-0" />;
    }
  };

  const getSizeColor = (bytes: number) => {
    if (bytes >= 1024 * 1024 * 1024) return 'text-rose-500 font-semibold';
    if (bytes >= 100 * 1024 * 1024) return 'text-amber-500 font-medium';
    return 'text-slate-500';
  };

  return (
    <div
      id="storage-suggestion-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        id="storage-suggestion-modal"
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Pengurusan Storan — {sourceAccount.displayName}
            </h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-4">
          <button
            onClick={() => setActiveTab('optimizer')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors -mb-px ${
              activeTab === 'optimizer'
                ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            Had Storan
          </button>
          <button
            onClick={() => setActiveTab('large_files')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors -mb-px ${
              activeTab === 'large_files'
                ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            Imbas Fail Besar
            {largeFiles.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 rounded text-[10px] font-mono">
                {largeFiles.length}
              </span>
            )}
          </button>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="p-12 flex flex-col items-center justify-center text-center gap-3 flex-1">
            <RefreshCw className="w-8 h-8 text-blue-500 animate-spin" />
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Mengimbas Seluruh Storan Drive Anda...</h4>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Sedang membaca ribuan fail dan sub-folder secara mendalam...
              </p>
            </div>
          </div>
        ) : activeTab === 'optimizer' ? (
          <div className="p-5 overflow-y-auto space-y-5 flex-1">
            {/* Target Limit Selector */}
            <div className="space-y-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400 font-medium">
                  {isInstitutionalPool ? 'Sasaran Baki Storan Fail Anda:' : 'Sasaran Had Storan:'}
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {targetPercent}% ({formatBytes((baselineLimit * targetPercent) / 100)})
                </span>
              </div>

              <input
                type="range" min="20" max="90" step="5" value={targetPercent}
                onChange={(e) => { setTargetPercent(parseInt(e.target.value, 10)); setSelectedFileIds([]); }}
                className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-slate-900 dark:accent-white"
              />

              <div className="flex items-center justify-between text-xs pt-1">
                <div className="flex gap-1.5">
                  {[30, 50, 70].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => { setTargetPercent(preset); setSelectedFileIds([]); }}
                      className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                        targetPercent === preset
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-medium'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400 text-[11px]">Strategi:</span>
                  <select
                    value={strategy}
                    onChange={(e) => { setStrategy(e.target.value as any); setSelectedFileIds([]); }}
                    className="px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-300 focus:outline-none"
                  >
                    <option value="largest_first">Fail Terbesar</option>
                    <option value="video_archives">Video &amp; Arkib</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Before & After Stats */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <span className="text-slate-400 block text-[11px]">
                  {isInstitutionalPool ? 'Jumlah Fail Peribadi Semasa' : 'Semasa'}
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {formatBytes(baselineUsage)} {isInstitutionalPool ? `(${nonFolderFiles.length} fail)` : `(${currentPercent}%)`}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <span className="text-slate-400 block text-[11px]">
                  {isInstitutionalPool ? 'Baki Selepas Pindah/Padam' : 'Selepas Pindah'}
                </span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatBytes(simulatedUsageBytes)} ({simulatedPercent}%)
                </span>
              </div>
            </div>

            {/* Recommended Files List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-900 dark:text-white">
                  {effectiveSelectedFiles.length} fail dicadangkan ({formatBytes(selectedTotalBytes)})
                </span>
                <div className="flex gap-2 text-[11px]">
                  <button onClick={() => setSelectedFileIds(files.filter((f) => !f.isFolder).map((f) => f.id))} className="text-slate-600 hover:underline dark:text-slate-400">
                    Pilih Semua
                  </button>
                  <span className="text-slate-300">|</span>
                  <button onClick={() => setSelectedFileIds([])} className="text-slate-600 hover:underline dark:text-slate-400">
                    Reset
                  </button>
                </div>
              </div>

              {effectiveSelectedFiles.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  Storan anda sudah berada di bawah had {targetPercent}%.
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {suggestion.suggestedFiles.map((file) => {
                    const isChecked = effectiveSelectedFiles.some((f) => f.id === file.id);
                    const sizeInfo = classifyFileSize(file.size);
                    return (
                      <div
                        key={file.id}
                        onClick={() => toggleFile(file.id)}
                        className={`p-2.5 flex items-center justify-between gap-2.5 cursor-pointer text-xs transition-colors ${
                          isChecked ? 'bg-slate-50 dark:bg-slate-800/40' : 'opacity-50 hover:bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <input type="checkbox" checked={isChecked} onChange={() => {}} className="rounded border-slate-300 text-slate-900 focus:ring-slate-900 h-3.5 w-3.5" />
                          {getFileCategoryIcon(file)}
                          <span className="truncate text-slate-800 dark:text-slate-200">{file.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {onPreviewFile && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onPreviewFile(file);
                              }}
                              title="Pratonton Fail"
                              className="p-1 rounded text-slate-400 hover:text-blue-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <span className={`font-mono text-[11px] ${getSizeColor(file.size || 0)}`}>
                            {formatBytes(file.size)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* === LARGE FILES TAB === */
          <div className="flex flex-col flex-1 overflow-hidden">
            {/* Filter Bar */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari nama fail..."
                  value={largeFileSearch}
                  onChange={(e) => setLargeFileSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-900 dark:text-white"
                />
              </div>
              {/* Size + Category filters */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] text-slate-500">Saiz min:</span>
                <div className="flex gap-1">
                  {SIZE_FILTERS.map((f) => (
                    <button
                      key={f.label}
                      onClick={() => { setSizeFilterMin(f.min); setLargeSelectedIds([]); }}
                      className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                        sizeFilterMin === f.min
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500 ml-2">Jenis:</span>
                <div className="flex gap-1 flex-wrap">
                  {CATEGORY_FILTERS.map((c) => (
                    <button
                      key={c.value}
                      onClick={() => { setCategoryFilter(c.value); setLargeSelectedIds([]); }}
                      className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                        categoryFilter === c.value
                          ? 'bg-blue-600 text-white font-medium'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              {/* Summary row */}
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-white">{largeFiles.length}</span> fail dijumpai ·{' '}
                  jumlah <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">{formatBytes(largeTotalBytes)}</span>
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setLargeSelectedIds(largeFiles.map((f) => f.id))}
                    className="hover:underline text-slate-600 dark:text-slate-400"
                  >
                    Pilih Semua
                  </button>
                  <span className="text-slate-300">|</span>
                  <button onClick={() => setLargeSelectedIds([])} className="hover:underline text-slate-600 dark:text-slate-400">
                    Nyahpilih
                  </button>
                </div>
              </div>
            </div>

            {/* File List */}
            <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800">
              {largeFiles.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Tiada fail yang sepadan dengan penapis ini.
                </div>
              ) : (
                largeFiles.map((file, idx) => {
                  const isChecked = largeSelectedIds.includes(file.id);
                  return (
                    <div
                      key={file.id}
                      onClick={() => toggleLargeFile(file.id)}
                      className={`px-4 py-2.5 flex items-center gap-3 cursor-pointer text-xs transition-colors ${
                        isChecked
                          ? 'bg-blue-50/60 dark:bg-blue-950/20'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Rank */}
                      <span className="text-[10px] text-slate-400 w-5 text-right shrink-0 font-mono">
                        {idx + 1}
                      </span>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3.5 w-3.5 shrink-0"
                      />
                      {getFileCategoryIcon(file)}
                      <span className="truncate text-slate-800 dark:text-slate-200 flex-1">{file.name}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {onPreviewFile && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onPreviewFile(file);
                            }}
                            title="Pratonton Fail"
                            className="p-1 rounded text-slate-400 hover:text-blue-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <span className={`font-mono text-[11px] ${getSizeColor(file.size || 0)}`}>
                          {formatBytes(file.size)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Large Files Footer */}
            {largeSelectedIds.length > 0 && (
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-900 dark:text-white">{largeSelectedIds.length} fail</span> dipilih ·{' '}
                  <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">{formatBytes(largeSelectedBytes)}</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { onSelectInExplorer(largeSelectedIds); onClose(); }}
                    className="px-3 py-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    Tanda di Panel
                  </button>
                  <button
                    onClick={() => onDeleteSuggestedFiles(largeSelectedFiles)}
                    className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                  >
                    Padam
                  </button>
                  <button
                    onClick={() => onTransferSuggestedFiles(largeSelectedFiles, true)}
                    className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium transition-colors flex items-center gap-1.5"
                  >
                    <span>Pindah ke {targetAccount?.displayName || 'Drive Sebelah'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer — Optimizer tab only */}
        {activeTab === 'optimizer' && !isLoading && (
          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2 text-xs">
            <button
              onClick={() => { onSelectInExplorer(effectiveSelectedFiles.map((f) => f.id)); onClose(); }}
              className="px-3 py-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              Tanda di Panel
            </button>
            <div className="flex items-center gap-2">
              <button
                id="btn-delete-suggested"
                disabled={effectiveSelectedFiles.length === 0}
                onClick={() => onDeleteSuggestedFiles(effectiveSelectedFiles)}
                className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors disabled:opacity-40"
              >
                Padam
              </button>
              <button
                id="btn-transfer-suggested"
                disabled={effectiveSelectedFiles.length === 0}
                onClick={() => onTransferSuggestedFiles(effectiveSelectedFiles, true)}
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-lg font-medium transition-colors disabled:opacity-40 flex items-center gap-1.5"
              >
                <span>Pindah ke {targetAccount?.displayName || 'Drive Sebelah'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
