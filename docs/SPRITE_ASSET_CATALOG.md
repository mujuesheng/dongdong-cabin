# 《福瑞小镇 / 东东的小屋》全量精灵图与美术资产目录手册

> **最后更新**：2026-12-22  
> **资产总计**：**1,488** 个图像资产，共 **130.67 MB**（`client/public/` 1,485 个 + `client/src/assets/` 3 个；另有 2 个像素字体文件）  
> **重构范围**：已完成 `client/public/sprites/nb3/` 下全部 **889** 个原平铺精灵文件的分层目录整理，根目录与 `actions_8f/` 根目录零散文件均为 **0**。

---

## 1. 全项目图像资产总览

| 目录路径 | 用途说明 | 文件数 | 体积 (MB) | 组织状态 | 运行时加载入口 |
| :--- | :--- | ---: | ---: | :--- | :--- |
| `client/public/sprites/nb3/` | 角色/宠物/NPC 行走表、动作表与 8 帧动作条 | **889** | **75.16** | 已按 48 个分层子目录归类 | `client/src/lib/nb3SpriteEngine.ts`、`nb3Customization.ts` |
| `client/public/modular_hd/` | 建筑、家具、道具、瓦片、可破坏物、武器、怪物与 Boss | **357** | **29.58** | 已按 8 个子目录归类（+ `manifest.json`） | `client/src/lib/modularHdSprites.ts` |
| `client/public/scenes/hd/` | 室内/室外四季/外域/怪谈副本/地牢群系/剧情背景图 | **138** | **22.24** | 按业务前缀平铺命名 | `hiRes*.ts` 与各场景渲染器 |
| `client/public/portraits/hd/` | 对话框高清像素头像（7 主角×4 表情 + 60 群像角色） | **88** | **0.75** | 按角色/前缀命名 | `client/src/components/PixelPortrait.tsx` |
| `client/public/ui/hd/` | 分区高清大地图、面板边框与 UI 套件 | **9** | **2.39** | 已归类 | 地图与主题 CSS/TSX |
| `client/public/icons/` | PWA / 移动端 / 桌面端应用图标 | **4** | **0.01** | 已归类 | `client/index.html`、`manifest.webmanifest` |
| `client/src/assets/` | Vite 静态打包内联图（`scenes/` 1 + `ui/` 2） | **3** | **0.52** | 已按子目录归类 | TSX 静态 `import` |
| **合计** | **全仓库图像资产** | **1,488** | **130.67** | — | — |

---

## 2. `client/public/sprites/nb3/` 分层目录结构（889 个文件 / 75.16 MB）

