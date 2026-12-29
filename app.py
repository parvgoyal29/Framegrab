"""Framegrab — Local high-quality video downloader powered by yt-dlp and FFmpeg."""

from __future__ import annotations

import asyncio
import copy
import ipaddress
import os
import re
import shutil
import socket
import tempfile
import threading
import time
import urllib.parse
import uuid
import zipfile
from collections import OrderedDict
from pathlib import Path
from typing import Any, Optional

import httpx
import yt_dlp
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
COOKIES_FILE = BASE_DIR / "cookies.txt"

app = FastAPI(title="Framegrab", version="2.0.0")

# ---------------------------------------------------------------------------
# Constants & in-memory stores
# ---------------------------------------------------------------------------

JOB_TTL_SECONDS = 20 * 60
DOWNLOADED_TTL_SECONDS = 5 * 60
INFO_CACHE_TTL_SECONDS = 5 * 60
INFO_CACHE_MAX_ENTRIES = 64
MAX_THUMB_BYTES = 5 * 1024 * 1024
MAX_REDIRECTS = 3
MAX_ZIP_JOBS = 20
CGNAT_NET = ipaddress.ip_network("100.64.0.0/10")

ANSI_RE = re.compile(r"\x1b\[[0-9;]*m")
INVALID_FILENAME_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f]+')
WHITESPACE_RE = re.compile(r"\s+")
SAFE_LANG_RE = re.compile(r"^[A-Za-z0-9_-]{2,20}$")

JOBS: dict[str, dict[str, Any]] = {}
JOBS_LOCK = threading.Lock()
INFO_CACHE: "OrderedDict[tuple[str, float], dict[str, Any]]" = OrderedDict()
INFO_CACHE_LOCK = threading.Lock()

PLATFORM_NAMES: dict[str, str] = {
    "youtube": "YouTube",
    "youtu": "YouTube",
    "twitter": "X",
    "x": "X",
    "instagram": "Instagram",
    "tiktok": "TikTok",
    "reddit": "Reddit",
    "vimeo": "Vimeo",
    "twitch": "Twitch",
    "facebook": "Facebook",
    "fb": "Facebook",
    "dailymotion": "Dailymotion",
    "pinterest": "Pinterest",
    "linkedin": "LinkedIn",
    "threads": "Threads",
    "bluesky": "Bluesky",
    "bsky": "Bluesky",
    "soundcloud": "SoundCloud",
    "bilibili": "Bilibili",
    "rumble": "Rumble",
    "streamable": "Streamable",
    "imgur": "Imgur",
    "tumblr": "Tumblr",
    "kick": "Kick",
    "snapchat": "Snapchat",
}

COMMON_LANG_NAMES: dict[str, str] = {
    "en": "English",
    "en-us": "English (US)",
    "en-gb": "English (UK)",
    "hi": "Hindi",
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "pt": "Portuguese",
    "pt-br": "Portuguese (BR)",
    "ru": "Russian",
    "ja": "Japanese",
    "ko": "Korean",
    "zh": "Chinese",
    "zh-hans": "Chinese (Simplified)",
    "zh-hant": "Chinese (Traditional)",
    "ar": "Arabic",
    "it": "Italian",
    "nl": "Dutch",
    "tr": "Turkish",
    "pl": "Polish",
    "vi": "Vietnamese",
    "id": "Indonesian",
    "th": "Thai",
    "uk": "Ukrainian",
    "bn": "Bengali",
    "ta": "Tamil",
    "te": "Telugu",
}

PREFERRED_SUB_LANGS = ("en", "en-us", "en-gb", "hi", "es", "fr", "de", "pt", "ja", "ko", "ar", "zh-hans", "zh", "ru", "it")


class InfoRequest(BaseModel):
    url: str = Field(..., min_length=3, max_length=2048)
    refresh: bool = Field(default=False)


class DownloadRequest(BaseModel):
    url: str = Field(..., min_length=3, max_length=2048)
    mode: str = Field(default="video", pattern="^(video|audio|subtitle)$")
    short_side: Optional[int] = Field(default=None, ge=100, le=8640)
    is_vertical: bool = Field(default=False)
    container: str = Field(default="mp4", pattern="^(mp4|best|webm)$")
    audio_quality: str = Field(default="mp3-192", pattern="^(mp3-320|mp3-192|m4a)$")
    clip_start: Optional[float] = Field(default=None, ge=0.0, le=86400.0)
    clip_end: Optional[float] = Field(default=None, gt=0.0, le=86400.0)
    sub_lang: Optional[str] = Field(default=None, max_length=20)
    embed_subs: bool = Field(default=False)
    is_auto_sub: bool = Field(default=False)
    quality_label: str = Field(default="Best available", max_length=64)


class ZipRequest(BaseModel):
    job_ids: list[str] = Field(..., min_length=1, max_length=MAX_ZIP_JOBS)


# ---------------------------------------------------------------------------
# Security & sanitization helpers
# ---------------------------------------------------------------------------


def _is_public_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast:
        return False
    if ip.is_reserved or ip.is_unspecified:
        return False
    if isinstance(ip, ipaddress.IPv4Address) and ip in CGNAT_NET:
        return False
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        return _is_public_ip(str(ip.ipv4_mapped))
    return True


def validate_public_url(raw_url: str) -> str:
    """Validate that a user-supplied URL is a public http/https URL."""
    url = raw_url.strip()
    if not url:
        raise HTTPException(status_code=400, detail="Paste a video link to get started.")

    if "://" not in url:
        url = "https://" + url

    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(status_code=400, detail="Only http and https links are supported.")
    if parsed.username or parsed.password:
        raise HTTPException(status_code=400, detail="Links containing login credentials are not allowed.")
    host = parsed.hostname
    if not host:
        raise HTTPException(status_code=400, detail="That link doesn’t look complete. Paste the full video URL.")

    lowered_host = host.lower().rstrip(".")
    if lowered_host == "localhost" or lowered_host.endswith(".localhost") or lowered_host.endswith(".local"):
        raise HTTPException(status_code=400, detail="Local or internal addresses cannot be fetched.")

    try:
        literal_ip = ipaddress.ip_address(lowered_host)
    except ValueError:
        literal_ip = None

    if literal_ip is not None:
        if not _is_public_ip(str(literal_ip)):
            raise HTTPException(status_code=400, detail="Private or local network addresses cannot be fetched.")
    else:
        try:
            addr_info = socket.getaddrinfo(
                host,
                parsed.port or (443 if parsed.scheme == "https" else 80),
                proto=socket.IPPROTO_TCP,
            )
        except socket.gaierror:
            raise HTTPException(status_code=400, detail="Could not reach that website. Check the link for typos.")
        if not addr_info:
            raise HTTPException(status_code=400, detail="Could not resolve that website address.")
        for entry in addr_info:
            if not _is_public_ip(entry[4][0]):
                raise HTTPException(status_code=400, detail="Private or local network addresses cannot be fetched.")

    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, parsed.query, ""))


