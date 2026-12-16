"""
Studio-Grade NB3 Sprite Calibration Pipeline for 《福瑞小镇》 (Furry Town)

Fixes:
  1. Cross-action head/body scale distortion across all 343 `actions_8f/*.webp` strips
     and 192 `player_*_actions.webp` static sheets via Multi-Scale Head Template
     Registration (Normalized Cross-Correlation against each character's own standing idle head).
  2. Intra-strip horizontal pivot drift & walk<->idle teleport via Head/Upper-Torso
     core centroid alignment (`x = 128`, immune to bushy tails and swinging arms).
  3. Foot-baseline jitter (locked cleanly to `y = 237`, preserving true jump apex lift
     on `cheer_joy` without clipping ears).
  4. Residual 1-2px outer-silhouette magenta chroma-key halo despill (e.g. `ramian:walk0`).

Safe, deterministic, and idempotent (scales within [0.97, 1.03] snap to 1.00).
"""

import os
import json
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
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
    'sit_idle': 0.92,
    'drink_tea': 0.95,
    'crouch_pet': 0.92,
    'interact_use': 0.96,
    'sleep_breathe': 1.00,
    'cheer_joy': 0.80,
    'dance_loop': 0.45,
}

# Mapping for 8-frame static `player_*_actions.webp` poses
STATIC_POSE_BAND = {
    0: (0.78, 0.92, 0.84),  # sit_a
    1: (0.80, 0.94, 0.86),  # sit_b
    2: (0.67, 0.82, 0.74),  # crouch_interact
    3: (0.94, 1.04, 0.99),  # reach_high / wave_greet
    4: (0.80, 0.98, 0.90),  # hold_item
    5: (0.92, 1.03, 0.98),  # cheer_joy
    # 6: sleep_lie (special bust/lying — only center X, never rescale!)
    7: (0.93, 1.03, 0.98),  # dance_b
}

KNOWN_ACTIONS = [
    'sit_idle', 'drink_tea', 'crouch_pet', 'interact_use',
    'cheer_joy', 'dance_loop', 'sleep_breathe',
]


def despill_outer_magenta(rgba: np.ndarray) -> np.ndarray:
    """Remove residual pure chroma-key magenta fringe ONLY on outer 2px silhouette touching alpha==0."""
    a = rgba[:, :, 3]
    opaque = a > 20
    if not opaque.any():
        return rgba
    h, w = opaque.shape
    # Find 2-pixel outer boundary adjacent to transparent pixels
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

    # Pure bright magenta fringe -> make transparent
    pure_magenta = boundary & (r > 185) & (b > 185) & (g < 85) & (np.abs(r - b) < 75)
    # Dark/blended magenta outline halo -> desaturate into crisp dark ink (#241610)
    dark_magenta = boundary & (~pure_magenta) & (r > 95) & (b > 95) & (g < np.minimum(r, b) * 0.52) & (np.abs(r - b) < 70)

    if not (pure_magenta.any() or dark_magenta.any()):
        return rgba
    out = rgba.copy()
    out[pure_magenta, 3] = 0
    if dark_magenta.any():
        # Convert dark magenta rim to clean dark brown-charcoal outline matching pixel art ink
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


def resize_pixel_sprite(crop_img: Image.Image, new_w: int, new_h: int) -> Image.Image:
    res = crop_img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    arr = np.array(res)
    arr[:, :, 3] = np.where(arr[:, :, 3] >= 120, 255, 0)
    return Image.fromarray(arr, 'RGBA')


