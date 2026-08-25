import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  ExternalLink,
  Download,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Info,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FileVideo,
  FileArchive,
  FileImage,
  FileText,
  FileAudio,
  File,
  Calendar,
  HardDrive,
  Tag,
} from 'lucide-react';
import { DriveAccount, DriveFile, FileCategory } from '../types';
import { formatBytes, formatDate } from '../utils/fileHelpers';

interface FilePreviewModalProps {
  isOpen: boolean;
  file: DriveFile | null;
  filesList: DriveFile[];
  account: DriveAccount | null;
  targetAccount?: DriveAccount | null;
  onClose: () => void;
  onSelectFile: (file: DriveFile) => void;
  onTransferFile?: (file: DriveFile) => void;
  onDeleteFile?: (file: DriveFile) => void;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  isOpen,
  file,
  filesList,
  account,
  targetAccount,
  onClose,
  onSelectFile,
  onTransferFile,
  onDeleteFile,
}) => {
  const [showInfo, setShowInfo] = useState<boolean>(false);
  const [imageZoom, setImageZoom] = useState<number>(1);
  const [iframeLoading, setIframeLoading] = useState<boolean>(true);

  // Filter only previewable files (non-folders) from the current list for prev/next navigation
  const nonFolderFiles = useMemo(
    () => filesList.filter((f) => !f.isFolder),
    [filesList]
  );

  const currentIndex = useMemo(() => {
    if (!file) return -1;
    return nonFolderFiles.findIndex((f) => f.id === file.id);
  }, [file, nonFolderFiles]);

  const hasPrevious = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < nonFolderFiles.length - 1;

  const handlePrev = useCallback(() => {
    if (hasPrevious) {
      setImageZoom(1);
      setIframeLoading(true);
      onSelectFile(nonFolderFiles[currentIndex - 1]);
    }
  }, [hasPrevious, currentIndex, nonFolderFiles, onSelectFile]);

  const handleNext = useCallback(() => {
    if (hasNext) {
      setImageZoom(1);
      setIframeLoading(true);
      onSelectFile(nonFolderFiles[currentIndex + 1]);
    }
  }, [hasNext, currentIndex, nonFolderFiles, onSelectFile]);

  // Reset zoom & loading when file changes
  useEffect(() => {
    setImageZoom(1);
    setIframeLoading(true);
  }, [file?.id]);

  // Keyboard shortcut handlers
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handlePrev, handleNext, onClose]);

  if (!isOpen || !file) return null;

  const isImage = file.category === 'image';
  const isVideo = file.category === 'video';
  const isAudio = file.category === 'audio';

  const googlePreviewUrl = `https://drive.google.com/file/d/${file.id}/preview`;
  const googleViewLink = `https://drive.google.com/file/d/${file.id}/view`;
  const googleDownloadLink = `https://drive.google.com/uc?export=download&id=${file.id}`;
  const highResThumbnail = file.thumbnailLink ? file.thumbnailLink.replace(/=s\d+/, '=s1600') : undefined;

  const getFileCategoryIcon = (category: FileCategory) => {
    switch (category) {
      case 'video':
        return <FileVideo className="w-5 h-5 text-rose-500 shrink-0" />;
      case 'image':
        return <FileImage className="w-5 h-5 text-sky-500 shrink-0" />;
      case 'archive':
        return <FileArchive className="w-5 h-5 text-amber-500 shrink-0" />;
      case 'document':
        return <FileText className="w-5 h-5 text-emerald-500 shrink-0" />;
      case 'audio':
        return <FileAudio className="w-5 h-5 text-purple-500 shrink-0" />;
      default:
        return <File className="w-5 h-5 text-slate-400 dark:text-zinc-400 shrink-0" />;
    }
  };

  return (
    <div
      id="file-preview-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 dark:bg-black/85 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="file-preview-modal"
        className="relative w-full h-full max-w-7xl max-h-[96vh] flex flex-col bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-2xl text-slate-800 dark:text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-4 py-3 bg-slate-50/90 dark:bg-zinc-950/80 border-b border-slate-200/80 dark:border-white/8 flex items-center justify-between gap-3 shrink-0">
          {/* File Icon & Name */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="p-2 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-white/8 shrink-0 shadow-xs">
              {getFileCategoryIcon(file.category)}
            </div>
            <div className="min-w-0">
              <h2
                className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate max-w-md sm:max-w-xl tracking-tight"
                title={file.name}
              >
                {file.name}
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                <span className="font-mono">{formatBytes(file.size)}</span>
                {file.modifiedTime && (
                  <>
                    <span>•</span>
                    <span>Diubah: {formatDate(file.modifiedTime)}</span>
                  </>
                )}
                {nonFolderFiles.length > 1 && (
                  <>
                    <span>•</span>
                    <span className="text-slate-400 dark:text-zinc-500 font-mono">
                      {currentIndex + 1} / {nonFolderFiles.length}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Zoom Controls for Images */}
            {isImage && (
              <div className="hidden sm:flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 p-1 rounded-xl border border-slate-200 dark:border-white/8 mr-2">
                <button
                  onClick={() => setImageZoom((z) => Math.max(0.5, z - 0.25))}
                  title="Kecilkan (Zoom Out)"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-mono text-slate-700 dark:text-zinc-300 px-1.5 font-semibold">
                  {Math.round(imageZoom * 100)}%
                </span>
                <button
                  onClick={() => setImageZoom((z) => Math.min(3, z + 0.25))}
                  title="Besarkan (Zoom In)"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setImageZoom(1)}
                  title="Reset Zoom"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Quick Transfer Button */}
            {onTransferFile && (
              <button
                onClick={() => {
                  onTransferFile(file);
                  onClose();
                }}
                title={`Pindahkan ke ${targetAccount?.displayName || 'Drive Sebelah'}`}
                className="px-3 py-1.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/30 active:scale-95"
              >
                <span>Pindah</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Open in Google Drive Link */}
            <a
              href={googleViewLink}
              target="_blank"
              rel="noopener noreferrer"
              title="Buka fail ini terus dalam Google Drive"
              className="p-2 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 border border-slate-200 dark:border-white/8 rounded-xl text-xs flex items-center gap-1 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span className="hidden md:inline">Buka di Drive</span>
            </a>

            {/* Direct Download Link */}
            <a
              href={googleDownloadLink}
              target="_blank"
              rel="noopener noreferrer"
              title="Muat Turun Fail"
              className="p-2 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 border border-slate-200 dark:border-white/8 rounded-xl text-xs flex items-center gap-1 transition-colors"
            >
              <Download className="w-4 h-4" />
            </a>

            {/* Toggle Info Drawer */}
            <button
              onClick={() => setShowInfo((prev) => !prev)}
              title="Maklumat Fail"
              className={`p-2 rounded-xl text-xs transition-all border ${
                showInfo
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:text-white dark:border-white/8 dark:hover:bg-zinc-700'
              }`}
            >
              <Info className="w-4 h-4" />
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              title="Tutup (Esc)"
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body / Main Content Area */}
        <div className="relative flex-1 flex overflow-hidden bg-slate-100/70 dark:bg-zinc-950/70">
          {/* Previous File Button */}
          {hasPrevious && (
            <button
              onClick={handlePrev}
              title="Fail Sebelumnya (Arrow Left)"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-30 p-2.5 rounded-full bg-white/90 dark:bg-zinc-900/90 hover:bg-white dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/10 shadow-xl backdrop-blur-md transition-all hover:scale-110 active:scale-95"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {/* Next File Button */}
          {hasNext && (
            <button
              onClick={handleNext}
              title="Fail Seterusnya (Arrow Right)"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-30 p-2.5 rounded-full bg-white/90 dark:bg-zinc-900/90 hover:bg-white dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/10 shadow-xl backdrop-blur-md transition-all hover:scale-110 active:scale-95"
              style={{ right: showInfo ? '332px' : '12px' }}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          {/* Center Preview Viewport */}
          <div className="flex-1 relative flex items-center justify-center p-2 sm:p-4 overflow-auto">
            {/* 1. Image Viewer with Zoom & Pan */}
            {isImage ? (
              <div className="w-full h-full flex items-center justify-center overflow-auto">
                <img
                  src={highResThumbnail}
                  alt={file.name}
                  style={{ transform: `scale(${imageZoom})`, transition: 'transform 0.15s ease' }}
                  className="max-h-full max-w-full object-contain rounded-xl shadow-2xl select-none"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.style.display = 'none';
                  }}
                />
              </div>
            ) : isAudio ? (
              /* 2. Audio Player */
              <div className="max-w-md w-full p-8 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl flex flex-col items-center gap-6 shadow-xl text-center">
                <div className="w-20 h-20 rounded-2xl bg-purple-50 dark:bg-purple-500/20 border border-purple-200 dark:border-purple-500/30 flex items-center justify-center text-purple-600 dark:text-purple-400">
                  <FileAudio className="w-10 h-10" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100">{file.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 font-mono">{formatBytes(file.size)}</p>
                </div>
                <iframe
                  src={googlePreviewUrl}
                  title={file.name}
                  className="w-full h-32 rounded-xl border-0 bg-transparent"
                  allow="autoplay"
                />
              </div>
            ) : (
              /* 3. Google Drive Embedded Viewer */
              <div className="w-full h-full relative rounded-xl overflow-hidden bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10">
                {iframeLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-zinc-900 z-10">
                    <div className="w-8 h-8 border-2 border-indigo-600 dark:border-indigo-500 border-t-transparent rounded-full animate-spin" />
                    <p className="text-xs text-slate-500 dark:text-zinc-400">Memuatkan pratonton Google Drive...</p>
                  </div>
                )}
                <iframe
                  src={googlePreviewUrl}
                  title={file.name}
                  className="w-full h-full border-0"
                  allow="autoplay; fullscreen"
                  onLoad={() => setIframeLoading(false)}
                />
              </div>
            )}
          </div>

          {/* Info & Metadata Sidebar */}
          {showInfo && (
            <div className="w-80 bg-white dark:bg-zinc-900 border-l border-slate-200 dark:border-white/10 p-5 flex flex-col gap-5 overflow-y-auto shrink-0 animate-in slide-in-from-right duration-200 text-slate-800 dark:text-zinc-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-white/8">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Maklumat Fail</span>
                </h3>
                <button
                  onClick={() => setShowInfo(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Metadata List */}
              <div className="space-y-4 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-zinc-500 block mb-1 text-[11px]">Nama Fail</span>
                  <p className="text-slate-900 dark:text-zinc-200 font-semibold break-all">{file.name}</p>
                </div>

                <div>
                  <span className="text-slate-500 dark:text-zinc-500 block mb-1 text-[11px]">Saiz Fail</span>
                  <p className="text-slate-900 dark:text-zinc-200 font-mono font-semibold">
                    {formatBytes(file.size)}
                    <span className="text-slate-500 font-normal ml-1">
                      ({(file.size || 0).toLocaleString()} bait)
                    </span>
                  </p>
                </div>

                <div>
                  <span className="text-slate-500 dark:text-zinc-500 block mb-1 text-[11px]">Jenis Fail (MIME Type)</span>
                  <p className="text-slate-800 dark:text-zinc-200 font-mono text-[11px] bg-slate-100 dark:bg-zinc-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/6 break-all">
                    {file.mimeType}
                  </p>
                </div>

                <div>
                  <span className="text-slate-500 dark:text-zinc-500 block mb-1 text-[11px]">Kategori</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/25 font-semibold capitalize text-[11px]">
                    <Tag className="w-3 h-3" />
                    {file.category}
                  </span>
                </div>

                {file.modifiedTime && (
                  <div>
                    <span className="text-slate-500 dark:text-zinc-500 block mb-1 text-[11px]">Tarikh Kemas Kini</span>
                    <p className="text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
                      <span>{new Date(file.modifiedTime).toLocaleString('ms-MY')}</span>
                    </p>
                  </div>
                )}

                {account && (
                  <div>
                    <span className="text-slate-500 dark:text-zinc-500 block mb-1 text-[11px]">Pemilik Akaun</span>
                    <p className="text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                      <HardDrive className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
                      <span>{account.displayName} ({account.email})</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Footer Actions in Drawer */}
              <div className="mt-auto pt-4 border-t border-slate-200/80 dark:border-white/8 space-y-2">
                <a
                  href={googleViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors border border-slate-200 dark:border-white/8"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka di Google Drive</span>
                </a>

                {onTransferFile && (
                  <button
                    onClick={() => {
                      onTransferFile(file);
                      onClose();
                    }}
                    className="w-full py-2 px-3 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-md shadow-indigo-600/30 active:scale-95"
                  >
                    <span>Pindahkan Fail Ini</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