def sanitize_filename(name: str, fallback: str = "video") -> str:
    cleaned = INVALID_FILENAME_RE.sub(" ", name or "")
    cleaned = WHITESPACE_RE.sub(" ", cleaned).strip(" ._-")
    if not cleaned:
        cleaned = fallback
    return cleaned[:120].rstrip(" .")


def ascii_fallback_filename(name: str, ext: str) -> str:
    base = name.encode("ascii", "ignore").decode("ascii")
    base = re.sub(r"[^A-Za-z0-9 ._-]+", "", base).strip(" ._-")
    if not base:
        base = "framegrab-download"
    return f"{base[:100]}.{ext.lstrip('.')}"


def _format_time_tag(seconds: float) -> str:
    total = int(round(seconds))
    m, s = divmod(total, 60)
    h, m = divmod(m, 60)
    if h > 0:
        return f"{h}h{m:02d}m{s:02d}s"
    return f"{m}m{s:02d}s"


def _fmt_clock(seconds: float) -> str:
    total = int(round(max(0.0, seconds)))
    m, s = divmod(total, 60)
    h, m = divmod(m, 60)
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


def clean_ytdlp_error(exc: Exception) -> str:
    raw = ANSI_RE.sub("", str(exc)).strip()
    lower = raw.lower()

    if "drm" in lower:
        return "This video is DRM-protected and cannot be downloaded."
    if "private" in lower and ("video" in lower or "account" in lower or "post" in lower):
        return "This video is private. Only public videos can be downloaded."
    if "login" in lower or "sign in" in lower or "cookies" in lower or ("rate-limit" in lower and "instagram" in lower):
        return "This platform asked for a sign-in. Try a public link, or add a local cookies.txt file in the app folder."
    if "age" in lower and ("restricted" in lower or "confirm" in lower):
        return "This video is age-restricted and needs a signed-in cookies.txt file in the app folder."
    if "geo" in lower or "not available in your country" in lower:
        return "This video isn’t available in your region."
    if "unsupported url" in lower:
        return "This link isn’t supported yet. Make sure it points directly to a video post."
    if "video unavailable" in lower or "has been removed" in lower or "does not exist" in lower or "not found" in lower or "404" in lower:
        return "This video is unavailable or has been removed."
    if "429" in lower or "too many requests" in lower or "rate limit" in lower:
        return "The platform rate-limited requests. Wait a moment and try again."
    if "timed out" in lower or "timeout" in lower:
        return "The request timed out while contacting the platform. Try again."

    cleaned = re.sub(r"^ERROR:\s*(\[[^\]]+\]\s*[^:]+:\s*)?", "", raw, flags=re.IGNORECASE).strip()
    return cleaned[:220] if cleaned else "Could not fetch this video. Check the link and try again."


def detect_platform(extractor: Optional[str], webpage_url: Optional[str]) -> str:
    key = (extractor or "").lower()
    for token, label in PLATFORM_NAMES.items():
        if token in key:
            return label

    if webpage_url:
        host = (urllib.parse.urlsplit(webpage_url).hostname or "").lower()
        for token, label in PLATFORM_NAMES.items():
            if token == "x" and (host == "x.com" or host.endswith(".x.com")):
                return "X"
            if token in host and token not in ("x", "fb"):
                return label
        if host == "fb.watch" or "facebook.com" in host:
            return "Facebook"
        if "youtu.be" in host:
            return "YouTube"
        if "t.co" in host:
            return "X"

    if extractor:
        pretty = extractor.split(":")[0].replace("_", " ").strip().title()
        if pretty and pretty.lower() != "generic":
            return pretty
    return "Web Video"


def has_ffmpeg() -> bool:
    return shutil.which("ffmpeg") is not None


def _cookies_mtime() -> float:
    try:
        return COOKIES_FILE.stat().st_mtime if COOKIES_FILE.is_file() else 0.0
    except OSError:
        return 0.0


def _cache_get_info(url: str) -> Optional[dict[str, Any]]:
    key = (url, _cookies_mtime())
    now = time.time()
    with INFO_CACHE_LOCK:
        entry = INFO_CACHE.get(key)
        if not entry:
            return None
        if entry["expires_at"] < now:
            INFO_CACHE.pop(key, None)
            return None
        INFO_CACHE.move_to_end(key)
        return copy.deepcopy(entry["info"])


def _cache_set_info(url: str, info: dict[str, Any]) -> None:
    key = (url, _cookies_mtime())
    now = time.time()
    with INFO_CACHE_LOCK:
        INFO_CACHE[key] = {
            "info": copy.deepcopy(info),
            "expires_at": now + INFO_CACHE_TTL_SECONDS,
        }
        INFO_CACHE.move_to_end(key)
        while len(INFO_CACHE) > INFO_CACHE_MAX_ENTRIES:
            INFO_CACHE.popitem(last=False)


def _cache_delete_info(url: str) -> None:
    key = (url, _cookies_mtime())
    with INFO_CACHE_LOCK:
        INFO_CACHE.pop(key, None)


def base_ydl_opts(fast_youtube: bool = True) -> dict[str, Any]:
    opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        "socket_timeout": 20,
        "retries": 3,
        "fragment_retries": 3,
        "concurrent_fragment_downloads": 8,
        "geo_bypass": False,
        "restrictfilenames": False,
    }
    if fast_youtube:
        opts["extractor_args"] = {
            "youtube": {
                "skip": ["hls", "dash", "translated_subs"],
                "player_client": ["default", "-tv_simply"],
            }
        }
    if shutil.which("node"):
        opts["js_runtimes"] = {"node": {}}
    if COOKIES_FILE.is_file():
        opts["cookiefile"] = str(COOKIES_FILE)
    return opts


# ---------------------------------------------------------------------------
# Quality, codec, and subtitle curation
# ---------------------------------------------------------------------------


