import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  RefreshCw,
  X,
} from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import {
  applyCompactSyncDataDetailed,
  DEVICE_CALIBRATED_PREF_KEYS,
  exportCompactSyncCode,
  previewCompactSyncCode,
  reloadAllAudioPersistence,
  type ExportSyncCodeResult,
  type SyncCodePreviewResult,
} from '../lib/saveSyncCodec';
import {
  PASSIVE_BOOT_ONLY_KEYS,
  saveActiveSlotSnapshot,
  SLOT_PRESERVED_PREF_KEYS,
} from '../lib/saveSlotManager';
import { invalidateAnomalyTrainSaveCache } from '../lib/anomalyTrainData';
import { invalidateGameSettingsCache } from '../lib/gameSettings';
import { invalidateIndoorPropsStoryCache } from '../lib/hiResIndoorProps';
import { invalidateLivingWorldSnapshotCache } from '../lib/livingNpcSchedule';
import { invalidateMainStoryCache } from '../lib/mainStoryScript';
import { invalidateCustomMuralCache } from '../lib/pixelMural';
import { invalidateWorldLoreCache } from '../lib/storyArcs/worldLoreEggs';
import {
  downloadHonorCardPng,
  renderHonorCardDataUrl,
} from '../lib/honorCardRenderer';
import {
  buildSaveBackupEnvelope,
  computeSaveChecksum,
  findCorruptedJsonEntries,
  isManagedSaveKey,
  summarizeSaveEntries,
  validateSaveBackupJson,
  type SaveChecksumStatus,
  type SaveContentSummary,
} from '../utils/saveIntegrity';

export interface SaveBackupModalProps {
  open: boolean;
  onClose: () => void;
  onRestored?: () => void;
}

export interface DongdongSaveBackupPayload {
  schema?: 'furry-town-save-v2';
  version: 1 | 2;
  app: 'dongdong-cabin';
  exportedAt: string;
  checksum?: string;
  data: Record<string, string>;
}

type BackupCategoryId = 'character_decor' | 'pastoral_collection' | 'arcade_dungeon';

interface ScannedSaveEntry {
  key: string;
  value: string;
  bytes: number;
  label: string;
  category: BackupCategoryId;
}

interface CategorySummary {
  id: BackupCategoryId;
  title: string;
  icon: PixelUiIconName;
  subtitle: string;
  entries: ScannedSaveEntry[];
  totalBytes: number;
}

interface RestoreResult {
  restoredCount: number;
  ignoredCount: number;
  restoredBytes: number;
  exportedAt: string | null;
  sourceName: string;
  slotWarning?: string;
}

interface PendingJsonImport {
  rawText: string;
  sourceName: string;
  entries: Record<string, string>;
  summary: SaveContentSummary;
  checksumStatus: SaveChecksumStatus;
  checksum?: string;
  expectedChecksum?: string;
  entryCount: number;
  ignoredCount: number;
  bytes: number;
  exportedAt: string | null;
  version?: number;
}

const CATEGORY_META: Record<
  BackupCategoryId,
  { title: string; icon: PixelUiIconName; subtitle: string; badgeClass: string }
> = {
  character_decor: {
    title: '角色与装修',
    icon: 'decor',
    subtitle: '角色外观 · 宠物羁绊 · 家具布局 · 偏好设置',
    badgeClass: 'border-[#d8be90] bg-[#fdf7ea] text-[#7a4d10]',
  },
  pastoral_collection: {
    title: '田园生活与收藏',
    icon: 'spring',
    subtitle: '小镇经济 · 像素农场 · 料理成就 · 相册八音盒',
    badgeClass: 'border-[#b7d8c9] bg-[#e6f2ec] text-[#175440]',
  },
  arcade_dungeon: {
    title: '游艺厅与地牢战绩',
    icon: 'arcade',
    subtitle: '21+ 街机纪录 · 空洞地牢 · 无尽塔 · 躺平发育',
    badgeClass: 'border-[#c5d3de] bg-[#eef3f7] text-[#2f5d7c]',
  },
};

