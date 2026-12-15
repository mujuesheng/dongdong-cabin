"""
8-Frame 2-Bone IK Action Storyboard Generator for 《东东的小屋》
================================================================
Builds 8 clean-room 4x2 (2048x1024, 512x512 per cell) pure-#FF00FF magenta
2-Bone IK greyscale mannequin storyboard cards for GPT 6.3 Astra / NB3
character skinning!

Color Limb-Coding (matching nb3-pixel-character-craft CC0 convention):
  - #121216 Pitch Charcoal : 1px closed outer outline + internal depth creases + eyes
  - #D8DCE3 Bright Silver  : Character's RIGHT arm & RIGHT leg + upper chest
  - #5E626B Deep Slate     : Character's LEFT arm & LEFT leg
  - #9C9FA6 Mid Grey       : Head & waist/pelvis belt
  - #FDE68A Warm Cream     : Handheld cup prop ONLY on drink_tea

Outputs:
  d:\Gemini\work\personal\assets_inbox\_storyboards_8f\
    sb_8f_<action>.png           (2048x1024 pure #FF00FF 4x2 storyboard card for GPT!)
    _previews/anim_<action>.gif  (animated 8fps GIF preview for human motion check!)
    _qa_all_8_storyboards.png    (8-row visual QA sheet with red/blue/green alignment guides!)
"""

import math
import os
import numpy as np
from PIL import Image, ImageDraw

OUT_DIR = r"d:\Gemini\work\personal\assets_inbox\_storyboards_8f"
PREV_DIR = os.path.join(OUT_DIR, "_previews")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREV_DIR, exist_ok=True)

# 4-tone neutral greyscale limb-coding palette + warm prop accent
COL_OUTLINE = (18, 18, 22, 255)      # #121216
COL_LEFT    = (94, 98, 107, 255)     # #5E626B (character's LEFT arm & leg)
COL_MID     = (156, 160, 166, 255)   # #9C9FA6 (head & waist)
COL_RIGHT   = (216, 220, 227, 255)   # #D8DCE3 (character's RIGHT arm & leg + chest)
COL_PROP    = (253, 230, 138, 255)   # #FDE68A (handheld tea/milk cup ONLY)
COL_MAGENTA = (255, 0, 255, 255)

PID_NONE  = 0
PID_HEAD  = 1
PID_CHEST = 2
PID_WAIST = 3
PID_R_ARM = 4
PID_L_ARM = 5
PID_R_LEG = 6
PID_L_LEG = 7
PID_PROP  = 9

# Native virtual resolution: 128x128 cell (exact 2x studio_64 proportions -> upscaled 4x nearest to 512x512!)
# ~2.75-head cute Kemono proportion matching Dongdong / CuiCuiSha / MingSu / Lingxun!
CELL = 128
FOOT_Y = 114.0
PITCH_SIN = 0.22  # gentle 2.5D side-scrolling oblique angle matching our game scenes!

CFG = {
    "head_rx": 16.5, "head_ry": 15.8, "head_rz": 15.6,
    "head_y": 87.0,
    "chest_rx": 12.8, "chest_ry": 12.4, "chest_rz": 10.6, "chest_y": 58.0,
    "waist_rx": 12.2, "waist_ry": 8.4, "waist_rz": 10.2, "waist_y": 44.0,
    "hip_y": 36.0, "hip_x": 6.8,
    "sh_y": 63.5, "sh_x": 14.2,
    "upper_arm": 14.0, "fore_arm": 13.0, "arm_ra": 5.4, "arm_rb": 4.4, "hand_r": 4.8,
    "thigh": 16.5, "shin": 15.5,
    "leg_ra": 6.6, "leg_rb": 5.4, "ankle_r": 4.6, "foot_r": 5.2, "toe_len": 5.6, "ankle_y0": 5.4,
    "crease_dz": 4.5,
}


def local_to_world(lx, ly, lz, yaw_rad):
    sy, cy = math.sin(yaw_rad), math.cos(yaw_rad)
    return lz * sy + lx * cy, ly, lz * cy - lx * sy


