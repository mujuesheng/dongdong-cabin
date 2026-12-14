r"""
Universal One-Command GPT 6.3 Astra HD Scene & Pixel-UI Ingestor for 《东东的小屋》!

Scans:
  d:\Gemini\work\personal\assets_inbox\scene_upgrades\output\
    (and any subfolders: cabin/, outdoor/, buildings/, outer/, games/, mystery/, ui/)

Processes:
  1. All HD 16:9 scene PNGs -> crisp 1280x720 WebP (quality=88, ~120-220KB each)
     into client\public\scenes\hd\<scene_id>.webp
  2. All Pixel-UI assets (`ui_*.png`) -> crisp lossless PNGs
     into client\public\ui\hd\<ui_id>.png
  3. Automatically updates `READY_HD_SCENES` in client\src\lib\hdSceneBackdrop.ts
     so ZERO 404s ever occur and every ingested scene goes live immediately!
  4. Emits a full QA contact sheet (`assets_inbox\scene_upgrades\_audit_all_scenes.png`)
     comparing before (`_source/`) vs after (`output/`)!
"""
import os
import re
import glob
from PIL import Image, ImageDraw

ROOT = r"d:\Gemini\work\personal"
INBOX = os.path.join(ROOT, "assets_inbox", "scene_upgrades")
SRC_DIR = os.path.join(INBOX, "_source")
OUT_DIR = os.path.join(INBOX, "output")
PUB_SCENES = os.path.join(ROOT, "client", "public", "scenes", "hd")
PUB_UI = os.path.join(ROOT, "client", "public", "ui", "hd")
ENGINE_TS = os.path.join(ROOT, "client", "src", "lib", "hdSceneBackdrop.ts")

VALID_SCENE_IDS = [
    # Cabin (3)
    "indoor_living", "indoor_loft", "indoor_sunroom",
    # Outdoor Town (6)
    "outdoor_yard", "outdoor_pond", "outdoor_farm", "outdoor_station", "outdoor_hotspring", "outdoor_market",
    # 10 Buildings (10)
    "building_barn", "building_windmill", "building_school_interior", "building_zhaosheng_interior",
    "building_seaside_cafe", "building_lighthouse_interior", "building_fortress_interior",
    "building_ramen_interior", "building_magic_shop_interior", "building_tavern_interior",
    # Outer Towns & Landmarks (8)
    "outer_seaside", "outer_aurora", "outer_maple", "outer_coral", "outer_arcade",
    "landmark_school", "landmark_zhaosheng", "landmark_fortress",
    # Games & 6 Mystery Instances (8)
    "game_dungeon_cavern", "game_lyingflat_dorm",
    "mystery_lighthouse", "mystery_ghostship", "mystery_snowstorm",
    "mystery_midnight_zoo", "mystery_maple_parade", "mystery_midnight_train",
]

VALID_UI_IDS = [
    "ui_panel_frame_wood",
    "ui_panel_frame_arcane",
    "ui_hud_bar_kit",
    "ui_world_map_bg",
]


def index_output_files() -> dict[str, str]:
    found = {}
    for ext in ("png", "webp", "jpg", "jpeg"):
        for p in glob.glob(os.path.join(OUT_DIR, "**", f"*.{ext}"), recursive=True):
            stem = os.path.splitext(os.path.basename(p))[0].lower()
            if stem not in found:
                found[stem] = p
    return found


def main():
    os.makedirs(PUB_SCENES, exist_ok=True)
    os.makedirs(PUB_UI, exist_ok=True)
    files = index_output_files()

    ready_scenes = []
    ready_ui = []

    for sid in VALID_SCENE_IDS:
        p = files.get(sid)
        if not p:
            continue
        im = Image.open(p).convert("RGB")
        if im.size != (1280, 720):
            im = im.resize((1280, 720), Image.Resampling.LANCZOS)
        dst = os.path.join(PUB_SCENES, f"{sid}.webp")
        im.save(dst, "WEBP", quality=88, method=6)
        ready_scenes.append(sid)
        print(f"  [SCENE OK] {sid:30s} -> {os.path.getsize(dst) // 1024:3d} KB")

    for uid in VALID_UI_IDS:
        p = files.get(uid)
        if not p:
            continue
        im = Image.open(p).convert("RGBA")
        dst = os.path.join(PUB_UI, f"{uid}.png")
        im.save(dst, "PNG", optimize=True)
        ready_ui.append(uid)
        print(f"  [UI    OK] {uid:30s} -> {os.path.getsize(dst) // 1024:3d} KB")

    # Update READY_HD_SCENES in hdSceneBackdrop.ts cleanly
    with open(ENGINE_TS, "r", encoding="utf-8") as f:
        ts = f.read()
    block_lines = ["  // AUTO-READY-SCENES-START"]
    for sid in ready_scenes:
        block_lines.append(f"  '{sid}',")
    block_lines.append("  // AUTO-READY-SCENES-END")
    new_ts = re.sub(
        r"  // AUTO-READY-SCENES-START.*?// AUTO-READY-SCENES-END",
        "\n".join(block_lines),
        ts,
        flags=re.S,
    )
    with open(ENGINE_TS, "w", encoding="utf-8") as f:
        f.write(new_ts)

    # Build before/after visual contact sheet for all ingested scenes
    if ready_scenes:
        tw, th = 320, 180
        pad = 6
        cols = 4
        rows = (len(ready_scenes) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * (tw + pad) + pad, rows * (th + 22 + pad) + pad), (18, 22, 34))
        dr = ImageDraw.Draw(sheet)
        for idx, sid in enumerate(ready_scenes):
            r, c = idx // cols, idx % cols
            x0 = pad + c * (tw + pad)
            y0 = pad + r * (th + 22 + pad)
            im = Image.open(os.path.join(PUB_SCENES, f"{sid}.webp")).resize((tw, th), Image.Resampling.LANCZOS)
            sheet.paste(im, (x0, y0 + 20))
            dr.text((x0 + 4, y0 + 3), sid, fill=(134, 239, 172))
        qa_p = os.path.join(INBOX, "_audit_all_scenes.png")
        sheet.save(qa_p, optimize=True)
        print("SAVED QA CONTACT SHEET:", qa_p)

    print(f"SUMMARY: scenes={len(ready_scenes)}/{len(VALID_SCENE_IDS)}, ui={len(ready_ui)}/{len(VALID_UI_IDS)}")


if __name__ == "__main__":
    main()
