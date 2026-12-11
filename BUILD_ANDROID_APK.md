# 《东东的小屋》全量离线 Android APK 下载与构建指南

本项目已集成 **Capacitor 6 + GitHub Actions** 全自动云端编译流水线，每次推送代码到 `main` 分支（或手动触发构建）都会自动打包一份**完整离线版 Android 安装包（约 70 MB）**，内含：

- 全部像素小镇 / 浮空岛 / 地牢探索世界
- 全部 28 款自研福瑞像素小游戏与街机厅
- 全部 55+ 篇计算机与学习笔记
- 全部 85 节高考刷题学院课程 + 180 道题库
- 全部 `content/uploads/` 离线附件与资料（无需联网即可阅读）

---

## 一、手机直接下载安装（推荐，无需电脑配置环境）

1. **永久一键下载页（始终指向最新构建）**：
   - 打开 GitHub Release 页面：
     `https://github.com/mujuesheng/dongdong-cabin/releases/tag/latest-apk`
   - 在页面底部的 **Assets** 区域点击下载 **`dongdong-cabin-full.apk`**。
   - 也可以在仓库的 **Actions → Build Full Offline Android APK** 最新成功记录的 **Artifacts** 中下载 `dongdong-cabin-full-apk` 压缩包。

2. **Android 手机安装步骤**：
   - 下载完成后直接点击 `dongdong-cabin-full.apk`。
   - 若系统提示「禁止安装未知来源应用」，点击「设置」开启当前浏览器或文件管理器的安装权限，然后返回继续安装。
   - 若手机管家提示“调试签名/未上架应用商店”，选择「仍要安装 / 了解风险并安装」即可（该安装包由本仓库 GitHub Actions 自动编译，源码完全透明）。

3. **原生体验特性**：
   - **沉浸式全屏**：自动隐藏系统状态栏与导航栏，支持横竖屏自由旋转。
   - **智能返回键**：在弹窗或小游戏中按手机返回键会优先关闭当前窗口；在笔记/资料子页按返回键会返回上一页；在主页连续按两次返回键才会退出应用。
   - **零延迟音效**：已解除 WebView 音频手势限制，离线 BGM 与像素音效即刻生效。

---

## 二、手动触发云端重新打包

1. 进入 GitHub 仓库页面，点击顶部 **Actions**。
2. 在左侧选择 **Build Full Offline Android APK**。
3. 点击右上角 **Run workflow** → 确认分支为 `main` → 点击绿色按钮即可在云端重新编译并自动刷新 `latest-apk` 下载链接（约 3~5 分钟）。

---

## 三、本地自行编译（可选，需要 JDK 17 + Android SDK）

如果电脑已安装 **Node.js 22+**、**JDK 17** 与 **Android SDK (API 34)**，可在项目根目录依次执行：

```bash
# 1. 安装依赖
npm install
npm --prefix client install

# 2. （可选）重新生成像素风 App 图标
python scripts/generate-app-icons.py

# 3. 构建全量离线静态资源包（含 content/uploads/ 附件）
node scripts/build-github.mjs --include-uploads

# 4. 生成并配置 Capacitor Android 原生工程
cd client
npx cap add android
node ../scripts/configure-android-project.mjs
npx cap sync android

# 5. 编译可安装的 Debug APK
cd android
./gradlew assembleDebug
```

编译产物位于：`client/android/app/build/outputs/apk/debug/app-debug.apk`（`client/android/` 与 `*.apk` 均已加入 `.gitignore`，不会污染 Git 仓库）。

---

## 四、PWA 添加到主屏幕（免安装轻量版）

除了原生 APK，在线网页版也已配置完整的 `manifest.webmanifest` 与专属像素狐狸小屋图标：
- **Android Chrome / Edge**：访问在线网站后点击浏览器菜单 →「安装应用 / 添加到主屏幕」。
- **iOS Safari**：点击底部分享按钮 →「添加到主屏幕」。
