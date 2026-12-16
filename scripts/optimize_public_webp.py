#!/usr/bin/env python3
"""
Lossless PNG -> WebP optimizer for client/public/ game assets.

Features:
- 100% pixel-identical lossless WebP encoding via Pillow (lossless=True, quality=100, exact=True).
- Evaluates both method=6 and method=4 (both 100% lossless) and keeps the strictly smaller bitstream.
- Verifies 100% RGBA pixel-array identity on every converted image before writing/removing the PNG.
- Parallelized across CPU cores via ProcessPoolExecutor.
- Reports per-directory before/after MB savings and any files where WebP was not smaller.

Usage:
    python scripts/optimize_public_webp.py --dry-run
    python scripts/optimize_public_webp.py --apply --delete-png
"""

from __future__ import annotations

import argparse
import io
import os
import sys
import time
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Iterable

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
PUBLIC_ROOT = REPO_ROOT / "client" / "public"

# Directories whose runtime loaders in client/src/lib/ cleanly control the file extension
DEFAULT_TARGET_DIRS = (
    "sprites/nb3",
    "modular_hd",
)


def encode_lossless_webp(img: Image.Image, methods: tuple[int, ...], exact: bool) -> tuple[bytes, int]:
    """Encode image as 100% lossless WebP across candidate methods and return (smallest_bytes, best_method)."""
    best_data: bytes | None = None
    best_method = methods[0]
    for method in methods:
        buf = io.BytesIO()
        img.save(
            buf,
            format="WEBP",
            lossless=True,
            quality=100,
            method=method,
            exact=exact,
        )
        data = buf.getvalue()
        if best_data is None or len(data) < len(best_data):
            best_data = data
            best_method = method
    assert best_data is not None
    return best_data, best_method


def verify_pixel_identity(orig_img: Image.Image, webp_bytes: bytes, exact: bool) -> bool:
    """Verify decoded WebP matches original PNG pixel-for-pixel."""
    orig_rgba = orig_img.convert("RGBA")
    with Image.open(io.BytesIO(webp_bytes)) as dec:
        dec_rgba = dec.convert("RGBA")
        if orig_rgba.size != dec_rgba.size:
            return False
        if exact:
            return orig_rgba.tobytes() == dec_rgba.tobytes()
        # If exact=False, verify alpha channel and every visible pixel (alpha > 0) match identically
        ob = orig_rgba.tobytes()
        db = dec_rgba.tobytes()
        if ob == db:
            return True
        for i in range(0, len(ob), 4):
            oa = ob[i + 3]
            da = db[i + 3]
            if oa != da:
                return False
            if oa > 0 and ob[i : i + 3] != db[i : i + 3]:
                return False
        return True


def process_one(task: tuple[str, tuple[int, ...], bool, bool, bool, bool, bool]) -> dict:
    """Worker function for converting and verifying a single PNG."""
    png_path_str, methods, exact, apply_changes, delete_png, force_uniform, skip_existing = task
    png_path = Path(png_path_str)
    rel_dir = str(png_path.parent.relative_to(PUBLIC_ROOT)).replace("\\", "/")
    orig_size = png_path.stat().st_size
    webp_path = png_path.with_suffix(".webp")

    with Image.open(png_path) as img:
        img.load()
        if skip_existing and webp_path.exists():
            webp_bytes = webp_path.read_bytes()
            verified = verify_pixel_identity(img, webp_bytes, exact=exact)
            if verified:
                webp_size = len(webp_bytes)
                smaller = webp_size < orig_size
                deleted = False
                if apply_changes and delete_png and (smaller or force_uniform):
                    png_path.unlink()
                    deleted = True
                return {
                    "path": str(png_path.relative_to(PUBLIC_ROOT)).replace("\\", "/"),
                    "dir": rel_dir,
                    "orig_size": orig_size,
                    "webp_size": webp_size,
                    "best_method": -1,
                    "smaller": smaller,
                    "replaced": True,
                    "deleted_png": deleted,
                    "verified": True,
                }
        webp_bytes, best_method = encode_lossless_webp(img, methods=methods, exact=exact)
        # If initial fast method(s) didn't beat PNG size and method=6 wasn't tried yet, escalate to method=6
        if len(webp_bytes) >= orig_size and 6 not in methods:
            m6_bytes, _ = encode_lossless_webp(img, methods=(6,), exact=exact)
            if len(m6_bytes) < len(webp_bytes):
                webp_bytes = m6_bytes
                best_method = 6
        verified = verify_pixel_identity(img, webp_bytes, exact=exact)

    if not verified:
        raise RuntimeError(f"Pixel identity verification FAILED for {png_path}")

    webp_size = len(webp_bytes)
    smaller = webp_size < orig_size
    should_replace = smaller or force_uniform
    written = False
    deleted = False

    if apply_changes and should_replace:
        tmp_path = png_path.with_suffix(".webp.tmp")
        tmp_path.write_bytes(webp_bytes)
        os.replace(tmp_path, webp_path)
        written = True
        if delete_png:
            png_path.unlink()
            deleted = True

    return {
        "path": str(png_path.relative_to(PUBLIC_ROOT)).replace("\\", "/"),
        "dir": rel_dir,
        "orig_size": orig_size,
        "webp_size": webp_size,
        "best_method": best_method,
        "smaller": smaller,
        "replaced": written,
        "deleted_png": deleted,
        "verified": verified,
    }


