#!/usr/bin/env python3
r"""
Import curated exam & study materials from D:\Gemini\Study into 《东东的小屋》:
  1. Converts all 9 .docx + 1 .html exam guides into clean KaTeX-ready Markdown notes
     inserted idempotently into data/notes.db (category-matched to 大三 courses).
  2. Copies all 12 curated original files (.docx / .pdf / .html / .pptx) into BOTH:
       - data/uploads/<stored_name>     (for local Express + SQLite)
       - content/uploads/<stored_name>  (for GitHub Pages static downloads!)
     and inserts/links them cleanly in the `resources` table with `note_id` attached.
"""

import os
import re
import json
import uuid
import shutil
import sqlite3
import datetime
import docx
from docx.table import Table
from docx.text.paragraph import Paragraph
from bs4 import BeautifulSoup, NavigableString, Tag

ROOT_DIR = r"d:\Gemini\work\personal"
DB_PATH = os.path.join(ROOT_DIR, "data", "notes.db")
DATA_UPLOADS = os.path.join(ROOT_DIR, "data", "uploads")
CONTENT_UPLOADS = os.path.join(ROOT_DIR, "content", "uploads")
STUDY_ROOT = r"D:\Gemini\Study"

os.makedirs(DATA_UPLOADS, exist_ok=True)
os.makedirs(CONTENT_UPLOADS, exist_ok=True)

# Existing category IDs in data/notes.db:
# 10: 大三·操作系统
# 11: 大三·计算机网络
# 12: 大三·软件工程
# 13: 大三·Java与Spring