def solve_2bone_ik_3d(root, target, L1, L2, bend_dir=(0.0, 0.0, 1.0)):
    """Exact analytic 3D 2-bone IK bending cleanly toward bend_dir (e.g. +Z for knees, -Z/+X for elbows)."""
    rx, ry, rz = root
    tx, ty, tz = target
    dx, dy, dz = tx - rx, ty - ry, tz - rz
    d = math.sqrt(dx * dx + dy * dy + dz * dz)
    max_d = (L1 + L2) * 0.994
    min_d = abs(L1 - L2) + 0.8
    if d < 1e-5:
        d = 1e-5
    if d > max_d:
        s = max_d / d
        dx, dy, dz = dx * s, dy * s, dz * s
        target = (rx + dx, ry + dy, rz + dz)
        d = max_d
    elif d < min_d:
        s = min_d / d
        dx, dy, dz = dx * s, dy * s, dz * s
        target = (rx + dx, ry + dy, rz + dz)
        d = min_d

    ux, uy, uz = dx / d, dy / d, dz / d
    bx, by, bz = bend_dir
    # Project bend_dir orthogonal to bone axis u
    dot = bx * ux + by * uy + bz * uz
    px, py, pz = bx - dot * ux, by - dot * uy, bz - dot * uz
    plen = math.sqrt(px * px + py * py + pz * pz)
    if plen < 1e-5:
        px, py, pz = 0.0, 0.0, 1.0
        dot = px * ux + py * uy + pz * uz
        px, py, pz = px - dot * ux, py - dot * uy, pz - dot * uz
        plen = max(1e-5, math.sqrt(px * px + py * py + pz * pz))
    px, py, pz = px / plen, py / plen, pz / plen

    cos_a = max(-1.0, min(1.0, (L1 * L1 + d * d - L2 * L2) / (2.0 * L1 * d)))
    sin_a = math.sqrt(max(0.0, 1.0 - cos_a * cos_a))
    mid = (
        rx + L1 * (ux * cos_a + px * sin_a),
        ry + L1 * (uy * cos_a + py * sin_a),
        rz + L1 * (uz * cos_a + pz * sin_a),
    )
    return mid, target


