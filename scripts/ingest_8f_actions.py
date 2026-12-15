r"""
One-Command True 8-Frame Action Ingestor for 《东东的小屋》!

Usage:
  python scripts/ingest_8f_actions.py <char_id>
  python scripts/ingest_8f_actions.py --all

Reads from:
  d:\Gemini\work\personal\assets_inbox\<char_id>\actions_8f\
    act8_<outfit>_<action>.{png,jpg,jpeg,webp}

  Supported <action> keys:
    sit_idle | drink_tea | crouch_pet | wave_greet | interact_use | cheer_joy | dance_loop | sleep_breathe

Outputs:
  1. Native 2048x256 (8 x 256x256) horizontal RGBA strips into:
       client\public\sprites\nb3\actions_8f\<char_id>_<outfit>_<action>.png
  2. Auto-updates client\src\lib\nb3Actions8fManifest.ts (ZERO 404s guaranteed!)
  3. Saves 8fps animated GIF previews + alignment QA sheet into:
       assets_inbox\<char_id>\actions_8f\_qa\
"""

import os
import re
import sys
import glob
import datetime
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = r"d:\Gemini\work\personal"
INBOX_ROOT = os.path.join(ROOT, "assets_inbox")
NB3_DIR = os.path.join(ROOT, "client", "public", "sprites", "nb3")
OUT_8F_DIR = os.path.join(NB3_DIR, "actions_8f")
MANIFEST_TS = os.path.join(ROOT, "client", "src", "lib", "nb3Actions8fManifest.ts")
SCRATCH = r"C:\Users\wyd05\.gemini\antigravity\brain\751955d2-b98d-4a04-8e07-3c96421c6b49\scratch"

os.makedirs(OUT_8F_DIR, exist_ok=True)
sys.path.insert(0, os.path.join(ROOT, "scripts"))
if os.path.isdir(SCRATCH):
    sys.path.insert(0, SCRATCH)

import ingest_gpt_character as igc
import v5_walk_pipeline as v5

VALID_ACTIONS = {
    "sit_idle",
    "drink_tea",
    "crouch_pet",
    "wave_greet",
    "interact_use",
    "cheer_joy",
    "dance_loop",
    "sleep_breathe",
}
# Actions intentionally kept as crisp classic single-frame poses (never shipped as 8-frame strips)
DISABLED_8F_ACTIONS = {"wave_greet"}
VALID_OUTFITS = {"none", "hoodie", "overalls", "cloak", "plaid", "sweater", "cyber"}
CELL = 256


def extract_8f_strip_256(src_path: str, stand_foot: int, action_name: str) -> list[np.ndarray]:
    """Extract 4x2 (2048x1024) 8-frame sheet into 8 crisp 256x256 RGBA frames preserving motion arcs."""
    raw = np.array(Image.open(src_path).convert("RGBA"))
    mode = igc.detect_bg_mode(raw)
    cut = igc.remove_bg_clean(raw, keep_largest_only=False, bg_mode=mode)
    H, W = cut.shape[:2]
    cw, ch = W / 4.0, H / 2.0

    frames = []
    for r in range(2):
        for c in range(4):
            cell = cut[int(round(r * ch)):int(round((r + 1) * ch)), int(round(c * cw)):int(round((c + 1) * cw))].copy()
            fg = cell[..., 3] > 128
            lbl, n = ndimage.label(fg)
            if n > 1:
                sizes = ndimage.sum(fg, lbl, range(1, n + 1))
                mid = int(np.argmax(sizes)) + 1
                keep = (lbl == mid)
                for idx, sz in enumerate(sizes, 1):
                    if sz >= 32 and sz >= sizes[mid - 1] * 0.008:
                        keep |= (lbl == idx)
                cell[..., 3] = np.where(keep, 255, 0).astype(np.uint8)
            # Zero out RGB on fully transparent pixels before resize so zero magenta bleeds into edges
            cell[cell[..., 3] == 0, :3] = 0
            fr = np.array(Image.fromarray(cell, "RGBA").resize((CELL, CELL), Image.Resampling.LANCZOS))
            fr[..., 3] = np.where(fr[..., 3] >= 118, 255, 0).astype(np.uint8)
            fr[fr[..., 3] == 0, :3] = 0
            # Clean any 1px edge fringe after resize
            fg2 = fr[..., 3] > 128
            edge = fg2 & (~ndimage.binary_erosion(fg2, iterations=1))
            if mode == "magenta":
                m_sp = (
                    edge
                    & (fr[..., 0].astype(int) > 90)
                    & (fr[..., 2].astype(int) > 90)
                    & ((np.minimum(fr[..., 0].astype(int), fr[..., 2].astype(int)) - fr[..., 1].astype(int)) > 12)
                )
                if m_sp.any():
                    fr[m_sp, 0] = np.minimum(fr[m_sp, 0], fr[m_sp, 1] + 10)
                    fr[m_sp, 2] = np.minimum(fr[m_sp, 2], fr[m_sp, 1] + 10)
            else:
                g_sp = edge & (fr[..., 1].astype(int) > np.maximum(fr[..., 0].astype(int), fr[..., 2].astype(int)) + 10)
                if g_sp.any():
                    fr[g_sp, 1] = np.maximum(fr[g_sp, 0], fr[g_sp, 2])
            frames.append(fr)

    # Align shared vertical baseline cleanly (except vertical sleep_breathe which is centered on pillow!)
    if action_name != "sleep_breathe":
        bots = []
        for fr in frames:
            ys = np.where(fr[..., 3] > 128)[0]
            if len(ys):
                bots.append(int(ys.max()))
        if bots:
            # Grounded baseline = max bottom Y across all 8 frames (preserves airborne jump lift on cheer_joy / dance_loop!)
            ref_bot = max(bots)
            dy = int(stand_foot - ref_bot)
            if dy != 0:
                shifted = []
                for fr in frames:
                    out = np.zeros_like(fr)
                    if dy > 0:
                        out[dy:, :, :] = fr[: CELL - dy, :, :]
                    else:
                        out[: CELL + dy, :, :] = fr[-dy:, :, :]
                    shifted.append(out)
                frames = shifted

    return frames