def _format_size_estimate(fmt: dict[str, Any], duration: Optional[float]) -> Optional[int]:
    size = fmt.get("filesize") or fmt.get("filesize_approx")
    if size and size > 0:
        return int(size)
    tbr = fmt.get("tbr")
    if tbr and duration and duration > 0:
        return int((float(tbr) * 1000.0 / 8.0) * float(duration))
    return None


def _pretty_codec(vcodec: Optional[str]) -> Optional[str]:
    if not vcodec or vcodec == "none":
        return None
    low = vcodec.lower()
    if low.startswith("avc") or "h264" in low:
        return "H.264"
    if low.startswith("av01") or "av1" in low:
        return "AV1"
    if low.startswith("vp9") or low.startswith("vp09"):
        return "VP9"
    if low.startswith("hev") or low.startswith("hvc") or "h265" in low:
        return "H.265"
    return None


def _video_tier_label(short_side: int) -> str:
    if short_side >= 2000:
        return "4K Ultra HD"
    if short_side >= 1350:
        return "2K QHD"
    if short_side >= 1000:
        return "Full HD"
    if short_side >= 680:
        return "HD"
    if short_side >= 440:
        return "Standard"
    if short_side >= 220:
        return "Data Saver"
    return "Low"


def _snap_tier(short_side: int) -> int:
    for target in (2160, 1440, 1080, 720, 540, 480, 360, 240):
        if abs(short_side - target) <= max(24, int(target * 0.06)):
            return target
    return short_side


def _pick_four_tiers(sorted_tiers_desc: list[int]) -> list[int]:
    if len(sorted_tiers_desc) <= 4:
        return sorted_tiers_desc

    preferred_order = [
        [2160, 1080, 720, 480],
        [2160, 1440, 1080, 720],
        [1440, 1080, 720, 480],
        [1080, 720, 480, 360],
    ]
    available_set = set(sorted_tiers_desc)
    for combo in preferred_order:
        if all(t in available_set for t in combo):
            return combo

    chosen = [sorted_tiers_desc[0]]
    remaining = sorted_tiers_desc[1:-1]
    if remaining:
        idx1 = max(0, round(len(remaining) * 0.33) - 1)
        idx2 = min(len(remaining) - 1, round(len(remaining) * 0.67))
        for idx in (idx1, idx2):
            val = remaining[idx]
            if val not in chosen:
                chosen.append(val)
    if sorted_tiers_desc[-1] not in chosen:
        chosen.append(sorted_tiers_desc[-1])
    return sorted(chosen[:4], reverse=True)


def _stream_score(fmt: dict[str, Any], ffmpeg_ok: bool) -> tuple[int, int, int, float]:
    has_audio = fmt.get("acodec") not in (None, "none")
    ext = (fmt.get("ext") or "").lower()
    vcodec = (fmt.get("vcodec") or "").lower()
    is_mp4 = 1 if ext == "mp4" else 0
    is_h264 = 1 if vcodec.startswith("avc") or "h264" in vcodec else 0
    fps = float(fmt.get("fps") or 0)
    tbr = float(fmt.get("tbr") or fmt.get("vbr") or 0)
    combined_priority = 1 if (has_audio or not ffmpeg_ok) else 0
    if ffmpeg_ok:
        return (1 if is_h264 else 0, 1 if is_mp4 else 0, 1 if fps >= 50 else 0, tbr)
    return (combined_priority, is_mp4, is_h264, tbr)


def _extract_subtitles_list(info: dict[str, Any]) -> list[dict[str, Any]]:
    manual = info.get("subtitles") or {}
    auto = info.get("automatic_captions") or {}
    items: list[dict[str, Any]] = []
    seen: set[str] = set()

    def _lang_name(code: str, entries: Any) -> str:
        if isinstance(entries, list) and entries:
            name = entries[0].get("name")
            if name and len(name) < 40:
                return name.split(" (")[0].strip()
        return COMMON_LANG_NAMES.get(code.lower(), code.upper())

    def _rank(code: str) -> tuple[int, str]:
        low = code.lower()
        for idx, pref in enumerate(PREFERRED_SUB_LANGS):
            if low == pref:
                return (idx, low)
        return (len(PREFERRED_SUB_LANGS), low)

    for code in sorted(manual.keys(), key=_rank):
        if code == "live_chat" or not SAFE_LANG_RE.match(code):
            continue
        items.append({"code": code, "name": _lang_name(code, manual[code]), "is_auto": False})
        seen.add(code.lower())
        if len(items) >= 12:
            break

    # Include top auto-generated captions (especially English) when manual list is small
    if len(items) < 8:
        for code in sorted(auto.keys(), key=_rank):
            low = code.lower()
            if low in seen or code == "live_chat" or not SAFE_LANG_RE.match(code):
                continue
            if low.endswith("-orig"):
                continue
            if low in PREFERRED_SUB_LANGS or len(items) < 3:
                items.append({"code": code, "name": _lang_name(code, auto[code]), "is_auto": True})
                seen.add(low)
            if len(items) >= 12:
                break

    return items


