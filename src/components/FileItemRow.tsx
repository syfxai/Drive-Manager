import React from 'react';
import {
  Folder,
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
  Calculator,
  Eye,
} from 'lucide-react';
import { DriveFile, FileCategory } from '../types';
import { formatBytes } from '../utils/fileHelpers';

interface FileItemRowProps {
  file: DriveFile;
  isSelected: boolean;
  viewMode: 'list' | 'grid';
  folderSizeInfo?: { size: number; count: number; loading?: boolean };
  onCalculateFolderSize?: (folderId: string) => void;
  onSelect: (file: DriveFile, e: React.MouseEvent) => void;
  onOpenFolder?: (file: DriveFile) => void;
  onPreview?: (file: DriveFile) => void;
  onDelete: (file: DriveFile) => void;
  onQuickTransfer: (file: DriveFile) => void;
  onDragStart: (e: React.DragEvent, file: DriveFile) => void;
}

export const FileItemRow: React.FC<FileItemRowProps> = ({
  file,
  isSelected,
  viewMode,
  folderSizeInfo,
  onCalculateFolderSize,
  onSelect,
  onOpenFolder,
  onPreview,
  onDelete,
  onQuickTransfer,
  onDragStart,
}) => {
  const getFileIcon = (category: FileCategory, isFolder: boolean, isLarge = false) => {
    const sizeClasses = isLarge ? 'w-12 h-12 rounded-2xl' : 'w-7 h-7 rounded-lg';
    const iconSize = isLarge ? 'w-6 h-6' : 'w-3.5 h-3.5';

    if (isFolder) {
      return (
        <div className={`${sizeClasses} bg-gradient-to-tr from-sky-400 to-blue-500 shadow-md shadow-blue-500/20 text-white flex items-center justify-center shrink-0`}>
          <Folder className={`${iconSize} fill-white/30`} />
        </div>
      );
    }
    switch (category) {
      case 'spreadsheet':
        return (
          <div className={`${sizeClasses} bg-gradient-to-tr from-emerald-500 to-green-600 shadow-md shadow-green-500/20 text-white flex items-center justify-center shrink-0`}>
            <FileSpreadsheet className={iconSize} />
          </div>
        );
      case 'presentation':
        return (
          <div className={`${sizeClasses} bg-gradient-to-tr from-amber-500 to-orange-500 shadow-md shadow-amber-500/20 text-white flex items-center justify-center shrink-0`}>
            <Presentation className={iconSize} />
          </div>
        );
      case 'video':
        return (
          <div className={`${sizeClasses} bg-gradient-to-tr from-rose-500 to-pink-500 shadow-md shadow-rose-500/20 text-white flex items-center justify-center shrink-0`}>
            <FileVideo className={iconSize} />
          </div>
        );
      case 'image':
        return (
          <div className={`${sizeClasses} bg-gradient-to-tr from-purple-500 to-fuchsia-500 shadow-md shadow-purple-500/20 text-white flex items-center justify-center shrink-0`}>
            <FileImage className={iconSize} />
          </div>
        );
      case 'archive':
        return (
          <div className={`${sizeClasses} bg-gradient-to-tr from-indigo-500 to-violet-600 shadow-md shadow-indigo-500/20 text-white flex items-center justify-center shrink-0`}>
            <FileArchive className={iconSize} />
          </div>
        );
      case 'document':
        return (
          <div className={`${sizeClasses} bg-gradient-to-tr from-blue-500 to-indigo-600 shadow-md shadow-blue-500/20 text-white flex items-center justify-center shrink-0`}>
            <FileText className={iconSize} />
          </div>
        );
      case 'audio':
        return (
          <div className={`${sizeClasses} bg-gradient-to-tr from-pink-500 to-rose-500 shadow-md shadow-pink-500/20 text-white flex items-center justify-center shrink-0`}>
            <FileAudio className={iconSize} />
          </div>
        );
      case 'code':
        return (
          <div className={`${sizeClasses} bg-gradient-to-tr from-teal-500 to-cyan-600 shadow-md shadow-teal-500/20 text-white flex items-center justify-center shrink-0`}>
            <FileCode className={iconSize} />
          </div>
        );
      default:
        return (
          <div className={`${sizeClasses} bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 flex items-center justify-center shrink-0`}>
            <File className={iconSize} />
          </div>
        );
    }
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData('application/json', JSON.stringify(file));
    e.dataTransfer.effectAllowed = 'copyMove';
    onDragStart(e, file);
  };

  if (viewMode === 'grid') {
    return (
      <div
        id={`file-grid-${file.id}`}
        draggable
        onDragStart={handleDragStart}
        onClick={(e) => {
          if (file.isFolder && onOpenFolder) {
            onOpenFolder(file);
          } else {
            onSelect(file, e);
          }
        }}
        onDoubleClick={() => {
          if (file.isFolder && onOpenFolder) {
            onOpenFolder(file);
          } else if (!file.isFolder && onPreview) {
            onPreview(file);
          }
        }}
        className={`group relative p-4 rounded-2xl border transition-all duration-200 cursor-pointer select-none flex flex-col justify-between items-center text-center ${
          isSelected
            ? 'border-indigo-500 bg-indigo-50/90 dark:bg-indigo-500/15 shadow-md shadow-indigo-500/10 ring-2 ring-indigo-500/20'
            : 'border-slate-200/80 dark:border-white/8 bg-white dark:bg-[#1b1c22] hover:bg-slate-50 dark:hover:bg-[#22232a] hover:border-slate-300 dark:hover:border-white/15 shadow-sm hover:shadow-md'
        }`}
      >
        {/* Top Checkbox & Action Icons */}
        <div className="w-full flex items-center justify-between">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => {}}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(file, e);
            }}
            className="rounded-md border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-0 w-4 h-4 cursor-pointer"
          />

          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {!file.isFolder && onPreview && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onPreview(file);
                }}
                title="Pratonton Fail (Preview)"
                className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            )}
            {!file.isFolder && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickTransfer(file);
                }}
                title="Pindahkan ke Drive Sebelah"
                className="p-1 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:text-zinc-400 dark:hover:text-indigo-300 dark:hover:bg-indigo-500/20 transition-colors"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(file);
              }}
              title="Padam"
              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:text-zinc-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/20 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center Big Tactile 3D Icon */}
        <div className="my-3 flex items-center justify-center transform group-hover:scale-105 transition-transform duration-300">
          {getFileIcon(file.category, file.isFolder, true)}
        </div>

        {/* Title & Metadata Subtitle */}
        <div className="w-full">
          <p
            className="text-xs font-semibold text-slate-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 truncate tracking-tight"
            title={file.name}
          >
            {file.name}
          </p>

          <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-mono mt-0.5 block">
            {file.isFolder
              ? folderSizeInfo?.loading
                ? 'Mengira...'
                : folderSizeInfo?.size !== undefined
                ? `${folderSizeInfo.count} Fail • ${formatBytes(folderSizeInfo.size)}`
                : 'Folder'
              : formatBytes(file.size)}
          </span>
        </div>
      </div>
    );
  }

  // Standard File Table Row
  return (
    <tr
      id={`file-row-${file.id}`}
      draggable
      onDragStart={handleDragStart}
      onClick={(e) => onSelect(file, e)}
      onDoubleClick={() => {
        if (file.isFolder && onOpenFolder) {
          onOpenFolder(file);
        } else if (!file.isFolder && onPreview) {
          onPreview(file);
        }
      }}
      className={`group text-xs transition-all duration-150 cursor-pointer select-none border-b border-slate-100 dark:border-white/[0.03] ${
        isSelected
          ? 'bg-indigo-50/90 dark:bg-indigo-500/12 text-indigo-900 dark:text-indigo-100'
          : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04] text-slate-700 dark:text-zinc-300'
      }`}
    >
      {/* Checkbox & File Name */}
      <td className="py-2.5 px-4 max-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => {}}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(file, e);
            }}
            className="rounded-md border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-0 w-4 h-4 shrink-0 cursor-pointer"
          />
          <div className="shrink-0">
            {getFileIcon(file.category, file.isFolder, false)}
          </div>
          <span
            className={`truncate block ${
              file.isFolder
                ? 'font-bold text-slate-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 group-hover:underline'
                : 'text-slate-800 dark:text-zinc-300 group-hover:text-slate-900 dark:group-hover:text-zinc-100 font-medium'
            }`}
            title={file.name}
          >
            {file.name}
          </span>
        </div>
      </td>

      {/* Date Modified */}
      <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-400 dark:text-zinc-500">
        {file.modifiedTime ? (() => {
          const d = new Date(file.modifiedTime);
          const now = Date.now();
          const diff = now - d.getTime();
          const days = diff / (1000 * 60 * 60 * 24);
          if (days < 1) return 'Hari ini';
          if (days < 2) return 'Semalam';
          if (days < 7) return `${Math.floor(days)} hari lalu`;
          if (days < 30) return `${Math.floor(days / 7)} minggu lalu`;
          if (days < 365) return d.toLocaleDateString('ms-MY', { day: 'numeric', month: 'short' });
          return d.toLocaleDateString('ms-MY', { month: 'short', year: 'numeric' });
        })() : '—'}
      </td>

      {/* File / Folder Size */}
      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap text-xs">
        {file.isFolder ? (
          folderSizeInfo?.loading ? (
            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 animate-pulse">Mengira...</span>
          ) : folderSizeInfo?.size !== undefined ? (
            <span
              className={`font-semibold ${
                folderSizeInfo.size > 1024 * 1024 * 1024
                  ? 'text-rose-600 dark:text-rose-400'
                  : folderSizeInfo.size > 100 * 1024 * 1024
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
              title={`${folderSizeInfo.count} fail`}
            >
              {formatBytes(folderSizeInfo.size)}
            </span>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onCalculateFolderSize?.(file.id);
              }}
              title="Klik untuk kira saiz folder ini"
              className="text-[11px] text-slate-400 hover:text-indigo-600 dark:text-zinc-500 dark:hover:text-indigo-400 hover:underline px-1.5 py-0.5 rounded transition-colors inline-flex items-center gap-1 font-medium"
            >
              <span>—</span>
              <Calculator className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-indigo-600 dark:text-indigo-400" />
            </button>
          )
        ) : (
          <span className="text-slate-500 dark:text-zinc-400">{formatBytes(file.size)}</span>
        )}
      </td>

      {/* Quick Action buttons */}
      <td className="py-2.5 px-3 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {!file.isFolder && onPreview && (
            <button
              id={`btn-preview-row-${file.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onPreview(file);
              }}
              title="Pratonton Fail (Preview)"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}

          {!file.isFolder && (
            <button
              id={`btn-transfer-row-${file.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onQuickTransfer(file);
              }}
              title="Pindahkan ke Drive Sebelah"
              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:text-zinc-400 dark:hover:text-indigo-300 dark:hover:bg-indigo-500/20 transition-colors"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            id={`btn-delete-row-${file.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(file);
            }}
            title="Padam Fail"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:text-zinc-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/20 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
};