def ingest_character(cid: str) -> int:
    act_dir = os.path.join(INBOX_ROOT, cid, "actions_8f")
    if not os.path.isdir(act_dir):
        return 0
    qa_dir = os.path.join(act_dir, "_qa")
    os.makedirs(qa_dir, exist_ok=True)

    pat = re.compile(r"^act8_([a-z]+)_([a-z0-9_]+)\.(png|jpg|jpeg|webp)$", re.I)
    entries = []
    for fn in sorted(os.listdir(act_dir)):
        m = pat.match(fn)
        if not m:
            continue
        outfit, action = m.group(1).lower(), m.group(2).lower()
        if outfit not in VALID_OUTFITS or action not in VALID_ACTIONS:
            print(f"  [SKIP] unrecognized outfit/action in {fn}")
            continue
        if action in DISABLED_8F_ACTIONS:
            continue
        entries.append((outfit, action, os.path.join(act_dir, fn)))

    if not entries:
        return 0

    # Measure reference stand_foot per outfit (fallback to hoodie / rf_cui)
    stand_cache = {}
    def get_stand(outfit: str):
        if outfit in stand_cache:
            return stand_cache[outfit]
        for cand in [
            os.path.join(NB3_DIR, f"player_{cid}_{outfit}.png"),
            os.path.join(NB3_DIR, f"player_{cid}_hoodie.png"),
            os.path.join(NB3_DIR, "player_rf_cui_hoodie.png"),
        ]:
            if os.path.exists(cand):
                st = np.array(Image.open(cand).convert("RGBA"))[:, 8 * CELL : 9 * CELL, :]
                s_top, s_ny, _, _, _, _, s_foot = v5.measure_head_metrics(st)
                stand_cache[outfit] = (st, int(s_top), int(s_ny), int(s_foot))
                return stand_cache[outfit]
        raise RuntimeError(f"No reference stand found for {cid}")

    qa_rows = []
    count = 0
    for outfit, action, src_p in entries:
        st_fr, s_top, s_ny, s_foot = get_stand(outfit)
        frames = extract_8f_strip_256(src_p, s_foot, action)
        strip = np.zeros((CELL, CELL * 8, 4), dtype=np.uint8)
        for i, fr in enumerate(frames):
            strip[:, i * CELL : (i + 1) * CELL, :] = fr

        out_fn = f"{cid}_{outfit}_{action}.png"
        out_p = os.path.join(OUT_8F_DIR, out_fn)
        Image.fromarray(strip, "RGBA").save(out_p, optimize=True)

        # Save 8fps animated GIF preview
        gif_frames = []
        for fr in frames:
            bg = Image.new("RGBA", (CELL, CELL), (34, 40, 58, 255))
            bg.alpha_composite(Image.fromarray(fr, "RGBA"))
            gif_frames.append(bg.convert("RGB"))
        gif_p = os.path.join(qa_dir, f"anim_{outfit}_{action}.gif")
        gif_frames[0].save(gif_p, save_all=True, append_images=gif_frames[1:], duration=125, loop=0)

        tops = [int(np.where(fr[..., 3] > 128)[0].min()) for fr in frames]
        bots = [int(np.where(fr[..., 3] > 128)[0].max()) for fr in frames]
        m04 = float(np.abs(frames[0][..., :3].astype(int) - frames[4][..., :3].astype(int)).mean())
        m13 = float(np.abs(frames[1][..., :3].astype(int) - frames[3][..., :3].astype(int)).mean())
        dup_warn = " [WARN: DUPLICATED/ROTATED FRAMES!]" if min(m04, m13) < 0.05 else ""
        print(f"  [8F OK ] {out_fn:36s} | tops={tops} bots={bots} m04={m04:.2f} m13={m13:.2f}{dup_warn}")
        qa_rows.append((f"{outfit}/{action}", st_fr, s_top, s_ny, s_foot, frames))
        count += 1

    # Save combined QA alignment sheet
    if qa_rows:
        thumb, pad, lbl_w = 128, 4, 150
        qa = Image.new("RGB", (lbl_w + 9 * (thumb + pad) + pad, 28 + len(qa_rows) * (thumb + pad) + pad), (20, 24, 36))
        dr = ImageDraw.Draw(qa)
        for ci, hd in enumerate(["STAND"] + [f"F{i}" for i in range(8)]):
            dr.text((lbl_w + ci * (thumb + pad) + 42, 8), hd, fill=(254, 240, 138) if ci == 0 else (134, 239, 172))
        for ri, (tag, st_fr, s_top, s_ny, s_foot, frs) in enumerate(qa_rows):
            y0 = 28 + ri * (thumb + pad)
            dr.text((8, y0 + 54), tag, fill=(240, 244, 250))
            for ci, fr in enumerate([st_fr] + frs):
                x0 = lbl_w + ci * (thumb + pad)
                dr.rectangle([x0, y0, x0 + thumb - 1, y0 + thumb - 1], fill=(38, 44, 62))
                for gy, gc in [
                    (int(s_top * thumb / CELL), (239, 68, 68)),
                    (int(s_ny * thumb / CELL), (56, 189, 248)),
                    (int(s_foot * thumb / CELL), (34, 197, 94)),
                ]:
                    dr.line([(x0, y0 + gy), (x0 + thumb - 1, y0 + gy)], fill=gc, width=1)
                th = Image.fromarray(fr, "RGBA").resize((thumb, thumb), Image.Resampling.NEAREST)
                qa.paste(th, (x0, y0), th)
        qa_p = os.path.join(qa_dir, f"audit_{cid}_actions_8f.png")
        qa.save(qa_p, optimize=True)
        print("SAVED QA:", qa_p)

    return count


