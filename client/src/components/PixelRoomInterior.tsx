import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CloudRain,
  Compass,
  DoorOpen,
  KeyRound,
  Lock,
  Map as MapIcon,
  Menu,
  Music,
  Paintbrush,
  PawPrint,
  Sparkles,
  Sun,
  Sunset,
  Trophy,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { HIRES_H, HIRES_W, renderIndoorHiResOverlay } from '../lib/sceneHiResDetails';
import { RoomModals, type ActiveRoomModal } from './RoomModals';
import type { SkyMode } from './PixelCabinExterior';
import {
  PET_SPECIES_OPTIONS,
  type CharacterConfig,
  type PetConfig,
} from '../lib/character';
import type { RoomDecorConfig, WorldZone } from '../lib/world';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import { drawPetSpeechBubble, getActivePetBubbleText } from '../lib/petEmotes';
import {
  PLAYER_EMOTES,
  PLAYER_EMOTE_DURATION_MS,
  drawPlayerEmote,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import { discoverTreasureClue } from '../lib/townTreasureHunt';
import { claimDailyActivityReward, getTownHoneyCoins } from '../lib/townEconomy';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import { renderIndoorScene, WORLD_H, WORLD_W } from '../lib/terrariaScenes';
import { INDOOR_COLLISIONS, isPositionWalkable, moveWithCollision } from '../lib/collision';

export type IndoorRoom = 'living' | 'loft' | 'sunroom';

interface PixelRoomInteriorProps {
  room: IndoorRoom;
  siteTitle: string;
  stats?: { noteCount: number; resourceCount: number; gameCount?: number; totalDownloads?: number };
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  decor: RoomDecorConfig;
  explored: string[];
  onMarkExplored: (key: string) => void;
  onCycleSky: () => void;
  onChangeZone: (zone: WorldZone) => void;
  onOpenStudio: (tab?: 'character' | 'pet') => void;
  onOpenDecorator: () => void;
  onOpenMap: () => void;
  onOpenArcade?: () => void;
  onOpenTrophyHall?: () => void;
  onOpenTreasureHunt?: () => void;
  onOpen3DViewer?: (itemId?: string) => void;
  onOpenDailyFortune?: () => void;
  onOpenPetCare?: () => void;
  onOpenAquarium?: () => void;
  onOpenMusicBox?: () => void;
  onOpenFlowerGarden?: () => void;
  onOpenKitchen?: () => void;
  onOpenPassport?: () => void;
  onOpenJukebox?: () => void;
  onOpenGuestbook?: () => void;
  onOpenGuide?: () => void;
  onOpenDailyQuests?: () => void;
  onOpenCSQuiz?: () => void;
  onOpenPomodoro?: () => void;
  onOpenMuralStudio?: () => void;
  onOpenDailyNews?: () => void;
  equippedTitleLabel?: string;
  onTakePhoto?: (snapshotDataUrl: string | null, zoneLabel: string) => void;
  dailyFortuneReady?: boolean;
  unclaimedAchievements?: number;
}

const EXPLORATION_GOALS = [
  { key: 'dressup', emoji: '🪞', title: '魔法换装', desc: '使用穿衣镜换衣服、变身福瑞或图片转像素小人' },
  { key: 'pet', emoji: '🐾', title: '结交萌宠', desc: '摸摸自由散步的小宠物，或给它换种动物/穿新衣' },
  { key: 'bookshelf', emoji: '📚', title: '翻阅书架', desc: '打开大书架查看或下载东东整理的文档资料' },
  { key: 'desk', emoji: '🖥️', title: '阅读笔记', desc: '点亮书桌电脑翻看东东的 Markdown 笔记' },
  { key: 'games', emoji: '🎮', title: '游戏同好', desc: '启动像素游戏机查看东东的游戏名片和好友码' },
  { key: 'chest', emoji: '🏆', title: '小屋密探', desc: '搜集 3 条房间线索，成功解开角落里的神秘木箱' },
  { key: 'dungeon', emoji: '🐾', title: '福瑞地牢征服者', desc: '挑战《福瑞的地牢冒险》随机肉鸽地牢与绒锋试炼，击败深渊守望者' },
  { key: 'dorm', emoji: '🌙', title: '午夜躺平大师', desc: '在《躺平发育·猛鬼宿舍》中坚持到天亮或成功反杀暗影猎梦者' },
];

interface DialogueBox {
  speaker: string;
  emoji: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface HotspotBox {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tx: number;
  ty: number;
  walkX: number;
  walkY: number;
}

const SUNROOM_TEA_BONUS_COINS = 8;
const SUNROOM_TEA_DAILY_LIMIT = 2;

function claimDailySunroomTeaBonus(): {
  granted: boolean;
  bonus: number;
  totalCoins: number;
  usedToday: number;
  dailyLimit: number;
} {
  const res = claimDailyActivityReward('sunroom_tea', SUNROOM_TEA_BONUS_COINS, SUNROOM_TEA_DAILY_LIMIT);
  return {
    granted: res.granted,
    bonus: res.coinsEarned,
    totalCoins: res.coinsTotal,
    usedToday: res.usedToday,
    dailyLimit: res.dailyLimit,
  };
}

function measureSvgLabelWidth(text: string): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? 5.6 : 9.6;
  }
  return Math.max(76, Math.ceil(units + 18));
}

const LIVING_BOXES: HotspotBox[] = [
  { id: 'door', label: '🚪 走出小屋', x: 30, y: 74, w: 44, h: 124, tx: 54, ty: 52, walkX: 56, walkY: 234 },
  { id: 'bookshelf', label: '📚 书架·资料', x: 74, y: 42, w: 82, h: 154, tx: 115, ty: 26, walkX: 116, walkY: 224 },
  { id: 'mirror', label: '🪞 换装魔镜', x: 190, y: 40, w: 44, h: 52, tx: 212, ty: 20, walkX: 212, walkY: 226 },
  { id: 'desk', label: '🖥️ 书桌·笔记', x: 170, y: 110, w: 88, h: 98, tx: 212, ty: 94, walkX: 212, walkY: 232 },
  { id: 'window', label: '🪟 切换天气', x: 250, y: 44, w: 96, h: 78, tx: 298, ty: 26, walkX: 298, walkY: 220 },
  { id: 'board', label: '📋 布告栏', x: 354, y: 42, w: 68, h: 46, tx: 388, ty: 24, walkX: 384, walkY: 224 },
  { id: 'fireplace', label: '🔥 暖心壁炉', x: 348, y: 96, w: 80, h: 100, tx: 388, ty: 88, walkX: 384, walkY: 224 },
  { id: 'toLoft', label: '🪜 上二楼阁楼', x: 446, y: 20, w: 60, h: 180, tx: 476, ty: 68, walkX: 476, walkY: 228 },
  { id: 'lamp', label: '💡 台灯', x: 516, y: 74, w: 36, h: 128, tx: 534, ty: 54, walkX: 524, walkY: 236 },
  { id: 'mural', label: '🎨 像素挂画 · 点击创作', x: 542, y: 32, w: 54, h: 54, tx: 562, ty: 12, walkX: 548, walkY: 236 },
  { id: 'bed', label: '🛏️ 躺床休息', x: 548, y: 150, w: 84, h: 114, tx: 576, ty: 130, walkX: 548, walkY: 258 },
  { id: 'vinyl', label: '🎵 唱片机·八音盒', x: 34, y: 252, w: 68, h: 68, tx: 68, ty: 232, walkX: 112, walkY: 284 },
  { id: 'toDungeon', label: '🐾 福瑞的地牢冒险', x: 132, y: 282, w: 56, h: 36, tx: 160, ty: 262, walkX: 160, walkY: 282 },
  { id: 'chest', label: '🧰 神秘木箱', x: 442, y: 278, w: 46, h: 34, tx: 465, ty: 258, walkX: 436, walkY: 296 },
  { id: 'toSunroom', label: '🌿 去阳光花房', x: 546, y: 294, w: 58, h: 42, tx: 565, ty: 274, walkX: 546, walkY: 304 },
];

const LOFT_BOXES: HotspotBox[] = [
  { id: 'toLiving', label: '🪜 回一楼客厅', x: 36, y: 80, w: 74, h: 120, tx: 73, ty: 60, walkX: 80, walkY: 236 },
  { id: 'games', label: '🎮 复古游戏机', x: 146, y: 82, w: 162, h: 116, tx: 228, ty: 62, walkX: 228, walkY: 236 },
  { id: 'telescope', label: '🔭 观星望远镜', x: 344, y: 40, w: 96, h: 158, tx: 392, ty: 94, walkX: 388, walkY: 236 },
  { id: 'trophyCase', label: '🏆 探索成就柜', x: 442, y: 82, w: 86, h: 116, tx: 485, ty: 62, walkX: 482, walkY: 238 },
  { id: 'toDorm', label: '🚪 404 诡异宿舍 · 躺平发育', x: 532, y: 78, w: 66, h: 122, tx: 530, ty: 52, walkX: 544, walkY: 238 },
];