class PixelZCanvas:
    def __init__(self, cell=CELL, foot_y=FOOT_Y, pitch_sin=PITCH_SIN):
        self.w = cell
        self.h = cell
        self.cx = cell * 0.5
        self.foot_y = foot_y
        self.psin = pitch_sin
        self.pcos = math.sqrt(1.0 - pitch_sin * pitch_sin)
        self.zbuf = np.full((cell, cell), -1e9, dtype=np.float32)
        self.pbuf = np.zeros((cell, cell), dtype=np.uint8)
        self.cbuf = np.zeros((cell, cell, 4), dtype=np.uint8)

    def project(self, wx, wy, wz):
        sx = self.cx + wx
        sy = self.foot_y - wy * self.pcos + wz * self.psin
        depth = wz * self.pcos + wy * self.psin
        return sx, sy, depth

    def draw_ellipsoid(self, p0, rx, ry, rz, yaw_rad, pid, col, z_bias=0.0):
        wx0, wy0, wz0 = local_to_world(p0[0], p0[1], p0[2], yaw_rad)
        sx0, sy0, d0 = self.project(wx0, wy0, wz0)
        rmax = max(rx, ry, rz) + 2.0
        x0 = max(2, int(math.floor(sx0 - rmax)))
        x1 = min(self.w - 3, int(math.ceil(sx0 + rmax)))
        y0 = max(2, int(math.floor(sy0 - rmax)))
        y1 = min(self.h - 3, int(math.ceil(sy0 + rmax)))
        if x0 > x1 or y0 > y1:
            return

        sy_w, cy_w = math.sin(yaw_rad), math.cos(yaw_rad)
        vx_l = -self.pcos * sy_w
        vy_l = self.psin
        vz_l = self.pcos * cy_w
        inv_rx2, inv_ry2, inv_rz2 = 1.0 / (rx * rx), 1.0 / (ry * ry), 1.0 / (rz * rz)
        A = vx_l * vx_l * inv_rx2 + vy_l * vy_l * inv_ry2 + vz_l * vz_l * inv_rz2

        xs = (np.arange(x0, x1 + 1, dtype=np.float32) + 0.5) - sx0
        ys = (np.arange(y0, y1 + 1, dtype=np.float32) + 0.5) - sy0
        dx_s, dy_s = np.meshgrid(xs, ys)
        dwx = dx_s
        dwy = -dy_s * self.pcos
        dwz = dy_s * self.psin
        ox = dwx * cy_w - dwz * sy_w
        oy = dwy
        oz = dwx * sy_w + dwz * cy_w
        B = 2.0 * (ox * vx_l * inv_rx2 + oy * vy_l * inv_ry2 + oz * vz_l * inv_rz2)
        C = ox * ox * inv_rx2 + oy * oy * inv_ry2 + oz * oz * inv_rz2 - 1.0
        disc = B * B - 4.0 * A * C
        hit = disc >= 0.0
        if not np.any(hit):
            return
        t_hit = np.zeros_like(disc)
        t_hit[hit] = (-B[hit] + np.sqrt(disc[hit])) / (2.0 * A)
        z_hit = d0 + t_hit + z_bias
        sub_z = self.zbuf[y0:y1 + 1, x0:x1 + 1]
        upd = hit & (z_hit > sub_z)
        if np.any(upd):
            sub_z[upd] = z_hit[upd]
            self.pbuf[y0:y1 + 1, x0:x1 + 1][upd] = pid
            self.cbuf[y0:y1 + 1, x0:x1 + 1][upd] = col

    def draw_capsule(self, pa, pb, ra, rb, yaw_rad, pid, col, z_bias=0.0, steps=16):
        for i in range(steps + 1):
            u = i / float(steps)
            px = pa[0] + (pb[0] - pa[0]) * u
            py = pa[1] + (pb[1] - pa[1]) * u
            pz = pa[2] + (pb[2] - pa[2]) * u
            r = ra + (rb - ra) * u
            self.draw_ellipsoid((px, py, pz), r, r, r, yaw_rad, pid, col, z_bias=z_bias)

    def finalize(self, head_c, yaw_rad, eyes_closed=False, eye_shift=(0, 0)):
        mask = self.pbuf > 0
        out = self.cbuf.copy()

        # 2px bold outer outline at 128x128 (= crisp 1px studio_64 outline weight!)
        dil1 = (
            np.roll(mask, 1, 0) | np.roll(mask, -1, 0)
            | np.roll(mask, 1, 1) | np.roll(mask, -1, 1)
        )
        dil2 = (
            np.roll(dil1, 1, 0) | np.roll(dil1, -1, 0)
            | np.roll(dil1, 1, 1) | np.roll(dil1, -1, 1)
        )
        outer_ring = dil2 & (~mask)

        # Clean internal depth creases between distinct body parts
        crease = np.zeros((self.h, self.w), dtype=bool)
        dz_thr = CFG["crease_dz"]
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0), (0, 2), (2, 0)):
            p_nb = np.roll(np.roll(self.pbuf, dy, axis=0), dx, axis=1)
            z_nb = np.roll(np.roll(self.zbuf, dy, axis=0), dx, axis=1)
            diff_part = mask & (p_nb > 0) & (p_nb != self.pbuf)
            chest_waist = (
                ((self.pbuf == PID_CHEST) & (p_nb == PID_WAIST))
                | ((self.pbuf == PID_WAIST) & (p_nb == PID_CHEST))
            )
            head_chin = (self.pbuf != PID_HEAD) & (p_nb == PID_HEAD) & (dy < 0) & (z_nb > self.zbuf + 1.5)
            limb_sep = diff_part & (~chest_waist) & (z_nb > self.zbuf + dz_thr)
            crease |= (head_chin | limb_sep)

        out[crease] = COL_OUTLINE
        out[outer_ring] = COL_OUTLINE

        # Deterministic pixel eyes anchored on head center
        hwx, hwy, hwz = local_to_world(head_c[0], head_c[1], head_c[2], yaw_rad)
        hsx, hsy, _ = self.project(hwx, hwy, hwz)
        hcx = int(round(hsx)) + eye_shift[0]
        hcy = int(round(hsy)) + eye_shift[1]
        # Horizontal eye offset depends on yaw (facing slightly right -> eyes shifted right)
        yaw_deg = math.degrees(yaw_rad)
        if abs(yaw_deg) < 8:
            eye_offsets = [(-6, 1), (4, 1)]
        else:
            eye_offsets = [(-2, 1), (7, 1)]
        for ex, ey in eye_offsets:
            ix, iy = hcx + ex, hcy + ey
            if eyes_closed:
                # Peaceful horizontal closed-eye lash (5x2)
                if 3 <= ix < self.w - 6 and 3 <= iy < self.h - 4:
                    if np.all(self.pbuf[iy:iy + 2, ix:ix + 5] == PID_HEAD):
                        out[iy:iy + 2, ix:ix + 5] = COL_OUTLINE
            else:
                # Crisp vertical oval eyes (3x5)
                if 3 <= ix < self.w - 5 and 3 <= iy < self.h - 7:
                    if np.all(self.pbuf[iy:iy + 5, ix:ix + 3] == PID_HEAD):
                        out[iy:iy + 5, ix:ix + 3] = COL_OUTLINE

        return Image.fromarray(out, "RGBA")


