# Framegrab

A fast, local web app for downloading public videos, trimmed clips, audio, captions, and cover thumbnails from YouTube, X (Twitter), Instagram, TikTok, Reddit, Vimeo, Twitch, Facebook, and 1,000+ other sites supported by [yt-dlp](https://github.com/yt-dlp/yt-dlp).

## Features

- **Single download:** Paste one link (or press `Ctrl+V` anywhere / `/` to focus) to preview title, creator, views, upload date, duration, and thumbnail.
- **3–4 real quality tiers:** Orientation-aware resolution curation (e.g., 4K 60fps, 1080p 60fps, 720p, 480p), with codec badges (`H.264`, `VP9`, `AV1`), exact dimensions, and size estimates.
- **Format & audio choices:** Choose `MP4 (H.264)`, `Best codec`, or `WebM` for video; and `MP3 192 kbps`, `MP3 320 kbps`, or instant lossless `M4A (original)` for audio.
- **Clip trimming:** Dedicated **Trim clip** section with start/end timestamps (`M:SS` or `H:MM:SS`), quality selector, and live FFmpeg cut progress (quality rows below always download the full video).
- **Subtitles & captions:** Download available captions (`.srt`/`.vtt`) or embed them directly into video downloads.
- **Cover image download:** One-click HD thumbnail download straight from the preview card.
- **Batch queue & ZIP export:** Queue up to 20 links at once (smart paste puts each link on its own line, two concurrent downloads) and bundle completed files into a single `.zip`.
- **Searchable history:** Stored locally in your browser with platform filter chips, copy link, fetch again, remove, and inline-confirmed clear with undo.
- **Light & dark themes:** System-aware theme switcher (including a pure-black OLED dark mode) plus default preferences and live engine diagnostics inside the Settings dialog.
- **Fast & safe local backend:** In-memory metadata cache with automatic fallback on expired stream tokens, fast YouTube extraction, concurrent fragment downloads, SSRF URL validation, safe Unicode filenames, and automatic temp-file cleanup.

## Prerequisites

- **Python 3.10+** (required)
- **FFmpeg** (strongly recommended — required for 1080p/4K video+audio merging, MP3 conversion, and clip trimming)
- **Node.js** (recommended — speeds up YouTube extraction with `yt-dlp`)

## Setup & Run Locally

### Windows (easiest)

1. Clone the repository (or download and extract the ZIP from GitHub):

   ```powershell
   git clone https://github.com/parvgoyal29/Framegrab.git
   cd Framegrab
   ```

2. Install FFmpeg and Node.js (if you don't already have them):

   ```powershell
   winget install Gyan.FFmpeg
   winget install OpenJS.NodeJS.LTS
   ```

   *(Restart your terminal after installing so `ffmpeg` and `node` are on your `PATH`.)*

3. **Double-click `start.bat`** — on the first run it automatically creates `.venv`, installs all packages from `requirements.txt`, starts Framegrab on port `8001`, and opens your browser.

   Or run it manually in PowerShell:

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8001
   ```

Then open [http://127.0.0.1:8001](http://127.0.0.1:8001).

### macOS / Linux

1. Clone the repository:

   ```bash
   git clone https://github.com/parvgoyal29/Framegrab.git
   cd Framegrab
   ```

2. Install FFmpeg and Node.js:

   - **macOS (Homebrew):**
     ```bash
     brew install ffmpeg node
     ```
   - **Ubuntu / Debian:**
     ```bash
     sudo apt update && sudo apt install -y python3-venv ffmpeg nodejs
     ```

3. Create a virtual environment, install dependencies, and start the server:

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   python -m uvicorn app:app --host 127.0.0.1 --port 8001
   ```

Then open [http://127.0.0.1:8001](http://127.0.0.1:8001).

### Using it on your phone (same Wi-Fi)

Start the server bound to your local network instead of `127.0.0.1`:

```powershell
# Windows PowerShell
.\.venv\Scripts\python.exe -m uvicorn app:app --host 0.0.0.0 --port 8001
```

```bash
# macOS / Linux
python -m uvicorn app:app --host 0.0.0.0 --port 8001
```

Then open `http://<YOUR-PC-IP>:8001` from your phone's browser on the same Wi-Fi network (you may need to allow Python through your firewall on first launch). Only bind to `0.0.0.0` on a trusted private network.

## Updating yt-dlp

Social platforms change frequently. If a site stops working, update `yt-dlp`:

```powershell
# Windows
.\.venv\Scripts\python.exe -m pip install -U yt-dlp
```

```bash
# macOS / Linux
.venv/bin/pip install -U yt-dlp
```

*(You can also copy the Windows update command inside the app's **Settings** dialog.)*

## Troubleshooting

- **Port `8001` already in use:** Pass a different port with `--port 8002` and open `http://127.0.0.1:8002`.
- **`No FFmpeg` warning in the header:** Install FFmpeg and restart the terminal and server so `ffmpeg` is detected on your `PATH`.

## Optional: age-restricted or login-gated personal posts

Framegrab never asks for passwords in the browser. If a platform requires a session, export cookies in Netscape format to `cookies.txt` next to `app.py` and Framegrab will detect it automatically.

## Responsible use

Only download content you own or have permission to save. DRM-protected streams are not supported.
