import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Activity, Pause, Play, KeyRound, Trash2 } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { DualPaneExplorer } from './components/DualPaneExplorer';
import { StorageAnalyzerModal } from './components/StorageAnalyzerModal';
import { StorageSuggestionModal } from './components/StorageSuggestionModal';
import { AccountManagerModal } from './components/AccountManagerModal';
import { TransferQueueDrawer } from './components/TransferQueueDrawer';
import { ConfirmationModal } from './components/ConfirmationModal';
import { NewFolderModal } from './components/NewFolderModal';
import { TransferDestinationModal } from './components/TransferDestinationModal';
import { FilePreviewModal } from './components/FilePreviewModal';
import { DriveAccount, DriveFile, TransferJob, StorageAnalysis, ConflictStrategy } from './types';
import { signInWithGoogleAccount, createAccountFromToken, silentRefreshAccessToken } from './services/firebase';
import {
  fetchDriveFiles,
  fetchDriveQuota,
  fetchDriveStorageAnalysis,
  createDriveFolder,
  getOrCreateDriveFolder,
  deleteDriveFile,
  emptyDriveTrash,
  transferFileBetweenDrives,
} from './services/googleDrive';
import { formatBytes } from './utils/fileHelpers';

const STORAGE_KEY_ACCOUNTS = 'drivebridge_connected_accounts';
const STORAGE_KEY_TRANSFER_JOBS = 'drivebridge_transfer_jobs';
const STORAGE_KEY_THEME = 'drive_manager_theme';