def draw_humanoid_pose(
    cv: PixelZCanvas,
    yaw_rad: float,
    head_c,
    chest_c,
    waist_c,
    r_sh, r_hand, r_elbow_hint,
    l_sh, l_hand, l_elbow_hint,
    r_hip, r_ankle, r_knee_hint,
    l_hip, l_ankle, l_knee_hint,
    r_toe_off=(0.0, 0.0, 5.6),
    l_toe_off=(0.0, 0.0, 5.6),
    cup_pos=None,
    cup_tilt_z=0.0,
):
    # Legs (2-Bone IK guarantees zero rubber-leg stretching!)
    r_knee, r_ank = solve_2bone_ik_3d(r_hip, r_ankle, CFG["thigh"], CFG["shin"], r_knee_hint)
    l_knee, l_ank = solve_2bone_ik_3d(l_hip, l_ankle, CFG["thigh"], CFG["shin"], l_knee_hint)

    # Arms (2-Bone IK)
    r_elb, r_hnd = solve_2bone_ik_3d(r_sh, r_hand, CFG["upper_arm"], CFG["fore_arm"], r_elbow_hint)
    l_elb, l_hnd = solve_2bone_ik_3d(l_sh, l_hand, CFG["upper_arm"], CFG["fore_arm"], l_elbow_hint)

    # Torso & Head
    cv.draw_ellipsoid(waist_c, CFG["waist_rx"], CFG["waist_ry"], CFG["waist_rz"], yaw_rad, PID_WAIST, COL_MID)
    cv.draw_ellipsoid(chest_c, CFG["chest_rx"], CFG["chest_ry"], CFG["chest_rz"], yaw_rad, PID_CHEST, COL_RIGHT)
    cv.draw_ellipsoid(head_c, CFG["head_rx"], CFG["head_ry"], CFG["head_rz"], yaw_rad, PID_HEAD, COL_MID, z_bias=0.6)

    # Right Leg (Bright Silver)
    cv.draw_capsule(r_hip, r_knee, CFG["leg_ra"], CFG["leg_rb"], yaw_rad, PID_R_LEG, COL_RIGHT)
    cv.draw_capsule(r_knee, r_ank, CFG["leg_rb"], CFG["ankle_r"], yaw_rad, PID_R_LEG, COL_RIGHT)
    r_toe = (r_ank[0] + r_toe_off[0], r_ank[1] + r_toe_off[1], r_ank[2] + r_toe_off[2])
    cv.draw_capsule(r_ank, r_toe, CFG["foot_r"], CFG["foot_r"] * 0.85, yaw_rad, PID_R_LEG, COL_RIGHT)

    # Left Leg (Deep Slate)
    cv.draw_capsule(l_hip, l_knee, CFG["leg_ra"], CFG["leg_rb"], yaw_rad, PID_L_LEG, COL_LEFT)
    cv.draw_capsule(l_knee, l_ank, CFG["leg_rb"], CFG["ankle_r"], yaw_rad, PID_L_LEG, COL_LEFT)
    l_toe = (l_ank[0] + l_toe_off[0], l_ank[1] + l_toe_off[1], l_ank[2] + l_toe_off[2])
    cv.draw_capsule(l_ank, l_toe, CFG["foot_r"], CFG["foot_r"] * 0.85, yaw_rad, PID_L_LEG, COL_LEFT)

    # Right Arm (Bright Silver)
    cv.draw_capsule(r_sh, r_elb, CFG["arm_ra"], CFG["arm_rb"], yaw_rad, PID_R_ARM, COL_RIGHT)
    cv.draw_capsule(r_elb, r_hnd, CFG["arm_rb"], CFG["hand_r"], yaw_rad, PID_R_ARM, COL_RIGHT)
    cv.draw_ellipsoid(r_hnd, CFG["hand_r"], CFG["hand_r"], CFG["hand_r"], yaw_rad, PID_R_ARM, COL_RIGHT)

    # Left Arm (Deep Slate)
    cv.draw_capsule(l_sh, l_elb, CFG["arm_ra"], CFG["arm_rb"], yaw_rad, PID_L_ARM, COL_LEFT)
    cv.draw_capsule(l_elb, l_hnd, CFG["arm_rb"], CFG["hand_r"], yaw_rad, PID_L_ARM, COL_LEFT)
    cv.draw_ellipsoid(l_hnd, CFG["hand_r"], CFG["hand_r"], CFG["hand_r"], yaw_rad, PID_L_ARM, COL_LEFT)

    # Optional handheld tea/milk mug prop (ONLY for drink_tea!)
    if cup_pos is not None:
        cx, cy, cz = cup_pos
        cv.draw_capsule(
            (cx, cy - 4.5, cz),
            (cx, cy + 4.5, cz + cup_tilt_z),
            5.8, 6.2, yaw_rad, PID_PROP, COL_PROP, z_bias=2.5, steps=10
        )


