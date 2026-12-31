import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  Database,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Swords,
  Unlock,
} from 'lucide-react';
import {
  FISH_SPECIES,
  GACHA_ITEMS,
  getTownHoneyCoins,
  loadTownMeta,
  saveTownMeta,
  tryAddTownHoneyCoins,
} from '../lib/townEconomy';
import {
  DORM_SKINS,
  HONEY_SHOP_UPGRADES,
  loadLyingFlatSave,
  saveLyingFlatSave,
  type DormSkinId,
} from '../lib/lyingFlatTypes';
import { loadFarmSave, trySaveFarmSave } from '../lib/farmState';
import { loadPetBondState, trySavePetBondState } from '../lib/petBonding';
import {
  isSnowstormManorCleared,
  loadSnowstormManorSave,
  trySaveSnowstormManorSave,
} from '../lib/snowstormManorScript';
import {
  isLighthouseMysteryCleared,
  loadLighthouseMysterySave,
  trySaveLighthouseMysterySave,
} from '../lib/lighthouseStoryScript';
import {
  isMapleParadeCleared,
  loadMapleParadeSave,
  trySaveMapleParadeSave,
} from '../lib/mapleParadeScript';
import {
  isMidnightZooCleared,
  loadMidnightZooSave,
  trySaveMidnightZooSave,
} from '../lib/midnightZooScript';
import {
  isGhostShipCleared,
  loadGhostShipSave,
  trySaveGhostShipSave,
} from '../lib/ghostShipScript';
import {
  ANOMALY_TRAIN_STORAGE_KEY,
  invalidateAnomalyTrainSaveCache,
  isRailwayUnlocked,
  loadAnomalyTrainSave,
  trySaveAnomalyTrainSave,
} from '../lib/anomalyTrainData';
import {
  isCloudObservatoryCleared,
  loadCloudObservatorySave,
  trySaveCloudObservatorySave,
} from '../lib/cloudObservatoryScript';
import {
  isAmberMuseumCleared,
  loadAmberMuseumSave,
  trySaveAmberMuseumSave,
} from '../lib/amberMuseumScript';
import {
  isMidnightCinemaCleared,
  loadMidnightCinemaSave,
  trySaveMidnightCinemaSave,
} from '../lib/midnightCinemaScript';
import {
  isHoneyMillCleared,
  loadHoneyMillSave,
  trySaveHoneyMillSave,
} from '../lib/honeyMillScript';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  GAME_SETTINGS_STORAGE_KEY,
  invalidateGameSettingsCache,
  loadGameSettings,
} from '../lib/gameSettings';
import { invalidateIndoorPropsStoryCache } from '../lib/hiResIndoorProps';
import { invalidateLivingWorldSnapshotCache } from '../lib/livingNpcSchedule';
import { MAIN_STORY_CHANGED_EVENT, MAIN_STORY_STORAGE_KEY } from '../lib/mainStoryScript';
import { SIDE_QUESTS_CHANGED_EVENT, SIDE_QUESTS_STORAGE_KEY } from '../lib/storyArcs/sideQuests';
import { WORLD_LORE_CHANGED_EVENT, WORLD_LORE_STORAGE_KEY } from '../lib/storyArcs/worldLoreEggs';
import { FURRY_WEAPONS } from '../lib/furryWeapons';
import { invalidateCustomMuralCache, MURAL_STORAGE_KEY } from '../lib/pixelMural';
import { reloadAllAudioPersistence } from '../lib/saveSyncCodec';
import { soundEngine } from '../lib/sound';
import { findCorruptedJsonEntries, isManagedSaveKey } from '../utils/saveIntegrity';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

interface AdminCheatPanelProps {
  onNotify?: (msg: string) => void;
}

interface RawSaveItem {
  key: string;
  value: string;
}

const HOLLOW_SAVE_KEY = 'dongdong_hollow_save_v1';

const AUDIO_PREF_STORAGE_KEYS: ReadonlySet<string> = new Set([
  'dongdong_audio_prefs_v1',
  'dongdong_world_bgm_v1',
  'dongdong_jukebox_mode_v1',
  'dongdong_dungeon_bgm_muted',
  'dongdong_dungeon_bgm_vol',
  'lying_flat_bgm_muted',
  'lying_flat_bgm_volume',
]);