```text
client/public/sprites/nb3/
├── players/                     # 24 种可操作兽人/角色 × 16 张 = 384 文件 (32.02 MB)
│   ├── bear/                    # 16 文件
│   ├── bunny/                   # 16 文件
│   ├── cat/                     # 16 文件
│   ├── corgi/                   # 16 文件
│   ├── cuicuisha/               # 16 文件
│   ├── deer/                    # 16 文件
│   ├── dongdong/                # 16 文件
│   ├── dragon/                  # 16 文件
│   ├── dragonwolf/              # 16 文件
│   ├── fox/                     # 16 文件
│   ├── lingxun/                 # 16 文件
│   ├── mingsu/                  # 16 文件
│   ├── otter/                   # 16 文件
│   ├── owl/                     # 16 文件
│   ├── panda/                   # 16 文件
│   ├── panther/                 # 16 文件
│   ├── raccoon/                 # 16 文件
│   ├── ramian/                  # 16 文件
│   ├── rf_cui/                  # 16 文件（多段物种名特判）
│   ├── shiba/                   # 16 文件
│   ├── snowleopard/             # 16 文件
│   ├── tiger/                   # 16 文件
│   ├── wolf/                    # 16 文件
│   └── xiaoyu/                  # 16 文件
├── actions_8f/                  # 7 位核心角色真 8 帧交互动作条 × 49 张 = 343 文件 (28.03 MB)
│   ├── cuicuisha/               # 49 文件 (3.83 MB)
│   ├── dongdong/                # 49 文件 (3.89 MB)
│   ├── lingxun/                 # 49 文件 (3.91 MB)
│   ├── mingsu/                  # 49 文件 (4.08 MB)
│   ├── ramian/                  # 49 文件 (3.59 MB)
│   ├── rf_cui/                  # 49 文件 (3.30 MB)
│   └── xiaoyu/                  # 49 文件 (5.43 MB)
├── pets/                        # 8 种伴侣宠物 × 9 套专属 HD-256 步态表 = 72 文件 (2.44 MB)
│   ├── bunny/                   # 9 文件 (0.29 MB)
│   ├── cat/                     # 9 文件 (0.38 MB)
│   ├── dragon/                  # 9 文件 (0.34 MB)
│   ├── duck/                    # 9 文件 (0.25 MB)
│   ├── fox/                     # 9 文件 (0.33 MB)
│   ├── panda/                   # 9 文件 (0.23 MB)
│   ├── penguin/                 # 9 文件 (0.26 MB)
│   └── shiba/                   # 9 文件 (0.36 MB)
├── npcs/                        # 87 位全场景 NPC 行走/待机精灵表 (12.23 MB)
│   ├── town/                    # 27 文件 (2.47 MB) — 小镇常驻居民与伙伴
│   ├── mystery/                 # 24 文件 (4.01 MB) — 六大怪谈副本专属角色
│   ├── story/                   # 17 文件 (3.02 MB) — 主线与支线剧情角色
│   ├── interior/                #  9 文件 (1.22 MB) — 室内店铺与建筑内 NPC
│   ├── outer/                   #  8 文件 (1.25 MB) — 外域海滨/珊瑚/枫叶/极光 NPC
│   └── booth/                   #  2 文件 (0.26 MB) — 车站售票员与摊位主厨
└── sheets/                      # 3 张辅助配饰/历史图集 (0.07 MB)
    ├── pet_accessories_256.webp
    ├── nb3_accessories_64.webp
    └── nb3_pet_outfits_48.webp
```

### 2.1 `players/<species>/` 单物种内部 16 文件规范
每个物种目录均包含 **16 张 `.webp`**（24 × 16 = 384）：
- 基础表（2 张）：`player_<species>.webp`、`player_<species>_actions.webp`
- 7 套原生服装（`none` / `hoodie` / `overalls` / `cloak` / `plaid` / `sweater` / `cyber`），每套 2 张（14 张）：
  - `player_<species>_<outfit>.webp`（行走与待机帧条）
  - `player_<species>_<outfit>_actions.webp`（8 姿势静态动作表）

### 2.2 `pets/<species>/` 单宠物内部 9 文件规范
8 种宠物（`cat`、`shiba`、`bunny`、`fox`、`duck`、`dragon`、`panda`、`penguin`）均已全量升级为专属 **HD-256 4 帧步态表**（8 × 9 = 72 张，288 帧）：
- 原生毛茸茸（1 张）：`pet_<species>.webp`
- 8 套专属装扮（8 张）：`pet_<species>_{scarf,bowtie,crown,hat,shades,backpack,tophat,wings}.webp`

### 2.3 `actions_8f/<character>/` 真 8 帧动作条规范
7 位核心角色（`cuicuisha`、`dongdong`、`lingxun`、`mingsu`、`ramian`、`rf_cui`、`xiaoyu`）× 7 套服装 × 7 个高频动作（`sit_idle`、`drink_tea`、`crouch_pet`、`wave_greet`、`interact_use`、`cheer_joy`、`dance_loop` / `sleep_breathe`），共 **343 张 `2048×256` 原生 8 帧条**，全部登记在 `READY_8F_ACTIONS` 清单中实现零 404 加载。

---

## 3. 其他已分组美术资产目录明细

### 3.1 `client/public/modular_hd/`（357 个图像 + `manifest.json`，29.58 MB）
由 `client/src/lib/modularHdSprites.ts` 统一懒加载，像素级边界框对齐数据存放在 `modularHdBboxes.ts`：

