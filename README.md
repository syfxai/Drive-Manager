<div align="center">

# ⚡ Drive Manager v2.0
### Dual-Pane Google Drive Manager, Cross-Account Migration & Storage Optimizer

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express.js-404D59?style=for-the-badge)](https://expressjs.com/)
[![Google Drive API](https://img.shields.io/badge/Google%20Drive%20API%20v3-4285F4?style=for-the-badge&logo=googledrive&logoColor=white)](https://developers.google.com/drive)

<p align="center">
  A powerful, high-performance web application designed for seamless dual-pane file management, resilient cross-account Google Drive migrations (including restricted Google Workspace institutional accounts), and intelligent storage optimization.
</p>

</div>

---

## 🌟 Key Features

### 🗂️ Dual-Pane File Explorer
- **Side-by-Side Account Management:** Connect and view two Google accounts concurrently (Personal `@gmail.com`, Institutional `@edu.my`, Shared Drives, and Shared with Me).
- **Drag & Drop Transfers:** Drag files or entire folder hierarchies directly between drives.
- **Advanced Studio Pill Filters:**
  - **Category Filter:** Instant filtering by Documents & PDF, Spreadsheets, Presentations, Video & Media, Images & Graphics, Audio, Archives & ZIP, and Code.
  - **Custom Date Range:** Filter files modified *before* or *after* specific dates with relative date labels (*Hari ini*, *Semalam*, *3 hari lalu*).
  - **Custom Size Range:** Filter by size presets (*Huge >1GB*, *Large*, *Small*) or exact custom MB ranges (e.g. Min 50 MB, Max 500 MB).
- **Interactive Multi-Column Sorting:** Sort by File Name (A–Z / Z–A), Date Modified (Newest / Oldest), or Size with folders intelligently floating at the top.

---

### 🚀 Resilient Cross-Account Migration Engine
- **Hybrid Transfer Strategy:**
  1. **Instant Cloud Copy (`files.copy`):** Attempts server-to-server cloud copy in seconds without consuming local internet bandwidth.
  2. **Streaming Relay Fallback:** When transferring from institutional Google Workspace domains with cross-domain restrictions, seamlessly streams data via Node.js (`duplex: half`) without exhausting RAM.
- **True Checkpoint & Resume System:**
  - Saves file and subfolder completion state in `localStorage` in real-time batches.
  - On page refresh, network disconnect, or token renewal, transfers resume instantly by fast-forwarding completed files with **0 API calls**.
- **OOM Crash Protection:** Streams large files (>50 MB) directly through memory-efficient pipelines, preventing Node.js Out-Of-Memory crashes on multi-gigabyte video files.
- **Proactive Token Expiry Guard:** Checks OAuth token lifespan before launching tasks and pauses safely if expired, preventing halfway transfer failures.
- **Controlled Concurrency:** 3-worker connection pool prevents Google Drive API rate-limiting (*HTTP 429 Too Many Requests*).

---

### 📊 Storage Analyzer & Cleaner
- **Visual Storage Breakdown:** Live storage category percentage bars for each connected account.
- **Deep Folder Size Calculation:** Recursive background scanning to calculate total folder sizes and item counts on demand.
- **Storage Optimizer:** Quickly discover duplicate files, massive video archives, and stale files older than 2 years to reclaim Google Drive quota.

---

### 🛡️ Adblocker & Network Resilience
- **Opaque API Proxy (`/api/q`):** Completely bypasses browser adblocker extensions (uBlock, CrossFlow, etc.) that block Google API domain strings.
- **Automatic Exponential Backoff:** Retries failed network requests automatically with exponential backoff.

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    Browser Client (React)                   │
│   • Dual-Pane UI         • Drag & Drop     • Checkpoint Set │
└──────────────────────────────┬──────────────────────────────┘
                               │ POST /api/q (Opaque Proxy)
                               │ POST /api/drive-transfer/copy
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                 Node.js Express Server                      │
│   1. Try Google Cloud-to-Cloud Copy (Instant)               │
│   2. Fallback: Stream Download -> Resumable Upload (Stream) │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                   Google Drive API v3                       │
│     Source Account (Personal / Workspace / Shared Drive)    │
│     Target Account (Personal / Workspace / Shared Drive)    │
└─────────────────────────────────────────────────────────────┘
```

---

## 🛠️ Tech Stack

- **Frontend:** React 18, TypeScript, Tailwind CSS, Lucide Icons, Vite
- **Backend:** Node.js, Express, ESBuild, Undici Stream
- **Authentication:** Google Identity Services (GIS) OAuth 2.0 & Firebase Auth
- **APIs:** Google Drive REST API v3

---

## 🚀 Getting Started

### Prerequisites
- **Node.js:** v18.0.0 or higher
- **Google Cloud Console:** OAuth 2.0 Client ID with Google Drive API enabled

### 1. Clone the Repository
```bash
git clone https://github.com/syfxai/Drive-Manager.git
cd Drive-Manager
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment
Create a `.env` file in the root directory (refer to `.env.example`):
```env
VITE_GOOGLE_CLIENT_ID=your_google_oauth_client_id.apps.googleusercontent.com
PORT=3000
```

### 4. Build and Run
```bash
# Development Mode
npm run dev

# Production Build & Start
npm run build
npm start
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).