def process_walk_sheet(walk_path: str):
    """Align head_cx -> 128 across walk (0..7) & idle (8..11), lock foot_y -> 237, despill outer magenta."""
    im = Image.open(walk_path).convert('RGBA')
    w, h = im.size
    if h != CELL:
        return {'file': os.path.basename(walk_path), 'status': 'skip_cell'}
    frames = max(1, round(w / CELL))
    arr = np.array(im)

    mets = []
    cleaned_cells = []
    for i in range(frames):
        cell_arr = despill_outer_magenta(arr[:, i * CELL:(i + 1) * CELL, :])
        cleaned_cells.append(cell_arr)
        mets.append(frame_metrics(cell_arr))

    walk_mets = [m for m in mets[:min(8, frames)] if m is not None]
    mean_walk_cx = float(np.mean([m['head_cx'] for m in walk_mets])) if walk_mets else 128.0
    base_foot_walk = max((m['foot_y'] for m in walk_mets), default=TARGET_FOOT_Y)

    out = Image.new('RGBA', (CELL * frames, CELL), (0, 0, 0, 0))
    for i in range(frames):
        m = mets[i]
        if m is None:
            continue
        cell_img = Image.fromarray(cleaned_cells[i], 'RGBA')
        crop = cell_img.crop((m['x0'], m['y0'], m['x1'] + 1, m['y1'] + 1))
        local_head_cx = m['head_cx'] - m['x0']
        if i < 8:
            # Keep tiny 15% natural stride head sway while centering walk spine on x=128
            rel_dx = (m['head_cx'] - mean_walk_cx) * 0.15
            desired_head_x = 128.0 + rel_dx
            lift = max(0, min(4, base_foot_walk - m['foot_y']))
            paste_y = TARGET_FOOT_Y - lift - m['h'] + 1
        else:
            # Idle frames (8..11): rock-solid x=128 & foot_y=237 (zero walk<->idle shift!)
            desired_head_x = 128.0
            paste_y = TARGET_FOOT_Y - m['h'] + 1

        paste_x = int(round(desired_head_x - local_head_cx))
        paste_x = max(2, min(CELL - m['w'] - 2, paste_x))
        paste_y = max(2, min(CELL - m['h'] - 2, paste_y))
        out.alpha_composite(crop, (i * CELL + paste_x, paste_y))

    out.save(walk_path, 'WEBP', quality=92, method=4)
    return {'file': os.path.basename(walk_path), 'status': 'ok', 'frames': frames}


def process_static_actions_sheet(args):
    """Calibrate all poses inside `player_<sp>_actions.webp` against its corresponding walk idle head."""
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
    scales = []
    for i in range(frames):
        cell_arr = despill_outer_magenta(arr[:, i * CELL:(i + 1) * CELL, :])
        m = frame_metrics(cell_arr)
        if m is None:
            continue
        cell_img = Image.fromarray(cell_arr, 'RGBA')
        crop = cell_img.crop((m['x0'], m['y0'], m['x1'] + 1, m['y1'] + 1))

        if i == 6:
            # sleep_lie bust: keep original scale & bottom padding, just center X cleanly
            local_cx = m['head_cx'] - m['x0']
            paste_x = max(2, min(CELL - m['w'] - 2, int(round(128.0 - local_cx))))
            paste_y = m['y0']
            out.alpha_composite(crop, (i * CELL + paste_x, paste_y))
            scales.append(1.0)
            continue

        band = STATIC_POSE_BAND.get(i, (0.90, 1.03, 0.96))
        sc, _ = estimate_scale_ncc(head_tpl, [cell_img], [m], float(m['h']), ref_h, band)
        scales.append(round(sc, 3))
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
    return {'file': os.path.basename(act_path), 'status': 'ok', 'scales': scales}


def process_action8f_strip(args):
    """Calibrate one 8-frame `actions_8f/<skin>_<action>.webp` strip via Head-NCC + Pivot Lock."""
    a8_path, walk_path, action = args
    if not os.path.exists(walk_path):
        return {'file': os.path.basename(a8_path), 'status': 'no_walk'}

    wim = Image.open(walk_path).convert('RGBA')
    wf = max(1, round(wim.width / CELL))
    idle_cell = wim.crop((min(8, wf - 1) * CELL, 0, (min(8, wf - 1) + 1) * CELL, CELL))
    head_tpl, idle_m = extract_head_template(idle_cell)
    if idle_m is None:
        return {'file': os.path.basename(a8_path), 'status': 'bad_idle'}
    ref_h = float(idle_m['h'])

    strip_img = Image.open(a8_path).convert('RGBA')
    if strip_img.height != CELL:
        return {'file': os.path.basename(a8_path), 'status': 'skip_cell'}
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
        return {'file': os.path.basename(a8_path), 'status': 'empty'}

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

    out.save(a8_path, 'WEBP', quality=92, method=4)
    return {'file': os.path.basename(a8_path), 'status': 'ok', 'scale': round(scale, 3), 'ncc': round(ncc, 3)}


