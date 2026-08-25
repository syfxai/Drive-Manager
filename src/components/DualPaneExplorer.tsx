import React from 'react';
import {
  ArrowRight,
  ArrowLeft,
  ArrowRightLeft,
} from 'lucide-react';
import { DriveAccount, DriveFile } from '../types';
import { DrivePane } from './DrivePane';

interface DualPaneExplorerProps {
  leftAccount: DriveAccount | null;
  rightAccount: DriveAccount | null;
  allAccounts: DriveAccount[];
  leftFiles: DriveFile[];
  rightFiles: DriveFile[];
  leftLoading: boolean;
  rightLoading: boolean;
  leftScopeError?: string | null;
  rightScopeError?: string | null;
  leftBreadcrumbs: { id: string; name: string }[];
  rightBreadcrumbs: { id: string; name: string }[];
  leftSelectedIds: string[];
  rightSelectedIds: string[];
  transferMode: 'copy' | 'move';
  onConnectAccount?: () => void;
  onSelectLeftAccount: (id: string) => void;
  onSelectRightAccount: (id: string) => void;
  onSwapAccounts: () => void;
  onNavigateLeftBreadcrumb: (index: number) => void;
  onNavigateRightBreadcrumb: (index: number) => void;
  onSelectLeftRootType: (type: 'root' | 'sharedWithMe') => void;
  onSelectRightRootType: (type: 'root' | 'sharedWithMe') => void;
  onOpenLeftFolder: (folder: DriveFile) => void;
  onOpenRightFolder: (folder: DriveFile) => void;
  onPreviewLeftFile: (file: DriveFile) => void;
  onPreviewRightFile: (file: DriveFile) => void;
  onRefreshLeft: () => void;
  onRefreshRight: () => void;
  onOpenLeftAnalyzer: () => void;
  onOpenRightAnalyzer: () => void;
  onOpenLeftOptimizer: () => void;
  onOpenRightOptimizer: () => void;
  onOpenLeftNewFolder: () => void;
  onOpenRightNewFolder: () => void;
  onToggleSelectLeftFile: (file: DriveFile, isMulti: boolean) => void;
  onToggleSelectRightFile: (file: DriveFile, isMulti: boolean) => void;
  onSelectAllLeft: (files: DriveFile[]) => void;
  onSelectAllRight: (files: DriveFile[]) => void;
  onClearLeftSelection: () => void;
  onClearRightSelection: () => void;
  onDeleteLeftFile: (file: DriveFile) => void;
  onDeleteRightFile: (file: DriveFile) => void;
  onDeleteLeftSelected: () => void;
  onDeleteRightSelected: () => void;
  onTransferLeftToRight: (file?: DriveFile) => void;
  onTransferRightToLeft: (file?: DriveFile) => void;
}