const SUNROOM_BOXES: HotspotBox[] = [
  { id: 'toLiving', label: '🚪 回一楼客厅', x: 34, y: 80, w: 54, h: 116, tx: 62, ty: 58, walkX: 76, walkY: 236 },
  { id: 'teaTable', label: '☕ 阳光花茶桌', x: 254, y: 210, w: 124, h: 52, tx: 316, ty: 186, walkX: 316, walkY: 276 },
  { id: 'flowers', label: '🌺 花卉杂交温室', x: 418, y: 112, w: 172, h: 90, tx: 504, ty: 96, walkX: 484, walkY: 248 },
];

export function PixelRoomInterior({
  room,
  siteTitle,
  skyMode,
  character,
  pet,
  decor,
  explored,
  onMarkExplored,
  onCycleSky,
  onChangeZone,
  onOpenStudio,
  onOpenDecorator,
  onOpenMap,
  onOpenArcade,
  onOpenTrophyHall,
  onOpenTreasureHunt,
  onOpen3DViewer,
  onOpenDailyFortune,
  onOpenPetCare,
  onOpenAquarium: _onOpenAquarium,
  onOpenMusicBox,
  onOpenFlowerGarden,
  onOpenKitchen,
  onOpenPassport,
  onOpenJukebox,
  onOpenGuestbook,
  onOpenGuide,
  onOpenDailyQuests: _onOpenDailyQuests,
  onOpenCSQuiz,
  onOpenPomodoro,
  onOpenMuralStudio,
  onOpenDailyNews,
  equippedTitleLabel,
  onTakePhoto,
  dailyFortuneReady = false,
  unclaimedAchievements = 0,
}: PixelRoomInteriorProps) {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [lampOn, setLampOn] = useState(true);
  const [fireOn, setFireOn] = useState(true);
  const [resting, setResting] = useState(false);
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const musicOn = !bgmStatus.muted;
  const [showAllTags, setShowAllTags] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveRoomModal>(null);
  const [dialogue, setDialogue] = useState<DialogueBox | null>(null);

  const [catPets, setCatPets] = useState(0);
  const [petHeartUntil, setPetHeartUntil] = useState(0);
  const petHeartUntilRef = useRef<number>(0);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const [emotePickerOpen, setEmotePickerOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    const el = stageScrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      if (el.scrollWidth > el.clientWidth) {
        el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) / 2);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [room]);
  const [chestModalOpen, setChestModalOpen] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [chestCode, setChestCode] = useState(['0', '0', '0']);
  const [chestUnlocked, setChestUnlocked] = useState(false);
  const [chestShake, setChestShake] = useState(false);
  const [flowerBloom, setFlowerBloom] = useState(1);
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());

  // High-res 640x360 movement & pet AI refs
  const avatarRef = useRef({ x: 300, y: 300, facing: 'right' as 'left' | 'right', moving: false });
  const targetRef = useRef<{ x: number; y: number } | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const petRef = useRef({
    x: 356,
    y: 292,
    facing: 'left' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const petTargetRef = useRef<{ x: number; y: number } | null>(null);
  const petFollowUntilRef = useRef<number>(0);
  const petPauseUntilRef = useRef<number>(Date.now() + 1400);
  const teaSteamUntilRef = useRef<number>(0);
  const teaBonusToastUntilRef = useRef<number>(0);

  const stateRef = useRef({
    room,
    skyMode,
    decor,
    lampOn,
    fireOn,
    resting,
    musicOn,
    chestUnlocked,
    flowerBloom,
    character,
    pet,
    petHeartUntil,
    hoveredId,
    nearbyId,
    season,
  });
  stateRef.current = {
    room,
    skyMode,
    decor,
    lampOn,
    fireOn,
    resting,
    musicOn,
    chestUnlocked,
    flowerBloom,
    character,
    pet,
    petHeartUntil,
    hoveredId,
    nearbyId,
    season,
  };

  const currentBoxes = room === 'living' ? LIVING_BOXES : room === 'loft' ? LOFT_BOXES : SUNROOM_BOXES;

  useEffect(() => {
    return worldBgmEngine.subscribe((st) => setBgmStatus(st));
  }, []);

  useEffect(() => {
    const syncSeason = () => setSeason(loadTownSeason());
    window.addEventListener('dongdong:season-changed', syncSeason);
    window.addEventListener('storage', syncSeason);
    return () => {
      window.removeEventListener('dongdong:season-changed', syncSeason);
      window.removeEventListener('storage', syncSeason);
    };
  }, []);

  useEffect(() => {
    setResting(false);
    setDialogue(null);
    setEmotePickerOpen(false);
    setHoveredId(null);
    setNearbyId(null);
    targetRef.current = null;
    avatarRef.current = { x: 300, y: 298, facing: 'right', moving: false };
  }, [room]);

  const triggerPlayerEmote = (id: PlayerEmoteId) => {
    const now = performance.now();
    activeEmoteRef.current = {
      id,
      startedAt: now,
      expiresAt: now + PLAYER_EMOTE_DURATION_MS,
    };
    if (id === 'wave') {
      soundEngine.playClick();
    } else if (id === 'heart') {
      soundEngine.playCatMeow();
    } else if (id === 'music') {
      soundEngine.playHeal();
    } else if (id === 'sparkle') {
      soundEngine.playSecretUnlock();
    } else {
      soundEngine.playSleepChime();
    }
    petHeartUntilRef.current = now + 2000;
    petPauseUntilRef.current = Date.now() + 2000;
    petTargetRef.current = null;
    petRef.current.state = 'happy';
    setEmotePickerOpen(false);
  };

  const triggerHotspot = (id: string, walkFirst = true) => {
    const meta = currentBoxes.find((h) => h.id === id);
    if (walkFirst && meta && id !== 'bed') {
      targetRef.current = { x: meta.walkX, y: meta.walkY };
    }

    switch (id) {
      case 'door':
        soundEngine.playClick();
        onChangeZone('yard');
        break;
      case 'toLoft':
        soundEngine.playDoorOpen();
        onChangeZone('loft');
        break;
      case 'toSunroom':
        soundEngine.playDoorOpen();
        onChangeZone('sunroom');
        break;
      case 'toDungeon':
        soundEngine.playDoorOpen();
        onChangeZone('dungeon');
        break;
      case 'toDorm':
        soundEngine.playDoorOpen();
        onChangeZone('dorm');
        break;
      case 'toLiving':
        soundEngine.playDoorOpen();
        onChangeZone('living');
        break;
      case 'bookshelf':
        soundEngine.playClick();
        onMarkExplored('bookshelf');
        setDialogue(null);
        setActiveModal('bookshelf');
        break;
      case 'mirror':
        soundEngine.playClick();
        onMarkExplored('dressup');
        setDialogue(null);
        onOpenStudio('character');
        break;
      case 'desk':
        soundEngine.playClick();
        onMarkExplored('desk');
        setDialogue(null);
        setActiveModal('desk');
        break;
      case 'games':
        soundEngine.playClick();
        onMarkExplored('games');
        setDialogue(null);
        setActiveModal('games');
        break;
      case 'window':
        soundEngine.playClick();
        onCycleSky();
        break;
      case 'lamp': {
        const next = !lampOn;
        setLampOn(next);
        soundEngine.playLampSwitch(next);
        break;
      }
      case 'mural': {
        soundEngine.playClick();
        if (onOpenMuralStudio) {
          setDialogue(null);
          onOpenMuralStudio();
        } else {
          setDialogue({
            speaker: '客厅像素挂画框',
            emoji: '🎨',
            text: '这面橡木画框用来展示你的专属 16×16 像素挂画！',
          });
        }
        break;
      }
      case 'fireplace': {
        const next = !fireOn;
        setFireOn(next);
        if (next) {
          soundEngine.playHeal();
        } else {
          soundEngine.playLampSwitch(false);
        }
        setDialogue({
          speaker: next ? '暖心砖石壁炉 · 噼啪燃起暖意' : '暖心砖石壁炉 · 炉火已熄',
          emoji: next ? '🔥' : '🪵',
          text: next
            ? '噼啪噼啪～ 橙红炉火重新燃起，暖融融的木柴香气漫遍客厅！砖缝里隐约刻着一行小字：「宝箱密码线索①：第一位数字是 3」。趁着炉火正旺，也可以直接开火做像素料理哦！'
            : '轻轻拨灭了壁炉里的木炭，只留下一缕余温与宁静，屋里清爽了不少。随时再点一下即可重新点火取暖或做热乎乎的像素料理～',
          actionLabel: onOpenKitchen ? '🍳 打开暖炉像素烹饪厨房 (12道料理)' : undefined,
          onAction: onOpenKitchen
            ? () => {
                setDialogue(null);
                onOpenKitchen();
              }
            : undefined,
        });
        break;
      }
      case 'board':
        soundEngine.playClick();
        setDialogue({
          speaker: '墙上木质布告栏 · 访客留言墙',
          emoji: '📮',
          text: '便利贴上写着：「欢迎来到东东的小屋！宝箱密码线索③：最后一位数字是 5」。点击下方可以给东东钉一张像素明信片留言！',
          actionLabel: onOpenGuestbook ? '📮 打开像素明信片访客留言板' : '进入屋主后台',
          onAction: () => {
            if (onOpenGuestbook) {
              setDialogue(null);
              onOpenGuestbook();
            } else {
              navigate('/admin');
            }
          },
        });
        break;
      case 'bed': {
        const next = !resting;
        setResting(next);
        targetRef.current = null;
        if (next) {
          soundEngine.playSleepChime();
          setDialogue(null);
        } else {
          soundEngine.playClick();
        }
        break;
      }
      case 'vinyl': {
        soundEngine.playClick();
        if (onOpenMusicBox) {
          onOpenMusicBox();
        } else {
          worldBgmEngine.unlock();
          worldBgmEngine.toggleMute();
        }
        break;
      }
      case 'telescope': {
        soundEngine.playSecretUnlock();
        const stars = [
          '透过望远镜看到了璀璨的像素猎户座✨ —— 今日运势：大吉！',
          '一只流星划过了东东小屋上空🌠 —— 快许个愿望吧！',
          '远处的像素山谷灯火点点，森林小火车正沿着星光轨道缓缓驶过🚂',
        ];
        setDialogue({
          speaker: '阁楼观星望远镜',
          emoji: '🔭',
          text: stars[Math.floor(Math.random() * stars.length)],
        });
        break;
      }
      case 'trophyCase':
        soundEngine.playClick();
        if (onOpenTrophyHall) {
          onOpenTrophyHall();
        } else {
          setJournalOpen(true);
        }
        break;
      case 'teaTable': {
        soundEngine.playHeal();
        const nowTs = Date.now();
        teaSteamUntilRef.current = nowTs + 4000;
        const floralTeas = [
          '🌸 樱花蜂蜜阳光花茶',
          '🌼 洋甘菊金盏暖茶',
          '🌹 玫瑰荔枝像素花果茶',
          '🍵 现点热抹茶奶盖',
        ];
        const teaName = floralTeas[Math.floor(Math.random() * floralTeas.length)];
        const teaBonus = claimDailySunroomTeaBonus();
        if (teaBonus.granted) {
          teaBonusToastUntilRef.current = nowTs + 2400;
        }
        const clueRes = discoverTreasureClue('sunroom_prism');
        const bonusNote = teaBonus.granted
          ? `今日下午茶赏金（第 ${teaBonus.usedToday}/${teaBonus.dailyLimit} 次）+${teaBonus.bonus} 🍯 已入账（当前 ${teaBonus.totalCoins} 🍯）！`
          : `今日前 ${teaBonus.dailyLimit} 次花茶赏金已领完，不过随时都可以继续免费品茗赏花哟～`;
        setDialogue({
          speaker: clueRes.newlyFound
            ? '☕ 阳光花茶桌 · 发现星穹线索④！'
            : teaBonus.granted
            ? `☕ 阳光花茶桌 · +${teaBonus.bonus} 🍯 每日花茶赏金`
            : '☕ 阳光花茶桌',
          emoji: '☕',
          text: clueRes.newlyFound
            ? `热气袅袅～ 端起一杯「${teaName}」时，玻璃穹顶折射出彩虹铭文：「${clueRes.clue?.clueText}」（已记入✨秘宝藏宝图！）${bonusNote}`
            : `热气袅袅～ 为你斟好了一杯「${teaName}」，细密花香在阳光花房里缓缓升腾。${bonusNote}`,
        });
        break;
      }
      case 'flowers': {
        soundEngine.playClick();
        const next = (flowerBloom % 3) + 1;
        setFlowerBloom(next);
        const clueRes = discoverTreasureClue('sunroom_prism');
        if (clueRes.newlyFound) {
          setDialogue({
            speaker: '阳光花房花架 · 发现星穹线索④！',
            emoji: '🌺',
            text: `水珠落在玻璃花房棱镜上，折射出神秘星穹铭文：「${clueRes.clue?.clueText}」（已记入✨秘宝藏宝图！）`,
            actionLabel: onOpenFlowerGarden ? '🌺 打开花卉杂交温室' : undefined,
            onAction: onOpenFlowerGarden
              ? () => {
                  setDialogue(null);
                  onOpenFlowerGarden();
                }
              : undefined,
          });
        } else if (onOpenFlowerGarden) {
          setDialogue(null);
          onOpenFlowerGarden();
        } else {
          setDialogue({
            speaker: '阳光花房花架',
            emoji: '🌺',
            text:
              next === 3
                ? '哗啦啦～ 所有的像素花朵都盛开啦！(花开满园 ✨)'
                : '给盆栽浇了点水，嫩绿的像素叶片变得更加精神了！再浇一次试试看～',
          });
        }
        break;
      }
      case 'cat': {
        soundEngine.playCatMeow();
        onMarkExplored('pet');
        const next = catPets + 1;
        setCatPets(next);
        setPetHeartUntil(Date.now() + 1400);
        petFollowUntilRef.current = Date.now() + 8000;
        petPauseUntilRef.current = 0;
        petRef.current.state = 'happy';

        const spMeta = PET_SPECIES_OPTIONS.find((s) => s.id === pet.species) || PET_SPECIES_OPTIONS[0];
        const soundWord =
          pet.species === 'shiba'
            ? '汪汪～'
            : pet.species === 'duck'
            ? '嘎嘎～'
            : pet.species === 'dragon' || pet.species === 'fox'
            ? '嗷呜～'
            : pet.species === 'bunny'
            ? '蹦蹦～'
            : pet.species === 'panda'
            ? '嘤嘤～'
            : pet.species === 'penguin'
            ? '啾啾～'
            : '喵呜～';

        const lines = [
          `${soundWord} 我是${pet.name}！无论在一楼客厅、二楼阁楼还是阳光花房，我都会陪着你散步哦～`,
          `${soundWord} 偷偷告诉你一个秘密：「宝箱密码线索②：中间那位数字是 6」！`,
          `${soundWord} 点右上角的「装修」按钮，还可以一键换樱花风/星空风哦！`,
          `${soundWord} 好喜欢被你摸头！(和${pet.name}的亲密度 Lv.${next} ♥)`,
        ];
        setDialogue({
          speaker: `${pet.name}（${spMeta.label}）· 亲密度 ${next}`,
          emoji: spMeta.emoji,
          text: lines[(next - 1) % lines.length],
          actionLabel: onOpenPetCare ? '🐾 喂零食/梳毛 · 提升亲密度' : '🎀 给宠物换衣服 / 换品种',
          onAction: () => {
            setDialogue(null);
            if (onOpenPetCare) {
              onOpenPetCare();
            } else {
              onOpenStudio('pet');
            }
          },
        });
        break;
      }
      case 'chest':
        soundEngine.playClick();
        setDialogue(null);
        setChestModalOpen(true);
        break;
    }
  };

  // Keyboard movement + [E] interact + clean Escape dismissal
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (chestModalOpen) {
          setChestModalOpen(false);
          return;
        }
        if (journalOpen) {
          setJournalOpen(false);
          return;
        }
        if (activeModal) {
          setActiveModal(null);
          return;
        }
        if (dialogue) {
          setDialogue(null);
          return;
        }
        if (emotePickerOpen) {
          setEmotePickerOpen(false);
          return;
        }
        if (resting) {
          setResting(false);
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return;
      }

      if (activeModal || chestModalOpen || journalOpen) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        if (resting) setResting(false);
        targetRef.current = null;
        keysRef.current.add(k);
      } else if ((k === 'e' || k === ' ' || k === 'enter') && nearbyId) {
        e.preventDefault();
        triggerHotspot(nearbyId, false);
      } else if (!e.repeat && !dialogue) {
        const matchedEmote = PLAYER_EMOTES.find((em) => em.key === e.key);
        if (matchedEmote) {
          triggerPlayerEmote(matchedEmote.id);
        }
      }
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  });

  // Main 60fps high-resolution 640x360 Terraria render + physics + roaming pet AI loop
  useEffect(() => {
    let raf = 0;
    let lastNearbyCheck = 0;

    const loop = (timeMs: number) => {
      const s = stateRef.current;
      const keys = keysRef.current;
      const av = avatarRef.current;
      const pt = petRef.current;

      // 1. Update avatar position with real indoor furniture collision!
      const colMap = INDOOR_COLLISIONS[s.room];
      let dx = 0;
      let dy = 0;
      const speed = 2.7;
      if (keys.has('a') || keys.has('arrowleft')) dx -= speed;
      if (keys.has('d') || keys.has('arrowright')) dx += speed;
      if (keys.has('w') || keys.has('arrowup')) dy -= speed;
      if (keys.has('s') || keys.has('arrowdown')) dy += speed;

      if (dx !== 0 || dy !== 0) {
        const res = moveWithCollision(av.x, av.y, dx, dy, colMap);
        av.x = res.x;
        av.y = res.y;
        if (dx < 0) av.facing = 'left';
        if (dx > 0) av.facing = 'right';
        av.moving = res.moved;
      } else if (targetRef.current) {
        const tx = targetRef.current.x - av.x;
        const ty = targetRef.current.y - av.y;
        const dist = Math.hypot(tx, ty);
        if (dist <= 3.5) {
          targetRef.current = null;
          av.moving = false;
        } else {
          const res = moveWithCollision(av.x, av.y, (tx / dist) * 3.1, (ty / dist) * 3.1, colMap);
          av.x = res.x;
          av.y = res.y;
          av.facing = tx < 0 ? 'left' : 'right';
          av.moving = res.moved;
          if (!res.moved) targetRef.current = null;
        }
      } else {
        av.moving = false;
      }

      // 2. Update Autonomous Roaming Pet AI with collision blocking
      const now = Date.now();
      const petCheering = performance.now() < petHeartUntilRef.current;
      if (petCheering) {
        pt.state = 'happy';
      } else if (now < petFollowUntilRef.current) {
        const goalX = av.x + (pt.x < av.x ? -34 : 34);
        const goalY = Math.max(232, Math.min(326, av.y + 4));
        const pdx = goalX - pt.x;
        const pdy = goalY - pt.y;
        const dist = Math.hypot(pdx, pdy);
        if (dist > 8) {
          const pres = moveWithCollision(pt.x, pt.y, (pdx / dist) * 1.8, (pdy / dist) * 1.8, colMap);
          pt.x = pres.x;
          pt.y = pres.y;
          pt.facing = pdx < 0 ? 'left' : 'right';
          pt.state = pres.moved ? 'walking' : 'happy';
        } else {
          pt.state = 'happy';
        }
      } else if (now >= petPauseUntilRef.current) {
        if (!petTargetRef.current) {
          if (Math.random() < 0.25) {
            petPauseUntilRef.current = now + 2800 + Math.random() * 2400;
            pt.state = 'sleeping';
          } else {
            const rx = 112 + Math.random() * 380;
            const ry = 236 + Math.random() * 88;
            if (isPositionWalkable(rx, ry, colMap)) {
              petTargetRef.current = { x: rx, y: ry };
            }
          }
        } else {
          const t = petTargetRef.current;
          const pdx = t.x - pt.x;
          const pdy = t.y - pt.y;
          const dist = Math.hypot(pdx, pdy);
          if (dist <= 3) {
            petTargetRef.current = null;
            petPauseUntilRef.current = now + 1300 + Math.random() * 2000;
            pt.state = 'idle';
          } else {
            const pres = moveWithCollision(pt.x, pt.y, (pdx / dist) * 1.0, (pdy / dist) * 1.0, colMap);
            pt.x = pres.x;
            pt.y = pres.y;
            pt.facing = pdx < 0 ? 'left' : 'right';
            pt.state = pres.moved ? 'walking' : 'idle';
            if (!pres.moved) petTargetRef.current = null;
          }
        }
      }

      // Check nearby hotspot every 150ms
      if (timeMs - lastNearbyCheck > 150) {
        lastNearbyCheck = timeMs;
        const boxes = s.room === 'living' ? LIVING_BOXES : s.room === 'loft' ? LOFT_BOXES : SUNROOM_BOXES;
        let bestId: string | null = null;
        let bestDist = 58;
        if (!s.resting) {
          for (const b of boxes) {
            const d = Math.hypot(av.x - b.walkX, av.y - b.walkY);
            if (d < bestDist) {
              bestDist = d;
              bestId = b.id;
            }
          }
        }
        setNearbyId((prev) => (prev === bestId ? prev : bestId));
      }

      // 3. Draw Crisp 2x HiDPI (1280x720) Terraria Room Frame + Native Volumetric Lighting & Details!
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d')!;
        ctx.setTransform(2, 0, 0, 2, 0, 0);
        ctx.imageSmoothingEnabled = false;
        renderIndoorScene(ctx, {
          room: s.room,
          skyMode: s.skyMode,
          decor: s.decor,
          lampOn: s.lampOn,
          fireOn: s.fireOn,
          resting: s.resting,
          musicOn: s.musicOn,
          chestUnlocked: s.chestUnlocked,
          flowerBloom: s.flowerBloom,
          timeMs,
        });

        // Room-specific interactive pixel details (pure crisp layered pixel rects)
        if (s.room === 'loft') {
          // Unmistakable pulsing violet/crimson aura around the 404 Spooky Dormitory Door
          const dormPulse = 0.55 + 0.45 * Math.sin(timeMs / 380);
          const crimsonPulse = 0.5 + 0.5 * Math.sin(timeMs / 280 + 1.35);
          const dormBoost = s.hoveredId === 'toDorm' || s.nearbyId === 'toDorm' ? 1.32 : 1.0;

          ctx.save();
          // Layered outer violet & crimson glow rectangles (aligned with shifted 404 door at x=538..592)
          ctx.globalAlpha = Math.min(0.45, 0.14 * dormPulse * dormBoost);
          ctx.fillStyle = '#7c3aed';
          ctx.fillRect(524, 74, 82, 130);

          ctx.globalAlpha = Math.min(0.48, 0.18 * dormPulse * dormBoost);
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(529, 79, 72, 122);

          ctx.globalAlpha = Math.min(0.42, 0.15 * crimsonPulse * dormBoost);
          ctx.fillStyle = '#e11d48';
          ctx.fillRect(533, 84, 64, 114);

          // Eerie violet/crimson light spilling out onto the attic floor threshold
          ctx.globalAlpha = Math.min(0.55, 0.24 * dormPulse * dormBoost);
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(532, 195, 66, 7);
          ctx.globalAlpha = Math.min(0.6, 0.28 * crimsonPulse * dormBoost);
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(540, 197, 50, 4);

          // Crisp 1px pulsing neon rim around the obsidian doorframe
          ctx.globalAlpha = Math.min(0.92, (0.45 + 0.45 * dormPulse) * dormBoost);
          ctx.fillStyle = '#c084fc';
          ctx.fillRect(537, 91, 56, 1);
          ctx.fillRect(537, 91, 1, 106);
          ctx.fillRect(592, 91, 1, 106);
          // Pulsing crimson corner glyphs & keyhole pulse
          ctx.globalAlpha = Math.min(0.95, (0.45 + 0.5 * crimsonPulse) * dormBoost);
          ctx.fillStyle = '#fb7185';
          ctx.fillRect(537, 91, 3, 3);
          ctx.fillRect(590, 91, 3, 3);
          ctx.fillRect(549, 149, 4, 5);

          // Rising ghostly violet & crimson pixel embers around the 404 door
          for (let wi = 0; wi < 5; wi++) {
            const p = ((timeMs * 0.00032 + wi * 0.21) % 1);
            const wy = Math.round(196 - p * 116);
            const wx = Math.round(532 + ((wi * 15) % 62) + Math.sin(timeMs / 340 + wi * 1.9) * 3);
            ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
            ctx.fillStyle = wi % 2 === 0 ? '#e879f9' : '#fb7185';
            ctx.fillRect(wx, wy, wi % 3 === 0 ? 3 : 2, 2);
          }
          ctx.restore();
        } else if (s.room === 'living' && (s.hoveredId === 'mural' || s.nearbyId === 'mural')) {
          // Subtle golden pixel gallery highlight around the custom 16x16 mural frame (fx=548)
          const mPulse = 0.6 + 0.4 * Math.sin(timeMs / 260);
          ctx.save();
          ctx.globalAlpha = 0.22 * mPulse;
          ctx.fillStyle = '#fde047';
          ctx.fillRect(544, 34, 50, 50);
          ctx.globalAlpha = 0.85 * mPulse;
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(546, 36, 46, 1);
          ctx.fillRect(546, 81, 46, 1);
          ctx.fillRect(546, 36, 1, 46);
          ctx.fillRect(591, 36, 1, 46);
          ctx.restore();
        } else if (s.room === 'sunroom') {
          const teaRem = teaSteamUntilRef.current - now;
          if (teaRem > 0) {
            const teaElapsed = 4000 - teaRem;
            const env = teaRem < 800 ? teaRem / 800 : Math.min(1, teaElapsed / 220);
            ctx.save();
            // Warm floral tea aura on teapot & freshly poured golden-rose tea inside both cups
            ctx.globalAlpha = 0.16 * env;
            ctx.fillStyle = '#fde047';
            ctx.fillRect(298, 218, 36, 26);
            ctx.globalAlpha = 0.92 * env;
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(278, 232, 10, 4);
            ctx.fillStyle = '#fb7185';
            ctx.fillRect(346, 232, 10, 4);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(280, 232, 4, 1);
            ctx.fillRect(348, 232, 4, 1);
            ctx.fillStyle = '#f9a8d4';
            ctx.fillRect(285, 233, 2, 1);
            ctx.fillRect(353, 233, 2, 1);
            ctx.restore();
          }
        }

        // Draw sleeping head tucked into bed if resting in living room
        if (s.resting && s.room === 'living') {
          drawWorldCharacter(ctx, 575, 198, s.character, 'right', false, timeMs, true);
          const zFloat = (timeMs / 45) % 24;
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 14px monospace';
          ctx.fillText('Z', 588, Math.round(154 - zFloat));
          ctx.fillStyle = '#bae6fd';
          ctx.font = 'bold 11px monospace';
          ctx.fillText('z', 602, Math.round(142 - ((zFloat + 12) % 24)));
        }

        // Depth-sort character & roaming pet
        if (s.resting) {
          drawWorldPet(ctx, pt.x, pt.y, s.pet, pt.facing, pt.state, timeMs);
        } else if (pt.y < av.y) {
          drawWorldPet(ctx, pt.x, pt.y, s.pet, pt.facing, pt.state, timeMs);
          drawWorldCharacter(ctx, av.x, av.y, s.character, av.facing, av.moving, timeMs);
        } else {
          drawWorldCharacter(ctx, av.x, av.y, s.character, av.facing, av.moving, timeMs);
          drawWorldPet(ctx, pt.x, pt.y, s.pet, pt.facing, pt.state, timeMs);
        }

        // Floating red pixel heart when petting + autonomous cute speech/emote bubble!
        const perfNow = performance.now();
        const isPettingNow = now < s.petHeartUntil || perfNow < petHeartUntilRef.current;
        if (isPettingNow) {
          const fromState = now < s.petHeartUntil;
          const hProg = fromState
            ? 1 - (s.petHeartUntil - now) / 1400
            : 1 - (petHeartUntilRef.current - perfNow) / 2000;
          ctx.fillStyle = '#f43f5e';
          ctx.font = 'bold 14px monospace';
          ctx.fillText('♥', Math.round(pt.x - 5), Math.round(pt.y - 26 - hProg * 20));
        }
        const bubbleText = getActivePetBubbleText(
          {
            zone: s.room,
            skyMode: s.skyMode,
            petName: s.pet.name,
            resting: s.resting,
            musicOn: s.musicOn,
            pettingActive: isPettingNow,
          },
          timeMs
        );
        if (bubbleText) {
          drawPetSpeechBubble(ctx, pt.x, pt.y, bubbleText, timeMs, isPettingNow);
        }

        // Player pixel emote pill + rising pixel particles (640x360 world pass, captured by Polaroid snapshots!)
        if (activeEmoteRef.current) {
          if (timeMs >= activeEmoteRef.current.expiresAt) {
            activeEmoteRef.current = null;
          } else {
            const drawCharX = s.resting && s.room === 'living' ? 575 : av.x;
            const drawCharY = s.resting && s.room === 'living' ? 198 : av.y;
            drawPlayerEmote(ctx, drawCharX, drawCharY, activeEmoteRef.current, timeMs);
          }
        }

        // Rising pixel steam & floral tea petals above the sunroom tea table (4s animation)
        if (s.room === 'sunroom') {
          const teaRem = teaSteamUntilRef.current - now;
          if (teaRem > 0) {
            const teaElapsed = 4000 - teaRem;
            const env = teaRem < 800 ? teaRem / 800 : Math.min(1, teaElapsed / 220);
            const sources = [
              { x: 283, y: 229 },
              { x: 316, y: 220 },
              { x: 351, y: 229 },
            ];
            ctx.save();
            for (let si = 0; si < sources.length; si++) {
              const src = sources[si];
              for (let pi = 0; pi < 4; pi++) {
                const prog = ((teaElapsed * 0.00095 + pi * 0.25 + si * 0.11) % 1);
                const sx = Math.round(src.x + Math.sin(prog * Math.PI * 2.4 + si * 1.7 + pi) * 3.2);
                const sy = Math.round(src.y - prog * 26);
                const alpha = Math.sin(prog * Math.PI) * 0.88 * env;
                if (alpha <= 0.02) continue;
                ctx.globalAlpha = alpha;
                ctx.fillStyle = pi % 2 === 0 ? '#ffffff' : '#fef3c7';
                ctx.fillRect(sx - 1, sy, prog < 0.55 ? 3 : 2, 2);
                if (prog < 0.7) {
                  ctx.globalAlpha = alpha * 0.65;
                  ctx.fillRect(sx, sy - 2, 2, 1);
                }
              }
            }
            // Tiny drifting blossom petals around the tea break
            for (let bi = 0; bi < 4; bi++) {
              const bp = ((teaElapsed * 0.00055 + bi * 0.27) % 1);
              const bx = Math.round(272 + bi * 28 + Math.sin(bp * Math.PI * 2 + bi) * 5);
              const by = Math.round(226 - bp * 22);
              ctx.globalAlpha = Math.sin(bp * Math.PI) * 0.85 * env;
              ctx.fillStyle = bi % 2 === 0 ? '#f9a8d4' : '#fde047';
              ctx.fillRect(bx, by, 2, 2);
            }
            // Floating crisp pixel "+8 🍯" bonus toast on daily first tea break
            const toastRem = teaBonusToastUntilRef.current - now;
            if (toastRem > 0) {
              const tProg = 1 - toastRem / 2400;
              const tAlpha = toastRem < 500 ? toastRem / 500 : 1;
              const ty = Math.round(202 - tProg * 20);
              ctx.globalAlpha = tAlpha;
              ctx.fillStyle = '#451a03';
              ctx.fillRect(292, ty - 11, 48, 15);
              ctx.fillStyle = '#fef3c7';
              ctx.fillRect(293, ty - 10, 46, 13);
              ctx.fillStyle = '#92400e';
              ctx.font = 'bold 9px monospace';
              ctx.textAlign = 'center';
              ctx.fillText('+8 🍯', 316, ty);
            }
            ctx.restore();
          }
        }

        // Ambient night / sleep dim overlay
        if (s.resting || (s.skyMode === 'night' && !s.lampOn && !s.fireOn)) {
          ctx.save();
          ctx.fillStyle = s.resting ? 'rgba(12, 19, 40, 0.52)' : 'rgba(24, 22, 60, 0.30)';
          ctx.fillRect(0, 0, WORLD_W, WORLD_H);
          ctx.restore();
        }

        // Native 1280x720 HiDPI volumetric window rays, hearth embers, CRT scanlines & music notes!
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = false;
        renderIndoorHiResOverlay(ctx, {
          room: s.room,
          skyMode: s.skyMode,
          lampOn: s.lampOn,
          fireOn: s.fireOn,
          resting: s.resting,
          musicPlaying: s.musicOn,
          timeMs,
          theme: s.decor.wallFloor,
          season: s.season,
        });
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleFloorClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (resting) setResting(false);
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const loc = pt.matrixTransform(ctm.inverse());

    // Check if user clicked on the roaming pet!
    const petPos = petRef.current;
    if (Math.hypot(loc.x - petPos.x, loc.y - (petPos.y - 12)) < 26) {
      triggerHotspot('cat', false);
      return;
    }

    targetRef.current = {
      x: Math.max(44, Math.min(576, loc.x)),
      y: Math.max(216, Math.min(332, loc.y)),
    };
  };

  const handleTryChestCode = () => {
    if (chestCode.join('') === '365') {
      soundEngine.playSecretUnlock();
      setChestUnlocked(true);
      onMarkExplored('chest');
    } else {
      soundEngine.playLampSwitch(false);
      setChestShake(true);
      setTimeout(() => setChestShake(false), 400);
    }
  };

  const weatherName = skyMode === 'day' ? '晴朗午后' : skyMode === 'sunset' ? '温柔黄昏' : '星空雨夜';
  const roomTitle = room === 'living' ? '🛋️ 一楼客厅' : room === 'loft' ? '🎮 二楼阁楼' : '🌿 阳光花房';
  const visibleTags = currentBoxes.filter(
    (b) => showAllTags || hoveredId === b.id || nearbyId === b.id || b.id === 'toDorm' || b.id === 'toDungeon'
  );

  const hasMobileBadge = unclaimedAchievements > 0 || dailyFortuneReady;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#1a1410]">
      {/* Shared 16:9 stage: touch-pannable panorama on portrait phones, full-bleed cover on >= md */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:block md:overflow-hidden"
      >
        <div className="relative aspect-video h-full min-w-full shrink-0 md:absolute md:top-1/2 md:left-1/2 md:min-h-full md:min-w-full md:-translate-x-1/2 md:-translate-y-1/2">
        <canvas
          ref={canvasRef}
          width={HIRES_W}
          height={HIRES_H}
          className="pixel-art block h-full w-full"
          style={{ imageRendering: 'pixelated' }}
        />

        <svg viewBox="0 0 640 360" className="absolute inset-0 h-full w-full">
          {/* Floor click-to-walk & click-to-pet */}
          <rect x="0" y="192" width="640" height="168" fill="transparent" onClick={handleFloorClick} className="cursor-pointer" />

          {/* Furniture interactive hitboxes */}
          {currentBoxes.map((b) => (
            <rect
              key={b.id}
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              fill="transparent"
              stroke={hoveredId === b.id ? '#fef08a' : 'transparent'}
              strokeWidth="2"
              strokeDasharray="4 3"
              rx="3"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId(b.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => triggerHotspot(b.id)}
            />
          ))}

          {/* Floating In-World Wooden / Atmospheric Labels */}
          {!resting &&
            visibleTags.map((tag) => {
              const isNear = nearbyId === tag.id;
              const isHovered = hoveredId === tag.id;
              const baseLabel =
                tag.id === 'fireplace'
                  ? fireOn
                    ? '🔥 暖心壁炉'
                    : '🪵 点燃壁炉'
                  : tag.label;
              const text = isNear ? `${baseLabel} [E]` : baseLabel;
              const boxW = measureSvgLabelWidth(text);
              const clampedX = Math.max(boxW / 2 + 38, Math.min(602 - boxW / 2, tag.tx));
              const isDorm = tag.id === 'toDorm';

              if (isDorm) {
                const borderCol = isHovered || isNear ? '#f43f5e' : '#c084fc';
                return (
                  <g
                    key={tag.id}
                    className="anim-bob cursor-pointer"
                    onMouseEnter={() => setHoveredId(tag.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHotspot(tag.id);
                    }}
                  >
                    <rect
                      x={clampedX - boxW / 2 - 1}
                      y={tag.ty - 1}
                      width={boxW + 2}
                      height="22"
                      rx="4"
                      fill="#2e1065"
                      stroke={borderCol}
                      strokeWidth="1.4"
                    />
                    <rect
                      x={clampedX - boxW / 2 + 1.5}
                      y={tag.ty + 1.5}
                      width={boxW - 3}
                      height="17"
                      rx="2.5"
                      fill="#140624"
                    />
                    <rect
                      x={clampedX - boxW / 2 + 4}
                      y={tag.ty + 1.5}
                      width={boxW - 8}
                      height="1.5"
                      fill="#f43f5e"
                      opacity="0.85"
                    />
                    <polygon
                      points={`${clampedX - 4},${tag.ty + 21} ${clampedX + 4},${tag.ty + 21} ${clampedX},${tag.ty + 26}`}
                      fill={borderCol}
                    />
                    <text
                      x={clampedX}
                      y={tag.ty + 13.5}
                      textAnchor="middle"
                      fontSize="9.1"
                      fontWeight="bold"
                      fill="#fef08a"
                    >
                      {text}
                    </text>
                  </g>
                );
              }

              return (
                <g
                  key={tag.id}
                  className="anim-bob cursor-pointer"
                  onMouseEnter={() => setHoveredId(tag.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHotspot(tag.id);
                  }}
                >
                  <rect x={clampedX - boxW / 2} y={tag.ty} width={boxW} height="20" rx="3" fill="#593318" />
                  <rect x={clampedX - boxW / 2 + 2} y={tag.ty + 2} width={boxW - 4} height="16" rx="2" fill="#fef3c7" />
                  <polygon
                    points={`${clampedX - 4},${tag.ty + 20} ${clampedX + 4},${tag.ty + 20} ${clampedX},${tag.ty + 25}`}
                    fill="#593318"
                  />
                  <text
                    x={clampedX}
                    y={tag.ty + 13.5}
                    textAnchor="middle"
                    fontSize="9.2"
                    fontWeight="bold"
                    fill="#451a03"
                  >
                    {text}
                  </text>
                </g>
              );
            })}

          {/* Subtle ambient gallery tag under the Living Room 16×16 Pixel Mural */}
          {!resting &&
            room === 'living' &&
            !visibleTags.some((t) => t.id === 'mural') && (
              <g
                className="cursor-pointer opacity-90 hover:opacity-100"
                onMouseEnter={() => setHoveredId('mural')}
                onMouseLeave={() => setHoveredId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHotspot('mural');
                }}
              >
                <rect x="539" y="85" width="60" height="14" rx="3" fill="#593318" />
                <rect x="540.5" y="86.5" width="57" height="11" rx="2" fill="#fffbeb" />
                <text x="569" y="94.5" textAnchor="middle" fontSize="7.4" fontWeight="bold" fill="#78350f">
                  🎨 像素挂画
                </text>
              </g>
            )}

          {resting && (
            <g className="anim-bob cursor-pointer" onClick={() => triggerHotspot('bed', false)}>
              <rect x="524" y="100" width="96" height="22" rx="3" fill="#593318" />
              <rect x="526" y="102" width="92" height="18" rx="2" fill="#fde047" />
              <text x="572" y="114.5" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#451a03">
                ☀️ 点击起床
              </text>
            </g>
          )}
        </svg>
        </div>
      </div>

      {/* ========== MOBILE COMPACT TOP HUD (< 768px) ========== */}
      <div className="fixed top-[max(0.5rem,env(safe-area-inset-top))] right-2 left-2 z-20 flex flex-col gap-1.5 md:hidden">
        <div className="stardew-wood flex items-center justify-between gap-1 rounded-xl px-1.5 py-1.5 shadow-lg">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenMap();
              }}
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-800" />
              <span>地图</span>
            </button>

            {onOpenArcade && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenArcade();
                }}
                className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
              >
                <span>🕹️</span>
                <span>游艺</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveModal('desk');
              }}
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-indigo-800" />
              <span>笔记</span>
            </button>

            <button
              type="button"
              onClick={() => triggerHotspot('door', false)}
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <DoorOpen className="h-3.5 w-3.5 shrink-0 text-amber-900" />
              <span>出门</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setMobileMenuOpen((v) => !v);
            }}
            aria-label="展开更多小屋功能"
            aria-expanded={mobileMenuOpen}
            className="stardew-btn relative inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-black whitespace-nowrap"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span>更多</span>
            {hasMobileBadge && !mobileMenuOpen && (
              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#fffbeb] bg-rose-600 shadow animate-pulse" />
            )}
          </button>
        </div>

        <div className="pointer-events-none flex items-center justify-between gap-2 px-0.5">
          <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-[#8c5a2b]/80 bg-[#fdf2d0]/92 px-2 py-0.5 text-[11px] font-black text-[#451a03] shadow-sm backdrop-blur-xs">
            <span>{roomTitle}</span>
            <span className="opacity-35">|</span>
            <span>{getTownSeasonMeta(season).emoji}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowAllTags((v) => !v);
            }}
            className={`stardew-btn pointer-events-auto inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black ${
              showAllTags ? 'ring-2 ring-amber-700' : ''
            }`}
          >
            <Compass className="h-3 w-3" />
            <span>{showAllTags ? '隐藏提示' : '家具提示'}</span>
          </button>
        </div>
      </div>

      {/* ========== MOBILE "更多功能" DRAWER (< 768px) ========== */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 p-2.5 backdrop-blur-xs md:hidden"
          onClick={() => setMobileMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="更多小屋功能"
        >
          <div
            className="stardew-wood safe-pb flex max-h-[84dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                <span>🏡 更多小屋功能</span>
                <span className="rounded-md border border-[#b98344] bg-[#fff7dc] px-1.5 py-0.5 text-[11px] font-black text-[#7c3e0a]">
                  {roomTitle}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
                aria-label="关闭功能菜单"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    setActiveModal('bookshelf');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">📚</span>
                  <span>书架资料</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    onOpenDecorator();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🎨</span>
                  <span>小屋装修</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    onOpenStudio('character');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">✨</span>
                  <span>角色换装</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    if (onOpenTrophyHall) onOpenTrophyHall();
                    else setJournalOpen(true);
                  }}
                  className="stardew-btn relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🏆</span>
                  <span>成就殿堂</span>
                  {unclaimedAchievements > 0 && (
                    <span className="absolute top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] text-white">
                      {unclaimedAchievements}
                    </span>
                  )}
                </button>
                {onOpenDailyFortune && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenDailyFortune();
                    }}
                    className="stardew-btn relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🎋</span>
                    <span>每日签筒</span>
                    {dailyFortuneReady && (
                      <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playCatMeow();
                    if (onOpenPetCare) onOpenPetCare();
                    else onOpenStudio('pet');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🐾</span>
                  <span>萌宠小屋</span>
                </button>
                {onOpenTreasureHunt && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenTreasureHunt();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🗺️</span>
                    <span>星穹秘宝</span>
                  </button>
                )}
                {onOpenPassport && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenPassport();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🪪</span>
                    <span>居民护照</span>
                  </button>
                )}
                {onOpen3DViewer && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpen3DViewer('avatar');
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🧊</span>
                    <span>3D 展柜</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onCycleSky();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">{skyMode === 'day' ? '☀️' : skyMode === 'sunset' ? '🌇' : '🌧️'}</span>
                  <span>{weatherName}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSeason(cycleTownSeason());
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">{getTownSeasonMeta(season).emoji}</span>
                  <span>四季·{getTownSeasonMeta(season).shortLabel}</span>
                </button>
                {onTakePhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playSecretUnlock();
                      const snap = canvasRef.current ? canvasRef.current.toDataURL('image/png') : null;
                      onTakePhoto(snap, roomTitle);
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">📸</span>
                    <span>拍立得</span>
                  </button>
                )}
                {onOpenMusicBox && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenMusicBox();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🎹</span>
                    <span>八音盒</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    worldBgmEngine.unlock();
                    if (onOpenJukebox) {
                      soundEngine.playClick();
                      onOpenJukebox();
                    } else {
                      worldBgmEngine.toggleMute();
                    }
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">{musicOn ? '🎵' : '🔇'}</span>
                  <span>点唱机</span>
                </button>
                {onOpenDailyNews && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenDailyNews();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">📰</span>
                    <span>小镇日报</span>
                  </button>
                )}
                {onOpenGuestbook && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenGuestbook();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">📮</span>
                    <span>访客留言</span>
                  </button>
                )}
                {onOpenGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenGuide();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">📖</span>
                    <span>漫游指南</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    navigate('/admin');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🔑</span>
                  <span>屋主后台</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== DESKTOP TOP-LEFT STARDEW HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 left-3.5 z-20 hidden items-center gap-1 rounded-xl px-2 py-1.5 md:flex">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMap();
          }}
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
        >
          <MapIcon className="h-3.5 w-3.5 text-amber-800" />
          <span>地图</span>
        </button>

        {onOpenArcade && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenArcade();
            }}
            title="打开东东福瑞像素游艺厅（25款完整内置游戏）"
            className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
          >
            <span>🕹️</span>
            <span>游艺厅</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => triggerHotspot('door', false)}
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
        >
          <DoorOpen className="h-3.5 w-3.5" />
          <span>出门</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          title="显示或隐藏所有家具交互气泡"
          className={`stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black ${
            showAllTags ? 'ring-2 ring-amber-700' : ''
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          <span className="hidden 2xl:inline">{showAllTags ? '隐藏气泡' : '提示'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            if (onOpenTrophyHall) {
              onOpenTrophyHall();
            } else {
              setJournalOpen(true);
            }
          }}
          title="打开东东小镇全站成就殿堂（45项全球成就·领取蜜罐币赏金）"
          className="stardew-btn relative inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
        >
          <Trophy className="h-3.5 w-3.5 text-amber-700" />
          <span className="hidden sm:inline">成就</span>
          {unclaimedAchievements > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#fef08a] bg-rose-600 px-1 text-[9px] font-black text-white shadow">
              {unclaimedAchievements}
            </span>
          )}
        </button>

        {onOpenTreasureHunt && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenTreasureHunt();
            }}
            title="第二章多场景联动解谜：星穹秘宝四地藏宝图（+120🍯大奖）"
            className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
          >
            <span>🗺️</span>
            <span className="hidden 2xl:inline">秘宝</span>
          </button>
        )}

        {onOpenPassport && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenPassport();
            }}
            title={`冒险者护照（当前称号：${equippedTitleLabel || '绒谷初访者'}）· 6维雷达图 + 12款可装备称号`}
            className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
          >
            <span>🪪</span>
            <span className="hidden max-w-[104px] truncate 2xl:inline">{equippedTitleLabel || '护照'}</span>
          </button>
        )}

        <span className="hidden px-1 text-xs font-black whitespace-nowrap opacity-85 xl:inline">{roomTitle}</span>
      </div>

      {/* ========== DESKTOP TOP-RIGHT STARDEW HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 right-3.5 z-20 hidden items-center gap-1 rounded-xl px-2 py-1.5 md:flex">
        {onOpenDailyFortune && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenDailyFortune();
            }}
            title="每日像素签筒与幸运大转盘（免费签到领蜜罐币！）"
            className="stardew-btn relative flex h-8 w-8 items-center justify-center rounded-lg text-sm"
          >
            <span>🎋</span>
            {dailyFortuneReady && (
              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#fffbeb] bg-amber-500 shadow animate-pulse" />
            )}
          </button>
        )}

        {onOpen3DViewer && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpen3DViewer('avatar');
            }}
            title="打开 Three.js 3D 福瑞角色与扭蛋手办旋转展柜"
            className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black"
          >
            <span>🧊</span>
            <span className="hidden 2xl:inline">3D展柜</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenDecorator();
          }}
          title="装修小屋（6套全换形家具主题 / 调整单个家具）"
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black"
        >
          <Paintbrush className="h-3.5 w-3.5 text-rose-700" />
          <span className="hidden sm:inline">装修</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenStudio('character');
          }}
          title="换装捏人 / 图片转像素小人"
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-700" />
          <span className="hidden sm:inline">换装</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playCatMeow();
            if (onOpenPetCare) {
              onOpenPetCare();
            } else {
              onOpenStudio('pet');
            }
          }}
          title="萌宠亲密度养成与装扮小屋（喂零食/梳毛/换装）"
          className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg"
        >
          <PawPrint className="h-4 w-4 text-orange-700" />
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onCycleSky();
          }}
          title={`切换天气（当前：${weatherName}）`}
          className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg"
        >
          {skyMode === 'day' ? (
            <Sun className="h-4 w-4 text-amber-600" />
          ) : skyMode === 'sunset' ? (
            <Sunset className="h-4 w-4 text-orange-600" />
          ) : (
            <CloudRain className="h-4 w-4 text-indigo-700" />
          )}
        </button>

        {onTakePhoto && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playSecretUnlock();
              const snap = canvasRef.current ? canvasRef.current.toDataURL('image/png') : null;
              onTakePhoto(snap, roomTitle);
            }}
            title="像素拍立得留念相机（一键抓拍当前小屋画面 + 4款相框 + 小镇相册）"
            className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg text-sm"
          >
            📸
          </button>
        )}

        {onOpenMusicBox && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenMusicBox();
            }}
            title="打开东东像素八音盒作曲工坊（16步多轨编曲·钢琴/八音盒/古筝/8-bit）"
            className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg text-sm"
          >
            🎹
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            worldBgmEngine.unlock();
            if (onOpenJukebox) {
              soundEngine.playClick();
              onOpenJukebox();
            } else {
              worldBgmEngine.toggleMute();
            }
          }}
          title={`黑胶点唱机与调音台：${bgmStatus.title}（${bgmStatus.instruments} · ${bgmStatus.skyLabel}）`}
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black"
        >
          {musicOn ? <Music className="h-3.5 w-3.5 text-emerald-700" /> : <VolumeX className="h-3.5 w-3.5 opacity-70" />}
          <span className="hidden max-w-[92px] truncate 2xl:inline">
            {musicOn ? bgmStatus.title || '点唱机' : '静音'}
          </span>
        </button>

        {onOpenGuestbook && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenGuestbook();
            }}
            title="东东小屋·像素明信片访客留言板"
            className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg text-sm"
          >
            📮
          </button>
        )}

        {onOpenGuide && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenGuide();
            }}
            title="东东小镇·漫游百科指南与全站快捷导航"
            className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg text-sm"
          >
            📖
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            navigate('/admin');
          }}
          title="屋主后台"
          className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg"
        >
          <KeyRound className="h-4 w-4 text-amber-900" />
        </button>
      </div>

      {/* Concise Bottom-Left Indoor Hint Bar (>= 768px) */}
      {!dialogue && (
        <div className="pointer-events-none fixed bottom-3 left-4 z-20 hidden rounded-lg border border-[#593318]/60 bg-[#fdf2d0]/85 px-2.5 py-1 text-[11px] font-bold text-[#451a03] shadow-sm md:block">
          WASD / 点击散步 · 点击家具 / 挂画 / 阁楼404门 ·{' '}
          <span className="rounded bg-[#593318]/15 px-1 font-mono font-black">E</span> 互动 ·{' '}
          <span className="rounded bg-[#593318]/15 px-1 font-mono font-black">Ctrl+K</span> 快捷传送
        </div>
      )}

      {/* Mobile Bottom Room Switcher & Touch Hint (< 768px) */}
      {!dialogue && !resting && (
        <div className="fixed right-2.5 bottom-[max(0.6rem,env(safe-area-inset-bottom))] left-2.5 z-20 flex flex-col items-center gap-1.5 md:hidden">
          <div className="pointer-events-none rounded-full border border-[#593318]/50 bg-[#fdf2d0]/88 px-3 py-0.5 text-[10px] font-bold text-[#451a03] shadow-xs backdrop-blur-xs">
            点击家具互动 · 左右滑动探索房间
          </div>
          <div className="stardew-wood flex w-full max-w-sm items-center justify-between gap-1 rounded-xl px-1.5 py-1.5 shadow-lg">
            {([
              ['living', '🛋️ 客厅'],
              ['loft', '🎮 阁楼'],
              ['sunroom', '🌿 花房'],
            ] as [IndoorRoom, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onChangeZone(id);
                }}
                className={`min-h-[38px] flex-1 rounded-lg px-2 py-1 text-xs font-black whitespace-nowrap transition-all ${
                  room === id
                    ? 'border-2 border-[#593318] bg-[#fde08d] text-[#3d2210] shadow-xs'
                    : 'text-[#6b3e1f] hover:bg-[#fcecc9]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Desktop Bottom-Right Utility Strip (>= 768px) */}
      {!dialogue && !resting && (
        <div className="fixed right-4 bottom-3 z-20 hidden items-center gap-1.5 md:flex">
          <div className="relative">
            {emotePickerOpen && (
              <div className="stardew-wood absolute right-0 bottom-full mb-2 flex w-44 flex-col gap-1 rounded-xl p-1.5 shadow-xl">
                <div className="flex items-center justify-between px-1.5 py-0.5 text-[10px] font-black text-[#6b3e1f]">
                  <span>✨ 角色表情</span>
                  <span className="font-mono opacity-75">1-5</span>
                </div>
                {PLAYER_EMOTES.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => triggerPlayerEmote(em.id)}
                    className="flex items-center justify-between rounded-lg border border-transparent px-2 py-1 text-left text-xs font-black text-[#451a03] transition-colors hover:border-[#c89242] hover:bg-[#fff8e1]"
                  >
                    <span className="flex items-center gap-1.5">
                      <span>{em.emoji}</span>
                      <span>{em.label}</span>
                    </span>
                    <span className="rounded bg-[#593318]/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-[#6b3e1f]">
                      {em.key}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setEmotePickerOpen((v) => !v);
              }}
              title="角色像素表情动作（快捷键 1–5）"
              className={`stardew-btn inline-flex items-center justify-center rounded-xl border-2 border-[#c89242] bg-[#fdf2d0]/95 px-2.5 py-1.5 text-xs font-black text-[#4a260a] shadow-lg hover:bg-[#fff8e1] ${
                emotePickerOpen ? 'ring-2 ring-amber-500' : ''
              }`}
            >
              <span>😊</span>
            </button>
          </div>
          {onOpenDailyNews && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenDailyNews();
              }}
              title="打开《📰 东东小镇日报 · 今日精选》（今日主打游戏/学习精选/每日打卡清单）"
              className="stardew-btn inline-flex items-center gap-1 rounded-xl border-2 border-[#c89242] bg-[#fdf2d0]/95 px-2.5 py-1.5 text-xs font-black text-[#4a260a] shadow-lg hover:bg-[#fff8e1]"
            >
              <span>📰</span>
              <span className="hidden sm:inline">日报</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSeason(cycleTownSeason());
            }}
            title={`切换四季气候（当前：${getTownSeasonMeta(season).label} · ${getTownSeasonMeta(season).desc}）`}
            className="stardew-btn inline-flex items-center gap-1 rounded-xl border-2 border-sky-300/80 bg-[#14253b]/90 px-2.5 py-1.5 text-xs font-black text-sky-100 shadow-lg hover:bg-[#1e3758]"
          >
            <span>{getTownSeasonMeta(season).emoji}</span>
            <span className="hidden sm:inline">{getTownSeasonMeta(season).shortLabel}季</span>
          </button>
          <div className="stardew-wood flex items-center gap-1 rounded-xl px-2 py-1.5">
            {([
              ['living', '🛋️ 客厅'],
              ['loft', '🎮 阁楼'],
              ['sunroom', '🌿 花房'],
            ] as [IndoorRoom, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onChangeZone(id);
                }}
                className={`rounded-lg px-2 py-1 text-[11px] font-black transition-all ${
                  room === id
                    ? 'border-2 border-[#593318] bg-[#fde08d] text-[#3d2210]'
                    : 'text-[#6b3e1f] hover:bg-[#fcecc9]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Dialogue Box */}
      {dialogue && (
        <div
          onClick={() => setDialogue(null)}
          className="stardew-wood fixed right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 z-30 mx-auto max-w-2xl cursor-pointer rounded-2xl p-3.5 sm:right-4 sm:bottom-5 sm:left-4 sm:p-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#593318] bg-[#fff5d6] text-2xl">
              {dialogue.emoji}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-black text-[#8c4a18]">{dialogue.speaker}</div>
              <p className="mt-1 text-sm leading-relaxed font-bold">{dialogue.text}</p>
              {dialogue.actionLabel && dialogue.onAction && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dialogue.onAction?.();
                  }}
                  className="stardew-btn mt-2.5 inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-black"
                >
                  {dialogue.actionLabel}
                </button>
              )}
            </div>
            <span className="anim-bob self-end text-xs font-black text-[#8c4a18]">▼ 关闭</span>
          </div>
        </div>
      )}

      {/* Mystery Chest Puzzle Modal */}
      {chestModalOpen && (
        <div
          className="safe-pt safe-pb fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-4"
          onClick={() => setChestModalOpen(false)}
        >
          <div
            className={`stardew-wood max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl p-5 sm:p-6 ${chestShake ? 'translate-x-1' : ''}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-black">
                {chestUnlocked ? <Sparkles className="h-5 w-5 text-amber-600" /> : <Lock className="h-5 w-5 text-amber-800" />}
                <span>{chestUnlocked ? '神秘木箱已打开！' : '角落里的神秘木箱'}</span>
              </div>
              <button type="button" onClick={() => setChestModalOpen(false)} className="rounded-lg p-1 hover:bg-amber-900/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            {chestUnlocked ? (
              <div className="mt-4 rounded-xl border-2 border-[#593318] bg-[#fff8e1] p-4 text-center">
                <div className="text-4xl">🏆</div>
                <div className="mt-2 text-sm font-black text-amber-950">恭喜解开小屋的第一个像素谜题！</div>
                <p className="mt-1.5 text-xs font-semibold text-amber-900/85">
                  365 代表一年 365 天都欢迎你来东东的小世界串门～
                </p>
              </div>
            ) : (
              <>
                <p className="mt-2.5 text-xs font-bold text-[#6b3e1f]">
                  线索藏在客厅的<b>「壁炉」</b>、<b>「小宠物」</b>和<b>「布告栏」</b>里……
                </p>
                <div className="mt-4 flex items-center justify-center gap-3">
                  {chestCode.map((digit, idx) => (
                    <div key={idx} className="flex flex-col items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setChestCode((prev) => prev.map((v, i) => (i === idx ? String((Number(v) + 1) % 10) : v)));
                        }}
                        className="stardew-btn h-7 w-12 rounded-md text-xs font-black"
                      >
                        ▲
                      </button>
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg border-2 border-[#593318] bg-[#fff8e1] font-mono text-2xl font-black">
                        {digit}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setChestCode((prev) => prev.map((v, i) => (i === idx ? String((Number(v) + 9) % 10) : v)));
                        }}
                        className="stardew-btn h-7 w-12 rounded-md text-xs font-black"
                      >
                        ▼
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={handleTryChestCode} className="stardew-btn mt-5 w-full rounded-xl py-2.5 text-sm font-black">
                  尝试开锁
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Exploration Journal Modal */}
      {journalOpen && (
        <div
          className="safe-pt safe-pb fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-4"
          onClick={() => setJournalOpen(false)}
        >
          <div className="stardew-wood max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl p-4 sm:p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b-2 border-[#c89454] pb-3">
              <div className="flex items-center gap-2 text-base font-black">
                <Trophy className="h-5 w-5 text-amber-700" />
                <span>小屋探索图鉴 ({explored.length}/{EXPLORATION_GOALS.length})</span>
              </div>
              <button type="button" onClick={() => setJournalOpen(false)} className="rounded-lg p-1 hover:bg-amber-900/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3.5 space-y-2.5">
              {EXPLORATION_GOALS.map((g) => {
                const done = explored.includes(g.key);
                return (
                  <div
                    key={g.key}
                    className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 ${
                      done ? 'border-emerald-700/50 bg-emerald-50/90' : 'border-[#d4a66a] bg-[#fffaf0]'
                    }`}
                  >
                    <span className={`text-2xl ${done ? '' : 'grayscale opacity-60'}`}>{g.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs font-black text-[#3d2210]">
                        <span>{g.title}</span>
                        {done && <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] text-white">已发现</span>}
                      </div>
                      <p className="mt-0.5 text-[11px] font-medium text-[#754822]">{g.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <RoomModals
        active={activeModal}
        onClose={() => setActiveModal(null)}
        onOpenCSQuiz={onOpenCSQuiz}
        onOpenPomodoro={onOpenPomodoro}
      />
    </div>
  );
}
