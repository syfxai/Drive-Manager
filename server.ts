import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

// esbuild bundles as CJS → __dirname is natively available, no import.meta needed
declare const __dirname: string;

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Support JSON bodies for /api/drive-transfer endpoints
  app.use(express.json({ limit: '100mb' }));

  // Raw body ONLY for binary upload endpoints — not for everything
  app.use('/api/storage-bridge', express.raw({ type: '*/*', limit: '250mb' }));
  app.use('/api/fs', express.raw({ type: '*/*', limit: '250mb' }));

  // API Health Check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Dedicated server-to-server high-speed transfer endpoint
  app.post('/api/drive-transfer/copy', async (req, res) => {
    const {
      sourceAccessToken,
      targetAccessToken,
      file,
      targetFolderId = 'root',
      targetEmail,
    } = req.body;

    if (!sourceAccessToken || !targetAccessToken || !file || !file.id) {
      return res.status(400).json({ error: { message: 'Parameter pemindahan tidak mencukupi' } });
    }

    const safeTargetFolder = targetFolderId === 'sharedWithMe' ? 'root' : targetFolderId;

    let grantedPermissionId: string | null = null;

    try {
      // 1. Grant permission to targetEmail so target account can access the file
      if (targetEmail) {
        try {
          const permRes = await fetch(
            `https://www.googleapis.com/drive/v3/files/${file.id}/permissions?supportsAllDrives=true&sendNotificationEmail=false`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${sourceAccessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                role: 'reader',
                type: 'user',
                emailAddress: targetEmail,
              }),
            }
          );
          if (permRes.ok) {
            const permData = await permRes.json();
            grantedPermissionId = permData.id || null;
          }
        } catch (pErr) {
          console.warn('Share email notice:', pErr);
        }
      }

      // 2. Fast instant Google Cloud server copy
      const copyRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${file.id}/copy?supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${targetAccessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            parents: [safeTargetFolder],
          }),
        }
      );

      if (copyRes.ok) {
        const copiedFile = await copyRes.json();
        return res.json({
          success: true,
          file: {
            id: copiedFile.id,
            name: copiedFile.name,
            mimeType: copiedFile.mimeType,
            size: copiedFile.size ? parseInt(copiedFile.size, 10) : (file.size || 0),
            modifiedTime: copiedFile.modifiedTime,
            isFolder: false,
          },
          method: 'instant_cloud_copy',
        });
      }

      // 3. Fallback: Stream from source to Google Drive resumable upload
      // For large files (video, etc.), we MUST stream — buffering entire file crashes Node.js
      let downloadUrl = `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&supportsAllDrives=true`;
      let uploadMimeType = file.mimeType || 'application/octet-stream';
      let uploadName = file.name;

      if (file.mimeType && file.mimeType.startsWith('application/vnd.google-apps.')) {
        if (file.mimeType.includes('document')) {
          downloadUrl = `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=application/pdf`;
          uploadMimeType = 'application/pdf';
          if (!uploadName.endsWith('.pdf')) uploadName += '.pdf';
        } else if (file.mimeType.includes('spreadsheet')) {
          downloadUrl = `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`;
          uploadMimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
          if (!uploadName.endsWith('.xlsx')) uploadName += '.xlsx';
        } else if (file.mimeType.includes('presentation')) {
          downloadUrl = `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=application/pdf`;
          uploadMimeType = 'application/pdf';
          if (!uploadName.endsWith('.pdf')) uploadName += '.pdf';
        }
      }

      const fileSize = file.size || 0;
      const LARGE_FILE_THRESHOLD = 50 * 1024 * 1024; // 50 MB

      // ── Initiate resumable upload session ─────────────────────────────────
      const initHeaders: Record<string, string> = {
        Authorization: `Bearer ${targetAccessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': uploadMimeType,
      };
      if (fileSize > 0) {
        initHeaders['X-Upload-Content-Length'] = String(fileSize);
      }

      const initUploadRes = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true',
        {
          method: 'POST',
          headers: initHeaders,
          body: JSON.stringify({ name: uploadName, parents: [safeTargetFolder] }),
        }
      );

      const uploadLocation = initUploadRes.headers.get('location');
      if (!uploadLocation) {
        const errText = await initUploadRes.text();
        throw new Error(`Sesi muat naik gagal: ${errText || initUploadRes.status}`);
      }

      // ── Download from source ───────────────────────────────────────────────
      const sourceDownloadRes = await fetch(downloadUrl, {
        headers: { Authorization: `Bearer ${sourceAccessToken}` },
      });

      if (!sourceDownloadRes.ok) {
        throw new Error(`Gagal memuat turun fail sumber (HTTP ${sourceDownloadRes.status})`);
      }

      let uploadStreamRes: Response;

      if (fileSize > LARGE_FILE_THRESHOLD && sourceDownloadRes.body) {
        // ── LARGE FILE: stream directly — no buffering, no memory crash ──────
        uploadStreamRes = await fetch(uploadLocation, {
          method: 'PUT',
          headers: {
            'Content-Type': uploadMimeType,
            ...(fileSize > 0 ? { 'Content-Length': String(fileSize) } : {}),
          },
          body: sourceDownloadRes.body as any,
          // @ts-ignore — required for Node 18+ fetch streaming
          duplex: 'half',
        });
      } else {
        // ── SMALL FILE: buffer for reliable Content-Length upload ─────────────
        const fileBuffer = Buffer.from(await sourceDownloadRes.arrayBuffer());
        uploadStreamRes = await fetch(uploadLocation, {
          method: 'PUT',
          headers: {
            'Content-Type': uploadMimeType,
            'Content-Length': String(fileBuffer.length),
          },
          body: fileBuffer,
        });
      }

      if (!uploadStreamRes.ok) {
        const errText = await uploadStreamRes.text();
        throw new Error(`Gagal memuat naik fail: ${errText || uploadStreamRes.status}`);
      }

      const uploadedResult = await uploadStreamRes.json();
      return res.json({
        success: true,
        file: {
          id: uploadedResult.id,
          name: uploadedResult.name,
          mimeType: uploadedResult.mimeType,
          size: uploadedResult.size ? parseInt(uploadedResult.size, 10) : (fileSize || 0),
          modifiedTime: uploadedResult.modifiedTime,
          isFolder: false,
        },
        method: 'stream_pipe',
      });
    } catch (err: any) {
      console.error('Server transfer error:', err);
      res.status(500).json({ error: { message: err.message || 'Ralat semasa memindahkan fail' } });
    } finally {
      // Auto-cleanup: Revoke temporary share permission on source file so it doesn't clutter "Shared with me"
      if (grantedPermissionId) {
        try {
          await fetch(
            `https://www.googleapis.com/drive/v3/files/${file.id}/permissions/${grantedPermissionId}?supportsAllDrives=true`,
            {
              method: 'DELETE',
              headers: {
                Authorization: `Bearer ${sourceAccessToken}`,
              },
            }
          );
        } catch (unshareErr) {
          console.warn('Unshare cleanup notice:', unshareErr);
        }
      }
    }
  });

  // ─── Opaque Query Proxy (/api/q) ──────────────────────────────────────────
  // Browser extensions (CrossFlow, adblockers) inspect request URLs and block
  // anything matching Drive API patterns like `mimeType`, `trashed`, `nextPageToken`
  // even if the host is localhost. This endpoint receives all Drive API details
  // in an opaque POST body — no Drive-related strings appear in the URL at all.
  //
  // Frontend sends: POST /api/q { path, qs, method, body, token }
  // Server rebuilds: https://www.googleapis.com/drive/v3/<path>?<qs>
  // ─────────────────────────────────────────────────────────────────────────
  app.post('/api/q', async (req, res) => {
    try {
      const { path: drivePath, qs, method = 'GET', body: reqBody, token, upload } = req.body || {};
      if (!drivePath) {
        return res.status(400).json({ error: { message: 'Missing path' } });
      }

      const queryString = qs ? `?${qs}` : '';
      const targetUrl = upload
        ? `https://www.googleapis.com/upload/drive/v3/${drivePath.replace(/^\//, '')}${queryString}`
        : `https://www.googleapis.com/drive/v3/${drivePath.replace(/^\//, '')}${queryString}`;

      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const fetchOptions: RequestInit = { method, headers };

      if (['POST', 'PUT', 'PATCH'].includes(method) && reqBody !== undefined) {
        if (typeof reqBody === 'string' && reqBody.startsWith('data:')) {
          // base64-encoded binary — decode and send as buffer
          const base64 = reqBody.split(',')[1] || reqBody;
          const buf = Buffer.from(base64, 'base64');
          fetchOptions.body = buf;
          headers['Content-Type'] = req.body.contentType || 'application/octet-stream';
          headers['Content-Length'] = String(buf.length);
        } else {
          const jsonBody = JSON.stringify(reqBody);
          fetchOptions.body = jsonBody;
          headers['Content-Type'] = 'application/json';
          headers['Content-Length'] = String(Buffer.byteLength(jsonBody));
        }
      }

      const googleRes = await fetch(targetUrl, fetchOptions);
      const contentType = googleRes.headers.get('content-type') || '';
      const locationHeader = googleRes.headers.get('location');

      res.status(googleRes.status);
      if (locationHeader) res.setHeader('location', locationHeader);
      const rangingHeader = googleRes.headers.get('content-range');
      if (rangingHeader) res.setHeader('content-range', rangingHeader);

      if (contentType.includes('application/json')) {
        res.json(await googleRes.json());
      } else {
        const buffer = await googleRes.arrayBuffer();
        if (contentType) res.setHeader('content-type', contentType);
        res.send(Buffer.from(buffer));
      }
    } catch (err: any) {
      res.status(502).json({ error: { message: err.message || 'Proxy error' } });
    }
  });

  // ─── Google Drive Transparent Proxy ───────────────────────────────────────
  // Legacy proxy — kept for upload streaming compatibility
  // ─────────────────────────────────────────────────────────────────────────
  const driveProxyRouter = express.Router();

  driveProxyRouter.all('*', async (req, res) => {
    // req.path here is relative to the mount point, e.g. "/files?..." → "files"
    // req.url includes query string
    const rawSubPath = req.path.replace(/^\//, ''); // strip leading slash
    const queryString = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const isUpload = rawSubPath.startsWith('upload/');
    const targetUrl = isUpload
      ? `https://www.googleapis.com/upload/drive/v3/${rawSubPath.replace(/^upload\//, '')}${queryString}`
      : `https://www.googleapis.com/drive/v3/${rawSubPath}${queryString}`;

    console.log(`[DriveProxy] ${req.method} → ${targetUrl}`);

    const headers: Record<string, string> = {};
    if (req.headers.authorization) {
      headers['Authorization'] = req.headers.authorization as string;
    }

    try {
      const fetchOptions: RequestInit = {
        method: req.method,
        headers,
      };

      if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
        if (Buffer.isBuffer(req.body) && req.body.length > 0) {
          fetchOptions.body = req.body;
          headers['Content-Type'] = req.headers['content-type'] as string || 'application/octet-stream';
          headers['Content-Length'] = String(req.body.length);
        } else if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
          const jsonBody = JSON.stringify(req.body);
          fetchOptions.body = jsonBody;
          headers['Content-Type'] = 'application/json';
          headers['Content-Length'] = String(Buffer.byteLength(jsonBody));
        }
      }

      const googleRes = await fetch(targetUrl, fetchOptions);
      const contentType = googleRes.headers.get('content-type') || '';
      const locationHeader = googleRes.headers.get('location');

      res.status(googleRes.status);
      if (locationHeader) {
        res.setHeader('location', locationHeader);
      }
      // Pass through important headers
      const rangingHeader = googleRes.headers.get('content-range');
      if (rangingHeader) res.setHeader('content-range', rangingHeader);

      if (contentType.includes('application/json')) {
        const json = await googleRes.json();
        res.json(json);
      } else {
        const buffer = await googleRes.arrayBuffer();
        if (contentType) res.setHeader('content-type', contentType);
        res.send(Buffer.from(buffer));
      }
    } catch (err: any) {
      console.warn('[DriveProxy] Error:', err.message);
      res.status(502).json({ error: { message: err.message || 'Gagal berkomunikasi dengan pelayan Google Drive' } });
    }
  });

  // Mount the router at BOTH URL prefixes
  app.use('/api/storage-bridge', driveProxyRouter);
  app.use('/api/fs', driveProxyRouter);

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, host: '0.0.0.0', port: 3000 },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DriveBridge server running on http://localhost:${PORT}`);
  });
}

startServer();
