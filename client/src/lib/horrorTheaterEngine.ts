// ============================================================================
// 16+ Atmospheric Horror Audio, Taboo Traps & Fatal-Ending Codex Engine
// Shared across all 6 Horror/Mystery Instances + 3 Story Theater Books
//
// Craftsmanship Rules:
//  - 100% local zero-latency WebAudio procedural horror sound design.
//  - Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect in canvas grading.
//  - Respects soundEngine mute/SFX volume seamlessly.
// ============================================================================

import { soundEngine } from './sound';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

export type HorrorDeathId =
  | 'zoo_whale_abyss'
  | 'zoo_black_cloak'
  | 'manor_poison_wine'
  | 'manor_chimney_blade'
  | 'train_seat44_gaze'
  | 'train_black_mist'
  | 'lighthouse_sea_hatch'
  | 'lighthouse_gear_crush'
  | 'maple_shadowless_cup'
  | 'maple_100th_lantern'
  | 'ship_cursed_chest'
  | 'ship_abyssal_chains'
  | 'manor_fireplace_stalker'
  | 'zoo_abyss_stalker';

export interface HorrorDeathDef {
  id: HorrorDeathId;
  instance: 'zoo' | 'manor' | 'train' | 'lighthouse' | 'maple' | 'ship';
  code: string;
  title: string;
  subtitle: string;
  epitaph: string;
  hint: string;
  accentHex: string;
  bgHex: string;
  visualKind:
    | 'whale_maw'
    | 'cloak_gaze'
    | 'poison_shatter'
    | 'chimney_blade'
    | 'seat44_conductor'
    | 'mist_hands'
    | 'sea_hatch_flood'
    | 'gear_teeth'
    | 'cracked_fox_mask'
    | 'white_flame_lantern'
    | 'cursed_chest_eyes'
    | 'abyssal_chains'
    | 'neck_snap_crimson';
}

export const HORROR_DEATH_DEFS: Record<HorrorDeathId, HorrorDeathDef> = {
  zoo_whale_abyss: {
    id: 'zoo_whale_abyss',
    instance: 'zoo',
    code: 'DEAD END · Z-01',
    title: '禁忌违反 · 深海巨口',
    subtitle: '你直视了守则明令禁止的「不存在的鲸鱼馆」玻璃裂隙',
    epitaph: '三层防弹玻璃在刺耳的声呐尖啸中轰然炸裂，冰冷黑海与无数发光复眼瞬间吞没了整条长廊……',
    hint: '切勿在未校准声呐频率前强行砸击裂缝玻璃或触碰红色紧急泄压阀。',
    accentHex: '#38bdf8',
    bgHex: '#040b16',
    visualKind: 'whale_maw',
  },
  zoo_black_cloak: {
    id: 'zoo_black_cloak',
    instance: 'zoo',
    code: 'DEAD END · Z-02',
    title: '守则反噬 · 黑衣清道夫',
    subtitle: '你在未用紫外线验真前强行推开了「黑衣员工禁闭门」',
    epitaph: '门缝里没有灯光，只有七双无瞳孔的惨白眼睛齐刷刷转向了你，黑斗篷像潮水般合拢……',
    hint: '必须先利用蓝鲸声呐与紫外线手电揭穿董事会的黑墨伪造守则，再解锁 0404 铁闸。',
    accentHex: '#ef4444',
    bgHex: '#0c050a',
    visualKind: 'cloak_gaze',
  },
  manor_poison_wine: {
    id: 'manor_poison_wine',
    instance: 'manor',
    code: 'DEAD END · M-01',
    title: '密室死局 · 黑莓毒酿',
    subtitle: '你在未查验杯底残渣前喝下了餐桌上的深紫黑莓酒',
    epitaph: '苦杏仁味在喉间骤然炸开，视线剧烈倾斜——烛火熄灭前，你听见有人在耳畔轻笑：「多管闲事的侦探……」',
    hint: '宴会厅酒杯暗藏镇静毒剂，应检查杯口碎屑而非直接饮用！',
    accentHex: '#be123c',
    bgHex: '#100409',
    visualKind: 'poison_shatter',
  },
  manor_chimney_blade: {
    id: 'manor_chimney_blade',
    instance: 'manor',
    code: 'DEAD END · M-02',
    title: '雪夜灭口 · 烟道暗刃',
    subtitle: '你在孤身探查冰冷壁炉烟道时触发了真凶留下的杀机',
    epitaph: '暴雪闪电劈亮落地窗的刹那，黑暗烟道中探出一只戴着黑手套的巨掌，寒光一闪，壁炉重归死寂……',
    hint: '先通过书房铜狮烛台机关滑开书架并截获阁楼电台密电，切勿贸然伸手探入未解除的烟道暗锁！',
    accentHex: '#f43f5e',
    bgHex: '#090710',
    visualKind: 'chimney_blade',
  },
  train_seat44_gaze: {
    id: 'train_seat44_gaze',
    instance: 'train',
    code: 'DEAD END · K-01',
    title: '44号禁忌座 · 扭头直视',
    subtitle: '你违背了午夜硬座守则，在熄灯瞬间直视了 44 号空座',
    epitaph: '车厢顶灯爆裂，三道血红应急频闪之间，无脸列车长的身影从 44 号座一寸寸贴近你的鼻尖……',
    hint: 'K404 列车 44 号座切不可直接坐下或直视！请先用怀表与守则排查线索。',
    accentHex: '#e11d48',
    bgHex: '#0b0308',
    visualKind: 'seat44_conductor',
  },
  train_black_mist: {
    id: 'train_black_mist',
    instance: 'train',
    code: 'DEAD END · K-02',
    title: '雾噬车厢 · 误拉红闸',
    subtitle: '你在黑雾翻涌时拉下了伪造的猩红紧急制动阀',
    epitaph: '凄厉汽笛撕裂夜空，所有车窗瞬间被黑雾死死封死，无数苍白手印拍打着玻璃向你涌来……',
    hint: '辨明真假规则后再操作机车电磁总闸，切勿轻信闪烁红光的伪造拉闸。',
    accentHex: '#a855f7',
    bgHex: '#090412',
    visualKind: 'mist_hands',
  },
  lighthouse_sea_hatch: {
    id: 'lighthouse_sea_hatch',
    instance: 'lighthouse',
    code: 'DEAD END · L-01',
    title: '雾海吞噬 · 迎海铁门',
    subtitle: '你在灯火熄灭的十七分钟雾潮里拉开了锈蚀的迎海暗门',
    epitaph: '腥咸刺骨的墨绿浓雾裹挟着巨浪倒灌进值班室，藤壶密布的亡灵海员之手将你拽入漆黑深渊……',
    hint: '风暴潮正猛，切勿擅自打开没有灯塔光束庇护的迎海泄水铁门！',
    accentHex: '#10b981',
    bgHex: '#030d0c',
    visualKind: 'sea_hatch_flood',
  },
  lighthouse_gear_crush: {
    id: 'lighthouse_gear_crush',
    instance: 'lighthouse',
    code: 'DEAD END · L-02',
    title: '铜齿绞杀 · 强扳卡轮',
    subtitle: '你在未拉下青铜安全离合闸前徒手去抠卡死的巨型齿轮',
    epitaph: '四百公斤配重铁链轰然崩断，震耳欲聋的金属嘶鸣中，咬合铜齿瞬间将整座机房拖入无边漆黑……',
    hint: '请先点击三楼左侧「卡死的青铜配重机括」完成钟摆稳频校准并锁定青铜离合闸，切勿徒手触碰高速咬合的暗齿！',
    accentHex: '#f59e0b',
    bgHex: '#0f0804',
    visualKind: 'gear_teeth',
  },
  maple_shadowless_cup: {
    id: 'maple_shadowless_cup',
    instance: 'maple',
    code: 'DEAD END · F-01',
    title: '百鬼禁忌 · 无影白茶',
    subtitle: '你端起了枫影茶屋桌上那盏在月下毫无影子的白瓷茶盏',
    epitaph: '茶水冰凉如雪，九十九盏红灯笼同时熄灭——一张裂开的巨大白狐面具在你眼前骤然合拢……',
    hint: '没有影子的白瓷茶盏是无影灯魅设下的诱饵，只能观察破绽，绝不可端起饮用！',
    accentHex: '#f43f5e',
    bgHex: '#120408',
    visualKind: 'cracked_fox_mask',
  },
  maple_100th_lantern: {
    id: 'maple_100th_lantern',
    instance: 'maple',
    code: 'DEAD END · F-02',
    title: '回头之忌 · 第一百盏白灯',
    subtitle: '你在石阶听见身后轻唤时忍不住回头直视了惨白鬼灯',
    epitaph: '冷白鬼火瞬间缠住你的脚踝，石阶尽头的归途化作无尽血枫迷雾，你成了第一百零一盏提灯人……',
    hint: '切勿触碰散发惨白幽光的伪灯，需先以青竹笛五音照出真影！',
    accentHex: '#67e8f9',
    bgHex: '#050b12',
    visualKind: 'white_flame_lantern',
  },
  ship_cursed_chest: {
    id: 'ship_cursed_chest',
    instance: 'ship',
    code: 'DEAD END · S-01',
    title: '沉船诅咒 · 血封财箱',
    subtitle: '你在破除舵楼诅咒前撬开了公会特使留下的血封木箱',
    epitaph: '箱盖掀开的瞬间涌出腐臭黑潮，幽绿鬼火中两只怨毒瞳孔死死锁定了你的灵魂……',
    hint: '血封木箱附着沉船骗保者的怨念，切勿在未校准星潮方向舵前直接强撬！',
    accentHex: '#14b8a6',
    bgHex: '#030d10',
    visualKind: 'cursed_chest_eyes',
  },
  ship_abyssal_chains: {
    id: 'ship_abyssal_chains',
    instance: 'ship',
    code: 'DEAD END · S-02',
    title: '海渊锁魂 · 强闯底舱',
    subtitle: '你在未对齐星盘三环前强行扳开漏水底舱的锈蚀暗阀',
    epitaph: '锈蚀铁链如毒蛇般从甲板裂缝暴射而出，拖着你坠入永不见天日的珊瑚海沟……',
    hint: '请先在星图观测舱对齐星盘三环并拉响铜钟暗索，安全开启水密门。',
    accentHex: '#06b6d4',
    bgHex: '#030812',
    visualKind: 'abyssal_chains',
  },
  manor_fireplace_stalker: {
    id: 'manor_fireplace_stalker',
    instance: 'manor',
    code: 'DEAD END · M-03',
    title: '壁炉噬影 · 折颈猩红',
    subtitle: '从壁炉暗灰中爬出的血眼诡异在暖厅里追上了你',
    epitaph: '一双冰冷僵硬的苍白利爪死死钳住你的双肩——清脆的「咔嚓」声在死寂暖厅里回荡，视野猛然歪斜，温热的猩红如花瓣般溅满整块红绒地毯……',
    hint: '触碰壁炉惊醒血眼诡异后切勿原地停留！立刻冲向左右房门离开当前房间即可摆脱追逐并重置诡异。',
    accentHex: '#dc2626',
    bgHex: '#100307',
    visualKind: 'neck_snap_crimson',
  },
  zoo_abyss_stalker: {
    id: 'zoo_abyss_stalker',
    instance: 'zoo',
    code: 'DEAD END · Z-03',
    title: '暗渠血影 · 折颈终局',
    subtitle: '你没能在血眼暗渠诡异扑上之前逃出水族长廊',
    epitaph: '身后潮湿腥臭的嘶吼贴上耳膜，惨白长爪扣住脖颈狠狠一拧——视野骤然倾斜翻转，大片猩红顺着碎裂玻璃缓缓淌开……',
    hint: '惊动暗影追逐者后立刻跑向左右通道出口离开当前园区，甩上铁门即可摆脱追逐！',
    accentHex: '#e11d48',
    bgHex: '#0d0308',
    visualKind: 'neck_snap_crimson',
  },
};

