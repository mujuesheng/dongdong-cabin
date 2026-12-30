import { useEffect, useMemo, useRef, useState, type FormEvent, type JSX } from 'react';
import {
  Check,
  Coins,
  Dices,
  Heart,
  KeyRound,
  Lock,
  Map as MapIcon,
  Search,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { DUNGEON_BIOMES, type BiomeBackdropStyle, type BiomeId } from '../lib/dungeonBiomes';
import type { EnemyKind } from '../lib/dungeonEnemies';
import {
  BIOME_ENEMY_CATALOG,
  TOTAL_BIOME_ENEMY_COUNT,
  type BiomeSignatureSkill,
} from '../lib/biomeEnemyCatalog';
import {
  FURRY_WEAPONS,
  RARITY_META,
  TOTAL_WEAPON_COUNT,
  type FurryClassId,
  type FurryWeaponDef,
  type FurryWeaponId,
  type WeaponBehavior,
  type WeaponRarity,
} from '../lib/furryWeapons';
import type { DungeonStage, DungeonSubFloor, EventKind } from '../lib/roguelikeDungeon';
import { EDITION } from '../lib/editionConfig';
import { IS_STATIC_MODE } from '../lib/api';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface AdminDebugModalProps {
  unlocked: boolean;
  currentStage: DungeonStage;
  currentSubFloor: DungeonSubFloor;
  currentBiomeId: BiomeId;
  onUnlockSuccess: () => void;
  onLockAdmin: () => void;
  onClose: () => void;
  onJumpToStage: (stage: DungeonStage, subFloor: DungeonSubFloor, biomeId?: BiomeId) => void;
  onGrantWeapon: (weaponId: FurryWeaponId) => void;
  onSpawnEnemies: (kind: EnemyKind, count: number, isElite: boolean, biomeSpecId?: string) => void;
  onClearEnemies: () => void;
  onAddGold: (amount: number) => void;
  onFullHealAndMaxSummon: () => void;
  onSpawnEventNpc: (kind: EventKind) => void;
}

type DebugTab = 'stage' | 'weapons' | 'enemies' | 'status';

const CLASS_FILTERS: { id: 'all' | FurryClassId; label: string }[] = [
  { id: 'all', label: '全部职业' },
  { id: 'warrior', label: '战士' },
  { id: 'ranger', label: '游侠' },
  { id: 'mage', label: '法师' },
  { id: 'summoner', label: '召唤师' },
  { id: 'student', label: '学生' },
];

const RARITY_FILTERS: { id: 'all' | WeaponRarity; label: string }[] = [
  { id: 'all', label: '全部品质' },
  { id: 'common', label: '普通' },
  { id: 'fine', label: '精致' },
  { id: 'epic', label: '史诗' },
  { id: 'legendary', label: '传奇' },
];

const CLASS_ICON: Record<FurryClassId, PixelUiIconName> = {
  warrior: 'sword',
  ranger: 'bow',
  mage: 'wand',
  summoner: 'paw',
  student: 'book',
};

const BIOME_ICON_MAP: Record<BiomeBackdropStyle, PixelUiIconName> = {
  forest: 'spring',
  temple: 'hall',
  snow: 'winter',
  fungal: 'sparkle',
  swamp: 'rain',
  candy: 'honey',
  sakura: 'spring',
  toybox: 'chest',
  castle: 'shield',
  crystal: 'star',
  school: 'books',
  office: 'notes',
  prison: 'lock',
  pyramid: 'sun',
  steampunk: 'settings',
  library: 'book',
  volcano: 'sunset',
  alien: 'cube3d',
  cyber: 'arcade',
  ocean: 'compass',
  astral: 'star',
  graveyard: 'skull',
  palace: 'crown',
  matrix: 'keyboard',
};

function resolveWeaponIcon(weapon: FurryWeaponDef): PixelUiIconName {
  if (weapon.rainbow) return 'sparkle';
  if (weapon.burn) return 'firework';
  if (weapon.chainJumps && weapon.chainJumps > 0) return 'star';
  switch (weapon.classId) {
    case 'warrior':
      return weapon.supportsPogo ? 'sword' : 'dungeon';
    case 'ranger':
      return 'bow';
    case 'mage':
      return 'wand';
    case 'summoner':
      return 'paw';
    case 'student':
      return 'book';
  }
}

const BEHAVIOR_LABELS: Partial<Record<WeaponBehavior, string>> = {
  meleeSlash: '近战斩击',
  meleeWave: '剑气波',
  meleeBounceCat: '弹跳猫刃',
  meleeZenith: '万刃剑雨',
  meleeSlam: '重击震荡',
  meleeFlurry: '疾风连斩',
  meleeLifesteal: '吸血斩',
  rangedSingle: '精准单发',
  rangedSpread: '散弹齐射',
  rangedPierce: '穿透射击',
  rangedRapid: '高速连射',
  rangedRail: '电磁贯通',
  rangedExplosive: '爆裂榴弹',
  rangedBounce: '弹射弹幕',
  rangedLaser: '棱镜激光',
  mageBolt: '奥术飞弹',
  mageBounce: '弹跳法球',
  mageFan: '扇形法术',
  mageMeteor: '星落流星',
  mageChain: '雷霆连锁',
  mageBlackHole: '引力黑洞',
  mageHoming: '追踪灵球',
  mageMultiLaser: '终焉多光束',
  summonMinion: '召唤灵兽',
  summonWhip: '召唤长鞭',
};

const ENEMY_OPTIONS: { kind: EnemyKind; icon: PixelUiIconName; name: string; desc: string }[] = [
  { kind: 'slime', icon: 'sparkle', name: '史莱姆', desc: '弹跳史莱姆' },
  { kind: 'crawler', icon: 'dungeon', name: '爬虫', desc: '装甲冲锋 / 吐毒' },
  { kind: 'goblin', icon: 'firework', name: '哥布林', desc: '投掷抛物线炸弹' },
  { kind: 'furryMerc', icon: 'sword', name: '狼刃雇佣兵', desc: '近战蓄力突刺斩' },
  { kind: 'furryCrossbow', icon: 'bow', name: '福瑞弩手', desc: '激光瞄准高速弩箭' },
  { kind: 'fungalSpore', icon: 'spring', name: '孢子飞蛾', desc: '浮空漂浮孢子球' },
  { kind: 'crystalGolem', icon: 'star', name: '紫晶傀儡', desc: '重型震地冲击波' },
  { kind: 'astralMage', icon: 'wand', name: '星穹法师', desc: '悬空三星爆发弹' },
  { kind: 'boarCharger', icon: 'warning', name: '狂暴野猪', desc: '蓄力刨蹄直线冲锋' },
  { kind: 'mantisAssassin', icon: 'sword', name: '暗影螳螂', desc: '闪现背刺+双爪斩' },
  { kind: 'shieldKnight', icon: 'shield', name: '重盾铁卫犬', desc: '正面格挡+盾冲震波' },
  { kind: 'yetiCrusher', icon: 'winter', name: '雪原巨熊', desc: '跳砸双震荡波+冰坠' },
  { kind: 'mimicBox', icon: 'chest', name: '伪装宝箱怪', desc: '张口扑咬+弹跳利齿' },
  { kind: 'sawDrone', icon: 'settings', name: '锯刃无人机', desc: '锁敌高速锯轮俯冲' },
  { kind: 'skeletonWarrior', icon: 'skull', name: '骸骨剑士', desc: '骨刃突刺+回旋骨镖' },
  { kind: 'candyBazooka', icon: 'honey', name: '糖果礼花炮', desc: '空中裂变6向子母弹' },
  { kind: 'chalkSniper', icon: 'notes', name: '粉笔狙击猫', desc: '红线瞄准3连弹跳粉笔' },
  { kind: 'mortarTurtle', icon: 'shield', name: '重炮龟炮手', desc: '3连高抛迫击炮弹' },
  { kind: 'flamethrowerImp', icon: 'firework', name: '喷火小恶魔', desc: '5连扇形火焰喷射' },
  { kind: 'laserTurret', icon: 'cube3d', name: '激光浮游炮', desc: '红线锁敌4连电磁束' },
  { kind: 'boomerangFox', icon: 'paw', name: '飞镖忍狐', desc: '灵巧跳跃+双回旋镖' },
  { kind: 'spiralWeaver', icon: 'wand', name: '织法星枭', desc: '旋转6向螺旋弹幕' },
  { kind: 'frostWisp', icon: 'winter', name: '极寒冰霜灵', desc: '8向菱形冰晶环爆发' },
  { kind: 'thunderHawk', icon: 'star', name: '雷鸣猎鹰', desc: '高空掠过垂直落雷' },
  { kind: 'acidPuffer', icon: 'rain', name: '剧毒河豚', desc: '膨胀示警+8向毒刺环' },
  { kind: 'necroAcolyte', icon: 'skull', name: '幽冥唤灵巫', desc: '闪现+慢速追踪灵骷' },
  { kind: 'magmaElemental', icon: 'sunset', name: '熔岩巨灵', desc: '三连震荡波+喷涌熔岩' },
  { kind: 'cyberHacker', icon: 'arcade', name: '赛博黑客猫', desc: '故障瞬移+双螺旋波束' },
  { kind: 'boss', icon: 'crown', name: '阶段首领', desc: '当前主题大 Boss' },
];

const SKILL_LABELS: Record<BiomeSignatureSkill, string> = {
  shockwaveSlam: '震荡波重砸',
  spiralNova: '旋转螺旋弹',
  homingSwarm: '追踪灵弹群',
  boomerangFan: '双回旋飞镖',
  clusterMortar: '空中裂变炮',
  laserCross: '十字激光束',
  sineStream: '蛇形波浪弹',
  ricochetShot: '墙壁弹射弹',
  dashBlink: '影步瞬闪斩',
  shieldCounter: '举盾反击扇',
  venomLob: '抛物线毒雨',
  frostNova: '六向冰晶环',
  flameBreath: '扇形烈焰喷',
  meteorDrop: '高空陨落弹',
  orbitRing: '八向环形幕',
  splitDeath: '亡语八向爆',
  leapQuake: '跃空震地波',
  sniperBurst: '锁敌三连狙',
  glitchWarp: '故障瞬移弹',
  twinVolley: '双波交错射',
};

const NPC_OPTIONS: {
  kind: EventKind;
  icon: PixelUiIconName;
  label: string;
  desc: string;
  accentClass: string;
}[] = [
  {
    kind: 'instructor',
    icon: 'paw',
    label: '召唤柯基教官',
    desc: '打开柯基教官金币天赋特训营',
    accentClass: 'border-[#8C5A14]/45 bg-[#FBF3E2] text-[#1F1B16] hover:border-[#8C5A14] hover:bg-[#F6E9CC]',
  },
  {
    kind: 'blacksmith',
    icon: 'sword',
    label: '召唤棕熊铁匠',
    desc: '棕熊铁匠打造/重铸强化武器',
    accentClass: 'border-[#B83B3B]/40 bg-[#FCEEEE] text-[#1F1B16] hover:border-[#B83B3B] hover:bg-[#F9E1E1]',
  },
  {
    kind: 'tavern',
    icon: 'honey',
    label: '召唤橘猫酒馆',
    desc: '橘猫店长饮品增益与休整补给',
    accentClass: 'border-[#8C5A14]/45 bg-[#FFFDF8] text-[#1F1B16] hover:border-[#8C5A14] hover:bg-[#FBF3E2]',
  },
  {
    kind: 'mercenary',
    icon: 'shield',
    label: '召唤雇佣兵',
    desc: '雇佣兽耳战友并肩作战',
    accentClass: 'border-[#1E6B52]/45 bg-[#EAF4EF] text-[#1F1B16] hover:border-[#1E6B52] hover:bg-[#DCEEDF]',
  },
  {
    kind: 'fountain',
    icon: 'sparkle',
    label: '许愿灵泉',
    desc: '回复生命 / 神秘祝福',
    accentClass: 'border-[#2C4E73]/40 bg-[#EDF3F9] text-[#1F1B16] hover:border-[#2C4E73] hover:bg-[#E0ECF6]',
  },
  {
    kind: 'gacha',
    icon: 'fortune',
    label: '幸运盲盒',
    desc: '扭蛋机抽取随机惊喜',
    accentClass: 'border-[#5B3A6E]/40 bg-[#F4EEF7] text-[#1F1B16] hover:border-[#5B3A6E] hover:bg-[#E9DFEF]',
  },
];

const PAPER_RARITY_STYLE: Record<
  WeaponRarity,
  { cardClass: string; badgeClass: string; dotHex: string }
> = {
  common: {
    cardClass: 'border-[#D8CEBC] bg-[#FFFDF8] hover:border-[#8C5A14]',
    badgeClass: 'border-[#C8BEA9] bg-[#F1EADC] text-[#5C5346]',
    dotHex: '#6B6052',
  },
  fine: {
    cardClass: 'border-[#1E6B52]/45 bg-[#FFFDF8] hover:border-[#1E6B52]',
    badgeClass: 'border-[#1E6B52]/40 bg-[#EAF4EF] text-[#1E6B52]',
    dotHex: '#1E6B52',
  },
  epic: {
    cardClass: 'border-[#5B3A6E]/45 bg-[#FFFDF8] hover:border-[#5B3A6E]',
    badgeClass: 'border-[#5B3A6E]/40 bg-[#F4EEF7] text-[#5B3A6E]',
    dotHex: '#5B3A6E',
  },
  legendary: {
    cardClass: 'border-[#8C5A14]/65 bg-[#FBF6EA] hover:border-[#8C5A14]',
    badgeClass: 'border-[#8C5A14]/55 bg-[#F6E6C4] text-[#7A4B0E]',
    dotHex: '#8C5A14',
  },
};

const STAGES: DungeonStage[] = [1, 2, 3];
const SUBFLOORS: DungeonSubFloor[] = [1, 2, 3, 4, 5];
const SPAWN_COUNTS = [1, 3, 5] as const;

export function AdminDebugModal({
  unlocked,
  currentStage,
  currentSubFloor,
  currentBiomeId,
  onUnlockSuccess,
  onLockAdmin,
  onClose,
  onJumpToStage,
  onGrantWeapon,
  onSpawnEnemies,
  onClearEnemies,
  onAddGold,
  onFullHealAndMaxSummon,
  onSpawnEventNpc,
}: AdminDebugModalProps): JSX.Element {
  // Password gate state
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const isMountedRef = useRef(true);
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const authLoadingRef = useRef(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const [customGoldInput, setCustomGoldInput] = useState('1000');
  const [townCoinsInput, setTownCoinsInput] = useState(() => String(getTownHoneyCoins()));

  // Console state
  const [activeTab, setActiveTab] = useState<DebugTab>('stage');
  const [selectedStage, setSelectedStage] = useState<DungeonStage>(currentStage);
  const [selectedSubFloor, setSelectedSubFloor] = useState<DungeonSubFloor>(currentSubFloor);
  const [classFilter, setClassFilter] = useState<'all' | FurryClassId>('all');
  const [rarityFilter, setRarityFilter] = useState<'all' | WeaponRarity>('all');
  const [weaponSearch, setWeaponSearch] = useState('');
  const [lastGrantedId, setLastGrantedId] = useState<string | null>(null);

  // Enemy spawner state
  const currentBiomeStyle: BiomeBackdropStyle =
    DUNGEON_BIOMES.find((b) => b.id === currentBiomeId)?.backdropStyle ?? 'forest';
  const [enemyBrowseMode, setEnemyBrowseMode] = useState<'biome480' | 'archetype'>('biome480');
  const [enemyBiomeFilter, setEnemyBiomeFilter] = useState<BiomeBackdropStyle>(currentBiomeStyle);
  const [selectedBiomeSpecId, setSelectedBiomeSpecId] = useState<string>(
    BIOME_ENEMY_CATALOG[currentBiomeStyle][0].id
  );
  const [selectedEnemy, setSelectedEnemy] = useState<EnemyKind>('slime');
  const [spawnCount, setSpawnCount] = useState<number>(3);
  const [isElite, setIsElite] = useState(false);

  // Toast feedback inside console header
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const grantTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  };

  useEffect(() => {
    setSelectedStage(currentStage);
    setSelectedSubFloor(currentSubFloor);
  }, [currentStage, currentSubFloor]);

  useEffect(() => {
    const nextStyle =
      DUNGEON_BIOMES.find((b) => b.id === currentBiomeId)?.backdropStyle ?? 'forest';
    setEnemyBiomeFilter(nextStyle);
    setSelectedBiomeSpecId(BIOME_ENEMY_CATALOG[nextStyle][0].id);
  }, [currentBiomeId]);

  useEffect(() => {
    backdropDownRef.current = false;
    if (!unlocked) {
      // Only auto-focus on desktop fine-pointer devices; on mobile/Android APK let the user tap the input smoothly without soft-keyboard resize bounce
      const isTouch =
        typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
      if (!isTouch) {
        passwordInputRef.current?.focus();
      }
    }
  }, [unlocked]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      backdropDownRef.current = false;
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (grantTimerRef.current) {
        window.clearTimeout(grantTimerRef.current);
        grantTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const syncTownCoins = () => {
      setTownCoinsInput(String(getTownHoneyCoins()));
    };
    const handleSaveSlotChanged = () => {
      backdropDownRef.current = false;
      setTownCoinsInput(String(getTownHoneyCoins()));
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (grantTimerRef.current !== null) {
        window.clearTimeout(grantTimerRef.current);
        grantTimerRef.current = null;
      }
      setToast(null);
      setLastGrantedId(null);
      setPassword('');
      setAuthError(null);
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('dongdong:coins-changed', syncTownCoins);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('dongdong:coins-changed', syncTownCoins);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if (!isElementTopmostDialog(dialogRootRef.current ?? modalRef.current)) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      soundEngine.playClick();
      onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);

  const handleClose = () => {
    soundEngine.playClick();
    onClose();
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const entered = password.trim();
    if (!entered || authLoadingRef.current || authLoading) return;
    authLoadingRef.current = true;
    setAuthLoading(true);
    setAuthError(null);
    const unlockNow = () => {
      if (!isMountedRef.current) return;
      soundEngine.playSecretUnlock();
      setPassword('');
      setAuthError(null);
      onUnlockSuccess();
    };
    if (IS_STATIC_MODE) {
      try {
        if (entered === 'admin123') {
          unlockNow();
        } else {
          soundEngine.playHurt();
          setAuthError('密码错误，请重试（离线版默认 admin123）');
          passwordInputRef.current?.select();
        }
      } finally {
        authLoadingRef.current = false;
        if (isMountedRef.current) {
          setAuthLoading(false);
        }
      }
      return;
    }
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password: entered }),
      });
      if (!isMountedRef.current) return;
      const contentType = res.headers.get('content-type') || '';
      const isJsonResponse = contentType.toLowerCase().includes('application/json');
      if (res.ok && isJsonResponse) {
        let payload: { authenticated?: boolean; ok?: boolean } | null = null;
        try {
          payload = (await res.json()) as { authenticated?: boolean; ok?: boolean } | null;
        } catch {
          payload = null;
        }
        if (payload && (payload.authenticated === true || payload.ok === true)) {
          unlockNow();
        } else {
          soundEngine.playHurt();
          setAuthError('管理员鉴权响应无效，请重试');
          passwordInputRef.current?.select();
        }
      } else if (res.status === 401 || res.status === 403) {
        soundEngine.playHurt();
        setAuthError('密码错误，请重试');
        passwordInputRef.current?.select();
      } else {
        let serverError = '无法验证管理员密码，请检查后端服务后重试';
        if (isJsonResponse) {
          try {
            const errBody = (await res.json()) as { error?: unknown } | null;
            if (errBody && typeof errBody.error === 'string' && errBody.error.trim()) {
              serverError = errBody.error.trim();
            }
          } catch {
            // Keep default message
          }
        }
        soundEngine.playHurt();
        setAuthError(serverError);
        passwordInputRef.current?.select();
      }
    } catch {
      if (!isMountedRef.current) return;
      soundEngine.playHurt();
      setAuthError('无法连接管理员鉴权服务，请检查网络或后端状态后重试');
      passwordInputRef.current?.select();
    } finally {
      authLoadingRef.current = false;
      if (isMountedRef.current) {
        setAuthLoading(false);
      }
    }
  };

  const filteredWeapons = useMemo(() => {
    const q = weaponSearch.trim().toLowerCase();
    return FURRY_WEAPONS.filter((w) => {
      if (classFilter !== 'all' && w.classId !== classFilter) return false;
      if (rarityFilter !== 'all' && w.rarity !== rarityFilter) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.enName.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q) ||
        w.desc.toLowerCase().includes(q)
      );
    });
  }, [classFilter, rarityFilter, weaponSearch]);

  const biomesByStage = useMemo(
    () =>
      STAGES.map((st) => ({
        stage: st,
        biomes: DUNGEON_BIOMES.filter((b) => b.stage === st),
      })),
    []
  );

  // Stop non-Escape keys inside inputs from leaking to game loop
  const stopInputKeyLeak = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') {
      e.stopPropagation();
    }
  };

  // ============================================================================
  // VIEW 1: Password Login Gate (unlocked === false)
  // ============================================================================
  if (!unlocked) {
    return (
      <div
        ref={dialogRootRef}
        role="dialog"
        aria-modal="true"
        aria-label="管理员验证"
        data-px-theme="cabin"
        className="safe-modal-pad fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#120d08]/72 sm:items-center"
        onMouseDown={(e) => {
          e.stopPropagation();
          backdropDownRef.current =
            e.button === 0 &&
            e.target === e.currentTarget &&
            modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        }}
        onClick={(e) => {
          e.stopPropagation();
          const shouldClose = backdropDownRef.current;
          backdropDownRef.current = false;
          if (
            shouldClose &&
            e.target === e.currentTarget &&
            modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
          ) {
            handleClose();
          }
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <div
          ref={modalRef}
          className="px-modal my-auto flex max-h-full w-full max-w-md flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head shrink-0 flex-nowrap px-4 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <KeyRound className="h-4 w-4 shrink-0 text-[#fbbf24]" />
              <h2 className="truncate text-sm font-black sm:text-base">管理员验证</h2>
            </div>
            <button
              type="button"
              title="关闭 (ESC)"
              aria-label="关闭管理员面板"
              onClick={handleClose}
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="editorial-surface min-h-0 flex-1 overflow-y-auto bg-[#F8F3E8] text-[#1F1B16]">
            <form onSubmit={handlePasswordSubmit} className="space-y-3 p-4 sm:space-y-4 sm:p-5">
              <div>
                <label
                  htmlFor="dungeon-admin-password"
                  className="mb-1.5 block text-xs font-semibold text-[#5C5346]"
                >
                  管理员密码
                </label>
                <input
                  id="dungeon-admin-password"
                  ref={passwordInputRef}
                  type="password"
                  inputMode="text"
                  enterKeyHint="done"
                  autoComplete="off"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (authError) setAuthError(null);
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onKeyDown={stopInputKeyLeak}
                  onKeyUp={stopInputKeyLeak}
                  placeholder="请输入管理员密码..."
                  className="w-full select-text border border-[#C8BEA9] bg-[#FFFDF8] px-3 py-2 text-sm font-medium text-[#1F1B16] placeholder-[#8C7F6D] outline-none transition focus:border-[#1E6B52]"
                />
              </div>

              {authError && (
                <div className="flex items-center gap-2 border border-[#B83B3B]/55 bg-[#FCEEEE] px-3 py-2 text-xs font-semibold text-[#B83B3B]">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[#B83B3B]" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="flex items-center gap-1.5 border border-[#DFD6C5] bg-[#F1EADC] px-3 py-2 text-[11px] text-[#5C5346]">
                <PixelUiIcon name="guide" size={13} />
                <span>
                  使用{EDITION.isPureGame ? '福瑞小镇' : '东东的小屋'}后台管理员密码（默认{' '}
                  <code className="border border-[#D8CEBC] bg-[#FFFDF8] px-1.5 py-0.5 font-mono font-semibold text-[#8C5A14]">
                    admin123
                  </code>
                  ）
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleClose}
                  className="cursor-pointer border border-[#C8BEA9] bg-[#FFFDF8] px-4 py-2 text-xs font-semibold text-[#5C5346] transition hover:border-[#8C5A14] hover:text-[#1F1B16]"
                >
                  取消 (ESC)
                </button>
                <button
                  type="submit"
                  disabled={authLoading || !password.trim()}
                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[#1E6B52] bg-[#1E6B52] px-5 py-2 text-xs font-semibold text-[#FAF6EE] transition hover:bg-[#175540] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {authLoading ? '验证中...' : '解锁管理员模式'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: Full 4-Tab Developer Console (unlocked === true)
  // ============================================================================
  return (
    <div
      ref={dialogRootRef}
      role="dialog"
      aria-modal="true"
      aria-label="管理员作弊台"
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#120d08]/72"
      onMouseDown={(e) => {
        e.stopPropagation();
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        e.stopPropagation();
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          handleClose();
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        ref={modalRef}
        className="px-modal flex h-full max-h-full w-full max-w-5xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Console Header (Warm Oak Frame) */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-4 py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-black tracking-wide sm:text-base">
              <PixelUiIcon name="admin" size={16} />
              <span>管理员作弊台</span>
            </h2>
            <span className="px-plate font-mono text-[11px] tabular-nums">
              {currentStage}-{currentSubFloor}
            </span>
            {toast && (
              <span className="px-plate text-[11px] text-emerald-200">
                <Check className="h-3 w-3" />
                {toast}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onLockAdmin();
              }}
              className="px-btn !px-2.5 !py-1 text-xs"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>锁定</span>
            </button>
            <button
              type="button"
              title="关闭 (ESC)"
              aria-label="关闭管理员面板"
              onClick={handleClose}
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Editorial Warm-Cream Paper Interior */}
        <div className="editorial-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-[#F8F3E8] text-[#1F1B16]">
          {/* 4-Tab Underline Navigation Bar */}
          <div
            role="tablist"
            aria-label="管理员作弊台分类"
            className="flex shrink-0 flex-wrap items-center gap-4 border-b border-[#DFD6C5] bg-[#F1EADC] px-4 sm:px-5"
          >
            {(
              [
                { id: 'stage', label: '地图与关卡', icon: MapIcon },
                { id: 'weapons', label: `全武器库 (${TOTAL_WEAPON_COUNT})`, icon: Swords },
                { id: 'enemies', label: '生成敌人', icon: Skull },
                { id: 'status', label: '状态与特殊NPC', icon: Zap },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-active={active ? 'true' : undefined}
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveTab(tab.id);
                  }}
                  className={`-mb-px inline-flex cursor-pointer items-center gap-1.5 border-b-2 py-2.5 text-xs transition-colors ${
                    active
                      ? 'border-[#1E6B52] font-semibold text-[#1E6B52]'
                      : 'border-transparent font-medium text-[#5C5346] hover:text-[#1F1B16]'
                  }`}
                >
                  <TabIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Body */}
          <div className="relative z-0 min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {/* ================================================================ */}
            {/* TAB 1: Map & Stage Jumper (All 24 Biomes)                        */}
            {/* ================================================================ */}
            {activeTab === 'stage' && (
              <div className="space-y-4">
                {/* Stage & SubFloor Selectors + Random Biome CTA */}
                <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D8CEBC] bg-[#FFFDF8] p-3.5">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#5C5346]">目标大层：</span>
                      {STAGES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setSelectedStage(st);
                          }}
                          className={`cursor-pointer border px-3 py-1 text-xs font-semibold transition ${
                            selectedStage === st
                              ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                              : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                          }`}
                        >
                          Stage {st}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#5C5346]">目标小层：</span>
                      {SUBFLOORS.map((sf) => (
                        <button
                          key={sf}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setSelectedSubFloor(sf);
                          }}
                          className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 font-mono text-xs font-semibold transition ${
                            selectedSubFloor === sf
                              ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                              : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                          }`}
                        >
                          <span>{selectedStage}-{sf}</span>
                          {sf === 5 && <PixelUiIcon name="crown" size={12} />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSecretUnlock();
                      onJumpToStage(selectedStage, selectedSubFloor);
                      showToast(`已随机跳转至 ${selectedStage}-${selectedSubFloor}`);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 border border-[#8C5A14] bg-[#8C5A14] px-3.5 py-1.5 text-xs font-semibold text-[#FAF6EE] transition hover:bg-[#70470E]"
                  >
                    <Dices className="h-3.5 w-3.5" />
                    <span>随机本层主题</span>
                  </button>
                </div>

                {/* All 24 Biomes Grouped by Stage 1 / 2 / 3 */}
                <div className="space-y-4">
                  {biomesByStage.map(({ stage, biomes }) => (
                    <div key={stage}>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#1F1B16]">
                          第 {stage} 大层主题池（{biomes.length} 种，点击立即传送到 {selectedStage}-
                          {selectedSubFloor}）
                        </span>
                        {stage === selectedStage && (
                          <span className="border border-[#1E6B52]/40 bg-[#EAF4EF] px-2 py-0.5 text-[11px] font-semibold text-[#1E6B52]">
                            当前选中大层
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {biomes.map((biome) => {
                          const isCurrent = biome.id === currentBiomeId;
                          return (
                            <button
                              key={biome.id}
                              type="button"
                              onClick={() => {
                                soundEngine.playSecretUnlock();
                                onJumpToStage(selectedStage, selectedSubFloor, biome.id);
                                showToast(`已跳转：${biome.name} (${selectedStage}-${selectedSubFloor})`);
                              }}
                              className={`group relative flex cursor-pointer flex-col border p-2.5 text-left transition ${
                                isCurrent
                                  ? 'border-[#1E6B52] bg-[#EAF4EF]'
                                  : biome.isSecret
                                    ? 'border-[#5B3A6E]/45 bg-[#F4EEF7] hover:border-[#5B3A6E]'
                                    : 'border-[#D8CEBC] bg-[#FFFDF8] hover:border-[#8C5A14] hover:bg-[#FBF6EA]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <PixelUiIcon name={BIOME_ICON_MAP[biome.backdropStyle]} size={18} />
                                <div className="flex items-center gap-1">
                                  <span className="border border-[#D8CEBC] bg-[#F1EADC] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#5C5346]">
                                    S{biome.stage}
                                  </span>
                                  {biome.isSecret && (
                                    <span className="inline-flex items-center gap-0.5 border border-[#5B3A6E]/40 bg-[#EAE0F0] px-1.5 py-0.5 text-[11px] font-semibold text-[#5B3A6E]">
                                      <PixelUiIcon name="sparkle" size={10} />
                                      <span>隐藏</span>
                                    </span>
                                  )}
                                  {isCurrent && (
                                    <span className="bg-[#1E6B52] px-1.5 py-0.5 text-[11px] font-semibold text-[#FAF6EE]">
                                      当前
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="mt-1.5 truncate text-xs font-semibold text-[#1F1B16]">
                                {biome.name}
                              </div>
                              <div className="truncate text-[11px] text-[#6B6052]">{biome.enName}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ================================================================ */}
            {/* TAB 2: Full Weapon Armory (117+)                                 */}
            {/* ================================================================ */}
            {activeTab === 'weapons' && (
              <div className="flex h-full min-h-0 flex-col gap-3">
                {/* Filter Bar */}
                <div className="flex shrink-0 flex-col gap-2.5 border border-[#D8CEBC] bg-[#FFFDF8] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Class Pills */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {CLASS_FILTERS.map((cf) => (
                        <button
                          key={cf.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setClassFilter(cf.id);
                          }}
                          className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold transition ${
                            classFilter === cf.id
                              ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                              : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                          }`}
                        >
                          {cf.label}
                        </button>
                      ))}
                    </div>

                    {/* Rarity Pills */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {RARITY_FILTERS.map((rf) => {
                        const active = rarityFilter === rf.id;
                        const dotHex = rf.id === 'all' ? '#8C5A14' : PAPER_RARITY_STYLE[rf.id].dotHex;
                        return (
                          <button
                            key={rf.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setRarityFilter(rf.id);
                            }}
                            className={`inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold transition ${
                              active
                                ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                                : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                            }`}
                          >
                            <span
                              className="h-2 w-2 shrink-0 border border-black/25"
                              style={{ backgroundColor: active ? '#FAF6EE' : dotHex }}
                            />
                            <span>{rf.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Search Input */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[200px] flex-1">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6052]" />
                      <input
                        type="text"
                        value={weaponSearch}
                        onChange={(e) => setWeaponSearch(e.target.value)}
                        onKeyDown={stopInputKeyLeak}
                        onKeyUp={stopInputKeyLeak}
                        aria-label="搜索武器"
                        placeholder="搜索中文名 / 英文名 / 效果关键词（如：长鞭、苍翠、苍穹、加特林...）"
                        className="w-full border border-[#C8BEA9] bg-[#F8F3E8] py-1.5 pr-8 pl-8 text-xs font-medium text-[#1F1B16] placeholder-[#8C7F6D] outline-none focus:border-[#1E6B52] focus:bg-[#FFFDF8]"
                      />
                      {weaponSearch && (
                        <button
                          type="button"
                          aria-label="清空搜索"
                          title="清空搜索"
                          onClick={() => setWeaponSearch('')}
                          className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[#6B6052] hover:text-[#1F1B16]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <span className="border border-[#D8CEBC] bg-[#F1EADC] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#5C5346] tabular-nums">
                      匹配 {filteredWeapons.length} / {TOTAL_WEAPON_COUNT} 把
                    </span>
                  </div>
                </div>

                {/* Scrollable Weapon Grid */}
                <div className="grid min-h-[120px] flex-1 content-start grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredWeapons.map((w) => {
                    const rm = RARITY_META[w.rarity];
                    const paperRar = PAPER_RARITY_STYLE[w.rarity];
                    const justGranted = lastGrantedId === w.id;
                    const behaviorLabel = BEHAVIOR_LABELS[w.behavior] ?? w.behavior;

                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playSecretUnlock();
                          onGrantWeapon(w.id);
                          setLastGrantedId(w.id);
                          showToast(`已发放武器：${w.name}`);
                          if (grantTimerRef.current) window.clearTimeout(grantTimerRef.current);
                          grantTimerRef.current = window.setTimeout(() => setLastGrantedId(null), 1200);
                        }}
                        className={`group flex cursor-pointer flex-col justify-between border p-2.5 text-left transition ${paperRar.cardClass} ${
                          justGranted ? 'ring-2 ring-[#1E6B52]' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#D8CEBC] bg-[#F1EADC]">
                              <PixelUiIcon name={resolveWeaponIcon(w)} size={18} />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-[#1F1B16]">{w.name}</div>
                              <div className="truncate text-[11px] text-[#6B6052]">{w.enName}</div>
                            </div>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-0.5 border px-1.5 py-0.5 text-[11px] font-semibold ${
                              justGranted
                                ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                                : paperRar.badgeClass
                            }`}
                          >
                            {justGranted ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>已发放</span>
                              </>
                            ) : (
                              rm.label
                            )}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium">
                          <span className="inline-flex items-center gap-1 border border-[#DFD6C5] bg-[#F8F3E8] px-1.5 py-0.5 text-[#8C5A14]">
                            <PixelUiIcon name={CLASS_ICON[w.classId]} size={12} />
                            <span>伤害 {w.damage}</span>
                          </span>
                          <span className="border border-[#DFD6C5] bg-[#F1EADC] px-1.5 py-0.5 text-[#2C4E73]">
                            {behaviorLabel}
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  {filteredWeapons.length === 0 && (
                    <div className="col-span-full border border-dashed border-[#C8BEA9] bg-[#FFFDF8] py-10 text-center text-xs font-medium text-[#6B6052]">
                      没有找到符合条件的武器，试试清空搜索或切换筛选条件
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ================================================================ */}
            {/* TAB 3: Enemy Spawner (480 Biome-Native Enemies + 29 Base Kinds)  */}
            {/* ================================================================ */}
            {activeTab === 'enemies' && (
              <div className="flex h-full min-h-0 flex-col gap-3">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setEnemyBrowseMode('biome480');
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold transition ${
                        enemyBrowseMode === 'biome480'
                          ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                          : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                      }`}
                    >
                      <PixelUiIcon name="map" size={13} />
                      <span>24 地图专属敌人 ({TOTAL_BIOME_ENEMY_COUNT} 种)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setEnemyBrowseMode('archetype');
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold transition ${
                        enemyBrowseMode === 'archetype'
                          ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                          : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                      }`}
                    >
                      <PixelUiIcon name="settings" size={13} />
                      <span>29 种基础原型 + 首领</span>
                    </button>
                  </div>
                  <span className="text-[11px] font-medium text-[#6B6052]">
                    每种地图拥有 20 种独立皮肤与技能模组的原生敌人
                  </span>
                </div>

                {enemyBrowseMode === 'biome480' ? (
                  <div className="flex min-h-0 flex-1 flex-col gap-3">
                    {/* 24-Biome Quick Picker */}
                    <div className="flex max-h-[34%] min-h-[64px] shrink-0 flex-wrap gap-1.5 overflow-y-auto border border-[#D8CEBC] bg-[#FFFDF8] p-2.5">
                      {DUNGEON_BIOMES.map((b) => {
                        const active = enemyBiomeFilter === b.backdropStyle;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setEnemyBiomeFilter(b.backdropStyle);
                              setSelectedBiomeSpecId(BIOME_ENEMY_CATALOG[b.backdropStyle][0].id);
                            }}
                            className={`inline-flex cursor-pointer items-center gap-1 border px-2 py-1 text-[11px] font-semibold transition ${
                              active
                                ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                                : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                            }`}
                          >
                            <PixelUiIcon name={BIOME_ICON_MAP[b.backdropStyle]} size={12} />
                            <span>{b.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* 20 Native Enemies of Selected Biome */}
                    <div className="grid min-h-[120px] flex-1 content-start grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
                      {BIOME_ENEMY_CATALOG[enemyBiomeFilter].map((spec) => {
                        const active = selectedBiomeSpecId === spec.id;
                        return (
                          <button
                            key={spec.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setSelectedBiomeSpecId(spec.id);
                            }}
                            className={`flex cursor-pointer flex-col justify-between border p-2.5 text-left transition ${
                              active
                                ? 'border-[#8C5A14] bg-[#FBF3E2]'
                                : 'border-[#D8CEBC] bg-[#FFFDF8] hover:border-[#8C5A14]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-3 w-3 shrink-0 border border-[#1F1B16]/40"
                                style={{ backgroundColor: spec.skin.primary }}
                              />
                              <span className="truncate text-xs font-semibold text-[#1F1B16]">{spec.name}</span>
                            </div>
                            <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] font-medium">
                              <span className="inline-flex min-w-0 items-center gap-1 truncate border border-[#DFD6C5] bg-[#F1EADC] px-1.5 py-0.5 text-[#8C5A14]">
                                <Zap className="h-3 w-3 shrink-0 text-[#8C5A14]" />
                                <span className="truncate">{SKILL_LABELS[spec.combat.skill]}</span>
                              </span>
                              <span className="shrink-0 font-mono text-[#6B6052]">
                                ×{spec.combat.hpMult.toFixed(2)}HP
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <div className="mb-2 shrink-0 text-xs font-semibold text-[#5C5346]">选择基础原型或 Boss：</div>
                    <div className="grid min-h-[120px] flex-1 content-start grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                      {ENEMY_OPTIONS.map((opt) => {
                        const active = selectedEnemy === opt.kind;
                        const isBossOpt = opt.kind === 'boss';
                        return (
                          <button
                            key={opt.kind}
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setSelectedEnemy(opt.kind);
                            }}
                            className={`flex cursor-pointer items-center gap-3 border p-2.5 text-left transition ${
                              active
                                ? isBossOpt
                                  ? 'border-[#B83B3B] bg-[#FCEEEE]'
                                  : 'border-[#8C5A14] bg-[#FBF3E2]'
                                : 'border-[#D8CEBC] bg-[#FFFDF8] hover:border-[#8C5A14]'
                            }`}
                          >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#D8CEBC] bg-[#F1EADC]">
                              <PixelUiIcon name={opt.icon} size={20} />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-[#1F1B16]">{opt.name}</div>
                              <div className="truncate text-[11px] text-[#6B6052]">{opt.desc}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Quantity + Elite Toggle */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border border-[#D8CEBC] bg-[#FFFDF8] p-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#5C5346]">生成数量：</span>
                    {SPAWN_COUNTS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSpawnCount(cnt);
                        }}
                        className={`cursor-pointer border px-3.5 py-1 font-mono text-xs font-semibold transition ${
                          spawnCount === cnt
                            ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                            : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                        }`}
                      >
                        × {cnt}
                      </button>
                    ))}
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 border border-[#8C5A14]/45 bg-[#FBF3E2] px-3 py-1.5 select-none">
                    <input
                      type="checkbox"
                      checked={isElite}
                      onChange={(e) => {
                        soundEngine.playClick();
                        setIsElite(e.target.checked);
                      }}
                      className="h-4 w-4 accent-[#8C5A14]"
                    />
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C5A14]">
                      <PixelUiIcon name="firework" size={13} />
                      <span>精英强化（高血量/紫橙光环）</span>
                    </span>
                  </label>
                </div>

                {/* Action Buttons */}
                <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSecretUnlock();
                      if (enemyBrowseMode === 'biome480') {
                        const spec =
                          BIOME_ENEMY_CATALOG[enemyBiomeFilter].find((s) => s.id === selectedBiomeSpecId) ??
                          BIOME_ENEMY_CATALOG[enemyBiomeFilter][0];
                        onSpawnEnemies(spec.archetype, spawnCount, isElite, spec.id);
                        showToast(`已生成 ${spawnCount} 只${isElite ? '精英' : ''}「${spec.name}」`);
                      } else {
                        onSpawnEnemies(selectedEnemy, spawnCount, isElite);
                        const meta = ENEMY_OPTIONS.find((e) => e.kind === selectedEnemy);
                        showToast(
                          `已生成 ${spawnCount} 只${isElite ? '精英' : ''}${meta?.name ?? selectedEnemy}`
                        );
                      }
                    }}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 border border-[#8C5A14] bg-[#8C5A14] px-5 py-2.5 text-sm font-semibold text-[#FAF6EE] transition hover:bg-[#70470E]"
                  >
                    <Zap className="h-4 w-4" />
                    <span>在前方生成敌人</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDash();
                      onClearEnemies();
                      showToast('已清空当前房间所有敌人');
                    }}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 border border-[#B83B3B] bg-[#FCEEEE] px-5 py-2.5 text-sm font-semibold text-[#B83B3B] transition hover:bg-[#B83B3B] hover:text-[#FAF6EE]"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>一键清空当前房敌人</span>
                  </button>
                </div>
              </div>
            )}

            {/* ================================================================ */}
            {/* TAB 4: Status Cheats & Event NPC Spawner                         */}
            {/* ================================================================ */}
            {activeTab === 'status' && (
              <div className="space-y-4">
                {/* Quick Player Buffs + Arbitrary Gold & Town Honey Coin Editors */}
                <div className="space-y-3">
                  <div className="space-y-2.5 border border-[#D8CEBC] bg-[#FFFDF8] p-3.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8C5A14]">
                      <PixelUiIcon name="coin" size={14} />
                      <span>地牢局内金币自由调整：</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        value={customGoldInput}
                        onChange={(e) => setCustomGoldInput(e.target.value)}
                        onKeyDown={stopInputKeyLeak}
                        onKeyUp={stopInputKeyLeak}
                        aria-label="地牢局内金币增减数量"
                        className="w-32 select-text border border-[#C8BEA9] bg-[#F8F3E8] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#1F1B16] outline-none focus:border-[#1E6B52] focus:bg-[#FFFDF8]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = Number(customGoldInput);
                          if (!Number.isFinite(parsed)) return;
                          const amt = Math.max(-999_999, Math.min(999_999, Math.trunc(parsed)));
                          if (amt === 0) return;
                          soundEngine.playSecretUnlock();
                          onAddGold(amt);
                          showToast(`地牢金币 ${amt >= 0 ? '+' : ''}${amt}`);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 border border-[#8C5A14] bg-[#8C5A14] px-3 py-1.5 text-xs font-semibold text-[#FAF6EE] transition hover:bg-[#70470E]"
                      >
                        <Coins className="h-3.5 w-3.5" />
                        <span>增减指定金币</span>
                      </button>
                      {[500, 2000, 99999].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            soundEngine.playSecretUnlock();
                            onAddGold(amt);
                            showToast(`已获得 +${amt} 地牢金币`);
                          }}
                          className="cursor-pointer border border-[#D8CEBC] bg-[#F8F3E8] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#1F1B16] transition hover:border-[#8C5A14] hover:bg-[#FBF3E2]"
                        >
                          +{amt}G
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5 border border-[#D8CEBC] bg-[#FFFDF8] p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#8C5A14]">
                      <span className="inline-flex items-center gap-1.5">
                        <PixelUiIcon name="honey" size={14} />
                        <span>全站通用蜜罐币直接设定：</span>
                      </span>
                      <span className="border border-[#D8CEBC] bg-[#F1EADC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#5C5346] tabular-nums">
                        当前 {getTownHoneyCoins().toLocaleString()}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={999999999}
                        value={townCoinsInput}
                        onChange={(e) => setTownCoinsInput(e.target.value)}
                        onKeyDown={stopInputKeyLeak}
                        onKeyUp={stopInputKeyLeak}
                        aria-label="全站通用蜜罐币设定数量"
                        className="w-36 select-text border border-[#C8BEA9] bg-[#F8F3E8] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#1F1B16] outline-none focus:border-[#1E6B52] focus:bg-[#FFFDF8]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = Number(townCoinsInput);
                          const desired = Number.isFinite(parsed)
                            ? Math.max(0, Math.min(999_999_999, Math.trunc(parsed)))
                            : 0;
                          const prev = getTownHoneyCoins();
                          const res = tryAddTownHoneyCoins(desired - prev, {
                            skipArcadeMultiplier: true,
                          });
                          const actual = getTownHoneyCoins();
                          setTownCoinsInput(String(actual));
                          if (!res.ok || actual !== desired) {
                            soundEngine.playHurt();
                            showToast('写入蜜罐币失败，本地存储空间不足或受限');
                            return;
                          }
                          soundEngine.playSecretUnlock();
                          showToast(`通用蜜罐币已设为 ${res.coins.toLocaleString()}`);
                        }}
                        className="cursor-pointer border border-[#8C5A14] bg-[#8C5A14] px-3 py-1.5 text-xs font-semibold text-[#FAF6EE] transition hover:bg-[#70470E]"
                      >
                        立即设定蜜罐币
                      </button>
                      {[9999, 99999, 999999].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => {
                            const prev = getTownHoneyCoins();
                            const res = tryAddTownHoneyCoins(val - prev, {
                              skipArcadeMultiplier: true,
                            });
                            const actual = getTownHoneyCoins();
                            setTownCoinsInput(String(actual));
                            if (!res.ok || actual !== val) {
                              soundEngine.playHurt();
                              showToast('写入蜜罐币失败，本地存储空间不足或受限');
                              return;
                            }
                            soundEngine.playSecretUnlock();
                            showToast(`通用蜜罐币已设为 ${res.coins.toLocaleString()}`);
                          }}
                          className="cursor-pointer border border-[#D8CEBC] bg-[#F8F3E8] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#1F1B16] transition hover:border-[#8C5A14] hover:bg-[#FBF3E2]"
                        >
                          设 {val.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playHeal();
                      onFullHealAndMaxSummon();
                      showToast('已满血满魂 + 解锁 10 召唤栏位');
                    }}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 border border-[#1E6B52] bg-[#1E6B52] py-2.5 text-xs font-semibold text-[#FAF6EE] transition hover:bg-[#175540]"
                  >
                    <Heart className="h-4 w-4" />
                    <span>满血满魂 + 10 召唤栏位</span>
                  </button>
                </div>

                {/* Event NPC Spawner */}
                <div>
                  <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-[#5C5346]">
                    <Sparkles className="h-3.5 w-3.5 text-[#8C5A14]" />
                    <span>在玩家身旁召唤 / 切换当前房特殊 NPC（可直接按 E 交互）：</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {NPC_OPTIONS.map((npc) => (
                      <button
                        key={npc.kind}
                        type="button"
                        onClick={() => {
                          soundEngine.playSecretUnlock();
                          onSpawnEventNpc(npc.kind);
                          showToast(`已在身旁召唤：${npc.label}`);
                        }}
                        className={`flex cursor-pointer items-center gap-3 border p-3 text-left transition ${npc.accentClass}`}
                      >
                        <PixelUiIcon name={npc.icon} size={22} />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{npc.label}</div>
                          <div className="truncate text-[11px] text-[#5C5346]">{npc.desc}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[#c7b79c] bg-[#e9dfca] px-4 py-2 text-[11px] text-[#5C5346] shadow-[0_-2px_0_rgba(42,23,11,0.08)] sm:px-5">
            <span className="inline-flex items-center gap-1.5">
              <PixelUiIcon name="settings" size={13} />
              <span>管理员调试操作实时生效，按 ESC 随时返回地牢测试</span>
            </span>
            <button
              type="button"
              onClick={handleClose}
              className="cursor-pointer border border-[#C8BEA9] bg-[#FFFDF8] px-3.5 py-1 text-xs font-semibold text-[#1F1B16] transition hover:border-[#8C5A14]"
            >
              关闭 (ESC)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