| 子目录 | 文件数 | 体积 (MB) | 说明 |
| :--- | ---: | ---: | :--- |
| `props/` | 79 | 4.79 | 户外与场景装饰物件（路灯、樱花树、摊位、船只、招牌等） |
| `buildings/` | 62 | 10.37 | 小镇建筑、外域地标、室内店面外壳与设施 |
| `bosses/` | 55 | 9.86 | 地牢 24 大 Boss 及多阶段形态立绘/精灵 |
| `furniture/` | 54 | 2.34 | 东东小屋客厅/阁楼/花房可摆放家具 |
| `weapons/` | 37 | 0.26 | 地牢 Roguelike 武器图标与挥砍外观 |
| `monsters/` | 28 | 0.56 | 地牢普通怪与精英怪精灵 |
| `tilesets/` | 24 | 1.03 | 地面、墙面、栈道与地形拼接瓦片 |
| `destructibles/` | 18 | 0.37 | 地牢木箱、陶罐、水晶簇等可破坏物 |

### 3.2 `client/public/scenes/hd/`（138 个文件，22.24 MB）
按前缀分为 9 组：
- `inst_dungeon_*.webp`（24）：24 种地牢主题群系背景
- `inst_story_*.webp`（17）：主线/支线高光剧情 CG 场景
- `outdoor_*.webp`（23）：庭院、农场、温泉、鱼塘、车站（含春夏秋冬四季与前景层）及夜市
- `inst_manor_*` / `inst_maple_*` / `inst_ship_*` / `inst_train_*` / `inst_zoo_*` / `inst_lighthouse_*`（31）：六大怪谈副本分房间背景
- `building_*.webp`（10）：各可进入建筑内部全景
- `outer_*.webp`（9）：外域 4 镇（净化/异象双版本）+ 街机大厅
- `indoor_*.webp`（8）：小屋 6 套客厅主题 + 阁楼 + 阳光露台
- `mystery_*.webp`（6）：六大怪谈副本入口总览背景
- `landmark_*.webp`（3）+ `sky_valley_*.webp`（3）+ `game_*.webp`（2）+ `zoo_plaza_*.webp`（2）

### 3.3 `client/public/portraits/hd/`（88 个文件，0.75 MB）
由 `client/src/components/PixelPortrait.tsx` 自动路由，零 404：
- **7 位核心主角 × 4 种表情**（28 张）：`{dongdong,cuicuisha,mingsu,xiaoyu,lingxun,ramian,rf_cui}_{neutral,happy,surprised,serious}.webp`
- **60 位小镇居民、室内店长、怪谈角色与外域 NPC 头像**（60 张）：`cast_<id>.webp`

### 3.4 `client/public/ui/hd/`、`icons/` 与 `client/src/assets/`
- `ui/hd/`（9 文件，2.39 MB）：5 张分区高清世界地图（`ui_map_{city,country,dongdong,seaside,towns}_hd.webp`）、2 张像素九宫格边框（`ui_panel_frame_{wood,arcane}.png`），以及 2 张历史未引用图（见第 5 节）。
- `icons/`（4 文件，0.01 MB）：`apple-touch-icon.png`、`icon-192.png`、`icon-512.png`、`icon-1024.png`。
- `client/src/assets/`（3 图像 + 2 字体）：`scenes/`（1）、`ui/`（2）、`fonts/`（2 个像素字体）。

---

## 4. 运行时路径解析与新增资产规范

| 资产类型 | 路径解析函数 / 模块 | 解析规则 |
| :--- | :--- | :--- |
| `nb3` 基础/服装/宠物/NPC 表 | `resolveNb3SpriteRelPath(file)` (`client/src/lib/nb3SpriteEngine.ts`) | `player_rf_cui*` -> `players/rf_cui/`；`player_<sp>*` -> `players/<sp>/`；`pet_<sp>*` -> `pets/<sp>/`；`{town,mystery,story,interior,outer,booth}_*` -> `npcs/<cat>/`；`pet_accessories_256` / `nb3_*` -> `sheets/` |
| `nb3` 真 8 帧动作条 | `resolveNb3Action8fRelPath(key)` (`client/src/lib/nb3SpriteEngine.ts`) | `rf_cui_*` -> `actions_8f/rf_cui/`；其余 `<char>_*` -> `actions_8f/<char>/` |
| `nb3` 配饰兜底图集 | `ensurePetAccSheet()` / `ensureCharAccSheet()` (`client/src/lib/nb3Customization.ts`) | 指向 `./sprites/nb3/sheets/pet_accessories_256.webp` 与 `./sprites/nb3/sheets/nb3_accessories_64.webp` |
| `modular_hd` 物件 | `getModularImage(cat, name)` (`client/src/lib/modularHdSprites.ts`) | 指向 `./modular_hd/${cat}/${name}.webp` |
| `portraits/hd` 头像 | `PixelPortrait.tsx` | 指向 `./portraits/hd/${id}_${expr}.webp` 或 `./portraits/hd/cast_${castId}.webp` |