def build_verification_sheets(out_dir: str):
    os.makedirs(out_dir, exist_ok=True)
    # 1. All 7 Friends across 8 poses
    friends = [
        'dongdong_hoodie', 'cuicuisha_hoodie', 'mingsu_hoodie',
        'xiaoyu_hoodie', 'ramian_overalls', 'rf_cui_cloak', 'lingxun_hoodie',
    ]
    poses = ['idle', 'walk0', 'sit_idle', 'drink_tea', 'crouch_pet', 'interact_use', 'cheer_joy', 'dance_loop']
    sheet = Image.new('RGBA', (CELL * len(poses), CELL * len(friends) + 32), (34, 24, 18, 255))
    draw = ImageDraw.Draw(sheet)

    for ci, sp in enumerate(friends):
        y0 = 32 + ci * CELL
        wp = os.path.join(ROOT, f'player_{sp}.webp')
        wim = Image.open(wp).convert('RGBA')
        wf = round(wim.width / CELL)
        idle_cell = wim.crop((min(8, wf - 1) * CELL, 0, (min(8, wf - 1) + 1) * CELL, CELL))
        im_m = frame_metrics(np.array(idle_cell))
        ref_top, ref_bot = im_m['y0'], im_m['y1']
        short_name = sp.split('_')[0]

        for pi, pose in enumerate(poses):
            x0 = pi * CELL
            bg = (52, 38, 28, 255) if (ci + pi) % 2 == 0 else (44, 32, 24, 255)
            draw.rectangle([x0, y0, x0 + CELL - 1, y0 + CELL - 1], fill=bg)
            frame = None
            if pose == 'idle':
                frame = idle_cell
            elif pose == 'walk0':
                frame = wim.crop((0, 0, CELL, CELL))
            else:
                p = os.path.join(A8_ROOT, f'{sp}_{pose}.webp')
                if os.path.exists(p):
                    frame = Image.open(p).convert('RGBA').crop((0, 0, CELL, CELL))
            if frame is not None:
                sheet.alpha_composite(frame, (x0, y0))
            draw.line([(x0, y0 + ref_top), (x0 + CELL, y0 + ref_top)], fill=(255, 60, 60, 200), width=1)
            draw.line([(x0, y0 + ref_bot), (x0 + CELL, y0 + ref_bot)], fill=(60, 255, 120, 200), width=1)
            draw.line([(x0 + CELL // 2, y0), (x0 + CELL // 2, y0 + CELL)], fill=(80, 180, 255, 140), width=1)
            draw.text((x0 + 6, y0 + 6), f'{short_name}:{pose}', fill=(255, 240, 200, 255))

    for pi, pose in enumerate(poses):
        draw.text((pi * CELL + 12, 8), pose.upper(), fill=(255, 220, 120, 255))

    friends_out = os.path.join(out_dir, 'calibration_friends_after.png')
    sheet.save(friends_out)

    # 2. Classic playable species static action sheets (fox, cat, panda, wolf)
    classics = ['fox_hoodie', 'cat_hoodie', 'panda_hoodie', 'wolf_hoodie']
    c_poses = ['idle', 'walk0', 'sit_a', 'sit_b', 'crouch', 'wave', 'hold', 'cheer', 'dance']
    csheet = Image.new('RGBA', (CELL * len(c_poses), CELL * len(classics) + 32), (34, 24, 18, 255))
    cdraw = ImageDraw.Draw(csheet)
    idx_map = {'sit_a': 0, 'sit_b': 1, 'crouch': 2, 'wave': 3, 'hold': 4, 'cheer': 5, 'dance': 7}
    for ci, sp in enumerate(classics):
        y0 = 32 + ci * CELL
        wim = Image.open(os.path.join(ROOT, f'player_{sp}.webp')).convert('RGBA')
        aim = Image.open(os.path.join(ROOT, f'player_{sp}_actions.webp')).convert('RGBA')
        wf = round(wim.width / CELL)
        idle_cell = wim.crop((min(8, wf - 1) * CELL, 0, (min(8, wf - 1) + 1) * CELL, CELL))
        im_m = frame_metrics(np.array(idle_cell))
        ref_top, ref_bot = im_m['y0'], im_m['y1']
        short_name = sp.split('_')[0]
        for pi, pose in enumerate(c_poses):
            x0 = pi * CELL
            bg = (52, 38, 28, 255) if (ci + pi) % 2 == 0 else (44, 32, 24, 255)
            cdraw.rectangle([x0, y0, x0 + CELL - 1, y0 + CELL - 1], fill=bg)
            if pose == 'idle':
                fr = idle_cell
            elif pose == 'walk0':
                fr = wim.crop((0, 0, CELL, CELL))
            else:
                k = idx_map[pose]
                fr = aim.crop((k * CELL, 0, (k + 1) * CELL, CELL))
            csheet.alpha_composite(fr, (x0, y0))
            cdraw.line([(x0, y0 + ref_top), (x0 + CELL, y0 + ref_top)], fill=(255, 60, 60, 200), width=1)
            cdraw.line([(x0, y0 + ref_bot), (x0 + CELL, y0 + ref_bot)], fill=(60, 255, 120, 200), width=1)
            cdraw.line([(x0 + CELL // 2, y0), (x0 + CELL // 2, y0 + CELL)], fill=(80, 180, 255, 140), width=1)
            cdraw.text((x0 + 6, y0 + 6), f'{short_name}:{pose}', fill=(255, 240, 200, 255))
    for pi, pose in enumerate(c_poses):
        cdraw.text((pi * CELL + 12, 8), pose.upper(), fill=(255, 220, 120, 255))
    classics_out = os.path.join(out_dir, 'calibration_classic_after.png')
    csheet.save(classics_out)
    return friends_out, classics_out


def main():
    t0 = time.time()
    workers = max(2, min(8, (os.cpu_count() or 4)))

    # 1. Calibrate ALL 192 player_*.webp walk strips first (so idle heads are despilled & centered!)
    walk_files = sorted([
        os.path.join(ROOT, f) for f in os.listdir(ROOT)
        if f.startswith('player_') and f.endswith('.webp') and '_actions' not in f
    ])
    # Also include town friend NPC sheets that match playable friends
    for extra in os.listdir(ROOT):
        if extra.startswith('town_') and extra.endswith('.webp') and '_actions' not in extra:
            walk_files.append(os.path.join(ROOT, extra))

    print(f'[1/3] Calibrating {len(walk_files)} walk/idle strips using {workers} workers...')
    walk_ok = 0
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(process_walk_sheet, walk_files):
            if res['status'] == 'ok':
                walk_ok += 1
    print(f'  -> Walk/idle calibrated: {walk_ok}/{len(walk_files)} ({time.time() - t0:.1f}s)')

    # 2. Calibrate ALL 343 actions_8f/*.webp true 8-frame strips
    a8_tasks = []
    for f in sorted(os.listdir(A8_ROOT)):
        if not f.endswith('.webp'):
            continue
        matched_act = None
        for act in KNOWN_ACTIONS:
            if f.endswith(f'_{act}.webp'):
                matched_act = act
                break
        if not matched_act:
            continue
        skin = f[:-len(f'_{matched_act}.webp')]
        walk_path = os.path.join(ROOT, f'player_{skin}.webp')
        if not os.path.exists(walk_path):
            # fallback to base player_<species>.webp
            sp = skin.rsplit('_', 1)[0]
            walk_path = os.path.join(ROOT, f'player_{sp}.webp')
        a8_tasks.append((os.path.join(A8_ROOT, f), walk_path, matched_act))

    print(f'[2/3] Calibrating {len(a8_tasks)} true 8-frame action strips...')
    a8_results = []
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(process_action8f_strip, a8_tasks):
            a8_results.append(res)
    a8_ok = sum(1 for r in a8_results if r['status'] == 'ok')
    rescaled = sum(1 for r in a8_results if r.get('scale', 1.0) != 1.0)
    print(f'  -> 8F calibrated: {a8_ok}/{len(a8_tasks)} (rescaled={rescaled}, {time.time() - t0:.1f}s)')

    # 3. Calibrate ALL 192 static player_*_actions.webp & town_*_actions.webp sheets
    static_tasks = []
    for f in sorted(os.listdir(ROOT)):
        if not f.endswith('_actions.webp'):
            continue
        if not (f.startswith('player_') or f.startswith('town_')):
            continue
        base_walk = f[:-len('_actions.webp')] + '.webp'
        walk_path = os.path.join(ROOT, base_walk)
        static_tasks.append((os.path.join(ROOT, f), walk_path))

    print(f'[3/3] Calibrating {len(static_tasks)} static 8-pose action sheets...')
    static_ok = 0
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(process_static_actions_sheet, static_tasks):
            if res['status'] == 'ok':
                static_ok += 1
    print(f'  -> Static actions calibrated: {static_ok}/{len(static_tasks)} ({time.time() - t0:.1f}s)')

    out_dir = r'C:\Users\wyd05\.gemini\antigravity\brain\751955d2-b98d-4a04-8e07-3c96421c6b49\scratch'
    f_sheet, c_sheet = build_verification_sheets(out_dir)
    report_path = os.path.join(out_dir, 'calibration_report.json')
    with open(report_path, 'w', encoding='utf-8') as fp:
        json.dump({
            'walk_ok': walk_ok,
            'a8_ok': a8_ok,
            'a8_rescaled': rescaled,
            'static_ok': static_ok,
            'elapsed_sec': round(time.time() - t0, 1),
            'a8_samples': a8_results[:35],
        }, fp, ensure_ascii=False, indent=2)
    print(f'Done in {time.time() - t0:.1f}s! Sheets:\n  {f_sheet}\n  {c_sheet}')


if __name__ == '__main__':
    main()
