import React from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  X,
  RefreshCw,
  Trash2,
  ArrowRight,
  Minimize2,
  AlertCircle,
  Pause,
  Play,
  KeyRound,
} from 'lucide-react';
import { TransferJob } from '../types';
import { formatBytes } from '../utils/fileHelpers';

interface TransferQueueDrawerProps {
  isOpen: boolean;
  isMinimized: boolean;
  jobs: TransferJob[];
  onClose?: () => void;
  onToggleOpen?: () => void;
  onToggleMinimize?: () => void;
  onClearCompleted?: () => void;
  onRetryJob?: (job: TransferJob) => void;
  onCancelJob?: (jobId: string) => void;
  onPauseJob?: (jobId: string) => void;
  onResumeJob?: (jobId: string) => void;
  onReauth?: () => void;
}

export const TransferQueueDrawer: React.FC<TransferQueueDrawerProps> = ({
  isOpen,
  isMinimized,
  jobs,
  onClose,
  onToggleOpen,
  onToggleMinimize,
  onClearCompleted,
  onRetryJob,
  onCancelJob,
  onPauseJob,
  onResumeJob,
  onReauth,
}) => {
  if (!isOpen) return null;

  const handleClose = () => {
    if (onClose) onClose();
    else if (onToggleOpen) onToggleOpen();
  };

  const handleRetry = (job: TransferJob) => {
    if (onRetryJob) {
      onRetryJob(job);
    }
  };

  const activeJobs = jobs.filter((j) => j.status === 'downloading' || j.status === 'uploading');
  const pausedJobs = jobs.filter((j) => j.status === 'paused' || j.status === 'token_expired');
  const pendingJobs = jobs.filter((j) => j.status === 'pending');
  const completedJobs = jobs.filter((j) => j.status === 'completed');
  const failedJobs = jobs.filter((j) => j.status === 'failed');

  if (isMinimized) {
    return (
      <div
        id="minimized-transfer-queue"
        className="fixed bottom-5 right-5 z-40 bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-100 rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl p-3.5 flex items-center gap-3 cursor-pointer text-xs transition-all backdrop-blur-xl hover:bg-slate-50 dark:hover:bg-zinc-800 active:scale-95"
        onClick={onToggleMinimize}
      >
        <Activity className={`h-4 w-4 ${activeJobs.length > 0 ? 'text-indigo-600 dark:text-indigo-400 animate-pulse' : 'text-slate-400'}`} />
        <span className="font-semibold">
          {activeJobs.length > 0
            ? `Pindahan: ${activeJobs.length} aktif (${pendingJobs.length} menunggu)`
            : pausedJobs.length > 0
            ? `${pausedJobs.length} dijeda / token luput`
            : failedJobs.length > 0
            ? `${failedJobs.length} gagal • ${completedJobs.length} selesai`
            : `${completedJobs.length} selesai`}
        </span>
        <button
          id="close-minimized-queue-btn"
          onClick={(e) => {
            e.stopPropagation();
            handleClose();
          }}
          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      id="transfer-queue-drawer"
      className="fixed bottom-5 right-5 z-40 w-full max-w-md bg-white dark:bg-[#16171c] rounded-3xl shadow-2xl border border-slate-200 dark:border-white/10 overflow-hidden flex flex-col max-h-[420px] text-xs text-slate-800 dark:text-zinc-100 backdrop-blur-2xl animate-in fade-in slide-in-from-bottom-2 duration-200"
    >
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/8 bg-slate-50/90 dark:bg-zinc-950/70 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shadow-xs">
            <Activity className="h-4 w-4" />
          </div>
          <span className="font-bold text-slate-900 dark:text-zinc-100 text-sm">Barisan Pindahan Fail</span>
          <span className="text-xs text-slate-400 dark:text-zinc-500 font-mono">({jobs.length})</span>
        </div>

        <div className="flex items-center gap-1.5">
          {completedJobs.length > 0 && onClearCompleted && (
            <button
              onClick={onClearCompleted}
              className="text-[11px] text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white px-2.5 py-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/5 transition-colors font-semibold"
              title="Kosongkan yang telah selesai"
            >
              Padam Selesai
            </button>
          )}

          {onToggleMinimize && (
            <button
              onClick={onToggleMinimize}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/5 transition-colors"
              title="Kecilkan"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
          )}

          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/5 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Queue Content List */}
      <div className="overflow-y-auto flex-1 p-3.5 space-y-2.5 no-scrollbar divide-y divide-slate-100 dark:divide-white/[0.03]">
        {jobs.length === 0 ? (
          <div className="py-12 text-center text-slate-400 dark:text-zinc-500 font-medium">
            Tiada pemindahan fail aktif atau dalam barisan.
          </div>
        ) : (
          jobs.map((job) => {
            const isProcessing = job.status === 'downloading' || job.status === 'uploading';
            const isPaused = job.status === 'paused';
            const isTokenExpired = job.status === 'token_expired';

            return (
              <div
                key={job.id}
                className={`pt-2.5 first:pt-0 rounded-2xl p-3 transition-colors ${
                  isProcessing
                    ? 'bg-indigo-50/80 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/20'
                    : isTokenExpired
                    ? 'bg-rose-50/80 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/20'
                    : isPaused
                    ? 'bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20'
                    : 'hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-slate-900 dark:text-zinc-200 truncate tracking-tight text-xs" title={job.file.name}>
                        {job.file.name}
                      </p>
                      {isTokenExpired && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 font-semibold shrink-0">
                          Sesi Luput
                        </span>
                      )}
                      {isPaused && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 font-semibold shrink-0">
                          Dijeda (Paused)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-zinc-400 mt-1">
                      <span className="font-mono">{formatBytes(job.file.size)}</span>
                      <span>•</span>
                      <span className="text-slate-600 dark:text-zinc-400 truncate font-medium">
                        {job.sourceAccountEmail.split('@')[0]} ➔ {job.targetAccountEmail.split('@')[0]}
                      </span>
                    </div>
                  </div>

                  {/* Action controls per job */}
                  <div className="shrink-0 flex items-center gap-1">
                    {/* Pause / Resume button */}
                    {isProcessing && onPauseJob && (
                      <button
                        onClick={() => onPauseJob(job.id)}
                        className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 dark:text-zinc-300 dark:hover:text-indigo-300 dark:hover:bg-white/10 transition-colors"
                        title="Jeda Pemindahan (Pause)"
                      >
                        <Pause className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {isPaused && onResumeJob && (
                      <button
                        onClick={() => onResumeJob(job.id)}
                        className="px-2 py-1 rounded-lg bg-indigo-600 text-white font-semibold flex items-center gap-1 shadow-xs hover:bg-indigo-500 transition-all text-[10px]"
                        title="Sambung Semula (Resume)"
                      >
                        <Play className="h-3 w-3 fill-white" />
                        <span>Sambung</span>
                      </button>
                    )}

                    {isTokenExpired && onReauth && (
                      <button
                        onClick={onReauth}
                        className="px-2 py-1 rounded-lg bg-rose-600 text-white font-semibold flex items-center gap-1 shadow-xs hover:bg-rose-500 transition-all text-[10px]"
                        title="Perbaharui Sesi & Sambung"
                      >
                        <KeyRound className="h-3 w-3" />
                        <span>Log Masuk</span>
                      </button>
                    )}

                    {job.status === 'completed' && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
                    )}

                    {job.status === 'failed' && (
                      <div className="flex items-center gap-1">
                        <AlertCircle className="h-4 w-4 text-rose-500 dark:text-rose-400" />
                        {onRetryJob && (
                          <button
                            onClick={() => handleRetry(job)}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                            title="Cuba semula"
                          >
                            <RefreshCw className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}

                    {job.status === 'pending' && <Clock className="h-4 w-4 text-slate-400 dark:text-zinc-500" />}

                    {onCancelJob && (job.status === 'pending' || isProcessing || isPaused || isTokenExpired) && (
                      <button
                        onClick={() => onCancelJob(job.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:text-zinc-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                        title="Batal"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                {(isProcessing || isPaused || isTokenExpired) && (
                  <div className="mt-2.5 space-y-1">
                    <div className="w-full bg-slate-200 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isTokenExpired
                            ? 'bg-rose-500'
                            : isPaused
                            ? 'bg-amber-500'
                            : 'bg-gradient-to-r from-indigo-500 to-cyan-400'
                        }`}
                        style={{ width: `${Math.max(3, job.progress)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400">
                      <span>{isTokenExpired ? 'Sesi Google luput (klik Log Masuk untuk sambung)' : isPaused ? 'Dijeda' : job.status === 'downloading' ? 'Memuat turun...' : 'Memuat naik...'}</span>
                      <span className="font-mono text-indigo-600 dark:text-indigo-400 font-bold">{job.progress}%</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
