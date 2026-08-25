import { FileCategory, SizeCategory } from '../types';

export const formatBytes = (bytes?: number, decimals = 1): string => {
  if (bytes === undefined || bytes === null || isNaN(bytes)) return '0 B';
  if (bytes === 0) return '0 B';
  if (bytes < 0) return 'Unlimited';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));
  if (i >= sizes.length) return (bytes / Math.pow(k, sizes.length - 1)).toFixed(dm) + ' ' + sizes[sizes.length - 1];

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

export const getFileCategory = (mimeType: string, fileName?: string): FileCategory => {
  const mime = (mimeType || '').toLowerCase();
  const name = (fileName || '').toLowerCase();
  const ext = name.split('.').pop() || '';

  if (mime === 'application/vnd.google-apps.folder') {
    return 'folder';
  }

  // 1. Spreadsheets / Tables
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime.includes('csv') ||
    mime.startsWith('application/vnd.google-apps.spreadsheet') ||
    ['xlsx', 'xls', 'csv', 'ods', 'tsv', 'numbers'].includes(ext)
  ) {
    return 'spreadsheet';
  }

  // 2. Presentations / Slides
  if (
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    mime.startsWith('application/vnd.google-apps.presentation') ||
    ['pptx', 'ppt', 'key', 'odp'].includes(ext)
  ) {
    return 'presentation';
  }

  // 3. Videos & Motion Graphics
  if (
    mime.startsWith('video/') ||
    ['mp4', 'mkv', 'mov', 'avi', 'wmv', 'webm', 'flv', 'm4v', 'prproj'].includes(ext)
  ) {
    return 'video';
  }

  // 4. Images & Creative Design (PNG, JPG, PSD, AI, AEP)
  if (
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp', 'ico', 'bmp', 'tiff', 'psd', 'ai', 'aep', 'eps', 'raw'].includes(ext)
  ) {
    return 'image';
  }

  // 5. Audio / Music / Recordings
  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'wma'].includes(ext)
  ) {
    return 'audio';
  }

  // 6. Documents & PDF
  if (
    mime.includes('pdf') ||
    mime.includes('word') ||
    mime.includes('document') ||
    mime.includes('text/plain') ||
    mime.startsWith('application/vnd.google-apps.document') ||
    ['pdf', 'docx', 'doc', 'txt', 'rtf', 'odt', 'pages', 'md'].includes(ext)
  ) {
    return 'document';
  }

  // 7. Archives & Compressed
  if (
    mime.includes('zip') ||
    mime.includes('tar') ||
    mime.includes('rar') ||
    mime.includes('7z') ||
    mime.includes('compressed') ||
    mime.includes('gzip') ||
    ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'iso', 'dmg'].includes(ext)
  ) {
    return 'archive';
  }

  // 8. Code & Developer Files
  if (
    mime.includes('javascript') ||
    mime.includes('json') ||
    mime.includes('xml') ||
    mime.includes('html') ||
    ['js', 'jsx', 'ts', 'tsx', 'html', 'css', 'json', 'py', 'java', 'c', 'cpp', 'cs', 'php', 'sql', 'sh'].includes(ext)
  ) {
    return 'code';
  }

  return 'other';
};

export const getSizeCategory = (bytes?: number): SizeCategory => {
  if (!bytes || bytes <= 0) return 'small';
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;

  if (bytes >= gb) return 'huge'; // > 1 GB
  if (bytes >= 100 * mb) return 'large'; // 100 MB - 1 GB
  if (bytes >= 10 * mb) return 'medium'; // 10 MB - 100 MB
  return 'small'; // < 10 MB
};

export const getCategoryColor = (category: FileCategory): string => {
  switch (category) {
    case 'document':
      return '#007aff'; // Apple Blue (Documents & PDF)
    case 'spreadsheet':
      return '#34c759'; // Apple Green (Sheets & Excel)
    case 'presentation':
      return '#ff9500'; // Apple Amber (Slides & PPT)
    case 'video':
      return '#ff3b30'; // Apple Red (Video & Motion)
    case 'image':
      return '#af52de'; // Apple Purple (Photos & Design)
    case 'audio':
      return '#ff2d55'; // Apple Pink (Audio & Sound)
    case 'archive':
      return '#5856d6'; // Apple Indigo (Archives & ZIP)
    case 'code':
      return '#00c7be'; // Apple Teal (Code & Data)
    case 'folder':
      return '#64748b'; // Slate Gray
    default:
      return '#8e8e93'; // Apple System Gray
  }
};

export const getCategoryLabel = (category: FileCategory): string => {
  switch (category) {
    case 'document':
      return 'Dokumen & PDF';
    case 'spreadsheet':
      return 'Hamparan & Excel';
    case 'presentation':
      return 'Persembahan & Slaid';
    case 'video':
      return 'Video & Media';
    case 'image':
      return 'Gambar & Grafik';
    case 'audio':
      return 'Audio & Muzik';
    case 'archive':
      return 'Arkib & ZIP';
    case 'code':
      return 'Kod & Sumber';
    case 'folder':
      return 'Folder';
    default:
      return 'Lain-lain';
  }
};

export const formatDate = (dateString?: string): string => {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('ms-MY', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
};
