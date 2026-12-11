#!/usr/bin/env python3
"""
Download, loudness-normalize (-16 LUFS), fade-in/out, and compress (80kbps stereo MP3)
all 18 studio-recorded CC BY 4.0 Kevin MacLeod (Incompetech) soundtracks bundled into
`client/public/music/` for 《东东的小屋》.

Usage:
    python scripts/fetch-studio-music.py [--force] [--proxy http://127.0.0.1:7890]
"""

from __future__ import annotations

import argparse
import concurrent.futures
import os
import re
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Dict, List, Tuple

import imageio_ffmpeg

BASE_URL = "https://incompetech.com/music/royalty-free/mp3-royaltyfree/"
DEFAULT_PROXY = "http://127.0.0.1:7890"
MAX_DURATION_SEC = 180.0
FADE_IN_SEC = 1.2
FADE_OUT_SEC = 3.5

# 23 curated studio tracks: (output_filename, remote_incompetech_filename, scene_label)
TRACKS: List[Tuple[str, str, str]] = [
    ("yard.mp3", "Porch Swing Days - slower.mp3", "小屋庭院 · Warm Acoustic Folk"),
    ("living.mp3", "Gymnopedie No 1.mp3", "一楼客厅 · Serene Studio Piano"),
    ("loft.mp3", "Bossa Antigua.mp3", "二楼阁楼 · Smooth Bossa / Lo-Fi Jazz"),
    ("sunroom.mp3", "Midsummer Sky.mp3", "玻璃花房 · Ethereal Observatory Harp & Strings"),
    ("arcade.mp3", "Pixelland.mp3", "像素游艺厅 · Upbeat Retro 8-Bit Arcade"),
    ("pond.mp3", "Calmant.mp3", "绒溪鱼塘 · Peaceful Rippling Piano"),
    ("farm.mp3", "Friendly Day.mp3", "风车农场 · Cheerful Pastoral Acoustic Folk"),
    ("station.mp3", "Parisian.mp3", "森林车站 · Authentic French Accordion Waltz"),
    ("seaside.mp3", "Beachfront Celebration.mp3", "潮汐灯塔海滨镇 · Sun-Drenched Island Guitar"),
    ("hotspring.mp3", "Ishikari Lore.mp3", "樱花温泉 · Japanese Shakuhachi / Koto Zen"),
    ("market.mp3", "Night on the Docks - Sax.mp3", "福瑞夜市 · Warm Lantern-Lit Night Jazz Sax"),
    ("train.mp3", "Ghost Processional.mp3", "K404异常列车 · Creeping Rule-Horror Suspense"),
    ("dorm.mp3", "Nerves.mp3", "躺平发育宿舍 · Tense Survival Suspense"),
    ("cabin_candy.mp3", "Dance Of The Sugar Plum Fairies.mp3", "甜心糖果屋8件套 · Fairytale Celesta Confectionery"),
    ("cabin_space.mp3", "Floating Cities.mp3", "宇宙空间站8件套 · Dreamy Cosmic Space Ambience"),
    ("cabin_magic.mp3", "Fairytale Waltz.mp3", "秘境魔法塔8件套 · Enchanting Arcane Harp & Celesta"),
    ("cabin_sakura.mp3", "Eastern Thought.mp3", "和风樱花茶室8件套 · Serene Japanese Koto & Bamboo Flute"),
    ("cabin_cyber.mp3", "Neon Laser Horizon.mp3", "赛博霓虹电竞房8件套 · Stylish Neon Synthwave Lounge"),
    ("dungeon_explore.mp3", "Deep Haze.mp3", "地牢离线兜底 · Explore"),
    ("dungeon_combat.mp3", "Movement Proposition.mp3", "地牢离线兜底 · Combat"),
    ("dungeon_reward.mp3", "Master of the Feast.mp3", "地牢离线兜底 · Reward / Treasure"),
    ("dungeon_special.mp3", "Enchanted Valley.mp3", "地牢离线兜底 · Special Room"),
    ("dungeon_boss.mp3", "Volatile Reaction.mp3", "地牢离线兜底 · Boss Fight"),
]