const DEATH_STORAGE_KEY = 'dongdong_horror_death_codex_v1';
const LEGACY_DEATH_STORAGE_KEY = 'dongdong_horror_deaths_seen_v1';

function readStoredHorrorDeathIds(storageKey: string): HorrorDeathId[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is HorrorDeathId =>
        typeof id === 'string' && Object.prototype.hasOwnProperty.call(HORROR_DEATH_DEFS, id)
    );
  } catch {
    return [];
  }
}

export function loadHorrorDeaths(): HorrorDeathId[] {
  const merged = new Set<HorrorDeathId>(readStoredHorrorDeathIds(DEATH_STORAGE_KEY));
  for (const id of readStoredHorrorDeathIds(LEGACY_DEATH_STORAGE_KEY)) {
    merged.add(id);
  }
  return Array.from(merged);
}

export function recordHorrorDeath(id: HorrorDeathId): { deaths: HorrorDeathId[]; isNew: boolean } {
  const existing = loadHorrorDeaths();
  if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(HORROR_DEATH_DEFS, id)) {
    return { deaths: existing, isNew: false };
  }
  const isNew = !existing.includes(id);
  const next = isNew ? [...existing, id] : existing;
  try {
    localStorage.setItem(DEATH_STORAGE_KEY, JSON.stringify(next));
  } catch {
    return { deaths: existing, isNew: false };
  }
  return { deaths: next, isNew };
}

// ============================================================================
// Procedural Zero-Latency 16+ Horror SFX Synthesizer (100% Local WebAudio)
// ============================================================================

interface ActiveHorrorVoice {
  sources: AudioScheduledSourceNode[];
  gain: GainNode;
  nodes?: AudioNode[];
  release?: () => void;
}

class HorrorAudioEngine {
  private static readonly MAX_VOICES = 14;
  private static readonly ACTION_THROTTLE_MS = 35;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private activeVoices = 0;
  private activeTrackedVoices = new Set<ActiveHorrorVoice>();
  private voiceReleaseTimers = new Set<number>();
  private lastActionAt = new Map<string, number>();
  private hiddenSuspendedCtx = false;
  private disposeGen = 0;
  private pendingResumeFns: Array<{ fn: (ctx: AudioContext) => void; at: number }> = [];
  private resumePromiseActive = false;
  private visibilityCleanup: (() => void) | null = null;
  private volumeListenerCleanup: (() => void) | null = null;

  constructor() {
    this.bindVisibilityListener();
    this.bindVolumeListener();
  }

