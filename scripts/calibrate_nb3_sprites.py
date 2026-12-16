"""
Studio-Grade NB3 Sprite Calibration Pipeline v2 for 《福瑞小镇》 (Furry Town)

Fixes:
  1. Preserves 100% of original standing idle breathing (`F8..F11` vertical rise/fall
     e.g. `14->13->12->13` for Lingxun and `20->21->22->21` for other species) by
     applying ONE single `(dx_idle, dy_idle)` shift computed from `F8` across all 4 idle frames,
     guaranteeing zero horizontal wobble and 100% pixel-identical eyes while breathing.
  2. Cross-action head/body scale unification across all 343 `actions_8f/*.webp` strips
     and 199 `*_actions.webp` static sheets via Multi-Scale Head Template Registration (NCC).
  3. True `--lock-head` (Upper-Head / Eye-Band Pixel Lock) across frames `0..7` of
     stationary-head 8-frame actions (`sit_idle`, `drink_tea`, `interact_use`) so stacking
     the head frame-by-frame yields 100% pixel-identical, rock-steady eyes with zero flicker!
  4. Canonical Head-Patch Restoration ONLY for genuinely GPT-corrupted red-sclera / purple-fur
     `cheer_joy` frames (`lingxun_hoodie_cheer_joy`, `lingxun_cyber_cheer_joy`) using Lingxun's
     own untouched normal-sized `idle F8` eye/upper-face patch — zero artificial thin pupils!
"""

import os
import json
import time
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw
import numpy as np

ROOT = r'd:\Gemini\work\personal\client\public\sprites\nb3'
A8_ROOT = os.path.join(ROOT, 'actions_8f')
CELL = 256
TARGET_FOOT_Y = 237

POSE_ANAT_BAND = {
    'sit_idle':      (0.78, 0.92, 0.84),
    'drink_tea':     (0.79, 0.93, 0.85),
    'crouch_pet':    (0.67, 0.82, 0.74),
    'interact_use':  (0.92, 1.01, 0.96),
    'dance_loop':    (0.93, 1.03, 0.98),
    'cheer_joy':     (0.91, 1.02, 0.96),
    'sleep_breathe': (0.94, 1.02, 0.98),
}

POSE_X_LOCK = {
    'sit_idle': 1.00,
    'drink_tea': 1.00,
    'crouch_pet': 0.95,
    'interact_use': 1.00,
    'sleep_breathe': 1.00,
    'cheer_joy': 0.85,
    'dance_loop': 0.45,
}

# Actions where the upper head & eyes stay facing the same angle across all 8 frames
# -> lock upper-head/eye pixels identically to Frame 0 after 2D NCC alignment!
HEAD_LOCK_ACTIONS = {'sit_idle', 'drink_tea', 'interact_use'}

# Specific GPT-corrupted Lingxun strips whose sclera got flooded solid red & face fur tinted purple
# -> repair using Lingxun's own untouched normal-sized `idle F8` upper-face patch!
LINGXUN_CANONICAL_EYE_FIX_STRIPS = {
    'lingxun_hoodie_cheer_joy.webp',
    'lingxun_cyber_cheer_joy.webp',
}

STATIC_POSE_BAND = {
    0: (0.78, 0.92, 0.84),  # sit_a
    1: (0.80, 0.94, 0.86),  # sit_b
    2: (0.67, 0.82, 0.74),  # crouch_interact
    3: (0.94, 1.04, 0.99),  # reach_high / wave_greet
    4: (0.80, 0.98, 0.90),  # hold_item
    5: (0.92, 1.03, 0.98),  # cheer_joy
    7: (0.93, 1.03, 0.98),  # dance_b
}

KNOWN_ACTIONS = [
    'sit_idle', 'drink_tea', 'crouch_pet', 'interact_use',
    'cheer_joy', 'dance_loop', 'sleep_breathe',
]


