import React, { useState } from 'react';
import {
  UserPlus,
  Trash2,
  X,
  Users,
  KeyRound,
  ChevronDown,
  ChevronUp,
  HardDrive,
  ExternalLink,
} from 'lucide-react';
import { DriveAccount } from '../types';
import { formatBytes } from '../utils/fileHelpers';

interface AccountManagerModalProps {
  isOpen: boolean;
  accounts: DriveAccount[];
  onClose: () => void;
  onConnectNewAccount: () => void;
  onConnectWithToken?: (token: string) => Promise<void>;
  onRemoveAccount: (accountId: string) => void;
}

export const AccountManagerModal: React.FC<AccountManagerModalProps> = ({
  isOpen,
  accounts,
  onClose,
  onConnectNewAccount,
  onConnectWithToken,
  onRemoveAccount,
}) => {
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [customToken, setCustomToken] = useState('');
  const [isSubmittingToken, setIsSubmittingToken] = useState(false);

  if (!isOpen) return null;

  const handleTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customToken.trim() || !onConnectWithToken) return;
    try {
      setIsSubmittingToken(true);
      await onConnectWithToken(customToken.trim());
      setCustomToken('');
      setShowTokenInput(false);
    } catch {
      // Handled by parent toast
    } finally {
      setIsSubmittingToken(false);
    }
  };

  return (
    <div
      id="account-manager-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="account-manager-modal"
        className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 overflow-hidden text-xs text-slate-800 dark:text-zinc-200 backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/8 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 tracking-tight">
                Akaun Google Drive Disambung
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">Urus atau tambah akaun Google Drive</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Connected Accounts List */}
        <div className="my-4 space-y-2.5 max-h-72 overflow-y-auto no-scrollbar">
          {accounts.length === 0 ? (
            <div className="py-8 text-center text-slate-400 dark:text-zinc-500 flex flex-col items-center gap-2">
              <HardDrive className="w-8 h-8 text-slate-300 dark:text-zinc-600" />
              <p className="text-xs">Tiada akaun disambungkan lagi.</p>
            </div>
          ) : (
            accounts.map((acc) => {
              const usagePercent = Math.min(
                100,
                Math.round(((acc.quota?.usage || 0) / (acc.quota?.limit || 1)) * 100)
              );

              return (
                <div
                  key={acc.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-white/6 bg-slate-50/70 hover:bg-slate-100/70 dark:bg-zinc-800/60 dark:hover:bg-zinc-800/90 transition-all flex items-center justify-between gap-3 group"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-tr from-indigo-500 to-cyan-400 p-[1px] shrink-0">
                        <div className="w-full h-full rounded-[6px] bg-white dark:bg-zinc-900 flex items-center justify-center text-[9px] font-bold text-indigo-600 dark:text-indigo-300 uppercase">
                          {acc.displayName ? acc.displayName.charAt(0) : 'G'}
                        </div>
                      </div>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate text-xs">
                        {acc.displayName}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5 ml-8">{acc.email}</p>

                    {acc.quota && (
                      <div className="mt-2 ml-8 flex items-center gap-2 text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                        <span>
                          {formatBytes(acc.quota.usage)} / {formatBytes(acc.quota.limit)}
                        </span>
                        <span className="text-indigo-600 dark:text-indigo-400 font-semibold">({usagePercent}%)</span>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => onRemoveAccount(acc.id)}
                    title="Nyahsambung akaun ini"
                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-500/10 rounded-lg transition-colors shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Action Buttons */}
        <div className="pt-3.5 border-t border-slate-200/80 dark:border-white/8 space-y-2.5">
          <button
            id="btn-add-google-drive"
            onClick={onConnectNewAccount}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-600/30 active:scale-95"
          >
            <UserPlus className="h-4 w-4" />
            <span>Sambungkan Akaun Google (OAuth Popup)</span>
          </button>

          {/* Direct Token Fallback Drawer */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowTokenInput(!showTokenInput)}
              className="text-[11px] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 flex items-center justify-between w-full py-1.5 px-1 transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                Sambung guna Direct Access Token
              </span>
              {showTokenInput ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {showTokenInput && (
              <form onSubmit={handleTokenSubmit} className="mt-2 p-3 bg-slate-50 dark:bg-zinc-800/50 rounded-xl border border-slate-200 dark:border-white/6 space-y-2.5">
                <p className="text-[10px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                  Pilihan bagi akaun institusi: Salin token dari <a href="https://developers.google.com/oauthplayground" target="_blank" rel="noreferrer" className="text-indigo-600 dark:text-indigo-400 underline inline-flex items-center gap-0.5 font-medium">Google OAuth Playground <ExternalLink className="w-2.5 h-2.5" /></a> (Scope: <code>drive</code>).
                </p>
                <input
                  type="password"
                  placeholder="ya29.a0AfH6..."
                  value={customToken}
                  onChange={(e) => setCustomToken(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 font-mono text-[11px] outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  disabled={!customToken.trim() || isSubmittingToken}
                  className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 dark:bg-zinc-700 dark:hover:bg-zinc-600 disabled:opacity-50 text-white font-semibold text-[11px] transition-colors"
                >
                  {isSubmittingToken ? 'Menyemak Token...' : 'Sahkan & Sambung Akaun'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
