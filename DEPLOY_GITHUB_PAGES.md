# 🚀 GitHub Pages 纯静态部署 + 自定义 `.com` 域名指南

本项目现已同时支持 **双模式运行**：
- **本地全栈模式（保留原样）**：`npm start` 启动本地 Express + SQLite（`http://localhost:3001`），可随时在线写笔记、上传文件。
- **GitHub Pages 纯静态优先模式（零服务器、完全免费）**：`npm run build:github` 输出到 `client/dist-static/`，全部笔记、KaTeX 公式、像素小镇、四季实景与 25 款福瑞游戏均零后端运行！

---

## 一、如何首次推送到你的 GitHub 并上线（5 分钟搞定）

1. 登录你的 GitHub 账号，点击右上角 **`+` → `New repository`**，创建一个公开仓库（例如命名为 `dongdong-cabin`，也可以命名为 `<你的用户名>.github.io`）。
2. 在本地项目根目录 `d:\Gemini\work\personal` 打开终端，执行：
   ```powershell
   git init
   git branch -M main
   git add .
   git commit -m "Initial commit: Dongdong's Furry Cabin & Knowledge Base"
   git remote add origin https://github.com/<你的GitHub用户名>/<仓库名>.git
   git push -u origin main
   ```
3. 打开 GitHub 仓库页面 → **Settings（设置）** → 左侧 **Pages** → **Build and deployment** → 将 Source 改为 **`GitHub Actions`**。
4. 稍等约 1~2 分钟，**Actions** 标签页里的 `Deploy Pure-Static Site to GitHub Pages` 变绿后，页面顶部就会给出你的免费公网访问链接：
   - 普通仓库：`https://<你的用户名>.github.io/<仓库名>/`
   - 个人主页仓库：`https://<你的用户名>.github.io/`

---

## 二、平时怎么添加/修改笔记并自动发布？

有两种超顺手的方式，任选其一：

### 方式 A：直接本地写 `.md` 文件推到 GitHub（最轻便）
1. 直接在 `content/notes/` 目录下新建一个 `.md` 文件，例如 `040-操作系统复习.md`，顶部加上简单头部信息即可：
   ```markdown
   ---
   title: "操作系统期末核心考点梳理"
   summary: "进程调度、死锁、虚拟内存与文件系统一页速查"
   category: "大三·操作系统"
   tags: ["操作系统", "期末复习"]
   is_pinned: false
   ---

   # 操作系统期末核心考点梳理
   这里正常写 Markdown 与 $LaTeX$ 公式即可！
   ```
2. 推送到 GitHub，GitHub Actions 会自动重新生成索引并上线：
   ```powershell
   git add content/
   git commit -m "add note: 操作系统复习"
   git push
   ```

### 方式 B：用本地后台写好后一键导出同步
1. 本地 `npm start` 在 `http://localhost:3001/admin` 写好笔记；
2. 执行 `npm run export:content` 将本地数据库同步导出到 `content/notes/*.md` 与 `content/meta.json`；
3. `git add content/ && git commit -m "sync notes" && git push`。

> 💡 **关于 PDF / PPT 附件**：默认 `.gitignore` 忽略了本地 480 MB 的 `data/uploads/` 以保证仓库轻快；若希望特定 PDF/PPT 也在 GitHub Pages 上可在线预览下载，把对应文件放进 `content/uploads/` 并提交即可（GitHub 单个文件上限 100 MB，Pages 总容量上限 1 GB）。

---

## 三、如何购买 `.com` 域名并绑定到 GitHub Pages？

### 1. 去哪买 `.com` 域名最划算？（避坑指南）
| 注册商 | `.com` 参考价 | 特点 |
| :--- | :--- | :--- |
| **Cloudflare Registrar** | 约 \$10.44/年（~¥75/年） | **零加价成本价**，续费不涨价，自带免费隐私保护与全球 CDN，强烈推荐 |
| **Porkbun** | 约 \$11/年（~¥80/年） | 界面友好、支持支付宝、续费透明、免费 WHOIS 隐私保护 |
| **阿里云万网 / 腾讯云** | 首年 ~¥75，续费 ~¥85 | 国内支付最方便，需实名认证；绑定 GitHub Pages（海外托管）**无需 ICP 备案** |

> 避坑提醒：部分商家首年标价很低但次年续费翻倍，优先选择 **Cloudflare / Porkbun** 这类“成本价透明续费”的注册商。

### 2. 买完 `.com` 后，3 步绑定到你的网站（免费送 HTTPS 绿锁）
假设你买到了 `dongdongcabin.com`：

1. **在域名商的 DNS 解析面板添加 5 条记录**：
   - 添加 4 条 **`A`** 记录（主机记录填 `@`，指向 GitHub Pages 官方 IP）：
     - `185.199.108.153`
     - `185.199.109.153`
     - `185.199.110.153`
     - `185.199.111.153`
   - 添加 1 条 **`CNAME`** 记录：
     - 主机记录：`www`
     - 记录值：`<你的GitHub用户名>.github.io`
2. **在仓库根目录新建一个名为 `CNAME` 的纯文本文件**（无后缀），里面只写一行你的域名：
   ```
   dongdongcabin.com
   ```
   推送到 GitHub 后，本项目构建脚本 `scripts/build-github.mjs` 会自动把 `CNAME` 打包进发布产物，保证每次更新都不会掉域名绑定！
3. **在 GitHub 仓库启用 HTTPS**：
   - 打开仓库 **Settings → Pages → Custom domain**，填入 `dongdongcabin.com` 并点击 Save；
   - 等待 DNS 生效（通常 5~30 分钟）后，勾选 **`Enforce HTTPS`**，即可通过 `https://dongdongcabin.com` 访问你的专属像素小屋啦！
