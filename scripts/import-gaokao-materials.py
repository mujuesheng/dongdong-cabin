#!/usr/bin/env python3
r"""
Ingest all 85 zero-foundation Gaokao 6-subject Markdown guides + 6 compiled .docx guides
from D:\华为云码道\gaokaotuji into 《东东的小屋》:
  1. Exports a structured curriculum JSON -> client/src/data/gaokaoCurriculum.json
     for the interactive 《高考突击 · 六科零基础趣味通关学院》 (works 100% offline in APK & GitHub Pages!).
  2. Inserts 6 complete Subject Master Notes (#50-#55) into data/notes.db (category: 高中·高考六科零基础冲刺)
     and attaches the 6 compact compiled .docx guides (~710 KB total) into data/uploads/ + content/uploads/
     so the full offline APK stays crisp right around ~70 MB!
"""

import os
import re
import json
import uuid
import shutil
import sqlite3
import datetime

ROOT_DIR = r"d:\Gemini\work\personal"
DB_PATH = os.path.join(ROOT_DIR, "data", "notes.db")
DATA_UPLOADS = os.path.join(ROOT_DIR, "data", "uploads")
CONTENT_UPLOADS = os.path.join(ROOT_DIR, "content", "uploads")
GAOKAO_ROOT = r"D:\华为云码道\gaokaotuji"
DOCS_ROOT = os.path.join(GAOKAO_ROOT, "docs")
OUT_JSON = os.path.join(ROOT_DIR, "client", "src", "data", "gaokaoCurriculum.json")

os.makedirs(DATA_UPLOADS, exist_ok=True)
os.makedirs(CONTENT_UPLOADS, exist_ok=True)
os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)

SUBJECTS = [
    {
        "id": "math",
        "dir": "数学",
        "name": "数学",
        "examTag": "新高考 II 卷",
        "emoji": "📐",
        "color": "#38bdf8",
        "targetScore": "90+ 及格冲刺（满分150）",
        "slogan": "把抽象公式翻成大白话，先把前 8 道送分单选 + 基础解答稳稳抓到手！",
        "docx": "新高考二卷数学-零基础及格冲刺指南.docx",
        "noteTitle": "【高中·高考数学】新高考 II 卷零基础及格冲刺全套大白话指南（23讲全）",
        "summary": "专为零基础打造的数学冲刺总攻略：覆盖集合/复数/向量/三角/圆锥曲线/立体几何/数列/函数导数逐题套路、多选填空策略、大题步骤模板与 5 套训练卷。",
    },
    {
        "id": "physics",
        "dir": "物理",
        "name": "物理",
        "examTag": "重庆选考",
        "emoji": "⚡",
        "color": "#a78bfa",
        "targetScore": "60+ 及格冲刺（满分100）",
        "slogan": "用生活比喻搞懂力、电、磁，背熟画图+列式模板，告别听天书！",
        "docx": "重庆物理-零基础及格冲刺指南.docx",
        "noteTitle": "【高中·高考物理】重庆选考零基础及格冲刺全套大白话指南（14讲全）",
        "summary": "重庆物理零基础通关手册：力学四大基石、电场/磁场/电磁感应、振动波光学、热学近代物理、实验题与计算题通用得分模板及训练卷。",
    },
    {
        "id": "chemistry",
        "dir": "化学",
        "name": "化学",
        "examTag": "重庆选考",
        "emoji": "🧪",
        "color": "#34d399",
        "targetScore": "65+ 及格冲刺（满分100）",
        "slogan": "口诀背完化合价与离子反应，化学其实就是有规律的积木拼装！",
        "docx": "重庆化学-零基础及格冲刺指南.docx",
        "noteTitle": "【高中·高考化学】重庆选考零基础及格冲刺全套大白话指南（14讲全）",
        "summary": "重庆化学零基础冲刺宝典：物质分类、物质的量、离子反应、氧化还原、元素化合物、周期律、速率平衡、电化学、有机与实验模板全覆盖。",
    },
    {
        "id": "biology",
        "dir": "生物",
        "name": "生物",
        "examTag": "重庆选考",
        "emoji": "🧬",
        "color": "#4ade80",
        "targetScore": "70+ 高性价比提分（满分100）",
        "slogan": "理科里的提分黑马！先吃透细胞与遗传，用大白话记住必背高频结论！",
        "docx": "重庆生物-零基础及格冲刺指南.docx",
        "noteTitle": "【高中·高考生物】重庆选考零基础及格冲刺全套大白话指南（15讲全）",
        "summary": "重庆生物零基础高性价比冲刺手册：细胞分子结构与代谢、生命历程、遗传规律、基因表达、变异进化、稳态免疫、生态与实验探究全套讲义。",
    },
    {
        "id": "english",
        "dir": "英语",
        "name": "英语",
        "examTag": "新高考 II 卷",
        "emoji": "🔤",
        "color": "#fbbf24",
        "targetScore": "95+ 及格冲刺（满分150）",
        "slogan": "不背字典也能及格！高频救命词 + 阅读定位法 + 作文万能句型直接套！",
        "docx": "新高考II卷英语-零基础及格冲刺指南.docx",
        "noteTitle": "【高中·高考英语】新高考 II 卷零基础及格冲刺全套大白话指南（10讲全）",
        "summary": "新高考 II 卷英语零基础冲刺方案：高频救命词汇与基础语法、听力抓关键、阅读定位、七选五、完形填空、语法填空、应用文与读后续写万能模板。",
    },
    {
        "id": "chinese",
        "dir": "语文",
        "name": "语文",
        "examTag": "新高考 II 卷",
        "emoji": "📜",
        "color": "#fb7185",
        "targetScore": "100+ 稳拿底盘（满分150）",
        "slogan": "默写、语用、现代文、古诗文与议论文五步模板，套公式也能拿稳高分！",
        "docx": "新高考II卷语文-零基础及格冲刺指南.docx",
        "noteTitle": "【高中·高考语文】新高考 II 卷零基础及格冲刺全套大白话指南（9讲全）",
        "summary": "新高考 II 卷语文零基础冲刺全集：必背名句默写、语言文字运用、现代文阅读 I/II、文言文实词翻译、古诗鉴赏情感模板与议论文五段式结构。",
    },
]