def render_action_frame(action_id: str, f: int) -> Image.Image:
    ang = 2.0 * math.pi * (f / 8.0)
    s = math.sin(ang)
    c = math.cos(ang)

    # Default standing reference anchors (local character space: +X = char left, -X = char right, +Y = up, +Z = forward)
    # Wait: in local_to_world with yaw=+22 deg, +Z projects right-down, -X projects left, +X projects right.
    # So char RIGHT side is -X (closer to camera on left when yaw>0, wait: let's keep char RIGHT = -X so facing 3/4 Right shows bright silver right arm/leg on viewer's left/front cleanly!)
    yaw_rad = math.radians(24.0)
    cv = PixelZCanvas(CELL, FOOT_Y, PITCH_SIN)
    eyes_closed = False
    eye_shift = (0, 0)

    if action_id == "sit_idle":
        # 3/4 Right seated on invisible chair/bench (yaw=36 deg gives unmistakable L-shaped seated legs!)
        yaw_rad = math.radians(36.0)
        bob = 1.6 * s
        sw_r = 5.2 * math.sin(ang)
        sw_l = 5.2 * math.sin(ang + math.pi)
        waist_c = (0.0, 26.5 + bob * 0.4, -5.0)
        chest_c = (0.0, 40.0 + bob, -4.0)
        head_c  = (0.0, 68.5 + bob * 1.15, -2.5)
        r_sh = (-13.5, 45.5 + bob, -3.0)
        l_sh = ( 13.5, 45.5 + bob, -3.0)
        r_hip = (-6.8, 22.0, -3.0)
        l_hip = ( 6.8, 22.0, -3.0)
        # Seated feet gently dangling/tapping softly
        r_ankle = (-7.0, 6.2 + max(0.0, sw_r * 0.45), 14.5 + sw_r)
        l_ankle = ( 7.0, 6.2 + max(0.0, sw_l * 0.45), 14.5 + sw_l)
        # Hands resting calmly on thighs (ZERO waving!)
        r_hand = (-8.5, 29.0 + bob * 0.6, 13.5)
        l_hand = ( 8.5, 29.0 + bob * 0.6, 13.5)
        draw_humanoid_pose(
            cv, yaw_rad, head_c, chest_c, waist_c,
            r_sh, r_hand, (-1.0, -0.3, -0.6),
            l_sh, l_hand, ( 1.0, -0.3, -0.6),
            r_hip, r_ankle, (0.0, 0.35, 1.0),
            l_hip, l_ankle, (0.0, 0.35, 1.0),
        )

    elif action_id == "drink_tea":
        # Seated sipping warm tea/milk cup (yaw=36 deg for crystal-clear seated L-legs + mug silhouette!)
        yaw_rad = math.radians(36.0)
        lift_curve = [0.0, 0.32, 0.78, 1.00, 1.00, 0.68, 0.22, 0.0]
        lv = lift_curve[f]
        bob = 1.4 * lv
        head_tilt_z = -2.4 * lv
        eyes_closed = f in (3, 4)
        waist_c = (0.0, 26.5, -5.0)
        chest_c = (0.0, 40.2 + bob * 0.6, -3.5 + 1.5 * lv)
        head_c  = (0.0, 68.5 + bob, -2.0 + head_tilt_z)
        r_sh = (-13.5, 45.5 + bob * 0.5, -2.5)
        l_sh = ( 13.5, 45.5 + bob * 0.5, -2.5)
        r_hip = (-6.8, 22.0, -3.0)
        l_hip = ( 6.8, 22.0, -3.0)
        r_ankle = (-7.0, 5.8, 15.0)
        l_ankle = ( 7.0, 5.8, 15.0)
        cup_y = 35.5 + 23.0 * lv
        cup_z = 14.5 + 2.0 * math.sin(lv * math.pi)
        cup_pos = (0.5, cup_y, cup_z)
        r_hand = (-4.8, cup_y - 0.5, cup_z - 0.5)
        l_hand = ( 5.5, cup_y - 0.5, cup_z - 0.5)
        draw_humanoid_pose(
            cv, yaw_rad, head_c, chest_c, waist_c,
            r_sh, r_hand, (-1.0, -0.5, -0.4),
            l_sh, l_hand, ( 1.0, -0.5, -0.4),
            r_hip, r_ankle, (0.0, 0.35, 1.0),
            l_hip, l_ankle, (0.0, 0.35, 1.0),
            cup_pos=cup_pos, cup_tilt_z=-3.2 * lv,
        )

    elif action_id == "crouch_pet":
        # 3/4 Side-Right crouching low (yaw=52 deg!) so right petting arm extends CLEARLY into open air!
        yaw_rad = math.radians(52.0)
        pet_stroke = [0.0, 0.65, 1.0, 0.35, 0.85, 1.0, 0.30, 0.0][f]
        bob = -2.2 * pet_stroke
        waist_c = (0.0, 21.5 + bob * 0.3, -10.0)
        chest_c = (0.0, 34.0 + bob * 0.6, -2.0 + 2.6 * pet_stroke)
        head_c  = (0.0, 59.0 + bob, 4.0 + 3.0 * pet_stroke)
        eye_shift = (2, 2)
        r_sh = (-12.5, 39.5 + bob * 0.6, -1.0 + 2.5 * pet_stroke)
        l_sh = ( 12.5, 38.5 + bob * 0.6, -3.5)
        r_hip = (-7.0, 18.0, -9.0)
        l_hip = ( 7.0, 18.0, -9.0)
        r_ankle = (-7.5, 5.5, -1.0)
        l_ankle = ( 7.5, 5.5, -10.5)
        # Right hand reaches CLEARLY forward-right in open air stroking down/up twice!
        r_hand = (-3.5, 22.0 - 8.5 * pet_stroke, 22.5 + 8.5 * pet_stroke)
        l_hand = (11.0, 20.5, 3.0)
        draw_humanoid_pose(
            cv, yaw_rad, head_c, chest_c, waist_c,
            r_sh, r_hand, (-0.7, 0.4, -0.7),
            l_sh, l_hand, ( 0.8, 0.2, -0.7),
            r_hip, r_ankle, (0.0, 0.6, 1.0),
            l_hip, l_ankle, (0.0, 0.6, 1.0),
        )

    elif action_id == "wave_greet":
        # Friendly standing wave: right arm clearly OUTSIDE head silhouette sweeping cleanly left-right twice!
        yaw_rad = math.radians(20.0)
        wave_x = [-25.0, -34.0, -24.5, -19.5, -26.5, -34.5, -24.0, -20.5][f]
        wave_y = [ 82.0,  89.0,  95.5,  91.5,  95.0,  88.5,  93.5,  85.0][f]
        bob = [0.0, 1.5, 0.6, -0.8, 1.2, 1.8, 0.5, -0.5][f]
        lean_x = [0.0, -1.4, 0.3, 1.5, 0.0, -1.6, 0.5, 0.2][f]
        waist_c = (lean_x * 0.3, 44.0 + bob * 0.5, 0.0)
        chest_c = (lean_x * 0.7, 58.0 + bob, 0.0)
        head_c  = (lean_x * 1.1, 87.0 + bob * 1.1, 0.5)
        r_sh = (-14.2 + lean_x * 0.7, 64.0 + bob, 0.0)
        l_sh = ( 14.2 + lean_x * 0.7, 63.0 + bob, 0.0)
        r_hip = (-6.8, 36.0 + bob * 0.4, 0.0)
        l_hip = ( 6.8, 36.0 + bob * 0.4, 0.0)
        r_ankle = (-7.5, 5.4, 1.5)
        l_ankle = ( 7.5, 5.4, -1.5)
        r_hand = (wave_x, wave_y + bob, 2.0)
        l_hand = (19.0 + lean_x * 0.5, 40.5 + bob * 0.4, 1.0)
        draw_humanoid_pose(
            cv, yaw_rad, head_c, chest_c, waist_c,
            r_sh, r_hand, (-1.0, -0.5, -0.2),
            l_sh, l_hand, ( 0.9, -0.2, -0.5),
            r_hip, r_ankle, (0.0, 0.0, 1.0),
            l_hip, l_ankle, (0.0, 0.0, 1.0),
        )

    elif action_id == "interact_use":
        # 3/4 Side-Right standing reach/press/interact (yaw=50 deg!) so BOTH hands project clearly into open air!
        yaw_rad = math.radians(50.0)
        reach = [0.0, -0.22, 0.58, 1.00, 0.92, 0.50, 0.14, 0.0][f]
        press_y = [0.0, 1.0, 1.5, 2.0, -3.5, -1.0, 0.0, 0.0][f]
        bob = -2.2 * max(0.0, reach)
        waist_c = (0.0, 44.0 + bob * 0.4, -4.0 + 3.0 * reach)
        chest_c = (0.0, 58.0 + bob * 0.8, -3.5 + 6.5 * reach)
        head_c  = (0.0, 86.5 + bob, -2.5 + 8.5 * reach)
        r_sh = (-13.5, 63.0 + bob * 0.7, -3.0 + 6.0 * reach)
        l_sh = ( 13.5, 63.0 + bob * 0.7, -3.0 + 6.0 * reach)
        r_hip = (-6.8, 36.0 + bob * 0.3, -4.0 + 1.2 * reach)
        l_hip = ( 6.8, 36.0 + bob * 0.3, -4.0 + 1.2 * reach)
        r_ankle = (-7.5, 5.4, -1.0)
        l_ankle = ( 7.5, 5.4, -7.0)
        r_hand = (-7.5 + 1.5 * reach, 52.0 + 8.5 * reach + press_y, 7.5 + 22.5 * reach)
        l_hand = ( 7.5 - 1.5 * reach, 52.0 + 8.5 * reach + press_y, 7.5 + 22.5 * reach)
        draw_humanoid_pose(
            cv, yaw_rad, head_c, chest_c, waist_c,
            r_sh, r_hand, (-0.8, -0.7, -0.5),
            l_sh, l_hand, ( 0.8, -0.7, -0.5),
            r_hip, r_ankle, (0.0, 0.0, 1.0),
            l_hip, l_ankle, (0.0, 0.0, 1.0),
        )

    elif action_id == "cheer_joy":
        # Joyful cheer jump: ready -> deep squash anticipation -> launch -> high V-arms apex -> hang -> descend -> land squash -> recover
        yaw_rad = math.radians(16.0)
        dy_body   = [ 0.0, -6.5,  6.0, 12.5, 10.5,  3.5, -5.0, -0.5][f]
        foot_lift = [ 0.0,  0.0,  4.5, 12.0, 10.0,  3.0,  0.0,  0.0][f]
        arm_up    = [ 0.15, -0.40, 0.88, 1.15, 1.05, 0.75, 0.25, 0.15][f]
        waist_c = (0.0, 44.0 + dy_body, 0.0)
        chest_c = (0.0, 58.0 + dy_body, 0.0)
        head_c  = (0.0, 86.5 + dy_body * 1.02, 0.0)
        r_sh = (-14.2, 63.5 + dy_body, 0.0)
        l_sh = ( 14.2, 63.5 + dy_body, 0.0)
        r_hip = (-6.8, 36.0 + dy_body, 0.0)
        l_hip = ( 6.8, 36.0 + dy_body, 0.0)
        r_ankle = (-8.5 - 2.0 * (foot_lift / 12.0), 5.4 + foot_lift, 1.2 - 2.5 * (foot_lift / 12.0))
        l_ankle = ( 8.5 + 2.0 * (foot_lift / 12.0), 5.4 + foot_lift, -1.2 - 2.5 * (foot_lift / 12.0))
        r_hand = (-22.0 - 7.5 * arm_up, 58.0 + dy_body + 31.0 * arm_up, 2.0)
        l_hand = ( 22.0 + 7.5 * arm_up, 58.0 + dy_body + 31.0 * arm_up, 2.0)
        draw_humanoid_pose(
            cv, yaw_rad, head_c, chest_c, waist_c,
            r_sh, r_hand, (-1.0, -0.4, -0.3),
            l_sh, l_hand, ( 1.0, -0.4, -0.3),
            r_hip, r_ankle, (0.0, 0.1, 1.0),
            l_hip, l_ankle, (0.0, 0.1, 1.0),
        )

    elif action_id == "dance_loop":
        # Playful energetic 8-frame rhythmic bounce dance with crisp open-air arm arcs!
        yaw_rad = math.radians(10.0 + 10.0 * math.sin(ang))
        sway = 4.6 * math.sin(ang)
        bounce = -4.0 * abs(math.sin(ang * 2.0)) + 2.4
        r_lift = max(0.0, math.cos(ang)) * 12.0
        l_lift = max(0.0, -math.cos(ang)) * 12.0
        waist_c = (sway * 0.5, 44.0 + bounce, 0.0)
        chest_c = (sway * 0.9, 58.0 + bounce, 0.0)
        head_c  = (sway * 1.25, 86.5 + bounce * 1.05, 0.5)
        r_sh = (-14.2 + sway * 0.9, 63.5 + bounce + 1.8 * c, 0.0)
        l_sh = ( 14.2 + sway * 0.9, 63.5 + bounce - 1.8 * c, 0.0)
        r_hip = (-6.8 + sway * 0.4, 36.0 + bounce * 0.6, 0.0)
        l_hip = ( 6.8 + sway * 0.4, 36.0 + bounce * 0.6, 0.0)
        r_ankle = (-8.5 - r_lift * 0.25, 5.4 + r_lift, 3.5 * (r_lift / 12.0))
        l_ankle = ( 8.5 + l_lift * 0.25, 5.4 + l_lift, 3.5 * (l_lift / 12.0))
        r_arm_high = 0.5 + 0.5 * c
        l_arm_high = 0.5 - 0.5 * c
        # Keep arms cleanly outside torso on every beat (wide open cheerful silhouette!)
        r_hand = (-22.0 - 8.5 * r_arm_high + sway * 0.5, 46.0 + 44.0 * r_arm_high + bounce, 2.5)
        l_hand = ( 22.0 + 8.5 * l_arm_high + sway * 0.5, 46.0 + 44.0 * l_arm_high + bounce, 2.5)
        draw_humanoid_pose(
            cv, yaw_rad, head_c, chest_c, waist_c,
            r_sh, r_hand, (-1.0, -0.4, -0.2),
            l_sh, l_hand, ( 1.0, -0.4, -0.2),
            r_hip, r_ankle, (-0.15, 0.2, 1.0),
            l_hip, l_ankle, ( 0.15, 0.2, 1.0),
        )

    elif action_id == "sleep_breathe":
        # Vertical supine lying flat on back (straight yaw=0, eyes peacefully closed, hands folded over belly, gentle breathing!)
        yaw_rad = 0.0
        cv = PixelZCanvas(CELL, 114.0, 0.05)
        eyes_closed = True
        breathe = 0.5 - 0.5 * math.cos(ang)  # smooth 0 -> 1 -> 0 inhale/exhale!
        toe_wig = 2.0 * math.sin(ang)
        waist_c = (0.0, 46.0, 0.0)
        chest_c = (0.0, 60.0 + 2.4 * breathe, 2.2 * breathe)
        head_c  = (0.8 * math.sin(ang), 88.5 + 0.8 * breathe, 0.0)
        r_sh = (-14.0, 64.0 + 2.0 * breathe, 1.0 * breathe)
        l_sh = ( 14.0, 64.0 + 2.0 * breathe, 1.0 * breathe)
        r_hip = (-6.2, 37.5, 0.0)
        l_hip = ( 6.2, 37.5, 0.0)
        r_ankle = (-6.4, 9.0, 0.0)
        l_ankle = ( 6.4, 9.0, 0.0)
        r_hand = (-3.2, 48.5 + 2.6 * breathe, 9.5 + 1.8 * breathe)
        l_hand = ( 3.2, 47.0 + 2.6 * breathe, 9.5 + 1.8 * breathe)
        draw_humanoid_pose(
            cv, yaw_rad, head_c, chest_c, waist_c,
            r_sh, r_hand, (-1.0, 0.0, 0.3),
            l_sh, l_hand, ( 1.0, 0.0, 0.3),
            r_hip, r_ankle, (0.0, 0.0, 1.0),
            l_hip, l_ankle, (0.0, 0.0, 1.0),
            r_toe_off=(-1.2 - toe_wig * 0.45, -3.0, 2.0),
            l_toe_off=( 1.2 + toe_wig * 0.45, -3.0, 2.0),
        )
    else:
        raise ValueError(f"Unknown action: {action_id}")

    return cv.finalize(head_c, yaw_rad, eyes_closed=eyes_closed, eye_shift=eye_shift)


