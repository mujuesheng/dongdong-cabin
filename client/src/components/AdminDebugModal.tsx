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
import { soundEngine } from '../lib/sound';
import { getTownHoneyCoins, setTownHoneyCoins } from '../lib/townEconomy';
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
    accentClass: 'border-amber-400/60 bg-amber-950/50 hover:border-amber-300 text-amber-100',
  },
  {
    kind: 'blacksmith',
    icon: 'sword',
    label: '召唤棕熊铁匠',
    desc: '棕熊铁匠打造/重铸强化武器',
    accentClass: 'border-orange-400/60 bg-orange-950/50 hover:border-orange-300 text-orange-100',
  },
  {
    kind: 'tavern',
    icon: 'honey',
    label: '召唤橘猫酒馆',
    desc: '橘猫店长饮品增益与休整补给',
    accentClass: 'border-yellow-400/60 bg-yellow-950/50 hover:border-yellow-300 text-yellow-100',
  },
  {
    kind: 'mercenary',
    icon: 'shield',
    label: '召唤雇佣兵',
    desc: '雇佣兽耳战友并肩作战',
    accentClass: 'border-emerald-400/60 bg-emerald-950/50 hover:border-emerald-300 text-emerald-100',
  },
  {
    kind: 'fountain',
    icon: 'sparkle',
    label: '许愿灵泉',
    desc: '回复生命 / 神秘祝福',
    accentClass: 'border-sky-400/60 bg-sky-950/50 hover:border-sky-300 text-sky-100',
  },
  {
    kind: 'gacha',
    icon: 'fortune',
    label: '幸运盲盒',
    desc: '扭蛋机抽取随机惊喜',
    accentClass: 'border-fuchsia-400/60 bg-fuchsia-950/50 hover:border-fuchsia-300 text-fuchsia-100',
  },
];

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
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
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
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Escape') return;
      if (e.isComposing || e.keyCode === 229) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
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
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (grantTimerRef.current) window.clearTimeout(grantTimerRef.current);
    };
  }, [onClose]);

  const handleClose = () => {
    soundEngine.playClick();
    onClose();
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const entered = password.trim();
    if (!entered || authLoading) return;
    setAuthLoading(true);
    setAuthError(null);
    const unlockNow = () => {
      soundEngine.playSecretUnlock();
      setPassword('');
      setAuthError(null);
      onUnlockSuccess();
    };
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password: entered }),
      });
      if (res.ok) {
        unlockNow();
      } else if (res.status === 404 || res.status === 405 || res.status >= 500) {
        // Pure-static GitHub Pages / Offline Android APK fallback
        if (entered === 'admin123') {
          unlockNow();
        } else {
          soundEngine.playHurt();
          setAuthError('密码错误，请重试（离线版默认 admin123）');
        }
      } else {
        soundEngine.playHurt();
        setAuthError('密码错误，请重试');
        passwordInputRef.current?.select();
      }
    } catch {
      // Offline APK / static site without Express backend: validate against default admin password
      if (entered === 'admin123') {
        unlockNow();
      } else {
        soundEngine.playHurt();
        setAuthError('密码错误，请重试（离线版默认 admin123）');
      }
    } finally {
      setAuthLoading(false);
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
        role="dialog"
        aria-modal="true"
        aria-label="管理员验证"
        data-px-theme="dungeon"
        className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-3 pt-4 sm:items-center sm:p-4"
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <div
          ref={modalRef}
          className="px-modal my-auto max-h-full w-full max-w-md"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#fbbf24]" />
              <h2 className="text-sm font-black sm:text-base">管理员验证</h2>
            </div>
            <button
              type="button"
              title="关闭 (ESC)"
              onClick={handleClose}
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handlePasswordSubmit} className="space-y-3 p-4 sm:space-y-4 sm:p-5">
            <div>
              <label
                htmlFor="dungeon-admin-password"
                className="mb-1.5 block text-xs font-bold text-slate-300"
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
                className="w-full select-text rounded-xl border-2 border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm font-bold text-white placeholder-slate-500 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>

            {authError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/60 bg-rose-950/60 px-3 py-2 text-xs font-bold text-rose-200">
                <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{authError}</span>
              </div>
            )}

            <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-[11px] text-slate-400">
              <PixelUiIcon name="guide" size={13} />
              <span>
                使用{EDITION.isPureGame ? '福瑞小镇' : '东东的小屋'}后台管理员密码（默认{' '}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-amber-300">
                  admin123
                </code>
                ）
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-300 transition hover:border-slate-500 hover:text-white"
              >
                取消 (ESC)
              </button>
              <button
                type="submit"
                disabled={authLoading || !password.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-indigo-300/80 bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-5 py-2 text-xs font-black text-white shadow-[0_0_20px_rgba(99,102,241,0.4)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {authLoading ? '验证中...' : '解锁管理员模式'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: Full 4-Tab Developer Console (unlocked === true)
  // ============================================================================
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="管理员作弊台"
      data-px-theme="dungeon"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2.5 sm:p-4"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        ref={modalRef}
        className="px-modal flex h-full max-h-full w-full max-w-5xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Console Header */}
        <div className="px-modal-head shrink-0 flex-wrap gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-black tracking-wide sm:text-base">
              <PixelUiIcon name="admin" size={16} />
              <span>管理员作弊台</span>
            </h2>
            <span className="px-plate font-mono text-[11px]">
              {currentStage}-{currentSubFloor}
            </span>
            {toast && (
              <span className="px-plate text-[11px] text-emerald-300">
                <Check className="h-3 w-3" />
                {toast}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onLockAdmin();
              }}
              className="px-btn"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>锁定</span>
            </button>
            <button
              type="button"
              title="关闭 (ESC)"
              onClick={handleClose}
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 4-Tab Bar */}
        <div className="flex shrink-0 flex-wrap gap-1.5 border-b border-slate-800 bg-slate-900/80 px-5 py-2.5">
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
                onClick={() => {
                  soundEngine.playClick();
                  setActiveTab(tab.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-black transition ${
                  active
                    ? 'border-amber-300/80 bg-amber-500/20 text-amber-200 shadow-[0_0_16px_rgba(250,204,21,0.2)]'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-600 hover:text-slate-100'
                }`}
              >
                <TabIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {/* ================================================================ */}
          {/* TAB 1: Map & Stage Jumper (All 24 Biomes)                        */}
          {/* ================================================================ */}
          {activeTab === 'stage' && (
            <div className="space-y-4">
              {/* Stage & SubFloor Selectors + Random Biome CTA */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-slate-400">目标大层：</span>
                    {STAGES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedStage(st);
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-black transition ${
                          selectedStage === st
                            ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                            : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        Stage {st}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-slate-400">目标小层：</span>
                    {SUBFLOORS.map((sf) => (
                      <button
                        key={sf}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedSubFloor(sf);
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-black transition ${
                          selectedSubFloor === sf
                            ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                            : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500 hover:text-white'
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
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-indigo-400/80 bg-indigo-600/30 px-4 py-2 text-xs font-black text-indigo-100 transition hover:bg-indigo-500/40"
                >
                  <Dices className="h-4 w-4" />
                  <span>随机本层主题</span>
                </button>
              </div>

              {/* All 24 Biomes Grouped by Stage 1 / 2 / 3 */}
              <div className="space-y-4">
                {biomesByStage.map(({ stage, biomes }) => (
                  <div key={stage}>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-black text-slate-300">
                        第 {stage} 大层主题池（{biomes.length} 种，点击立即传送到 {selectedStage}-
                        {selectedSubFloor}）
                      </span>
                      {stage === selectedStage && (
                        <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-black text-sky-300">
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
                              className={`group relative flex flex-col rounded-xl border-2 p-2.5 text-left transition ${
                                isCurrent
                                  ? 'border-sky-400 bg-sky-950/60 shadow-[0_0_18px_rgba(56,189,248,0.28)]'
                                  : biome.isSecret
                                    ? 'border-fuchsia-500/60 bg-fuchsia-950/35 hover:border-fuchsia-300 hover:bg-fuchsia-950/55'
                                    : 'border-slate-800 bg-slate-900/75 hover:border-amber-400/70 hover:bg-slate-900'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <PixelUiIcon name={BIOME_ICON_MAP[biome.backdropStyle]} size={18} />
                                <div className="flex items-center gap-1">
                                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] font-black text-slate-300">
                                    S{biome.stage}
                                  </span>
                                  {biome.isSecret && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-fuchsia-500/30 px-1.5 py-0.5 text-[9px] font-black text-fuchsia-200">
                                      <PixelUiIcon name="sparkle" size={10} />
                                      <span>隐藏</span>
                                    </span>
                                  )}
                                {isCurrent && (
                                  <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                                    当前
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="mt-1.5 truncate text-xs font-black text-white">
                              {biome.name}
                            </div>
                            <div className="truncate text-[10px] text-slate-400">{biome.enName}</div>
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
              <div className="flex shrink-0 flex-col gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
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
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                          classFilter === cf.id
                            ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                            : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500 hover:text-white'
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
                      const hex = rf.id === 'all' ? '#fbbf24' : RARITY_META[rf.id].hex;
                      return (
                        <button
                          key={rf.id}
                          type="button"
                          style={
                            active
                              ? { borderColor: hex, backgroundColor: `${hex}28`, color: '#ffffff' }
                              : undefined
                          }
                          onClick={() => {
                            soundEngine.playClick();
                            setRarityFilter(rf.id);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                            active
                              ? ''
                              : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500 hover:text-white'
                          }`}
                        >
                          {rf.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Search Input */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={weaponSearch}
                      onChange={(e) => setWeaponSearch(e.target.value)}
                      onKeyDown={stopInputKeyLeak}
                      onKeyUp={stopInputKeyLeak}
                      placeholder="搜索中文名 / 英文名 / 效果关键词（如：长鞭、苍翠、苍穹、加特林...）"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pr-8 pl-8 text-xs font-bold text-white placeholder-slate-500 outline-none focus:border-amber-400"
                    />
                    {weaponSearch && (
                      <button
                        type="button"
                        onClick={() => setWeaponSearch('')}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <span className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-[11px] font-black text-slate-300">
                    匹配 {filteredWeapons.length} / {TOTAL_WEAPON_COUNT} 把
                  </span>
                </div>
              </div>

              {/* Scrollable Weapon Grid */}
              <div className="grid min-h-[120px] flex-1 content-start grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {filteredWeapons.map((w) => {
                  const rm = RARITY_META[w.rarity];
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
                      className={`group flex flex-col justify-between rounded-xl border-2 p-2.5 text-left transition hover:brightness-110 active:scale-[0.98] ${rm.borderClass} ${
                        justGranted ? 'ring-2 ring-emerald-400' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <PixelUiIcon name={resolveWeaponIcon(w)} size={18} />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-black text-white">{w.name}</div>
                            <div className="truncate text-[10px] opacity-70">{w.enName}</div>
                          </div>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-black ${rm.badgeClass}`}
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

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
                        <span className="inline-flex items-center gap-1 rounded bg-slate-950/70 px-1.5 py-0.5 text-amber-200">
                          <PixelUiIcon name={CLASS_ICON[w.classId]} size={12} />
                          <span>伤害 {w.damage}</span>
                        </span>
                        <span className="rounded bg-slate-950/70 px-1.5 py-0.5 text-sky-200">
                          {behaviorLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}

                {filteredWeapons.length === 0 && (
                  <div className="col-span-full rounded-2xl border border-dashed border-slate-700 py-10 text-center text-xs font-bold text-slate-400">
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
                    className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black transition ${
                      enemyBrowseMode === 'biome480'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500 hover:text-white'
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
                    className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black transition ${
                      enemyBrowseMode === 'archetype'
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500 hover:text-white'
                    }`}
                  >
                    <PixelUiIcon name="settings" size={13} />
                    <span>29 种基础原型 + 首领</span>
                  </button>
                </div>
                <span className="text-[11px] font-bold text-slate-400">
                  每种地图拥有 20 种独立皮肤与技能模组的原生敌人
                </span>
              </div>

              {enemyBrowseMode === 'biome480' ? (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  {/* 24-Biome Quick Picker */}
                  <div className="flex max-h-[34%] shrink-0 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/75 p-2.5">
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
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-black transition ${
                            active
                              ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                              : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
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
                          className={`flex flex-col justify-between rounded-xl border-2 p-2.5 text-left transition ${
                            active
                              ? 'border-amber-400 bg-amber-950/50 shadow-[0_0_16px_rgba(250,204,21,0.22)]'
                              : 'border-slate-800 bg-slate-900/75 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full border border-white/60"
                              style={{ backgroundColor: spec.skin.primary }}
                            />
                            <span className="truncate text-xs font-black text-white">{spec.name}</span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] font-bold">
                            <span className="inline-flex min-w-0 items-center gap-1 truncate rounded bg-slate-950/80 px-1.5 py-0.5 text-amber-200">
                              <Zap className="h-3 w-3 shrink-0 text-amber-300" />
                              <span className="truncate">{SKILL_LABELS[spec.combat.skill]}</span>
                            </span>
                            <span className="shrink-0 text-slate-400">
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
                  <div className="mb-2 shrink-0 text-xs font-black text-slate-300">选择基础原型或 Boss：</div>
                  <div className="grid min-h-[120px] flex-1 content-start grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3">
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
                          className={`flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition ${
                            active
                              ? isBossOpt
                                ? 'border-rose-400 bg-rose-950/65 shadow-[0_0_20px_rgba(244,63,94,0.28)]'
                                : 'border-amber-400 bg-amber-950/45 shadow-[0_0_18px_rgba(250,204,21,0.2)]'
                              : 'border-slate-800 bg-slate-900/75 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-950/80">
                            <PixelUiIcon name={opt.icon} size={20} />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-black text-white">{opt.name}</div>
                            <div className="truncate text-[10px] text-slate-400">{opt.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity + Elite Toggle */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-slate-300">生成数量：</span>
                  {SPAWN_COUNTS.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSpawnCount(cnt);
                      }}
                      className={`rounded-xl border-2 px-4 py-1.5 font-mono text-xs font-black transition ${
                        spawnCount === cnt
                          ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                          : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500 hover:text-white'
                      }`}
                    >
                      × {cnt}
                    </button>
                  ))}
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-orange-400/45 bg-orange-950/35 px-3.5 py-2 select-none">
                  <input
                    type="checkbox"
                    checked={isElite}
                    onChange={(e) => {
                      soundEngine.playClick();
                      setIsElite(e.target.checked);
                    }}
                    className="h-4 w-4 accent-orange-500"
                  />
                  <span className="inline-flex items-center gap-1 text-xs font-black text-orange-200">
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
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-5 py-3.5 text-sm font-black text-slate-950 shadow-[0_0_24px_rgba(251,146,60,0.35)] transition hover:brightness-110 active:scale-[0.98]"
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
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-rose-400/80 bg-rose-950/75 px-5 py-3.5 text-sm font-black text-rose-100 transition hover:border-rose-300 hover:bg-rose-900/90 active:scale-[0.98]"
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
            <div className="space-y-5">
              {/* Quick Player Buffs + Arbitrary Gold & Town Honey Coin Editors */}
              <div className="space-y-3">
                <div className="px-card space-y-2.5 p-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-black text-amber-200">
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
                      className="w-32 select-text border-2 border-[#5e527a] bg-[#0e0c17] px-2.5 py-1.5 font-mono text-xs font-black text-amber-200 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Math.trunc(Number(customGoldInput) || 0);
                        soundEngine.playSecretUnlock();
                        onAddGold(amt);
                        showToast(`地牢金币 ${amt >= 0 ? '+' : ''}${amt}`);
                      }}
                      className="px-btn px-btn-accent"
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
                        className="px-btn"
                      >
                        +{amt}G
                      </button>
                    ))}
                  </div>
                </div>

                <div className="px-card space-y-2.5 p-3">
                  <div className="flex items-center justify-between text-xs font-black text-amber-200">
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="honey" size={14} />
                      <span>全站通用蜜罐币直接设定：</span>
                    </span>
                    <span className="px-plate">当前 {getTownHoneyCoins().toLocaleString()}</span>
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
                      className="w-36 select-text border-2 border-[#5e527a] bg-[#0e0c17] px-2.5 py-1.5 font-mono text-xs font-black text-amber-200 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = setTownHoneyCoins(Number(townCoinsInput) || 0);
                        setTownCoinsInput(String(next));
                        soundEngine.playSecretUnlock();
                        showToast(`通用蜜罐币已设为 ${next.toLocaleString()}`);
                      }}
                      className="px-btn px-btn-accent"
                    >
                      立即设定蜜罐币
                    </button>
                    {[9999, 99999, 999999].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          const next = setTownHoneyCoins(val);
                          setTownCoinsInput(String(next));
                          soundEngine.playSecretUnlock();
                          showToast(`通用蜜罐币已设为 ${next.toLocaleString()}`);
                        }}
                        className="px-btn"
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
                  className="px-btn px-btn-accent w-full py-2.5 text-xs"
                >
                  <Heart className="h-4 w-4" />
                  <span>满血满魂 + 10 召唤栏位</span>
                </button>
              </div>

              {/* Event NPC Spawner */}
              <div>
                <div className="mb-2.5 flex items-center gap-2 text-xs font-black text-slate-300">
                  <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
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
                      className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition active:scale-[0.98] ${npc.accentClass}`}
                    >
                      <PixelUiIcon name={npc.icon} size={22} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black">{npc.label}</div>
                        <div className="truncate text-[10px] opacity-75">{npc.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/90 px-5 py-2.5 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <PixelUiIcon name="settings" size={13} />
            <span>管理员调试操作实时生效，按 ESC 随时返回地牢测试</span>
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1 text-xs font-black text-slate-200 transition hover:border-slate-500 hover:text-white"
          >
            关闭 (ESC)
          </button>
        </div>
      </div>
    </div>
  );
}