def build_quality_options(info: dict[str, Any], ffmpeg_ok: bool) -> tuple[list[dict[str, Any]], bool]:
    formats = info.get("formats") or []
    duration = info.get("duration")

    audio_only_streams = [
        f for f in formats
        if (f.get("vcodec") in (None, "none")) and (f.get("acodec") not in (None, "none"))
    ]
    best_audio = max(
        audio_only_streams,
        key=lambda f: (1 if (f.get("ext") == "m4a") else 0, float(f.get("abr") or f.get("tbr") or 0)),
        default=None,
    )
    best_audio_size = _format_size_estimate(best_audio, duration) if best_audio else None

    video_candidates: list[dict[str, Any]] = []
    for f in formats:
        if f.get("vcodec") in (None, "none"):
            continue
        proto = (f.get("protocol") or "").lower()
        if (f.get("ext") or "").lower() in ("mhtml", "jpg", "jpeg", "png", "webp"):
            continue
        if "mhtml" in proto:
            continue
        w = f.get("width")
        h = f.get("height")
        if not h and not w:
            continue
        has_audio = f.get("acodec") not in (None, "none")
        if not ffmpeg_ok and not has_audio:
            continue
        video_candidates.append(f)

    is_vertical = False
    info_w = info.get("width")
    info_h = info.get("height")
    if info_w and info_h:
        is_vertical = info_h > info_w
    elif video_candidates:
        largest = max(video_candidates, key=lambda f: (f.get("width") or 0) * (f.get("height") or 0))
        lw = largest.get("width") or 0
        lh = largest.get("height") or 0
        if lw and lh:
            is_vertical = lh > lw

    buckets: dict[int, list[dict[str, Any]]] = {}
    for f in video_candidates:
        w = f.get("width") or 0
        h = f.get("height") or 0
        short = min(w, h) if (w and h) else (h or w)
        if short < 140:
            continue
        buckets.setdefault(_snap_tier(short), []).append(f)

    selected_tiers = _pick_four_tiers(sorted(buckets.keys(), reverse=True))
    qualities: list[dict[str, Any]] = []

    for tier in selected_tiers:
        best_fmt = max(buckets[tier], key=lambda f: _stream_score(f, ffmpeg_ok))
        has_audio = best_fmt.get("acodec") not in (None, "none")
        v_size = _format_size_estimate(best_fmt, duration)
        est_size: Optional[int] = None
        if v_size is not None:
            est_size = v_size + (0 if has_audio else (best_audio_size or 0))

        fps = best_fmt.get("fps")
        fps_int = int(round(fps)) if fps and fps >= 45 else None
        w = best_fmt.get("width")
        h = best_fmt.get("height")
        dims = f"{w}×{h}" if (w and h) else None
        ext = "MP4" if ffmpeg_ok else (best_fmt.get("ext") or "mp4").upper()

        qualities.append({
            "id": f"v-{tier}",
            "mode": "video",
            "label": _video_tier_label(tier),
            "resolution": f"{tier}p",
            "dimensions": dims,
            "short_side": tier,
            "fps": fps_int,
            "codec": _pretty_codec(best_fmt.get("vcodec")),
            "ext": ext,
            "estimated_bytes": est_size,
            "recommended": False,
            "needs_merge": not has_audio,
        })

    if qualities:
        preferred_rec = next((q for q in qualities if q["short_side"] == 1080), qualities[0])
        preferred_rec["recommended"] = True

    if not qualities:
        raw_size = _format_size_estimate(info, duration)
        qualities.append({
            "id": "v-best",
            "mode": "video",
            "label": "Best available",
            "resolution": "Source",
            "dimensions": f"{info_w}×{info_h}" if (info_w and info_h) else None,
            "short_side": None,
            "fps": None,
            "codec": None,
            "ext": "MP4",
            "estimated_bytes": raw_size,
            "recommended": True,
            "needs_merge": False,
        })

    # Audio-only option (user picks MP3 320 / MP3 192 / M4A in UI)
    mp3_size = int((192_000 / 8) * float(duration)) if (duration and duration > 0 and ffmpeg_ok) else best_audio_size
    qualities.append({
        "id": "a-best",
        "mode": "audio",
        "label": "Audio only",
        "resolution": "192 kbps" if ffmpeg_ok else "Original",
        "dimensions": None,
        "short_side": None,
        "fps": None,
        "codec": "MP3" if ffmpeg_ok else None,
        "ext": "MP3" if ffmpeg_ok else (best_audio.get("ext", "M4A").upper() if best_audio else "M4A"),
        "estimated_bytes": mp3_size,
        "recommended": False,
        "needs_merge": False,
    })

    return qualities, is_vertical


def _extract_info_sync(url: str, refresh: bool = False) -> dict[str, Any]:
    if not refresh:
        cached = _cache_get_info(url)
        if cached is not None:
            return cached

    def _run(fast_youtube: bool) -> dict[str, Any]:
        opts = base_ydl_opts(fast_youtube=fast_youtube)
        opts["extract_flat"] = False
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
        if not info:
            raise RuntimeError("No video metadata was returned for this link.")
        if info.get("_type") == "playlist":
            entries = [e for e in (info.get("entries") or []) if e]
            if not entries:
                raise RuntimeError("That playlist appears to be empty or private.")
            first = entries[0]
            if first.get("formats"):
                return first
            entry_url = first.get("webpage_url") or first.get("url")
            if entry_url:
                with yt_dlp.YoutubeDL(opts) as ydl:
                    return ydl.extract_info(entry_url, download=False)
        return info

    try:
        info = _run(fast_youtube=True)
        formats = info.get("formats") or []
        has_video = any(
            f.get("vcodec") not in (None, "none") and (f.get("ext") or "").lower() not in ("mhtml", "jpg", "jpeg", "png", "webp")
            for f in formats
        )
        if not has_video:
            info = _run(fast_youtube=False)
    except yt_dlp.utils.DownloadError as exc:
        if "requested format" in str(exc).lower() or "no video formats" in str(exc).lower():
            info = _run(fast_youtube=False)
        else:
            raise

    _cache_set_info(url, info)
    canonical = info.get("webpage_url")
    if canonical and canonical != url:
        _cache_set_info(canonical, info)
    return info


# ---------------------------------------------------------------------------
# Background download worker & cleanup
# ---------------------------------------------------------------------------


def _cleanup_job_files(job_id: str) -> None:
    with JOBS_LOCK:
        job = JOBS.pop(job_id, None)
    if not job:
        return
    tmpdir = job.get("tmpdir")
    if tmpdir and os.path.isdir(tmpdir):
        shutil.rmtree(tmpdir, ignore_errors=True)


def _janitor_loop() -> None:
    while True:
        time.sleep(60)
        now = time.time()
        to_remove: list[str] = []
        with JOBS_LOCK:
            for jid, job in JOBS.items():
                age = now - job.get("created_at", now)
                done_at = job.get("downloaded_at")
                if done_at and (now - done_at) > DOWNLOADED_TTL_SECONDS:
                    to_remove.append(jid)
                elif age > JOB_TTL_SECONDS:
                    to_remove.append(jid)
        for jid in to_remove:
            _cleanup_job_files(jid)


threading.Thread(target=_janitor_loop, daemon=True).start()


