import React, { useState } from 'react';
import { Folder, FolderPlus, ArrowRight, X, ShieldCheck, CheckCheck, RefreshCw } from 'lucide-react';
import { DriveFile, ConflictStrategy } from '../types';
import { formatBytes } from '../utils/fileHelpers';

interface TransferDestinationModalProps {
  isOpen: boolean;
  filesToTransfer: DriveFile[];
  currentDestinationFolderName: string;
  targetDriveEmail: string;
  transferMode: 'copy' | 'move';
  onClose: () => void;
  onConfirm: (
    destinationOption: 'current' | 'new_folder',
    newFolderName?: string,
    conflictStrategy?: ConflictStrategy
  ) => void;
}

export const TransferDestinationModal: React.FC<TransferDestinationModalProps> = ({
  isOpen,
  filesToTransfer,
  currentDestinationFolderName,
  targetDriveEmail,
  transferMode,
  onClose,
  onConfirm,
}) => {
  const [destType, setDestType] = useState<'current' | 'new_folder'>('new_folder');
  const [newFolderName, setNewFolderName] = useState('Backup KPTM (2026)');
  const [conflictStrategy, setConflictStrategy] = useState<ConflictStrategy>('skip_existing');

  if (!isOpen || filesToTransfer.length === 0) return null;

  const totalBytes = filesToTransfer.reduce((acc, f) => acc + (f.size || 0), 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (destType === 'new_folder' && !newFolderName.trim()) return;
    onConfirm(
      destType,
      destType === 'new_folder' ? newFolderName.trim() : undefined,
      conflictStrategy
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div
        id="transfer-destination-modal"
        className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden text-slate-800 dark:text-zinc-100 backdrop-blur-2xl"
      >
        {/* Header */}
        <div className="p-4.5 border-b border-slate-200/80 dark:border-white/8 flex items-center justify-between bg-slate-50/80 dark:bg-zinc-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <FolderPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 tracking-tight">
                Pilih Folder &amp; Mod Sandaran
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                {filesToTransfer.length} item ({formatBytes(totalBytes)}) ke {targetDriveEmail}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {/* Section 1: Destination Folder */}
          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
              1. Lokasi Folder Sasaran
            </label>
            <div className="space-y-2">
              {/* Option 1: New Folder (Default) */}
              <label
                onClick={() => setDestType('new_folder')}
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                  destType === 'new_folder'
                    ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-500/12 ring-1 ring-indigo-500/30'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/80 dark:border-white/6 dark:bg-zinc-800/40 dark:hover:bg-zinc-800/70'
                }`}
              >
                <input
                  type="radio"
                  name="destType"
                  checked={destType === 'new_folder'}
                  onChange={() => setDestType('new_folder')}
                  className="mt-1 text-indigo-600 focus:ring-indigo-500 bg-white dark:bg-zinc-900 border-slate-300 dark:border-zinc-700"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
                    <FolderPlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Cipta Folder Baharu (Atau Guna Semula Jika Wujud)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 mb-2.5">
                    Jika folder dengan nama ini telah wujud, sistem akan terus menyegerak ke dalamnya tanpa membuat salinan berganda.
                  </p>

                  {destType === 'new_folder' && (
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder="Nama Folder (cth: Backup KPTM 2026)"
                      autoFocus
                      required
                      className="w-full px-3 py-2 bg-white dark:bg-zinc-950/80 border border-indigo-300 dark:border-indigo-500/50 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-900 dark:text-zinc-100 font-medium text-xs shadow-xs"
                    />
                  )}
                </div>
              </label>

              {/* Option 2: Current Active Folder */}
              <label
                onClick={() => setDestType('current')}
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                  destType === 'current'
                    ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-500/12 ring-1 ring-indigo-500/30'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/80 dark:border-white/6 dark:bg-zinc-800/40 dark:hover:bg-zinc-800/70'
                }`}
              >
                <input
                  type="radio"
                  name="destType"
                  checked={destType === 'current'}
                  onChange={() => setDestType('current')}
                  className="mt-1 text-indigo-600 focus:ring-indigo-500 bg-white dark:bg-zinc-900 border-slate-300 dark:border-zinc-700"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
                    <Folder className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
                    <span>Folder Semasa: {currentDestinationFolderName || 'My Drive (Utama)'}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Fail akan disalin terus ke dalam folder yang sedang dibuka pada pane sebelah.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Section 2: Conflict & Incremental Backup Strategy */}
          <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-white/6">
            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
              2. Tindakan Jika Fail / Folder Sudah Wujud
            </label>
            <div className="grid grid-cols-1 gap-2">
              {/* Skip Existing (Incremental Backup - Recommended) */}
              <label
                onClick={() => setConflictStrategy('skip_existing')}
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                  conflictStrategy === 'skip_existing'
                    ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-500/12 ring-1 ring-emerald-500/30'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/80 dark:border-white/6 dark:bg-zinc-800/40 dark:hover:bg-zinc-800/70'
                }`}
              >
                <input
                  type="radio"
                  name="conflictStrategy"
                  checked={conflictStrategy === 'skip_existing'}
                  onChange={() => setConflictStrategy('skip_existing')}
                  className="mt-0.5 text-emerald-600 focus:ring-emerald-500 bg-white dark:bg-zinc-900 border-slate-300 dark:border-zinc-700"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
                    <CheckCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Langkau Fail Wujud (Hanya Sandar Kandungan Baharu)</span>
                    <span className="ml-1 text-[10px] px-1.5 py-0.2 bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 rounded font-semibold">Disyorkan</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Sistem menyemak fail demi fail. Fail sedia ada dilangkau, dan hanya kandungan baharu disalin.
                  </p>
                </div>
              </label>

              {/* Overwrite Existing */}
              <label
                onClick={() => setConflictStrategy('overwrite')}
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                  conflictStrategy === 'overwrite'
                    ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-500/12 ring-1 ring-indigo-500/30'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/80 dark:border-white/6 dark:bg-zinc-800/40 dark:hover:bg-zinc-800/70'
                }`}
              >
                <input
                  type="radio"
                  name="conflictStrategy"
                  checked={conflictStrategy === 'overwrite'}
                  onChange={() => setConflictStrategy('overwrite')}
                  className="mt-0.5 text-indigo-600 focus:ring-indigo-500 bg-white dark:bg-zinc-900 border-slate-300 dark:border-zinc-700"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Gantikan Fail Lama (Overwrite)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Memadam fail lama di destinasi dan menyalin versi terkini dari sumber.
                  </p>
                </div>
              </label>
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-zinc-950/60 rounded-xl border border-slate-200 dark:border-white/5 flex items-center gap-2 text-[11px] text-slate-600 dark:text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Salinan diproses secara terus di pelayan Google tanpa membebankan kuota internet anda.</span>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200/80 dark:border-white/6">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-zinc-800 rounded-xl transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 rounded-xl flex items-center gap-1.5 transition-all shadow-lg shadow-indigo-600/30 active:scale-95"
            >
              <span>{transferMode === 'move' ? 'Mulakan Pemindahan' : 'Mulakan Sandaran'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