def sync_manifest():
    keys = sorted(
        os.path.splitext(os.path.basename(p))[0]
        for p in glob.glob(os.path.join(OUT_8F_DIR, "*.png"))
    )
    ver = datetime.datetime.now().strftime("%Y%m%d%H%M")
    with open(MANIFEST_TS, "r", encoding="utf-8") as f:
        src = f.read()

    src = re.sub(
        r"export const ACTIONS_8F_VER = '[^']*';",
        f"export const ACTIONS_8F_VER = '{ver}';",
        src,
    )
    body = "\n".join(f"  '{k}'," for k in keys)
    block = f"  // AUTO-8F-START\n{body}\n  // AUTO-8F-END" if body else "  // AUTO-8F-START\n  // AUTO-8F-END"
    src = re.sub(
        r"  // AUTO-8F-START[\s\S]*?  // AUTO-8F-END",
        block,
        src,
    )
    with open(MANIFEST_TS, "w", encoding="utf-8", newline="\n") as f:
        f.write(src)
    print(f"SYNCED {MANIFEST_TS}: {len(keys)} ready 8-frame action strips (v={ver})")


def main():
    if len(sys.argv) < 2:
        print("Usage: python scripts/ingest_8f_actions.py <char_id | --all>")
        sys.exit(1)
    arg = sys.argv[1].strip().lower()
    total = 0
    if arg == "--all":
        for d in sorted(os.listdir(INBOX_ROOT)):
            if not d.startswith("_") and os.path.isdir(os.path.join(INBOX_ROOT, d, "actions_8f")):
                total += ingest_character(d)
    else:
        total += ingest_character(arg)
    sync_manifest()
    print(f"DONE: ingested {total} 8-frame action strip(s).")


if __name__ == "__main__":
    main()