def _format_selector_for_request(req: DownloadRequest, ffmpeg_ok: bool) -> str:
    if req.mode == "audio":
        if req.audio_quality == "m4a":
            return "bestaudio[ext=m4a]/bestaudio/best"
        return "bestaudio[ext=m4a]/bestaudio/best"

    if req.mode == "subtitle":
        return "best"

    dim = "width" if req.is_vertical else "height"
    bound = (req.short_side + 24) if req.short_side is not None else None

    if not ffmpeg_ok:
        if bound:
            return f"best[{dim}<={bound}][ext=mp4]/best[{dim}<={bound}]/best"
        return "best[ext=mp4]/best"

    size_filter = f"[{dim}<={bound}]" if bound else ""

    if req.container == "webm":
        return (
            f"bestvideo{size_filter}[ext=webm]+bestaudio[ext=webm]/"
            f"bestvideo{size_filter}+bestaudio/"
            f"best{size_filter}/best"
        )
    if req.container == "best":
        # Prefer AV1/VP9/highest bitrate merged into MP4/MKV
        return (
            f"bestvideo{size_filter}+bestaudio[ext=m4a]/"
            f"bestvideo{size_filter}+bestaudio/"
            f"best{size_filter}/best"
        )
    # Default: MP4 with H.264 for universal playback + fastest measured speed
    return (
        f"bestvideo{size_filter}[vcodec^=avc]+bestaudio[ext=m4a]/"
        f"bestvideo{size_filter}[ext=mp4]+bestaudio[ext=m4a]/"
        f"bestvideo{size_filter}+bestaudio/"
        f"best{size_filter}[ext=mp4]/"
        f"best{size_filter}/best"
    )


