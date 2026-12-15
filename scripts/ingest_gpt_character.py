"""
Universal One-Command GPT Character Factory Ingestor for 《东东的小屋》!

Usage:
  D:\develop\Miniconda3\python.exe scripts\ingest_gpt_character.py <char_id>

Reads from:
  d:\Gemini\work\personal\assets_inbox\<char_id>\
    stands\stand_<outfit>.{png,jpg,jpeg,webp}   (7 outfits)
    walks\walk_<outfit>.{png,jpg,jpeg,webp}     (7 x 4x2 8-frame walks)
    actions\act_<outfit>.{png,jpg,jpeg,webp}    (7 x 4x2 8-pose actions)

Outputs:
  1. All 18 game-ready native 256x256 sprites into client\public\sprites\nb3\:
       player_<id>_<outfit>.png (3072x256: F0..F7 walk + F8..F11 alive idle)
       player_<id>_<outfit>_actions.png (2048x256: 8 uniform-head poses)
       player_<id>.png, town_<id>.png, player_<id>_actions.png, town_<id>_actions.png
  2. Three full visual QA audit sheets inside assets_inbox\<char_id>\_audit\:
       audit_<id>_stands.png  (7 outfits vs Dongdong/RF/Lingxun/CuiCuiSha 3-line alignment!)
       audit_<id>_walks.png   (7 x 9 frames with red/blue/green alignment guides + bob check!)
       audit_<id>_actions.png (7 x 9 poses with uniform-head alignment guides!)
"""
import os
import sys
import shutil
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = r"d:\Gemini\work\personal"
NB3_DIR = os.path.join(ROOT, "client", "public", "sprites", "nb3")
SCRATCH = r"C:\Users\wyd05\.gemini\antigravity\brain\751955d2-b98d-4a04-8e07-3c96421c6b49\scratch"

if os.path.isdir(SCRATCH):
    sys.path.insert(0, SCRATCH)
import v5_walk_pipeline as v5
import rebuild_true_native_256 as r256
import fix_lingxun_walk_head_ratio as flx

OUTFITS = ["hoodie", "overalls", "cloak", "plaid", "sweater", "cyber", "none"]
CELL = 256


def find_file(base_dir: str, sub: str, stem: str) -> str | None:
    for folder in (os.path.join(base_dir, sub), base_dir):
        for ext in ("png", "jpg", "jpeg", "webp"):
            p = os.path.join(folder, f"{stem}.{ext}")
            if os.path.exists(p):
                return p
    return None


def detect_bg_mode(arr: np.ndarray) -> str:
    h, w = arr.shape[:2]
    corners = np.array([arr[0, 0, :3], arr[0, w - 1, :3], arr[h - 1, 0, :3], arr[h - 1, w - 1, :3]], dtype=np.int32)
    med = np.median(corners, axis=0)
    r, g, b = int(med[0]), int(med[1]), int(med[2])
    if r > 170 and b > 170 and g < 90:
        return "magenta"
    return "green"