const KNOWN_KEY_DIRECTORY: Record<string, { label: string; category: BackupCategoryId }> = {
  // 角色与装修
  dongdong_cabin_character_v1: { label: '冒险者形象与昵称', category: 'character_decor' },
  dongdong_world_character_v1: { label: '大世界冒险者形象缓存', category: 'character_decor' },
  dongdong_character_wardrobe_slots_v1: { label: '衣橱套装预设方案', category: 'character_decor' },
  dongdong_cabin_pet_v1: { label: '伙伴宠物形象与名字', category: 'character_decor' },
  dongdong_world_pet_v1: { label: '大世界伙伴宠物缓存', category: 'character_decor' },
  dongdong_pet_bond_v1: { label: '宠物亲密度与等级', category: 'character_decor' },
  dongdong_pet_tricks_v1: { label: '宠物才艺与互动技能', category: 'character_decor' },
  dongdong_cabin_decor_v2: { label: '小屋装修与家具摆放', category: 'character_decor' },
  dongdong_cabin_explore_v1: { label: '小屋探索与交互记录', category: 'character_decor' },
  dongdong_equipped_title_v1: { label: '护照当前佩戴称号', category: 'character_decor' },
  dongdong_custom_mural_v1: { label: '自定义像素壁画作品', category: 'character_decor' },
  dongdong_mural_rewarded_v1: { label: '像素壁画奖励状态', category: 'character_decor' },
  dongdong_aquarium_theme_v1: { label: '水族馆主题背景设置', category: 'character_decor' },
  dongdong_audio_prefs_v1: { label: `${EDITION.isPureGame ? '全镇' : '全站'}音效与音量偏好`, category: 'character_decor' },
  dongdong_world_bgm_v1: { label: '世界背景音乐配置', category: 'character_decor' },
  dongdong_jukebox_mode_v1: { label: '留声机点播模式偏好', category: 'character_decor' },
  dongdong_rf_bard_song_v1: { label: '星弦魔法铺吟游曲目偏好', category: 'character_decor' },
  dongdong_dungeon_bgm_muted: { label: '地牢音乐静音开关', category: 'character_decor' },
  dongdong_dungeon_bgm_vol: { label: '地牢音乐音量设置', category: 'character_decor' },
  lying_flat_bgm_muted: { label: '猛鬼宿舍音乐静音开关', category: 'character_decor' },
  lying_flat_bgm_volume: { label: '猛鬼宿舍音乐音量设置', category: 'character_decor' },
  dongdong_dungeon_keybinds_v1: { label: '地牢自定义键位方案', category: 'character_decor' },
  dongdong_dungeon_feel_v1: { label: '地牢打击感与震动偏好', category: 'character_decor' },
  dongdong_dungeon_bottombar_collapsed_v1: { label: '地牢底栏折叠状态', category: 'character_decor' },
  dongdong_dungeon_touch_pref_v1: { label: '地牢触屏操控偏好', category: 'character_decor' },
  dongdong_dorm_touch_pref_v1: { label: '猛鬼宿舍触屏操控偏好', category: 'character_decor' },
  dongdong_touch_controls_enabled_v1: { label: '通用虚拟摇杆开关', category: 'character_decor' },
  dongdong_touch_controls_layout_v1: { label: '虚拟摇杆布局校准', category: 'character_decor' },
  dongdong_webgl2_prefs_v1: { label: 'WebGL2 像素画质与滤镜偏好', category: 'character_decor' },
  dongdong_vn_auto_speed_v1: { label: '剧情自动播放速度偏好', category: 'character_decor' },
  dongdong_gacha_lighting_v1: { label: '扭蛋机灯光氛围偏好', category: 'character_decor' },
  dongdong_monopoly_speed_v1: { label: '大富翁棋盘动画速度', category: 'character_decor' },
  dongdong_rhythm_offset_ms_v1: { label: '节奏大师音频延迟校准', category: 'character_decor' },
  dongdong_cmd_recent_v1: { label: '快捷指令最近使用记录', category: 'character_decor' },
  dongdong_menu_badge_dismissed_v1: { label: '菜单红点已读状态', category: 'character_decor' },
  dongdong_courtyard_hint_dismissed_v1: { label: '庭院新手提示已读状态', category: 'character_decor' },
  ...(EDITION.hasStudyFeatures
    ? {
        dongdong_pomodoro_v1: { label: '番茄钟学习专注记录', category: 'character_decor' as const },
        dongdong_pomodoro_stats_v1: { label: '番茄钟累计专注统计', category: 'character_decor' as const },
        dongdong_demidovich_progress_v1: { label: '吉米多维奇数学刷题进度', category: 'character_decor' as const },
        dongdong_gaokao_academy_v1: { label: '学园知识复习进度', category: 'character_decor' as const },
      }
    : {}),
  furry_town_settings_v1: { label: '画面、字幕与操控偏好设置', category: 'character_decor' },
  furry_town_welcome_seen_v1: { label: '新手欢迎引导完成状态', category: 'character_decor' },
  furry_town_tracker_collapsed_v1: { label: '任务追踪栏折叠状态', category: 'character_decor' },

  // 田园生活与收藏
  furry_town_main_story_v1: { label: '星穹归航 36 幕主线剧情与三结局档案', category: 'pastoral_collection' },
  furry_town_side_quests_v1: { label: '12 条亲友支线剧情完成进度', category: 'pastoral_collection' },
  furry_town_world_lore_v1: { label: '12 枚大世界奇闻拾取收藏', category: 'pastoral_collection' },
  furry_town_gameplay_loop_v1: { label: '小镇繁荣建设与便当盒状态', category: 'pastoral_collection' },
  furry_town_cameo_eggs_v1: { label: '小镇彩蛋与访客偶遇记录', category: 'pastoral_collection' },
  furry_town_friend_memories_v1: { label: '亲友回忆相簿与剧情节点', category: 'pastoral_collection' },
  dongdong_story_theater_save_v1: { label: '星穹剧场番外副本进度', category: 'pastoral_collection' },
  dongdong_story_bookmarks_v1: { label: '剧情回看与对话书签收藏', category: 'pastoral_collection' },
  dongdong_town_meta_v1: { label: '小镇蜜罐币经济与扭蛋图鉴', category: 'pastoral_collection' },
  dongdong_town_honey_coins_v1: { label: '历史蜜罐币钱包余额', category: 'pastoral_collection' },
  dongdong_town_season_v1: { label: '小镇当前季节设定', category: 'pastoral_collection' },
  dongdong_farm_v1: { label: '像素农场与作物成长', category: 'pastoral_collection' },
  dongdong_cooking_v1: { label: '像素厨房料理与食谱', category: 'pastoral_collection' },
  dongdong_kitchen_mastery_v1: { label: '像素厨房料理精通等级', category: 'pastoral_collection' },
  dongdong_aquarium_daily_feed_v1: { label: '水族馆每日喂鱼互动', category: 'pastoral_collection' },
  dongdong_sunroom_tea_v1: { label: '观星展馆品茶与每日茶叙', category: 'pastoral_collection' },
  dongdong_rf_magic_shop_v1: { label: '星弦魔法杂货铺购买记录', category: 'pastoral_collection' },
  dongdong_tavern_comm_v1: { label: '风语酒馆每日冒险委托', category: 'pastoral_collection' },
  dongdong_claimed_ach_v1: { label: '已领取成就奖杯记录', category: 'pastoral_collection' },
  dongdong_seen_unlocked_ach_v1: { label: '已查看解锁成就通知', category: 'pastoral_collection' },
  dongdong_daily_quests_v1: { label: '每日小镇委托任务', category: 'pastoral_collection' },
  dongdong_daily_fortune_v1: { label: '每日神龛占卜运势', category: 'pastoral_collection' },
  dongdong_daily_activity_rewards_v1: { label: '每日活跃度奖励领取记录', category: 'pastoral_collection' },
  dongdong_daily_easter_aurora_bell_v1: { label: '极光雪松镇每日钟楼彩蛋', category: 'pastoral_collection' },
  dongdong_daily_easter_cabin_cozy_v1: { label: '小屋暖炉每日温馨彩蛋', category: 'pastoral_collection' },
  dongdong_daily_easter_coral_pearl_v1: { label: '珊瑚珍珠岛每日珍珠彩蛋', category: 'pastoral_collection' },
  dongdong_daily_easter_maple_shrine_v1: { label: '赤枫古镇每日神社彩蛋', category: 'pastoral_collection' },
  dongdong_daily_easter_seaside_bell_v1: { label: '海滨灯塔镇每日海风彩蛋', category: 'pastoral_collection' },
  dongdong_daily_easter_yard_charm_v1: { label: '小屋庭院每日风铃彩蛋', category: 'pastoral_collection' },
  dongdong_daily_easter_zoo_ticket_v1: { label: '404 动物园每日纪念票彩蛋', category: 'pastoral_collection' },
  dongdong_treasure_hunt_v1: { label: '小镇寻宝探险进度', category: 'pastoral_collection' },
  dongdong_photo_album_v1: { label: '像素照相馆珍藏相册', category: 'pastoral_collection' },
  dongdong_musicbox_v1: { label: '像素八音盒自编乐谱', category: 'pastoral_collection' },
  dongdong_guestbook_liked_v1: { label: '小镇留言板点赞记录', category: 'pastoral_collection' },
  dongdong_local_guestbook_v1: { label: '本地离线留言板记录', category: 'pastoral_collection' },
  dongdong_friend_bonding_v1: { label: '亲友赠礼与羁绊好感度', category: 'pastoral_collection' },
  dongdong_npc_gift_v1: { label: '大世界 NPC 赠礼互动记录', category: 'pastoral_collection' },
  dongdong_interior_npc_gift_v1: { label: '室内场景 NPC 赠礼记录', category: 'pastoral_collection' },
  dongdong_seaside_unlocked_v1: { label: '潮汐灯塔海滨镇解锁状态', category: 'pastoral_collection' },
  dongdong_seaside_save_v1: { label: '潮汐灯塔海滨镇游玩进度', category: 'pastoral_collection' },
  dongdong_coral_island_v1: { label: '珊瑚珍珠岛探索与收集', category: 'pastoral_collection' },
  dongdong_maple_town_v1: { label: '赤枫古镇游览与祈愿记录', category: 'pastoral_collection' },
  dongdong_aurora_town_v1: { label: '极光雪松镇探索与冰湖记录', category: 'pastoral_collection' },
  dongdong_outer_explore_seaside_v1: { label: '海滨镇全境探索点图鉴', category: 'pastoral_collection' },
  dongdong_outer_explore_coral_v1: { label: '珊瑚岛全境探索点图鉴', category: 'pastoral_collection' },
  dongdong_outer_explore_maple_v1: { label: '赤枫镇全境探索点图鉴', category: 'pastoral_collection' },
  dongdong_outer_explore_aurora_v1: { label: '极光镇全境探索点图鉴', category: 'pastoral_collection' },
  dongdong_outer_explore_hub_v1: { label: '外域地标枢纽探索记录', category: 'pastoral_collection' },

  // 游艺厅与地牢战绩（含 6 大推理怪谈副本）
  dongdong_anomaly_train_v1: { label: 'K404 午夜怪谈列车通关进度', category: 'arcade_dungeon' },
  dongdong_k404_completed_minigames_v1: { label: 'K404 列车解谜机关完成记录', category: 'arcade_dungeon' },
  dongdong_lighthouse_mystery_v1: { label: '雾海灯塔推理副本进度', category: 'arcade_dungeon' },
  dongdong_lighthouse_last_floor_v1: { label: '雾海灯塔上次探索楼层', category: 'arcade_dungeon' },
  dongdong_snowstorm_manor_v1: { label: '暴风雪山庄密室推理进度', category: 'arcade_dungeon' },
  dongdong_maple_parade_v1: { label: '赤枫百鬼夜行规则副本进度', category: 'arcade_dungeon' },
  dongdong_maple_talisman_seal_v1: { label: '赤枫符咒封印解谜记录', category: 'arcade_dungeon' },
  dongdong_midnight_zoo_v1: { label: '404 午夜动物园怪谈进度', category: 'arcade_dungeon' },
  dongdong_zoo_mirror_maze_v1: { label: '动物园镜面迷宫破解记录', category: 'arcade_dungeon' },
  dongdong_ghost_ship_v1: { label: '星潮幽灵船探秘副本进度', category: 'arcade_dungeon' },
  dongdong_ghost_ship_morse_lamp_v1: { label: '幽灵船摩斯信号灯解谜记录', category: 'arcade_dungeon' },
  dongdong_cloud_observatory_v1: { label: '停摆的云钟天文馆推理副本进度', category: 'arcade_dungeon' },
  dongdong_amber_museum_v1: { label: '第 0 号展厅·琥珀回声怪谈进度', category: 'arcade_dungeon' },
  dongdong_midnight_cinema_v1: { label: '午夜加映·胶片第 13 排副本进度', category: 'arcade_dungeon' },
  dongdong_honey_mill_v1: { label: '百年蜜酵失窃案·风车蜜坊谷进度', category: 'arcade_dungeon' },
  dongdong_horror_death_codex_v1: { label: '怪谈副本异常结局图鉴', category: 'arcade_dungeon' },
  dongdong_horror_deaths_seen_v1: { label: '已触发怪谈异常演出记录', category: 'arcade_dungeon' },
  dongdong_hollow_save_v1: { label: '空洞地牢冒险进度存档', category: 'arcade_dungeon' },
  dongdong_hollow_active_run_v1: { label: '空洞地牢进行中冒险中断存档', category: 'arcade_dungeon' },
  dongdong_dungeon_relics_v1: { label: '地牢已发现遗物图鉴', category: 'arcade_dungeon' },
  dongdong_dungeon_clear_records_v1: { label: '地牢通关与束缚战绩碑', category: 'arcade_dungeon' },
  dongdong_dungeon_selected_bindings_v1: { label: '深渊束缚契约预设', category: 'arcade_dungeon' },
  dongdong_hall_of_gods_v1: { label: '众神殿堂 24 雕像进度', category: 'arcade_dungeon' },
  dongdong_boss_rush_clears_v1: { label: 'Boss 车轮战通关纪录', category: 'arcade_dungeon' },
  dongdong_endless_tower_best_v1: { label: '无尽试炼塔最高层数', category: 'arcade_dungeon' },
  dongdong_lying_flat_v1: { label: '躺平发育 / 蜜罐币与猛鬼宿舍存档', category: 'arcade_dungeon' },
  dongdong_lying_flat_map_mastery_v1: { label: '猛鬼宿舍地图精通进度', category: 'arcade_dungeon' },
  dongdong_arcade_meta_v1: { label: '游艺厅街机星数与每日挑战', category: 'arcade_dungeon' },
  dongdong_archery_best_v1: { label: '森林射箭最高纪录', category: 'arcade_dungeon' },
  dongdong_blackjack_best_v1: { label: '森林二十一点最佳战绩', category: 'arcade_dungeon' },
  dongdong_breakout_best_v1: { label: '霓虹打砖块最高纪录', category: 'arcade_dungeon' },
  dongdong_bubble_best_v1: { label: '森林泡泡龙最高纪录', category: 'arcade_dungeon' },
  dongdong_cipher_vault_v1: { label: '密码金库破解纪录', category: 'arcade_dungeon' },
  ...(EDITION.hasStudyFeatures
    ? {
        dongdong_csquiz_best_v1: { label: 'CS 知识问答最高纪录', category: 'arcade_dungeon' as const },
        dongdong_lc100_save_v1: { label: 'LeetCode Hot 100 刷题进度', category: 'arcade_dungeon' as const },
      }
    : {}),
  dongdong_furry2048_best_v1: { label: '萌宠 2048 最高纪录', category: 'arcade_dungeon' },
  dongdong_galaga_best_v1: { label: '太空侵略者最高纪录', category: 'arcade_dungeon' },
  dongdong_gomoku_stats_v1: { label: '五子棋对弈胜负统计', category: 'arcade_dungeon' },
  dongdong_landlord_stats_v1: { label: '森林斗地主胜负统计', category: 'arcade_dungeon' },
  dongdong_liars_bar_stats_v1: { label: '骗子酒馆胜负统计', category: 'arcade_dungeon' },
  dongdong_mahjong_best_v1: { label: '麻将连连看最佳成绩', category: 'arcade_dungeon' },
  dongdong_memory_best_v1: { label: '记忆翻牌最佳成绩', category: 'arcade_dungeon' },
  dongdong_minesweeper_best_v1: { label: '像素扫雷最快通关', category: 'arcade_dungeon' },
  dongdong_monopoly_best_v1: { label: '小镇大富翁最佳战绩', category: 'arcade_dungeon' },
  dongdong_neonsnake_best_v1: { label: '霓虹贪吃蛇最高纪录', category: 'arcade_dungeon' },
  dongdong_pinball_best: { label: '像素弹珠台最高纪录', category: 'arcade_dungeon' },
  dongdong_racer_best_v1: { label: '像素极速赛车最快纪录', category: 'arcade_dungeon' },
  dongdong_rhythm_best_v1: { label: '节奏大师最高连击分', category: 'arcade_dungeon' },
  dongdong_skyrunner3d_best_v1: { label: '3D 空中跑酷最高纪录', category: 'arcade_dungeon' },
  dongdong_spooky_pacman_best_v1: { label: '幽灵吃豆人最高纪录', category: 'arcade_dungeon' },
  dongdong_tetris_best_v1: { label: '经典俄罗斯方块最高分', category: 'arcade_dungeon' },
  dongdong_whack_best_v1: { label: '像素打地鼠最高纪录', category: 'arcade_dungeon' },
};

function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length * 2;
}

function formatKb(bytes: number): string {
  if (bytes <= 0) return '0.00 KB';
  const kb = bytes / 1024;
  if (kb < 0.01) return '<0.01 KB';
  return `${kb.toFixed(2)} KB`;
}

function formatLocalDateStamp(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatIsoTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function classifySaveKey(key: string): { label: string; category: BackupCategoryId } {
  const known = KNOWN_KEY_DIRECTORY[key];
  if (known) return known;

  const lower = key.toLowerCase();
  if (
    /(_best(?:_|$)|_stats_|dungeon|hollow|lying_flat|tower|relic|hall_of_gods|boss_rush|arcade|game|landlord|liar|poker|chess|pacman|tetris|snake|racer|rhythm|breakout|archery|mahjong|memory|minesweeper|monopoly|gomoku|galaga|whack|skyrunner|bubble|pinball|blackjack|cipher|2048|quiz|lc100|anomaly_train|k404|lighthouse|snowstorm_manor|maple_parade|talisman|midnight_zoo|mirror_maze|ghost_ship|morse_lamp|cloud_observatory|amber_museum|midnight_cinema|honey_mill|horror_death)/.test(
      lower
    )
  ) {
    return { label: key.replace(/^(dongdong_|furry_town_)/, ''), category: 'arcade_dungeon' };
  }

  if (
    /(farm|cook|kitchen|fish|aquarium|town|ach|quest|fortune|treasure|photo|album|music|gacha|guestbook|trophy|passport|outer_explore|seaside|coral_island|maple_town|aurora_town|daily_easter|daily_activity|story|lore|memories|cameo|bonding|npc_gift|sunroom|tavern_comm|magic_shop|season|honey_coins|gameplay_loop|bookmark)/.test(
      lower
    )
  ) {
    return { label: key.replace(/^(dongdong_|furry_town_)/, ''), category: 'pastoral_collection' };
  }

  return { label: key.replace(/^(dongdong_|furry_town_)/, ''), category: 'character_decor' };
}

const EXCLUDED_SECRET_KEYS: ReadonlySet<string> = new Set([
  'dongdong_demidovich_ai_cfg_v1',
]);

const STUDY_ONLY_SAVE_KEY_RE = /(pomodoro|csquiz|gaokao|demidovich|leetcode|lc100)/i;
const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024;

function isStudyOnlySaveKey(key: string): boolean {
  return STUDY_ONLY_SAVE_KEY_RE.test(key);
}

const PRESERVED_IMPORT_PREF_KEYS: ReadonlySet<string> = new Set<string>([
  ...SLOT_PRESERVED_PREF_KEYS,
  ...DEVICE_CALIBRATED_PREF_KEYS,
  'furry_town_settings_v1',
  'furry_town_tracker_collapsed_v1',
  'furry_town_outdoor_show_tags_v1',
  'lying_flat_bgm_muted',
  'lying_flat_bgm_volume',
]);

function scanLocalStorageSaves(): ScannedSaveEntry[] {
  if (typeof window === 'undefined') return [];
  const entries: ScannedSaveEntry[] = [];
  try {
    const storage = window.localStorage;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (
        !key ||
        !isManagedSaveKey(key) ||
        EXCLUDED_SECRET_KEYS.has(key) ||
        DEVICE_CALIBRATED_PREF_KEYS.has(key)
      ) {
        continue;
      }
      const value = storage.getItem(key);
      if (value === null) continue;
      const { label, category } = classifySaveKey(key);
      entries.push({
        key,
        value,
        bytes: getUtf8ByteLength(key) + getUtf8ByteLength(value),
        label,
        category,
      });
    }
  } catch {
    return [];
  }

  entries.sort((a, b) => a.key.localeCompare(b.key));
  return entries;
}

