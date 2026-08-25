import React from 'react';
import {
  ArrowRightLeft,
  Plus,
  Activity,
  Users,
  Sun,
  Moon,
} from 'lucide-react';
import { DriveAccount, TransferJob } from '../types';

interface NavbarProps {
  accounts: DriveAccount[];
  jobs: TransferJob[];
  transferMode: 'copy' | 'move';
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onToggleTransferMode: () => void;
  onOpenAccountManager: () => void;
  onOpenQueue: () => void;
  onConnectAccount: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  accounts,
  jobs,
  transferMode,
  theme,
  onToggleTheme,
  onToggleTransferMode,
  onOpenAccountManager,
  onOpenQueue,
  onConnectAccount,
}) => {
  const activeJobsCount = jobs.filter(
    (j) => j.status === 'downloading' || j.status === 'uploading' || j.status === 'pending'
  ).length;

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-white/80 dark:bg-zinc-950/80 border-b border-slate-200/80 dark:border-white/5 select-none transition-all">
      <div className="w-full max-w-[1700px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand & App Title */}
        <div className="flex items-center gap-3.5">
          <div className="relative group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 p-[1px] shadow-lg shadow-indigo-500/20">
              <div className="w-full h-full rounded-[11px] bg-white dark:bg-zinc-950/90 flex items-center justify-center text-slate-800 dark:text-white">
                <ArrowRightLeft className="w-4 h-4 text-indigo-600 dark:text-indigo-300 group-hover:rotate-180 transition-transform duration-500" />
              </div>
            </div>
            {/* Live active dot */}
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-zinc-950 animate-pulse" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 dark:text-zinc-100 text-sm tracking-tight">
                Drive Manager
              </span>
              <span className="text-[10px] font-semibold tracking-wide uppercase px-1.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                v2.0
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-normal block leading-tight">
              Pengurus Storan &amp; Pemindahan Google Drive
            </span>
          </div>
        </div>

        {/* Global Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Transfer Mode Segmented Toggle */}
          <div className="hidden sm:flex items-center p-1 rounded-xl bg-slate-100 dark:bg-zinc-900/90 border border-slate-200 dark:border-white/6 shadow-inner text-xs">
            <button
              id="mode-copy"
              onClick={() => transferMode !== 'copy' && onToggleTransferMode()}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all duration-200 ${
                transferMode === 'copy'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-sm border border-slate-200/80 dark:border-white/10'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
              }`}
            >
              Salin (Copy)
            </button>
            <button
              id="mode-move"
              onClick={() => transferMode !== 'move' && onToggleTransferMode()}
              title="Padam fail di Drive asal selepas selesai dipindahkan untuk jimatkan storan"
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all duration-200 ${
                transferMode === 'move'
                  ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white shadow-sm font-semibold'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
              }`}
            >
              Pindah (Move &amp; Padam)
            </button>
          </div>

          {/* Theme Toggle Button (Light / Dark) */}
          <button
            id="btn-toggle-theme"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Tukar ke Tema Cerah (Light Mode)' : 'Tukar ke Tema Gelap (Dark Mode)'}
            className="p-2 text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white bg-slate-100 hover:bg-slate-200/80 dark:bg-zinc-900 dark:hover:bg-zinc-800 rounded-xl border border-slate-200/80 dark:border-white/8 transition-all active:scale-95 shadow-sm"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400 transition-transform duration-300 hover:rotate-45" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-600 transition-transform duration-300 hover:-rotate-12" />
            )}
          </button>

          {/* Add Account Button */}
          <button
            id="btn-add-account"
            onClick={onConnectAccount}
            className="px-3.5 py-1.5 text-xs font-semibold bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-xl shadow-lg shadow-indigo-600/25 hover:shadow-indigo-600/40 border border-indigo-400/30 flex items-center gap-1.5 transition-all duration-200 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tambah Akaun</span>
            <span className="sm:hidden">Tambah</span>
          </button>

          {/* Connected Accounts Manager Button */}
          <button
            id="btn-open-account-manager"
            onClick={onOpenAccountManager}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 dark:text-zinc-200 dark:hover:text-white bg-slate-100/90 hover:bg-slate-200/90 dark:bg-zinc-900/90 dark:hover:bg-zinc-800/90 rounded-xl border border-slate-200/80 dark:border-white/8 flex items-center gap-2 transition-all duration-200 active:scale-95 shadow-sm"
          >
            <Users className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>
              {accounts.length} <span className="text-slate-500 dark:text-zinc-400 font-normal">Akaun</span>
            </span>
          </button>

          {/* Transfer Queue Button */}
          <button
            id="btn-toggle-queue"
            onClick={onOpenQueue}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-xl border transition-all duration-200 flex items-center gap-2 active:scale-95 shadow-sm ${
              activeJobsCount > 0
                ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white border-indigo-400/30 shadow-indigo-500/25 animate-pulse'
                : 'text-slate-700 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white bg-slate-100/90 hover:bg-slate-200/90 dark:bg-zinc-900/90 dark:hover:bg-zinc-800/90 border-slate-200/80 dark:border-white/8'
            }`}
          >
            <Activity className={`w-3.5 h-3.5 ${activeJobsCount > 0 ? 'text-white' : 'text-cyan-500 dark:text-cyan-400'}`} />
            <span className="hidden sm:inline">Aktiviti</span>
            {activeJobsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-md bg-white text-indigo-900 font-mono text-[10px] font-bold">
                {activeJobsCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