STUDY_ITEMS = [
    {
        "kind": "html",
        "src": os.path.join(STUDY_ROOT, "Java", "Java_Web_随堂测验全考点速查手册.html"),
        "extra_files": [
            {
                "src": os.path.join(STUDY_ROOT, "Java", "Java_Web_随堂测验全考点速查手册.pdf"),
                "title": "Java Web 随堂测验全考点速查手册（高清打印版 PDF）",
                "desc": "Java 企业级 Web 应用开发随堂测验全考点与手写编程速查手册 PDF 高清版，适合离线打印与考前翻阅。",
            }
        ],
        "note_title": "【大三·Java与Spring】Java Web 随堂测验全考点与手写编程速查手册",
        "resource_title": "Java Web 随堂测验全考点速查手册（交互式 HTML 版）",
        "summary": "Java 企业级 Web 应用开发全 PPT 考点与手写编程速查手册，覆盖 Servlet/JSP、JDBC、Spring IoC/AOP、Spring MVC、MyBatis、过滤器/拦截器与高频手写代码模板。",
        "category_id": 13,
        "tags": ["大三", "Java", "Java Web", "Spring", "随堂测验", "考试速查"],
        "is_pinned": 1,
    },
    {
        "kind": "docx",
        "src": os.path.join(STUDY_ROOT, "操作系统", "操作系统期末冲刺：openEuler专项精讲与五大题型押题全集.docx"),
        "note_title": "【大三·操作系统】期末冲刺：openEuler 专项精讲与五大题型押题全集",
        "resource_title": "操作系统期末冲刺：openEuler专项精讲与五大题型押题全集.docx",
        "summary": "操作系统期末冲刺押题全集，包含 openEuler 内核与实验专项精讲、进程调度、PV 同步互斥、死锁银行家、虚拟内存页面置换与磁盘调度五大高频题型全解析。",
        "category_id": 10,
        "tags": ["大三", "操作系统", "openEuler", "期末押题", "五大题型"],
        "is_pinned": 1,
    },
    {
        "kind": "docx",
        "src": os.path.join(STUDY_ROOT, "操作系统", "操作系统课后作业全解（考试标准版）.docx"),
        "note_title": "【大三·操作系统】课后作业全解（考试标准步骤版）",
        "resource_title": "操作系统课后作业全解（考试标准版）.docx",
        "summary": "操作系统全章节课后作业标准解答，按期末阅卷采分点规范书写计算过程、PV 信号量伪代码与调度甘特图，适合直接对标背诵。",
        "category_id": 10,
        "tags": ["大三", "操作系统", "课后作业", "标准答案", "期末复习"],
        "is_pinned": 0,
    },
    {
        "kind": "docx",
        "src": os.path.join(STUDY_ROOT, "操作系统", "操作系统零基础逐页精讲与期末全覆盖通关手册.docx"),
        "note_title": "【大三·操作系统】零基础逐页精讲与期末全覆盖通关手册",
        "resource_title": "操作系统零基础逐页精讲与期末全覆盖通关手册.docx",
        "summary": "操作系统全书零基础逐页精讲通关手册，系统梳理进程管理、CPU 调度、同步与死锁、内存管理、文件系统与 I/O 管理核心考点与易错辨析。",
        "category_id": 10,
        "tags": ["大三", "操作系统", "逐页精讲", "期末通关"],
        "is_pinned": 0,
    },
    {
        "kind": "docx",
        "src": os.path.join(STUDY_ROOT, "操作系统", "计算机网络第五章运输层作业解答.docx"),
        "note_title": "【大三·计算机网络】第五章运输层课后作业全解（UDP/TCP/拥塞控制）",
        "resource_title": "计算机网络第五章运输层作业解答.docx",
        "summary": "谢希仁《计算机网络》第五章运输层课后作业详细解答，涵盖 UDP 校验和、TCP 报文段、可靠传输滑动窗口、流量控制与拥塞控制计算全步骤。",
        "category_id": 11,
        "tags": ["大三", "计算机网络", "运输层", "TCP", "作业解答"],
        "is_pinned": 0,
    },
    {
        "kind": "docx",
        "src": os.path.join(STUDY_ROOT, "计算机网络", "计算机网络第8版_期末考纲精准精讲与押题复习全攻略.docx"),
        "note_title": "【大三·计算机网络】第 8 版期末考纲精准精讲与押题复习全攻略",
        "resource_title": "计算机网络第8版_期末考纲精准精讲与押题复习全攻略.docx",
        "summary": "紧扣期末考纲的《计算机网络（第 8 版）》精准复习与押题全攻略，重点攻克子网划分/CIDR、路由协议、TCP 拥塞与流量控制、DNS/HTTP 等必考大题。",
        "category_id": 11,
        "tags": ["大三", "计算机网络", "期末考纲", "押题攻略"],
        "is_pinned": 1,
    },
    {
        "kind": "docx",
        "src": os.path.join(STUDY_ROOT, "计算机网络", "计算机网络第8版_零基础逐页精讲与期末复习全攻略.docx"),
        "note_title": "【大三·计算机网络】第 8 版零基础逐页精讲与期末复习全攻略",
        "resource_title": "计算机网络第8版_零基础逐页精讲与期末复习全攻略.docx",
        "summary": "《计算机网络（第 8 版）》零基础逐页系统精讲全攻略，从物理层、数据链路层、网络层、运输层到应用层完整覆盖，附大量对比速查表。",
        "category_id": 11,
        "tags": ["大三", "计算机网络", "逐页精讲", "全书复习"],
        "is_pinned": 0,
    },
    {
        "kind": "docx",
        "src": os.path.join(STUDY_ROOT, "计算机网络", "计算机网络课程论文阅读报告_智算中心RoCEv2拥塞控制剖析与仿真评估.docx"),
        "note_title": "【大三·计算机网络】课程论文报告：智算中心 RoCEv2 拥塞控制剖析与仿真评估",
        "resource_title": "计算机网络课程论文阅读报告_智算中心RoCEv2拥塞控制剖析与仿真评估.docx",
        "summary": "面向大模型智算中心 RDMA / RoCEv2 无损网络的拥塞控制机制深度剖析（PFC、ECN、DCQCN）与 Incast 仿真实验评估报告。",
        "category_id": 11,
        "tags": ["大三", "计算机网络", "RoCEv2", "拥塞控制", "课程论文"],
        "is_pinned": 0,
    },
    {
        "kind": "docx",
        "src": os.path.join(STUDY_ROOT, "软件工程", "软件工程_开卷考试可携带易翻找精讲版.docx"),
        "note_title": "【大三·软件工程】开卷考试易翻找速查精讲版",
        "resource_title": "软件工程_开卷考试可携带易翻找精讲版.docx",
        "summary": "专为软件工程开卷考试打造的快速索引精讲版：按高频考点与题型编排，涵盖敏捷/瀑布过程模型、需求与 UML 建模、架构设计、黑盒/白盒测试与项目估算。",
        "category_id": 12,
        "tags": ["大三", "软件工程", "开卷速查", "期末复习", "UML"],
        "is_pinned": 1,
    },
    {
        "kind": "docx",
        "src": os.path.join(STUDY_ROOT, "软件工程", "软件工程零基础逐页精讲与期末全覆盖复习宝典.docx"),
        "note_title": "【大三·软件工程】零基础逐页精讲与期末全覆盖复习宝典",
        "resource_title": "软件工程零基础逐页精讲与期末全覆盖复习宝典.docx",
        "summary": "软件工程全课程零基础逐页精讲复习宝典，完整覆盖软件生命周期、可行性与需求分析、面向对象分析与设计、软件测试、维护与质量保证全考点。",
        "category_id": 12,
        "tags": ["大三", "软件工程", "逐页精讲", "复习宝典"],
        "is_pinned": 0,
    },
]