  private syncMasterGain(vol: number): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    const safeVol = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0));
    const now = this.ctx.currentTime;
    const param = this.masterGain.gain;
    try {
      param.cancelScheduledValues(now);
      param.setTargetAtTime(safeVol, now, 0.012);
    } catch {
      try {
        param.value = safeVol;
      } catch {
        // Ignore closed AudioParam errors
      }
    }
  }

  private bindVolumeListener(): void {
    if (typeof window === 'undefined' || this.volumeListenerCleanup) return;
    const onVolumeChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<number> | undefined)?.detail;
      const vol =
        typeof detail === 'number' && Number.isFinite(detail)
          ? Math.max(0, Math.min(1, detail))
          : this.vol();
      this.syncMasterGain(vol);
    };
    window.addEventListener('dongdong:sfx-volume-changed', onVolumeChanged);
    this.volumeListenerCleanup = () => {
      window.removeEventListener('dongdong:sfx-volume-changed', onVolumeChanged);
    };
  }

  private bindVisibilityListener(): void {
    if (typeof document === 'undefined' || this.visibilityCleanup) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (this.ctx && this.ctx.state === 'running') {
          const ctx = this.ctx;
          this.hiddenSuspendedCtx = true;
          try {
            const res = ctx.suspend();
            if (res && typeof res.then === 'function') {
              res
                .then(() => {
                  if (
                    typeof document !== 'undefined' &&
                    !document.hidden &&
                    this.ctx === ctx &&
                    (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
                  ) {
                    this.hiddenSuspendedCtx = false;
                    if (this.vol() > 0.001) {
                      try {
                        ctx.resume().catch(() => {});
                      } catch {
                        // Ignore resume errors
                      }
                    }
                  }
                })
                .catch(() => {});
            }
          } catch {
            // Ignore suspend errors
          }
        }
        return;
      }
      if (
        this.ctx &&
        this.hiddenSuspendedCtx &&
        (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') &&
        this.vol() > 0.001
      ) {
        this.hiddenSuspendedCtx = false;
        try {
          this.ctx.resume().catch(() => {});
        } catch {
          // Ignore resume errors
        }
      } else {
        this.hiddenSuspendedCtx = false;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const effVol = this.vol();
    if (effVol <= 0.001) return null;
    this.bindVisibilityListener();
    this.bindVolumeListener();
    let createdCtx: AudioContext | null = null;
    try {
      if (this.ctx && this.ctx.state === 'closed') {
        this.ctx = null;
        this.masterGain = null;
        this.compressor = null;
        this.whiteNoiseBuffer = null;
        this.brownNoiseBuffer = null;
        this.hiddenSuspendedCtx = false;
      }
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        createdCtx = new AudioCtx();
        const now = createdCtx.currentTime;
        const compressor = createdCtx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, now);
        compressor.knee.setValueAtTime(18, now);
        compressor.ratio.setValueAtTime(4, now);
        compressor.attack.setValueAtTime(0.004, now);
        compressor.release.setValueAtTime(0.16, now);
        const masterGain = createdCtx.createGain();
        masterGain.gain.setValueAtTime(effVol, now);
        masterGain.connect(compressor);
        compressor.connect(createdCtx.destination);
        this.ctx = createdCtx;
        this.masterGain = masterGain;
        this.compressor = compressor;
        createdCtx = null;
      } else {
        this.syncMasterGain(effVol);
      }
      if (
        !(typeof document !== 'undefined' && document.hidden) &&
        (this.ctx.state === 'suspended' ||
          (this.ctx.state as string) === 'interrupted')
      ) {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      if (createdCtx && createdCtx.state !== 'closed') {
        try {
          const closeRes = createdCtx.close();
          if (closeRes && typeof closeRes.catch === 'function') {
            void closeRes.catch(() => {});
          }
        } catch {
          // Ignore partial-init close errors
        }
      }
      return null;
    }
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  private withRunningCtx(
    ctx: AudioContext | null,
    fn: (runningCtx: AudioContext) => void
  ): void {
    if (!ctx || ctx !== this.ctx || ctx.state === 'closed') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (ctx.state === 'running') {
      fn(ctx);
      return;
    }
    if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
      // Keep a tiny capped queue (max 3) so synchronous composite SFX layers never overwrite each other on resume
      this.pendingResumeFns.push({ fn, at: Date.now() });
      if (this.pendingResumeFns.length > 3) {
        this.pendingResumeFns.shift();
      }
      if (this.resumePromiseActive) return;
      const gen = this.disposeGen;
      this.resumePromiseActive = true;
      try {
        ctx
          .resume()
          .then(() => {
            this.resumePromiseActive = false;
            const queued = this.pendingResumeFns.splice(0);
            if (
              this.disposeGen === gen &&
              this.ctx === ctx &&
              this.masterGain !== null &&
              !(typeof document !== 'undefined' && document.hidden) &&
              ctx.state === 'running' &&
              this.vol() > 0.001
            ) {
              const nowMs = Date.now();
              for (const item of queued) {
                if (nowMs - item.at <= 300) {
                  item.fn(ctx);
                }
              }
            }
          })
          .catch(() => {
            this.resumePromiseActive = false;
            this.pendingResumeFns.length = 0;
          });
      } catch {
        this.resumePromiseActive = false;
        this.pendingResumeFns.length = 0;
      }
    }
  }

  private clearVoiceReleaseTimers(): void {
    if (typeof window !== 'undefined') {
      for (const id of this.voiceReleaseTimers) {
        window.clearTimeout(id);
      }
    }
    this.voiceReleaseTimers.clear();
  }

  /** Cleanly fades out and stops all currently scheduled horror SFX voices. */
  public stopAll(fadeSec = 0.03): void {
    this.pendingResumeFns.length = 0;
    if (this.activeTrackedVoices.size === 0) return;
    const ctx = this.ctx;
    const hasLiveCtx = Boolean(ctx && ctx.state !== 'closed');
    const isRunning = Boolean(hasLiveCtx && ctx && ctx.state === 'running');
    const now = hasLiveCtx && ctx ? ctx.currentTime : 0;
    const safeFade = Number.isFinite(fadeSec) ? Math.max(0, fadeSec) : 0.03;
    const immediateTeardown = !isRunning || safeFade <= 0;
    const voices = Array.from(this.activeTrackedVoices);
    this.activeTrackedVoices.clear();
    for (const voice of voices) {
      try {
        if (hasLiveCtx) {
          const param = voice.gain.gain;
          const current = Math.max(0.0001, Number.isFinite(param.value) ? param.value : 0.0001);
          param.cancelScheduledValues(now);
          if (immediateTeardown) {
            param.setValueAtTime(0.0001, now);
          } else {
            param.setValueAtTime(current, now);
            param.linearRampToValueAtTime(0.0001, now + safeFade);
          }
        }
      } catch {
        // Ignore gain fade errors
      }
      for (const src of voice.sources) {
        if (immediateTeardown) {
          src.onended = null;
        }
        try {
          if (!immediateTeardown) {
            src.stop(now + safeFade + 0.005);
          } else {
            src.stop();
          }
        } catch {
          // Already stopped
        }
        if (immediateTeardown) {
          try {
            src.disconnect();
          } catch {
            // Ignore disconnect errors
          }
        }
      }
      if (immediateTeardown) {
        if (voice.nodes) {
          for (const node of voice.nodes) {
            try {
              node.disconnect();
            } catch {
              // Ignore disconnect errors
            }
          }
        }
        try {
          voice.gain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
      voice.release?.();
    }
  }

  /** Releases listeners, master bus, and closes the horror theater AudioContext. */
  public dispose(): void {
    this.disposeGen += 1;
    this.pendingResumeFns.length = 0;
    this.resumePromiseActive = false;
    this.stopAll(0);
    this.clearVoiceReleaseTimers();
    this.activeVoices = 0;
    this.lastActionAt.clear();
    this.whiteNoiseBuffer = null;
    this.brownNoiseBuffer = null;
    if (this.volumeListenerCleanup) {
      this.volumeListenerCleanup();
      this.volumeListenerCleanup = null;
    }
    if (this.visibilityCleanup) {
      this.visibilityCleanup();
      this.visibilityCleanup = null;
    }
    this.hiddenSuspendedCtx = false;
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.masterGain = null;
    }
    if (this.compressor) {
      try {
        this.compressor.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.compressor = null;
    }
    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      if (ctxToClose.state !== 'closed') {
        try {
          void ctxToClose.close().catch(() => {});
        } catch {
          // Ignore teardown errors
        }
      }
    }
  }

  private shouldThrottle(action: string, minGapMs = HorrorAudioEngine.ACTION_THROTTLE_MS): boolean {
    const nowMs = Date.now();
    const prev = this.lastActionAt.get(action) ?? 0;
    if (nowMs - prev < minGapMs) return true;
    this.lastActionAt.set(action, nowMs);
    return false;
  }

  private tryAcquireVoice(durationSec: number): (() => void) | null {
    if (this.activeVoices >= HorrorAudioEngine.MAX_VOICES) return null;
    this.activeVoices += 1;
    let released = false;
    let timerId: number | null = null;
    const release = () => {
      if (released) return;
      released = true;
      if (timerId !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerId);
        this.voiceReleaseTimers.delete(timerId);
        timerId = null;
      }
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
    if (typeof window !== 'undefined') {
      const safetyMs = Math.max(150, Math.ceil((Math.max(0.05, durationSec) + 0.35) * 1000));
      timerId = window.setTimeout(() => {
        if (timerId !== null) {
          this.voiceReleaseTimers.delete(timerId);
          timerId = null;
        }
        release();
      }, safetyMs);
      this.voiceReleaseTimers.add(timerId);
    }
    return release;
  }

  private getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.whiteNoiseBuffer && this.whiteNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.whiteNoiseBuffer;
    }
    const sampleCount = Math.max(1024, Math.floor(ctx.sampleRate * 2.0));
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = buf;
    return buf;
  }

  private getBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.brownNoiseBuffer && this.brownNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.brownNoiseBuffer;
    }
    const sampleCount = Math.max(1024, Math.floor(ctx.sampleRate * 3.2));
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < sampleCount; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      const grit = i % 19 === 0 ? white * 0.28 : 0;
      data[i] = Math.max(-1, Math.min(1, last * 4.2 + grit));
    }
    this.brownNoiseBuffer = buf;
    return buf;
  }

  private disconnectOnEnded(
    source: AudioScheduledSourceNode,
    nodes: AudioNode[],
    onRelease?: () => void,
    trackedVoice?: ActiveHorrorVoice
  ): void {
    if (trackedVoice) {
      trackedVoice.nodes = nodes;
    }
    source.onended = () => {
      if (trackedVoice) {
        this.activeTrackedVoices.delete(trackedVoice);
      }
      onRelease?.();
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
    };
  }

  private vol(): number {
    return Math.max(0, Math.min(1, soundEngine.getEffectiveSfxVolume()));
  }

  /** Crisp tactile stone / brass switch button click (`咔嗒`). */
  playButtonPress(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('buttonPress')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      const release = this.tryAcquireVoice(0.08);
      if (!release) return;
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.34;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(620, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.055);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(v, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        osc.connect(gain);
        gain.connect(dest);
        const voice: ActiveHorrorVoice = { sources: [osc], gain, release };
        this.disconnectOnEnded(osc, [osc, gain], release, voice);
        osc.start(now);
        osc.stop(now + 0.07);
        this.activeTrackedVoices.add(voice);
      } catch {
        release();
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Crisp parchment / diary / letter page rustle (`沙沙`). */
  playPaperRustle(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('paperRustle')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      const release = this.tryAcquireVoice(0.18);
      if (!release) return;
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const dur = 0.16;
        const buf = this.getWhiteNoiseBuffer(ctx);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(2800, now);
        hp.Q.setValueAtTime(1.1, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(scale * 0.2, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(hp);
        hp.connect(gain);
        gain.connect(dest);
        const voice: ActiveHorrorVoice = { sources: [src], gain, release };
        this.disconnectOnEnded(src, [src, hp, gain], release, voice);
        src.start(now, Math.random() * 1.4);
        src.stop(now + dur + 0.02);
        this.activeTrackedVoices.add(voice);
      } catch {
        release();
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Crystalline glass / porcelain / prism clink (`叮——`). */
  playGlassChime(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('glassChime')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.22;
        for (const [freq, decay] of [
          [1760, 0.36],
          [2637, 0.24],
        ] as const) {
          const release = this.tryAcquireVoice(decay + 0.03);
          if (!release) break;
          try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(v, now + 0.005);
            gain.gain.exponentialRampToValueAtTime(0.001, now + decay);
            osc.connect(gain);
            gain.connect(dest);
            const voice: ActiveHorrorVoice = { sources: [osc], gain, release };
            this.disconnectOnEnded(osc, [osc, gain], release, voice);
            osc.start(now);
            osc.stop(now + decay + 0.02);
            this.activeTrackedVoices.add(voice);
          } catch {
            release();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Resonant brass bell / iron bulkhead / wind-chime metallic clank (`铛！`). */
  playMetalClank(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('metalClank')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.28;
        for (const [freq, amp, decay] of [
          [440, 0.7, 0.42],
          [662, 0.45, 0.34],
          [1188, 0.25, 0.22],
        ] as const) {
          const release = this.tryAcquireVoice(decay + 0.04);
          if (!release) break;
          try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(v * amp, now + 0.005);
            gain.gain.exponentialRampToValueAtTime(0.001, now + decay);
            osc.connect(gain);
            gain.connect(dest);
            const voice: ActiveHorrorVoice = { sources: [osc], gain, release };
            this.disconnectOnEnded(osc, [osc, gain], release, voice);
            osc.start(now);
            osc.stop(now + decay + 0.03);
            this.activeTrackedVoices.add(voice);
          } catch {
            release();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Satisfying 3-pin tumbler click + brass bolt snap (`咔-咔-咔哒！`) when unlocking locks/safes. */
  playLockUnlock(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('lockUnlock')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.34;
        for (const [offset, freq] of [
          [0, 920],
          [0.09, 1080],
          [0.18, 520],
        ] as const) {
          const release = this.tryAcquireVoice(offset + 0.09);
          if (!release) break;
          try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = offset > 0.15 ? 'sawtooth' : 'square';
            osc.frequency.setValueAtTime(freq, now + offset);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + offset + 0.06);
            gain.gain.setValueAtTime(0.0001, now + offset);
            gain.gain.linearRampToValueAtTime(
              v * (offset > 0.15 ? 0.85 : 0.42),
              now + offset + 0.005
            );
            gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.075);
            osc.connect(gain);
            gain.connect(dest);
            const voice: ActiveHorrorVoice = { sources: [osc], gain, release };
            this.disconnectOnEnded(osc, [osc, gain], release, voice);
            osc.start(now + offset);
            osc.stop(now + offset + 0.085);
            this.activeTrackedVoices.add(voice);
          } catch {
            release();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Eerie oak room door creak + latch click (`吱呀——咔`) when passing between horror rooms. */
  playWoodDoorCreak(): void {
    this.playCreak();
    this.playButtonPress();
  }

  /** Heavy iron lever pull: crisp mechanical ratchet click + weighty metallic clunk (`咔哒——哐！`). */
  playLeverPull(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('leverPull')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.42;

        // 1. Initial brass ratchet release tick
        const tickRelease = this.tryAcquireVoice(0.06);
        if (tickRelease) {
          try {
            const tick = ctx.createOscillator();
            const tickGain = ctx.createGain();
            tick.type = 'square';
            tick.frequency.setValueAtTime(880, now);
            tick.frequency.exponentialRampToValueAtTime(320, now + 0.04);
            tickGain.gain.setValueAtTime(0.0001, now);
            tickGain.gain.linearRampToValueAtTime(v * 0.45, now + 0.005);
            tickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
            tick.connect(tickGain);
            tickGain.connect(dest);
            const tickVoice: ActiveHorrorVoice = { sources: [tick], gain: tickGain, release: tickRelease };
            this.disconnectOnEnded(tick, [tick, tickGain], tickRelease, tickVoice);
            tick.start(now);
            tick.stop(now + 0.05);
            this.activeTrackedVoices.add(tickVoice);
          } catch {
            tickRelease();
          }
        }

        // 2. Heavy iron lever throw clunk at +0.14s
        const clunkRelease = this.tryAcquireVoice(0.4);
        if (clunkRelease) {
          try {
            const clunk = ctx.createOscillator();
            const clunkGain = ctx.createGain();
            clunk.type = 'sawtooth';
            clunk.frequency.setValueAtTime(170, now + 0.14);
            clunk.frequency.exponentialRampToValueAtTime(52, now + 0.34);
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(520, now + 0.14);
            clunkGain.gain.setValueAtTime(0.001, now + 0.14);
            clunkGain.gain.linearRampToValueAtTime(v * 0.85, now + 0.155);
            clunkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
            clunk.connect(lp);
            lp.connect(clunkGain);
            clunkGain.connect(dest);
            const clunkVoice: ActiveHorrorVoice = { sources: [clunk], gain: clunkGain, release: clunkRelease };
            this.disconnectOnEnded(clunk, [clunk, lp, clunkGain], clunkRelease, clunkVoice);
            clunk.start(now + 0.14);
            clunk.stop(now + 0.38);
            this.activeTrackedVoices.add(clunkVoice);
          } catch {
            clunkRelease();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /**
   * Deep rumbling stone/oak/iron sliding roar (`轰隆隆隆……`) for sliding bookshelves,
   * opening cellar hatches, rolling 1896 wine casks, and parting watertight bulkhead doors!
   */
  playHeavyStoneSlide(durationSec = 1.8): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('heavyStoneSlide')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.44;
        const safeDuration = Number.isFinite(durationSec) ? durationSec : 1.8;
        const dur = Math.max(0.8, Math.min(3.2, safeDuration));

        // 1. Filtered rolling noise bed (cached brown-noise rumble)
        const noiseRelease = this.tryAcquireVoice(dur + 0.05);
        if (noiseRelease) {
          try {
            const buf = this.getBrownNoiseBuffer(ctx);
            const noise = ctx.createBufferSource();
            noise.buffer = buf;
            noise.loop = true;
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(210, now);
            lp.frequency.linearRampToValueAtTime(145, now + dur);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(v, now + 0.18);
            gain.gain.setValueAtTime(v * 0.88, now + dur * 0.72);
            gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
            noise.connect(lp);
            lp.connect(gain);
            gain.connect(dest);
            const noiseVoice: ActiveHorrorVoice = { sources: [noise], gain, release: noiseRelease };
            this.disconnectOnEnded(noise, [noise, lp, gain], noiseRelease, noiseVoice);
            noise.start(now, Math.random() * 1.5);
            noise.stop(now + dur + 0.02);
            this.activeTrackedVoices.add(noiseVoice);
          } catch {
            noiseRelease();
          }
        }

        // 2. Sub-bass mechanical vibration oscillator (52Hz -> 38Hz)
        const subRelease = this.tryAcquireVoice(dur + 0.06);
        if (subRelease) {
          try {
            const sub = ctx.createOscillator();
            const subGain = ctx.createGain();
            sub.type = 'triangle';
            sub.frequency.setValueAtTime(52, now);
            sub.frequency.linearRampToValueAtTime(38, now + dur);
            subGain.gain.setValueAtTime(0.001, now);
            subGain.gain.linearRampToValueAtTime(v * 0.55, now + 0.15);
            subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
            sub.connect(subGain);
            subGain.connect(dest);
            const subVoice: ActiveHorrorVoice = { sources: [sub], gain: subGain, release: subRelease };
            this.disconnectOnEnded(sub, [sub, subGain], subRelease, subVoice);
            sub.start(now);
            sub.stop(now + dur + 0.05);
            this.activeTrackedVoices.add(subVoice);
          } catch {
            subRelease();
          }
        }

        // 3. Final heavy mechanical lock thud at end of slide
        const thudRelease = this.tryAcquireVoice(dur * 0.86 + 0.26);
        if (thudRelease) {
          try {
            const thudTime = now + dur * 0.86;
            const thud = ctx.createOscillator();
            const thudGain = ctx.createGain();
            thud.type = 'sine';
            thud.frequency.setValueAtTime(92, thudTime);
            thud.frequency.exponentialRampToValueAtTime(32, thudTime + 0.2);
            thudGain.gain.setValueAtTime(0.0001, thudTime);
            thudGain.gain.linearRampToValueAtTime(v * 0.8, thudTime + 0.005);
            thudGain.gain.exponentialRampToValueAtTime(0.001, thudTime + 0.22);
            thud.connect(thudGain);
            thudGain.connect(dest);
            const thudVoice: ActiveHorrorVoice = { sources: [thud], gain: thudGain, release: thudRelease };
            this.disconnectOnEnded(thud, [thud, thudGain], thudRelease, thudVoice);
            thud.start(thudTime);
            thud.stop(thudTime + 0.24);
            this.activeTrackedVoices.add(thudVoice);
          } catch {
            thudRelease();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Metallic iron chain & portcullis gate grinding upward (`咔嚓——哗啦啦！`). */
  playMetalGateLift(durationSec = 1.7): void {
    if (this.shouldThrottle('metalGateLift')) return;
    const safeDuration = Number.isFinite(durationSec)
      ? Math.max(0.8, Math.min(3.2, durationSec))
      : 1.7;
    this.playHeavyStoneSlide(safeDuration);
    const baseVol = this.vol();
    if (baseVol <= 0.001) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.18;
        // Periodic iron chain link clinks while lifting
        for (let i = 0; i < 6; i++) {
          const offset = 0.12 + i * (safeDuration * 0.13);
          const release = this.tryAcquireVoice(offset + 0.09);
          if (!release) break;
          try {
            const t0 = now + offset;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(760 + (i % 2) * 140, t0);
            osc.frequency.exponentialRampToValueAtTime(310, t0 + 0.06);
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.linearRampToValueAtTime(v, t0 + 0.005);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.075);
            osc.connect(gain);
            gain.connect(dest);
            const voice: ActiveHorrorVoice = { sources: [osc], gain, release };
            this.disconnectOnEnded(osc, [osc, gain], release, voice);
            osc.start(t0);
            osc.stop(t0 + 0.08);
            this.activeTrackedVoices.add(voice);
          } catch {
            release();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Deep pounding 44Hz cardiac double-thump when nearing a forbidden trap. */
  playHeartbeat(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('heartbeat')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.45;
        for (const [offset, peak] of [
          [0, v],
          [0.22, v * 0.72],
        ] as const) {
          const release = this.tryAcquireVoice(offset + 0.22);
          if (!release) break;
          try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(56, now + offset);
            osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.16);
            gain.gain.setValueAtTime(0.001, now + offset);
            gain.gain.linearRampToValueAtTime(peak, now + offset + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.19);
            osc.connect(gain);
            gain.connect(dest);
            const voice: ActiveHorrorVoice = { sources: [osc], gain, release };
            this.disconnectOnEnded(osc, [osc, gain], release, voice);
            osc.start(now + offset);
            osc.stop(now + offset + 0.21);
            this.activeTrackedVoices.add(voice);
          } catch {
            release();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Gritty pitch-bent door / bookshelf / metal hinge groan. */
  playCreak(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('creak')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      const release = this.tryAcquireVoice(0.6);
      if (!release) return;
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.22;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc1.type = 'sawtooth';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(165, now);
        osc1.frequency.exponentialRampToValueAtTime(78, now + 0.52);
        osc2.frequency.setValueAtTime(173, now);
        osc2.frequency.exponentialRampToValueAtTime(84, now + 0.52);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(420, now);
        filter.Q.setValueAtTime(4.5, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(v, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        const creakVoice: ActiveHorrorVoice = { sources: [osc1, osc2], gain, release };
        this.disconnectOnEnded(osc2, [osc2]);
        this.disconnectOnEnded(osc1, [osc1, osc2, filter, gain], release, creakVoice);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.58);
        osc2.stop(now + 0.58);
        this.activeTrackedVoices.add(creakVoice);
      } catch {
        release();
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Ominous detuned midnight iron bell toll. */
  playClockToll(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('clockToll')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.28;
        const partials = [146.8, 293.6, 311.1, 466.2];
        partials.forEach((freq, idx) => {
          const release = this.tryAcquireVoice(1.48);
          if (!release) return;
          try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = idx === 0 ? 'sine' : 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(v / (idx + 1.2), now + 0.005);
            gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.4 - idx * 0.18);
            osc.connect(gain);
            gain.connect(dest);
            const voice: ActiveHorrorVoice = { sources: [osc], gain, release };
            this.disconnectOnEnded(osc, [osc, gain], release, voice);
            osc.start(now);
            osc.stop(now + 1.45);
            this.activeTrackedVoices.add(voice);
          } catch {
            release();
          }
        });
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Ghostly bandpass-filtered static radio/whisper burst. */
  playStaticBurst(durationSec = 0.28): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('staticBurst')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      const safeDuration = Number.isFinite(durationSec) ? durationSec : 0.28;
      const dur = Math.max(0.04, Math.min(2.0, safeDuration));
      const release = this.tryAcquireVoice(dur + 0.04);
      if (!release) return;
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const buf = this.getWhiteNoiseBuffer(ctx);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1600, now);
        filter.Q.setValueAtTime(2.2, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(scale * 0.22, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        const voice: ActiveHorrorVoice = { sources: [src], gain, release };
        this.disconnectOnEnded(src, [src, filter, gain], release, voice);
        src.start(now, Math.random() * 1.4);
        src.stop(now + dur + 0.02);
        this.activeTrackedVoices.add(voice);
      } catch {
        release();
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Chilling low warning drone when touching or hovering near a taboo mechanism. */
  playTabooWarning(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('tabooWarning')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.24;
        for (const freq of [92, 98.5, 130.8]) {
          const release = this.tryAcquireVoice(0.62);
          if (!release) break;
          try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, now);
            osc.frequency.linearRampToValueAtTime(freq * 0.88, now + 0.55);
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(340, now);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(v * 0.45, now + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
            osc.connect(lp);
            lp.connect(gain);
            gain.connect(dest);
            const voice: ActiveHorrorVoice = { sources: [osc], gain, release };
            this.disconnectOnEnded(osc, [osc, lp, gain], release, voice);
            osc.start(now);
            osc.stop(now + 0.6);
            this.activeTrackedVoices.add(voice);
          } catch {
            release();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /**
   * Dead-silence psychological horror buildup (0.0s - 0.82s before the strike):
   * oppressive 38Hz dark-room pressure hum + single slow heartbeat + detuned music-box drop.
   */
  playJumpscareBuildup(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('jumpscareBuildup')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.36;

        // 1. Suffocating 38Hz sub-room pressure hum
        const humRelease = this.tryAcquireVoice(0.88);
        if (humRelease) {
          try {
            const hum = ctx.createOscillator();
            const humGain = ctx.createGain();
            hum.type = 'sine';
            hum.frequency.setValueAtTime(42, now);
            hum.frequency.linearRampToValueAtTime(34, now + 0.82);
            humGain.gain.setValueAtTime(0.001, now);
            humGain.gain.linearRampToValueAtTime(v * 0.68, now + 0.24);
            humGain.gain.setValueAtTime(v * 0.72, now + 0.76);
            humGain.gain.exponentialRampToValueAtTime(0.001, now + 0.84);
            hum.connect(humGain);
            humGain.connect(dest);
            const humVoice: ActiveHorrorVoice = { sources: [hum], gain: humGain, release: humRelease };
            this.disconnectOnEnded(hum, [hum, humGain], humRelease, humVoice);
            hum.start(now);
            hum.stop(now + 0.86);
            this.activeTrackedVoices.add(humVoice);
          } catch {
            humRelease();
          }
        }

        // 2. Single eerie slow heartbeat thump at 0.25s
        const beatRelease = this.tryAcquireVoice(0.5);
        if (beatRelease) {
          try {
            const beat = ctx.createOscillator();
            const beatGain = ctx.createGain();
            beat.type = 'sine';
            beat.frequency.setValueAtTime(64, now + 0.22);
            beat.frequency.exponentialRampToValueAtTime(28, now + 0.42);
            beatGain.gain.setValueAtTime(0.001, now + 0.22);
            beatGain.gain.linearRampToValueAtTime(v * 0.9, now + 0.25);
            beatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
            beat.connect(beatGain);
            beatGain.connect(dest);
            const beatVoice: ActiveHorrorVoice = { sources: [beat], gain: beatGain, release: beatRelease };
            this.disconnectOnEnded(beat, [beat, beatGain], beatRelease, beatVoice);
            beat.start(now + 0.22);
            beat.stop(now + 0.48);
            this.activeTrackedVoices.add(beatVoice);
          } catch {
            beatRelease();
          }
        }

        // 3. Creepy detuned music-box note bending flat into dead silence
        const boxRelease = this.tryAcquireVoice(0.78);
        if (boxRelease) {
          try {
            const box = ctx.createOscillator();
            const boxGain = ctx.createGain();
            box.type = 'triangle';
            box.frequency.setValueAtTime(1244.5, now + 0.08); // D#6
            box.frequency.exponentialRampToValueAtTime(1158, now + 0.68); // eerie downward sag
            boxGain.gain.setValueAtTime(0.001, now + 0.08);
            boxGain.gain.linearRampToValueAtTime(v * 0.24, now + 0.11);
            boxGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
            box.connect(boxGain);
            boxGain.connect(dest);
            const boxVoice: ActiveHorrorVoice = { sources: [box], gain: boxGain, release: boxRelease };
            this.disconnectOnEnded(box, [box, boxGain], boxRelease, boxVoice);
            box.start(now + 0.08);
            box.stop(now + 0.75);
            this.activeTrackedVoices.add(boxVoice);
          } catch {
            boxRelease();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /** Sharp dry bone-snap crack + crimson splatter impact for neck-snap chase death CG. */
  playBoneSnap(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('boneSnap')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.56;
        const buf = this.getWhiteNoiseBuffer(ctx);

        // 1. Crisp snapping bone crack (two ultra-short bandpass impulses 48ms apart)
        for (const [offset, freq] of [
          [0, 1450],
          [0.048, 920],
        ] as const) {
          const dur = 0.065;
          const release = this.tryAcquireVoice(offset + dur + 0.02);
          if (!release) break;
          try {
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.loop = true;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(freq, now + offset);
            bp.Q.setValueAtTime(2.8, now + offset);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, now + offset);
            g.gain.linearRampToValueAtTime(v * 1.15, now + offset + 0.005);
            g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
            src.connect(bp);
            bp.connect(g);
            g.connect(dest);
            const crackVoice: ActiveHorrorVoice = { sources: [src], gain: g, release };
            this.disconnectOnEnded(src, [src, bp, g], release, crackVoice);
            src.start(now + offset, Math.random() * 1.4);
            src.stop(now + offset + dur + 0.015);
            this.activeTrackedVoices.add(crackVoice);
          } catch {
            release();
          }
        }

        // 2. Heavy wet splatter + floor collapse thud
        const thudRelease = this.tryAcquireVoice(0.5);
        if (thudRelease) {
          try {
            const thud = ctx.createOscillator();
            const tg = ctx.createGain();
            thud.type = 'sine';
            thud.frequency.setValueAtTime(86, now + 0.08);
            thud.frequency.exponentialRampToValueAtTime(24, now + 0.42);
            tg.gain.setValueAtTime(0.0001, now + 0.08);
            tg.gain.linearRampToValueAtTime(v * 0.9, now + 0.085);
            tg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
            thud.connect(tg);
            tg.connect(dest);
            const thudVoice: ActiveHorrorVoice = { sources: [thud], gain: tg, release: thudRelease };
            this.disconnectOnEnded(thud, [thud, tg], thudRelease, thudVoice);
            thud.start(now + 0.08);
            thud.stop(now + 0.48);
            this.activeTrackedVoices.add(thudVoice);
          } catch {
            thudRelease();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }

  /**
   * 16+ PSYCHOLOGICAL HORROR JUMPSCARE STRIKE:
   * Chest-punch 34Hz slam + analog-clipped waveshaped dissonant shriek +
   * metallic fingernail-scrape harmonic + jagged VHS static rip!
   */
  playJumpscareStinger(): void {
    const baseVol = this.vol();
    if (baseVol <= 0.001 || this.shouldThrottle('jumpscareStinger')) return;
    this.withRunningCtx(this.getCtx(), (ctx) => {
      try {
        const now = ctx.currentTime;
        const dest = this.getOutputNode(ctx);
        const scale = this.masterGain ? 1 : baseVol;
        const v = scale * 0.52;

        // Shared soft-clipping distortion curve for terrifying analog VHS shriek bite
        const shaper = ctx.createWaveShaper();
        const curve = new Float32Array(256);
        for (let i = 0; i < 256; i++) {
          const x = (i * 2) / 256 - 1;
          curve[i] = Math.tanh(x * 5.2);
        }
        shaper.curve = curve;
        const masterLim = ctx.createGain();
        masterLim.gain.setValueAtTime(0.0001, now);
        masterLim.gain.linearRampToValueAtTime(v * 0.72, now + 0.005);
        masterLim.gain.exponentialRampToValueAtTime(0.001, now + 1.08);
        shaper.connect(masterLim);
        masterLim.connect(dest);

        // 1. Violent 34Hz chest-slam impact
        const subRelease = this.tryAcquireVoice(0.6);
        if (subRelease) {
          try {
            const sub = ctx.createOscillator();
            const subGain = ctx.createGain();
            sub.type = 'sine';
            sub.frequency.setValueAtTime(128, now);
            sub.frequency.exponentialRampToValueAtTime(24, now + 0.48);
            subGain.gain.setValueAtTime(0.0001, now);
            subGain.gain.linearRampToValueAtTime(v * 1.25, now + 0.005);
            subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
            sub.connect(subGain);
            subGain.connect(dest);
            const subVoice: ActiveHorrorVoice = { sources: [sub], gain: subGain, release: subRelease };
            this.disconnectOnEnded(sub, [sub, subGain], subRelease, subVoice);
            sub.start(now);
            sub.stop(now + 0.58);
            this.activeTrackedVoices.add(subVoice);
          } catch {
            subRelease();
          }
        }

        // 2. Razor-sharp distorted horror shriek cluster (screaming formant + minor-2nd clash)
        const freqs = [466.16, 493.88, 698.46, 739.99, 1396.91, 1975.53];
        let remainingShriekVoices = 0;
        freqs.forEach((f, idx) => {
          const release = this.tryAcquireVoice(1.02);
          if (!release) return;
          remainingShriekVoices += 1;
          try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const bp = ctx.createBiquadFilter();
            osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
            osc.frequency.setValueAtTime(f * (idx > 3 ? 1.12 : 1), now);
            osc.frequency.exponentialRampToValueAtTime(
              f * (idx % 2 === 0 ? 0.82 : 1.18),
              now + 0.92
            );
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(f * 1.35, now);
            bp.Q.setValueAtTime(2.6, now);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.28, now + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
            osc.connect(bp);
            bp.connect(gain);
            gain.connect(shaper);
            const shriekVoice: ActiveHorrorVoice = {
              sources: [osc],
              gain,
              nodes: [osc, bp, gain, shaper, masterLim],
              release,
            };
            osc.onended = () => {
              this.activeTrackedVoices.delete(shriekVoice);
              release();
              for (const node of [osc, bp, gain]) {
                try {
                  node.disconnect();
                } catch {
                  // Ignore disconnect errors
                }
              }
              remainingShriekVoices -= 1;
              if (remainingShriekVoices <= 0) {
                for (const sharedNode of [shaper, masterLim]) {
                  try {
                    sharedNode.disconnect();
                  } catch {
                    // Ignore disconnect errors
                  }
                }
              }
            };
            osc.start(now);
            osc.stop(now + 1.0);
            this.activeTrackedVoices.add(shriekVoice);
          } catch {
            release();
            remainingShriekVoices -= 1;
          }
        });
        if (remainingShriekVoices <= 0) {
          for (const sharedNode of [shaper, masterLim]) {
            try {
              sharedNode.disconnect();
            } catch {
              // Ignore disconnect errors
            }
          }
        }

        // 3. Harsh jagged VHS static tear & glass-slam burst (cached white noise)
        const dur = 0.62;
        const noiseRelease = this.tryAcquireVoice(dur + 0.04);
        if (noiseRelease) {
          try {
            const buf = this.getWhiteNoiseBuffer(ctx);
            const noise = ctx.createBufferSource();
            noise.buffer = buf;
            noise.loop = true;
            const hp = ctx.createBiquadFilter();
            hp.type = 'bandpass';
            hp.frequency.setValueAtTime(2100, now);
            hp.frequency.linearRampToValueAtTime(880, now + dur);
            hp.Q.setValueAtTime(1.1, now);
            const ng = ctx.createGain();
            ng.gain.setValueAtTime(0.0001, now);
            ng.gain.linearRampToValueAtTime(v * 0.65, now + 0.005);
            ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
            noise.connect(hp);
            hp.connect(ng);
            ng.connect(dest);
            const noiseVoice: ActiveHorrorVoice = { sources: [noise], gain: ng, release: noiseRelease };
            this.disconnectOnEnded(noise, [noise, hp, ng], noiseRelease, noiseVoice);
            noise.start(now, Math.random() * 1.2);
            noise.stop(now + dur + 0.02);
            this.activeTrackedVoices.add(noiseVoice);
          } catch {
            noiseRelease();
          }
        }
      } catch {
        // Guard against WebAudio InvalidStateError
      }
    });
  }
}

export const horrorAudio = new HorrorAudioEngine();

// ============================================================================
// 16+ Atmospheric Horror Canvas Grading Overlay (ZERO shadowBlur!)
// ============================================================================

export function renderHorrorAtmosphereOverlay(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  options: {
    stageW?: number;
    stageH?: number;
    /** 0..1 tension level (0.35 baseline eerie, 0.8+ high dread near taboo traps, 0 on dawn) */
    dreadLevel?: number;
    /** Accent tint for subtle creeping fog / vignette pulse */
    tint?: 'crimson' | 'abyss' | 'spectral' | 'frost';
    /** Occasional eerie voltage/lantern flicker */
    enableFlicker?: boolean;
    /** Optional override for reduced-motion gating (defaults to OS prefers-reduced-motion) */
    reducedMotion?: boolean;
  } = {}
): void {
  const w = options.stageW ?? 640;
  const h = options.stageH ?? 360;
  if (
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    w <= 0 ||
    h <= 0 ||
    (ctx.canvas && (ctx.canvas.width <= 0 || ctx.canvas.height <= 0))
  ) {
    return;
  }
  const safeTimeSec = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  const dreadRaw = options.dreadLevel ?? 0.48;
  const dread = Number.isFinite(dreadRaw) ? Math.max(0, Math.min(1, dreadRaw)) : 0;
  if (dread <= 0.02) return;
  const reducedMotion = options.reducedMotion ?? isPixelcoreReducedMotion();

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. Deep dark perimeter vignette strips (stepped layered alpha, zero shadowBlur)
    const edgeLayers = [
      { inset: 0, thickness: 18, alpha: 0.34 * dread },
      { inset: 18, thickness: 22, alpha: 0.18 * dread },
      { inset: 40, thickness: 24, alpha: 0.08 * dread },
    ];
    for (const layer of edgeLayers) {
      ctx.fillStyle = `rgba(3, 4, 10, ${layer.alpha.toFixed(3)})`;
      // Top & bottom
      ctx.fillRect(layer.inset, layer.inset, w - layer.inset * 2, layer.thickness);
      ctx.fillRect(layer.inset, h - layer.inset - layer.thickness, w - layer.inset * 2, layer.thickness);
      // Left & right
      ctx.fillRect(
        layer.inset,
        layer.inset + layer.thickness,
        layer.thickness,
        h - (layer.inset + layer.thickness) * 2
      );
      ctx.fillRect(
        w - layer.inset - layer.thickness,
        layer.inset + layer.thickness,
        layer.thickness,
        h - (layer.inset + layer.thickness) * 2
      );
    }

    // 2. Subtle creeping low-lying floor mist wisps
    const tintRgb =
      options.tint === 'crimson'
        ? '153, 27, 27'
        : options.tint === 'abyss'
          ? '14, 116, 144'
          : options.tint === 'frost'
            ? '56, 189, 248'
            : '109, 40, 217';

    for (let i = 0; i < 5; i++) {
      const drift = ((safeTimeSec * (11 + i * 3) + i * 140) % (w + 180)) - 90;
      const bandY = h - 38 - (i % 3) * 14 + Math.sin(safeTimeSec * 0.9 + i) * 3;
      ctx.fillStyle = `rgba(${tintRgb}, ${(0.075 * dread).toFixed(3)})`;
      ctx.fillRect(Math.round(drift), Math.round(bandY), 110 + (i % 2) * 35, 10);
      ctx.fillRect(Math.round(drift + 16), Math.round(bandY - 4), 76, 6);
    }

    // 3. Occasional chilling voltage / lantern micro-flicker (gated under reduced motion)
    if (options.enableFlicker !== false && !reducedMotion) {
      const cycle = safeTimeSec % 8.4;
      const isFlicker =
        (cycle > 3.1 && cycle < 3.19) ||
        (cycle > 3.24 && cycle < 3.31) ||
        (cycle > 7.62 && cycle < 7.69);
      if (isFlicker) {
        ctx.fillStyle = `rgba(4, 2, 10, ${(0.42 * dread).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        // Faint horizontal static glitch tear
        const tearY = Math.floor(((safeTimeSec * 317) % Math.max(1, h - 24)) + 12);
        ctx.fillStyle = `rgba(${tintRgb}, ${(0.24 * dread).toFixed(3)})`;
        ctx.fillRect(0, tearY, w, 2);
      }
    }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 16+ Gritty Horror Environmental Details (Dried Bloodstains, Scratches,
// Cobwebs, Shadow Eyes & Warning Cracks — Pure Integer Pixel Art, ZERO Blur!)
// ============================================================================

export interface HorrorSceneGrimeConfig {
  /** Logical coordinates for dark dried crimson stains / drips on floor or wall */
  bloodstains?: Array<{ x: number; y: number; scale?: number; drip?: boolean }>;
  /** Logical coordinates for eerie claw/fingernail scratch gouges on walls/doors */
  scratches?: Array<{ x: number; y: number; count?: number; len?: number }>;
  /** Corner cobwebs in upper room rafters */
  cobwebs?: Array<{ corner: 'tl' | 'tr'; size?: number }>;
  /** Optional subtle eerie glowing eyes blinking briefly in a dark corner/window */
  shadowEyes?: { x: number; y: number; color?: string };
  /** 0..1 intensity (fades cleanly to 0 during sunrise/purified finale) */
  intensity?: number;
}

export function renderHorrorSceneDetails(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  cfg: HorrorSceneGrimeConfig
): void {
  if (ctx.canvas && (ctx.canvas.width <= 0 || ctx.canvas.height <= 0)) return;
  const safeTimeSec = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  const intensityRaw = cfg.intensity ?? 0.92;
  const alpha = Number.isFinite(intensityRaw) ? Math.max(0, Math.min(1, intensityRaw)) : 0;
  if (alpha <= 0.02) return;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha *= alpha;

    // 1. Dark dried crimson stains & subtle vertical drips (crisp pixel clusters)
    if (cfg.bloodstains) {
      for (const s of cfg.bloodstains) {
        const sc = s.scale ?? 1;
        const sx = Math.round(s.x);
        const sy = Math.round(s.y);
        ctx.fillStyle = '#450a0a';
        ctx.fillRect(sx - Math.round(6 * sc), sy - Math.round(2 * sc), Math.round(13 * sc), Math.round(5 * sc));
        ctx.fillRect(sx - Math.round(4 * sc), sy - Math.round(3 * sc), Math.round(9 * sc), Math.round(7 * sc));
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(sx - Math.round(4 * sc), sy - Math.round(1 * sc), Math.round(8 * sc), Math.round(3 * sc));
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(sx - Math.round(2 * sc), sy - Math.round(1 * sc), Math.round(3 * sc), Math.round(2 * sc));
        // Scattered micro splatter droplets
        ctx.fillStyle = '#450a0a';
        ctx.fillRect(sx + Math.round(8 * sc), sy + Math.round(1 * sc), 2, 2);
        ctx.fillRect(sx - Math.round(9 * sc), sy - Math.round(1 * sc), 2, 1);
        ctx.fillRect(sx + Math.round(5 * sc), sy - Math.round(4 * sc), 1, 2);
        if (s.drip) {
          ctx.fillStyle = '#450a0a';
          ctx.fillRect(sx - 2, sy + Math.round(3 * sc), 2, Math.round(11 * sc));
          ctx.fillRect(sx + 3, sy + Math.round(2 * sc), 1, Math.round(7 * sc));
          ctx.fillStyle = '#991b1b';
          ctx.fillRect(sx - 2, sy + Math.round(12 * sc), 2, 2);
        }
      }
    }

    // 2. Jagged wall/door scratch gouges (desperate claw/fingernail marks)
    if (cfg.scratches) {
      for (const g of cfg.scratches) {
        const count = g.count ?? 4;
        const len = g.len ?? 16;
        for (let i = 0; i < count; i++) {
          const ox = Math.round(g.x + i * 3);
          const oy = Math.round(g.y + (i % 2) * 2);
          for (let step = 0; step < len; step += 2) {
            const drift = Math.floor(step * 0.22);
            ctx.fillStyle = '#180c0c';
            ctx.fillRect(ox - drift, oy + step, 1, 2);
            ctx.fillStyle = '#7f1d1d';
            ctx.fillRect(ox - drift + 1, oy + step, 1, 2);
          }
        }
      }
    }

    // 3. Upper corner pixel cobwebs
    if (cfg.cobwebs) {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.28)';
      for (const cw of cfg.cobwebs) {
        const sz = cw.size ?? 28;
        const x0 = cw.corner === 'tl' ? 0 : 640 - sz;
        const dir = cw.corner === 'tl' ? 1 : -1;
        const anchorX = cw.corner === 'tl' ? 0 : 640;
        for (let r = 6; r <= sz; r += 6) {
          for (let a = 0; a <= 6; a++) {
            const ang = (a / 6) * (Math.PI * 0.5);
            const px0 = Math.round(anchorX + dir * Math.cos(ang) * r);
            const py0 = Math.round(Math.sin(ang) * r);
            ctx.fillRect(px0, py0, 1, 1);
          }
        }
        // Radial silk spokes
        for (let s = 0; s < sz; s += 2) {
          ctx.fillRect(Math.round(anchorX + dir * s), Math.round(s * 0.45), 1, 1);
          ctx.fillRect(Math.round(anchorX + dir * s * 0.45), s, 1, 1);
        }
        void x0;
      }
    }

    // 4. Eerie briefly-blinking pair of shadow eyes peering out every ~9 seconds!
    if (cfg.shadowEyes) {
      const cycle = safeTimeSec % 9.5;
      if (cycle > 4.2 && cycle < 6.4) {
        const blinkClosed = cycle > 5.2 && cycle < 5.36;
        if (!blinkClosed) {
          const ex = Math.round(cfg.shadowEyes.x);
          const ey = Math.round(cfg.shadowEyes.y);
          const col = cfg.shadowEyes.color ?? '#ef4444';
          ctx.fillStyle = col;
          ctx.fillRect(ex - 5, ey, 3, 2);
          ctx.fillRect(ex + 2, ey, 3, 2);
          ctx.fillStyle = '#fef2f2';
          ctx.fillRect(ex - 4, ey, 1, 1);
          ctx.fillRect(ex + 3, ey, 1, 1);
        }
      }
    }
  } finally {
    ctx.restore();
  }
}