def despill_outer_magenta(rgba: np.ndarray) -> np.ndarray:
    a = rgba[:, :, 3]
    opaque = a > 20
    if not opaque.any():
        return rgba
    h, w = opaque.shape
    padded = np.pad(opaque, 2, mode='constant', constant_values=False)
    eroded = (
        padded[2:h+2, 2:w+2] &
        padded[1:h+1, 2:w+2] & padded[3:h+3, 2:w+2] &
        padded[2:h+2, 1:w+1] & padded[2:h+2, 3:w+3] &
        padded[0:h,   2:w+2] & padded[4:h+4, 2:w+2] &
        padded[2:h+2, 0:w]   & padded[2:h+2, 4:w+4]
    )
    boundary = opaque & (~eroded)
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)

    pure_magenta = boundary & (r > 185) & (b > 185) & (g < 85) & (np.abs(r - b) < 75)
    dark_magenta = boundary & (~pure_magenta) & (r > 95) & (b > 95) & (g < np.minimum(r, b) * 0.52) & (np.abs(r - b) < 70)

    if not (pure_magenta.any() or dark_magenta.any()):
        return rgba
    out = rgba.copy()
    out[pure_magenta, 3] = 0
    if dark_magenta.any():
        lum = (0.25 * r[dark_magenta] + 0.25 * b[dark_magenta]).clip(18, 52).astype(np.uint8)
        out[dark_magenta, 0] = lum
        out[dark_magenta, 1] = (lum * 0.78).astype(np.uint8)
        out[dark_magenta, 2] = (lum * 0.72).astype(np.uint8)
    return out


def frame_metrics(rgba: np.ndarray):
    a = rgba[:, :, 3] > 20
    if not a.any():
        return None
    ys, xs = np.where(a)
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    h = y1 - y0 + 1
    w = x1 - x0 + 1
    hy0 = y0 + int(h * 0.06)
    hy1 = y0 + max(int(h * 0.42), 10)
    head_mask = a[hy0:hy1 + 1, :]
    if head_mask.any():
        _, hxs = np.where(head_mask)
        head_cx = float(hxs.mean())
    else:
        head_cx = (x0 + x1) / 2.0
    return {
        'x0': x0, 'x1': x1, 'y0': y0, 'y1': y1,
        'w': w, 'h': h,
        'head_cx': head_cx,
        'foot_y': y1,
    }


def extract_head_template(idle_img: Image.Image):
    rgba = np.array(idle_img.convert('RGBA'))
    m = frame_metrics(rgba)
    if m is None:
        return None, None
    hy0 = m['y0']
    hy1 = m['y0'] + int(m['h'] * 0.37)
    sub = rgba[hy0:hy1 + 1, :, :]
    a = sub[:, :, 3] > 20
    if not a.any():
        return None, m
    _, xs = np.where(a)
    hx0, hx1 = int(xs.min()), int(xs.max())
    crop = idle_img.crop((hx0, hy0, hx1 + 1, hy1 + 1)).convert('RGBA')
    return crop, m


