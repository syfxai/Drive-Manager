import React from 'react';
import { AlertTriangle, Trash2, X, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  itemNames?: string[];
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Sahkan',
  cancelLabel = 'Batal',
  isDestructive = true,
  itemNames = [],
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        id="confirmation-modal-backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-md p-4"
        onClick={onCancel}
      >
        <motion.div
          id="confirmation-modal-card"
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.15 }}
          className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-white/10 p-6 overflow-hidden text-slate-800 dark:text-zinc-100 backdrop-blur-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                  isDestructive
                    ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-500/15 dark:border-rose-500/30 dark:text-rose-400'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-600 dark:bg-indigo-500/15 dark:border-indigo-500/30 dark:text-indigo-400'
                }`}
              >
                {isDestructive ? <AlertTriangle className="h-5 w-5" /> : <ArrowRight className="h-5 w-5" />}
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100 tracking-tight">{title}</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">{message}</p>
              </div>
            </div>
            <button
              id="btn-close-confirm"
              onClick={onCancel}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {itemNames.length > 0 && (
            <div className="mt-4 max-h-36 overflow-y-auto rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-200 dark:border-white/6 p-3 text-xs text-slate-700 dark:text-zinc-300 divide-y divide-slate-200/50 dark:divide-white/5 no-scrollbar">
              <p className="font-semibold text-slate-500 dark:text-zinc-400 pb-1.5 uppercase tracking-wider text-[10px]">
                Item Terlibat ({itemNames.length}):
              </p>
              {itemNames.map((name, i) => (
                <div key={i} className="py-1.5 truncate font-mono text-slate-800 dark:text-zinc-300">
                  • {name}
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button
              id="btn-cancel-action"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-zinc-800 rounded-xl transition-colors"
            >
              {cancelLabel}
            </button>
            <button
              id="btn-confirm-action"
              onClick={onConfirm}
              className={`px-5 py-2 text-xs font-semibold text-white rounded-xl shadow-lg transition-all flex items-center gap-1.5 active:scale-95 ${
                isDestructive
                  ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/30'
                  : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30'
              }`}
            >
              {isDestructive && <Trash2 className="h-3.5 w-3.5" />}
              {confirmLabel}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