def _run_download_job(job_id: str, url: str, req: DownloadRequest) -> None:
    ffmpeg_ok = has_ffmpeg()
    tmpdir = tempfile.mkdtemp(prefix="framegrab_")
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            shutil.rmtree(tmpdir, ignore_errors=True)
            return
        job["tmpdir"] = tmpdir
        job["status"] = "starting"
        job["message"] = "Connecting to platform…"

    has_clip = req.clip_start is not None and req.clip_end is not None and req.clip_end > req.clip_start
    stream_state = {
        "finished_count": 0,
        "http_hook_active": False,
        "target_duration": (req.clip_end - req.clip_start) if has_clip else None,
        "ffmpeg_enabled": False,
        "reset_token": 0,
    }
    ffprog_path = os.path.join(tmpdir, ".framegrab_ffmpeg_progress.log")
    watcher_stop = threading.Event()
    if has_clip:
        with JOBS_LOCK:
            current = JOBS.get(job_id)
            if current:
                current["message"] = "Preparing clip…"

    def _ffmpeg_progress_watcher() -> None:
        last_seen_token = 0
        started_at: Optional[float] = None
        while not watcher_stop.is_set():
            if stream_state["reset_token"] != last_seen_token:
                last_seen_token = stream_state["reset_token"]
                started_at = None
            if not stream_state["ffmpeg_enabled"] or stream_state["http_hook_active"]:
                watcher_stop.wait(0.2)
                continue
            if os.path.isfile(ffprog_path):
                try:
                    raw = Path(ffprog_path).read_text(encoding="utf-8", errors="ignore")
                except OSError:
                    raw = ""
                kv: dict[str, str] = {}
                for line in raw.splitlines():
                    if "=" in line:
                        k, v = line.split("=", 1)
                        kv[k.strip()] = v.strip()
                if kv:
                    out_us_raw = kv.get("out_time_us", "")
                    total_size_raw = kv.get("total_size", "")
                    speed_raw = kv.get("speed", "").strip()
                    prog_state = kv.get("progress", "")
                    try:
                        out_sec = max(0.0, int(out_us_raw) / 1_000_000.0)
                    except (TypeError, ValueError):
                        out_sec = 0.0
                    try:
                        size_bytes = int(total_size_raw)
                    except (TypeError, ValueError):
                        size_bytes = 0
                    if started_at is None and (out_sec > 0 or size_bytes > 0):
                        started_at = time.monotonic()

                    target = stream_state["target_duration"]
                    with JOBS_LOCK:
                        current = JOBS.get(job_id)
                        if not current or current.get("status") in ("ready", "error") or current.get("cancelled"):
                            break
                        if prog_state == "end":
                            current["status"] = "processing"
                            current["percent"] = 99.0
                            current["speed"] = None
                            current["eta"] = 0
                            current["progress_note"] = None
                            current["message"] = "Finalizing file…"
                        elif target and target > 0 and out_sec > 0:
                            pct = min(99.0, max(1.0, (out_sec / target) * 100.0))
                            current["status"] = "downloading"
                            current["percent"] = round(pct, 1)
                            current["downloaded_bytes"] = size_bytes if size_bytes > 1024 else None
                            current["total_bytes"] = None
                            current["speed"] = None
                            eta_val: Optional[float] = None
                            if started_at is not None and out_sec > 0.2:
                                elapsed = time.monotonic() - started_at
                                if elapsed > 0.2:
                                    rate = out_sec / elapsed
                                    if rate > 0.01:
                                        eta_val = max(0.0, (target - out_sec) / rate)
                            current["eta"] = round(eta_val) if eta_val is not None else None
                            note_parts = [f"{_fmt_clock(out_sec)} / {_fmt_clock(target)}"]
                            if speed_raw and speed_raw != "N/A":
                                note_parts.append(f"{speed_raw} speed")
                            current["progress_note"] = " — ".join(note_parts)
                            current["message"] = (
                                "Cutting & downloading clip…"
                                if has_clip
                                else "Downloading video stream…"
                            )
                        elif size_bytes > 1024:
                            current["status"] = "downloading"
                            current["percent"] = max(float(current.get("percent") or 0.0), 8.0)
                            current["downloaded_bytes"] = size_bytes
                            current["total_bytes"] = None
                            current["progress_note"] = None
                            current["message"] = (
                                "Cutting & downloading clip…"
                                if has_clip
                                else "Downloading video stream…"
                            )
            watcher_stop.wait(0.25)

    watcher_thread = threading.Thread(target=_ffmpeg_progress_watcher, daemon=True)
    watcher_thread.start()

    def progress_hook(d: dict[str, Any]) -> None:
        with JOBS_LOCK:
            current = JOBS.get(job_id)
            if not current:
                raise yt_dlp.utils.DownloadCancelled("Cancelled")
            if current.get("cancelled"):
                raise yt_dlp.utils.DownloadCancelled("Cancelled by user")

            status = d.get("status")
            if status == "downloading":
                stream_state["http_hook_active"] = True
                total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                downloaded = d.get("downloaded_bytes") or 0
                pct = (downloaded / total * 100.0) if total > 0 else 0.0
                current["status"] = "downloading"
                current["percent"] = round(min(99.5, max(0.0, pct)), 1)
                current["downloaded_bytes"] = int(downloaded)
                current["total_bytes"] = int(total) if total else None
                current["speed"] = d.get("speed")
                current["eta"] = d.get("eta")
                current["progress_note"] = None
                if req.mode == "audio":
                    current["message"] = "Downloading audio stream…"
                elif req.mode == "subtitle":
                    current["message"] = "Fetching captions…"
                elif has_clip:
                    current["message"] = "Downloading selected clip…"
                elif stream_state["finished_count"] >= 1:
                    current["message"] = "Downloading audio track…"
                else:
                    current["message"] = "Downloading video stream…"
            elif status == "finished":
                stream_state["finished_count"] += 1
                current["status"] = "processing"
                current["percent"] = 99.0
                current["speed"] = None
                current["eta"] = 0
                if req.mode == "audio":
                    current["message"] = (
                        "Finalizing M4A audio…"
                        if req.audio_quality == "m4a" or not ffmpeg_ok
                        else "Converting audio to MP3…"
                    )
                elif req.mode == "subtitle":
                    current["message"] = "Preparing SRT file…"
                else:
                    current["message"] = "Merging video and audio…"

    def postprocessor_hook(d: dict[str, Any]) -> None:
        with JOBS_LOCK:
            current = JOBS.get(job_id)
            if not current:
                return
            if d.get("status") in ("started", "processing"):
                current["status"] = "processing"
                current["percent"] = 99.5
                if req.mode == "audio" and req.audio_quality != "m4a" and ffmpeg_ok:
                    current["message"] = "Encoding MP3…"
                elif req.embed_subs:
                    current["message"] = "Embedding subtitles…"
                else:
                    current["message"] = "Finalizing file…"

    def _make_opts(fast_youtube: bool) -> dict[str, Any]:
        opts = base_ydl_opts(fast_youtube=fast_youtube)
        opts.update({
            "format": _format_selector_for_request(req, ffmpeg_ok),
            "outtmpl": os.path.join(tmpdir, "%(title).100s.%(ext)s"),
            "progress_hooks": [progress_hook],
            "postprocessor_hooks": [postprocessor_hook],
            "windowsfilenames": True,
        })

        postprocessors: list[dict[str, Any]] = []

        if req.mode == "subtitle":
            safe_lang = req.sub_lang if (req.sub_lang and SAFE_LANG_RE.match(req.sub_lang)) else "en"
            opts.pop("format", None)
            opts["skip_download"] = True
            opts["ignore_no_formats_error"] = True
            opts["subtitleslangs"] = [safe_lang]
            opts["writesubtitles"] = not req.is_auto_sub
            opts["writeautomaticsub"] = req.is_auto_sub
            if ffmpeg_ok:
                postprocessors.append({"key": "FFmpegSubtitlesConvertor", "format": "srt"})
            else:
                opts["subtitlesformat"] = "srt/vtt/best"
        elif req.mode == "audio":
            if ffmpeg_ok and req.audio_quality in ("mp3-320", "mp3-192"):
                bitrate = "320" if req.audio_quality == "mp3-320" else "192"
                postprocessors.append({
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "mp3",
                    "preferredquality": bitrate,
                })
        else:
            if ffmpeg_ok:
                target_container = "webm" if req.container == "webm" else "mp4"
                opts["merge_output_format"] = target_container
            if req.embed_subs and req.sub_lang and SAFE_LANG_RE.match(req.sub_lang) and ffmpeg_ok:
                opts["writesubtitles"] = True
                opts["writeautomaticsub"] = req.is_auto_sub
                opts["subtitleslangs"] = [req.sub_lang]
                postprocessors.append({"key": "FFmpegEmbedSubtitle"})

        if has_clip and req.mode != "subtitle" and ffmpeg_ok:
            opts["download_ranges"] = yt_dlp.utils.download_range_func(None, [(req.clip_start, req.clip_end)])
            opts["force_keyframes_at_cuts"] = True

        if ffmpeg_ok and req.mode != "subtitle":
            stream_state["ffmpeg_enabled"] = True
            opts["external_downloader_args"] = {"ffmpeg_o": ["-progress", ffprog_path, "-nostats"]}

        if postprocessors:
            opts["postprocessors"] = postprocessors
        return opts

    try:
        cached_info = None if req.mode == "subtitle" else _cache_get_info(url)
        if not has_clip and cached_info and cached_info.get("duration"):
            stream_state["target_duration"] = float(cached_info["duration"])
        info = None
        if cached_info is not None:
            try:
                with yt_dlp.YoutubeDL(_make_opts(fast_youtube=True)) as ydl:
                    info = ydl.process_ie_result(cached_info, download=True)
            except yt_dlp.utils.DownloadCancelled:
                raise
            except Exception as cache_exc:
                msg = str(cache_exc).lower()
                if any(tok in msg for tok in ("403", "400", "410", "expired", "forbidden", "requested format")):
                    _cache_delete_info(url)
                    for stale in Path(tmpdir).iterdir():
                        if stale.is_file():
                            stale.unlink(missing_ok=True)
                    stream_state["finished_count"] = 0
                    stream_state["http_hook_active"] = False
                    stream_state["reset_token"] += 1
                    with JOBS_LOCK:
                        current = JOBS.get(job_id)
                        if current:
                            current["status"] = "starting"
                            current["percent"] = 0.0
                            current["progress_note"] = None
                            current["message"] = "Refreshing video link…"
                else:
                    raise

        if info is None:
            with yt_dlp.YoutubeDL(_make_opts(fast_youtube=False)) as ydl:
                info = ydl.extract_info(url, download=True)

        candidates = [
            p for p in Path(tmpdir).iterdir()
            if p.is_file()
            and not p.name.startswith(".framegrab_")
            and not p.name.endswith((".part", ".ytdl", ".temp"))
        ]
        if not candidates:
            raise RuntimeError(
                "No caption file was returned for that language."
                if req.mode == "subtitle"
                else "Download finished but no output file was created."
            )

        if req.mode == "subtitle":
            srt_files = [p for p in candidates if p.suffix.lower() == ".srt"]
            preferred = srt_files or [p for p in candidates if p.suffix.lower() in (".vtt", ".ass")]
            final_path = max(preferred or candidates, key=lambda p: p.stat().st_size)
        elif req.mode == "audio":
            target_exts = (".m4a", ".webm", ".opus", ".ogg") if (req.audio_quality == "m4a" or not ffmpeg_ok) else (".mp3",)
            preferred = [p for p in candidates if p.suffix.lower() in target_exts]
            final_path = max(preferred or candidates, key=lambda p: p.stat().st_size)
        else:
            target_exts = (".webm",) if req.container == "webm" else (".mp4", ".mkv", ".webm")
            preferred = [p for p in candidates if p.suffix.lower() in target_exts]
            final_path = max(preferred or candidates, key=lambda p: p.stat().st_size)

        raw_title = (info or {}).get("title") or final_path.stem
        safe_base = sanitize_filename(raw_title, "video")
        ext = final_path.suffix.lstrip(".").lower() or "mp4"

        clip_suffix = ""
        if has_clip and req.mode != "subtitle":
            clip_suffix = f" {_format_time_tag(req.clip_start)}-{_format_time_tag(req.clip_end)}"

        if req.mode == "subtitle":
            lang_tag = (req.sub_lang or "sub").lower()
            display_name = f"{safe_base} ({lang_tag}).{ext}"
        elif req.mode == "audio":
            label_tag = "m4a" if (req.audio_quality == "m4a" or not ffmpeg_ok) else req.audio_quality
            display_name = f"{safe_base}{clip_suffix} ({label_tag}).{ext}"
        elif req.short_side:
            display_name = f"{safe_base}{clip_suffix} ({req.short_side}p).{ext}"
        else:
            display_name = f"{safe_base}{clip_suffix}.{ext}"

        with JOBS_LOCK:
            current = JOBS.get(job_id)
            if current:
                current["status"] = "ready"
                current["percent"] = 100.0
                current["filepath"] = str(final_path)
                current["filename"] = display_name
                current["ascii_filename"] = ascii_fallback_filename(display_name.rsplit(".", 1)[0], ext)
                current["filesize"] = final_path.stat().st_size
                current["ext"] = ext
                current["message"] = "Ready to save"
    except yt_dlp.utils.DownloadCancelled:
        _cleanup_job_files(job_id)
    except Exception as exc:
        with JOBS_LOCK:
            current = JOBS.get(job_id)
            if current:
                current["status"] = "error"
                current["error"] = clean_ytdlp_error(exc)
                current["message"] = current["error"]
    finally:
        watcher_stop.set()
        watcher_thread.join(timeout=1.0)