def probe_duration_sec(ffmpeg_exe: str, audio_path: Path) -> float:
    """Parse exact duration in seconds from `ffmpeg -i` stderr output."""
    proc = subprocess.run(
        [ffmpeg_exe, "-hide_banner", "-i", str(audio_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr)
    if not match:
        return MAX_DURATION_SEC
    hours = int(match.group(1))
    minutes = int(match.group(2))
    seconds = float(match.group(3))
    return hours * 3600.0 + minutes * 60.0 + seconds


def download_file(url: str, dest: Path, proxy: str | None, retries: int = 3) -> None:
    handlers = []
    if proxy:
        handlers.append(urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
    opener = urllib.request.build_opener(*handlers)
    opener.addheaders = [
        ("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) DongdongCabinAudioFetcher/1.0")
    ]
    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            with opener.open(url, timeout=45) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"HTTP {resp.status} for {url}")
                data = resp.read()
                if len(data) < 32_768:
                    raise RuntimeError(f"Suspiciously small payload ({len(data)} bytes) for {url}")
                dest.write_bytes(data)
                return
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            if attempt < retries:
                continue
    raise RuntimeError(f"Failed downloading {url}: {last_err}")


def process_track(
    item: Tuple[str, str, str],
    out_dir: Path,
    ffmpeg_exe: str,
    proxy: str | None,
    force: bool,
) -> Dict[str, object]:
    out_name, remote_name, label = item
    out_path = out_dir / out_name

    if out_path.exists() and not force and out_path.stat().st_size > 40_000:
        dur = probe_duration_sec(ffmpeg_exe, out_path)
        return {
            "file": out_name,
            "remote": remote_name,
            "label": label,
            "status": "skipped",
            "duration": dur,
            "size_bytes": out_path.stat().st_size,
        }

    url = BASE_URL + urllib.parse.quote(remote_name)
    out_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".tmp_dd_music_", dir=str(out_dir)) as tmp_dir:
        raw_path = Path(tmp_dir) / "raw.mp3"
        encoded_path = Path(tmp_dir) / "out.mp3"

        download_file(url, raw_path, proxy=proxy)
        raw_dur = probe_duration_sec(ffmpeg_exe, raw_path)
        effective_dur = min(raw_dur, MAX_DURATION_SEC)
        fade_out_start = max(FADE_IN_SEC + 0.5, effective_dur - FADE_OUT_SEC)
        fade_out_dur = min(FADE_OUT_SEC, max(0.5, effective_dur - fade_out_start))

        af_chain = (
            f"loudnorm=I=-16:TP=-1.5:LRA=11,"
            f"afade=t=in:st=0:d={FADE_IN_SEC:.2f},"
            f"afade=t=out:st={fade_out_start:.2f}:d={fade_out_dur:.2f}"
        )

        cmd = [
            ffmpeg_exe,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(raw_path),
            "-vn",
            "-t",
            f"{effective_dur:.2f}",
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "80k",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-af",
            af_chain,
            str(encoded_path),
        ]
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if res.returncode != 0 or not encoded_path.exists() or encoded_path.stat().st_size < 20_000:
            raise RuntimeError(f"ffmpeg failed for {out_name} ({remote_name}): {res.stderr}")

        out_dir.mkdir(parents=True, exist_ok=True)
        os.replace(encoded_path, out_path)
        final_dur = probe_duration_sec(ffmpeg_exe, out_path)
        return {
            "file": out_name,
            "remote": remote_name,
            "label": label,
            "status": "downloaded",
            "duration": final_dur,
            "size_bytes": out_path.stat().st_size,
        }


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch & normalize 18 studio MP3s for Dongdong Cabin")
    parser.add_argument("--force", action="store_true", help="Re-download and re-encode existing MP3 files")
    parser.add_argument(
        "--proxy",
        default=os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY") or DEFAULT_PROXY,
        help=f"HTTP/HTTPS proxy URL (default: {DEFAULT_PROXY}; pass '' to disable)",
    )
    parser.add_argument("--workers", type=int, default=4, help="Parallel download/encode workers")
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    out_dir = repo_root / "client" / "public" / "music"
    out_dir.mkdir(parents=True, exist_ok=True)
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    proxy = args.proxy.strip() or None

    print(f"[fetch-studio-music] Output dir : {out_dir}")
    print(f"[fetch-studio-music] FFmpeg     : {ffmpeg_exe}")
    print(f"[fetch-studio-music] Proxy      : {proxy or '(direct)'}")
    print(f"[fetch-studio-music] Tracks     : {len(TRACKS)}")

    results: List[Dict[str, object]] = []
    errors: List[str] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        future_map = {
            pool.submit(process_track, item, out_dir, ffmpeg_exe, proxy, args.force): item
            for item in TRACKS
        }
        for fut in concurrent.futures.as_completed(future_map):
            item = future_map[fut]
            try:
                info = fut.result()
                results.append(info)
                mb = int(info["size_bytes"]) / (1024 * 1024)
                print(
                    f"  [OK] {info['file']:<22} {info['duration']:>6.1f}s  {mb:>5.2f} MB  "
                    f"({info['status']}) <- {info['remote']}"
                )
            except Exception as exc:  # noqa: BLE001
                msg = f"  [ERR] {item[0]} <- {item[1]}: {exc}"
                print(msg, file=sys.stderr)
                errors.append(msg)

    if errors:
        print(f"\n[fetch-studio-music] FAILED with {len(errors)} error(s).", file=sys.stderr)
        return 1

    total_bytes = sum(int(r["size_bytes"]) for r in results)
    total_mb = total_bytes / (1024 * 1024)
    print(f"\n[fetch-studio-music] SUCCESS: {len(results)}/{len(TRACKS)} MP3 files ready ({total_mb:.2f} MB total).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