function toEntryRecord(entries: readonly ScannedSaveEntry[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const entry of entries) {
    map[entry.key] = entry.value;
  }
  return map;
}

type VaultTabId = 'json' | 'sync' | 'card';

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function SaveBackupModal({ open, onClose, onRestored }: SaveBackupModalProps) {
  const [activeTab, setActiveTab] = useState<VaultTabId>('json');
  const [entries, setEntries] = useState<ScannedSaveEntry[]>(() =>
    open ? scanLocalStorageSaves() : []
  );
  const [prevOpen, setPrevOpen] = useState<boolean>(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setEntries(scanLocalStorageSaves());
    }
  }
  const [showInventory, setShowInventory] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState<BackupCategoryId | null>(null);
  const [copiedBadge, setCopiedBadge] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [showPasteArea, setShowPasteArea] = useState(false);
  const [pendingJsonImport, setPendingJsonImport] = useState<PendingJsonImport | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null);

  // Cross-Device Compact Sync Code state
  const [syncExport, setSyncExport] = useState<ExportSyncCodeResult | null>(null);
  const [syncGenerating, setSyncGenerating] = useState(false);
  const [syncCopiedBadge, setSyncCopiedBadge] = useState(false);
  const [syncPasteInput, setSyncPasteInput] = useState('');
  const [syncPreview, setSyncPreview] = useState<SyncCodePreviewResult | null>(null);
  const [syncVerifying, setSyncVerifying] = useState(false);
  const [confirmSyncRestore, setConfirmSyncRestore] = useState(false);

  // Pixel Honor Card PNG state
  const [honorCardUrl, setHonorCardUrl] = useState<string>('');
  const [honorCardRefreshedAt, setHonorCardRefreshedAt] = useState<string | null>(null);
  const [honorCardError, setHonorCardError] = useState<string | null>(null);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const syncRestoreTriggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const syncRestoreCancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevConfirmSyncRestoreRef = useRef<boolean>(false);
  const pendingJsonCancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const pendingJsonTriggerRef = useRef<HTMLElement | null>(null);
  const restorePendingJsonFocusRef = useRef<boolean>(false);
  const prevPendingJsonRef = useRef<PendingJsonImport | null>(null);
  const fileReadSeqRef = useRef<number>(0);
  const isOpenRef = useRef<boolean>(open);
  isOpenRef.current = open;
  const syncVerifySeqRef = useRef<number>(0);
  const syncExportSeqRef = useRef<number>(0);
  const copySeqRef = useRef<number>(0);
  const syncGeneratingRef = useRef<boolean>(false);
  const copyTimerRef = useRef<number | null>(null);
  const syncCopyTimerRef = useRef<number | null>(null);
  const exportTimerRef = useRef<number | null>(null);

  const clearTransientTimers = useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (syncCopyTimerRef.current !== null) {
      window.clearTimeout(syncCopyTimerRef.current);
      syncCopyTimerRef.current = null;
    }
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
  }, []);

  const refreshScan = useCallback(() => {
    setEntries(scanLocalStorageSaves());
  }, []);

  const refreshHonorCard = useCallback((): string => {
    const url = renderHonorCardDataUrl();
    if (!url) {
      setHonorCardUrl('');
      setHonorCardRefreshedAt(null);
      setHonorCardError('纯像素荣耀名片渲染失败（Canvas 不可用或绘制受限），请点击下方「刷新名片」重试。');
      return '';
    }
    setHonorCardUrl(url);
    setHonorCardError(null);
    setHonorCardRefreshedAt(
      new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
    );
    return url;
  }, []);

  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      fileReadSeqRef.current += 1;
      syncVerifySeqRef.current += 1;
      syncExportSeqRef.current += 1;
      copySeqRef.current += 1;
      syncGeneratingRef.current = false;
      clearTransientTimers();
      setSyncGenerating(false);
      setSyncVerifying(false);
      setPasteText('');
      setSyncPasteInput('');
      setShowPasteArea(false);
      pendingJsonTriggerRef.current = null;
      restorePendingJsonFocusRef.current = false;
      prevPendingJsonRef.current = null;
      return;
    }
    refreshScan();
    setImportError(null);
    setRestoreResult(null);
    setPendingJsonImport(null);
    setCopiedBadge(false);
    setSyncCopiedBadge(false);
    setExportNotice(null);
    setSyncExport(null);
    setConfirmSyncRestore(false);
    refreshHonorCard();
    const handleStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (ev.key !== null && !isManagedSaveKey(ev.key)) return;
      syncExportSeqRef.current += 1;
      if (syncCopyTimerRef.current !== null) {
        window.clearTimeout(syncCopyTimerRef.current);
        syncCopyTimerRef.current = null;
      }
      setSyncExport(null);
      setSyncCopiedBadge(false);
      refreshScan();
      refreshHonorCard();
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [open, refreshScan, refreshHonorCard, clearTransientTimers]);

  useEffect(() => {
    if (!open) return;
    const handleSlotChanged = () => {
      backdropDownRef.current = false;
      fileReadSeqRef.current += 1;
      syncVerifySeqRef.current += 1;
      syncExportSeqRef.current += 1;
      copySeqRef.current += 1;
      syncGeneratingRef.current = false;
      clearTransientTimers();
      setSyncGenerating(false);
      setSyncVerifying(false);
      setPasteText('');
      setSyncPasteInput('');
      setShowPasteArea(false);
      setCopiedBadge(false);
      setSyncCopiedBadge(false);
      refreshScan();
      setImportError(null);
      setRestoreResult(null);
      pendingJsonTriggerRef.current = null;
      restorePendingJsonFocusRef.current = false;
      setPendingJsonImport(null);
      setSyncExport(null);
      setSyncPreview(null);
      setConfirmSyncRestore(false);
      setExportNotice(null);
      refreshHonorCard();
    };
    window.addEventListener('furrytown:save-slot-changed', handleSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSlotChanged);
    };
  }, [open, refreshScan, refreshHonorCard, clearTransientTimers]);

  useEffect(() => {
    if (open && activeTab === 'card' && !honorCardUrl && !honorCardError) {
      refreshHonorCard();
    }
  }, [open, activeTab, honorCardUrl, honorCardError, refreshHonorCard]);

  // Preserve keyboard focus when toggling inline confirmSyncRestore controls
  useEffect(() => {
    const prev = prevConfirmSyncRestoreRef.current;
    prevConfirmSyncRestoreRef.current = confirmSyncRestore;
    if (!open || !syncPreview?.ok || prev === confirmSyncRestore) return;
    const rafId = window.requestAnimationFrame(() => {
      if (confirmSyncRestore) {
        syncRestoreCancelBtnRef.current?.focus({ preventScroll: true });
      } else {
        syncRestoreTriggerBtnRef.current?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, confirmSyncRestore, syncPreview?.ok]);

  // Preserve keyboard focus when opening or cancelling pendingJsonImport confirmation card
  useEffect(() => {
    const prev = prevPendingJsonRef.current;
    prevPendingJsonRef.current = pendingJsonImport;
    if (!open || prev === pendingJsonImport) return;
    if (pendingJsonImport) {
      restorePendingJsonFocusRef.current = false;
      const rafId = window.requestAnimationFrame(() => {
        pendingJsonCancelBtnRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(rafId);
    }
    const shouldRestore = restorePendingJsonFocusRef.current;
    restorePendingJsonFocusRef.current = false;
    const trigger = pendingJsonTriggerRef.current;
    pendingJsonTriggerRef.current = null;
    if (shouldRestore && trigger) {
      const rafId = window.requestAnimationFrame(() => {
        if (trigger.isConnected) {
          trigger.focus({ preventScroll: true });
        }
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [open, pendingJsonImport]);

  // Debounced auto-verify when pasting a compact sync code
  useEffect(() => {
    const seq = ++syncVerifySeqRef.current;
    const trimmed = syncPasteInput.trim();
    if (!trimmed) {
      setSyncVerifying(false);
      setSyncPreview(null);
      setConfirmSyncRestore(false);
      return;
    }
    let cancelled = false;
    setSyncVerifying(true);
    setConfirmSyncRestore(false);
    const timer = window.setTimeout(async () => {
      try {
        const res = await previewCompactSyncCode(trimmed);
        if (!cancelled && isOpenRef.current && syncVerifySeqRef.current === seq) {
          setSyncPreview(res);
        }
      } catch {
        if (!cancelled && isOpenRef.current && syncVerifySeqRef.current === seq) {
          setSyncPreview({ ok: false, error: '解析同步码时发生异常，请检查同步码是否完整。' });
        }
      } finally {
        if (!cancelled && isOpenRef.current && syncVerifySeqRef.current === seq) {
          setSyncVerifying(false);
        }
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [syncPasteInput]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.keyCode === 229) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key !== 'Escape') return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      const ownDialog = modalRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalRef.current;
      if (!isElementTopmostDialog(ownDialog)) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        e.preventDefault();
        e.stopPropagation();
        active.blur();
        return;
      }
      if (pendingJsonImport) {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        restorePendingJsonFocusRef.current = true;
        setPendingJsonImport(null);
        return;
      }
      if (confirmSyncRestore) {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        setConfirmSyncRestore(false);
        return;
      }
      const modalEl = modalRef.current;
      if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalEl.removeAttribute('data-px-fullscreen');
        const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playClick();
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, pendingJsonImport, confirmSyncRestore]);

  useEffect(() => {
    isOpenRef.current = open;
    return () => {
      isOpenRef.current = false;
      fileReadSeqRef.current += 1;
      syncVerifySeqRef.current += 1;
      syncExportSeqRef.current += 1;
      copySeqRef.current += 1;
      syncGeneratingRef.current = false;
      clearTransientTimers();
    };
  }, [open, clearTransientTimers]);

  const visibleInventoryEntries = useMemo(
    () =>
      EDITION.hasStudyFeatures
        ? entries
        : entries.filter((item) => !isStudyOnlySaveKey(item.key)),
    [entries]
  );

  const categories: CategorySummary[] = useMemo(() => {
    const order: BackupCategoryId[] = [
      'character_decor',
      'pastoral_collection',
      'arcade_dungeon',
    ];
    return order.map((id) => {
      const catEntries = visibleInventoryEntries.filter((item) => item.category === id);
      const totalBytes = catEntries.reduce((sum, item) => sum + item.bytes, 0);
      const meta = CATEGORY_META[id];
      return {
        id,
        title: meta.title,
        icon: meta.icon,
        subtitle: meta.subtitle,
        entries: catEntries,
        totalBytes,
      };
    });
  }, [visibleInventoryEntries]);

  const totalBytes = useMemo(
    () => entries.reduce((sum, item) => sum + item.bytes, 0),
    [entries]
  );

  const entriesRecord = useMemo(() => toEntryRecord(entries), [entries]);
  const currentSummary = useMemo(
    () => summarizeSaveEntries(entriesRecord),
    [entriesRecord]
  );
  const currentChecksum = useMemo(
    () => computeSaveChecksum(entriesRecord),
    [entriesRecord]
  );
  const corruptedLocalKeys = useMemo(
    () => findCorruptedJsonEntries(entriesRecord),
    [entriesRecord]
  );

  const handleExportDownload = useCallback(() => {
    const latest = scanLocalStorageSaves();
    setEntries(latest);
    const map = toEntryRecord(latest);
    const jsonText = buildSaveBackupEnvelope(map);
    const digest = computeSaveChecksum(map).toUpperCase();
    const filename = `${EDITION.isPureGame ? 'furry-town-save' : 'dongdong-cabin-save'}-${formatLocalDateStamp(new Date())}.json`;

    try {
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      try {
        document.body.appendChild(anchor);
        anchor.click();
      } finally {
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      soundEngine.playSecretUnlock();
      setExportNotice(
        `已导出 ${filename}（${latest.length} 项 · ${formatKb(getUtf8ByteLength(jsonText))} · 校验 #${digest}）`
      );
      if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = window.setTimeout(() => setExportNotice(null), 4500);
    } catch {
      setImportError('浏览器阻止了文件下载，请改用「复制存档文本」手动保存。');
    }
  }, []);

  const handleCopyJson = useCallback(async () => {
    const seq = ++copySeqRef.current;
    const latest = scanLocalStorageSaves();
    setEntries(latest);
    const jsonText = buildSaveBackupEnvelope(toEntryRecord(latest));

    const copied = await copyTextToClipboard(jsonText);
    if (!isOpenRef.current || seq !== copySeqRef.current) return;

    if (copied) {
      soundEngine.playClick();
      setCopiedBadge(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedBadge(false), 2600);
    } else {
      setImportError('剪贴板写入失败，请尝试点击「导出 JSON 存档文件」。');
    }
  }, []);

  const handleGenerateAndCopySyncCode = useCallback(async () => {
    if (syncGeneratingRef.current) return;
    const seq = ++syncExportSeqRef.current;
    syncGeneratingRef.current = true;
    setImportError(null);
    setSyncGenerating(true);
    try {
      const result = await exportCompactSyncCode();
      if (!isOpenRef.current || seq !== syncExportSeqRef.current) return;
      setSyncExport(result);
      refreshScan();
      const copied = await copyTextToClipboard(result.code);
      if (!isOpenRef.current || seq !== syncExportSeqRef.current) return;
      soundEngine.playSecretUnlock();
      if (copied) {
        setSyncCopiedBadge(true);
        if (syncCopyTimerRef.current !== null) window.clearTimeout(syncCopyTimerRef.current);
        syncCopyTimerRef.current = window.setTimeout(() => setSyncCopiedBadge(false), 2800);
        setExportNotice(
          `已生成并复制同步码（${result.keyCount} 项 · ${formatKb(result.rawBytes)} → ${formatKb(result.compactBytes)}）`
        );
      } else {
        setExportNotice(
          `同步码已生成（${result.keyCount} 项），请手动全选下方文本框复制。`
        );
      }
      if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = window.setTimeout(() => setExportNotice(null), 4500);
    } catch {
      if (!isOpenRef.current || seq !== syncExportSeqRef.current) return;
      soundEngine.playHurt();
      setImportError('生成跨设备同步码时发生异常，请改用「JSON 文件备份」导出。');
    } finally {
      if (seq === syncExportSeqRef.current) {
        syncGeneratingRef.current = false;
        if (isOpenRef.current) {
          setSyncGenerating(false);
        }
      }
    }
  }, [refreshScan]);

  const handleCopyExistingSyncCode = useCallback(async () => {
    if (!syncExport) return;
    const seq = ++copySeqRef.current;
    const copied = await copyTextToClipboard(syncExport.code);
    if (!isOpenRef.current || seq !== copySeqRef.current) return;
    if (copied) {
      soundEngine.playClick();
      setSyncCopiedBadge(true);
      if (syncCopyTimerRef.current !== null) window.clearTimeout(syncCopyTimerRef.current);
      syncCopyTimerRef.current = window.setTimeout(() => setSyncCopiedBadge(false), 2600);
    } else {
      setImportError('剪贴板写入失败，请手动选中下方同步码复制。');
    }
  }, [syncExport]);

  const handleManualVerifySyncCode = useCallback(async () => {
    const seq = ++syncVerifySeqRef.current;
    soundEngine.playClick();
    setImportError(null);
    setSyncVerifying(true);
    setConfirmSyncRestore(false);
    try {
      const res = await previewCompactSyncCode(syncPasteInput);
      if (!isOpenRef.current || syncVerifySeqRef.current !== seq) return;
      setSyncPreview(res);
      if (!res.ok) {
        soundEngine.playHurt();
      }
    } catch {
      if (!isOpenRef.current || syncVerifySeqRef.current !== seq) return;
      setSyncPreview({ ok: false, error: '解析同步码时发生异常，请检查同步码是否完整。' });
      soundEngine.playHurt();
    } finally {
      if (isOpenRef.current && syncVerifySeqRef.current === seq) {
        setSyncVerifying(false);
      }
    }
  }, [syncPasteInput]);

  const handleApplySyncCodeRestore = useCallback(() => {
    if (!syncPreview?.ok || !syncPreview.data) return;
    setImportError(null);
    try {
      const skippedPrefKeys = new Set<string>();
      const syncDataKeys = Object.keys(syncPreview.data);
      const syncHasMeaningfulGameplayData = syncDataKeys.some(
        (k) =>
          isManagedSaveKey(k) &&
          !EXCLUDED_SECRET_KEYS.has(k) &&
          !PRESERVED_IMPORT_PREF_KEYS.has(k) &&
          !PASSIVE_BOOT_ONLY_KEYS.has(k)
      );
      try {
        const storage = window.localStorage;
        for (const k of syncDataKeys) {
          if (
            (PRESERVED_IMPORT_PREF_KEYS.has(k) ||
              (!syncHasMeaningfulGameplayData && PASSIVE_BOOT_ONLY_KEYS.has(k))) &&
            storage.getItem(k) !== null
          ) {
            skippedPrefKeys.add(k);
          }
        }
      } catch {
        // Let applyCompactSyncData report storage unavailability if needed
      }
      let slotWarning: string | undefined;
      const syncStatus = applyCompactSyncDataDetailed(syncPreview.data, {
        onWarning: (warning) => {
          slotWarning = warning;
        },
      });
      const restoredCount = syncStatus.restoredCount;
      if (restoredCount === 0) {
        soundEngine.playHurt();
        if (!syncStatus.slotPersisted && syncStatus.warning) {
          setImportError(syncStatus.warning);
        } else {
          setImportError(
            '该同步码仅包含本机已配置的全局/设备偏好项，已保留本地设置且未改动现有存档。'
          );
        }
        return;
      }
      if (!slotWarning && !syncStatus.slotPersisted) {
        slotWarning =
          syncStatus.warning ||
          '注意：存档已写入实时进度，但未能同步更新当前槽位快照（可能存储空间不足），建议先清理浏览器空间后再切换存档槽位。';
      }
      let restoredBytes = 0;
      for (const [k, v] of Object.entries(syncPreview.data)) {
        if (
          !isManagedSaveKey(k) ||
          EXCLUDED_SECRET_KEYS.has(k) ||
          skippedPrefKeys.has(k) ||
          typeof v !== 'string'
        ) {
          continue;
        }
        restoredBytes += getUtf8ByteLength(k) + getUtf8ByteLength(v);
      }
      invalidateGameSettingsCache();
      invalidateCustomMuralCache();
      invalidateAnomalyTrainSaveCache();
      invalidateMainStoryCache();
      invalidateWorldLoreCache();
      invalidateIndoorPropsStoryCache();
      invalidateLivingWorldSnapshotCache();
      reloadAllAudioPersistence();
      syncExportSeqRef.current += 1;
      if (syncCopyTimerRef.current !== null) {
        window.clearTimeout(syncCopyTimerRef.current);
        syncCopyTimerRef.current = null;
      }
      setSyncExport(null);
      setSyncCopiedBadge(false);
      onRestored?.();
      refreshScan();
      refreshHonorCard();
      soundEngine.playSecretUnlock();
      setRestoreResult({
        restoredCount,
        ignoredCount: 0,
        restoredBytes,
        exportedAt: syncPreview.exportedAt
          ? new Date(syncPreview.exportedAt).toISOString()
          : null,
        sourceName: `跨设备同步码 (${syncPreview.format ?? 'DDC1'} · CRC32 ${syncPreview.checksum ?? ''})`,
        ...(slotWarning ? { slotWarning } : {}),
      });
      setSyncPasteInput('');
      setSyncPreview(null);
      setConfirmSyncRestore(false);
    } catch {
      soundEngine.playHurt();
      setImportError(`写入${EDITION.isSteam ? '本地存档空间' : '浏览器本地存储'}失败（可能超出配额），已自动回滚至恢复前状态，原存档完好无损。`);
    }
  }, [syncPreview, refreshScan, refreshHonorCard, onRestored]);

  const handleDownloadHonorCard = useCallback(() => {
    setImportError(null);
    const dataUrl = refreshHonorCard();
    if (!dataUrl) {
      soundEngine.playHurt();
      setImportError('荣耀名片渲染失败，无法导出 PNG，请点击「刷新名片」重试。');
      return;
    }
    const downloaded = downloadHonorCardPng(dataUrl);
    if (!downloaded) {
      soundEngine.playHurt();
      setImportError('荣耀名片 PNG 导出失败，请尝试右键保存上方预览图。');
      return;
    }
    soundEngine.playSecretUnlock();
    setExportNotice(`已下载高清 960×540 纯像素${EDITION.isPureGame ? '《福瑞小镇》' : '《东东的小屋》'}荣耀名片 PNG。`);
    if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current);
    exportTimerRef.current = window.setTimeout(() => setExportNotice(null), 4500);
  }, [refreshHonorCard]);

  const applyValidatedImport = useCallback(
    (rawText: string, sourceName: string) => {
      setImportError(null);
      setRestoreResult(null);

      const validation = validateSaveBackupJson(rawText);
      if (!validation.ok) {
        soundEngine.playHurt();
        setImportError(validation.error);
        return;
      }

      const safeEntries = Object.entries(validation.entries).filter(
        ([key]) => isManagedSaveKey(key) && !EXCLUDED_SECRET_KEYS.has(key)
      );
      if (safeEntries.length === 0) {
        soundEngine.playHurt();
        setImportError(
          '该备份文件不含任何可恢复的合法存档条目，已取消导入以保护当前进度。'
        );
        return;
      }
      let storage: Storage;
      const previousSnapshot = new Map<string, string>();
      try {
        storage = window.localStorage;
        for (let i = 0; i < storage.length; i += 1) {
          const existingKey = storage.key(i);
          if (
            existingKey &&
            isManagedSaveKey(existingKey) &&
            !EXCLUDED_SECRET_KEYS.has(existingKey)
          ) {
            const existingVal = storage.getItem(existingKey);
            if (existingVal !== null) {
              previousSnapshot.set(existingKey, existingVal);
            }
          }
        }
      } catch {
        soundEngine.playHurt();
        setImportError(
          `无法读取${EDITION.isSteam ? '本地存档空间' : '浏览器本地存储'}（可能处于无痕或存储受限模式），请检查${EDITION.isSteam ? '存储' : '浏览器存储'}权限后重试。`
        );
        return;
      }

      const hasMeaningfulGameplayData = safeEntries.some(
        ([k]) => !PRESERVED_IMPORT_PREF_KEYS.has(k) && !PASSIVE_BOOT_ONLY_KEYS.has(k)
      );

      // Preserve existing local device/audio/keybind/settings/guestbook preferences on import;
      // when backup has no meaningful gameplay keys, also preserve existing passive boot keys
      const entriesToWrite = safeEntries.filter(([key]) => {
        if (PRESERVED_IMPORT_PREF_KEYS.has(key) && previousSnapshot.has(key)) {
          return false;
        }
        if (!hasMeaningfulGameplayData && PASSIVE_BOOT_ONLY_KEYS.has(key) && previousSnapshot.has(key)) {
          return false;
        }
        return true;
      });
      if (entriesToWrite.length === 0) {
        soundEngine.playHurt();
        setImportError(
          '该备份仅包含本机已配置的全局/设备偏好项，已保留本地设置且未改动现有存档。'
        );
        return;
      }
      const incomingKeySet = new Set(entriesToWrite.map(([key]) => key));

      const writtenKeys: string[] = [];
      let restoredBytes = 0;
      try {
        if (hasMeaningfulGameplayData) {
          for (const existingKey of previousSnapshot.keys()) {
            if (!incomingKeySet.has(existingKey) && !PRESERVED_IMPORT_PREF_KEYS.has(existingKey)) {
              storage.removeItem(existingKey);
            }
          }
        }
        for (const [key, value] of entriesToWrite) {
          // Double guard: strictly only write managed non-secret live save keys
          if (!isManagedSaveKey(key) || EXCLUDED_SECRET_KEYS.has(key)) continue;
          if (PRESERVED_IMPORT_PREF_KEYS.has(key) && storage.getItem(key) !== null) continue;
          if (
            !hasMeaningfulGameplayData &&
            PASSIVE_BOOT_ONLY_KEYS.has(key) &&
            storage.getItem(key) !== null
          ) {
            continue;
          }
          storage.setItem(key, value);
          writtenKeys.push(key);
          restoredBytes += getUtf8ByteLength(key) + getUtf8ByteLength(value);
        }
      } catch {
        for (const key of writtenKeys) {
          try {
            storage.removeItem(key);
          } catch {
            // Best-effort rollback
          }
        }
        for (const [key, prevVal] of previousSnapshot.entries()) {
          try {
            storage.setItem(key, prevVal);
          } catch {
            // Best-effort rollback
          }
        }
        soundEngine.playHurt();
        setImportError(
          `写入${EDITION.isSteam ? '本地存档空间' : '浏览器本地存储'}时发生异常（可能超出存储空间上限），已自动回滚至导入前状态，原存档完好无损。`
        );
        return;
      }

      invalidateGameSettingsCache();
      invalidateCustomMuralCache();
      invalidateAnomalyTrainSaveCache();
      invalidateMainStoryCache();
      invalidateWorldLoreCache();
      invalidateIndoorPropsStoryCache();
      invalidateLivingWorldSnapshotCache();
      reloadAllAudioPersistence();

      let slotWarning: string | undefined;
      if (hasMeaningfulGameplayData) {
        try {
          const snap = saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
          if (snap && snap.persisted === false) {
            slotWarning =
              '注意：存档已写入实时进度，但未能同步更新当前槽位快照（可能存储空间不足），建议先清理浏览器空间后再切换存档槽位。';
          }
        } catch {
          slotWarning =
            '注意：存档已写入实时进度，但同步当前槽位快照时发生异常，建议先清理浏览器空间后再切换存档槽位。';
        }
      }

      onRestored?.();
      syncExportSeqRef.current += 1;
      if (syncCopyTimerRef.current !== null) {
        window.clearTimeout(syncCopyTimerRef.current);
        syncCopyTimerRef.current = null;
      }
      setSyncExport(null);
      setSyncCopiedBadge(false);
      refreshScan();
      refreshHonorCard();
      soundEngine.playSecretUnlock();
      setRestoreResult({
        restoredCount: writtenKeys.length,
        ignoredCount: validation.ignoredCount,
        restoredBytes,
        exportedAt: validation.exportedAt ?? null,
        sourceName,
        ...(slotWarning ? { slotWarning } : {}),
      });
      setPendingJsonImport(null);
      setPasteText('');
      setShowPasteArea(false);
    },
    [refreshScan, refreshHonorCard, onRestored]
  );

  const stageValidatedJsonImport = useCallback((rawText: string, sourceName: string) => {
    setImportError(null);
    setRestoreResult(null);
    const validation = validateSaveBackupJson(rawText);
    if (!validation.ok) {
      setPendingJsonImport(null);
      soundEngine.playHurt();
      setImportError(validation.error);
      return;
    }

    const safeEntries = Object.entries(validation.entries);
    let bytes = 0;
    for (const [k, v] of safeEntries) {
      bytes += getUtf8ByteLength(k) + getUtf8ByteLength(v);
    }

    if (typeof document !== 'undefined' && !prevPendingJsonRef.current) {
      const activeEl = document.activeElement as HTMLElement | null;
      pendingJsonTriggerRef.current =
        activeEl && activeEl !== document.body ? activeEl : null;
    }

    soundEngine.playClick();
    setPendingJsonImport({
      rawText,
      sourceName,
      entries: validation.entries,
      summary: validation.summary,
      checksumStatus: validation.checksumStatus,
      checksum: validation.checksum,
      expectedChecksum: validation.expectedChecksum,
      entryCount: safeEntries.length,
      ignoredCount: validation.ignoredCount,
      bytes,
      exportedAt: validation.exportedAt ?? null,
      version: validation.version,
    });
  }, []);

  const handleConfirmPendingJsonImport = useCallback(() => {
    if (!pendingJsonImport) return;
    applyValidatedImport(pendingJsonImport.rawText, pendingJsonImport.sourceName);
  }, [pendingJsonImport, applyValidatedImport]);

  const handleFileSelected = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      // Reset input so re-selecting the same file still fires onChange
      e.target.value = '';
      if (!file) return;

      if (file.size > MAX_BACKUP_FILE_BYTES) {
        soundEngine.playHurt();
        setImportError(
          `存档文件「${file.name}」体积过大（${(file.size / (1024 * 1024)).toFixed(2)} MB，上限 10 MB），请选择有效的 JSON 存档备份文件。`
        );
        return;
      }

      const readSeq = ++fileReadSeqRef.current;
      const reader = new FileReader();
      reader.onload = () => {
        if (!isOpenRef.current || fileReadSeqRef.current !== readSeq) return;
        const text = typeof reader.result === 'string' ? reader.result : '';
        stageValidatedJsonImport(text, file.name);
      };
      reader.onerror = () => {
        if (!isOpenRef.current || fileReadSeqRef.current !== readSeq) return;
        soundEngine.playHurt();
        setImportError(`无法读取文件「${file.name}」，请重试或改用粘贴代码恢复。`);
      };
      reader.readAsText(file, 'utf-8');
    },
    [stageValidatedJsonImport]
  );

  const handlePasteRestore = useCallback(() => {
    stageValidatedJsonImport(pasteText, '粘贴的存档代码');
  }, [stageValidatedJsonImport, pasteText]);

  if (!open) return null;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-[85] flex items-center justify-center bg-[#18120c]/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-backup-vault-title"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          backdropDownRef.current &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropDownRef.current = false;
        if (shouldClose) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Warm Oak Outer Frame + Editorial Cream Paper Save Vault */}
      <div
        ref={modalRef}
        data-esc-substate={pendingJsonImport || confirmSyncRestore ? 'true' : undefined}
        className="px-modal flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden !bg-[#f8f3e8] !text-[#1f1b16] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* ==================== Warm Oak Header ==================== */}
        <div className="px-modal-head flex flex-nowrap items-center justify-between gap-2 !px-4 !py-2 sm:!px-5 [@media(max-height:480px)]:!px-3 [@media(max-height:480px)]:!py-1">
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name="save" size={18} />
            <h2
              id="save-backup-vault-title"
              className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base"
            >
              存档备份与迁移
            </h2>
            <span className="hidden shrink-0 text-[11px] font-bold text-[#f6e6c4]/85 tabular-nums sm:inline">
              · {entries.length} 项档案 · {formatKb(totalBytes)}
            </span>
          </div>

          <div className="px-win-controls shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              aria-label="关闭存档备份舱"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ==================== Editorial Cream Paper Interior ==================== */}
        <div className="editorial-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          {/* Clean Pixel Tab Rail */}
          <div
            className="grid shrink-0 grid-cols-3 gap-1.5 border-b border-[#dfd6c5] bg-[#f1eadc] px-2.5 py-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2 sm:px-5 [@media(max-height:480px)]:!px-3 [@media(max-height:480px)]:!py-1"
            role="tablist"
            aria-label="存档工具切换"
            onKeyDown={(e) => {
              if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.altKey || e.ctrlKey || e.metaKey) return;
              const order: readonly VaultTabId[] = ['json', 'sync', 'card'];
              const currentIdx = order.indexOf(activeTab);
              let nextIdx = -1;
              if (e.key === 'ArrowRight') {
                nextIdx = (currentIdx + 1) % order.length;
              } else if (e.key === 'ArrowLeft') {
                nextIdx = (currentIdx - 1 + order.length) % order.length;
              } else if (e.key === 'Home') {
                nextIdx = 0;
              } else if (e.key === 'End') {
                nextIdx = order.length - 1;
              } else {
                return;
              }
              e.preventDefault();
              const nextTab = order[nextIdx];
              soundEngine.playClick();
              setActiveTab(nextTab);
              if (nextTab === 'card') {
                refreshHonorCard();
              }
              const tabs = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
              tabs[nextIdx]?.focus();
            }}
          >
            <button
              id="save-backup-tab-json"
              type="button"
              role="tab"
              aria-selected={activeTab === 'json'}
              aria-controls={activeTab === 'json' ? 'save-backup-panel-json' : undefined}
              tabIndex={activeTab === 'json' ? 0 : -1}
              data-active={activeTab === 'json' ? 'true' : 'false'}
              onClick={() => {
                soundEngine.playClick();
                setActiveTab('json');
              }}
              className="px-tab min-w-0 justify-center !px-1.5 !py-1.5 text-[11px] sm:!px-3 sm:text-xs [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[11px]"
            >
              <PixelUiIcon name="save" size={14} />
              <span className="truncate">JSON 存档</span>
            </button>

            <button
              id="save-backup-tab-sync"
              type="button"
              role="tab"
              aria-selected={activeTab === 'sync'}
              aria-controls={activeTab === 'sync' ? 'save-backup-panel-sync' : undefined}
              tabIndex={activeTab === 'sync' ? 0 : -1}
              data-active={activeTab === 'sync' ? 'true' : 'false'}
              onClick={() => {
                soundEngine.playClick();
                setActiveTab('sync');
              }}
              className="px-tab min-w-0 justify-center !px-1.5 !py-1.5 text-[11px] sm:!px-3 sm:text-xs [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[11px]"
            >
              <PixelUiIcon name="backup" size={14} />
              <span className="truncate">
                <span className="hidden sm:inline">跨设备</span>同步码
              </span>
            </button>

            <button
              id="save-backup-tab-card"
              type="button"
              role="tab"
              aria-selected={activeTab === 'card'}
              aria-controls={activeTab === 'card' ? 'save-backup-panel-card' : undefined}
              tabIndex={activeTab === 'card' ? 0 : -1}
              data-active={activeTab === 'card' ? 'true' : 'false'}
              onClick={() => {
                soundEngine.playClick();
                setActiveTab('card');
                refreshHonorCard();
              }}
              className="px-tab min-w-0 justify-center !px-1.5 !py-1.5 text-[11px] sm:!px-3 sm:text-xs [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[11px]"
            >
              <PixelUiIcon name="passport" size={14} />
              <span className="truncate">
                荣耀名片<span className="hidden sm:inline"> PNG</span>
              </span>
            </button>
          </div>

          {/* Scrollable Editorial Body */}
          <div className="relative z-0 min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3 pb-4 sm:space-y-3.5 sm:p-5 [@media(max-height:480px)]:!space-y-1.5 [@media(max-height:480px)]:!p-2 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-5 [[data-px-fullscreen=true]_&]:space-y-4">
            {/* Restored Banner */}
            {restoreResult && (
              <div
                role="status"
                aria-live="polite"
                className="border border-[#b7d8c9] bg-[#e6f2ec] p-3.5 text-[#154534]"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center bg-[#1e6b52] text-[#faf6ee]">
                      <PixelUiIcon name="check" size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#154534]">
                        存档恢复完成，已写入 {restoreResult.restoredCount} 项{EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}档案
                      </div>
                      <p className="mt-0.5 text-xs text-[#255c47]">
                        来源：{restoreResult.sourceName} · 恢复体积 {formatKb(restoreResult.restoredBytes)}
                        {formatIsoTimestamp(restoreResult.exportedAt)
                          ? ` · 备份时间 ${formatIsoTimestamp(restoreResult.exportedAt)}`
                          : ''}
                        {restoreResult.ignoredCount > 0
                          ? `（已安全拦截 ${restoreResult.ignoredCount} 项非受管存档键）`
                          : ''}
                      </p>
                      {restoreResult.slotWarning && (
                        <p className="mt-1.5 flex items-start gap-1.5 border border-[#d8be90] bg-[#fdf7ea] px-2.5 py-1.5 text-xs font-medium text-[#7a4d10]">
                          <PixelUiIcon name="warning" size={14} className="mt-0.5 shrink-0" />
                          <span>{restoreResult.slotWarning}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      window.location.reload();
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 bg-[#1e6b52] px-3.5 py-2 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>立即刷新生效</span>
                  </button>
                </div>
              </div>
            )}

            {/* Validation / IO Error Alert */}
            {importError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 border border-[#e5b8b3] bg-[#fdf1ef] px-3.5 py-2.5 text-[#8f2626]"
              >
                <PixelUiIcon name="warning" size={16} className="mt-0.5 shrink-0" />
                <div className="flex-1 text-xs font-medium leading-relaxed">{importError}</div>
                <button
                  type="button"
                  onClick={() => setImportError(null)}
                  className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center text-[#8f2626]/80 hover:text-[#8f2626]"
                  aria-label="关闭错误提示"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Export Notice */}
            {exportNotice && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 border border-[#d8be90] bg-[#fdf7ea] px-3.5 py-2.5 text-xs font-medium text-[#6b430d]"
              >
                <PixelUiIcon name="check" size={15} className="shrink-0" />
                <span className="truncate">{exportNotice}</span>
              </div>
            )}

            {/* ==================== Tab 1: Save Health Checkup + Export/Import + Technical Inventory ==================== */}
            {activeTab === 'json' && (
              <div
                role="tabpanel"
                id="save-backup-panel-json"
                aria-labelledby="save-backup-tab-json"
                className="space-y-2.5 sm:space-y-3.5 [@media(max-height:480px)]:!space-y-1.5 [[data-px-fullscreen=true]_&]:space-y-4"
              >
                {/* Save Health Checkup Card */}
                <section
                  aria-label="存档健康体检"
                  className="border border-[#dfd6c5] bg-[#fffdf8] p-3 sm:p-4 [@media(max-height:480px)]:!p-2"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 sm:mb-3 [@media(max-height:480px)]:!mb-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <PixelUiIcon name="shield" size={15} />
                      <h3 className="text-[13px] font-semibold text-[#1f1b16] [@media(max-height:480px)]:text-xs">
                        存档健康体检
                      </h3>
                      <span className="font-mono text-xs text-[#6b6052] tabular-nums [@media(max-height:480px)]:text-[11px]">
                        {entries.length} 项 · {formatKb(totalBytes)}
                      </span>
                    </div>

                    {corruptedLocalKeys.length > 0 ? (
                      <span className="border border-[#e5b8b3] bg-[#fdf1ef] px-2 py-0.5 text-[11px] font-semibold text-[#9b2c2c] tabular-nums">
                        异常 {corruptedLocalKeys.length} 项 JSON
                      </span>
                    ) : entries.length === 0 ? (
                      <span className="border border-[#d8be90] bg-[#fdf7ea] px-2 py-0.5 text-[11px] font-semibold text-[#7a4d10]">
                        暂无本地存档
                      </span>
                    ) : (
                      <span className="border border-[#b7d8c9] bg-[#e6f2ec] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#175440] tabular-nums">
                        校验就绪 · #{currentChecksum.toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6 sm:gap-2 [@media(max-height:480px)]:!gap-1">
                    <div className="border border-[#e5ddd0] bg-[#f8f3e8] px-2 py-1.5 sm:px-2.5 sm:py-2 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-1">
                      <div className="flex items-center gap-1 text-[11px] text-[#6b6052] [@media(max-height:480px)]:!text-[10px]">
                        <PixelUiIcon name="honey" size={11} />
                        <span className="truncate">蜜罐币</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[13px] font-semibold text-[#1f1b16] tabular-nums sm:mt-1 [@media(max-height:480px)]:!mt-0 [@media(max-height:480px)]:!text-xs">
                        {currentSummary.coins}
                      </div>
                    </div>

                    <div className="border border-[#e5ddd0] bg-[#f8f3e8] px-2 py-1.5 sm:px-2.5 sm:py-2 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-1">
                      <div className="flex items-center gap-1 text-[11px] text-[#6b6052] [@media(max-height:480px)]:!text-[10px]">
                        <PixelUiIcon name="book" size={11} />
                        <span className="truncate">主线进度</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[13px] font-semibold text-[#1f1b16] tabular-nums sm:mt-1 [@media(max-height:480px)]:!mt-0 [@media(max-height:480px)]:!text-xs">
                        {currentSummary.storyActs} 幕
                      </div>
                    </div>

                    <div className="border border-[#e5ddd0] bg-[#f8f3e8] px-2 py-1.5 sm:px-2.5 sm:py-2 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-1">
                      <div className="flex items-center gap-1 text-[11px] text-[#6b6052] [@media(max-height:480px)]:!text-[10px]">
                        <PixelUiIcon name="heart" size={11} />
                        <span className="truncate">亲友信物</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[13px] font-semibold text-[#1f1b16] tabular-nums sm:mt-1 [@media(max-height:480px)]:!mt-0 [@media(max-height:480px)]:!text-xs">
                        {currentSummary.keepsakes}/7
                      </div>
                    </div>

                    <div className="border border-[#e5ddd0] bg-[#f8f3e8] px-2 py-1.5 sm:px-2.5 sm:py-2 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-1">
                      <div className="flex items-center gap-1 text-[11px] text-[#6b6052] [@media(max-height:480px)]:!text-[10px]">
                        <PixelUiIcon name="dungeon" size={11} />
                        <span className="truncate">地牢通关</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[13px] font-semibold text-[#1f1b16] tabular-nums sm:mt-1 [@media(max-height:480px)]:!mt-0 [@media(max-height:480px)]:!text-xs">
                        {currentSummary.dungeonClears} 次
                      </div>
                    </div>

                    <div className="border border-[#e5ddd0] bg-[#f8f3e8] px-2 py-1.5 sm:px-2.5 sm:py-2 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-1">
                      <div className="flex items-center gap-1 text-[11px] text-[#6b6052] [@media(max-height:480px)]:!text-[10px]">
                        <PixelUiIcon name="crown" size={11} />
                        <span className="truncate">皇冠鱼获</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[13px] font-semibold text-[#1f1b16] tabular-nums sm:mt-1 [@media(max-height:480px)]:!mt-0 [@media(max-height:480px)]:!text-xs">
                        {currentSummary.fishCrowns} 尾
                      </div>
                    </div>

                    <div className="border border-[#e5ddd0] bg-[#f8f3e8] px-2 py-1.5 sm:px-2.5 sm:py-2 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-1">
                      <div className="flex items-center gap-1 text-[11px] text-[#6b6052] [@media(max-height:480px)]:!text-[10px]">
                        <PixelUiIcon name="star" size={11} />
                        <span className="truncate">街机星数</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[13px] font-semibold text-[#1f1b16] tabular-nums sm:mt-1 [@media(max-height:480px)]:!mt-0 [@media(max-height:480px)]:!text-xs">
                        {currentSummary.arcadeStars} ★
                      </div>
                    </div>
                  </div>
                </section>

                {/* Hero Summary & One-Click Export */}
                <section className="space-y-2 border border-[#dfd6c5] bg-[#fffdf8] p-3 sm:space-y-3 sm:p-4 [@media(max-height:480px)]:!space-y-1.5 [@media(max-height:480px)]:!p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#1f1b16] [@media(max-height:480px)]:!text-xs">
                        备份当前{EDITION.isPureGame ? '全镇' : '全站'}进度
                      </h3>
                      <p className="mt-0.5 text-xs text-[#6b6052] tabular-nums [@media(max-height:480px)]:!hidden">
                        自动打包 {entries.length} 项档案（{formatKb(totalBytes)}）并附加 FNV-1a 校验码，自动排除本地私密密钥
                      </p>
                    </div>
                    {copiedBadge && (
                      <span className="inline-flex items-center gap-1 border border-[#b7d8c9] bg-[#e6f2ec] px-2 py-0.5 text-[11px] font-semibold text-[#175440]">
                        <PixelUiIcon name="check" size={12} />
                        <span>已复制</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5 [@media(max-height:480px)]:!gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportDownload}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 bg-[#1e6b52] px-4 py-2 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] sm:py-2.5 sm:text-[13px] [@media(max-height:480px)]:!py-1.5 [@media(max-height:480px)]:!text-xs"
                    >
                      <PixelUiIcon name="save" size={15} />
                      <span>导出 JSON 存档文件</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyJson}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 border border-[#d8cebc] bg-[#f8f3e8] px-4 py-2 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:bg-[#f1eadc] sm:py-2.5 sm:text-[13px] [@media(max-height:480px)]:!py-1.5 [@media(max-height:480px)]:!text-xs"
                    >
                      {copiedBadge ? (
                        <>
                          <PixelUiIcon name="check" size={15} />
                          <span className="text-[#175440]">已复制存档代码</span>
                        </>
                      ) : (
                        <>
                          <PixelUiIcon name="copy" size={15} />
                          <span>复制存档文本</span>
                        </>
                      )}
                    </button>
                  </div>
                </section>

                {/* Default-Collapsed Technical Inventory Drawer (Progressive Disclosure) */}
                <section className="border border-[#dfd6c5] bg-[#fffdf8]">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5">
                    <button
                      type="button"
                      aria-expanded={showInventory}
                      onClick={() => {
                        soundEngine.playClick();
                        setShowInventory((v) => !v);
                      }}
                      className="flex flex-1 cursor-pointer items-center gap-2 text-left text-xs font-semibold text-[#5c5346] transition-colors hover:text-[#1f1b16] tabular-nums"
                    >
                      {showInventory ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#786c5c]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#786c5c]" />
                      )}
                      <span>高级：查看底层档案明细（{entries.length} 项 · {formatKb(totalBytes)}）</span>
                    </button>
                    {showInventory && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          refreshScan();
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 border border-[#d8cebc] bg-[#f8f3e8] px-2.5 py-1 text-[11px] font-medium text-[#1f1b16] hover:border-[#1e6b52] hover:bg-[#f1eadc]"
                        title="重新扫描本地存档"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>刷新</span>
                      </button>
                    )}
                  </div>

                  {showInventory && (
                    <div className="border-t border-[#ebe3d5] p-3">
                      <div className="overflow-hidden border border-[#dfd6c5]">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#dfd6c5] bg-[#f1eadc] text-xs font-semibold text-[#1f1b16]">
                              <th className="px-3 py-2">存档分类</th>
                              <th className="w-20 px-2 py-2 text-right">条目数</th>
                              <th className="w-24 px-3 py-2 text-right">占用空间</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ebe3d5] bg-[#fffdf8]">
                            {categories.map((cat) => {
                              const isExpanded = expandedCategory === cat.id;
                              const meta = CATEGORY_META[cat.id];
                              return (
                                <FragmentRow
                                  key={cat.id}
                                  category={cat}
                                  badgeClass={meta.badgeClass}
                                  expanded={isExpanded}
                                  onToggle={() => {
                                    soundEngine.playClick();
                                    setExpandedCategory(isExpanded ? null : cat.id);
                                  }}
                                />
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </section>

                {/* Safe Validated Import */}
                <section className="border border-[#dfd6c5] bg-[#fffdf8] p-3 sm:p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 sm:mb-3">
                    <div className="flex items-center gap-2">
                      <PixelUiIcon name="unlock" size={15} />
                      <h3 className="text-sm font-semibold text-[#1f1b16]">
                        导入与恢复存档
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1 border border-[#b7d8c9] bg-[#e6f2ec] px-2 py-0.5 text-[11px] font-medium text-[#175440]">
                      <PixelUiIcon name="shield" size={12} />
                      <span>导入前自动校验与预览</span>
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileSelected}
                    className="hidden"
                  />

                  <div className="flex flex-col gap-2 sm:flex-row sm:gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        fileInputRef.current?.click();
                      }}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 bg-[#8c5a14] px-4 py-2 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#70470e] sm:py-2.5 sm:text-[13px]"
                    >
                      <PixelUiIcon name="backup" size={15} />
                      <span>选择 JSON 备份文件（先校验再确认）</span>
                    </button>

                    <button
                      type="button"
                      aria-expanded={showPasteArea}
                      onClick={() => {
                        soundEngine.playClick();
                        setShowPasteArea((prev) => !prev);
                        setImportError(null);
                      }}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#f8f3e8] px-4 py-2 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:bg-[#f1eadc] sm:py-2.5"
                    >
                      <PixelUiIcon name="notes" size={14} />
                      <span>{showPasteArea ? '收起粘贴框' : '粘贴 JSON 代码'}</span>
                    </button>
                  </div>

                  {showPasteArea && (
                    <div className="mt-3 flex flex-col gap-2.5 border border-[#dfd6c5] bg-[#f8f3e8] p-3">
                      <textarea
                        value={pasteText}
                        onChange={(e) => {
                          setPasteText(e.target.value);
                          setPendingJsonImport(null);
                        }}
                        rows={3}
                        aria-label="粘贴存档 JSON 备份"
                        placeholder={`在此粘贴完整的${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}存档 JSON（支持 v2 校验格式与 v1 旧版格式）`}
                        className="w-full resize-y border border-[#d8cebc] bg-[#fffdf8] p-2.5 font-mono text-xs text-[#1f1b16] placeholder:text-[#9b907f] focus:border-[#1e6b52] focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-[11px] text-[#6b6052]">
                            先验签结构、键位安全与 FNV-1a 校验和，预览内容确认后再写入
                          </span>
                          {pasteText.trim() && (
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                setPasteText('');
                                setPendingJsonImport(null);
                                setImportError(null);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#6b6052] hover:text-[#1f1b16] hover:underline"
                            >
                              <PixelUiIcon name="trash" size={12} />
                              <span>清空输入</span>
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!pasteText.trim()}
                          onClick={handlePasteRestore}
                          className="inline-flex cursor-pointer items-center gap-1.5 bg-[#1e6b52] px-3.5 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <PixelUiIcon name="shield" size={14} />
                          <span>校验待恢复存档</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Pre-Import Verification Preview Card */}
                  {pendingJsonImport && (() => {
                    const status = pendingJsonImport.checksumStatus;
                    const cardTone =
                      status === 'verified'
                        ? 'border-[#b7d8c9] bg-[#e6f2ec] text-[#154534]'
                        : status === 'legacy'
                        ? 'border-[#d8be90] bg-[#fdf7ea] text-[#6b430d]'
                        : 'border-[#e5b8b3] bg-[#fdf1ef] text-[#8f2626]';
                    const badgeTone =
                      status === 'verified'
                        ? 'border-[#1e6b52] bg-[#1e6b52] text-[#faf6ee]'
                        : status === 'legacy'
                        ? 'border-[#8c5a14] bg-[#8c5a14] text-[#faf6ee]'
                        : 'border-[#b83b3b] bg-[#b83b3b] text-[#faf6ee]';
                    const badgeLabel =
                      status === 'verified'
                        ? '校验通过'
                        : status === 'legacy'
                        ? '旧版兼容格式'
                        : '校验和不匹配';
                    const statCellTone =
                      status === 'verified'
                        ? 'border-[#b7d8c9] bg-[#fffdf8] text-[#154534]'
                        : status === 'legacy'
                        ? 'border-[#dfd6c5] bg-[#fffdf8] text-[#6b430d]'
                        : 'border-[#e5b8b3] bg-[#fffdf8] text-[#8f2626]';

                    return (
                      <div className={`mt-3 space-y-3 border p-3.5 ${cardTone}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className={`border px-2 py-0.5 text-[11px] font-semibold ${badgeTone}`}>
                              {badgeLabel}
                            </span>
                            <span className="text-xs font-semibold tabular-nums">
                              待恢复 {pendingJsonImport.entryCount} 项档案（{formatKb(pendingJsonImport.bytes)}）
                            </span>
                            {pendingJsonImport.version !== undefined && (
                              <span className="font-mono text-[11px] opacity-80 tabular-nums">
                                v{pendingJsonImport.version}
                              </span>
                            )}
                            {status === 'verified' && pendingJsonImport.checksum && (
                              <span className="font-mono text-[11px] opacity-80 tabular-nums">
                                #{pendingJsonImport.checksum.toUpperCase()}
                              </span>
                            )}
                          </div>
                          <span className="truncate text-[11px] opacity-85 tabular-nums">
                            来源：{pendingJsonImport.sourceName}
                            {formatIsoTimestamp(pendingJsonImport.exportedAt)
                              ? ` · ${formatIsoTimestamp(pendingJsonImport.exportedAt)}`
                              : ''}
                            {pendingJsonImport.ignoredCount > 0
                              ? ` · 已过滤 ${pendingJsonImport.ignoredCount} 项非受管键`
                              : ''}
                          </span>
                        </div>

                        {/* Incoming Save Content Preview Grid */}
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                          <div className={`border px-2.5 py-1.5 ${statCellTone}`}>
                            <div className="text-[11px] opacity-75">蜜罐币</div>
                            <div className="font-mono text-xs font-semibold tabular-nums">
                              {pendingJsonImport.summary.coins}
                            </div>
                          </div>
                          <div className={`border px-2.5 py-1.5 ${statCellTone}`}>
                            <div className="text-[11px] opacity-75">主线进度</div>
                            <div className="font-mono text-xs font-semibold tabular-nums">
                              {pendingJsonImport.summary.storyActs} 幕
                            </div>
                          </div>
                          <div className={`border px-2.5 py-1.5 ${statCellTone}`}>
                            <div className="text-[11px] opacity-75">亲友信物</div>
                            <div className="font-mono text-xs font-semibold tabular-nums">
                              {pendingJsonImport.summary.keepsakes}/7
                            </div>
                          </div>
                          <div className={`border px-2.5 py-1.5 ${statCellTone}`}>
                            <div className="text-[11px] opacity-75">地牢通关</div>
                            <div className="font-mono text-xs font-semibold tabular-nums">
                              {pendingJsonImport.summary.dungeonClears} 次
                            </div>
                          </div>
                          <div className={`border px-2.5 py-1.5 ${statCellTone}`}>
                            <div className="text-[11px] opacity-75">皇冠鱼获</div>
                            <div className="font-mono text-xs font-semibold tabular-nums">
                              {pendingJsonImport.summary.fishCrowns} 尾
                            </div>
                          </div>
                          <div className={`border px-2.5 py-1.5 ${statCellTone}`}>
                            <div className="text-[11px] opacity-75">街机星数</div>
                            <div className="font-mono text-xs font-semibold tabular-nums">
                              {pendingJsonImport.summary.arcadeStars} ★
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-xs leading-relaxed opacity-90">
                            {status === 'mismatch'
                              ? `文件内校验和${
                                  pendingJsonImport.checksum
                                    ? ` (#${pendingJsonImport.checksum.toUpperCase()})`
                                    : '缺失'
                                }与内容实算 (#${(pendingJsonImport.expectedChecksum ?? '').toUpperCase()}) 不一致，该备份可能被手动修改或部分损坏；请核对上方摘要并先备份当前进度。`
                              : '确认后将覆盖当前浏览器的同名进度；建议先点击上方「导出 JSON 存档文件」留存当前快照。'}
                          </p>

                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={handleConfirmPendingJsonImport}
                              className={`inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors ${
                                status === 'mismatch'
                                  ? 'bg-[#b83b3b] hover:bg-[#992f2f]'
                                  : 'bg-[#1e6b52] hover:bg-[#175440]'
                              }`}
                            >
                              <PixelUiIcon name={status === 'mismatch' ? 'warning' : 'check'} size={13} />
                              <span>{status === 'mismatch' ? '仍要覆盖恢复' : '确认覆盖恢复'}</span>
                            </button>
                            <button
                              ref={pendingJsonCancelBtnRef}
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                restorePendingJsonFocusRef.current = true;
                                setPendingJsonImport(null);
                              }}
                              className="inline-flex cursor-pointer items-center border border-[#d8cebc] bg-[#fffdf8] px-3 py-1.5 text-xs font-medium text-[#1f1b16] hover:bg-[#f1eadc]"
                            >
                              取消
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </section>
              </div>
            )}

            {/* ==================== Tab 2: 跨设备同步码 ==================== */}
            {activeTab === 'sync' && (
              <div
                role="tabpanel"
                id="save-backup-panel-sync"
                aria-labelledby="save-backup-tab-sync"
                className="space-y-2.5 sm:space-y-3.5 [@media(max-height:480px)]:!space-y-1.5 [[data-px-fullscreen=true]_&]:space-y-4"
              >
                {/* Sync Code Generator */}
                <section className="space-y-3 border border-[#dfd6c5] bg-[#fffdf8] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ebe3d5] pb-2.5">
                    <div className="flex items-center gap-2">
                      <PixelUiIcon name="backup" size={15} />
                      <h3 className="text-sm font-semibold text-[#1f1b16]">
                        生成跨设备紧凑同步码（Gzip + CRC32 校验）
                      </h3>
                    </div>
                    <span className="font-mono text-xs text-[#6b6052] tabular-nums">
                      {entries.length} 项档案 · {formatKb(totalBytes)}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-[#5c5346]">
                    将当前设备全部{' '}
                    {EDITION.isPureGame ? (
                      <span className="font-semibold text-[#1f1b16]">完整小镇存档键</span>
                    ) : (
                      <code className="font-mono font-semibold text-[#1f1b16]">
                        dongdong_* / furry_town_*
                      </code>
                    )}{' '}
                    进度压缩为一段短码（<code className="font-mono">DDC1-校验-数据</code>），发至聊天工具或备忘录即可在手机或电脑间迁移。
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={syncGenerating}
                      onClick={handleGenerateAndCopySyncCode}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 bg-[#1e6b52] px-4 py-2.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] disabled:cursor-not-allowed disabled:opacity-60 sm:text-[13px]"
                    >
                      {syncCopiedBadge ? (
                        <>
                          <PixelUiIcon name="check" size={15} />
                          <span>已生成并复制同步码</span>
                        </>
                      ) : (
                        <>
                          <PixelUiIcon name="copy" size={15} />
                          <span>{syncGenerating ? '正在压缩打包…' : '一键生成并复制同步码'}</span>
                        </>
                      )}
                    </button>

                    {syncExport && (
                      <button
                        type="button"
                        onClick={handleCopyExistingSyncCode}
                        className="inline-flex cursor-pointer items-center gap-1.5 border border-[#d8cebc] bg-[#f8f3e8] px-3.5 py-2.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:bg-[#f1eadc]"
                      >
                        <PixelUiIcon name="copy" size={14} />
                        <span>再次复制</span>
                      </button>
                    )}
                  </div>

                  {syncExport && (
                    <div className="space-y-2 border border-[#dfd6c5] bg-[#f8f3e8] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="border border-[#b7d8c9] bg-[#e6f2ec] px-2 py-0.5 text-[11px] font-semibold text-[#175440] tabular-nums">
                            {formatKb(syncExport.rawBytes)} → {formatKb(syncExport.compactBytes)}
                            {syncExport.rawBytes > 0 && syncExport.compactBytes < syncExport.rawBytes
                              ? `（省 ${Math.round((1 - syncExport.compactBytes / syncExport.rawBytes) * 100)}%）`
                              : ''}
                          </span>
                          <span className="border border-[#dfd6c5] bg-[#fffdf8] px-2 py-0.5 font-mono text-[11px] font-medium text-[#5c5346]">
                            {syncExport.format === 'DDC1' ? 'DDC1 · Gzip' : 'DDC0 · Plain'}
                          </span>
                          <span className="border border-[#dfd6c5] bg-[#fffdf8] px-2 py-0.5 font-mono text-[11px] font-medium text-[#5c5346]">
                            CRC32: {syncExport.checksum}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#6b6052] tabular-nums">
                          {syncExport.keyCount} 项键位 · {syncExport.code.length} 字符
                        </span>
                      </div>

                      <textarea
                        readOnly
                        value={syncExport.code}
                        rows={3}
                        aria-label="跨设备同步码"
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full resize-none border border-[#d8cebc] bg-[#fffdf8] p-2.5 font-mono text-xs break-all text-[#1f1b16] focus:border-[#1e6b52] focus:outline-none"
                      />
                    </div>
                  )}
                </section>

                {/* Sync Code Paste, Verify & Restore */}
                <section className="space-y-3 border border-[#dfd6c5] bg-[#fffdf8] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PixelUiIcon name="save" size={15} />
                      <h3 className="text-sm font-semibold text-[#1f1b16]">
                        粘贴同步码校验与恢复
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1 border border-[#b7d8c9] bg-[#e6f2ec] px-2 py-0.5 text-[11px] font-medium text-[#175440]">
                      <PixelUiIcon name="shield" size={12} />
                      <span>先验 CRC32 再写入</span>
                    </span>
                  </div>

                  <textarea
                    value={syncPasteInput}
                    onChange={(e) => setSyncPasteInput(e.target.value)}
                    rows={3}
                    aria-label="粘贴跨设备同步码"
                    placeholder="在此粘贴来自另一台设备的同步码（以 DDC1- 或 DDC0- 开头，自动忽略换行与空格）..."
                    className="w-full resize-y border border-[#d8cebc] bg-[#f8f3e8] p-2.5 font-mono text-xs break-all text-[#1f1b16] placeholder:text-[#9b907f] focus:border-[#1e6b52] focus:bg-[#fffdf8] focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!syncPasteInput.trim() || syncVerifying}
                      onClick={handleManualVerifySyncCode}
                      className="inline-flex cursor-pointer items-center gap-1.5 border border-[#d8cebc] bg-[#f8f3e8] px-3.5 py-1.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:bg-[#f1eadc] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <PixelUiIcon name="shield" size={14} />
                      <span>{syncVerifying ? '正在校验 CRC32…' : '校验同步码'}</span>
                    </button>

                    {syncPasteInput.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSyncPasteInput('');
                          setSyncPreview(null);
                          setConfirmSyncRestore(false);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#6b6052] hover:text-[#1f1b16] hover:underline"
                      >
                        <PixelUiIcon name="trash" size={12} />
                        <span>清空输入</span>
                      </button>
                    )}
                  </div>

                  {/* Verification Result Box */}
                  {syncPreview && !syncPreview.ok && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 border border-[#e5b8b3] bg-[#fdf1ef] px-3.5 py-2.5 text-xs font-medium text-[#8f2626]"
                    >
                      <PixelUiIcon name="warning" size={15} className="mt-0.5 shrink-0" />
                      <span>{syncPreview.error}</span>
                    </div>
                  )}

                  {syncPreview && syncPreview.ok && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="border border-[#b7d8c9] bg-[#e6f2ec] p-3.5 text-[#154534]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#154534]">
                            <PixelUiIcon name="check" size={15} />
                            <span>CRC32 校验通过，检测到 {syncPreview.keyCount} 项合法存档</span>
                          </div>
                          <div className="text-xs text-[#255c47]">
                            格式：{syncPreview.format === 'DDC1' ? 'DDC1 (Gzip 压缩)' : 'DDC0 (纯文本)'}
                            {syncPreview.checksum ? ` · 校验码 ${syncPreview.checksum}` : ''}
                            {syncPreview.exportedAt
                              ? ` · 导出时间 ${formatIsoTimestamp(new Date(syncPreview.exportedAt).toISOString()) ?? ''}`
                              : ''}
                          </div>
                        </div>

                        {!confirmSyncRestore ? (
                          <button
                            ref={syncRestoreTriggerBtnRef}
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setConfirmSyncRestore(true);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#1e6b52] px-3.5 py-2 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                          >
                            <PixelUiIcon name="backup" size={14} />
                            <span>恢复此存档</span>
                          </button>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={handleApplySyncCodeRestore}
                              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#8c5a14] px-3.5 py-2 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#70470e]"
                            >
                              <PixelUiIcon name="check" size={14} />
                              <span>确认覆盖写入</span>
                            </button>
                            <button
                              ref={syncRestoreCancelBtnRef}
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                setConfirmSyncRestore(false);
                              }}
                              className="inline-flex cursor-pointer items-center border border-[#b7d8c9] bg-[#fffdf8] px-3 py-2 text-xs font-medium text-[#1f1b16] hover:bg-[#f1eadc]"
                            >
                              取消
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ==================== Tab 3: 荣耀名片 PNG ==================== */}
            {activeTab === 'card' && (
              <section
                role="tabpanel"
                id="save-backup-panel-card"
                aria-labelledby="save-backup-tab-card"
                className="space-y-3.5 border border-[#dfd6c5] bg-[#fffdf8] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ebe3d5] pb-2.5">
                  <div className="flex items-center gap-2">
                    <PixelUiIcon name="passport" size={15} />
                    <h3 className="text-sm font-semibold text-[#1f1b16]">
                      {EDITION.isPureGame ? '《福瑞小镇》' : '《东东的小屋》'}纯像素荣耀名片 PNG（960×540）
                    </h3>
                  </div>
                  {honorCardRefreshedAt && (
                    <span className="font-mono text-xs text-[#6b6052] tabular-nums">
                      已生成 {honorCardRefreshedAt}
                    </span>
                  )}
                </div>

                {/* Live Crisp Integer-Pixel Preview */}
                <div className="overflow-hidden border border-[#2b241d] bg-[#161310] p-2">
                  {honorCardUrl ? (
                    <img
                      src={honorCardUrl}
                      alt={EDITION.isPureGame ? '《福瑞小镇》深渊与小镇荣耀名片' : '《东东的小屋》深渊与小镇荣耀名片'}
                      className="mx-auto block h-auto w-full max-w-[480px] [[data-px-fullscreen=true]_&]:max-w-[840px]"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  ) : honorCardError ? (
                    <div
                      role="alert"
                      className="flex aspect-video w-full flex-col items-center justify-center gap-2.5 px-4 text-center text-xs font-medium text-[#fecdd3]"
                    >
                      <span>{honorCardError}</span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          refreshHonorCard();
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 border border-[#fca5a5]/60 bg-[#451a1f] px-3 py-1.5 text-xs font-semibold text-[#ffe4e6] transition-colors hover:bg-[#5b2229]"
                      >
                        <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                        <span>重新渲染名片</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex aspect-video w-full items-center justify-center text-xs font-medium text-[#e5d8c0]">
                      正在渲染纯像素荣耀名片…
                    </div>
                  )}
                </div>

                {/* Action Bar */}
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      refreshHonorCard();
                    }}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#f8f3e8] px-4 py-2.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:bg-[#f1eadc] sm:w-40 sm:text-[13px]"
                  >
                    <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                    <span>刷新名片</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadHonorCard}
                    className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 bg-[#1e6b52] px-4 py-2.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] sm:text-[13px]"
                  >
                    <PixelUiIcon name="camera" size={15} />
                    <span>下载高清名片 PNG</span>
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-[#6b6052]">
                  实时汇总当前角色的像素形象、伙伴宠物、佩戴称号、小镇蜜罐币与成就、空洞地牢通关与深渊束缚印记、众神殿堂 24 雕像进度以及亲友羁绊与无尽试炼战绩，纯整数像素离屏绘制，可直接保存分享。
                </p>
              </section>
            )}
          </div>

          {/* ==================== Editorial Footer ==================== */}
          <div className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-t-2 border-[#c7b79c] bg-[#e9dfca] px-3 py-2 text-[11px] text-[#6b6052] shadow-[0_-2px_0_rgba(42,23,11,0.08)] sm:px-5 sm:py-2.5 sm:text-xs [@media(max-height:480px)]:!px-3 [@media(max-height:480px)]:!py-1 [@media(max-height:480px)]:!text-[10.5px]">
            <span className="leading-snug">
              建议定期导出 JSON 备份；恢复存档后点击「立即刷新生效」载入全部进度
            </span>
            <span className="hidden shrink-0 font-mono text-[11px] text-[#786c5c] sm:inline">
              Esc 退出全屏 / 关闭
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface FragmentRowProps {
  category: CategorySummary;
  badgeClass: string;
  expanded: boolean;
  onToggle: () => void;
}

function FragmentRow({ category, badgeClass, expanded, onToggle }: FragmentRowProps) {
  const hasEntries = category.entries.length > 0;
  return (
    <>
      <tr
        onClick={hasEntries ? onToggle : undefined}
        className={
          hasEntries
            ? 'cursor-pointer transition-colors hover:bg-[#f8f3e8]'
            : 'opacity-65'
        }
      >
        <td className="px-3 py-2.5">
          {hasEntries ? (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={(e) => {
                e.stopPropagation();
                onToggle();
              }}
              className="flex w-full cursor-pointer items-center gap-2 bg-transparent p-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e6b52] focus-visible:ring-offset-1"
            >
              <span className="text-[#786c5c]">
                {expanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </span>
              <PixelUiIcon name={category.icon} size={15} />
              <span className="block min-w-0">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#1f1b16]">{category.title}</span>
                  <span
                    className={`hidden border px-1.5 py-0.5 text-[11px] font-medium sm:inline-flex ${badgeClass}`}
                  >
                    展开明细
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-[#6b6052]">
                  {category.subtitle}
                </span>
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-[#786c5c]">
                <span className="inline-block h-3.5 w-3.5" />
              </span>
              <PixelUiIcon name={category.icon} size={15} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#1f1b16]">{category.title}</span>
                  <span
                    className={`hidden border px-1.5 py-0.5 text-[11px] font-medium sm:inline-flex ${badgeClass}`}
                  >
                    暂无记录
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[11px] text-[#6b6052]">
                  {category.subtitle}
                </div>
              </div>
            </div>
          )}
        </td>
        <td className="px-2 py-2.5 text-right font-mono font-semibold text-[#4a4238] tabular-nums">
          {category.entries.length} 项
        </td>
        <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#4a4238] tabular-nums">
          {formatKb(category.totalBytes)}
        </td>
      </tr>

      {expanded && hasEntries && (
        <tr>
          <td colSpan={3} className="bg-[#f8f3e8] px-3 py-2.5">
            <div className="max-h-40 divide-y divide-[#ebe3d5] overflow-y-auto border border-[#dfd6c5] bg-[#fffdf8]">
              {category.entries.map((entry) => (
                <div
                  key={entry.key}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium text-[#1f1b16]">{entry.label}</span>
                    <code className="hidden truncate font-mono text-[11px] text-[#786c5c] sm:inline">
                      {entry.key}
                    </code>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[#5c5346] tabular-nums">
                    {formatKb(entry.bytes)}
                  </span>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