STANDALONE_RESOURCES = [
    {
        "src": os.path.join(
            STUDY_ROOT,
            "操作系统",
            "OS_Course_Design",
            "最终交付包",
            "操作系统大作业-授课教师姓名-第X组",
            "video",
            "5分钟答辩演示PPT.pptx",
        ),
        "title": "操作系统课程设计 · UniProton 内核实验 5 分钟答辩演示 PPT",
        "desc": "操作系统课程设计（openEuler / UniProton QEMU 内核实验）5 分钟精简答辩演示文稿，含系统架构、关键内核改造与验证演示。",
        "category_id": 10,
    }
]


def detect_file_meta(filepath: str):
    ext = os.path.splitext(filepath)[1].lower()
    mapping = {
        ".pdf": ("application/pdf", "pdf"),
        ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "document"),
        ".doc": ("application/msword", "document"),
        ".pptx": ("application/vnd.openxmlformats-officedocument.presentationml.presentation", "presentation"),
        ".ppt": ("application/vnd.ms-powerpoint", "presentation"),
        ".html": ("text/html; charset=utf-8", "document"),
        ".md": ("text/markdown; charset=utf-8", "document"),
    }
    mime, ftype = mapping.get(ext, ("application/octet-stream", "other"))
    return ext, mime, ftype


def sanitize_md_dollars(text: str) -> str:
    """
    Prevent accidental stray single `$` (like currency `$100` or JS/jQuery `$`)
    from breaking KaTeX math parsing in plain converted docx/html text.
    """
    # Keep fenced code blocks untouched
    parts = re.split(r"(```[\s\S]*?```)", text)
    out = []
    for i, part in enumerate(parts):
        if i % 2 == 1:
            out.append(part)
            continue
        # Escape `$` outside inline code spans
        sub = re.split(r"(`[^`\n]+`)", part)
        cleaned_sub = []
        for j, sp in enumerate(sub):
            if j % 2 == 1:
                cleaned_sub.append(sp)
            else:
                # Escape lone $ so converted docx/html never triggers unintended KaTeX parse errors
                cleaned_sub.append(sp.replace("$", r"\$"))
        out.append("".join(cleaned_sub))
    return "".join(out)


def iter_block_items(parent):
    parent_elm = parent.element.body
    for child in parent_elm.iterchildren():
        if child.tag.endswith("}p"):
            yield Paragraph(child, parent)
        elif child.tag.endswith("}tbl"):
            yield Table(child, parent)


def clean_cell_text(text: str) -> str:
    t = re.sub(r"\s+", " ", (text or "").strip())
    return t.replace("|", "\\|")


def convert_docx_to_markdown(filepath: str, title: str, max_chars: int = 180000) -> str:
    doc = docx.Document(filepath)
    lines = [
        f"> 📎 **完整原版 Word 讲义已同步上传至下方附件与资料库**（含全部配图与原始排版，点击即可下载查阅或打印）。",
        "",
    ]
    total_chars = 0
    truncated = False

    for block in iter_block_items(doc):
        if total_chars > max_chars:
            truncated = True
            break

        if isinstance(block, Paragraph):
            style_name = (block.style.name if block.style else "") or ""
            # Skip auto-generated Word TOC lines (our reader has its own interactive sidebar TOC!)
            if style_name.lower().startswith("toc"):
                continue

            raw_text = block.text.strip()
            if not raw_text:
                continue

            # Map Word heading styles to Markdown headings
            st_lower = style_name.lower()
            if "heading 1" in st_lower or "标题 1" in st_lower or style_name == "Title":
                chunk = f"\n## {raw_text}\n"
            elif "heading 2" in st_lower or "标题 2" in st_lower:
                chunk = f"\n### {raw_text}\n"
            elif "heading 3" in st_lower or "标题 3" in st_lower:
                chunk = f"\n#### {raw_text}\n"
            elif "heading 4" in st_lower or "标题 4" in st_lower:
                chunk = f"\n**{raw_text}**\n"
            elif "list" in st_lower or raw_text.startswith(("•", "▪", "●")):
                cleaned = raw_text.lstrip("•▪● ").strip()
                chunk = f"- {cleaned}"
            else:
                chunk = raw_text

            lines.append(chunk)
            total_chars += len(chunk)

        elif isinstance(block, Table):
            rows_data = []
            for row in block.rows:
                cells = [clean_cell_text(c.text) for c in row.cells]
                # Deduplicate merged identical single-row banner tables
                if len(set(cells)) == 1 and len(cells) > 1 and cells[0]:
                    rows_data.append([cells[0]])
                elif any(cells):
                    rows_data.append(cells)

            if not rows_data:
                continue

            # Single-cell callout box -> Markdown blockquote!
            if all(len(r) == 1 for r in rows_data):
                lines.append("")
                for r in rows_data:
                    if r[0]:
                        lines.append(f"> {r[0]}")
                lines.append("")
                total_chars += sum(len(r[0]) for r in rows_data)
                continue

            # Standard Markdown table
            col_count = max(len(r) for r in rows_data)
            if col_count > 10:
                col_count = 10
            norm_rows = []
            for r in rows_data:
                if len(r) < col_count:
                    r = r + [""] * (col_count - len(r))
                else:
                    r = r[:col_count]
                norm_rows.append(r)

            header = norm_rows[0]
            lines.append("")
            lines.append("| " + " | ".join(header) + " |")
            lines.append("| " + " | ".join(["---"] * col_count) + " |")
            for r in norm_rows[1:]:
                lines.append("| " + " | ".join(r) + " |")
            lines.append("")
            total_chars += sum(sum(len(c) for c in r) for r in norm_rows)

    if truncated:
        lines.append("\n---\n")
        lines.append("> 💡 **提示**：本讲义篇幅宏大，在线阅读版已展示核心前序全章内容；如需查阅完整图文与末章习题，请直接点击页面下方附件下载原版 `.docx` 文档。")

    md = "\n".join(lines)
    md = re.sub(r"\n{3,}", "\n\n", md).strip()
    return sanitize_md_dollars(md)


