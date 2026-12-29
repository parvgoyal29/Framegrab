# Framegrab

A fast, local web app for downloading public videos, trimmed clips, audio, captions, and cover thumbnails from YouTube, X (Twitter), Instagram, TikTok, Reddit, Vimeo, Twitch, Facebook, and 1,000+ other sites supported by [yt-dlp](https://github.com/yt-dlp/yt-dlp).

## Features

- **Single download:** Paste one link (or press `Ctrl+V` anywhere / `/` to focus) to preview title, creator, views, upload date, duration, and thumbnail.
- **3–4 real quality tiers:** Orientation-aware resolution curation (e.g., 4K 60fps, 1080p 60fps, 720p, 480p), with codec badges (`H.264`, `VP9`, `AV1`), exact dimensions, and size estimates.
- **Format & audio choices:** Choose `MP4 (H.264)`, `Best codec`, or `WebM` for video; and `MP3 192 kbps`, `MP3 320 kbps`, or instant lossless `M4A (original)` for audio.
- **Clip trimming:** Optional start/end timestamp cutter (`M:SS` or `H:MM:SS`) powered by FFmpeg frame-accurate cuts.
- **Subtitles & captions:** Download available captions (`.srt`/`.vtt`) or embed them directly into video downloads.
- **Cover image download:** One-click HD thumbnail download straight from the preview card.
- **Batch queue & ZIP export:** Queue up to 20 links at once (two concurrent downloads) and bundle completed files into a single `.zip`.
- **Searchable history:** Stored locally in your browser with platform filter chips, copy link, fetch again, remove, and inline-confirmed clear with undo.
- **Light & dark themes:** System-aware theme switcher plus default preferences and live engine diagnostics inside the Settings dialog.
- **Fast & safe local backend:** In-memory metadata cache with automatic fallback on expired stream tokens, fast YouTube extraction, concurrent fragment downloads, SSRF URL validation, safe Unicode filenames, and automatic temp-file cleanup.

## Quick start (Windows)

Double-click `start.bat`, or run in PowerShell:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8001
```

Then open [http://127.0.0.1:8001](http://127.0.0.1:8001) in your browser.

## Updating yt-dlp

Social platforms change frequently. If a site stops working, update `yt-dlp`:

```powershell
.\.venv\Scripts\python.exe -m pip install -U yt-dlp
```

## Optional: age-restricted or login-gated personal posts

Framegrab never asks for passwords in the browser. If a platform requires a session, export cookies in Netscape format to `cookies.txt` next to `app.py` and Framegrab will detect it automatically.

## Responsible use

Only download content you own or have permission to save. DRM-protected streams are not supported.
