# 《福瑞小镇》 (Furry Town) Desktop / Steam 壳工程

本目录为《福瑞小镇》独立商业桌面端（Electron + `steamworks.js`）封装工程，负责加载前端 `client/dist-steam` 离线包，并向渲染层注入 `window.furryTownDesktop` 原生桥接能力（窗口控制、全屏切换、Steam 成就、Rich Presence 与云存档回退）。

## 目录结构

- `package.json`：Electron 与 `electron-builder` 依赖、可选 `steamworks.js` 原生依赖及打包脚本。
- `main.cjs`：Electron 主进程（1280×720 暖暗背景窗口、`F11` 全屏快捷键、安全 IPC 处理器、Steamworks 优雅降级）。
- `preload.cjs`：通过 `contextBridge` 安全暴露 `window.furryTownDesktop`（与 `client/src/lib/steamBridge.ts` 严格对应）。
- `electron-builder.yml`：Windows NSIS 安装包 + Portable 绿色便携版构建配置，自动打包 `../client/dist-steam`。

---

## 1. 安装依赖

```bash
cd desktop
npm install
```

> 说明：`steamworks.js` 声明在 `optionalDependencies` 中。即使本地未安装 Steam 客户端或未编译原生插件，应用仍会以「桌面版 · 离线模式」正常启动，不会崩溃。

---

## 2. 本地开发与调试

### 方式 A：加载前端 Steam 构建产物（推荐验证离线包）

```bash
# 1. 在项目根目录或 client 目录构建 Steam 离线版
npm --prefix client run build:steam

# 2. 启动桌面壳
npm --prefix desktop run dev
```

### 方式 B：连接 Vite 开发服务器热重载（PowerShell）

```powershell
# 终端 1：启动前端 dev server
npm --prefix client run dev

# 终端 2：指定 FURRY_TOWN_URL 启动 Electron
$env:FURRY_TOWN_URL = "http://localhost:5173/?target=steam"
npm --prefix desktop run dev
```

---

## 3. Windows 商业打包

在打包前，务必先生成最新 `client/dist-steam` 静态包：

```bash
# 1. 构建 Steam 商业版前端
npm --prefix client run build:steam

# 2. 仅解包测试目录（快速验收，不打安装包）
npm --prefix desktop run pack

# 3. 输出 Windows NSIS 安装包 + Portable 便携版（产物在 desktop/release/）
npm --prefix desktop run dist:win
```

---

## 4. Steamworks 接入说明

### AppID 配置
- 默认使用 Valve 官方测试 AppID `480`（Spacewar）。
- 正式上线或接入自家 Steamworks 后台时，设置环境变量 `STEAM_APP_ID=<你的AppID>`，并在发布目录同级放置 `steam_appid.txt`（仅本地调试用；提交 SteamPipe 前请移除 `steam_appid.txt`）。

### 成就映射规范
- 前端 `client/src/lib/steamBridge.ts` 中的 `syncAchievementsToSteam()` 会读取 `townAchievements.ts` 全部已解锁成就，并按 `FT_ACH_<成就ID大写>` 格式推送到 `steamClient.achievement.activate(id)`（同一会话内自动去重）。
- 请在 Steamworks Partner 后台「统计与成就」中创建对应的 API Name（例如 `FT_ACH_FIRST_CATCH` 等）。

### Steam Cloud 与本地兜底存档
- 前端 `pushSteamCloudBackup()` 会调用 `saveSyncCodec.ts` 生成带 CRC32 校验的紧凑同步码，并写入 `furry_town_cloud_v1.ddc`。
- 当 Steam 客户端在线且 Steam Cloud 开启时，优先写入 Steam Remote Storage；无论在线与否，主进程都会同步在 `app.getPath('userData')/saves/furry_town_cloud_v1.ddc` 保留一份本地备份，确保离线玩家零丢档。

### 快捷键与窗口能力
- 默认分辨率 `1280×720`（最小 `960×540`），自动隐藏菜单栏。
- 按 `F11` 或调用渲染层 `toggleAppFullscreen()` 可随时切换无边框全屏。