def remove_bg_clean(arr: np.ndarray, keep_largest_only: bool = True, bg_mode: str = "auto") -> np.ndarray:
    mode = detect_bg_mode(arr) if bg_mode == "auto" else bg_mode
    rgb = arr[..., :3].astype(np.int32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    if mode == "magenta":
        is_bg = (r > 140) & (b > 140) & ((np.minimum(r, b) - g) > 55)
        bg = is_bg
        bg_dil = ndimage.binary_dilation(bg, iterations=2)
        halo = bg_dil & (~bg) & (r > 95) & (b > 95) & ((np.minimum(r, b) - g) > 22)
        bg = bg | halo
    else:
        is_green = (g > 105) & ((g - np.maximum(r, b)) > 36)
        bg = is_green
        bg_dil = ndimage.binary_dilation(bg, iterations=2)
        halo = bg_dil & (~bg) & (g > np.maximum(r, b) + 16) & (g > 70)
        bg = bg | halo
    out = arr.copy()
    out[..., 3] = np.where(bg, 0, 255).astype(np.uint8)
    fg = out[..., 3] > 128
    lbl, n = ndimage.label(fg)
    if n > 1:
        sizes = ndimage.sum(fg, lbl, range(1, n + 1))
        if keep_largest_only:
            main_id = int(np.argmax(sizes)) + 1
            max_sz = float(sizes[main_id - 1])
            keep = np.zeros_like(fg)
            for idx, sz in enumerate(sizes, 1):
                if idx == main_id or (sz >= 40 and sz >= max_sz * 0.008):
                    keep |= (lbl == idx)
            out[..., 3] = np.where(keep, 255, 0).astype(np.uint8)
        else:
            keep = np.zeros_like(fg)
            for idx, sz in enumerate(sizes, 1):
                if sz >= 16:
                    keep |= (lbl == idx)
            out[..., 3] = np.where(keep, 255, 0).astype(np.uint8)
    fg = out[..., 3] > 128
    edge = fg & (~ndimage.binary_erosion(fg, iterations=2))
    if mode == "magenta":
        m_spill = edge & (out[..., 0].astype(int) > 105) & (out[..., 2].astype(int) > 105) & ((np.minimum(out[..., 0].astype(int), out[..., 2].astype(int)) - out[..., 1].astype(int)) > 16)
        if m_spill.any():
            # Neutralize magenta fringe smoothly onto dark outline without touching warm orange/red or pure blue
            out[m_spill, 0] = np.minimum(out[m_spill, 0], out[m_spill, 1] + 12)
            out[m_spill, 2] = np.minimum(out[m_spill, 2], out[m_spill, 1] + 12)
    else:
        g_spill = edge & (out[..., 1].astype(int) > np.maximum(out[..., 0].astype(int), out[..., 2].astype(int)) + 10)
        if g_spill.any():
            out[g_spill, 1] = np.maximum(out[g_spill, 0], out[g_spill, 2])
    return out


def extract_stand_256(src_path: str, target_h: int, foot_y: int) -> np.ndarray:
    arr = np.array(Image.open(src_path).convert("RGBA"))
    mode = detect_bg_mode(arr)
    cut = remove_bg_clean(arr, keep_largest_only=True, bg_mode=mode)
    ys, xs = np.where(cut[..., 3] > 128)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    ch, cw = y1 - y0, x1 - x0
    sc = float(target_h) / float(ch)
    nw = max(16, int(round(cw * sc)))
    nh = max(16, int(round(ch * sc)))
    res = Image.fromarray(cut[y0:y1, x0:x1], "RGBA").resize((nw, nh), Image.Resampling.LANCZOS)
    ra = np.array(res)
    ra[..., 3] = np.where(ra[..., 3] >= 120, 255, 0).astype(np.uint8)
    fg = ra[..., 3] > 128
    edge = fg & (~ndimage.binary_erosion(fg, iterations=1))
    if mode == "magenta":
        m_sp = edge & (ra[..., 0].astype(int) > 105) & (ra[..., 2].astype(int) > 105) & ((np.minimum(ra[..., 0].astype(int), ra[..., 2].astype(int)) - ra[..., 1].astype(int)) > 16)
        if m_sp.any():
            ra[m_sp, 0] = np.minimum(ra[m_sp, 0], ra[m_sp, 1] + 12)
            ra[m_sp, 2] = np.minimum(ra[m_sp, 2], ra[m_sp, 1] + 12)
    else:
        g_sp = edge & (ra[..., 1].astype(int) > np.maximum(ra[..., 0].astype(int), ra[..., 2].astype(int)) + 10)
        if g_sp.any():
            ra[g_sp, 1] = np.maximum(ra[g_sp, 0], ra[g_sp, 2])

    out = np.zeros((CELL, CELL, 4), dtype=np.uint8)
    _, hxs = np.where(ra[: max(8, int(nh * 0.36)), :, 3] > 128)
    hcx = float(np.median(hxs)) if len(hxs) else nw * 0.5
    px = max(2, min(CELL - 2 - nw, int(round(134 - hcx))))
    py = max(2, min(CELL - 2 - nh, int(round(foot_y - nh + 1))))
    out[py : py + nh, px : px + nw] = ra
    return out


def split_grid_4x2(src_path: str) -> list[np.ndarray]:
    arr = remove_bg_clean(np.array(Image.open(src_path).convert("RGBA")), keep_largest_only=False, bg_mode="auto")
    H, W = arr.shape[:2]
    cw, ch = W / 4.0, H / 2.0
    crops = []
    for r in range(2):
        for c in range(4):
            cell = arr[int(round(r * ch)):int(round((r + 1) * ch)), int(round(c * cw)):int(round((c + 1) * cw))].copy()
            fg = cell[..., 3] > 128
            lbl, n = ndimage.label(fg)
            if n > 1:
                sizes = ndimage.sum(fg, lbl, range(1, n + 1))
                main_id = int(np.argmax(sizes)) + 1
                keep = (lbl == main_id)
                for idx, sz in enumerate(sizes, 1):
                    if sz >= 45 and sz >= sizes[main_id - 1] * 0.01:
                        keep |= (lbl == idx)
                cell[..., 3] = np.where(keep, 255, 0).astype(np.uint8)
            ys, xs = np.where(cell[..., 3] > 128)
            if len(ys) == 0:
                crops.append(np.zeros((64, 64, 4), dtype=np.uint8))
            else:
                crops.append(cell[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1])
    return crops


def process_walk_8(src_path: str, stand_f8: np.ndarray) -> list[np.ndarray]:
    crops = split_grid_4x2(src_path)
    s_top, _, s_hh, _, s_harea, _, s_foot = v5.measure_head_metrics(stand_f8)
    stand_total_h = float(s_foot - s_top)
    hs = [c.shape[0] for c in crops if c.shape[0] > 10]
    ref_raw_h = float(np.percentile(hs, 75)) if hs else 200.0
    base_scale = stand_total_h / max(1.0, ref_raw_h)

    raw_256 = []
    for c in crops:
        ch, cw = c.shape[:2]
        nw = max(16, int(round(cw * base_scale)))
        nh = max(16, int(round(ch * base_scale)))
        ra = np.array(Image.fromarray(c, "RGBA").resize((nw, nh), Image.Resampling.LANCZOS))
        ra[..., 3] = np.where(ra[..., 3] >= 118, 255, 0).astype(np.uint8)
        _, hxs = np.where(ra[: max(8, int(nh * 0.36)), :, 3] > 128)
        hcx = float(np.median(hxs)) if len(hxs) else nw * 0.5
        px = max(2, min(CELL - 2 - nw, int(round(132 - hcx))))
        py = max(2, min(CELL - 2 - nh, int(round(s_foot - nh + 1))))
        canvas = np.zeros((CELL, CELL, 4), dtype=np.uint8)
        canvas[py : py + nh, px : px + nw] = ra
        raw_256.append(canvas)

    w_ms = [v5.measure_head_metrics(fr) for fr in raw_256]
    hh_r = float(np.median([m[2] for m in w_ms])) / max(1.0, float(s_hh))
    ha_r = float(np.median([m[4] for m in w_ms])) / max(1.0, float(s_harea))
    if hh_r > 1.06 or ha_r > 1.12:
        sb, sh = flx.compute_cycle_shared_scales(raw_256, stand_f8)
        return [flx.shrink_walk_head_to_stand(fr, stand_f8, fixed_body_scale=sb, fixed_head_scale=sh) for fr in raw_256]
    return raw_256


def process_actions_8(src_path: str, stand_f8: np.ndarray) -> np.ndarray:
    crops = split_grid_4x2(src_path)
    s_top, _, _, _, _, _, s_foot = v5.measure_head_metrics(stand_f8)
    stand_h = float(s_foot - s_top)
    ref_hs = [crops[i].shape[0] for i in (3, 4, 7) if crops[i].shape[0] > 20]
    ref_h = float(np.median(ref_hs)) if ref_hs else float(max(c.shape[0] for c in crops))
    u_scale = stand_h / max(1.0, ref_h)

    sheet = np.zeros((CELL, CELL * 8, 4), dtype=np.uint8)
    for i, c in enumerate(crops):
        ch, cw = c.shape[:2]
        if ch < 8 or cw < 8:
            sheet[:, i * CELL : (i + 1) * CELL, :] = stand_f8
            continue
        sc = min(u_scale, 244.0 / ch)
        nw = max(16, int(round(cw * sc)))
        nh = max(16, int(round(ch * sc)))
        ra = np.array(Image.fromarray(c, "RGBA").resize((nw, nh), Image.Resampling.LANCZOS))
        ra[..., 3] = np.where(ra[..., 3] >= 118, 255, 0).astype(np.uint8)
        _, hxs = np.where(ra[: max(8, int(nh * 0.45)), :, 3] > 128)
        hcx = float(np.median(hxs)) if len(hxs) else nw * 0.5
        px = max(2, min(CELL - 2 - nw, int(round(130 - hcx))))
        py = max(4, min(CELL - 4 - nh, int(round(118 - nh * 0.5)))) if i == 6 else max(2, min(CELL - 2 - nh, int(round(s_foot - nh + 1))))
        sheet[py : py + nh, i * CELL + px : i * CELL + px + nw, :] = ra
    return sheet


def main():
    if len(sys.argv) < 2:
        print("Usage: python scripts/ingest_gpt_character.py <char_id>")
        sys.exit(1)
    cid = sys.argv[1].strip().lower()
    inbox = os.path.join(ROOT, "assets_inbox", cid)
    audit_dir = os.path.join(inbox, "_audit")
    os.makedirs(audit_dir, exist_ok=True)

    ref_rf = np.array(Image.open(os.path.join(NB3_DIR, "player_rf_cui_hoodie.png")).convert("RGBA"))[:, 8 * CELL : 9 * CELL, :]
    s_top, s_ny, _, _, _, _, s_foot = v5.measure_head_metrics(ref_rf)
    target_h = int(s_foot - s_top)

    stands = {}
    walk_rows = []
    act_rows = []

    for st in OUTFITS:
        sp = find_file(inbox, "stands", f"stand_{st}")
        if not sp:
            print(f"  [MISSING ] stands/stand_{st}.png — skipped!")
            continue
        stand_f8 = extract_stand_256(sp, target_h, s_foot)
        stands[st] = stand_f8
        base_12 = r256.build_clean_12f_native256(stand_f8)
        idle_f8_11 = base_12[:, 8 * CELL : 12 * CELL, :].copy()

        wp = find_file(inbox, "walks", f"walk_{st}")
        if wp:
            w8 = process_walk_8(wp, stand_f8)
            out_12 = np.zeros((CELL, CELL * 12, 4), dtype=np.uint8)
            for i in range(8):
                out_12[:, i * CELL : (i + 1) * CELL, :] = w8[i]
            out_12[:, 8 * CELL : 12 * CELL, :] = idle_f8_11
            tops = [int(np.where(f[..., 3] > 128)[0].min()) for f in w8]
            print(f"  [WALK OK ] {cid}_{st:9s} | tops={tops} bob={max(tops)-min(tops)}px")
            walk_rows.append((st, stand_f8, w8))
        else:
            out_12 = base_12
            print(f"  [WALK TMP] {cid}_{st:9s} (no walks/walk_{st}.png yet)")
        r256.save_png_safe(out_12, os.path.join(NB3_DIR, f"player_{cid}_{st}.png"))

        ap = find_file(inbox, "actions", f"act_{st}")
        if ap:
            act_8 = process_actions_8(ap, stand_f8)
            print(f"  [ACT  OK ] {cid}_{st:9s}")
            act_rows.append((st, stand_f8, act_8))
        else:
            act_8 = np.zeros((CELL, CELL * 8, 4), dtype=np.uint8)
            for i in range(8):
                act_8[:, i * CELL : (i + 1) * CELL, :] = stand_f8
            print(f"  [ACT  TMP] {cid}_{st:9s} (no actions/act_{st}.png yet)")
        r256.save_png_safe(act_8, os.path.join(NB3_DIR, f"player_{cid}_{st}_actions.png"))

    if "hoodie" in stands:
        for src_fn, dsts in [
            (f"player_{cid}_hoodie.png", [f"player_{cid}.png", f"town_{cid}.png"]),
            (f"player_{cid}_hoodie_actions.png", [f"player_{cid}_actions.png", f"town_{cid}_actions.png"]),
        ]:
            for dst in dsts:
                shutil.copy2(os.path.join(NB3_DIR, src_fn), os.path.join(NB3_DIR, dst))

    # Save 3 full QA audit PNGs
    if stands:
        keys = [k for k in OUTFITS if k in stands]
        im = Image.new("RGB", (CELL * len(keys), CELL + 30), (26, 30, 44))
        dr = ImageDraw.Draw(im)
        for i, k in enumerate(keys):
            x0 = i * CELL
            bg = Image.new("RGBA", (CELL, CELL), (42, 48, 68, 255))
            bg.alpha_composite(Image.fromarray(stands[k], "RGBA"))
            im.paste(bg.convert("RGB"), (x0, 30))
            dr.text((x0 + 12, 8), f"{cid}_{k}", fill=(125, 211, 252))
            for gy, gc in [(s_top, (239, 68, 68)), (s_ny, (56, 189, 248)), (s_foot, (34, 197, 94))]:
                dr.line([(x0, 30 + gy), (x0 + CELL - 1, 30 + gy)], fill=gc, width=1)
        p = os.path.join(audit_dir, f"audit_{cid}_stands.png")
        im.save(p, optimize=True)
        print("SAVED:", p)

    for tag, rows, headers in [
        ("walks", walk_rows, ["STAND"] + [f"W_F{i}" for i in range(8)]),
        ("actions", act_rows, ["STAND", "SIT_A", "SIT_B", "CROUCH", "WAVE", "HOLD", "CHEER", "SLEEP", "DANCE"]),
    ]:
        if not rows:
            continue
        thumb, pad, lbl_w = 128, 4, 88
        im = Image.new("RGB", (lbl_w + 9 * (thumb + pad) + pad, 26 + len(rows) * (thumb + pad) + pad), (22, 26, 38))
        dr = ImageDraw.Draw(im)
        for ci, hd in enumerate(headers):
            dr.text((lbl_w + ci * (thumb + pad) + 18, 6), hd, fill=(254, 240, 138) if ci == 0 else (134, 239, 172))
        for ri, (st, st_fr, payload) in enumerate(rows):
            y0 = 26 + ri * (thumb + pad)
            dr.text((8, y0 + 54), st, fill=(240, 244, 250))
            frames = [st_fr] + (payload if tag == "walks" else [payload[:, i * CELL : (i + 1) * CELL, :] for i in range(8)])
            for ci, fr in enumerate(frames):
                x0 = lbl_w + ci * (thumb + pad)
                dr.rectangle([x0, y0, x0 + thumb - 1, y0 + thumb - 1], fill=(38, 44, 62))
                for gy, gc in [(int(s_top * thumb / CELL), (239, 68, 68)), (int(s_ny * thumb / CELL), (56, 189, 248)), (int(s_foot * thumb / CELL), (34, 197, 94))]:
                    dr.line([(x0, y0 + gy), (x0 + thumb - 1, y0 + gy)], fill=gc, width=1)
                th = Image.fromarray(fr, "RGBA").resize((thumb, thumb), Image.Resampling.NEAREST)
                im.paste(th, (x0, y0), th)
        p = os.path.join(audit_dir, f"audit_{cid}_{tag}.png")
        im.save(p, optimize=True)
        print("SAVED:", p)

    print(f"DONE {cid}: stands={len(stands)}/7, walks={len(walk_rows)}/7, actions={len(act_rows)}/7")


if __name__ == "__main__":
    main()