ACTIONS = [
    ("sit_idle",      "坐姿休息 (Seated Idle + Gentle Foot Swing)"),
    ("drink_tea",     "坐姿喝茶/牛奶 (Seated Sip Cup Loop)"),
    ("crouch_pet",    "蹲身摸宠 (Crouch & Pet Companion x2)"),
    ("wave_greet",    "招手打招呼 (Friendly Wave Loop)"),
    ("interact_use",  "伸手互动 (Reach / Activate / Recover)"),
    ("cheer_joy",     "开心欢呼跳跃 (Squash -> Jump Apex -> Land)"),
    ("dance_loop",    "俏皮跳舞 (Rhythmic 2-Step Bounce Dance)"),
    ("sleep_breathe", "竖躺睡觉呼吸 (Vertical Supine Breathing)"),
]


def main():
    qa_rows = []
    for action_id, label in ACTIONS:
        frames_128 = [render_action_frame(action_id, f) for f in range(8)]

        # 1. Save 2048x1024 pure-#FF00FF 4x2 storyboard card (512x512 per cell, ZERO grid lines!)
        card = Image.new("RGBA", (2048, 1024), COL_MAGENTA)
        for idx, fr in enumerate(frames_128):
            r, c = divmod(idx, 4)
            fr512 = fr.resize((512, 512), Image.Resampling.NEAREST)
            card.alpha_composite(fr512, (c * 512, r * 512))
        card_path = os.path.join(OUT_DIR, f"sb_8f_{action_id}.png")
        card.convert("RGB").save(card_path, optimize=True)
        print(f"  [OK] {card_path}")

        # 2. Save 8fps animated preview GIF (256x256)
        gif_frames = []
        for fr in frames_128:
            bg = Image.new("RGBA", (CELL, CELL), (34, 38, 54, 255))
            bg.alpha_composite(fr)
            gif_frames.append(bg.convert("RGB").resize((256, 256), Image.Resampling.NEAREST))
        gif_path = os.path.join(PREV_DIR, f"anim_{action_id}.gif")
        gif_frames[0].save(
            gif_path,
            save_all=True,
            append_images=gif_frames[1:],
            duration=125,
            loop=0,
        )
        qa_rows.append((action_id, label, frames_128))

    # 3. Save combined 8-row visual QA audit sheet (with red/blue/green alignment guides!)
    thumb, pad, lbl_w = 128, 4, 148
    qa_w = lbl_w + 8 * (thumb + pad) + pad
    qa_h = 28 + len(qa_rows) * (thumb + pad) + pad
    qa = Image.new("RGB", (qa_w, qa_h), (20, 24, 36))
    dr = ImageDraw.Draw(qa)
    for fi in range(8):
        dr.text((lbl_w + fi * (thumb + pad) + 46, 8), f"F{fi}", fill=(134, 239, 172))
    for ri, (action_id, label, frames) in enumerate(qa_rows):
        y0 = 28 + ri * (thumb + pad)
        dr.text((8, y0 + 50), action_id, fill=(254, 240, 138))
        for fi, fr in enumerate(frames):
            x0 = lbl_w + fi * (thumb + pad)
            dr.rectangle([x0, y0, x0 + thumb - 1, y0 + thumb - 1], fill=(36, 42, 60))
            # Alignment guides: red head-top ~y=14, cyan chin ~y=46, green foot ~y=114
            for gy, gc in [(14, (239, 68, 68)), (46, (56, 189, 248)), (114, (34, 197, 94))]:
                dr.line([(x0, y0 + gy), (x0 + thumb - 1, y0 + gy)], fill=gc, width=1)
            qa.paste(fr, (x0, y0), fr)
    qa_path = os.path.join(OUT_DIR, "_qa_all_8_storyboards.png")
    qa.save(qa_path, optimize=True)
    print("SAVED QA:", qa_path)


if __name__ == "__main__":
    main()