# ---------------------------------------------------------------------------
# API endpoints
# ---------------------------------------------------------------------------


@app.get("/api/health")
async def health() -> dict[str, Any]:
    with INFO_CACHE_LOCK:
        cache_count = len(INFO_CACHE)
    return {
        "ok": True,
        "version": "2.0.0",
        "ytdlp_version": yt_dlp.version.__version__,
        "ffmpeg_available": has_ffmpeg(),
        "node_available": shutil.which("node") is not None,
        "cookies_configured": COOKIES_FILE.is_file(),
        "cookies_path": str(COOKIES_FILE),
        "cache_entries": cache_count,
    }


@app.post("/api/info")
async def get_info(payload: InfoRequest) -> dict[str, Any]:
    url = validate_public_url(payload.url)
    ffmpeg_ok = has_ffmpeg()
    try:
        info = await asyncio.wait_for(asyncio.to_thread(_extract_info_sync, url, payload.refresh), timeout=45.0)
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Fetching video details took too long. Try again.")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=422, detail=clean_ytdlp_error(exc))

    qualities, is_vertical = build_quality_options(info, ffmpeg_ok)
    subtitles = _extract_subtitles_list(info)

    thumbnail = info.get("thumbnail")
    if not thumbnail:
        thumbs = info.get("thumbnails") or []
        if thumbs:
            thumbnail = thumbs[-1].get("url")

    proxy_thumb = None
    thumb_dl = None
    if thumbnail and thumbnail.startswith(("http://", "https://")):
        encoded_thumb = urllib.parse.quote(thumbnail, safe="")
        safe_title = urllib.parse.quote(sanitize_filename(info.get("title") or "thumbnail", "thumbnail"), safe="")
        proxy_thumb = f"/api/thumb?url={encoded_thumb}"
        thumb_dl = f"/api/thumb?url={encoded_thumb}&download=1&name={safe_title}"

    raw_date = info.get("upload_date")
    upload_date = None
    if isinstance(raw_date, str) and len(raw_date) == 8 and raw_date.isdigit():
        upload_date = f"{raw_date[:4]}-{raw_date[4:6]}-{raw_date[6:]}"

    webpage_url = info.get("webpage_url") or url
    platform = detect_platform(info.get("extractor_key") or info.get("extractor"), webpage_url)

    return {
        "url": webpage_url,
        "id": info.get("id"),
        "title": (info.get("title") or "Untitled video").strip(),
        "uploader": info.get("uploader") or info.get("channel") or info.get("creator") or "",
        "platform": platform,
        "duration": info.get("duration"),
        "view_count": info.get("view_count"),
        "upload_date": upload_date,
        "thumbnail": proxy_thumb,
        "thumbnail_download": thumb_dl,
        "is_vertical": is_vertical,
        "ffmpeg_available": ffmpeg_ok,
        "qualities": qualities,
        "subtitles": subtitles,
    }


@app.get("/api/thumb")
async def proxy_thumbnail(
    url: str = Query(..., min_length=8, max_length=2048),
    download: int = Query(0, ge=0, le=1),
    name: str = Query("thumbnail", max_length=120),
) -> Response:
    current_url = validate_public_url(url)
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/132.0.0.0 Safari/537.36"
        ),
        "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    }

    async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
        for _ in range(MAX_REDIRECTS + 1):
            try:
                async with client.stream("GET", current_url, headers=headers) as resp:
                    if resp.status_code in (301, 302, 303, 307, 308):
                        loc = resp.headers.get("location")
                        if not loc:
                            raise HTTPException(status_code=404, detail="Thumbnail unavailable.")
                        current_url = validate_public_url(urllib.parse.urljoin(current_url, loc))
                        continue
                    if resp.status_code != 200:
                        raise HTTPException(status_code=404, detail="Thumbnail unavailable.")
                    ctype = resp.headers.get("content-type", "").split(";")[0].strip().lower()
                    if not ctype.startswith("image/"):
                        raise HTTPException(status_code=400, detail="Remote URL did not return an image.")

                    chunks: list[bytes] = []
                    total = 0
                    async for chunk in resp.aiter_bytes(chunk_size=65536):
                        total += len(chunk)
                        if total > MAX_THUMB_BYTES:
                            raise HTTPException(status_code=413, detail="Thumbnail too large.")
                        chunks.append(chunk)

                    resp_headers = {"Cache-Control": "public, max-age=1800"}
                    if download:
                        ext = "webp" if "webp" in ctype else "png" if "png" in ctype else "jpg"
                        safe_base = sanitize_filename(name, "thumbnail")
                        ascii_name = ascii_fallback_filename(f"{safe_base}-cover", ext)
                        encoded = urllib.parse.quote(f"{safe_base}-cover.{ext}", safe="")
                        resp_headers["Content-Disposition"] = f'attachment; filename="{ascii_name}"; filename*=UTF-8\'\'{encoded}'
                    return Response(content=b"".join(chunks), media_type=ctype, headers=resp_headers)
            except HTTPException:
                raise
            except Exception:
                raise HTTPException(status_code=502, detail="Could not load thumbnail.")

    raise HTTPException(status_code=404, detail="Thumbnail redirect limit exceeded.")