function readAllDongdongSaves(): RawSaveItem[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const items: RawSaveItem[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k || !isManagedSaveKey(k)) continue;
      items.push({ key: k, value: window.localStorage.getItem(k) ?? '' });
    }
    items.sort((a, b) => a.key.localeCompare(b.key));
    return items;
  } catch {
    return [];
  }
}

export function AdminCheatPanel({ onNotify }: AdminCheatPanelProps) {
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [coinInput, setCoinInput] = useState<string>(() => String(getTownHoneyCoins()));

  const [dormWins, setDormWins] = useState<string>(() => String(loadLyingFlatSave().wins));
  const [dormWave, setDormWave] = useState<string>(() => String(loadLyingFlatSave().bestWave));
  const [petXpInput, setPetXpInput] = useState<string>(() => String(loadPetBondState().xp));

  const [clears, setClears] = useState(() => ({
    manor: isSnowstormManorCleared(),
    lighthouse: isLighthouseMysteryCleared(),
    maple: isMapleParadeCleared(),
    zoo: isMidnightZooCleared(),
    ship: isGhostShipCleared(),
    train: isRailwayUnlocked(),
    cloud_observatory: isCloudObservatoryCleared(),
    amber_museum: isAmberMuseumCleared(),
    midnight_cinema: isMidnightCinemaCleared(),
    honey_mill: isHoneyMillCleared(),
  }));

  const [rawSaves, setRawSaves] = useState<RawSaveItem[]>(() => readAllDongdongSaves());
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [rawDraft, setRawDraft] = useState<string>('');
  const rawDraftRef = useRef<string>('');
  const lastLoadedRawRef = useRef<string>('');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    onNotify?.(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const refreshAll = (overrideSelectedKey?: string) => {
    const c = getTownHoneyCoins();
    setCoins(c);
    setCoinInput(String(c));
    const lf = loadLyingFlatSave();
    setDormWins(String(lf.wins));
    setDormWave(String(lf.bestWave));
    setPetXpInput(String(loadPetBondState().xp));
    setClears({
      manor: isSnowstormManorCleared(),
      lighthouse: isLighthouseMysteryCleared(),
      maple: isMapleParadeCleared(),
      zoo: isMidnightZooCleared(),
      ship: isGhostShipCleared(),
      train: isRailwayUnlocked(),
      cloud_observatory: isCloudObservatoryCleared(),
      amber_museum: isAmberMuseumCleared(),
      midnight_cinema: isMidnightCinemaCleared(),
      honey_mill: isHoneyMillCleared(),
    });
    const list = readAllDongdongSaves();
    setRawSaves(list);
    const activeSelectedKey =
      overrideSelectedKey !== undefined ? overrideSelectedKey : selectedKey;
    if (activeSelectedKey) {
      const hit = list.find((item) => item.key === activeSelectedKey);
      const isRawDraftDirty = rawDraftRef.current !== lastLoadedRawRef.current;
      if (hit && !isRawDraftDirty) {
        setRawDraft(hit.value);
        rawDraftRef.current = hit.value;
        lastLoadedRawRef.current = hit.value;
      }
    }
  };

  useEffect(() => {
    const onCoins = () => refreshAll();
    const onSaveSlotChanged = () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToast(null);
      setSelectedKey('');
      setRawDraft('');
      rawDraftRef.current = '';
      lastLoadedRawRef.current = '';
      refreshAll('');
    };
    window.addEventListener('dongdong:coins-changed', onCoins);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('dongdong:coins-changed', onCoins);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [selectedKey]);

  const handleSetCoins = (target: number) => {
    const desired = Number.isFinite(target)
      ? Math.max(0, Math.min(999_999_999, Math.trunc(target)))
      : 0;
    const prev = getTownHoneyCoins();
    const res = tryAddTownHoneyCoins(desired - prev, { skipArcadeMultiplier: true });
    const actual = getTownHoneyCoins();
    if (!res.ok || actual !== desired) {
      soundEngine.playHurt();
      refreshAll();
      flash('写入蜜罐币失败，本地存储空间不足或受限');
      return;
    }
    soundEngine.playSecretUnlock();
    refreshAll();
    flash(`已将通用蜜罐币设为 ${res.coins.toLocaleString()} 蜜罐币`);
  };

  const handleAddCoins = (delta: number) => {
    const res = tryAddTownHoneyCoins(delta, { skipArcadeMultiplier: true });
    if (!res.ok) {
      soundEngine.playHurt();
      flash('写入蜜罐币失败，本地存储空间不足或受限');
      return;
    }
    soundEngine.playSecretUnlock();
    refreshAll();
    flash(`蜜罐币 ${delta >= 0 ? '+' : ''}${delta.toLocaleString()}，当前 ${res.coins.toLocaleString()} 蜜罐币`);
  };

  const handleSaveDormStats = () => {
    const cur = loadLyingFlatSave();
    const wins = Math.max(0, Math.floor(Number(dormWins) || 0));
    const bestWave = Math.max(0, Math.floor(Number(dormWave) || 0));
    if (!saveLyingFlatSave({ ...cur, wins, bestWave })) {
      soundEngine.playHurt();
      flash('写入猛鬼宿舍战绩失败，本地存储空间不足或受限');
      return;
    }
    soundEngine.playSecretUnlock();
    refreshAll();
    flash(`猛鬼宿舍战绩已更新：胜场 ${wins} / 最高波次 ${bestWave}`);
  };

  const handleMaxDormShop = () => {
    const cur = loadLyingFlatSave();
    const next = { ...cur };
    for (const spec of HONEY_SHOP_UPGRADES) {
      next[spec.key] = spec.maxLevel;
    }
    next.ownedSkins = DORM_SKINS.map((s) => s.id) as DormSkinId[];
    if (!saveLyingFlatSave(next)) {
      soundEngine.playHurt();
      flash('写入猛鬼宿舍天赋与皮肤失败，本地存储空间不足或受限');
      return;
    }
    soundEngine.playSecretUnlock();
    refreshAll();
    flash('已解锁全部猛鬼宿舍皮肤并拉满所有永久天赋！');
  };

  const handleUnlockAllCollections = () => {
    const meta = loadTownMeta();
    const caughtFish = { ...meta.caughtFish };
    for (const f of FISH_SPECIES) {
      caughtFish[f.id] = Math.max(1, caughtFish[f.id] ?? 0);
    }
    const gachaOwned = { ...meta.gachaOwned };
    for (const g of GACHA_ITEMS) {
      gachaOwned[g.id] = Math.max(1, gachaOwned[g.id] ?? 0);
    }
    const saved = saveTownMeta({
      ...meta,
      caughtFish,
      gachaOwned,
      farmHarvests: Math.max(meta.farmHarvests, 99),
      hotSpringSoaks: Math.max(meta.hotSpringSoaks, 20),
      gachaSpins: Math.max(meta.gachaSpins, 50),
    });
    if (!saved) {
      soundEngine.playHurt();
      flash('写入鱼类与扭蛋图鉴失败，本地存储空间不足或受限');
      return;
    }
    soundEngine.playSecretUnlock();
    refreshAll();
    flash(`已全解锁 ${FISH_SPECIES.length} 种鱼类图鉴与 ${GACHA_ITEMS.length} 款扭蛋收藏！`);
  };

  const handleUnlockAllDungeonWeapons = () => {
    try {
      const raw = window.localStorage.getItem(HOLLOW_SAVE_KEY);
      let parsedRaw: unknown = null;
      if (raw) {
        try {
          parsedRaw = JSON.parse(raw);
        } catch {
          parsedRaw = null;
        }
      }
      const parsed: Record<string, unknown> =
        parsedRaw && typeof parsedRaw === 'object' && !Array.isArray(parsedRaw)
          ? (parsedRaw as Record<string, unknown>)
          : {};
      const allIds = FURRY_WEAPONS.map((w) => w.id);
      const next = {
        ...parsed,
        discoveredWeapons: allIds,
        unlockedWeapons: allIds,
        clears: Math.max(Number(parsed.clears) || 0, 10),
        bestStage: 3,
      };
      window.localStorage.setItem(HOLLOW_SAVE_KEY, JSON.stringify(next));
      soundEngine.playSecretUnlock();
      refreshAll();
      flash(`已全解锁地牢 ${allIds.length} 把武器图鉴！`);
    } catch {
      soundEngine.playHurt();
      flash('写入地牢图鉴存档失败，本地存储空间不足或受限');
    }
  };

  const handleMaxPetAndFarm = () => {
    const xp = Math.max(0, Math.floor(Number(petXpInput) || 9999));
    const pet = loadPetBondState();
    const petSaved = trySavePetBondState({
      ...pet,
      xp: Math.max(xp, 5000),
      level: 10,
      mood: 'ecstatic',
      feedsCount: Math.max(pet.feedsCount, 50),
      brushesCount: Math.max(pet.brushesCount, 50),
    });
    const farm = loadFarmSave();
    const farmSaved = trySaveFarmSave({
      ...farm,
      hasSprinkler: true,
      autoManaged: true,
      plots: farm.plots.map((p) => ({ ...p, stage: 2 })),
    });
    refreshAll();
    if (!petSaved.ok || !farmSaved.ok) {
      soundEngine.playHurt();
      flash(
        !petSaved.ok && !farmSaved.ok
          ? '写入萌宠与农场存档失败，本地存储空间不足或受限'
          : !petSaved.ok
            ? '写入萌宠亲密度存档失败，本地存储空间不足或受限'
            : '写入农场存档失败，本地存储空间不足或受限'
      );
      return;
    }
    soundEngine.playSecretUnlock();
    flash('已拉满萌宠亲密度并催熟农场全 6 块菜地！');
  };

  const setMysteryClearFlag = (id: keyof typeof clears, nextVal: boolean): boolean => {
    if (id === 'manor') {
      const s = loadSnowstormManorSave();
      return trySaveSnowstormManorSave({ ...s, cleared: nextVal }).persisted;
    } else if (id === 'lighthouse') {
      const s = loadLighthouseMysterySave();
      return trySaveLighthouseMysterySave({ ...s, cleared: nextVal }).persisted;
    } else if (id === 'maple') {
      const s = loadMapleParadeSave();
      return trySaveMapleParadeSave({ ...s, cleared: nextVal }).persisted;
    } else if (id === 'zoo') {
      const s = loadMidnightZooSave();
      return trySaveMidnightZooSave({ ...s, cleared: nextVal }).persisted;
    } else if (id === 'ship') {
      const s = loadGhostShipSave();
      return trySaveGhostShipSave({ ...s, cleared: nextVal }).persisted;
    } else if (id === 'train') {
      const s = loadAnomalyTrainSave();
      return trySaveAnomalyTrainSave({ ...s, clearedTrueEnding: nextVal });
    } else if (id === 'cloud_observatory') {
      const s = loadCloudObservatorySave();
      return trySaveCloudObservatorySave({ ...s, cleared: nextVal }).persisted;
    } else if (id === 'amber_museum') {
      const s = loadAmberMuseumSave();
      return trySaveAmberMuseumSave({ ...s, cleared: nextVal }).persisted;
    } else if (id === 'midnight_cinema') {
      const s = loadMidnightCinemaSave();
      return trySaveMidnightCinemaSave({ ...s, cleared: nextVal }).persisted;
    } else if (id === 'honey_mill') {
      const s = loadHoneyMillSave();
      return trySaveHoneyMillSave({ ...s, cleared: nextVal }).persisted;
    }
    return false;
  };

  const toggleMysteryClear = (id: keyof typeof clears, nextVal: boolean) => {
    const ok = setMysteryClearFlag(id, nextVal);
    refreshAll();
    if (!ok) {
      soundEngine.playHurt();
      flash('写入副本净化状态失败，本地存储空间不足或受限');
      return;
    }
    soundEngine.playClick();
    flash(`副本状态已切换为：${nextVal ? '已净化' : '未净化'}`);
  };

  const handleSetAllMysteries = (nextVal: boolean) => {
    const keys = [
      'manor',
      'lighthouse',
      'maple',
      'zoo',
      'ship',
      'train',
      'cloud_observatory',
      'amber_museum',
      'midnight_cinema',
      'honey_mill',
    ] as const;
    let failedCount = 0;
    for (const k of keys) {
      if (!setMysteryClearFlag(k, nextVal)) {
        failedCount += 1;
      }
    }
    refreshAll();
    if (failedCount > 0) {
      soundEngine.playHurt();
      flash(`有 ${failedCount}/${keys.length} 个副本状态写入失败，本地存储空间不足或受限`);
      return;
    }
    soundEngine.playSecretUnlock();
    flash(nextVal ? '全部 10 大副本已设为【已净化】状态！' : '全部 10 大副本已重置为【未净化】状态！');
  };

  const handleApplyRawJson = () => {
    if (!selectedKey) return;
    const corrupted = findCorruptedJsonEntries({ [selectedKey]: rawDraft });
    if (corrupted.length > 0) {
      soundEngine.playHurt();
      flash('JSON 格式或数据结构不合法，请检查括号、引号与数据类型！');
      return;
    }
    try {
      window.localStorage.setItem(selectedKey, rawDraft);
    } catch {
      soundEngine.playHurt();
      flash('写入失败，本地存储空间不足或受限！');
      return;
    }
    lastLoadedRawRef.current = rawDraft;
    rawDraftRef.current = rawDraft;
    if (selectedKey === MURAL_STORAGE_KEY) {
      invalidateCustomMuralCache();
      window.dispatchEvent(new CustomEvent('dongdong:mural-changed'));
    } else if (selectedKey === MAIN_STORY_STORAGE_KEY) {
      window.dispatchEvent(new CustomEvent(MAIN_STORY_CHANGED_EVENT));
    } else if (selectedKey === SIDE_QUESTS_STORAGE_KEY) {
      window.dispatchEvent(new CustomEvent(SIDE_QUESTS_CHANGED_EVENT));
    } else if (selectedKey === WORLD_LORE_STORAGE_KEY) {
      window.dispatchEvent(new CustomEvent(WORLD_LORE_CHANGED_EVENT));
    } else if (selectedKey === ANOMALY_TRAIN_STORAGE_KEY) {
      invalidateAnomalyTrainSaveCache();
    } else if (selectedKey === GAME_SETTINGS_STORAGE_KEY) {
      invalidateGameSettingsCache();
      window.dispatchEvent(
        new CustomEvent(GAME_SETTINGS_CHANGED_EVENT, { detail: loadGameSettings() })
      );
    } else if (selectedKey === 'dongdong_lying_flat_v1') {
      window.dispatchEvent(
        new CustomEvent('dongdong:coins-changed', { detail: getTownHoneyCoins() })
      );
    } else if (AUDIO_PREF_STORAGE_KEYS.has(selectedKey)) {
      reloadAllAudioPersistence();
    }
    invalidateIndoorPropsStoryCache();
    invalidateLivingWorldSnapshotCache();
    soundEngine.playSecretUnlock();
    refreshAll();
    flash(`已写入存档项「${selectedKey}」`);
  };

  const MYSTERY_ITEMS: { key: keyof typeof clears; icon: PixelUiIconName; label: string }[] = [
    { key: 'manor', icon: 'winter', label: '暴风雪山庄' },
    { key: 'lighthouse', icon: 'compass', label: '雾海灯塔' },
    { key: 'maple', icon: 'autumn', label: '赤枫百鬼夜行' },
    { key: 'zoo', icon: 'paw', label: '404 动物园' },
    { key: 'ship', icon: 'skull', label: '星潮幽灵船' },
    { key: 'train', icon: 'map', label: 'K404 列车' },
    { key: 'cloud_observatory', icon: 'star', label: '云端观星台' },
    { key: 'amber_museum', icon: 'treasure', label: '琥珀化石馆' },
    { key: 'midnight_cinema', icon: 'camera', label: '午夜胶片影院' },
    { key: 'honey_mill', icon: 'honey', label: '蜜风谷磨坊' },
  ];

  return (
    <div data-px-theme="zhaosheng" className="space-y-4">
      {toast && (
        <div className="px-hud-bar w-full justify-between px-3 py-2 text-xs font-black">
          <span className="flex items-center gap-1.5 text-[#f7df99]">
            <Check className="h-4 w-4 text-emerald-400" />
            {toast}
          </span>
        </div>
      )}

      {/* 1. 通用蜜罐币任意数值修改 */}
      <div className="px-modal" aria-modal="false" data-no-fullscreen="true">
        <div className="px-modal-head">
          <div className="flex items-center gap-2 text-xs font-black sm:text-sm">
            <Coins className="h-4 w-4 text-[#f7df99]" />
            <span>蜜罐币数值控制台（全镇 / 农场 / 扭蛋 / 宿舍通用）</span>
          </div>
          <span className="px-plate inline-flex items-center gap-1">
            <PixelUiIcon name="honey" size={14} />
            <span>{coins.toLocaleString()}</span>
          </span>
        </div>

        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={0}
              max={999999999}
              value={coinInput}
              onChange={(e) => setCoinInput(e.target.value)}
              aria-label="自定义蜜罐币数量"
              placeholder="输入任意蜜罐币数量..."
              className="min-w-[160px] flex-1 border-2 border-[#a88339] bg-[#0c0c12] px-3 py-2 font-mono text-sm font-black text-[#f7df99] outline-none focus:border-[#f2d27e]"
            />
            <button
              type="button"
              onClick={() => handleSetCoins(Number(coinInput) || 0)}
              className="px-btn px-btn-accent px-4 py-2 text-xs"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>立即设定</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: '+1,000', fn: () => handleAddCoins(1000) },
              { label: '+10,000', fn: () => handleAddCoins(10000) },
              { label: '+99,999', fn: () => handleAddCoins(99999) },
              { label: '设为 999,999', fn: () => handleSetCoins(999999) },
              { label: '设为 9,999,999', fn: () => handleSetCoins(9999999) },
              { label: '归零', fn: () => handleSetCoins(0) },
            ].map((item) => (
              <button key={item.label} type="button" onClick={item.fn} className="px-btn">
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. 一键全解 & 战绩数值修改 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="px-modal" aria-modal="false" data-no-fullscreen="true">
          <div className="px-modal-head">
            <div className="flex items-center gap-2 text-xs font-black sm:text-sm">
              <Swords className="h-4 w-4 text-[#f7df99]" />
              <span>猛鬼宿舍 & 肉鸽地牢</span>
            </div>
          </div>
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] font-bold">
                <span className="opacity-80">宿舍胜场数</span>
                <input
                  type="number"
                  min={0}
                  value={dormWins}
                  onChange={(e) => setDormWins(e.target.value)}
                  className="w-full border-2 border-[#a88339] bg-[#0c0c12] px-2.5 py-1.5 font-mono text-xs font-black text-[#f7df99] outline-none"
                />
              </label>
              <label className="space-y-1 text-[11px] font-bold">
                <span className="opacity-80">无尽最高波次</span>
                <input
                  type="number"
                  min={0}
                  value={dormWave}
                  onChange={(e) => setDormWave(e.target.value)}
                  className="w-full border-2 border-[#a88339] bg-[#0c0c12] px-2.5 py-1.5 font-mono text-xs font-black text-[#f7df99] outline-none"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleSaveDormStats} className="px-btn px-btn-accent">
                保存宿舍战绩
              </button>
              <button type="button" onClick={handleMaxDormShop} className="px-btn">
                <Unlock className="h-3.5 w-3.5" />
                <span>满级天赋 + 全皮肤</span>
              </button>
              <button type="button" onClick={handleUnlockAllDungeonWeapons} className="px-btn">
                <Sparkles className="h-3.5 w-3.5" />
                <span>解锁全 {FURRY_WEAPONS.length} 把地牢武器</span>
              </button>
            </div>
          </div>
        </div>

        <div className="px-modal" aria-modal="false" data-no-fullscreen="true">
          <div className="px-modal-head">
            <div className="flex items-center gap-2 text-xs font-black sm:text-sm">
              <ShieldCheck className="h-4 w-4 text-[#f7df99]" />
              <span>小镇养成与图鉴一键拉满</span>
            </div>
          </div>
          <div className="space-y-3 p-4">
            <div className="flex items-end gap-2">
              <label className="flex-1 space-y-1 text-[11px] font-bold">
                <span className="opacity-80">萌宠亲密经验 (XP)</span>
                <input
                  type="number"
                  min={0}
                  value={petXpInput}
                  onChange={(e) => setPetXpInput(e.target.value)}
                  className="w-full border-2 border-[#a88339] bg-[#0c0c12] px-2.5 py-1.5 font-mono text-xs font-black text-[#f7df99] outline-none"
                />
              </label>
              <button type="button" onClick={handleMaxPetAndFarm} className="px-btn px-btn-accent">
                拉满萌宠 + 催熟农场
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleUnlockAllCollections} className="px-btn">
                <Sparkles className="h-3.5 w-3.5" />
                <span>全鱼类 ({FISH_SPECIES.length}) + 全扭蛋 ({GACHA_ITEMS.length})</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. 10 大副本净化状态自由切换 */}
      <div className="px-modal" aria-modal="false" data-no-fullscreen="true">
        <div className="px-modal-head flex-wrap">
          <div className="flex items-center gap-2 text-xs font-black sm:text-sm">
            <PixelUiIcon name="skull" size={15} />
            <span>副本净化状态总控</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => handleSetAllMysteries(true)} className="px-btn px-btn-accent">
              全部净化
            </button>
            <button type="button" onClick={() => handleSetAllMysteries(false)} className="px-btn">
              <RotateCcw className="h-3 w-3" />
              <span>全部重置</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3">
          {MYSTERY_ITEMS.map((item) => {
            const done = clears[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleMysteryClear(item.key, !done)}
                aria-pressed={done}
                data-active={done}
                className="px-card flex items-center justify-between gap-2 px-3 py-2 text-left transition hover:brightness-110"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name={item.icon} size={14} />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="px-plate inline-flex shrink-0 items-center gap-1 text-[10px]">
                  {done && <PixelUiIcon name="sparkle" size={11} />}
                  <span>{done ? '已净化' : '未净化'}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. 高级存档编辑器 (任意 localStorage 字段实时改写) */}
      <div className="px-modal" aria-modal="false" data-no-fullscreen="true">
        <div className="px-modal-head">
          <div className="flex items-center gap-2 text-xs font-black sm:text-sm">
            <Database className="h-4 w-4 text-[#f7df99]" />
            <span>高级存档编辑器（任意数值直改）</span>
          </div>
          <button type="button" onClick={() => refreshAll()} className="px-btn">
            <RefreshCw className="h-3 w-3" />
            <span>刷新</span>
          </button>
        </div>
        <div className="space-y-2.5 p-4">
          <div className="flex flex-wrap gap-1.5">
            {rawSaves.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setSelectedKey(item.key);
                  setRawDraft(item.value);
                  rawDraftRef.current = item.value;
                  lastLoadedRawRef.current = item.value;
                }}
                aria-pressed={selectedKey === item.key}
                data-active={selectedKey === item.key}
                className="px-btn font-mono text-[10px]"
              >
                {item.key.replace(/^(dongdong_|furry_town_)/, '')}
              </button>
            ))}
          </div>
          {selectedKey && (
            <div className="space-y-2">
              <div className="font-mono text-[11px] font-bold text-[#f7df99]">
                Key: {selectedKey}
              </div>
              <textarea
                rows={6}
                value={rawDraft}
                aria-label="原始本地存储 JSON 数据"
                onChange={(e) => {
                  const nextVal = e.target.value;
                  rawDraftRef.current = nextVal;
                  setRawDraft(nextVal);
                }}
                className="w-full border-2 border-[#a88339] bg-[#09090d] p-2.5 font-mono text-xs text-[#f7f1e1] outline-none focus:border-[#f2d27e]"
              />
              <div className="flex justify-end">
                <button type="button" onClick={handleApplyRawJson} className="px-btn px-btn-accent">
                  写入存档
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