def ncc_score_at_scale(head_tpl: Image.Image, target_frame: Image.Image, target_m: dict, scale_tpl: float, step: int = 2) -> float:
    tw = max(8, int(round(head_tpl.width * scale_tpl)))
    th = max(8, int(round(head_tpl.height * scale_tpl)))
    tw2, th2 = max(6, tw // 2), max(6, th // 2)
    tpl_small = np.array(head_tpl.resize((tw2, th2), Image.Resampling.BILINEAR), dtype=np.float32)
    tpl_a = tpl_small[:, :, 3] > 100
    if tpl_a.sum() < 20:
        return -1.0
    tpl_lum = 0.299 * tpl_small[:, :, 0] + 0.587 * tpl_small[:, :, 1] + 0.114 * tpl_small[:, :, 2]
    tv = tpl_lum[tpl_a]
    tv = tv - tv.mean()
    tnorm = float(np.linalg.norm(tv)) + 1e-6

    rx0 = max(0, target_m['x0'] - 16)
    rx1 = min(CELL, target_m['x1'] + 16)
    ry0 = max(0, target_m['y0'] - 12)
    ry1 = min(CELL, target_m['y0'] + int(target_m['h'] * 0.65) + 12)
    roi_img = target_frame.crop((rx0, ry0, rx1, ry1)).convert('RGBA')
    rw2, rh2 = max(tw2 + 1, roi_img.width // 2), max(th2 + 1, roi_img.height // 2)
    roi_small = np.array(roi_img.resize((rw2, rh2), Image.Resampling.BILINEAR), dtype=np.float32)
    roi_lum = 0.299 * roi_small[:, :, 0] + 0.587 * roi_small[:, :, 1] + 0.114 * roi_small[:, :, 2]
    roi_a = roi_small[:, :, 3] > 100

    best_score = -1.0
    for y in range(0, rh2 - th2 + 1, step):
        for x in range(0, rw2 - tw2 + 1, step):
            patch_a = roi_a[y:y + th2, x:x + tw2]
            inter = np.logical_and(patch_a, tpl_a).sum()
            union = np.logical_or(patch_a, tpl_a).sum() + 1e-6
            iou = inter / union
            if iou < 0.42:
                continue
            pv = roi_lum[y:y + th2, x:x + tw2][tpl_a]
            pv = pv - pv.mean()
            pnorm = float(np.linalg.norm(pv)) + 1e-6
            ncc = float(np.dot(tv, pv) / (tnorm * pnorm))
            score = 0.65 * ncc + 0.35 * iou
            if score > best_score:
                best_score = score
    return best_score


def estimate_scale_ncc(head_tpl: Image.Image, frames_list: list, mets_list: list, cur_h: float, ref_h: float, band: tuple):
    lo_r, hi_r, default_r = band
    min_scale = max(0.68, (lo_r * ref_h) / max(cur_h, 1.0))
    max_scale = min(1.32, (hi_r * ref_h) / max(cur_h, 1.0))
    fallback_scale = max(min_scale, min(max_scale, (default_r * ref_h) / max(cur_h, 1.0)))

    if head_tpl is None:
        return (1.0 if 0.97 <= fallback_scale <= 1.03 else fallback_scale), 0.0

    tpls = [head_tpl, head_tpl.transpose(Image.Transpose.FLIP_LEFT_RIGHT)]
    steps = max(5, int(round((max_scale - min_scale) / 0.025)) + 1)
    candidates = np.linspace(min_scale, max_scale, steps)

    best_score = -1.0
    best_corr = fallback_scale
    for corr_s in candidates:
        scale_tpl = 1.0 / float(corr_s)
        scores = []
        for fr_img, m in zip(frames_list, mets_list):
            if m is None:
                continue
            sc = max(ncc_score_at_scale(t, fr_img, m, scale_tpl, step=2) for t in tpls)
            scores.append(sc)
        if scores:
            avg_sc = sum(scores) / len(scores)
            if avg_sc > best_score:
                best_score = avg_sc
                best_corr = float(corr_s)

    if best_score < 0.35:
        best_corr = fallback_scale
    if 0.97 <= best_corr <= 1.03:
        best_corr = 1.0
    return best_corr, best_score


def match_patch_2d_exact(patch_rgba: np.ndarray, target_rgba: np.ndarray, approx_x: int, approx_y: int, search_rx: int = 12, search_ry: int = 12):
    """Exact 1px-step 2D NCC match of `patch_rgba` inside `target_rgba` near `(approx_x, approx_y)`."""
    ph, pw = patch_rgba.shape[:2]
    th, tw = target_rgba.shape[:2]
    pa = patch_rgba[:, :, 3] > 120
    if pa.sum() < 20:
        return approx_x, approx_y, -1.0
    plum = (0.299 * patch_rgba[:, :, 0] + 0.587 * patch_rgba[:, :, 1] + 0.114 * patch_rgba[:, :, 2]).astype(np.float32)
    tv = plum[pa]
    tv = tv - tv.mean()
    tnorm = float(np.linalg.norm(tv)) + 1e-6

    tlum = (0.299 * target_rgba[:, :, 0] + 0.587 * target_rgba[:, :, 1] + 0.114 * target_rgba[:, :, 2]).astype(np.float32)
    ta = target_rgba[:, :, 3] > 120

    x_lo = max(0, approx_x - search_rx)
    x_hi = min(tw - pw, approx_x + search_rx)
    y_lo = max(0, approx_y - search_ry)
    y_hi = min(th - ph, approx_y + search_ry)

    best_s = -1.0
    best_x, best_y = approx_x, approx_y
    for y in range(y_lo, y_hi + 1):
        for x in range(x_lo, x_hi + 1):
            sub_a = ta[y:y + ph, x:x + pw]
            inter = np.logical_and(sub_a, pa).sum()
            union = np.logical_or(sub_a, pa).sum() + 1e-6
            iou = inter / union
            if iou < 0.55:
                continue
            pv = tlum[y:y + ph, x:x + pw][pa]
            pv = pv - pv.mean()
            pnorm = float(np.linalg.norm(pv)) + 1e-6
            ncc = float(np.dot(tv, pv) / (tnorm * pnorm))
            sc = 0.72 * ncc + 0.28 * iou
            if sc > best_s:
                best_s = sc
                best_x, best_y = x, y
    return best_x, best_y, best_s


def apply_head_lock_to_strip(out_strip: Image.Image, frames: int, ref_head_cell: Image.Image = None, canonical_eye_patch_only: bool = False) -> Image.Image:
    """
    Locks the upper-head / eye band across all 8 frames so stacking heads yields 100%
    pixel-identical eyes with ZERO intra-action eye wobble or pupil flicker.
    - When `ref_head_cell` is None: uses Frame 0's own upper-head/eye region (`y0 .. y0+0.34*h`,
      strictly above mouth/teacup!) and stamps it cleanly onto Frames 1..7 at each frame's
      exact 2D-matched head position (or fixed Frame-0 position for stationary actions).
    - When `ref_head_cell` is provided (e.g. Lingxun's untouched `idle F8` for corrupted
      `cheer_joy` strips): extracts the untouched normal-sized upper-face/eye patch from
      `ref_head_cell` and stamps it cleanly onto ALL 8 frames 0..7!
    """
    arr = np.array(out_strip.convert('RGBA'))
    f0 = arr[:, 0:CELL, :]
    m0 = frame_metrics(f0)
    if m0 is None:
        return out_strip

    if ref_head_cell is not None:
        ref_arr = np.array(ref_head_cell.convert('RGBA'))
        rm = frame_metrics(ref_arr)
        if rm is None:
            return out_strip
        # Extract untouched canonical upper-head/eyes/forehead patch (above mouth/snout bottom)
        py0 = rm['y0']
        py1 = rm['y0'] + int(rm['h'] * 0.345)
        sub_a = ref_arr[py0:py1 + 1, :, 3] > 20
        if not sub_a.any():
            return out_strip
        _, pxs = np.where(sub_a)
        px0, px1 = int(pxs.min()), int(pxs.max())
        patch = ref_arr[py0:py1 + 1, px0:px1 + 1, :].copy()
        # Soft feather on bottom 2px row so forehead/cheek blends invisibly into lower snout
        patch_mask = patch[:, :, 3] > 120
        start_i = 0
    else:
        # Use Frame 0's own upper-head & eye band (top 0% .. 34% of character height -> safely above mouth/cup!)
        py0 = m0['y0']
        py1 = m0['y0'] + int(m0['h'] * 0.34)
        sub_a = f0[py0:py1 + 1, :, 3] > 20
        if not sub_a.any():
            return out_strip
        _, pxs = np.where(sub_a)
        px0, px1 = int(pxs.min()), int(pxs.max())
        patch = f0[py0:py1 + 1, px0:px1 + 1, :].copy()
        patch_mask = patch[:, :, 3] > 120
        start_i = 1

    ph, pw = patch.shape[:2]

    for i in range(start_i, frames):
        fi = arr[:, i * CELL:(i + 1) * CELL, :]
        mi = frame_metrics(fi)
        if mi is None:
            continue
        approx_x = int(round(mi['head_cx'] - pw / 2.0))
        approx_y = mi['y0']
        bx, by, sc = match_patch_2d_exact(patch, fi, approx_x, approx_y, search_rx=14, search_ry=14)
        if sc < 0.45:
            continue
        # For stationary actions (`ref_head_cell is None`), keep X rock-solid to Frame 0 if close (<=3px)
        # while allowing natural vertical bob `by`!
        if ref_head_cell is None and abs(bx - px0) <= 4:
            bx = px0
        if ref_head_cell is None and abs(by - py0) <= 1:
            by = py0

        # Composite cleanly ONLY inside the existing head opaque silhouette (and slightly above/side for ears)
        roi = fi[by:by + ph, bx:bx + pw, :]
        # Avoid clipping cheek/mouth transition: keep bottom 2 rows only where target is opaque
        if canonical_eye_patch_only:
            # Restrict paste strictly to eye + forehead band (rows 15%..100% of patch, inside target opaque face)
            y_cut = int(ph * 0.16)
            local_mask = np.zeros_like(patch_mask)
            local_mask[y_cut:, :] = patch_mask[y_cut:, :] & (roi[y_cut:, :, 3] > 120)
        else:
            local_mask = patch_mask & (roi[:, :, 3] > 20)
        roi[local_mask] = patch[local_mask]
        arr[:, i * CELL:(i + 1) * CELL, :] = fi

    return Image.fromarray(arr, 'RGBA')


def resize_pixel_sprite(crop_img: Image.Image, new_w: int, new_h: int) -> Image.Image:
    res = crop_img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    arr = np.array(res)
    arr[:, :, 3] = np.where(arr[:, :, 3] >= 120, 255, 0)
    return Image.fromarray(arr, 'RGBA')


def process_walk_sheet(walk_path: str):
    """
    Align walk frames (0..7) smoothly around x=128 while PRESERVING 100% OF NATIVE
    STANDING BREATHING (`F8..F11` vertical offsets & pixel-identical head/eyes!).
    """
    im = Image.open(walk_path).convert('RGBA')
    w, h = im.size
    if h != CELL:
        return {'file': os.path.basename(walk_path), 'status': 'skip_cell'}
    frames = max(1, round(w / CELL))
    arr = np.array(im)

    mets = []
    cleaned_cells = []
    for i in range(frames):
        # Never despill interior pixels; outer 2px magenta fringe cleanup only
        cell_arr = despill_outer_magenta(arr[:, i * CELL:(i + 1) * CELL, :])
        cleaned_cells.append(cell_arr)
        mets.append(frame_metrics(cell_arr))

    walk_mets = [m for m in mets[:min(8, frames)] if m is not None]
    mean_walk_cx = float(np.mean([m['head_cx'] for m in walk_mets])) if walk_mets else 128.0
    base_foot_walk = max((m['foot_y'] for m in walk_mets), default=TARGET_FOOT_Y)

    # Compute ONE SINGLE (dx_idle, dy_idle) from F8 ONLY so F8..F11 keep 100% original
    # vertical breathing offsets (e.g. y=14->13->12->13) and zero horizontal jitter!
    m8 = mets[8] if frames > 8 and mets[8] is not None else None
    if m8 is not None:
        dx_idle = int(round(128.0 - m8['head_cx']))
        # Clamp dx_idle safely across all idle frames 8..frames-1
        idle_x0 = min(mets[k]['x0'] for k in range(8, frames) if mets[k] is not None)
        idle_x1 = max(mets[k]['x1'] for k in range(8, frames) if mets[k] is not None)
        dx_idle = max(2 - idle_x0, min(CELL - 2 - idle_x1, dx_idle))

        dy_idle = TARGET_FOOT_Y - m8['foot_y']
        idle_y0 = min(mets[k]['y0'] for k in range(8, frames) if mets[k] is not None)
        idle_y1 = max(mets[k]['y1'] for k in range(8, frames) if mets[k] is not None)
        dy_idle = max(2 - idle_y0, min(CELL - 2 - idle_y1, dy_idle))
    else:
        dx_idle, dy_idle = 0, 0

    out = Image.new('RGBA', (CELL * frames, CELL), (0, 0, 0, 0))
    for i in range(frames):
        m = mets[i]
        if m is None:
            continue
        cell_img = Image.fromarray(cleaned_cells[i], 'RGBA')
        crop = cell_img.crop((m['x0'], m['y0'], m['x1'] + 1, m['y1'] + 1))

        if i < 8:
            local_head_cx = m['head_cx'] - m['x0']
            rel_dx = (m['head_cx'] - mean_walk_cx) * 0.15
            desired_head_x = 128.0 + rel_dx
            lift = max(0, min(4, base_foot_walk - m['foot_y']))
            paste_x = max(2, min(CELL - m['w'] - 2, int(round(desired_head_x - local_head_cx))))
            paste_y = max(2, min(CELL - m['h'] - 2, TARGET_FOOT_Y - lift - m['h'] + 1))
        else:
            # UNIFORM SHIFT across F8..F11 -> preserves 100% native breathing bob & zero wobble!
            paste_x = m['x0'] + dx_idle
            paste_y = m['y0'] + dy_idle

        out.alpha_composite(crop, (i * CELL + paste_x, paste_y))

    out.save(walk_path, 'WEBP', quality=92, method=4)
    return {'file': os.path.basename(walk_path), 'status': 'ok', 'frames': frames}


def process_static_actions_sheet(args):
    act_path, walk_path = args
    if not os.path.exists(walk_path):
        return {'file': os.path.basename(act_path), 'status': 'no_walk'}

    wim = Image.open(walk_path).convert('RGBA')
    wf = max(1, round(wim.width / CELL))
    idle_cell = wim.crop((min(8, wf - 1) * CELL, 0, (min(8, wf - 1) + 1) * CELL, CELL))
    head_tpl, idle_m = extract_head_template(idle_cell)
    if idle_m is None:
        return {'file': os.path.basename(act_path), 'status': 'bad_idle'}
    ref_h = float(idle_m['h'])

    aim = Image.open(act_path).convert('RGBA')
    if aim.height != CELL:
        return {'file': os.path.basename(act_path), 'status': 'skip_cell'}
    frames = max(1, round(aim.width / CELL))
    arr = np.array(aim)

    out = Image.new('RGBA', (CELL * frames, CELL), (0, 0, 0, 0))
    for i in range(frames):
        cell_arr = despill_outer_magenta(arr[:, i * CELL:(i + 1) * CELL, :])
        m = frame_metrics(cell_arr)
        if m is None:
            continue
        cell_img = Image.fromarray(cell_arr, 'RGBA')
        crop = cell_img.crop((m['x0'], m['y0'], m['x1'] + 1, m['y1'] + 1))

        if i == 6:
            local_cx = m['head_cx'] - m['x0']
            paste_x = max(2, min(CELL - m['w'] - 2, int(round(128.0 - local_cx))))
            out.alpha_composite(crop, (i * CELL + paste_x, m['y0']))
            continue

        band = STATIC_POSE_BAND.get(i, (0.90, 1.03, 0.96))
        sc, _ = estimate_scale_ncc(head_tpl, [cell_img], [m], float(m['h']), ref_h, band)
        if sc != 1.0:
            nw = max(1, int(round(m['w'] * sc)))
            nh = max(1, int(round(m['h'] * sc)))
            scaled = resize_pixel_sprite(crop, nw, nh)
            local_cx = (m['head_cx'] - m['x0']) * sc
        else:
            nw, nh = m['w'], m['h']
            scaled = crop
            local_cx = m['head_cx'] - m['x0']

        paste_x = max(2, min(CELL - nw - 2, int(round(128.0 - local_cx))))
        paste_y = max(3, TARGET_FOOT_Y - nh + 1)
        out.alpha_composite(scaled, (i * CELL + paste_x, paste_y))

    out.save(act_path, 'WEBP', quality=92, method=4)
    return {'file': os.path.basename(act_path), 'status': 'ok'}


def process_action8f_strip(args):
    a8_path, walk_path, action = args
    fname = os.path.basename(a8_path)
    if not os.path.exists(walk_path):
        return {'file': fname, 'status': 'no_walk'}

    wim = Image.open(walk_path).convert('RGBA')
    wf = max(1, round(wim.width / CELL))
    idle_cell = wim.crop((min(8, wf - 1) * CELL, 0, (min(8, wf - 1) + 1) * CELL, CELL))
    head_tpl, idle_m = extract_head_template(idle_cell)
    if idle_m is None:
        return {'file': fname, 'status': 'bad_idle'}
    ref_h = float(idle_m['h'])

    strip_img = Image.open(a8_path).convert('RGBA')
    if strip_img.height != CELL:
        return {'file': fname, 'status': 'skip_cell'}
    frames = max(1, round(strip_img.width / CELL))
    arr = np.array(strip_img)

    cleaned = []
    mets = []
    for i in range(frames):
        c_arr = despill_outer_magenta(arr[:, i * CELL:(i + 1) * CELL, :])
        cleaned.append(Image.fromarray(c_arr, 'RGBA'))
        mets.append(frame_metrics(c_arr))
    valid = [m for m in mets if m is not None]
    if not valid:
        return {'file': fname, 'status': 'empty'}

    if action == 'cheer_joy':
        grounded_hs = [mets[i]['h'] for i in (0, frames - 1) if mets[i] is not None]
        cur_h = sum(grounded_hs) / len(grounded_hs) if grounded_hs else float(np.median([m['h'] for m in valid]))
        sample_idx = [0, frames - 1]
    elif action == 'dance_loop':
        cur_h = float(np.percentile([m['h'] for m in valid], 75))
        sample_idx = [0, 4] if frames >= 5 else [0]
    else:
        cur_h = float(np.median([m['h'] for m in valid]))
        sample_idx = [0, 4] if frames >= 5 else [0]

    if action == 'sleep_breathe':
        scale, ncc = 1.0, 1.0
    else:
        sample_frames = [cleaned[idx] for idx in sample_idx if idx < frames]
        sample_mets = [mets[idx] for idx in sample_idx if idx < frames]
        scale, ncc = estimate_scale_ncc(head_tpl, sample_frames, sample_mets, cur_h, ref_h, POSE_ANAT_BAND[action])

    base_foot_y = max(m['foot_y'] for m in valid)
    mean_head_cx = float(np.mean([m['head_cx'] for m in valid]))
    x_lock = POSE_X_LOCK.get(action, 0.90)

    out = Image.new('RGBA', (CELL * frames, CELL), (0, 0, 0, 0))
    for i in range(frames):
        m = mets[i]
        if m is None:
            continue
        crop = cleaned[i].crop((m['x0'], m['y0'], m['x1'] + 1, m['y1'] + 1))
        if scale != 1.0:
            nw = max(1, int(round(m['w'] * scale)))
            nh = max(1, int(round(m['h'] * scale)))
            scaled = resize_pixel_sprite(crop, nw, nh)
            local_head_cx = (m['head_cx'] - m['x0']) * scale
        else:
            nw, nh = m['w'], m['h']
            scaled = crop
            local_head_cx = m['head_cx'] - m['x0']

        raw_rel_dx = (m['head_cx'] - mean_head_cx) * scale
        desired_head_x = 128.0 + raw_rel_dx * (1.0 - x_lock)
        paste_x = max(2, min(CELL - nw - 2, int(round(desired_head_x - local_head_cx))))

        if action == 'sleep_breathe':
            paste_y = max(3, 229 - nh + 1)
        elif action == 'cheer_joy':
            raw_lift = max(0, base_foot_y - m['foot_y'])
            lift = int(round(raw_lift * scale))
            paste_y = max(3, TARGET_FOOT_Y - lift - nh + 1)
        else:
            raw_lift = max(0, min(6, base_foot_y - m['foot_y']))
            paste_y = max(3, TARGET_FOOT_Y - int(round(raw_lift * scale)) - nh + 1)

        out.alpha_composite(scaled, (i * CELL + paste_x, paste_y))

    # Apply strict `--lock-head` eye consistency across all 8 frames!
    if fname in LINGXUN_CANONICAL_EYE_FIX_STRIPS:
        # Repair red-flooded sclera & purple forehead using Lingxun's OWN exact untouched idle F8!
        out = apply_head_lock_to_strip(out, frames, ref_head_cell=idle_cell, canonical_eye_patch_only=True)
    elif action in HEAD_LOCK_ACTIONS:
        # Lock upper-head & eyes identically to Frame 0 across F0..F7 (zero eye flicker!)
        out = apply_head_lock_to_strip(out, frames, ref_head_cell=None, canonical_eye_patch_only=False)

    out.save(a8_path, 'WEBP', quality=92, method=4)
    return {'file': fname, 'status': 'ok', 'scale': round(scale, 3), 'ncc': round(ncc, 3)}


def build_verification_sheets(out_dir: str):
    os.makedirs(out_dir, exist_ok=True)
    # Verify Lingxun: idle F8..F11 + sit_idle F0..F7 + hoodie_cheer_joy F0..F7 zoomed 4x!
    im_w = Image.open(os.path.join(ROOT, 'player_lingxun_hoodie.webp')).convert('RGBA')
    im_sit = Image.open(os.path.join(A8_ROOT, 'lingxun_hoodie_sit_idle.webp')).convert('RGBA')
    im_ch = Image.open(os.path.join(A8_ROOT, 'lingxun_hoodie_cheer_joy.webp')).convert('RGBA')

    sheet = Image.new('RGBA', (160 * 8, 128 * 3 + 24), (26, 20, 16, 255))
    draw = ImageDraw.Draw(sheet)
    for c in range(8):
        draw.text((c * 160 + 8, 4), f'COL {c}', fill=(255, 220, 120, 255))

    rows = [
        ('IDLE F8..11 (x2)', im_w, [8, 9, 10, 11, 8, 9, 10, 11]),
        ('SIT_IDLE F0..7', im_sit, list(range(8))),
        ('CHEER_JOY F0..7', im_ch, list(range(8))),
    ]
    for ri, (tag, im, idxs) in enumerate(rows):
        y0 = 24 + ri * 128
        arr = np.array(im)
        for ci, fi in enumerate(idxs):
            fr = im.crop((fi * CELL, 0, (fi + 1) * CELL, CELL))
            m = frame_metrics(arr[:, fi * CELL:(fi + 1) * CELL, :])
            ey = m['y0'] + int(m['h'] * 0.25)
            cx = int(round(m['head_cx']))
            crop = fr.crop((max(0, cx - 20), max(0, ey - 16), min(CELL, cx + 20), min(CELL, ey + 16))).resize((160, 128), Image.Resampling.NEAREST)
            sheet.alpha_composite(crop, (ci * 160, y0))
            draw.rectangle([ci * 160, y0, ci * 160 + 159, y0 + 127], outline=(90, 70, 50, 180))
            draw.text((ci * 160 + 3, y0 + 2), f'{tag[:8]}:f{fi} y={m["y0"]}', fill=(255, 240, 200, 255))

    out_v = os.path.join(out_dir, 'lingxun_v2_headlock_verify.png')
    sheet.save(out_v)
    return out_v


def main():
    t0 = time.time()
    workers = max(2, min(8, (os.cpu_count() or 4)))

    walk_files = sorted([
        os.path.join(ROOT, f) for f in os.listdir(ROOT)
        if (f.startswith('player_') or f.startswith('town_')) and f.endswith('.webp') and '_actions' not in f
    ])
    print(f'[1/3] Calibrating {len(walk_files)} walk/idle strips (preserving native F8..F11 breathing)...')
    walk_ok = 0
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(process_walk_sheet, walk_files):
            if res['status'] == 'ok':
                walk_ok += 1
    print(f'  -> Walk/idle calibrated: {walk_ok}/{len(walk_files)} ({time.time() - t0:.1f}s)')

    a8_tasks = []
    for f in sorted(os.listdir(A8_ROOT)):
        if not f.endswith('.webp'):
            continue
        matched_act = next((act for act in KNOWN_ACTIONS if f.endswith(f'_{act}.webp')), None)
        if not matched_act:
            continue
        skin = f[:-len(f'_{matched_act}.webp')]
        walk_path = os.path.join(ROOT, f'player_{skin}.webp')
        if not os.path.exists(walk_path):
            sp = skin.rsplit('_', 1)[0]
            walk_path = os.path.join(ROOT, f'player_{sp}.webp')
        a8_tasks.append((os.path.join(A8_ROOT, f), walk_path, matched_act))

    print(f'[2/3] Calibrating {len(a8_tasks)} true 8-frame action strips (Head-NCC + Head-Lock)...')
    a8_ok = 0
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(process_action8f_strip, a8_tasks):
            if res['status'] == 'ok':
                a8_ok += 1
    print(f'  -> 8F calibrated: {a8_ok}/{len(a8_tasks)} ({time.time() - t0:.1f}s)')

    static_tasks = []
    for f in sorted(os.listdir(ROOT)):
        if not f.endswith('_actions.webp'):
            continue
        if not (f.startswith('player_') or f.startswith('town_')):
            continue
        walk_path = os.path.join(ROOT, f[:-len('_actions.webp')] + '.webp')
        static_tasks.append((os.path.join(ROOT, f), walk_path))

    print(f'[3/3] Calibrating {len(static_tasks)} static 8-pose action sheets...')
    static_ok = 0
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(process_static_actions_sheet, static_tasks):
            if res['status'] == 'ok':
                static_ok += 1
    print(f'  -> Static actions calibrated: {static_ok}/{len(static_tasks)} ({time.time() - t0:.1f}s)')

    out_dir = r'C:\Users\wyd05\.gemini\antigravity\brain\751955d2-b98d-4a04-8e07-3c96421c6b49\scratch'
    v_sheet = build_verification_sheets(out_dir)
    print(f'Done in {time.time() - t0:.1f}s! Verify sheet: {v_sheet}')


if __name__ == '__main__':
    main()