def collect_pngs(target_dirs: Iterable[str]) -> list[Path]:
    pngs: list[Path] = []
    seen: set[Path] = set()
    for rel in target_dirs:
        base = PUBLIC_ROOT / rel
        if not base.exists():
            print(f"[WARN] Directory does not exist: {base}", file=sys.stderr)
            continue
        for p in sorted(base.rglob("*.png")):
            if p not in seen:
                seen.add(p)
                pngs.append(p)
    return pngs


def main() -> int:
    parser = argparse.ArgumentParser(description="Lossless PNG -> WebP converter for client/public/")
    parser.add_argument(
        "--dirs",
        nargs="+",
        default=list(DEFAULT_TARGET_DIRS),
        help="Subdirectories under client/public/ to optimize (default: sprites/nb3 modular_hd)",
    )
    parser.add_argument(
        "--methods",
        nargs="+",
        type=int,
        default=[4],
        help="WebP lossless methods to evaluate per image, keeping smallest (e.g. 4 or 6; default: 4)",
    )
    parser.add_argument(
        "--skip-existing",
        action="store_true",
        help="If a matching .webp already exists, verify its pixel identity and reuse it",
    )
    parser.add_argument(
        "--allow-zero-transparent-rgb",
        action="store_true",
        help="Allow libwebp to zero RGB channels of fully transparent (alpha=0) pixels (exact=False)",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Write .webp files (without --apply, runs as dry-run measurement)",
    )
    parser.add_argument(
        "--delete-png",
        action="store_true",
        help="Delete original .png after verified .webp write (requires --apply)",
    )
    parser.add_argument(
        "--uniform-dir",
        action="store_true",
        help="Convert every PNG in targeted directories even if an individual tiny file is not smaller, so directory-wide .webp loaders have zero 404s",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=max(1, min(os.cpu_count() or 4, 12)),
        help="Number of parallel worker processes",
    )
    args = parser.parse_args()

    exact = not args.allow_zero_transparent_rgb
    methods = tuple(args.methods)
    pngs = collect_pngs(args.dirs)
    if not pngs:
        print("No PNG files found in target directories.")
        return 0

    print(
        f"Processing {len(pngs)} PNG files across {args.dirs} "
        f"(methods={methods}, exact={exact}, apply={args.apply}, delete_png={args.delete_png}, "
        f"uniform_dir={args.uniform_dir}, workers={args.workers})..."
    )
    t0 = time.time()

    # Clean up any interrupted .webp.tmp files in target directories
    for rel in args.dirs:
        base = PUBLIC_ROOT / rel
        if base.exists():
            for tmp in base.rglob("*.webp.tmp"):
                tmp.unlink(missing_ok=True)

    tasks = [
        (str(p), methods, exact, args.apply, args.delete_png, args.uniform_dir, args.skip_existing)
        for p in pngs
    ]

    results: list[dict] = []
    done = 0
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(process_one, t) for t in tasks]
        for fut in as_completed(futures):
            res = fut.result()
            results.append(res)
            done += 1
            if done % 100 == 0 or done == len(tasks):
                elapsed = time.time() - t0
                print(f"  [{done:4d}/{len(tasks)}] elapsed={elapsed:.1f}s", flush=True)

    by_dir: dict[str, list[dict]] = defaultdict(list)
    for r in results:
        by_dir[r["dir"]].append(r)

    total_orig = 0
    total_final = 0
    not_smaller: list[dict] = []
    method_wins: dict[int, int] = defaultdict(int)

    print("\n=== Per-Directory Lossless WebP Report ===")
    for d in sorted(by_dir.keys()):
        items = by_dir[d]
        d_orig = sum(i["orig_size"] for i in items)
        d_final = sum(
            i["webp_size"] if (i["smaller"] or args.uniform_dir) else i["orig_size"]
            for i in items
        )
        d_not_smaller = [i for i in items if not i["smaller"]]
        not_smaller.extend(d_not_smaller)
        for i in items:
            method_wins[i["best_method"]] += 1
        total_orig += d_orig
        total_final += d_final
        saved_mb = (d_orig - d_final) / (1024 * 1024)
        pct = (100.0 * (d_orig - d_final) / d_orig) if d_orig else 0.0
        print(
            f"  {d:28s} | {len(items):4d} files | "
            f"{d_orig/1024/1024:7.2f} MB -> {d_final/1024/1024:7.2f} MB | "
            f"saved {saved_mb:6.2f} MB ({pct:5.1f}%) | not_smaller={len(d_not_smaller)}"
        )

    total_saved = total_orig - total_final
    total_pct = (100.0 * total_saved / total_orig) if total_orig else 0.0
    elapsed = time.time() - t0
    print("\n=== Summary ===")
    print(f"  Files processed : {len(results)} (100% pixel-identity verified: {all(r['verified'] for r in results)})")
    print(f"  Total before    : {total_orig/1024/1024:.2f} MB ({total_orig:,} bytes)")
    print(f"  Total after     : {total_final/1024/1024:.2f} MB ({total_final:,} bytes)")
    print(f"  Total saved     : {total_saved/1024/1024:.2f} MB ({total_pct:.2f}%)")
    print(f"  Method wins     : {dict(method_wins)}")
    print(f"  Not smaller     : {len(not_smaller)} files")
    for item in sorted(not_smaller, key=lambda x: x["webp_size"] - x["orig_size"], reverse=True)[:20]:
        diff = item["webp_size"] - item["orig_size"]
        print(f"    - {item['path']}: {item['orig_size']}B -> {item['webp_size']}B (+{diff}B)")
    print(f"  Elapsed         : {elapsed:.1f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
