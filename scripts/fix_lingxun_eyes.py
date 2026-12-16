"""
Surgical Sclera & Ruby-Iris Restoration Script for 凌巽 (Lingxun).

Fixes frames where GPT/NB3 over-filled Lingxun's eye sockets with solid red
(leaving little or no white sclera and missing pupil/catchlight definition).
Strictly constrained to the eye-socket band below the forehead/horns and above
the white cheek fur, so Lingxun's red horns and outfits are never touched.
"""

import os
from collections import deque
from PIL import Image
import numpy as np

ROOT = r'd:\Gemini\work\personal\client\public\sprites\nb3'
A8_ROOT = os.path.join(ROOT, 'actions_8f')
CELL = 256


def find_connected_components(mask: np.ndarray):
    h, w = mask.shape
    visited = np.zeros_like(mask, dtype=bool)
    comps = []
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not visited[y, x]:
                q = deque([(y, x)])
                visited[y, x] = True
                pts = []
                while q:
                    cy, cx = q.popleft()
                    pts.append((cy, cx))
                    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                comps.append(pts)
    return comps


def fix_lingxun_frame_eyes(rgba: np.ndarray) -> tuple[np.ndarray, bool]:
    a = rgba[:, :, 3] > 20
    if not a.any():
        return rgba, False
    ys, xs = np.where(a)
    y0, y1 = int(ys.min()), int(ys.max())
    h = y1 - y0 + 1
    if h < 80:
        return rgba, False

    head_band = a[y0 + int(h * 0.08):y0 + int(h * 0.42), :]
    head_cx = float(np.where(head_band)[1].mean()) if head_band.any() else 128.0

    ey_min = max(0, y0 + int(h * 0.19))
    ey_max = min(CELL - 1, y0 + int(h * 0.39))
    ex_min = max(0, int(head_cx - 26))
    ex_max = min(CELL - 1, int(head_cx + 34))

    sub = rgba[ey_min:ey_max + 1, ex_min:ex_max + 1, :]
    r = sub[:, :, 0].astype(np.int16)
    g = sub[:, :, 1].astype(np.int16)
    b = sub[:, :, 2].astype(np.int16)
    sa = sub[:, :, 3] > 120

    red_mask = sa & (r > 105) & ((r - g) > 42) & ((r - b) > 38)
    comps = find_connected_components(red_mask)
    if not comps:
        return rgba, False

    eye_blobs = []
    for pts in comps:
        if len(pts) < 8 or len(pts) > 110:
            continue
        pys = [p[0] + ey_min for p in pts]
        pxs = [p[1] + ex_min for p in pts]
        by0, by1 = min(pys), max(pys)
        bx0, bx1 = min(pxs), max(pxs)
        bh = by1 - by0 + 1
        if by0 <= ey_min + 2 and bh >= 10:
            continue
        check_y0 = min(CELL - 1, by1 + 1)
        check_y1 = min(CELL, by1 + 9)
        below = rgba[check_y0:check_y1, max(0, bx0 - 2):min(CELL, bx1 + 3), :]
        if below.size == 0:
            continue
        br, bg, bb, ba = below[:, :, 0], below[:, :, 1], below[:, :, 2], below[:, :, 3]
        white_below = ((ba > 120) & (br > 175) & (bg > 180) & (bb > 185)).sum()
        if white_below < 6:
            continue
        eye_blobs.append((bx0, by0, bx1, by1, pts))

    if not eye_blobs:
        return rgba, False

    eye_blobs.sort(key=lambda e: e[0])
    if len(eye_blobs) > 2:
        eye_blobs.sort(key=lambda e: len(e[4]), reverse=True)
        eye_blobs = sorted(eye_blobs[:2], key=lambda e: e[0])

    out = rgba.copy()
    modified = False
    for idx, (bx0, by0, bx1, by1, pts) in enumerate(eye_blobs):
        bw = bx1 - bx0 + 1
        left_strip = out[by0:by1 + 1, max(0, bx0 - 4):bx0, :]
        existing_sclera_cols = 0
        if left_strip.size > 0:
            lr, lg, lb, la = left_strip[:, :, 0], left_strip[:, :, 1], left_strip[:, :, 2], left_strip[:, :, 3]
            is_white = (la > 120) & (lr > 205) & (lg > 205) & (lb > 210)
            existing_sclera_cols = int((is_white.sum(axis=0) >= 2).sum())

        is_near_eye = (idx == 0)
        target_sclera = 3 if is_near_eye else 1
        need_carve = max(0, target_sclera - existing_sclera_cols)
        if is_near_eye and bw >= 8:
            need_carve = max(need_carve, min(4, bw - 5))
        elif (not is_near_eye) and bw >= 6:
            need_carve = max(need_carve, min(2, bw - 4))

        pts_set = set((p[0] + ey_min, p[1] + ex_min) for p in pts)

        if need_carve > 0:
            carve_x_limit = bx0 + need_carve
            for py, px in pts_set:
                if px < carve_x_limit:
                    if py <= by0 + 1:
                        out[py, px] = [212, 224, 238, 255]
                    else:
                        out[py, px] = [248, 250, 254, 255]
            modified = True

        iris_pts = [(py, px) for (py, px) in pts_set if px >= bx0 + need_carve]
        if len(iris_pts) >= 6:
            iys = [p[0] for p in iris_pts]
            ixs = [p[1] for p in iris_pts]
            ix0, ix1 = min(ixs), max(ixs)
            iy0, iy1 = min(iys), max(iys)
            iw, ih = ix1 - ix0 + 1, iy1 - iy0 + 1
            icx = (ix0 + ix1) // 2
            icy = (iy0 + iy1) // 2

            for py, px in iris_pts:
                if py == iy0:
                    out[py, px] = [125, 18, 28, 255]
                elif py == iy1:
                    out[py, px] = [235, 58, 66, 255]

            pw = 2 if iw >= 5 else 1
            ph = max(2, min(4, ih - 2))
            p_x0 = icx - (pw // 2) + (1 if iw >= 6 else 0)
            p_y0 = icy - (ph // 2)
            for py in range(p_y0, p_y0 + ph):
                for px in range(p_x0, p_x0 + pw):
                    if (py, px) in pts_set and px >= bx0 + need_carve:
                        out[py, px] = [42, 8, 16, 255]

            hx0 = ix0 + (1 if iw >= 5 else 0)
            hy0 = iy0 + 1
            hw = 2 if (is_near_eye and iw >= 5) else 1
            hh = 2 if ih >= 6 else 1
            for py in range(hy0, hy0 + hh):
                for px in range(hx0, hx0 + hw):
                    if (py, px) in pts_set and px >= bx0 + need_carve:
                        out[py, px] = [255, 255, 255, 255]
            modified = True

    return out, modified


def process_sheet(path: str) -> tuple[int, int]:
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    if h != CELL:
        return 0, 0
    frames = max(1, round(w / CELL))
    arr = np.array(im)
    fixed_frames = 0
    for i in range(frames):
        # Skip sleep_breathe and closed-eye blink frame 11
        if 'sleep_breathe' in os.path.basename(path):
            continue
        if frames == 12 and i == 11:
            continue
        if '_actions.webp' in path and i == 6:
            continue
        cell = arr[:, i * CELL:(i + 1) * CELL, :]
        fixed, changed = fix_lingxun_frame_eyes(cell)
        if changed:
            arr[:, i * CELL:(i + 1) * CELL, :] = fixed
            fixed_frames += 1

    if fixed_frames > 0:
        Image.fromarray(arr, 'RGBA').save(path, 'WEBP', quality=92, method=4)
    return fixed_frames, frames


def main():
    targets = []
    for f in sorted(os.listdir(ROOT)):
        if 'lingxun' in f and f.endswith('.webp'):
            targets.append(os.path.join(ROOT, f))
    for f in sorted(os.listdir(A8_ROOT)):
        if f.startswith('lingxun_') and f.endswith('.webp'):
            targets.append(os.path.join(A8_ROOT, f))

    total_files = 0
    total_fixed_frames = 0
    total_frames = 0
    for p in targets:
        ff, tf = process_sheet(p)
        if ff > 0:
            total_files += 1
        total_fixed_frames += ff
        total_frames += tf
    print(f'Processed {len(targets)} Lingxun sheets: updated {total_files} files, fixed {total_fixed_frames}/{total_frames} frames.')


if __name__ == '__main__':
    main()