def convert_html_to_markdown(filepath: str) -> str:
    html = open(filepath, "r", encoding="utf-8", errors="replace").read()
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "nav", "aside", "button"]):
        tag.decompose()

    body = soup.find("main") or soup.body or soup
    lines = [
        "> 📎 **本速查手册同时提供完整交互式 HTML 与高清 PDF 附件下载**，在线阅读版可直接配合右侧目录速查考点与手写代码模板。",
        "",
    ]

    def walk(node):
        if isinstance(node, NavigableString):
            return
        if not isinstance(node, Tag):
            return
        name = node.name.lower()

        if name in ("h1", "h2", "h3", "h4"):
            lvl = {"h1": "##", "h2": "##", "h3": "###", "h4": "####"}[name]
            txt = re.sub(r"\s+", " ", node.get_text(" ", strip=True))
            if txt:
                lines.append(f"\n{lvl} {txt}\n")
            return
        if name == "pre":
            code = node.get_text("\n")
            code_tag = node.find("code")
            lang = ""
            if code_tag and code_tag.get("class"):
                for cls in code_tag.get("class"):
                    if cls.startswith("language-"):
                        lang = cls.replace("language-", "")
            lines.append(f"\n```{lang}\n{code.strip()}\n```\n")
            return
        if name == "table":
            rows = []
            for tr in node.find_all("tr"):
                cells = [clean_cell_text(td.get_text(" ", strip=True)) for td in tr.find_all(["th", "td"])]
                if any(cells):
                    rows.append(cells)
            if rows:
                cols = max(len(r) for r in rows)
                lines.append("")
                for idx, r in enumerate(rows):
                    r = r + [""] * (cols - len(r))
                    lines.append("| " + " | ".join(r[:cols]) + " |")
                    if idx == 0:
                        lines.append("| " + " | ".join(["---"] * cols) + " |")
                lines.append("")
            return
        if name in ("ul", "ol"):
            for li in node.find_all("li", recursive=False):
                txt = re.sub(r"\s+", " ", li.get_text(" ", strip=True))
                if txt:
                    lines.append(f"- {txt}")
            lines.append("")
            return
        if name == "p":
            txt = re.sub(r"\s+", " ", node.get_text(" ", strip=True))
            if txt:
                lines.append(txt + "\n")
            return

        for child in node.children:
            walk(child)

    walk(body)
    md = "\n".join(lines)
    md = re.sub(r"\n{3,}", "\n\n", md).strip()
    return sanitize_md_dollars(md)


def copy_resource_file(src_path: str, existing_stored_name: str | None = None):
    ext, mime, ftype = detect_file_meta(src_path)
    stored_name = existing_stored_name or f"{uuid.uuid4()}{ext}"
    dst_data = os.path.join(DATA_UPLOADS, stored_name)
    dst_content = os.path.join(CONTENT_UPLOADS, stored_name)
    shutil.copy2(src_path, dst_data)
    shutil.copy2(src_path, dst_content)
    size = os.path.getsize(src_path)
    return stored_name, os.path.basename(src_path), mime, ext, size, ftype


