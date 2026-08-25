import { DriveFile, StorageSuggestion } from '../types';
import { formatBytes } from './fileHelpers';

export interface SizeClassification {
  category: 'huge' | 'large' | 'medium' | 'small' | 'tiny';
  label: string;
  badgeColor: string;
  badgeBg: string;
  description: string;
}

/**
 * Classifies a file size into clear, human-readable buckets (Small vs Large)
 */
export const classifyFileSize = (bytes?: number): SizeClassification => {
  const b = bytes || 0;
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;

  if (b >= gb) {
    return {
      category: 'huge',
      label: 'Gergasi (> 1 GB)',
      badgeColor: 'text-rose-700 dark:text-rose-300',
      badgeBg: 'bg-rose-100 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900',
      description: 'Fail sangat besar yang menghabiskan sebahagian besar kuota storan.',
    };
  }
  if (b >= 100 * mb) {
    return {
      category: 'large',
      label: 'Besar (100 MB – 1 GB)',
      badgeColor: 'text-amber-700 dark:text-amber-300',
      badgeBg: 'bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900',
      description: 'Fail video, arkib ZIP besar atau projek grafik beresolusi tinggi.',
    };
  }
  if (b >= 10 * mb) {
    return {
      category: 'medium',
      label: 'Sederhana (10 MB – 100 MB)',
      badgeColor: 'text-blue-700 dark:text-blue-300',
      badgeBg: 'bg-blue-100 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900',
      description: 'Dokumen PDF tebal, persembahan slaid, atau trek audio.',
    };
  }
  if (b >= 1 * mb) {
    return {
      category: 'small',
      label: 'Kecil (1 MB – 10 MB)',
      badgeColor: 'text-emerald-700 dark:text-emerald-300',
      badgeBg: 'bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900',
      description: 'Foto biasa, dokumen ringkas, dan fail kod.',
    };
  }
  return {
    category: 'tiny',
    label: 'Mikro (< 1 MB)',
    badgeColor: 'text-slate-700 dark:text-slate-300',
    badgeBg: 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700',
    description: 'Fail teks kecil, fail konfigurasi, dan ikon.',
  };
};

/**
 * Generates intelligent suggestions to reach a desired target storage quota percentage or limit
 */
export const calculateStorageSuggestion = (
  files: DriveFile[],
  currentUsageBytes: number,
  limitBytes: number,
  targetPercentage: number = 70, // default target 70%
  strategy: 'largest_first' | 'video_archives' | 'quick_win' = 'largest_first'
): StorageSuggestion => {
  // Filter non-folder files
  let candidateFiles = files.filter((f) => !f.isFolder && (f.size || 0) > 0);
  const totalCandidateBytes = candidateFiles.reduce((sum, f) => sum + (f.size || 0), 0);

  // If institutional account with pooled domain storage (>10TB limit), use user's own file size baseline
  const isInstitutionalPool = limitBytes > 10 * 1024 * 1024 * 1024 * 1024;
  const effectiveUsageBytes = isInstitutionalPool ? totalCandidateBytes : currentUsageBytes;
  const effectiveLimitBytes = isInstitutionalPool ? totalCandidateBytes : limitBytes;

  let excessBytes = 0;
  let targetLimitBytes = 0;

  if (isInstitutionalPool) {
    // For institutional accounts: target percentage means reduce personal storage to target% (e.g. keep 50% or 70%)
    targetLimitBytes = (effectiveLimitBytes * targetPercentage) / 100;
    excessBytes = Math.max(0, effectiveUsageBytes - targetLimitBytes);
    // If excess is 0 but user has files and wants optimization, suggest top 30% by default
    if (excessBytes === 0 && candidateFiles.length > 0) {
      excessBytes = (effectiveUsageBytes * 0.3);
    }
  } else {
    targetLimitBytes = (limitBytes * targetPercentage) / 100;
    excessBytes = Math.max(0, currentUsageBytes - targetLimitBytes);
  }

  if (strategy === 'video_archives') {
    // Sort video & archive first, then by size
    candidateFiles.sort((a, b) => {
      const aIsHeavy = a.category === 'video' || a.category === 'archive' ? 1 : 0;
      const bIsHeavy = b.category === 'video' || b.category === 'archive' ? 1 : 0;
      if (aIsHeavy !== bIsHeavy) return bIsHeavy - aIsHeavy;
      return (b.size || 0) - (a.size || 0);
    });
  } else {
    // Default largest first
    candidateFiles.sort((a, b) => (b.size || 0) - (a.size || 0));
  }

  const suggestedFiles: DriveFile[] = [];
  let freedBytes = 0;

  if (excessBytes > 0) {
    for (const file of candidateFiles) {
      if (freedBytes >= excessBytes && suggestedFiles.length >= 5) break;
      suggestedFiles.push(file);
      freedBytes += file.size || 0;
      if (freedBytes >= excessBytes) break;
    }
  } else if (candidateFiles.length > 0) {
    // Pick top 10 largest files as quick recommendations
    for (let i = 0; i < Math.min(10, candidateFiles.length); i++) {
      suggestedFiles.push(candidateFiles[i]);
      freedBytes += candidateFiles[i].size || 0;
    }
  }

  const projectedUsageBytes = Math.max(0, effectiveUsageBytes - freedBytes);
  const projectedPercentage = Math.min(100, Math.round((projectedUsageBytes / (effectiveLimitBytes || 1)) * 100));

  let reasonSummary = '';
  if (isInstitutionalPool) {
    reasonSummary = `Dianalisis daripada fail peribadi anda (${formatBytes(effectiveUsageBytes)}). Memindahkan ${suggestedFiles.length} fail terpilih di bawah (${formatBytes(freedBytes)}) akan mengurangkan storan ke ${formatBytes(projectedUsageBytes)}.`;
  } else if (excessBytes <= 0) {
    reasonSummary = `Storan Drive anda kini sudah berada di bawah had sasaran (${targetPercentage}%). Tiada tindakan kecemasan diperlukan!`;
  } else if (suggestedFiles.length === 0) {
    reasonSummary = `Tiada fail yang mencukupi untuk mencapai had ${targetPercentage}%.`;
  } else {
    reasonSummary = `Dengan memindahkan atau memadam ${suggestedFiles.length} fail terpilih di bawah (${formatBytes(
      freedBytes
    )}), penggunaan Drive akan berkurang dari ${Math.round(
      (currentUsageBytes / limitBytes) * 100
    )}% ke ${projectedPercentage}%, memulihkan kuota e-mel Gmail anda!`;
  }

  return {
    targetLimitBytes,
    targetPercentage,
    currentUsageBytes: effectiveUsageBytes,
    excessBytes,
    freedBytes,
    projectedUsageBytes,
    projectedPercentage,
    suggestedFiles,
    strategy,
    reasonSummary,
  };
};