> **新增 NB3 精灵提示**：以后只需按上述前缀放入对应子目录，并在 `NB3_SPRITE_MANIFEST` 或 `READY_8F_ACTIONS` 中登记原始 stem 名即可，无需修改路径拼接逻辑；如新增含下划线的复合角色名（类似 `rf_cui`），记得在 `resolveNb3SpriteRelPath` 与 `resolveNb3Action8fRelPath` 中同步加入特判。

---

## 5. 疑似未引用 / 历史遗留资产审计清单（仅列出，未删除）

本次全仓库静态扫描（覆盖 `client/src/**`、`client/index.html`、`desktop/**` 及所有清单文件）共发现 **8 个未被运行时引用的文件（总计 1.08 MB）**，另附 **2 个代码有引用但主流程已极少触发的旧版兜底图集**。**所有文件均已保留在磁盘上，等待确认后再决定是否清理。**

### 5.1 完全未被引用的文件（8 个 / 1.08 MB）

| 文件路径 | 大小 | 审计原因 | 建议 |
| :--- | ---: | :--- | :--- |
| `client/public/ui/hd/ui_world_map_bg.webp` | 498.3 KB | 早期单张世界地图底图，已被 5 张分区高清地图 (`ui_map_*_hd.webp`) 取代 | 可确认后删除 |
| `client/public/ui/hd/ui_hud_bar_kit.png` | 231.5 KB | 早期 HUD 切图套件原图，未被 CSS/TSX 引用 | 可确认后删除 |
| `client/public/sprites/nb3/players/dongdong/player_dongdong.webp` | 112.2 KB | 与 `player_dongdong_hoodie.webp` 内容重复，`getOrLoadSprite()` 已自动重定向 | 可确认后删除 |
| `client/public/sprites/nb3/npcs/town/town_rf_cui.webp` | 102.9 KB | 旧命名遗留（`NB3_SPRITE_MANIFEST` 实际登记的是 `town_rf_cuimingzhe.webp`） | 核对两图差异后删除冗余张 |
| `client/public/sprites/nb3/players/dongdong/player_dongdong_actions.webp` | 81.2 KB | 与 `player_dongdong_hoodie_actions.webp` 重复，`getOrLoadSprite()` 已自动重定向 | 可确认后删除 |
| `client/public/sprites/nb3/players/fox/player_fox_actions.webp` | 63.5 KB | 旧通用狐狸动作表，已被 7 套分服装动作表（`player_fox_<outfit>_actions.webp`）取代 | 可确认后删除 |
| `client/public/icons/icon-1024.png` | 6.9 KB | 高分打包源图标，运行时页面不加载 | **建议保留**（发版母图） |
| `client/public/sprites/nb3/sheets/nb3_pet_outfits_48.webp` | 4.3 KB | 早期 48px 宠物叠加装扮图集，已被 72 张 HD-256 宠物步态表全面替代 | 可确认后删除 |

### 5.2 代码仍有引用但属于历史兜底层的图集（2 个 / 64 KB）

| 文件路径 | 当前引用位置 | 说明 |
| :--- | :--- | :--- |
| `client/public/sprites/nb3/sheets/pet_accessories_256.webp` | `nb3Customization.ts`、`nb3SpriteEngine.ts` | 8 只宠物已全部升级为专属 72 张 HD-256 步态表，此图集仅作为未来未制作专属步态表的新宠物兜底 |
| `client/public/sprites/nb3/sheets/nb3_accessories_64.webp` | `nb3Customization.ts` | 操作人物配饰叠加功能已按需求永久关闭，目前仅保留在 `preloadNb3AccessorySheets()` 兼容入口中 |