def extract_title_and_meta(md_text: str, fallback: str):
    lines = [l.strip() for l in md_text.splitlines()]
    title = fallback
    target = ""
    goal = ""
    for l in lines[:25]:
        if l.startswith("# ") and title == fallback:
            title = l[2:].strip()
        elif "定位：" in l and not target:
            target = re.sub(r"^[>\s*]+", "", l).replace("**", "").strip()
        elif "目标：" in l and not goal:
            goal = re.sub(r"^[>\s*]+", "", l).replace("**", "").strip()
    return title, target, goal


def sanitize_dollars(text: str) -> str:
    parts = re.split(r"(```[\s\S]*?```)", text)
    out = []
    for i, part in enumerate(parts):
        if i % 2 == 1:
            out.append(part)
            continue
        sub = re.split(r"(`[^`\n]+`)", part)
        cleaned = []
        for j, sp in enumerate(sub):
            cleaned.append(sp if j % 2 == 1 else sp.replace("$", r"\$"))
        out.append("".join(cleaned))
    return "".join(out)


def main():
    curriculum = []
    total_chapters = 0

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # Ensure category "高中·高考六科零基础冲刺"
    cat_name = "高中·高考六科零基础冲刺"
    cat_row = cur.execute("SELECT id FROM categories WHERE name = ?", (cat_name,)).fetchone()
    if cat_row:
        cat_id = cat_row[0]
    else:
        cur.execute(
            "INSERT INTO categories (name, description, sort_order, created_at) VALUES (?, ?, ?, ?)",
            (cat_name, "新高考II卷语数英 + 重庆物化生零基础大白话及格冲刺讲义、学习路线与训练卷", 2, now_str),
        )
        cat_id = cur.lastrowid

    for subj in SUBJECTS:
        sdir = os.path.join(DOCS_ROOT, subj["dir"])
        if not os.path.isdir(sdir):
            print(f"[WARN] Missing subject dir: {sdir}")
            continue

        md_files = sorted(f for f in os.listdir(sdir) if f.endswith(".md"))
        chapters = []
        merged_md_parts = [
            f"> 🎓 **本篇收录《{subj['name']}（{subj['examTag']}）》全套 {len(md_files)} 讲零基础大白话指南**，同步支持在 **🕹️ 游艺厅 → 🎓 高考六科零基础学院** 中一边学一边趣味闯关刷题，原版 Word 讲义见文末附件下载。",
            "",
        ]

        for idx, fname in enumerate(md_files):
            fpath = os.path.join(sdir, fname)
            raw = open(fpath, "r", encoding="utf-8", errors="replace").read().strip()
            clean_md = sanitize_dollars(raw)
            fallback = os.path.splitext(fname)[0]
            title, target, goal = extract_title_and_meta(raw, fallback)
            # Short clean label for chapter list
            short_title = re.sub(r"^\d+_", "", fallback).replace("_", " · ")
            is_overview = fname.startswith("00_")
            is_exam = "训练卷" in fname or "模板" in fname or "技巧" in fname

            chapters.append(
                {
                    "id": f"{subj['id']}-{idx:02d}",
                    "order": idx,
                    "filename": fname,
                    "shortTitle": short_title,
                    "title": title,
                    "target": target,
                    "goal": goal,
                    "kind": "overview" if is_overview else ("practice" if is_exam else "lesson"),
                    "markdown": clean_md,
                }
            )
            total_chapters += 1

            # Demote headings by 1 level for merged Note view
            demoted = re.sub(r"^(#{1,4})\s+", lambda m: "#" * (len(m.group(1)) + 1) + " ", clean_md, flags=re.M)
            merged_md_parts.append(f"\n---\n\n{demoted}\n")

        curriculum.append(
            {
                "id": subj["id"],
                "name": subj["name"],
                "examTag": subj["examTag"],
                "emoji": subj["emoji"],
                "color": subj["color"],
                "targetScore": subj["targetScore"],
                "slogan": subj["slogan"],
                "chapterCount": len(chapters),
                "chapters": chapters,
            }
        )

        # Upsert merged subject note into SQLite
        merged_md = "\n".join(merged_md_parts).strip()
        tags_json = json.dumps(["高中", "高考冲刺", "零基础", subj["name"], subj["examTag"]], ensure_ascii=False)
        existing = cur.execute("SELECT id FROM notes WHERE title = ?", (subj["noteTitle"],)).fetchone()
        if existing:
            note_id = existing[0]
            cur.execute(
                """UPDATE notes
                   SET summary = ?, content = ?, category_id = ?, tags = ?,
                       is_published = 1, is_pinned = 1, updated_at = ?
                   WHERE id = ?""",
                (subj["summary"], merged_md, cat_id, tags_json, now_str, note_id),
            )
        else:
            cur.execute(
                """INSERT INTO notes
                   (title, summary, content, category_id, tags, is_published, is_pinned, views, downloads, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, 1, 1, 0, 0, ?, ?)""",
                (subj["noteTitle"], subj["summary"], merged_md, cat_id, tags_json, now_str, now_str),
            )
            note_id = cur.lastrowid

        # Attach compact compiled .docx into data/uploads & content/uploads
        docx_src = os.path.join(GAOKAO_ROOT, subj["docx"])
        if os.path.exists(docx_src):
            orig_name = os.path.basename(docx_src)
            rrow = cur.execute(
                "SELECT id, stored_name FROM resources WHERE original_name = ? AND category_id = ?",
                (orig_name, cat_id),
            ).fetchone()
            stored_name = rrow[1] if rrow else f"{uuid.uuid4()}.docx"
            shutil.copy2(docx_src, os.path.join(DATA_UPLOADS, stored_name))
            shutil.copy2(docx_src, os.path.join(CONTENT_UPLOADS, stored_name))
            fsize = os.path.getsize(docx_src)
            mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            if rrow:
                cur.execute(
                    "UPDATE resources SET title=?, description=?, file_size=?, note_id=?, is_public=1 WHERE id=?",
                    (orig_name, subj["summary"], fsize, note_id, rrow[0]),
                )
            else:
                cur.execute(
                    """INSERT INTO resources
                       (title, description, original_name, stored_name, mime_type, file_ext, file_size,
                        file_type, note_id, category_id, is_public, is_inline_asset, downloads, created_at)
                       VALUES (?, ?, ?, ?, ?, '.docx', ?, 'document', ?, ?, 1, 0, 0, ?)""",
                    (orig_name, subj["summary"], orig_name, stored_name, mime, fsize, note_id, cat_id, now_str),
                )

        print(f"[GAOKAO] {subj['name']}: {len(chapters)} chapters -> note #{note_id} ({len(merged_md)} chars) + docx attached")

    conn.commit()
    conn.close()

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(
            {
                "generatedAt": now_str,
                "totalSubjects": len(curriculum),
                "totalChapters": total_chapters,
                "subjects": curriculum,
            },
            f,
            ensure_ascii=False,
        )

    json_kb = os.path.getsize(OUT_JSON) / 1024
    print(f"\nDONE! Wrote {OUT_JSON} ({json_kb:.1f} KB, {len(curriculum)} subjects, {total_chapters} chapters).")


if __name__ == "__main__":
    main()