@app.post("/api/download")
async def start_download(payload: DownloadRequest) -> dict[str, Any]:
    url = validate_public_url(payload.url)
    if (payload.clip_start is not None) != (payload.clip_end is not None):
        raise HTTPException(status_code=400, detail="Set both a start time and an end time to trim a clip.")
    if payload.clip_start is not None and payload.clip_end is not None and payload.clip_end <= payload.clip_start:
        raise HTTPException(status_code=400, detail="Clip end time must be after the start time.")
    if payload.mode == "subtitle" and not (payload.sub_lang and SAFE_LANG_RE.match(payload.sub_lang)):
        raise HTTPException(status_code=400, detail="Choose a valid subtitle language.")

    job_id = uuid.uuid4().hex
    with JOBS_LOCK:
        JOBS[job_id] = {
            "id": job_id,
            "status": "queued",
            "percent": 0.0,
            "downloaded_bytes": 0,
            "total_bytes": None,
            "speed": None,
            "eta": None,
            "progress_note": None,
            "message": "Preparing download…",
            "error": None,
            "filename": None,
            "filesize": None,
            "quality_label": payload.quality_label,
            "created_at": time.time(),
            "downloaded_at": None,
            "cancelled": False,
        }

    thread = threading.Thread(target=_run_download_job, args=(job_id, url, payload), daemon=True)
    thread.start()
    return {"job_id": job_id}


@app.get("/api/progress/{job_id}")
async def job_progress(job_id: str) -> JSONResponse:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Download session expired.")
        snapshot = {
            "id": job["id"],
            "status": job["status"],
            "percent": job["percent"],
            "downloaded_bytes": job["downloaded_bytes"],
            "total_bytes": job["total_bytes"],
            "speed": job["speed"],
            "eta": job["eta"],
            "progress_note": job.get("progress_note"),
            "message": job["message"],
            "error": job["error"],
            "filename": job["filename"],
            "filesize": job["filesize"],
            "ext": job.get("ext"),
        }
    return JSONResponse(snapshot)


@app.get("/api/file/{job_id}")
async def download_file(job_id: str) -> FileResponse:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job or job.get("status") != "ready" or not job.get("filepath"):
            raise HTTPException(status_code=404, detail="File is not ready or has expired.")
        filepath = job["filepath"]
        filename = job["filename"] or "video.mp4"
        ascii_name = job["ascii_filename"] or "video.mp4"
        ext = job.get("ext", "mp4")
        job["downloaded_at"] = time.time()

    if not os.path.isfile(filepath):
        raise HTTPException(status_code=404, detail="File has already been cleaned up.")

    encoded = urllib.parse.quote(filename, safe="")
    media_map = {
        "mp3": "audio/mpeg",
        "m4a": "audio/mp4",
        "mp4": "video/mp4",
        "webm": "video/webm",
        "srt": "application/x-subrip; charset=utf-8",
        "vtt": "text/vtt; charset=utf-8",
    }
    media_type = media_map.get(ext, "application/octet-stream")
    return FileResponse(
        path=filepath,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{ascii_name}"; filename*=UTF-8\'\'{encoded}',
            "Cache-Control": "no-store",
        },
    )


@app.post("/api/zip")
async def create_batch_zip(payload: ZipRequest) -> Response:
    files: list[tuple[str, str]] = []
    seen_names: set[str] = set()
    with JOBS_LOCK:
        for jid in payload.job_ids:
            job = JOBS.get(jid)
            if not job or job.get("status") != "ready" or not job.get("filepath"):
                continue
            fp = job["filepath"]
            if not os.path.isfile(fp):
                continue
            name = job.get("filename") or f"{jid}.mp4"
            unique = name
            counter = 2
            while unique in seen_names:
                stem, dot, ext = name.rpartition(".")
                unique = f"{stem} ({counter}){dot}{ext}" if dot else f"{name} ({counter})"
                counter += 1
            seen_names.add(unique)
            files.append((fp, unique))
            job["downloaded_at"] = time.time()

    if not files:
        raise HTTPException(status_code=404, detail="No completed files are available to bundle.")

    tmp_zip = tempfile.NamedTemporaryFile(prefix="framegrab_batch_", suffix=".zip", delete=False)
    tmp_zip_path = tmp_zip.name
    tmp_zip.close()

    def _build_zip() -> None:
        with zipfile.ZipFile(tmp_zip_path, mode="w", compression=zipfile.ZIP_STORED) as zf:
            for fp, arcname in files:
                zf.write(fp, arcname=arcname)

    await asyncio.to_thread(_build_zip)

    # Register as a normal expiring job so /api/file handles cleanup cleanly
    zip_job_id = uuid.uuid4().hex
    tmpdir = tempfile.mkdtemp(prefix="framegrab_zip_")
    dest = os.path.join(tmpdir, "framegrab-batch.zip")
    shutil.move(tmp_zip_path, dest)
    with JOBS_LOCK:
        JOBS[zip_job_id] = {
            "id": zip_job_id,
            "status": "ready",
            "percent": 100.0,
            "downloaded_bytes": os.path.getsize(dest),
            "total_bytes": os.path.getsize(dest),
            "speed": None,
            "eta": 0,
            "message": "Ready to save",
            "error": None,
            "tmpdir": tmpdir,
            "filepath": dest,
            "filename": f"framegrab-batch ({len(files)} files).zip",
            "ascii_filename": "framegrab-batch.zip",
            "filesize": os.path.getsize(dest),
            "ext": "zip",
            "created_at": time.time(),
            "downloaded_at": None,
            "cancelled": False,
        }
    return JSONResponse({"job_id": zip_job_id, "count": len(files), "download_url": f"/api/file/{zip_job_id}"})


@app.delete("/api/jobs/{job_id}")
async def cancel_job(job_id: str) -> dict[str, Any]:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            return {"ok": True}
        job["cancelled"] = True
        status = job.get("status")
    if status in ("ready", "error", "queued"):
        _cleanup_job_files(job_id)
    return {"ok": True}


if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="static")