def upsert_resource(cur, src_path, title, desc, category_id, note_id, now_str):
    orig_name = os.path.basename(src_path)
    row = cur.execute(
        "SELECT id, stored_name FROM resources WHERE original_name = ? AND category_id = ?",
        (orig_name, category_id),
    ).fetchone()
    existing_stored = row[1] if row else None
    stored_name, orig_name, mime, ext, size, ftype = copy_resource_file(src_path, existing_stored)

    if row:
        cur.execute(
            """UPDATE resources
               SET title = ?, description = ?, mime_type = ?, file_ext = ?, file_size = ?,
                   file_type = ?, note_id = ?, is_public = 1, is_inline_asset = 0
               WHERE id = ?""",
            (title, desc, mime, ext, size, ftype, note_id, row[0]),
        )
        return row[0], stored_name, size, "updated"
    else:
        cur.execute(
            """INSERT INTO resources
               (title, description, original_name, stored_name, mime_type, file_ext, file_size,
                file_type, note_id, category_id, is_public, is_inline_asset, downloads, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, ?)""",
            (title, desc, orig_name, stored_name, mime, ext, size, ftype, note_id, category_id, now_str),
        )
        return cur.lastrowid, stored_name, size, "inserted"


def main():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    notes_added = 0
    notes_updated = 0
    res_count = 0

    for item in STUDY_ITEMS:
        src = item["src"]
        if not os.path.exists(src):
            print(f"[SKIP] Missing: {src}")
            continue

        if item["kind"] == "docx":
            md_content = convert_docx_to_markdown(src, item["note_title"])
        else:
            md_content = convert_html_to_markdown(src)

        tags_json = json.dumps(item["tags"], ensure_ascii=False)
        existing_note = cur.execute(
            "SELECT id FROM notes WHERE title = ?", (item["note_title"],)
        ).fetchone()

        if existing_note:
            note_id = existing_note[0]
            cur.execute(
                """UPDATE notes
                   SET summary = ?, content = ?, category_id = ?, tags = ?,
                       is_published = 1, is_pinned = ?, updated_at = ?
                   WHERE id = ?""",
                (item["summary"], md_content, item["category_id"], tags_json, item["is_pinned"], now_str, note_id),
            )
            notes_updated += 1
            action = "updated"
        else:
            cur.execute(
                """INSERT INTO notes
                   (title, summary, content, category_id, tags, is_published, is_pinned, views, downloads, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, 1, ?, 0, 0, ?, ?)""",
                (item["note_title"], item["summary"], md_content, item["category_id"], tags_json, item["is_pinned"], now_str, now_str),
            )
            note_id = cur.lastrowid
            notes_added += 1
            action = "inserted"

        rid, sname, rsize, ract = upsert_resource(
            cur,
            src,
            item["resource_title"],
            item["summary"],
            item["category_id"],
            note_id,
            now_str,
        )
        res_count += 1
        print(f"[NOTE {action}] #{note_id} {item['note_title']} ({len(md_content)} chars) + res #{rid} ({rsize/1024:.0f} KB)")

        for extra in item.get("extra_files", []):
            if os.path.exists(extra["src"]):
                erid, _, esize, _ = upsert_resource(
                    cur,
                    extra["src"],
                    extra["title"],
                    extra["desc"],
                    item["category_id"],
                    note_id,
                    now_str,
                )
                res_count += 1
                print(f"  + [EXTRA RES] #{erid} {extra['title']} ({esize/1024:.0f} KB)")

    for standalone in STANDALONE_RESOURCES:
        if os.path.exists(standalone["src"]):
            srid, _, ssize, sact = upsert_resource(
                cur,
                standalone["src"],
                standalone["title"],
                standalone["desc"],
                standalone["category_id"],
                None,
                now_str,
            )
            res_count += 1
            print(f"[STANDALONE RES {sact}] #{srid} {standalone['title']} ({ssize/1024:.0f} KB)")

    conn.commit()
    total_notes = cur.execute("SELECT COUNT(*) FROM notes WHERE is_published = 1").fetchone()[0]
    total_res = cur.execute("SELECT COUNT(*) FROM resources WHERE is_public = 1 AND is_inline_asset = 0").fetchone()[0]
    conn.close()
    print(f"\nDONE! Notes added={notes_added}, updated={notes_updated} (total published={total_notes}); Study resources synced={res_count} (total public={total_res}).")


if __name__ == "__main__":
    main()