export default function App() {
  // Theme state with localStorage persistence
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const savedTheme = localStorage.getItem(STORAGE_KEY_THEME);
      if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme;
    } catch {}
    return 'dark';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_THEME, theme);
    } catch {}
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Load saved accounts from localStorage (or fallback to sessionStorage)
  const [accounts, setAccounts] = useState<DriveAccount[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ACCOUNTS) || sessionStorage.getItem(STORAGE_KEY_ACCOUNTS);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [leftAccountId, setLeftAccountId] = useState<string>(() => accounts[0]?.id || '');
  const [rightAccountId, setRightAccountId] = useState<string>(() => accounts[1]?.id || accounts[0]?.id || '');

  // Files and loading states for both panes
  const [leftFiles, setLeftFiles] = useState<DriveFile[]>([]);
  const [rightFiles, setRightFiles] = useState<DriveFile[]>([]);
  const [leftLoading, setLeftLoading] = useState<boolean>(false);
  const [rightLoading, setRightLoading] = useState<boolean>(false);

  // Pane-specific scope/auth errors
  const [leftScopeError, setLeftScopeError] = useState<string | null>(null);
  const [rightScopeError, setRightScopeError] = useState<string | null>(null);

  // Breadcrumbs (default left to sharedWithMe or root, right to root)
  const [leftBreadcrumbs, setLeftBreadcrumbs] = useState([{ id: 'root', name: 'My Drive' }]);
  const [rightBreadcrumbs, setRightBreadcrumbs] = useState([{ id: 'root', name: 'My Drive' }]);

  // Selected file IDs for batch actions
  const [leftSelectedIds, setLeftSelectedIds] = useState<string[]>([]);
  const [rightSelectedIds, setRightSelectedIds] = useState<string[]>([]);

  // Transfer settings and queue with full persistence and interrupted job recovery
  const [transferMode, setTransferMode] = useState<'copy' | 'move'>('copy');
  const [jobs, setJobs] = useState<TransferJob[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TRANSFER_JOBS);
      if (saved) {
        const parsed: TransferJob[] = JSON.parse(saved);
        // Interrupted jobs (downloading/uploading) automatically recovered to pending
        return parsed.map((j) => {
          if (j.status === 'downloading' || j.status === 'uploading') {
            return { ...j, status: 'pending' as const };
          }
          return j;
        });
      }
    } catch (e) {
      console.error('Failed to load saved transfer jobs:', e);
    }
    return [];
  });

  const [isQueueOpen, setIsQueueOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TRANSFER_JOBS);
      if (saved) {
        const parsed: TransferJob[] = JSON.parse(saved);
        return parsed.some((j) => j.status !== 'completed' && j.status !== 'cancelled');
      }
    } catch {}
    return false;
  });
  const [isQueueMinimized, setIsQueueMinimized] = useState<boolean>(false);

  // Modals state
  const [isAccountManagerOpen, setIsAccountManagerOpen] = useState<boolean>(false);
  const [analyzerAccount, setAnalyzerAccount] = useState<DriveAccount | null>(null);
  const [analyzerFiles, setAnalyzerFiles] = useState<DriveFile[]>([]);
  const [analyzerData, setAnalyzerData] = useState<StorageAnalysis | null>(null);
  const [optimizerAccount, setOptimizerAccount] = useState<DriveAccount | null>(null);
  const [optimizerFiles, setOptimizerFiles] = useState<DriveFile[]>([]);
  const [optimizerLoading, setOptimizerLoading] = useState<boolean>(false);
  const [newFolderPane, setNewFolderPane] = useState<'left' | 'right' | null>(null);

  // File Preview Modal state
  const [previewState, setPreviewState] = useState<{
    isOpen: boolean;
    file: DriveFile | null;
    filesList: DriveFile[];
    account: DriveAccount | null;
    targetAccount: DriveAccount | null;
  }>({
    isOpen: false,
    file: null,
    filesList: [],
    account: null,
    targetAccount: null,
  });

  const handlePreviewLeftFile = (file: DriveFile) => {
    setPreviewState({
      isOpen: true,
      file,
      filesList: leftFiles,
      account: leftAccount,
      targetAccount: rightAccount,
    });
  };

  const handlePreviewRightFile = (file: DriveFile) => {
    setPreviewState({
      isOpen: true,
      file,
      filesList: rightFiles,
      account: rightAccount,
      targetAccount: leftAccount,
    });
  };

  // Destination Folder Modal state
  const [destinationModalState, setDestinationModalState] = useState<{
    isOpen: boolean;
    filesToTransfer: DriveFile[];
    sourceAccount: DriveAccount;
    targetAccount: DriveAccount;
    currentFolderName: string;
    targetParentFolderId: string;
  } | null>(null);

  // Confirmation Modal state
  const [confirmationState, setConfirmationState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    isDestructive?: boolean;
    itemNames?: string[];
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // Toast notifications
  const [toast, setToast] = useState<{ id: string; message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ id: Date.now().toString(), message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Sync accounts to localStorage & sessionStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(accounts));
      sessionStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(accounts));
    } catch (e) {
      console.error(e);
    }
  }, [accounts]);

  // Sync transfer jobs to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_TRANSFER_JOBS, JSON.stringify(jobs));
    } catch (e) {
      console.error(e);
    }
  }, [jobs]);

  // Protect against accidental page close / reload while transfers are active
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const hasActiveJobs = jobs.some(
        (j) => j.status === 'downloading' || j.status === 'uploading' || j.status === 'pending'
      );
      if (hasActiveJobs) {
        e.preventDefault();
        e.returnValue = 'Pemindahan fail sedang berjalan. Meninggalkan laman ini akan menjeda proses pemindahan.';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [jobs]);

  const leftAccount = accounts.find((a) => a.id === leftAccountId) || accounts[0] || null;
  const rightAccount =
    accounts.find((a) => a.id === rightAccountId) || (accounts.length > 1 ? accounts[1] : accounts[0]) || null;

  // Load files for an account from Real Google Drive API
  const loadFilesForPane = useCallback(
    async (pane: 'left' | 'right', account: DriveAccount, folderId: string = 'root') => {
      if (pane === 'left') {
        setLeftLoading(true);
        setLeftScopeError(null);
      } else {
        setRightLoading(true);
        setRightScopeError(null);
      }

      try {
        const fetched = await fetchDriveFiles(account.accessToken, folderId);
        if (pane === 'left') setLeftFiles(fetched);
        else setRightFiles(fetched);

        // Fetch and update quota quietly without infinite loop
        fetchDriveQuota(account.accessToken)
          .then((updatedQuota) => {
            if (updatedQuota) {
              setAccounts((prev) =>
                prev.map((acc) =>
                  acc.id === account.id &&
                  (acc.quota?.usage !== updatedQuota.usage || acc.quota?.limit !== updatedQuota.limit)
                    ? { ...acc, quota: updatedQuota }
                    : acc
                )
              );
            }
          })
          .catch(() => {});
      } catch (err: any) {
        const errMsgText = (err.message || '').toLowerCase();
        const isAuthOrScopeError =
          errMsgText.includes('invalid authentication credentials') ||
          errMsgText.includes('insufficient authentication scopes') ||
          errMsgText.includes('invalid credentials') ||
          errMsgText.includes('unauthenticated') ||
          errMsgText.includes('invalid_token') ||
          errMsgText.includes('tamat tempoh') ||
          errMsgText.includes('sesi') ||
          errMsgText.includes('log masuk') ||
          errMsgText.includes('kebenaran') ||
          errMsgText.includes('oauth') ||
          errMsgText.includes('401') ||
          errMsgText.includes('403');

        if (isAuthOrScopeError) {
          console.warn('Google Drive session expired / re-auth required for pane:', pane, err.message);
          const promptMsg =
            'Sesi Google Drive telah tamat tempoh atau memerlukan kebenaran semula. Sila klik butang di bawah untuk log masuk semula dengan pantas.';
          if (pane === 'left') setLeftScopeError(promptMsg);
          else setRightScopeError(promptMsg);
        } else {
          console.error('Error loading Google Drive files:', err);
          showToast(`Gagal memuat fail: ${err.message}`, 'error');
        }
      } finally {
        if (pane === 'left') setLeftLoading(false);
        else setRightLoading(false);
      }
    },
    []
  );

  // Initial load / folder switch effects
  const leftFolderId = leftBreadcrumbs[leftBreadcrumbs.length - 1]?.id || 'root';
  const rightFolderId = rightBreadcrumbs[rightBreadcrumbs.length - 1]?.id || 'root';

  useEffect(() => {
    if (leftAccount) {
      loadFilesForPane('left', leftAccount, leftFolderId);
    } else {
      setLeftFiles([]);
    }
  }, [leftAccount?.id, leftAccount?.accessToken, leftFolderId, loadFilesForPane]);

  useEffect(() => {
    if (rightAccount) {
      loadFilesForPane('right', rightAccount, rightFolderId);
    } else {
      setRightFiles([]);
    }
  }, [rightAccount?.id, rightAccount?.accessToken, rightFolderId, loadFilesForPane]);

  // Connect a new Google Drive account via Google OAuth
  const handleConnectGoogleAccount = async () => {
    try {
      showToast('Membuka tetingkap log masuk Google Drive...', 'info');
      const newAccount = await signInWithGoogleAccount();

      // Fetch quota immediately
      const quota = await fetchDriveQuota(newAccount.accessToken).catch(() => undefined);
      newAccount.quota = quota;

      setAccounts((prev) => {
        const existingIdx = prev.findIndex((a) => a.email === newAccount.email);
        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = newAccount;
          return updated;
        }
        return [...prev, newAccount];
      });

      // Auto-resume any token_expired or failed jobs for this account
      // Reset isProcessingRef so the queue picks them up immediately
      isProcessingRef.current = false;
      setJobs((prev) =>
        prev.map((j) =>
          (j.sourceAccountEmail === newAccount.email || j.targetAccountEmail === newAccount.email) &&
          (j.status === 'token_expired' || j.status === 'failed')
            ? { ...j, status: 'pending', errorMessage: undefined }
            : j
        )
      );

      // Auto-assign to pane or update active pane
      if (!leftAccountId || accounts.length === 0 || leftAccount?.email === newAccount.email) {
        setLeftAccountId(newAccount.id);
        setLeftScopeError(null);
      } else if (!rightAccountId || leftAccountId === newAccount.id || rightAccount?.email === newAccount.email) {
        setRightAccountId(newAccount.id);
        setRightScopeError(null);
      } else {
        setRightAccountId(newAccount.id);
        setRightScopeError(null);
      }

      if (leftAccount?.email === newAccount.email) {
        setLeftScopeError(null);
      }
      if (rightAccount?.email === newAccount.email) {
        setRightScopeError(null);
      }

      setIsAccountManagerOpen(false);
      showToast(`Google Drive ${newAccount.email} berjaya disambungkan!`, 'success');
    } catch (err: any) {
      if (err.code !== 'auth/popup-closed-by-user' && err.message !== 'popup_closed_by_user') {
        showToast(`Ralat menyambung Google Drive: ${err.message}`, 'error');
      }
    }
  };

  // Connect a Google Drive account using a direct access token
  const handleConnectWithToken = async (token: string) => {
    try {
      showToast('Menyemak Access Token...', 'info');
      const newAccount = await createAccountFromToken(token);

      const quota = await fetchDriveQuota(newAccount.accessToken).catch(() => undefined);
      newAccount.quota = quota;

      setAccounts((prev) => {
        const existingIdx = prev.findIndex((a) => a.email === newAccount.email);
        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = newAccount;
          return updated;
        }
        return [...prev, newAccount];
      });

      if (!leftAccountId || accounts.length === 0 || leftAccount?.email === newAccount.email) {
        setLeftAccountId(newAccount.id);
        setLeftScopeError(null);
      } else if (!rightAccountId || leftAccountId === newAccount.id || rightAccount?.email === newAccount.email) {
        setRightAccountId(newAccount.id);
        setRightScopeError(null);
      } else {
        setRightAccountId(newAccount.id);
        setRightScopeError(null);
      }

      setIsAccountManagerOpen(false);
      showToast(`Google Drive ${newAccount.email} berjaya disambungkan melalui token!`, 'success');
    } catch (err: any) {
      showToast(`Ralat token: ${err.message}`, 'error');
      throw err;
    }
  };

  const handleRemoveAccount = (accId: string) => {
    setAccounts((prev) => prev.filter((a) => a.id !== accId));
    if (leftAccountId === accId) {
      const remaining = accounts.filter((a) => a.id !== accId);
      setLeftAccountId(remaining[0]?.id || '');
      setLeftScopeError(null);
    }
    if (rightAccountId === accId) {
      const remaining = accounts.filter((a) => a.id !== accId);
      setRightAccountId(remaining[1]?.id || remaining[0]?.id || '');
      setRightScopeError(null);
    }
    showToast('Akaun Google Drive dinyahsambung.', 'info');
  };

  // Open Storage Analyzer
  const handleOpenAnalyzer = async (account: DriveAccount | null, paneFiles: DriveFile[]) => {
    if (!account) return;
    setAnalyzerAccount(account);
    setAnalyzerFiles(paneFiles);

    try {
      const fullAnalysis = await fetchDriveStorageAnalysis(account.accessToken);
      setAnalyzerData(fullAnalysis);
    } catch (err) {
      console.error('Analyzer error:', err);
    }
  };

  // Open Smart Storage Limit Optimizer
  const handleOpenOptimizer = async (account: DriveAccount | null, paneFiles: DriveFile[]) => {
    if (!account) return;
    setOptimizerAccount(account);
    setOptimizerFiles(paneFiles);
    setOptimizerLoading(true);

    try {
      const fullAnalysis = await fetchDriveStorageAnalysis(account.accessToken);
      if (fullAnalysis.largestFiles && fullAnalysis.largestFiles.length > 0) {
        setOptimizerFiles(fullAnalysis.largestFiles);
      }
    } catch (err) {
      console.warn('Optimizer full scan error:', err);
    } finally {
      setOptimizerLoading(false);
    }
  };

  // Create New Folder
  const handleCreateFolder = async (pane: 'left' | 'right', folderName: string) => {
    const targetAccount = pane === 'left' ? leftAccount : rightAccount;
    const breadcrumbs = pane === 'left' ? leftBreadcrumbs : rightBreadcrumbs;
    const parentId = breadcrumbs[breadcrumbs.length - 1]?.id || 'root';

    if (!targetAccount) return;

    try {
      await createDriveFolder(targetAccount.accessToken, folderName, parentId);
      await loadFilesForPane(pane, targetAccount, parentId);
      showToast(`Folder "${folderName}" berjaya dicipta!`, 'success');
    } catch (err: any) {
      showToast(`Gagal mencipta folder: ${err.message}`, 'error');
    }
  };

  // Delete Single File with confirmation dialog
  const handleRequestDeleteFile = (file: DriveFile, pane: 'left' | 'right') => {
    const targetAccount = pane === 'left' ? leftAccount : rightAccount;
    if (!targetAccount) return;

    setConfirmationState({
      isOpen: true,
      title: 'Sahkan Pemadaman Fail',
      message: `Adakah anda pasti mahu memadam "${file.name}" dari Google Drive (${targetAccount.email})? Tindakan ini akan mengosongkan ruang storan.`,
      confirmLabel: 'Padam Fail',
      isDestructive: true,
      itemNames: [file.name],
      onConfirm: async () => {
        setConfirmationState((prev) => ({ ...prev, isOpen: false }));
        try {
          await deleteDriveFile(targetAccount.accessToken, file.id);
          const parentId = (pane === 'left' ? leftBreadcrumbs : rightBreadcrumbs).slice(-1)[0]?.id || 'root';
          await loadFilesForPane(pane, targetAccount, parentId);
          showToast(`"${file.name}" berjaya dipadam!`, 'success');
        } catch (err: any) {
          showToast(`Gagal memadam fail: ${err.message}`, 'error');
        }
      },
    });
  };

  // Delete Selected Files with confirmation dialog
  const handleRequestDeleteSelected = (pane: 'left' | 'right') => {
    const targetAccount = pane === 'left' ? leftAccount : rightAccount;
    const selectedIds = pane === 'left' ? leftSelectedIds : rightSelectedIds;
    const files = pane === 'left' ? leftFiles : rightFiles;
    const filesToDelete = files.filter((f) => selectedIds.includes(f.id));

    if (!targetAccount || filesToDelete.length === 0) return;

    setConfirmationState({
      isOpen: true,
      title: `Padam ${filesToDelete.length} Fail Dipilih?`,
      message: `Adakah anda pasti mahu memadam kesemua ${filesToDelete.length} item ini dari ${targetAccount.displayName}?`,
      confirmLabel: `Padam ${filesToDelete.length} Fail`,
      isDestructive: true,
      itemNames: filesToDelete.map((f) => f.name),
      onConfirm: async () => {
        setConfirmationState((prev) => ({ ...prev, isOpen: false }));
        try {
          for (const file of filesToDelete) {
            await deleteDriveFile(targetAccount.accessToken, file.id);
          }
          if (pane === 'left') setLeftSelectedIds([]);
          else setRightSelectedIds([]);
          const parentId = (pane === 'left' ? leftBreadcrumbs : rightBreadcrumbs).slice(-1)[0]?.id || 'root';
          await loadFilesForPane(pane, targetAccount, parentId);
          showToast(`${filesToDelete.length} fail berjaya dipadam!`, 'success');
        } catch (err: any) {
          showToast(`Gagal memadam sebahagian fail: ${err.message}`, 'error');
        }
      },
    });
  };

  // Empty Trash with confirmation
  const handleRequestEmptyTrash = (account: DriveAccount) => {
    setConfirmationState({
      isOpen: true,
      title: 'Kosongkan Tong Sampah Google Drive',
      message: `Tindakan ini akan memadam semua fail dalam tong sampah ${account.displayName} secara kekal untuk membebaskan ruang storan dan memastikan e-mel Gmail terus diterima.`,
      confirmLabel: 'Kosongkan Tong Sampah',
      isDestructive: true,
      onConfirm: async () => {
        setConfirmationState((prev) => ({ ...prev, isOpen: false }));
        try {
          await emptyDriveTrash(account.accessToken);
          showToast(`Tong sampah ${account.displayName} telah dikosongkan!`, 'success');
          const q = await fetchDriveQuota(account.accessToken).catch(() => null);
          if (q) {
            setAccounts((prev) => prev.map((a) => (a.id === account.id ? { ...a, quota: q } : a)));
          }
        } catch (err: any) {
          showToast(`Gagal mengosongkan tong sampah: ${err.message}`, 'error');
        }
      },
    });
  };

  // Queue transfer jobs
  const queueTransfer = (
    source: DriveAccount,
    target: DriveAccount,
    filesToTransfer: DriveFile[],
    targetFolderId: string = 'root',
    conflictStrategy: ConflictStrategy = 'skip_existing'
  ) => {
    const newJobs: TransferJob[] = filesToTransfer.map((file) => ({
      id: 'job_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      file,
      sourceAccountId: source.id,
      sourceAccountEmail: source.email,
      targetAccountId: target.id,
      targetAccountEmail: target.email,
      targetFolderId,
      status: 'pending',
      progress: 0,
      bytesTransferred: 0,
      totalBytes: file.size || 0,
      isMove: transferMode === 'move',
      conflictStrategy,
      createdAt: Date.now(),
    }));

    setJobs((prev) => [...prev, ...newJobs]);
    setIsQueueOpen(true);
    setIsQueueMinimized(false);
  };

  // Transfer Left to Right (Opens Destination Choice Modal)
  const handleTransferLeftToRight = (specificFile?: DriveFile) => {
    const source = leftAccount;
    const target = rightAccount || leftAccount;
    if (!source || !target) {
      showToast('Sila sambungkan Google Drive dahulu.', 'error');
      return;
    }
    const filesToMove = specificFile ? [specificFile] : leftFiles.filter((f) => leftSelectedIds.includes(f.id));
    if (filesToMove.length === 0) return;

    const currentRightFolder = rightBreadcrumbs[rightBreadcrumbs.length - 1];
    setDestinationModalState({
      isOpen: true,
      filesToTransfer: filesToMove,
      sourceAccount: source,
      targetAccount: target,
      currentFolderName: currentRightFolder?.name || 'My Drive',
      targetParentFolderId: currentRightFolder?.id || 'root',
    });
  };

  // Transfer Right to Left
  const handleTransferRightToLeft = (specificFile?: DriveFile) => {
    const source = rightAccount || leftAccount;
    const target = leftAccount;
    if (!source || !target) {
      showToast('Sila sambungkan Google Drive dahulu.', 'error');
      return;
    }
    const filesToMove = specificFile ? [specificFile] : rightFiles.filter((f) => rightSelectedIds.includes(f.id));
    if (filesToMove.length === 0) return;

    const currentLeftFolder = leftBreadcrumbs[leftBreadcrumbs.length - 1];
    setDestinationModalState({
      isOpen: true,
      filesToTransfer: filesToMove,
      sourceAccount: source,
      targetAccount: target,
      currentFolderName: currentLeftFolder?.name || 'My Drive',
      targetParentFolderId: currentLeftFolder?.id || 'root',
    });
  };

  // Confirm transfer with target folder choice and conflict strategy
  const handleConfirmDestinationTransfer = async (
    destinationOption: 'current' | 'new_folder',
    newFolderName?: string,
    conflictStrategy: ConflictStrategy = 'skip_existing'
  ) => {
    if (!destinationModalState) return;
    const { sourceAccount, targetAccount, filesToTransfer, targetParentFolderId } = destinationModalState;
    setDestinationModalState(null);

    let finalTargetFolderId = targetParentFolderId === 'sharedWithMe' ? 'root' : targetParentFolderId;

    try {
      if (destinationOption === 'new_folder' && newFolderName?.trim()) {
        showToast(`Menyemak/mencipta folder "${newFolderName.trim()}" di Drive sasaran...`, 'info');
        const { folder: createdFolder } = await getOrCreateDriveFolder(
          targetAccount.accessToken,
          newFolderName.trim(),
          finalTargetFolderId,
          conflictStrategy
        );
        finalTargetFolderId = createdFolder.id;
      }

      queueTransfer(sourceAccount, targetAccount, filesToTransfer, finalTargetFolderId, conflictStrategy);
      setLeftSelectedIds([]);
      setRightSelectedIds([]);
      showToast(`${filesToTransfer.length} fail dimasukkan ke barisan pemindahan!`, 'success');
    } catch (err: any) {
      showToast(`Gagal memulakan salinan: ${err.message}`, 'error');
    }
  };

  // Background transfer queue processing
  const isProcessingRef = useRef(false);
  useEffect(() => {
    const processQueue = async () => {
      if (isProcessingRef.current) return;
      const pendingJob = jobs.find((j) => j.status === 'pending');
      if (!pendingJob) return;

      isProcessingRef.current = true;

      setJobs((prev) =>
        prev.map((j) => (j.id === pendingJob.id ? { ...j, status: 'downloading', progress: 10 } : j))
      );

      const source = accounts.find(
        (a) =>
          a.id === pendingJob.sourceAccountId ||
          a.email.toLowerCase() === (pendingJob.sourceAccountEmail || '').toLowerCase()
      );
      const target = accounts.find(
        (a) =>
          a.id === pendingJob.targetAccountId ||
          a.email.toLowerCase() === (pendingJob.targetAccountEmail || '').toLowerCase()
      );

      if (!source || !target) {
        setJobs((prev) =>
          prev.map((j) =>
            j.id === pendingJob.id ? { ...j, status: 'failed', errorMessage: 'Akaun Google Drive tidak dijumpai' } : j
          )
        );
        isProcessingRef.current = false;
        return;
      }

      // ── Proactive token expiry check ─────────────────────────────────────────
      // Google OAuth tokens expire in 60 min. Check BEFORE starting transfer so
      // we don't fail halfway through a large folder copy.
      const now = Date.now();
      const sourceExpired = source.tokenExpiresAt && source.tokenExpiresAt < now;
      const targetExpired = target.tokenExpiresAt && target.tokenExpiresAt < now;

      if (sourceExpired || targetExpired) {
        const expiredEmail = sourceExpired ? source.email : target.email;
        setJobs((prev) =>
          prev.map((j) =>
            j.id === pendingJob.id
              ? {
                  ...j,
                  status: 'token_expired',
                  errorMessage: `Sesi ${expiredEmail} telah tamat tempoh. Sila klik "Log Masuk Semula" untuk sambung semula.`,
                }
              : j
          )
        );
        isProcessingRef.current = false;
        setIsQueueOpen(true);
        return;
      }
      // ─────────────────────────────────────────────────────────────────────────

      // ── Checkpoint sets: loaded from saved state, updated as files complete ──
      const checkpointedFileSet = new Set<string>(pendingJob.checkpointedFileIds || []);
      const checkpointedFolderSet = new Set<string>(pendingJob.checkpointedFolderIds || []);

      // Batch writes: collect checkpoints and flush to state every 10 files to avoid
      // thrashing setState on every single file for large transfers
      let pendingFileCheckpoints: string[] = [];
      let pendingFolderCheckpoints: string[] = [];
      let checkpointFlushTimer: ReturnType<typeof setTimeout> | null = null;

      const flushCheckpoints = () => {
        if (pendingFileCheckpoints.length === 0 && pendingFolderCheckpoints.length === 0) return;
        const newFiles = [...pendingFileCheckpoints];
        const newFolders = [...pendingFolderCheckpoints];
        pendingFileCheckpoints = [];
        pendingFolderCheckpoints = [];
        setJobs((prev) =>
          prev.map((j) =>
            j.id === pendingJob.id
              ? {
                  ...j,
                  checkpointedFileIds: [...(j.checkpointedFileIds || []), ...newFiles],
                  checkpointedFolderIds: [...(j.checkpointedFolderIds || []), ...newFolders],
                }
              : j
          )
        );
      };

      const onCheckpoint = (type: 'file' | 'folder', id: string) => {
        if (type === 'file') {
          checkpointedFileSet.add(id);
          pendingFileCheckpoints.push(id);
        } else {
          checkpointedFolderSet.add(id);
          pendingFolderCheckpoints.push(id);
        }
        // Flush every 10 file checkpoints or immediately for folders
        if (type === 'folder' || pendingFileCheckpoints.length >= 10) {
          if (checkpointFlushTimer) clearTimeout(checkpointFlushTimer);
          flushCheckpoints();
        } else {
          // Debounce: flush after 2s of inactivity
          if (checkpointFlushTimer) clearTimeout(checkpointFlushTimer);
          checkpointFlushTimer = setTimeout(flushCheckpoints, 2000);
        }
      };

      try {
        await transferFileBetweenDrives(
          source.accessToken,
          target.accessToken,
          pendingJob.file,
          pendingJob.targetFolderId || 'root',
          pendingJob.targetAccountEmail || target.email,
          pendingJob.conflictStrategy || 'skip_existing',
          (progress, bytes, total, speed, details) => {
            setJobs((prev) =>
              prev.map((j) =>
                j.id === pendingJob.id
                  ? {
                      ...j,
                      status: progress >= 50 ? 'uploading' : 'downloading',
                      progress,
                      bytesTransferred: bytes,
                      totalBytes: total > 0 ? total : j.totalBytes,
                      speed,
                      currentFileName: details?.currentFileName || j.currentFileName,
                      processedFiles: details?.processedFiles !== undefined ? details.processedFiles : j.processedFiles,
                      totalFiles: details?.totalFiles !== undefined ? details.totalFiles : j.totalFiles,
                      activeItemProgress: details?.activeItemProgress !== undefined ? details.activeItemProgress : j.activeItemProgress,
                    }
                  : j
              )
            );
          },
          checkpointedFileSet,
          checkpointedFolderSet,
          onCheckpoint
        );

        // Flush any remaining checkpoints before marking complete
        if (checkpointFlushTimer) clearTimeout(checkpointFlushTimer);
        flushCheckpoints();

        // If Move mode is active, delete source file to free up quota
        if (pendingJob.isMove) {
          await deleteDriveFile(source.accessToken, pendingJob.file.id);
        }

        // Mark completed — clear checkpoints (no longer needed after success)
        setJobs((prev) =>
          prev.map((j) =>
            j.id === pendingJob.id
              ? {
                  ...j,
                  status: 'completed',
                  progress: 100,
                  completedAt: Date.now(),
                  checkpointedFileIds: undefined,   // clear — job done, no need to keep
                  checkpointedFolderIds: undefined, // clear
                }
              : j
          )
        );

        // Refresh folders in background
        if (leftAccount) {
          loadFilesForPane('left', leftAccount, leftBreadcrumbs.slice(-1)[0]?.id || 'root');
        }
        if (rightAccount) {
          loadFilesForPane('right', rightAccount, rightBreadcrumbs.slice(-1)[0]?.id || 'root');
        }
      } catch (err: any) {
        console.error('Transfer job error:', err);

        const isAuthError =
          err.message?.includes('401') ||
          err.message?.includes('tamat tempoh') ||
          err.message?.includes('UNAUTHENTICATED') ||
          err.message?.includes('Invalid Credentials') ||
          err.message?.includes('Log Masuk Semula');

        if (isAuthError && source) {
          // Auto-refresh token silently — no popup shown to user
          try {
            showToast(`🔄 Token ${source.displayName} luput — muat semula sesi secara automatik...`, 'info');
            const newToken = await silentRefreshAccessToken(source.email);

            // Update account token + reset expiry so future checks are correct
            setAccounts((prev) =>
              prev.map((a) =>
                a.id === source.id
                  ? { ...a, accessToken: newToken, tokenExpiresAt: Date.now() + 55 * 60 * 1000 }
                  : a
              )
            );

            // Requeue this job as pending — skip_existing means it resumes where it stopped
            setJobs((prev) =>
              prev.map((j) =>
                j.id === pendingJob.id
                  ? {
                      ...j,
                      status: 'pending',
                      errorMessage: undefined,
                      progress: j.processedFiles && j.totalFiles
                        ? Math.round((j.processedFiles / j.totalFiles) * 95)
                        : j.progress,
                    }
                  : j
              )
            );

            showToast(`✅ Sesi ${source.displayName} diperbaharui — transfer disambung semula!`, 'success');
          } catch (refreshErr: any) {
            // Silent refresh failed — need user to re-login manually
            showToast(
              `⚠️ Sesi ${source.displayName} luput. Sila klik "Log Masuk Semula" pada akaun tersebut.`,
              'error'
            );
            setJobs((prev) =>
              prev.map((j) =>
                j.id === pendingJob.id
                  ? {
                      ...j,
                      status: 'token_expired',
                      errorMessage: `Sesi Google Drive telah luput. Sila log masuk semula untuk menyambung.`,
                    }
                  : j
              )
            );
          }
        } else {
          setJobs((prev) =>
            prev.map((j) =>
              j.id === pendingJob.id
                ? {
                    ...j,
                    status: 'failed',
                    errorMessage: err.message || 'Gagal memindahkan fail',
                  }
                : j
            )
          );
        }
      } finally {
        isProcessingRef.current = false;
      }
    };

    processQueue();
  }, [jobs, accounts, leftAccount, rightAccount, leftBreadcrumbs, rightBreadcrumbs, loadFilesForPane]);

  const handlePauseJob = useCallback((jobId: string) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, status: 'paused' } : j))
    );
    showToast('Pemindahan dijeda.', 'info');
  }, []);

  const handleResumeJob = useCallback((jobId: string) => {
    isProcessingRef.current = false;
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'pending',
              errorMessage: undefined,
            }
          : j
      )
    );
    showToast('Menyambung pemindahan fail...', 'info');
  }, []);

  const handleCancelJob = useCallback((jobId: string) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, status: 'cancelled' } : j))
    );
    showToast('Pemindahan dibatalkan.', 'info');
  }, []);

  return (
    <div className="min-h-screen bg-[#f0f2f5] dark:bg-[#0c0d10] text-slate-900 dark:text-zinc-100 flex flex-col antialiased selection:bg-indigo-500/30 selection:text-indigo-600 dark:selection:text-indigo-200 transition-colors duration-200">
      {/* Top Navigation */}
      <Navbar
        accounts={accounts}
        jobs={jobs}
        transferMode={transferMode}
        theme={theme}
        onToggleTheme={toggleTheme}
        onToggleTransferMode={() =>
          setTransferMode((prev) => (prev === 'copy' ? 'move' : 'copy'))
        }
        onOpenAccountManager={() => setIsAccountManagerOpen(true)}
        onOpenQueue={() => {
          setIsQueueOpen(true);
          setIsQueueMinimized(false);
        }}
        onConnectAccount={handleConnectGoogleAccount}
      />

      {/* Main Container */}
      <main className="flex-1 w-full max-w-[1700px] mx-auto px-3 sm:px-6 py-4 flex flex-col">
        {/* Active Transfer Global Progress Banner with Pause / Resume / Reauth */}
        {(() => {
          const bannerJob = jobs.find(
            (j) =>
              j.status === 'downloading' ||
              j.status === 'uploading' ||
              j.status === 'paused' ||
              j.status === 'token_expired'
          );
          if (!bannerJob) return null;

          const isProcessing = bannerJob.status === 'downloading' || bannerJob.status === 'uploading';
          const isPaused = bannerJob.status === 'paused';
          const isTokenExpired = bannerJob.status === 'token_expired';
          const completedCount = jobs.filter((j) => j.status === 'completed').length;
          const totalCount = jobs.length;

          return (
            <div className={`mb-4 p-4 rounded-3xl shadow-xl flex flex-col gap-3 backdrop-blur-2xl text-xs animate-in fade-in slide-in-from-top-2 duration-200 border transition-all ${
              isTokenExpired
                ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-500/40 text-rose-900 dark:text-rose-100'
                : isPaused
                ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-100'
                : 'bg-white/95 dark:bg-[#16171c]/95 border-black/5 dark:border-white/10 text-slate-900 dark:text-zinc-100'
            }`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-lg ${
                    isTokenExpired
                      ? 'bg-rose-600 shadow-rose-600/30'
                      : isPaused
                      ? 'bg-amber-500 shadow-amber-500/30'
                      : 'bg-gradient-to-tr from-indigo-600 to-cyan-500 shadow-indigo-600/30'
                  }`}>
                    {isTokenExpired ? (
                      <KeyRound className="w-5 h-5" />
                    ) : isPaused ? (
                      <Pause className="w-5 h-5" />
                    ) : (
                      <Activity className="w-5 h-5 animate-spin" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-zinc-100 truncate tracking-tight">
                        {bannerJob.file.isFolder ? `Menyegerak Folder: "${bannerJob.file.name}"` : `Memindahkan: "${bannerJob.file.name}"`}
                      </span>
                      <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold ${
                        isTokenExpired
                          ? 'bg-rose-200 text-rose-800 dark:bg-rose-500/30 dark:text-rose-200'
                          : isPaused
                          ? 'bg-amber-200 text-amber-800 dark:bg-amber-500/30 dark:text-amber-200'
                          : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                      }`}>
                        {isTokenExpired ? 'Sesi Tamat' : isPaused ? 'Dijeda' : `${bannerJob.progress}% Selesai`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                      <span className="font-medium text-slate-700 dark:text-zinc-300">{bannerJob.sourceAccountEmail.split('@')[0]} ➔ {bannerJob.targetAccountEmail.split('@')[0]}</span>
                      {bannerJob.totalFiles && bannerJob.totalFiles > 1 && (
                        <>
                          <span>•</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{bannerJob.processedFiles || 0} / {bannerJob.totalFiles} fail</span>
                        </>
                      )}
                      {bannerJob.bytesTransferred > 0 && bannerJob.totalBytes > 0 && (
                        <>
                          <span>•</span>
                          <span className="font-mono text-slate-600 dark:text-zinc-300">{formatBytes(bannerJob.bytesTransferred)} / {formatBytes(bannerJob.totalBytes)}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Banner Action Controls: Pause, Resume, Reauth, Cancel */}
                <div className="flex items-center gap-2 shrink-0">
                  {isProcessing && (
                    <button
                      onClick={() => handlePauseJob(bannerJob.id)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs"
                      title="Jeda Pemindahan"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Jeda</span>
                    </button>
                  )}

                  {isPaused && (
                    <button
                      onClick={() => handleResumeJob(bannerJob.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/30"
                      title="Sambung Semula"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>Sambung</span>
                    </button>
                  )}

                  {isTokenExpired && (
                    <button
                      onClick={handleConnectGoogleAccount}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-md shadow-rose-600/30"
                      title="Log Masuk Semula & Sambung"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Log Masuk &amp; Sambung</span>
                    </button>
                  )}

                  <button
                    onClick={() => handleCancelJob(bannerJob.id)}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                    title="Batal Pemindahan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => {
                      setIsQueueOpen(true);
                      setIsQueueMinimized(false);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 dark:bg-zinc-800/90 dark:hover:bg-zinc-700 text-indigo-600 dark:text-indigo-300 border border-slate-200 dark:border-white/10 text-xs font-semibold transition-all shadow-xs"
                  >
                    Barisan ({completedCount}/{totalCount})
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-zinc-400 font-medium">
                    {isTokenExpired
                      ? 'Pemindahan digantung sementara kerana sesi Google luput. Klik "Log Masuk & Sambung" untuk meneruskan baki fail.'
                      : isPaused
                      ? 'Pemindahan dijeda oleh pengguna.'
                      : bannerJob.file.isFolder
                      ? 'Kemajuan Keseluruhan Folder'
                      : 'Kemajuan Pindahan'}
                  </span>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {bannerJob.progress}%
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-zinc-800 rounded-full h-2 overflow-hidden relative p-[1px]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 shadow-md ${
                      isTokenExpired
                        ? 'bg-rose-500'
                        : isPaused
                        ? 'bg-amber-500'
                        : 'bg-gradient-to-r from-indigo-500 via-indigo-400 to-cyan-400'
                    }`}
                    style={{ width: `${Math.max(2, bannerJob.progress)}%` }}
                  />
                </div>
              </div>

              {/* Sub-file details */}
              {bannerJob.currentFileName && bannerJob.file.isFolder && (
                <div className="p-2.5 bg-slate-50 dark:bg-zinc-900/80 rounded-2xl border border-slate-200/80 dark:border-white/6 flex items-center justify-between gap-2 text-[11px] shadow-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${isProcessing ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'}`} />
                    <span className="text-slate-500 dark:text-zinc-400 shrink-0">Sedang diproses:</span>
                    <span className="font-mono text-slate-800 dark:text-zinc-200 truncate font-semibold">"{bannerJob.currentFileName}"</span>
                  </div>
                  {bannerJob.speed && (
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono shrink-0 font-semibold">
                      {bannerJob.speed}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Dual-Pane File Explorer */}
        <DualPaneExplorer
          leftAccount={leftAccount}
          rightAccount={rightAccount}
          allAccounts={accounts}
          leftFiles={leftFiles}
          rightFiles={rightFiles}
          leftLoading={leftLoading}
          rightLoading={rightLoading}
          leftScopeError={leftScopeError}
          rightScopeError={rightScopeError}
          leftBreadcrumbs={leftBreadcrumbs}
          rightBreadcrumbs={rightBreadcrumbs}
          leftSelectedIds={leftSelectedIds}
          rightSelectedIds={rightSelectedIds}
          transferMode={transferMode}
          onConnectAccount={handleConnectGoogleAccount}
          onSelectLeftAccount={(id) => {
            setLeftAccountId(id);
            setLeftScopeError(null);
          }}
          onSelectRightAccount={(id) => {
            setRightAccountId(id);
            setRightScopeError(null);
          }}
          onSwapAccounts={() => {
            const temp = leftAccountId;
            setLeftAccountId(rightAccountId);
            setRightAccountId(temp);
          }}
          onSelectLeftRootType={(type) => {
            const rootCrumb =
              type === 'sharedWithMe'
                ? [{ id: 'sharedWithMe', name: 'Dikongsi dengan saya' }]
                : [{ id: 'root', name: 'My Drive' }];
            setLeftBreadcrumbs(rootCrumb);
            if (leftAccount) loadFilesForPane('left', leftAccount, type);
          }}
          onSelectRightRootType={(type) => {
            const rootCrumb =
              type === 'sharedWithMe'
                ? [{ id: 'sharedWithMe', name: 'Dikongsi dengan saya' }]
                : [{ id: 'root', name: 'My Drive' }];
            setRightBreadcrumbs(rootCrumb);
            if (rightAccount) loadFilesForPane('right', rightAccount, type);
          }}
          onNavigateLeftBreadcrumb={(idx) => {
            const next = leftBreadcrumbs.slice(0, idx + 1);
            setLeftBreadcrumbs(next);
            if (leftAccount) loadFilesForPane('left', leftAccount, next[next.length - 1].id);
          }}
          onNavigateRightBreadcrumb={(idx) => {
            const next = rightBreadcrumbs.slice(0, idx + 1);
            setRightBreadcrumbs(next);
            if (rightAccount) loadFilesForPane('right', rightAccount, next[next.length - 1].id);
          }}
          onOpenLeftFolder={(f) => {
            setLeftBreadcrumbs((prev) => [...prev, { id: f.id, name: f.name }]);
            if (leftAccount) loadFilesForPane('left', leftAccount, f.id);
          }}
          onOpenRightFolder={(f) => {
            setRightBreadcrumbs((prev) => [...prev, { id: f.id, name: f.name }]);
            if (rightAccount) loadFilesForPane('right', rightAccount, f.id);
          }}
          onPreviewLeftFile={handlePreviewLeftFile}
          onPreviewRightFile={handlePreviewRightFile}
          onRefreshLeft={() => {
            if (leftAccount) loadFilesForPane('left', leftAccount, leftBreadcrumbs.slice(-1)[0]?.id || 'root');
          }}
          onRefreshRight={() => {
            if (rightAccount) loadFilesForPane('right', rightAccount, rightBreadcrumbs.slice(-1)[0]?.id || 'root');
          }}
          onOpenLeftAnalyzer={() => handleOpenAnalyzer(leftAccount, leftFiles)}
          onOpenRightAnalyzer={() => handleOpenAnalyzer(rightAccount, rightFiles)}
          onOpenLeftOptimizer={() => handleOpenOptimizer(leftAccount, leftFiles)}
          onOpenRightOptimizer={() => handleOpenOptimizer(rightAccount, rightFiles)}
          onOpenLeftNewFolder={() => setNewFolderPane('left')}
          onOpenRightNewFolder={() => setNewFolderPane('right')}
          onToggleSelectLeftFile={(f, isMulti) => {
            if (isMulti) {
              setLeftSelectedIds((prev) =>
                prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]
              );
            } else {
              setLeftSelectedIds((prev) => (prev.includes(f.id) && prev.length === 1 ? [] : [f.id]));
            }
          }}
          onToggleSelectRightFile={(f, isMulti) => {
            if (isMulti) {
              setRightSelectedIds((prev) =>
                prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]
              );
            } else {
              setRightSelectedIds((prev) => (prev.includes(f.id) && prev.length === 1 ? [] : [f.id]));
            }
          }}
          onSelectAllLeft={(files) => setLeftSelectedIds(files.map((f) => f.id))}
          onSelectAllRight={(files) => setRightSelectedIds(files.map((f) => f.id))}
          onClearLeftSelection={() => setLeftSelectedIds([])}
          onClearRightSelection={() => setRightSelectedIds([])}
          onDeleteLeftFile={(f) => handleRequestDeleteFile(f, 'left')}
          onDeleteRightFile={(f) => handleRequestDeleteFile(f, 'right')}
          onDeleteLeftSelected={() => handleRequestDeleteSelected('left')}
          onDeleteRightSelected={() => handleRequestDeleteSelected('right')}
          onTransferLeftToRight={handleTransferLeftToRight}
          onTransferRightToLeft={handleTransferRightToLeft}
        />
      </main>

      {/* Destination Choice Modal */}
      {destinationModalState && (
        <TransferDestinationModal
          isOpen={destinationModalState.isOpen}
          filesToTransfer={destinationModalState.filesToTransfer}
          currentDestinationFolderName={destinationModalState.currentFolderName}
          targetDriveEmail={destinationModalState.targetAccount.email}
          transferMode={transferMode}
          onClose={() => setDestinationModalState(null)}
          onConfirm={handleConfirmDestinationTransfer}
        />
      )}

      {/* Storage Analyzer Modal */}
      <StorageAnalyzerModal
        isOpen={Boolean(analyzerAccount)}
        account={analyzerAccount}
        files={analyzerFiles}
        analysis={analyzerData}
        onClose={() => setAnalyzerAccount(null)}
        onOpenOptimizer={() => {
          if (analyzerAccount) {
            handleOpenOptimizer(analyzerAccount, analyzerFiles);
          }
        }}
        onDeleteFile={(file) => {
          if (analyzerAccount) {
            handleRequestDeleteFile(file, analyzerAccount.id === leftAccountId ? 'left' : 'right');
          }
        }}
        onTransferFile={(file) => {
          if (analyzerAccount?.id === leftAccountId) {
            handleTransferLeftToRight(file);
          } else {
            handleTransferRightToLeft(file);
          }
          setAnalyzerAccount(null);
        }}
        onEmptyTrash={() => {
          if (analyzerAccount) handleRequestEmptyTrash(analyzerAccount);
        }}
      />

      {/* Smart Storage Limit & Suggestion Modal */}
      <StorageSuggestionModal
        isOpen={Boolean(optimizerAccount)}
        sourceAccount={optimizerAccount}
        targetAccount={
          optimizerAccount?.id === leftAccountId ? rightAccount : leftAccount
        }
        files={optimizerFiles}
        isLoading={optimizerLoading}
        onClose={() => setOptimizerAccount(null)}
        onPreviewFile={(f) => {
          if (optimizerAccount?.id === leftAccountId) {
            handlePreviewLeftFile(f);
          } else {
            handlePreviewRightFile(f);
          }
        }}
        onTransferSuggestedFiles={(suggestedFiles, isMove) => {
          if (!optimizerAccount) return;
          const target = optimizerAccount.id === leftAccountId ? rightAccount : leftAccount;
          if (!target) {
            showToast('Sila sambungkan akaun kedua untuk pemindahan fail.', 'error');
            return;
          }
          const targetFolder = (target.id === leftAccountId ? leftBreadcrumbs : rightBreadcrumbs).slice(-1)[0]?.id || 'root';
          
          if (isMove) {
            setTransferMode('move');
          }
          queueTransfer(optimizerAccount, target, suggestedFiles, targetFolder);
          setOptimizerAccount(null);
          showToast(`${suggestedFiles.length} fail dimasukkan ke barisan pemindahan (${isMove ? 'Mod Pindah' : 'Mod Salin'})!`, 'success');
        }}
        onDeleteSuggestedFiles={(suggestedFiles) => {
          if (!optimizerAccount) return;
          const pane = optimizerAccount.id === leftAccountId ? 'left' : 'right';
          const savedBytes = suggestedFiles.reduce((acc, f) => acc + (f.size || 0), 0);

          setConfirmationState({
            isOpen: true,
            title: `Padam ${suggestedFiles.length} Fail Cadangan?`,
            message: `Adakah anda pasti mahu memadam ${suggestedFiles.length} fail cadangan ini dari ${optimizerAccount.displayName}? Tindakan ini akan menjimatkan ${formatBytes(savedBytes)} storan.`,
            confirmLabel: `Padam ${suggestedFiles.length} Fail (${formatBytes(savedBytes)})`,
            isDestructive: true,
            itemNames: suggestedFiles.map((f) => f.name),
            onConfirm: async () => {
              setConfirmationState((prev) => ({ ...prev, isOpen: false }));
              try {
                for (const file of suggestedFiles) {
                  await deleteDriveFile(optimizerAccount.accessToken, file.id);
                }
                const parentId = (pane === 'left' ? leftBreadcrumbs : rightBreadcrumbs).slice(-1)[0]?.id || 'root';
                await loadFilesForPane(pane, optimizerAccount, parentId);
                setOptimizerAccount(null);
                showToast(`${suggestedFiles.length} fail cadangan berjaya dipadam!`, 'success');
              } catch (err: any) {
                showToast(`Gagal memadam fail: ${err.message}`, 'error');
              }
            },
          });
        }}
      />

      {/* Account Manager Modal */}
      <AccountManagerModal
        isOpen={isAccountManagerOpen}
        accounts={accounts}
        onClose={() => setIsAccountManagerOpen(false)}
        onConnectNewAccount={handleConnectGoogleAccount}
        onConnectWithToken={handleConnectWithToken}
        onRemoveAccount={handleRemoveAccount}
      />

      {/* Transfer Queue Drawer */}
      <TransferQueueDrawer
        isOpen={isQueueOpen}
        isMinimized={isQueueMinimized}
        jobs={jobs}
        onClose={() => setIsQueueOpen(false)}
        onToggleOpen={() => setIsQueueOpen(!isQueueOpen)}
        onToggleMinimize={() => setIsQueueMinimized(!isQueueMinimized)}
        onPauseJob={handlePauseJob}
        onResumeJob={handleResumeJob}
        onCancelJob={handleCancelJob}
        onReauth={handleConnectGoogleAccount}
        onRetryJob={(job) => {
          isProcessingRef.current = false;
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? { ...j, status: 'pending', progress: 0, errorMessage: undefined }
                : j
            )
          );
        }}
        onClearCompleted={() =>
          setJobs((prev) => prev.filter((j) => j.status !== 'completed' && j.status !== 'cancelled'))
        }
      />

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmationState.isOpen}
        title={confirmationState.title}
        message={confirmationState.message}
        confirmLabel={confirmationState.confirmLabel}
        isDestructive={confirmationState.isDestructive}
        itemNames={confirmationState.itemNames}
        onConfirm={confirmationState.onConfirm}
        onCancel={() => setConfirmationState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* File Preview Modal (Google Drive Previewer) */}
      <FilePreviewModal
        isOpen={previewState.isOpen}
        file={previewState.file}
        filesList={previewState.filesList}
        account={previewState.account}
        targetAccount={previewState.targetAccount}
        onClose={() => setPreviewState((prev) => ({ ...prev, isOpen: false }))}
        onSelectFile={(newFile) => setPreviewState((prev) => ({ ...prev, file: newFile }))}
        onTransferFile={(f) => {
          if (previewState.account?.id === leftAccountId) {
            handleTransferLeftToRight(f);
          } else {
            handleTransferRightToLeft(f);
          }
        }}
        onDeleteFile={(f) => {
          if (previewState.account) {
            handleRequestDeleteFile(f, previewState.account.id === leftAccountId ? 'left' : 'right');
          }
        }}
      />

      {/* New Folder Modal */}
      <NewFolderModal
        isOpen={Boolean(newFolderPane)}
        driveName={
          newFolderPane === 'left'
            ? leftAccount?.displayName || 'Drive A'
            : rightAccount?.displayName || 'Drive B'
        }
        onClose={() => setNewFolderPane(null)}
        onCreate={(folderName) => {
          if (newFolderPane) handleCreateFolder(newFolderPane, folderName);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          id="global-toast"
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-2xl text-xs font-semibold text-white transition-all backdrop-blur-xl border flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-3 duration-200 ${
            toast.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200 shadow-emerald-950/50'
              : toast.type === 'error'
              ? 'bg-rose-950/80 border-rose-500/40 text-rose-200 shadow-rose-950/50'
              : 'bg-zinc-900/90 border-white/10 text-zinc-100 shadow-black/60'
          }`}
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${
            toast.type === 'success' ? 'bg-emerald-400' : toast.type === 'error' ? 'bg-rose-400' : 'bg-indigo-400'
          }`} />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