export const DualPaneExplorer: React.FC<DualPaneExplorerProps> = ({
  leftAccount,
  rightAccount,
  allAccounts,
  leftFiles,
  rightFiles,
  leftLoading,
  rightLoading,
  leftScopeError,
  rightScopeError,
  leftBreadcrumbs,
  rightBreadcrumbs,
  leftSelectedIds,
  rightSelectedIds,
  transferMode,
  onConnectAccount,
  onSelectLeftAccount,
  onSelectRightAccount,
  onSwapAccounts,
  onNavigateLeftBreadcrumb,
  onNavigateRightBreadcrumb,
  onSelectLeftRootType,
  onSelectRightRootType,
  onOpenLeftFolder,
  onOpenRightFolder,
  onPreviewLeftFile,
  onPreviewRightFile,
  onRefreshLeft,
  onRefreshRight,
  onOpenLeftAnalyzer,
  onOpenRightAnalyzer,
  onOpenLeftOptimizer,
  onOpenRightOptimizer,
  onOpenLeftNewFolder,
  onOpenRightNewFolder,
  onToggleSelectLeftFile,
  onToggleSelectRightFile,
  onSelectAllLeft,
  onSelectAllRight,
  onClearLeftSelection,
  onClearRightSelection,
  onDeleteLeftFile,
  onDeleteRightFile,
  onDeleteLeftSelected,
  onDeleteRightSelected,
  onTransferLeftToRight,
  onTransferRightToLeft,
}) => {
  return (
    <div className="flex flex-col lg:flex-row items-stretch gap-3.5">
      {/* Left Pane */}
      <div className="flex-1 min-w-0">
        <DrivePane
          paneId="left"
          title="Drive A"
          account={leftAccount}
          allAccounts={allAccounts}
          files={leftFiles}
          isLoading={leftLoading}
          scopeError={leftScopeError}
          breadcrumbs={leftBreadcrumbs}
          selectedFileIds={leftSelectedIds}
          oppositeAccountName={rightAccount?.displayName}
          onSelectAccount={onSelectLeftAccount}
          onConnectAccount={onConnectAccount}
          onNavigateBreadcrumb={onNavigateLeftBreadcrumb}
          onSelectRootType={onSelectLeftRootType}
          onOpenFolder={onOpenLeftFolder}
          onPreviewFile={onPreviewLeftFile}
          onRefresh={onRefreshLeft}
          onOpenAnalyzer={onOpenLeftAnalyzer}
          onOpenOptimizer={onOpenLeftOptimizer}
          onOpenNewFolder={onOpenLeftNewFolder}
          onToggleSelectFile={onToggleSelectLeftFile}
          onSelectAll={onSelectAllLeft}
          onClearSelection={onClearLeftSelection}
          onDeleteFile={onDeleteLeftFile}
          onDeleteSelected={onDeleteLeftSelected}
          onTransferFile={(f) => onTransferLeftToRight(f)}
          onTransferSelected={() => onTransferLeftToRight()}
          onDropTransfer={(f) => onTransferRightToLeft(f)}
        />
      </div>

      {/* Center Transfer Floating Controls */}
      <div className="flex lg:flex-col items-center justify-center gap-2 py-2 shrink-0 self-center">
        <div className="flex lg:flex-col items-center gap-1.5 p-1.5 rounded-2xl bg-white/90 dark:bg-zinc-900/90 border border-slate-200 dark:border-white/8 backdrop-blur-xl shadow-lg dark:shadow-xl dark:shadow-black/40">
          <button
            id="btn-bridge-left-to-right"
            onClick={() => onTransferLeftToRight()}
            disabled={!leftAccount || (!rightAccount && allAccounts.length === 0) || leftSelectedIds.length === 0}
            title="Salin/Pindah Pilihan ke Kanan (→)"
            className="p-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 disabled:opacity-20 disabled:pointer-events-none text-white rounded-xl transition-all shadow-md shadow-indigo-600/30 active:scale-95 group"
          >
            <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
          </button>

          <button
            id="btn-swap-panes"
            onClick={onSwapAccounts}
            disabled={allAccounts.length < 2}
            title="Tukar Posisi Drive Kiri & Kanan"
            className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 disabled:opacity-20 disabled:pointer-events-none text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white rounded-xl border border-slate-200 dark:border-white/6 transition-colors active:scale-95 group"
          >
            <ArrowRightLeft className="h-3.5 w-3.5 group-hover:rotate-180 transition-transform duration-300" />
          </button>

          <button
            id="btn-bridge-right-to-left"
            onClick={() => onTransferRightToLeft()}
            disabled={!leftAccount || !rightAccount || rightSelectedIds.length === 0}
            title="Salin/Pindah Pilihan ke Kiri (←)"
            className="p-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 disabled:opacity-20 disabled:pointer-events-none text-white rounded-xl transition-all shadow-md shadow-indigo-600/30 active:scale-95 group"
          >
            <ArrowLeft className="h-4 w-4 group-hover:-translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>

      {/* Right Pane */}
      <div className="flex-1 min-w-0">
        <DrivePane
          paneId="right"
          title="Drive B"
          account={rightAccount}
          allAccounts={allAccounts}
          files={rightFiles}
          isLoading={rightLoading}
          scopeError={rightScopeError}
          breadcrumbs={rightBreadcrumbs}
          selectedFileIds={rightSelectedIds}
          oppositeAccountName={leftAccount?.displayName}
          onSelectAccount={onSelectRightAccount}
          onConnectAccount={onConnectAccount}
          onNavigateBreadcrumb={onNavigateRightBreadcrumb}
          onSelectRootType={onSelectRightRootType}
          onOpenFolder={onOpenRightFolder}
          onPreviewFile={onPreviewRightFile}
          onRefresh={onRefreshRight}
          onOpenAnalyzer={onOpenRightAnalyzer}
          onOpenOptimizer={onOpenRightOptimizer}
          onOpenNewFolder={onOpenRightNewFolder}
          onToggleSelectFile={onToggleSelectRightFile}
          onSelectAll={onSelectAllRight}
          onClearSelection={onClearRightSelection}
          onDeleteFile={onDeleteRightFile}
          onDeleteSelected={onDeleteRightSelected}
          onTransferFile={(f) => onTransferRightToLeft(f)}
          onTransferSelected={() => onTransferRightToLeft()}
          onDropTransfer={(f) => onTransferLeftToRight(f)}
        />
      </div>
    </div>
  );
};
