import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  Flame,
  Lightbulb,
  Lock,
  Music,
  Power,
  Radio,
  RotateCcw,
  RotateCw,
  Shield,
  Sliders,
  Volume2,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { soundEngine as rawSoundEngine } from '../lib/sound';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

interface MinigameOcclusionHandle {
  readonly current: boolean;
  sync: () => boolean;
}

const DEFAULT_OCCLUDED_REF: MinigameOcclusionHandle = {
  current: false,
  sync: () => false,
};
const MysteryMinigameOccludedContext =
  createContext<MinigameOcclusionHandle>(DEFAULT_OCCLUDED_REF);

// ============================================================================
// Public Types & Exports
// ============================================================================

export type MysteryMinigameId =
  | 'ghost_helm_wheel'       // 星潮幽灵船：手划转动星潮方向舵
  | 'ghost_astrolabe_dial'   // 星潮幽灵船：星盘三环对齐
  | 'lighthouse_clockwork'   // 雾海灯塔：钟摆配重拉索与铜齿稳频
  | 'lighthouse_fresnel'     // 雾海灯塔：菲涅耳三棱镜聚光 + 雾笛归航信号
  | 'zoo_whale_sonar'        // 404动物园：蓝鲸深海全息声呐调频
  | 'zoo_uv_keypad'          // 404动物园：紫外线验真守则 + 0404青铜滚轮锁
  | 'maple_bamboo_flute'     // 赤枫百鬼夜行：青竹笛五音循光吹奏
  | 'maple_lantern_seal'     // 赤枫百鬼夜行：朱砂毛笔一笔绘归途符
  | 'manor_radio_tuner'      // 暴风雪山庄：短波电台接线 + 104.2MHz调频
  | 'manor_clock_deduction'  // 暴风雪山庄：23:17落地钟拨针排障 + 真相时间线拼证
  | 'k404_pocketwatch_rewind'// K404午夜列车：怀表倒拨 00:04→23:55 破循环
  | 'k404_locomotive_breaker'// K404午夜列车：验票穿孔 + 机车黄金推进闸
  | 'gaokao_omr_decrypt'     // 重启高三：高考答题卡紫外线核对 + 抹除换分伪符
  | 'zhenjia_vault_equity'   // 真假千金：昭盛51%股权保险箱转盘解码 + 直播推闸
  | 'moshi_bunker_seal'      // 末世重生：雾岭防爆铁门三栓焊封 + 太阳能电网配平
  | 'manor_rhyme_cipher'     // 暴风雪山庄：雪山童谣铜牌排序暗锁
  | 'zoo_mirror_maze'        // 404动物园：检票镜廊紫外折射光路
  | 'ship_morse_lamp'        // 星潮幽灵船：船首信号灯摩斯电码应答
  | 'maple_talisman_seal';   // 枫夜百鬼行：鸟居四象咒符顺时针镇印

export interface MysteryMinigameModalProps {
  gameId: MysteryMinigameId | null;
  onComplete: (gameId: MysteryMinigameId) => void;
  onClose: () => void;
  muted?: boolean;
}

export interface MinigameInnerProps {
  onSuccess: () => void;
}

interface MinigameMeta {
  title: string;
  subtitle: string;
  chapterTag: string;
  accentBorder: string;
  accentBadge: string;
  accentGlow: string;
  helperTip: string;
}

export const MYSTERY_MINIGAME_META: Record<MysteryMinigameId, MinigameMeta> = {
  ghost_helm_wheel: {
    title: '星潮方向舵 · 手划校准',
    subtitle: '握住舵轮顺/逆时针划动，依次锁定三道星潮归航方位角',
    chapterTag: '星潮幽灵船',
    accentBorder: 'border-cyan-400/45',
    accentBadge: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/40',
    accentGlow: 'from-cyan-950/70 via-[#15131c] to-[#120f17]',
    helperTip: '按住方向舵圆周滑动，或点击下方左右拨动按钮对准发光弧区。',
  },
  ghost_astrolabe_dial: {
    title: '黄铜星盘 · 三环归位',
    subtitle: '转动外、中、内三道金环，令三枚珍珠缺口尽数指向正北天顶',
    chapterTag: '星潮幽灵船',
    accentBorder: 'border-amber-400/50',
    accentBadge: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
    accentGlow: 'from-amber-950/60 via-[#18131a] to-[#120f14]',
    helperTip: '可直接拖转星盘圆环，或使用下方三道滑块把珍珠对准顶部金星。',
  },
  lighthouse_clockwork: {
    title: '雾海钟摆 · 配重稳频',
    subtitle: '先将青铜配重拉入张力槽，再于钟摆经过中区时三次咬合棘轮',
    chapterTag: '雾海灯塔',
    accentBorder: 'border-amber-500/50',
    accentBadge: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
    accentGlow: 'from-amber-950/55 via-[#171618] to-[#111316]',
    helperTip: '第一阶段把配重拖到顶部琥珀框；第二阶段在绿色中心区点击或按空格。',
  },
  lighthouse_fresnel: {
    title: '菲涅耳聚光 · 归航雾笛',
    subtitle: '校准三枚水晶棱镜照亮「星潮号」，再鸣响短-短-长雾笛信号',
    chapterTag: '雾海灯塔',
    accentBorder: 'border-teal-400/45',
    accentBadge: 'bg-teal-500/15 text-teal-200 border-teal-400/40',
    accentGlow: 'from-teal-950/60 via-[#13181e] to-[#0f1318]',
    helperTip: '调整三道棱镜滑块令光束会聚在邮轮上，再依序轻点两次、长按一次雾笛。',
  },
  zoo_whale_sonar: {
    title: '星海蓝鲸 · 全息声呐共振',
    subtitle: '调节声呐频率与振幅，使青色声波与金色蓝鲸歌声完全重合',
    chapterTag: '404动物园',
    accentBorder: 'border-sky-400/50',
    accentBadge: 'bg-sky-500/15 text-sky-200 border-sky-400/40',
    accentGlow: 'from-sky-950/65 via-[#101724] to-[#0b111c]',
    helperTip: '拖动下方频率/振幅滑块，或直接在示波屏内上下左右滑动对齐波形。',
  },
  zoo_uv_keypad: {
    title: '紫外验真 · 0404青铜锁',
    subtitle: '用紫外线手电扫过涂黑守则揭示真言，再拨动滚轮至 0-4-0-4',
    chapterTag: '404动物园',
    accentBorder: 'border-violet-400/50',
    accentBadge: 'bg-violet-500/15 text-violet-200 border-violet-400/40',
    accentGlow: 'from-violet-950/60 via-[#151222] to-[#100e18]',
    helperTip: '按住手电光斑扫过三段涂黑条款，随后将四枚铜轮拨至 0-4-0-4。',
  },
  maple_bamboo_flute: {
    title: '月下青竹笛 · 五音循光',
    subtitle: '循着金色流萤依次轻触笛孔，吹奏七音归途古调',
    chapterTag: '赤枫百鬼夜行',
    accentBorder: 'border-rose-400/50',
    accentBadge: 'bg-rose-500/15 text-rose-200 border-rose-400/40',
    accentGlow: 'from-rose-950/60 via-[#1c1215] to-[#140d10]',
    helperTip: '按乐谱进度依次轻点发亮且环绕流萤的竹笛音孔即可。',
  },
  maple_lantern_seal: {
    title: '朱砂毛笔 · 一笔绘归途符',
    subtitle: '蘸取朱砂按 1 → 6 顺序连笔划过灯面星点，点燃狐火归途灯',
    chapterTag: '赤枫百鬼夜行',
    accentBorder: 'border-red-400/50',
    accentBadge: 'bg-red-500/15 text-red-200 border-red-400/40',
    accentGlow: 'from-red-950/60 via-[#1d1212] to-[#140d0e]',
    helperTip: '按住画布顺着编号 1 到 6 滑动连线（亦可逐个轻点编号节点）。',
  },
  manor_radio_tuner: {
    title: '雪夜短波台 · 接线与调频',
    subtitle: '将松脱铜线接上黄铜接线柱，再把频标稳稳调谐至 104.2 MHz',
    chapterTag: '暴风雪山庄',
    accentBorder: 'border-indigo-400/50',
    accentBadge: 'bg-indigo-500/15 text-indigo-200 border-indigo-400/40',
    accentGlow: 'from-indigo-950/60 via-[#141621] to-[#0f1119]',
    helperTip: '先把左侧铜线端子拖到右侧发光铜柱，再调频至 104.2 MHz 稍候解码。',
  },
  manor_clock_deduction: {
    title: '23:17 落地钟 · 排障与拼证',
    subtitle: '拔出卡死齿轮的金簪并将分针顺时针拨至 00:00，再拼合真相时间线',
    chapterTag: '暴风雪山庄',
    accentBorder: 'border-amber-400/50',
    accentBadge: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
    accentGlow: 'from-[#1f1916]/85 via-[#1a1513] to-[#120f0e]',
    helperTip: '点击拔出金簪后顺时针拖动分针到午夜 00:00，再把三张物证卡放入对应时段。',
  },
  k404_pocketwatch_rewind: {
    title: 'K404 怀表 · 倒拨 00:04 破循环',
    subtitle: '逆时针倒拨停滞的黄铜分针越过 00:00 退回 23:55，咬合三枚黄金擒纵销',
    chapterTag: 'K404 午夜列车',
    accentBorder: 'border-red-400/50',
    accentBadge: 'bg-red-500/15 text-red-200 border-red-400/40',
    accentGlow: 'from-red-950/65 via-[#191215] to-[#110c0f]',
    helperTip: '按住黄铜分针逆时针划圈倒拨（或长按下方逆时针倒拨按钮），依次锁死三枚金销。',
  },
  k404_locomotive_breaker: {
    title: 'K404 验票穿孔 · 机车黄金推进闸',
    subtitle: '先滑动验票钳在车票上打出 04/23/00 星码孔，再将黄金推进闸推至 100%',
    chapterTag: 'K404 午夜列车',
    accentBorder: 'border-amber-400/55',
    accentBadge: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
    accentGlow: 'from-amber-950/65 via-[#1b1410] to-[#120e0c]',
    helperTip: '第一阶段拖动黄铜验票钳对准发光星码点击穿孔；第二阶段将推进拉闸由下向上推满。',
  },
  gaokao_omr_decrypt: {
    title: '723分原卷 · 紫外核对与抹除伪符',
    subtitle: '拖动紫外扫描镜定位三处紫墨篡改痕，再反复擦拭击碎中央「换分契印」',
    chapterTag: '重启高三',
    accentBorder: 'border-violet-400/50',
    accentBadge: 'bg-violet-500/15 text-violet-200 border-violet-400/40',
    accentGlow: 'from-violet-950/65 via-[#141324] to-[#0e0d19]',
    helperTip: '按住紫外镜扫过数学压轴、理综大题与语文作文三处紫痕，随后在伪符上快速来回滑动擦除。',
  },
  zhenjia_vault_equity: {
    title: '昭盛 51% 股权密匣 · 直播推闸',
    subtitle: '转动黑金保险箱转盘依次锁定 05 → 19 → 51，再拉下全城大屏直播红闸',
    chapterTag: '真假千金',
    accentBorder: 'border-yellow-400/55',
    accentBadge: 'bg-yellow-500/15 text-yellow-200 border-yellow-400/40',
    accentGlow: 'from-amber-950/60 via-[#171312] to-[#0f0c0b]',
    helperTip: '旋转转盘将目标刻度对准顶部红标稍停锁定（亦可用微调键），随后向下拉满红色直播电闸。',
  },
  moshi_bunker_seal: {
    title: '雾岭防爆铁门 · 三栓焊封与电网配平',
    subtitle: '将上中下三根液压钢栓推入绿光装甲槽，再将三路能源推杆稳至 65%–85%',
    chapterTag: '末世重生',
    accentBorder: 'border-emerald-400/50',
    accentBadge: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40',
    accentGlow: 'from-emerald-950/60 via-[#111916] to-[#0b110f]',
    helperTip: '第一阶段把三根重型铁栓从左拖到右侧绿槽；第二阶段把电网/供暖/净水滑块全部调入绿色区。',
  },
  manor_rhyme_cipher: {
    title: '雪山童谣 · 铜牌暗锁排序',
    subtitle: '按《雪山六兽童谣》真实案发顺序，依次点亮四枚雕花黄铜铭牌',
    chapterTag: '暴风雪山庄',
    accentBorder: 'border-rose-400/50',
    accentBadge: 'bg-rose-500/15 text-rose-200 border-rose-400/40',
    accentGlow: 'from-rose-950/60 via-[#1b1216] to-[#110b0e]',
    helperTip: '按时间线依次点选：①贪杯毒酿 → ②停摆落地钟 → ③烟道铜丝 → ④寒窖铁锁。',
  },
  zoo_mirror_maze: {
    title: '检票镜廊 · 紫外光路折射',
    subtitle: '点击旋转三枚黄铜棱镜，将紫外光束经三道折反射射中右侧「密档光眼」',
    chapterTag: '404动物园',
    accentBorder: 'border-fuchsia-400/50',
    accentBadge: 'bg-fuchsia-500/15 text-fuchsia-200 border-fuchsia-400/40',
    accentGlow: 'from-fuchsia-950/60 via-[#131122] to-[#0b0a15]',
    helperTip: '点击三面镜子依次调为「╲ 45° / ╲ 45° / ╱ 135°」（镜面反射对齐发光虚线路径）即可接通光路。',
  },
  ship_morse_lamp: {
    title: '船首信号灯 · 冥海摩斯应答',
    subtitle: '拨动黄铜光闸拍发「短-长-短 / 长-长 / 短-短-短」归航暗号，唤醒百船回应',
    chapterTag: '星潮幽灵船',
    accentBorder: 'border-sky-400/50',
    accentBadge: 'bg-sky-500/15 text-sky-200 border-sky-400/40',
    accentGlow: 'from-sky-950/65 via-[#0f1726] to-[#090e18]',
    helperTip: '对照上方发光码元序列，依次点击下方「短闪 ·」或「长闪 —」按钮即可完成三组摩斯应答。',
  },
  maple_talisman_seal: {
    title: '鸟居咒符 · 四象镇魂印',
    subtitle: '转动四枚神社朱砂符石，令「枫火·秋水·狐风·月土」四印指向中央八卦阵眼',
    chapterTag: '枫夜百鬼行',
    accentBorder: 'border-amber-400/55',
    accentBadge: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
    accentGlow: 'from-red-950/65 via-[#1c1114] to-[#120b0d]',
    helperTip: '点击四方咒符石旋转方向，使每块石碑上的金色箭头全部指向中央太极阵眼即可封印。',
  },
};

// ============================================================================
// Lightweight Tactile WebAudio Synthesizer (respects soundEngine volume)
// ============================================================================

class MinigameAudioSynth {
  private static readonly MAX_VOICES = 14;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private activeVoices = 0;
  private disposeGen = 0;
  private readonly voiceTimers = new Set<number>();
  private lastSoundAt = new Map<string, number>();
  private visibilityBound = false;
  private sfxVolumeBound = false;
  private suspendedByVisibility = false;
  private muted = false;

  private canPlaySound(key: string, cooldownMs = 30): boolean {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastSoundAt.get(key) ?? -Infinity;
    if (nowMs - prev < cooldownMs) return false;
    this.lastSoundAt.set(key, nowMs);
    return true;
  }

  private acquireVoice(durationSec: number, onDisconnect: () => void): (() => void) | null {
    if (this.activeVoices >= MinigameAudioSynth.MAX_VOICES) return null;
    this.activeVoices += 1;
    const gen = this.disposeGen;
    let released = false;
    let fallbackTimer: number | null = null;
    const release = () => {
      if (released) return;
      released = true;
      if (fallbackTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimer);
        this.voiceTimers.delete(fallbackTimer);
        fallbackTimer = null;
      }
      if (gen === this.disposeGen) {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      }
      onDisconnect();
    };
    if (typeof window !== 'undefined') {
      fallbackTimer = window.setTimeout(
        release,
        Math.max(150, Math.ceil((durationSec + 0.08) * 1000))
      );
      this.voiceTimers.add(fallbackTimer);
    }
    return release;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  public isMuted(): boolean {
    return this.muted || rawSoundEngine.isSfxMuted();
  }

  private getTargetMasterGain(): number {
    if (this.isMuted()) return 0.0001;
    const vol = rawSoundEngine.getSfxVolume();
    return vol <= 0.001 ? 0.0001 : Math.min(1, vol);
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    const target = this.getTargetMasterGain();
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    } catch {
      // ignore teardown races
    }
  }

  private readonly handleSfxVolumeChanged = (): void => {
    this.syncMasterGain();
  };

  private bindSfxVolumeListener(): void {
    if (this.sfxVolumeBound || typeof window === 'undefined') return;
    window.addEventListener('dongdong:sfx-volume-changed', this.handleSfxVolumeChanged);
    this.sfxVolumeBound = true;
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined' || !this.ctx) return;
    if (document.hidden) {
      if (this.ctx.state === 'running') {
        const ctx = this.ctx;
        this.suspendedByVisibility = true;
        ctx
          .suspend()
          .then(() => {
            if (
              typeof document !== 'undefined' &&
              !document.hidden &&
              this.ctx === ctx &&
              (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
            ) {
              this.suspendedByVisibility = false;
              if (!this.isMuted() && rawSoundEngine.getEffectiveSfxVolume() > 0.001) {
                ctx.resume().catch(() => {});
              }
            }
          })
          .catch(() => {});
      }
    } else if (this.suspendedByVisibility) {
      this.suspendedByVisibility = false;
      if (this.isMuted() || rawSoundEngine.getEffectiveSfxVolume() <= 0.001) return;
      if (
        this.ctx.state === 'suspended' ||
        (this.ctx.state as string) === 'interrupted'
      ) {
        this.ctx.resume().catch(() => {});
      }
    }
  };

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.visibilityBound = true;
  }

  private safeDisconnect(...nodes: AudioNode[]): void {
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
  }

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (typeof document !== 'undefined' && document.hidden) return null;
    if (this.isMuted()) return null;
    if (rawSoundEngine.getEffectiveSfxVolume() <= 0.001) return null;
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.activeVoices = 0;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      let createdCtx: AudioContext | null = null;
      try {
        createdCtx = new AudioCtx();
        const master = createdCtx.createGain();
        master.gain.setValueAtTime(this.getTargetMasterGain(), createdCtx.currentTime);
        let comp: DynamicsCompressorNode | null = null;
        if (typeof createdCtx.createDynamicsCompressor === 'function') {
          comp = createdCtx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-16, createdCtx.currentTime);
          comp.knee.setValueAtTime(18, createdCtx.currentTime);
          comp.ratio.setValueAtTime(6, createdCtx.currentTime);
          comp.attack.setValueAtTime(0.004, createdCtx.currentTime);
          comp.release.setValueAtTime(0.14, createdCtx.currentTime);
          master.connect(comp);
          comp.connect(createdCtx.destination);
        } else {
          master.connect(createdCtx.destination);
        }
        this.ctx = createdCtx;
        this.masterGain = master;
        this.compressor = comp;
        this.bindVisibilityListener();
        this.bindSfxVolumeListener();
      } catch {
        if (createdCtx) {
          try {
            void createdCtx.close().catch(() => {});
          } catch {
            // ignore close cleanup errors
          }
        }
        this.ctx = null;
        this.masterGain = null;
        this.compressor = null;
        return null;
      }
    } else {
      this.syncMasterGain();
    }
    if (
      this.ctx.state === 'suspended' ||
      (this.ctx.state as string) === 'interrupted'
    ) {
      this.suspendedByVisibility = false;
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx.state !== 'running') {
      return null;
    }
    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.isMuted() || rawSoundEngine.getEffectiveSfxVolume() <= 0.001) return;
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.activeVoices = 0;
    }
    if (!this.ctx) {
      this.getCtx();
      return;
    }
    this.syncMasterGain();
    if (
      this.ctx.state === 'suspended' ||
      (this.ctx.state as string) === 'interrupted'
    ) {
      this.suspendedByVisibility = false;
      this.ctx.resume().catch(() => {});
    }
  }

  public suspend(): void {
    this.suspendedByVisibility = false;
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public dispose(): void {
    this.disposeGen += 1;
    this.suspendedByVisibility = false;
    this.activeVoices = 0;
    if (typeof window !== 'undefined') {
      for (const id of this.voiceTimers) {
        window.clearTimeout(id);
      }
    }
    this.voiceTimers.clear();
    this.lastSoundAt.clear();
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityBound = false;
    }
    if (this.sfxVolumeBound && typeof window !== 'undefined') {
      window.removeEventListener('dongdong:sfx-volume-changed', this.handleSfxVolumeChanged);
      this.sfxVolumeBound = false;
    }
    if (this.masterGain) {
      this.safeDisconnect(this.masterGain);
      this.masterGain = null;
    }
    if (this.compressor) {
      this.safeDisconnect(this.compressor);
      this.compressor = null;
    }
    if (this.ctx) {
      const old = this.ctx;
      this.ctx = null;
      old.close().catch(() => {});
    }
  }

  private vol(base: number): number {
    return Math.max(0.0005, base);
  }

  public playRatchet(pitchScale = 1): void {
    if (!this.canPlaySound('ratchet', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    const safePitchScale = Number.isFinite(pitchScale)
      ? Math.max(0.25, Math.min(4, pitchScale))
      : 1;
    let release: (() => void) | null = null;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      release = this.acquireVoice(0.045, () => this.safeDisconnect(osc, gain));
      if (!release) return;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340 * safePitchScale, now);
      osc.frequency.exponentialRampToValueAtTime(160 * safePitchScale, now + 0.035);
      const v = this.vol(0.05);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.04);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      osc.onended = release;
      osc.start(now);
      osc.stop(now + 0.045);
    } catch {
      release?.();
    }
  }

  public playNote(freq: number, duration = 0.16, type: OscillatorType = 'triangle'): void {
    if (!this.canPlaySound('note', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    const safeFreq = Math.max(20, Number.isFinite(freq) ? freq : 440);
    const safeDur = Math.max(0.1, Number.isFinite(duration) ? duration : 0.42);
    let release: (() => void) | null = null;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      release = this.acquireVoice(safeDur + 0.02, () => this.safeDisconnect(osc, gain));
      if (!release) return;
      osc.type = type;
      osc.frequency.setValueAtTime(safeFreq, now);
      const v = this.vol(0.08);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + safeDur);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      osc.onended = release;
      osc.start(now);
      osc.stop(now + safeDur + 0.02);
    } catch {
      release?.();
    }
  }

  public playErrorBuzz(): void {
    if (!this.canPlaySound('errorBuzz', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    let release: (() => void) | null = null;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      release = this.acquireVoice(0.22, () => this.safeDisconnect(osc, gain));
      if (!release) return;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.linearRampToValueAtTime(108, now + 0.18);
      const v = this.vol(0.075);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.2);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      osc.onended = release;
      osc.start(now);
      osc.stop(now + 0.22);
    } catch {
      release?.();
    }
  }

  public playFluteNote(freq: number, duration = 0.42): void {
    if (!this.canPlaySound('fluteNote', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    const safeFreq = Math.max(20, Number.isFinite(freq) ? freq : 440);
    const safeDur = Math.max(0.1, Number.isFinite(duration) ? duration : 0.42);
    let release: (() => void) | null = null;
    try {
      const now = ctx.currentTime;
      const master = ctx.createGain();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      release = this.acquireVoice(safeDur + 0.03, () =>
        this.safeDisconnect(osc1, osc2, g2, master)
      );
      if (!release) return;
      const voiceRelease = release;

      const v = this.vol(0.085);
      master.gain.setValueAtTime(0.0005, now);
      master.gain.linearRampToValueAtTime(v, now + 0.045);
      master.gain.exponentialRampToValueAtTime(v * 0.65, now + safeDur * 0.65);
      master.gain.exponentialRampToValueAtTime(0.0005, now + safeDur);
      master.connect(this.getOutputNode(ctx));

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(safeFreq, now);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(safeFreq * 2, now);
      g2.gain.setValueAtTime(0.16, now);

      osc1.connect(master);
      osc2.connect(g2);
      g2.connect(master);

      let ended = 0;
      const onVoiceEnd = () => {
        ended += 1;
        if (ended >= 2) {
          voiceRelease();
        }
      };
      osc1.onended = onVoiceEnd;
      osc2.onended = onVoiceEnd;

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + safeDur + 0.03);
      osc2.stop(now + safeDur + 0.03);
    } catch {
      release?.();
    }
  }

  public playFoghorn(isLong: boolean): void {
    if (!this.canPlaySound('foghorn', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    let release: (() => void) | null = null;
    try {
      const now = ctx.currentTime;
      const dur = isLong ? 0.62 : 0.24;
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      release = this.acquireVoice(dur + 0.04, () =>
        this.safeDisconnect(osc1, osc2, filter, gain)
      );
      if (!release) return;
      const voiceRelease = release;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(360, now);

      const v = this.vol(0.095);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.04);
      gain.gain.setValueAtTime(v * 0.9, now + dur * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(116.5, now);
      osc1.frequency.linearRampToValueAtTime(110, now + dur);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(174.6, now);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.getOutputNode(ctx));

      let ended = 0;
      const onVoiceEnd = () => {
        ended += 1;
        if (ended >= 2) {
          voiceRelease();
        }
      };
      osc1.onended = onVoiceEnd;
      osc2.onended = onVoiceEnd;

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.04);
      osc2.stop(now + dur + 0.04);
    } catch {
      release?.();
    }
  }

  public playSonarPing(matchRatio: number): void {
    if (!this.canPlaySound('sonarPing', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    const safeMatchRatio = Number.isFinite(matchRatio)
      ? Math.max(0, Math.min(1, matchRatio))
      : 0;
    let release: (() => void) | null = null;
    try {
      const now = ctx.currentTime;
      const freq = 260 + safeMatchRatio * 260;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      release = this.acquireVoice(0.36, () => this.safeDisconnect(osc, gain));
      if (!release) return;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.28);
      const v = this.vol(0.065);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      osc.onended = release;
      osc.start(now);
      osc.stop(now + 0.36);
    } catch {
      release?.();
    }
  }

  public playSpark(): void {
    if (!this.canPlaySound('spark', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [920, 1480, 740];
    freqs.forEach((f, idx) => {
      let release: (() => void) | null = null;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        release = this.acquireVoice(idx * 0.03 + 0.055, () =>
          this.safeDisconnect(osc, gain)
        );
        if (!release) return;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + idx * 0.03);
        const v = this.vol(0.045);
        gain.gain.setValueAtTime(v, now + idx * 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + idx * 0.03 + 0.05);
        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.onended = release;
        osc.start(now + idx * 0.03);
        osc.stop(now + idx * 0.03 + 0.055);
      } catch {
        release?.();
      }
    });
  }

  public playBrushNode(index: number): void {
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const safeIdx = Number.isFinite(index) ? Math.abs(Math.trunc(index)) : 0;
    const freq = pentatonic[safeIdx % pentatonic.length];
    this.playFluteNote(freq, 0.26);
  }

  public playClockChime(): void {
    if (!this.canPlaySound('clockChime', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [659.25, 523.25, 587.33, 392.0];
    notes.forEach((freq, i) => {
      let release: (() => void) | null = null;
      try {
        const t = now + i * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        release = this.acquireVoice(i * 0.16 + 0.45, () =>
          this.safeDisconnect(osc, gain)
        );
        if (!release) return;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const v = this.vol(0.075);
        gain.gain.setValueAtTime(0.0005, t);
        gain.gain.linearRampToValueAtTime(v, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.42);
        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.onended = release;
        osc.start(t);
        osc.stop(t + 0.45);
      } catch {
        release?.();
      }
    });
  }

  public playWatchTick(eerie = false): void {
    if (!this.canPlaySound('watchTick', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    let release: (() => void) | null = null;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      release = this.acquireVoice(0.038, () => this.safeDisconnect(osc, gain));
      if (!release) return;
      osc.type = eerie ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(eerie ? 1180 : 880, now);
      osc.frequency.exponentialRampToValueAtTime(eerie ? 420 : 310, now + 0.028);
      const v = this.vol(eerie ? 0.032 : 0.042);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.032);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      osc.onended = release;
      osc.start(now);
      osc.stop(now + 0.038);
    } catch {
      release?.();
    }
  }

  public playPunchSnap(): void {
    if (!this.canPlaySound('punchSnap', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    let release: (() => void) | null = null;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      release = this.acquireVoice(0.08, () => this.safeDisconnect(osc, gain));
      if (!release) return;
      osc.type = 'square';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
      const v = this.vol(0.07);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.072);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      osc.onended = release;
      osc.start(now);
      osc.stop(now + 0.08);
    } catch {
      release?.();
    }
  }

  public playHeavyThunk(): void {
    if (!this.canPlaySound('heavyThunk', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    let release: (() => void) | null = null;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      release = this.acquireVoice(0.18, () => this.safeDisconnect(osc, gain));
      if (!release) return;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      const v = this.vol(0.11);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      osc.onended = release;
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      release?.();
    }
  }

  public playShatterChime(): void {
    if (!this.canPlaySound('shatterChime', 30)) return;
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [1174.66, 1396.91, 1760, 2093];
    freqs.forEach((f, idx) => {
      let release: (() => void) | null = null;
      try {
        const t = now + idx * 0.045;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        release = this.acquireVoice(idx * 0.045 + 0.26, () =>
          this.safeDisconnect(osc, gain)
        );
        if (!release) return;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        const v = this.vol(0.055);
        gain.gain.setValueAtTime(0.0005, t);
        gain.gain.linearRampToValueAtTime(v, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.24);
        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.onended = release;
        osc.start(t);
        osc.stop(t + 0.26);
      } catch {
        release?.();
      }
    });
  }
}

const minigameAudio = new MinigameAudioSynth();

const soundEngine = {
  playClick: () => {
    if (!minigameAudio.isMuted()) rawSoundEngine.playClick();
  },
  playDoorOpen: () => {
    if (!minigameAudio.isMuted()) rawSoundEngine.playDoorOpen();
  },
  playSecretUnlock: () => {
    if (!minigameAudio.isMuted()) rawSoundEngine.playSecretUnlock();
  },
  playHurt: () => {
    if (!minigameAudio.isMuted()) rawSoundEngine.playHurt();
  },
};

// ============================================================================
// Geometry & Math Utilities
// ============================================================================

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Shortest signed angle delta in [-180, 180] from `fromDeg` to `toDeg` (clockwise positive). */
function shortestSignedAngle(fromDeg: number, toDeg: number): number {
  return ((((toDeg - fromDeg + 540) % 360) + 360) % 360) - 180;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const rad = (d: number) => ((d - 90) * Math.PI) / 180;
  const start = { x: cx + r * Math.cos(rad(startDeg)), y: cy + r * Math.sin(rad(startDeg)) };
  const end = { x: cx + r * Math.cos(rad(endDeg)), y: cy + r * Math.sin(rad(endDeg)) };
  const sweep = normalizeDeg(endDeg - startDeg);
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function exitActiveModalFullscreen(modalEl: HTMLElement | null): boolean {
  if (modalEl && modalEl.getAttribute('data-px-fullscreen') === 'true') {
    modalEl.removeAttribute('data-px-fullscreen');
    const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
    fsBtn?.setAttribute('aria-pressed', 'false');
    soundEngine.playClick();
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return true;
  }
  const fsModals = Array.from(
    document.querySelectorAll<HTMLElement>('.px-modal[data-px-fullscreen="true"]'),
  ).filter((el) => el.getClientRects().length > 0);
  const topFs = fsModals[fsModals.length - 1];
  if (!topFs) return false;
  topFs.removeAttribute('data-px-fullscreen');
  const fsBtn = topFs.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
  fsBtn?.setAttribute('aria-pressed', 'false');
  soundEngine.playClick();
  window.requestAnimationFrame(() => {
    window.dispatchEvent(new Event('resize'));
  });
  return true;
}

function useSafeTimeouts() {
  const timersRef = useRef<number[]>([]);
  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };
  }, []);
  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);
  const clearAllTimeouts = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);
  return { scheduleTimeout, clearAllTimeouts };
}

// ============================================================================
// 1. ghost_helm_wheel — 星潮方向舵 (FLAGSHIP)
// ============================================================================

interface HelmStage {
  label: string;
  targetDeg: number;
}

const HELM_STAGES: HelmStage[] = [
  { label: '阶段 1/3：北偏东 35°', targetDeg: 35 },
  { label: '阶段 2/3：西偏北 295°', targetDeg: 295 },
  { label: '阶段 3/3：南偏西 204° 星潮归航角', targetDeg: 204 },
];

export const GhostHelmWheelGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const isOccludedRef = useContext(MysteryMinigameOccludedContext);
  const [stageIdx, setStageIdx] = useState(0);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [lockProgress, setLockProgress] = useState(0); // 0..1
  const [lockedFlash, setLockedFlash] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastPointerAngleRef = useRef<number | null>(null);
  const lastTickAngleRef = useRef<number>(0);
  const wheelAngleRef = useRef<number>(0);
  const stageIdxRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);
  const holdDirRef = useRef<number>(0);
  const { scheduleTimeout } = useSafeTimeouts();

  wheelAngleRef.current = wheelAngle;
  stageIdxRef.current = stageIdx;

  const currentStage = HELM_STAGES[Math.min(stageIdx, HELM_STAGES.length - 1)];
  const displayDeg = Math.round(normalizeDeg(wheelAngle));
  const delta = shortestSignedAngle(wheelAngle, currentStage.targetDeg);
  const inZone = Math.abs(delta) <= 18;

  const applyDelta = useCallback((dAngle: number) => {
    const next = wheelAngleRef.current + dAngle;
    wheelAngleRef.current = next;
    setWheelAngle(next);
    if (Math.abs(next - lastTickAngleRef.current) >= 16) {
      lastTickAngleRef.current = next;
      minigameAudio.playRatchet(0.95 + (Math.abs(next) % 60) * 0.004);
    }
  }, []);

  useEffect(() => {
    const resetDragAndHold = () => {
      holdDirRef.current = 0;
      lastPointerAngleRef.current = null;
      setIsDragging(false);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetDragAndHold();
      }
    };
    window.addEventListener('blur', resetDragAndHold);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetDragAndHold);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      holdDirRef.current = 0;
      lastPointerAngleRef.current = null;
    };
  }, []);

  // Smooth lock timer & button-hold rotation via rAF
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let progress = 0;
    let disposed = false;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || completedRef.current) return;
      if (isOccludedRef.current) {
        holdDirRef.current = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (holdDirRef.current !== 0 && !completedRef.current) {
        applyDelta(holdDirRef.current * 145 * dt);
      }

      if (!completedRef.current) {
        const st = HELM_STAGES[Math.min(stageIdxRef.current, HELM_STAGES.length - 1)];
        const diff = Math.abs(shortestSignedAngle(wheelAngleRef.current, st.targetDeg));
        if (diff <= 18) {
          progress = Math.min(1, progress + dt / 0.5);
          setLockProgress(progress);
          if (progress >= 1) {
            progress = 0;
            setLockProgress(0);
            soundEngine.playSecretUnlock();
            setLockedFlash(true);
            scheduleTimeout(() => setLockedFlash(false), 380);
            if (stageIdxRef.current >= HELM_STAGES.length - 1) {
              completedRef.current = true;
              onSuccess();
              return;
            } else {
              setStageIdx((s) => s + 1);
            }
          }
        } else if (progress > 0) {
          progress = Math.max(0, progress - dt * 1.8);
          setLockProgress(progress);
        }
      }

      if (!disposed && !document.hidden && !isOccludedRef.current && !completedRef.current) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (
        disposed ||
        document.hidden ||
        isOccludedRef.current ||
        completedRef.current ||
        rafId !== 0
      ) {
        return;
      }
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (disposed) return;
      const occluded = isOccludedRef.sync();
      if (document.hidden || occluded || completedRef.current) {
        if (occluded) {
          holdDirRef.current = 0;
        }
        stopLoop();
      } else {
        startLoop();
      }
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(syncLoop);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();
    return () => {
      disposed = true;
      unsubscribeDialogs();
      document.removeEventListener('visibilitychange', syncLoop);
      stopLoop();
    };
  }, [applyDelta, onSuccess, scheduleTimeout, isOccludedRef]);

  const getPointerAngle = (clientX: number, clientY: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (completedRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPointerAngleRef.current = getPointerAngle(e.clientX, e.clientY);
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging || lastPointerAngleRef.current === null || completedRef.current) return;
    const cur = getPointerAngle(e.clientX, e.clientY);
    let d = cur - lastPointerAngleRef.current;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    lastPointerAngleRef.current = cur;
    applyDelta(d);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    lastPointerAngleRef.current = null;
    setIsDragging(false);
  };

  const targetArcPath = describeArc(
    130,
    130,
    112,
    normalizeDeg(currentStage.targetDeg - 18),
    normalizeDeg(currentStage.targetDeg + 18)
  );

  const lockCircumference = 2 * Math.PI * 121;
  const spokeAngles = [0, 45, 90, 135, 180, 225, 270, 315];

  return (
    <div className="flex flex-col items-center gap-2 [@media(min-height:520px)]:gap-3">
      {/* Stage pills */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
        {HELM_STAGES.map((st, idx) => {
          const done = idx < stageIdx;
          const active = idx === stageIdx;
          return (
            <div
              key={st.label}
              className={`px-2.5 py-1 rounded-full border transition-all flex items-center gap-1.5 ${
                done
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : active
                  ? 'bg-cyan-500/20 border-cyan-300/70 text-cyan-100 font-medium'
                  : 'bg-[#140f24]/60 border-slate-700/60 text-slate-400'
              }`}
            >
              {done ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> : <span className="tabular-nums">{idx + 1}</span>}
              <span className="tabular-nums">{st.targetDeg}°</span>
            </div>
          );
        })}
      </div>

      {/* Live guidance banner */}
      <div
        className={`w-full max-w-md rounded-none border-2 px-3.5 py-2 text-center transition-colors ${
          inZone
            ? 'bg-amber-500/20 border-amber-300/70 text-amber-100'
            : 'bg-[#140f24]/70 border-cyan-400/30 text-cyan-100'
        }`}
      >
        <div className="text-sm font-semibold tracking-wide tabular-nums">{currentStage.label}</div>
        <div className="text-xs mt-0.5 flex items-center justify-center gap-2 text-amber-200/90 tabular-nums">
          {inZone ? (
            <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
              <PixelUiIcon name="sparkle" size={12} />
              <span>已进入星潮航向！保持稳定锁定 ({Math.round(lockProgress * 100)}%)</span>
            </span>
          ) : delta > 0 ? (
            <span>↻ 顺时针划动方向舵（当前 {displayDeg}°）</span>
          ) : (
            <span>↺ 逆时针划动方向舵（当前 {displayDeg}°）</span>
          )}
        </div>
      </div>

      {/* Interactive Responsive Ship Helm SVG (fits above fold even on 390px-tall phone landscape!) */}
      <div className="relative select-none">
        <svg
          ref={svgRef}
          viewBox="0 0 260 260"
          className="w-[min(248px,38dvh)] h-[min(248px,38dvh)] min-w-[144px] min-h-[144px] touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onLostPointerCapture={handlePointerUp}
        >
          <defs>
            <radialGradient id="helmBg" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1b2a3c" />
              <stop offset="70%" stopColor="#101827" />
              <stop offset="100%" stopColor="#090d16" />
            </radialGradient>
            <linearGradient id="woodRing" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#9a5c2e" />
              <stop offset="50%" stopColor="#6b3a19" />
              <stop offset="100%" stopColor="#49250d" />
            </linearGradient>
            <linearGradient id="brassGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#d99a2e" />
              <stop offset="100%" stopColor="#8c5812" />
            </linearGradient>
          </defs>

          {/* Compass Base */}
          <circle cx="130" cy="130" r="124" fill="url(#helmBg)" stroke="#926b32" strokeWidth="2.5" />

          {/* Lock Progress Ring */}
          <circle
            cx="130"
            cy="130"
            r="121"
            fill="none"
            stroke={lockedFlash ? '#34d399' : '#fbbf24'}
            strokeWidth="4"
            strokeDasharray={lockCircumference}
            strokeDashoffset={lockCircumference * (1 - (lockedFlash ? 1 : lockProgress))}
            strokeLinecap="round"
            transform="rotate(-90 130 130)"
            opacity={lockProgress > 0 || lockedFlash ? 0.95 : 0.12}
          />

          {/* Compass Ticks */}
          {Array.from({ length: 24 }).map((_, i) => {
            const ang = ((i * 15 - 90) * Math.PI) / 180;
            const major = i % 6 === 0;
            const r1 = major ? 99 : 105;
            const r2 = 113;
            return (
              <line
                key={i}
                x1={130 + r1 * Math.cos(ang)}
                y1={130 + r1 * Math.sin(ang)}
                x2={130 + r2 * Math.cos(ang)}
                y2={130 + r2 * Math.sin(ang)}
                stroke={major ? '#f6d28b' : '#475569'}
                strokeWidth={major ? 2.2 : 1.1}
              />
            );
          })}

          {/* Cardinal labels */}
          <text x="130" y="25" textAnchor="middle" fill="#fde68a" fontSize="11" fontWeight="bold">
            N
          </text>
          <text x="239" y="134" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="bold">
            E
          </text>
          <text x="130" y="244" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="bold">
            S
          </text>
          <text x="21" y="134" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="bold">
            W
          </text>

          {/* Target Starlight Arc */}
          <path
            d={targetArcPath}
            fill="none"
            stroke={inZone ? '#fbbf24' : '#22d3ee'}
            strokeWidth="10"
            strokeLinecap="round"
            opacity="0.32"
          />
          <path
            d={targetArcPath}
            fill="none"
            stroke={inZone ? '#fef08a' : '#67e8f9'}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {/* Target Center Star */}
          {(() => {
            const rad = ((currentStage.targetDeg - 90) * Math.PI) / 180;
            const tx = 130 + 112 * Math.cos(rad);
            const ty = 130 + 112 * Math.sin(rad);
            return (
              <g transform={`translate(${tx}, ${ty})`}>
                <circle r="5.5" fill={inZone ? '#fde047' : '#22d3ee'} />
                <circle r="2.2" fill="#ffffff" />
              </g>
            );
          })()}

          {/* Rotating 8-Spoke Wooden & Brass Helm */}
          <g transform={`rotate(${wheelAngle} 130 130)`}>
            {/* 8 Wooden Spokes with Turned Handles */}
            {spokeAngles.map((a) => (
              <g key={a} transform={`rotate(${a} 130 130)`}>
                <rect x="125.5" y="29" width="9" height="96" rx="4" fill="url(#woodRing)" stroke="#3b1d0a" strokeWidth="1.2" />
                {/* Handle tip brass cap */}
                <circle cx="130" cy="31" r="6" fill="url(#brassGold)" stroke="#4a280a" strokeWidth="1.2" />
                <rect x="126.5" y="42" width="7" height="10" rx="2" fill="#d99a2e" opacity="0.85" />
              </g>
            ))}

            {/* Outer Wooden Wheel Rim */}
            <circle cx="130" cy="130" r="76" fill="none" stroke="url(#woodRing)" strokeWidth="15" />
            <circle cx="130" cy="130" r="83" fill="none" stroke="#c88d32" strokeWidth="2" opacity="0.7" />
            <circle cx="130" cy="130" r="69" fill="none" stroke="#c88d32" strokeWidth="1.8" opacity="0.65" />

            {/* Brass Pointer Spoke (0° North Marker on Wheel) */}
            <polygon
              points="130,18 123,36 137,36"
              fill={inZone ? '#fde047' : '#38bdf8'}
              stroke="#1e293b"
              strokeWidth="1.4"
            />
            <circle cx="130" cy="54" r="4.5" fill={inZone ? '#fef08a' : '#67e8f9'} />

            {/* Central Brass Hub */}
            <circle cx="130" cy="130" r="24" fill="url(#brassGold)" stroke="#47280b" strokeWidth="2.5" />
            <circle cx="130" cy="130" r="14" fill="#1e293b" stroke="#fde68a" strokeWidth="1.5" />
            <circle cx="130" cy="130" r="5" fill="#fde68a" />
          </g>
        </svg>
      </div>

      {/* Accessibility & quick-turn brass controls */}
      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
        <button
          type="button"
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Synthetic pointer events may not support capture
            }
            holdDirRef.current = -1;
            applyDelta(-14);
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // Ignore if capture was already released
              }
            }
            if (holdDirRef.current === -1) holdDirRef.current = 0;
          }}
          onPointerCancel={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // Ignore if capture was already released
              }
            }
            if (holdDirRef.current === -1) holdDirRef.current = 0;
          }}
          onLostPointerCapture={() => {
            if (holdDirRef.current === -1) holdDirRef.current = 0;
          }}
          onBlur={() => {
            if (holdDirRef.current === -1) holdDirRef.current = 0;
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey) return;
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              holdDirRef.current = -1;
              if (!e.repeat) applyDelta(-14);
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              if (holdDirRef.current === -1) holdDirRef.current = 0;
            }
          }}
          className="px-2.5 sm:px-3.5 py-2 rounded-none bg-amber-950/60 hover:bg-amber-900/70 active:scale-95 border border-amber-400/40 text-amber-100 text-xs font-medium flex items-center gap-1.5 select-none touch-none"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          逆时针拨动
        </button>
        <div className="px-3 py-1.5 rounded-lg bg-[#140f24]/80 border border-slate-700/70 font-mono text-xs text-cyan-200 min-w-[64px] sm:min-w-[74px] text-center tabular-nums">
          {String(displayDeg).padStart(3, '0')}°
        </div>
        <button
          type="button"
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Synthetic pointer events may not support capture
            }
            holdDirRef.current = 1;
            applyDelta(14);
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // Ignore if capture was already released
              }
            }
            if (holdDirRef.current === 1) holdDirRef.current = 0;
          }}
          onPointerCancel={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // Ignore if capture was already released
              }
            }
            if (holdDirRef.current === 1) holdDirRef.current = 0;
          }}
          onLostPointerCapture={() => {
            if (holdDirRef.current === 1) holdDirRef.current = 0;
          }}
          onBlur={() => {
            if (holdDirRef.current === 1) holdDirRef.current = 0;
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey) return;
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              holdDirRef.current = 1;
              if (!e.repeat) applyDelta(14);
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              if (holdDirRef.current === 1) holdDirRef.current = 0;
            }
          }}
          className="px-2.5 sm:px-3.5 py-2 rounded-none bg-amber-950/60 hover:bg-amber-900/70 active:scale-95 border border-amber-400/40 text-amber-100 text-xs font-medium flex items-center gap-1.5 select-none touch-none"
        >
          顺时针拨动
          <RotateCw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 2. ghost_astrolabe_dial — 星盘三环对齐
// ============================================================================

const ASTROLABE_RINGS = [
  { id: 0, name: '外环 · 星穹', r: 102, startDeg: 118, color: '#fbbf24', pearl: '#fef08a' },
  { id: 1, name: '中环 · 潮汐', r: 74, startDeg: 242, color: '#38bdf8', pearl: '#a5f3fc' },
  { id: 2, name: '内环 · 南十字星', r: 46, startDeg: 156, color: '#f59e0b', pearl: '#fed7aa' },
];

export const GhostAstrolabeDialGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [angles, setAngles] = useState<number[]>(ASTROLABE_RINGS.map((r) => r.startDeg));
  const [locked, setLocked] = useState<boolean[]>([false, false, false]);
  const [activeRing, setActiveRing] = useState<number | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastAngRef = useRef<number | null>(null);
  const anglesRef = useRef<number[]>(angles);
  const lockedRef = useRef<boolean[]>(locked);
  const completedRef = useRef<boolean>(false);
  const { scheduleTimeout } = useSafeTimeouts();
  anglesRef.current = angles;
  lockedRef.current = locked;

  const updateRingAngle = useCallback(
    (ringIdx: number, nextAngle: number) => {
      if (completedRef.current) return;
      const prevLocked = lockedRef.current;
      if (prevLocked[ringIdx]) return;
      const norm = normalizeDeg(nextAngle);
      const distFromZenith = Math.abs(shortestSignedAngle(norm, 0));

      if (distFromZenith <= 15) {
        const nextAngles = anglesRef.current.map((a, i) => (i === ringIdx ? 0 : a));
        anglesRef.current = nextAngles;
        setAngles(nextAngles);
        const updatedLocked = prevLocked.map((l, i) => (i === ringIdx ? true : l));
        lockedRef.current = updatedLocked;
        setLocked(updatedLocked);
        soundEngine.playSecretUnlock();
        if (updatedLocked.every(Boolean) && !completedRef.current) {
          completedRef.current = true;
          scheduleTimeout(() => onSuccess(), 320);
        }
        return;
      }

      const nextAngles = anglesRef.current.map((a, i) => (i === ringIdx ? norm : a));
      anglesRef.current = nextAngles;
      setAngles(nextAngles);
    },
    [onSuccess, scheduleTimeout]
  );

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || completedRef.current) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scale = 260 / rect.width;
    const x = (e.clientX - rect.left) * scale - 130;
    const y = (e.clientY - rect.top) * scale - 130;
    const dist = Math.hypot(x, y);

    let chosen: number | null = null;
    if (dist >= 86 && dist <= 122) chosen = 0;
    else if (dist >= 58 && dist < 86) chosen = 1;
    else if (dist >= 24 && dist < 58) chosen = 2;

    if (chosen !== null && !locked[chosen]) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setActiveRing(chosen);
      lastAngRef.current = (Math.atan2(y, x) * 180) / Math.PI;
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeRing === null || lastAngRef.current === null || locked[activeRing]) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = e.clientX - (rect.left + rect.width / 2);
    const y = e.clientY - (rect.top + rect.height / 2);
    const cur = (Math.atan2(y, x) * 180) / Math.PI;
    let d = cur - lastAngRef.current;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    lastAngRef.current = cur;
    if (Math.abs(d) > 2) minigameAudio.playRatchet(1 + activeRing * 0.15);
    updateRingAngle(activeRing, anglesRef.current[activeRing] + d);
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setActiveRing(null);
    lastAngRef.current = null;
  };

  useEffect(() => {
    const resetDrag = () => {
      setActiveRing(null);
      lastAngRef.current = null;
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetDrag();
      }
    };
    window.addEventListener('blur', resetDrag);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetDrag);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      lastAngRef.current = null;
    };
  }, []);

  const lockedCount = locked.filter(Boolean).length;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-xs text-amber-200/90 bg-amber-950/40 border border-amber-400/30 rounded-full px-3.5 py-1 tabular-nums">
        已对齐天顶星环：{lockedCount} / 3 {lockedCount === 3 ? '· 珍珠罗盘已苏醒！' : '· 将三枚珍珠旋至正上方金标'}
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 260 260"
        className="w-[min(220px,36dvh)] h-[min(220px,36dvh)] touch-none select-none cursor-grab active:cursor-grabbing"
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={handleSvgPointerUp}
        onLostPointerCapture={handleSvgPointerUp}
      >
        <defs>
          <radialGradient id="astroBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1e1b2e" />
            <stop offset="100%" stopColor="#0c0a14" />
          </radialGradient>
        </defs>

        <circle cx="130" cy="130" r="122" fill="url(#astroBg)" stroke="#a16207" strokeWidth="2" />

        {/* Zenith Beam when rings lock */}
        <line
          x1="130"
          y1="8"
          x2="130"
          y2="130"
          stroke="#fde047"
          strokeWidth={lockedCount === 3 ? 6 : 2}
          strokeDasharray={lockedCount === 3 ? undefined : '4 4'}
          opacity={0.35 + lockedCount * 0.22}
        />
        {/* Zenith Reticle Triangle */}
        <polygon points="130,20 123,7 137,7" fill="#fde047" stroke="#78350f" strokeWidth="1" />

        {/* Three Concentric Golden Rings */}
        {ASTROLABE_RINGS.map((ring, idx) => {
          const isLocked = locked[idx];
          const ang = angles[idx];
          return (
            <g key={ring.id} transform={`rotate(${ang} 130 130)`}>
              <circle
                cx="130"
                cy="130"
                r={ring.r}
                fill="none"
                stroke={isLocked ? '#fde047' : ring.color}
                strokeWidth={activeRing === idx ? 15 : 13}
                opacity={isLocked ? 0.92 : 0.72}
              />
              <circle
                cx="130"
                cy="130"
                r={ring.r}
                fill="none"
                stroke="#291d0e"
                strokeWidth="9"
                strokeDasharray="10 14"
                opacity="0.45"
              />
              {/* Pearl Notch at top (0° local) */}
              <circle
                cx="130"
                cy={130 - ring.r}
                r="8.5"
                fill={isLocked ? '#ffffff' : ring.pearl}
                stroke={isLocked ? '#f59e0b' : '#451a03'}
                strokeWidth="2.2"
              />
              <circle cx="130" cy={130 - ring.r} r="3" fill={isLocked ? '#f59e0b' : '#0f172a'} />
            </g>
          );
        })}

        {/* Southern Cross Core */}
        <circle cx="130" cy="130" r="21" fill="#18121f" stroke="#d97706" strokeWidth="2" />
        <path
          d="M130 116 L133 127 L144 130 L133 133 L130 144 L127 133 L116 130 L127 127 Z"
          fill={lockedCount === 3 ? '#fef08a' : '#f59e0b'}
        />
      </svg>

      {/* Dedicated Brass Ring Sliders */}
      <div className="w-full max-w-md space-y-2">
        {ASTROLABE_RINGS.map((ring, idx) => {
          const isLocked = locked[idx];
          return (
            <div
              key={ring.id}
              className={`rounded-none border-2 px-3 py-2 flex items-center gap-3 transition-colors ${
                isLocked
                  ? 'bg-emerald-950/40 border-emerald-400/50'
                  : 'bg-[#140f24]/65 border-amber-500/25'
              }`}
            >
              <div className="w-24 shrink-0 text-xs font-medium text-amber-100 flex items-center gap-1.5">
                {isLocked ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                ) : (
                  <Compass className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                )}
                <span>{ring.name}</span>
              </div>
              <input
                type="range"
                min={0}
                max={359}
                value={Math.round(angles[idx])}
                disabled={isLocked}
                onChange={(e) => {
                  minigameAudio.playRatchet(1 + idx * 0.14);
                  updateRingAngle(idx, Number(e.target.value));
                }}
                className="flex-1 accent-amber-400 cursor-pointer disabled:opacity-50"
              />
              <span className="w-11 text-right font-mono text-xs text-amber-200/80 tabular-nums">
                {isLocked ? '锁定' : `${Math.round(angles[idx])}°`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 3. lighthouse_clockwork — 钟摆配重拉索与铜齿稳频
// ============================================================================

export const LighthouseClockworkGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const isOccludedRef = useContext(MysteryMinigameOccludedContext);
  const [stage, setStage] = useState<1 | 2>(1);
  const [weightPct, setWeightPct] = useState(20); // 0..100, target 75..95
  const [draggingWeight, setDraggingWeight] = useState(false);

  const [pendulumDeg, setPendulumDeg] = useState(0);
  const [hits, setHits] = useState(0);
  const [feedback, setFeedback] = useState('向上拖拽青铜配重至琥珀色张力框 (75%–95%)');
  const [gearSpinAngle, setGearSpinAngle] = useState(0);

  const railRef = useRef<SVGSVGElement | null>(null);
  const weightPctRef = useRef<number>(weightPct);
  const pendulumRef = useRef<number>(0);
  const hitsRef = useRef<number>(hits);
  const completedRef = useRef<boolean>(false);
  const { scheduleTimeout } = useSafeTimeouts();
  weightPctRef.current = weightPct;
  hitsRef.current = hits;

  // Stage 2 pendulum swing loop
  useEffect(() => {
    if (stage !== 2) return;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedSec = 0;
    let disposed = false;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || isOccludedRef.current || completedRef.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsedSec += dt;
      const deg = Math.sin(elapsedSec * 2.55) * 52;
      pendulumRef.current = deg;
      setPendulumDeg(deg);
      setGearSpinAngle((elapsedSec * 36) % 360);
      if (!disposed && !document.hidden && !isOccludedRef.current && !completedRef.current) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (
        disposed ||
        document.hidden ||
        isOccludedRef.current ||
        completedRef.current ||
        rafId !== 0
      ) {
        return;
      }
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (disposed) return;
      const occluded = isOccludedRef.sync();
      if (document.hidden || occluded || completedRef.current) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(syncLoop);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();
    return () => {
      disposed = true;
      unsubscribeDialogs();
      document.removeEventListener('visibilitychange', syncLoop);
      stopLoop();
    };
  }, [stage, isOccludedRef]);

  const handleStage1Pointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = railRef.current;
    if (!svg || stage !== 1) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const relY = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    // Top = 100%, Bottom = 0%
    const pct = clamp(Math.round((1 - relY) * 115 - 8), 8, 98);
    if (Math.abs(pct - weightPctRef.current) >= 5) {
      minigameAudio.playRatchet(0.85 + pct * 0.004);
    }
    weightPctRef.current = pct;
    setWeightPct(pct);
    if (pct >= 75 && pct <= 95) {
      setFeedback('已抵达琥珀张力区间！松手即可卡紧销钉');
    } else if (pct > 95) {
      setFeedback('拉过头啦！请稍微向下松开配重至 75%–95% 黄金区间');
    } else {
      setFeedback('继续向上拉起青铜配重至 75%–95% 区间');
    }
  };

  const tryLockWeight = useCallback((pct: number) => {
    if (pct >= 75 && pct <= 95) {
      soundEngine.playDoorOpen();
      setStage(2);
      setFeedback('张力已锁定！钟摆经过绿金中区时点击「咬合棘轮」或按空格');
    }
  }, []);

  const handleEngageRatchet = useCallback(() => {
    if (stage !== 2 || completedRef.current || isOccludedRef.current) return;
    const curDeg = Math.abs(pendulumRef.current);
    if (curDeg <= 24) {
      soundEngine.playSecretUnlock();
      const next = hitsRef.current + 1;
      hitsRef.current = next;
      setHits(next);
      if (next >= 3) {
        completedRef.current = true;
        setFeedback('铜齿 60-BPM 稳频恢复！灯塔主轴开始平稳旋转');
        scheduleTimeout(() => onSuccess(), 320);
      } else {
        setFeedback(`精准咬合！已完成 ${next}/3 组铜齿稳频`);
      }
    } else {
      soundEngine.playClick();
      setFeedback('稍早或稍晚了些——待钟摆摆入绿色中心区再点击！');
    }
  }, [onSuccess, scheduleTimeout, stage, isOccludedRef]);

  // Keyboard Space support in Stage 2 (guarded against editable inputs, modifiers, IME & external dialogs)
  const clockworkContainerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (stage !== 2) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.isComposing ||
        e.keyCode === 229 ||
        isEditableKeyboardTarget(e.target)
      ) {
        return;
      }
      if (!isElementTopmostDialog(clockworkContainerRef.current?.closest<HTMLElement>('[role="dialog"]') ?? null)) {
        return;
      }
      if (e.code === 'Space') {
        const targetEl = e.target instanceof Element ? e.target : null;
        if (targetEl?.closest('button, a[href], summary, [role="button"]')) return;
        e.preventDefault();
        const active = document.activeElement;
        if (active instanceof HTMLElement && !isEditableKeyboardTarget(active)) {
          active.blur();
        }
        handleEngageRatchet();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, handleEngageRatchet]);

  useEffect(() => {
    const resetWeightDrag = () => {
      setDraggingWeight(false);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetWeightDrag();
      }
    };
    window.addEventListener('blur', resetWeightDrag);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetWeightDrag);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const inPendulumZone = Math.abs(pendulumDeg) <= 24;

  return (
    <div ref={clockworkContainerRef} className="flex flex-col items-center gap-3">
      {/* Stage Indicator */}
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`px-2.5 py-1 rounded-full border ${
            stage > 1
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-amber-500/20 border-amber-400/60 text-amber-100 font-medium'
          }`}
        >
          1. 拉起配重拉索
        </span>
        <span className="text-slate-500">→</span>
        <span
          className={`px-2.5 py-1 rounded-full border tabular-nums ${
            stage === 2
              ? 'bg-amber-500/20 border-amber-400/60 text-amber-100 font-medium'
              : 'bg-[#140f24]/60 border-slate-700/60 text-slate-400'
          }`}
        >
          2. 三次咬合棘轮 ({hits}/3)
        </span>
      </div>

      <div className="w-full max-w-md rounded-none bg-[#140f24]/75 border border-amber-500/30 px-3 py-2 text-center text-xs text-amber-100 tabular-nums">
        {feedback}
      </div>

      {stage === 1 ? (
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 w-full">
          <svg
            ref={railRef}
            viewBox="0 0 180 230"
            className="w-[min(148px,26dvh)] sm:w-[min(170px,28dvh)] h-[min(220px,36dvh)] touch-none select-none cursor-ns-resize"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingWeight(true);
              handleStage1Pointer(e);
            }}
            onPointerMove={(e) => {
              if (!draggingWeight) return;
              handleStage1Pointer(e);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingWeight(false);
              tryLockWeight(weightPctRef.current);
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingWeight(false);
            }}
            onLostPointerCapture={() => {
              setDraggingWeight(false);
            }}
          >
            {/* Brass Rail Housing */}
            <rect x="20" y="10" width="140" height="210" rx="14" fill="#141316" stroke="#855a24" strokeWidth="2" />
            {/* Chain Track */}
            <line x1="90" y1="22" x2="90" y2="206" stroke="#78532a" strokeWidth="5" strokeDasharray="6 4" />
            {/* Target Tension Bracket (75% - 95% corresponds to y=26..64) */}
            <rect
              x="34"
              y="26"
              width="112"
              height="40"
              rx="8"
              fill={weightPct >= 75 && weightPct <= 95 ? '#f59e0b' : '#b45309'}
              fillOpacity={weightPct >= 75 && weightPct <= 95 ? 0.34 : 0.18}
              stroke="#fbbf24"
              strokeWidth="2"
              strokeDasharray="5 3"
            />
            <text x="90" y="49" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="bold">
              琥珀张力锁定区
            </text>

            {/* Draggable Bronze Counterweight */}
            {(() => {
              const wy = 200 - (weightPct / 100) * 165;
              const inTarget = weightPct >= 75 && weightPct <= 95;
              return (
                <g transform={`translate(90, ${wy})`}>
                  <rect
                    x="-34"
                    y="-18"
                    width="68"
                    height="36"
                    rx="7"
                    fill={inTarget ? '#d97706' : '#78350f'}
                    stroke={inTarget ? '#fef08a' : '#d99a2e'}
                    strokeWidth="2.5"
                  />
                  <line x1="-22" y1="-6" x2="22" y2="-6" stroke="#fde68a" strokeWidth="1.5" opacity="0.6" />
                  <line x1="-22" y1="6" x2="22" y2="6" stroke="#fde68a" strokeWidth="1.5" opacity="0.6" />
                  <text y="3" textAnchor="middle" fill="#fef3c7" fontSize="11" fontWeight="bold">
                    ▲ 拖拽 {weightPct}%
                  </text>
                </g>
              );
            })()}
          </svg>

          <div className="flex flex-col gap-2.5 w-32 sm:w-36">
            <div className="rounded-none bg-[#140f24]/70 border border-amber-500/30 p-3 text-center">
              <div className="text-[11px] text-slate-400">当前张力</div>
              <div
                className={`text-2xl font-mono font-bold mt-0.5 tabular-nums ${
                  weightPct >= 75 && weightPct <= 95 ? 'text-amber-300' : 'text-slate-200'
                }`}
              >
                {weightPct}%
              </div>
              <div className="text-[11px] text-amber-200/80 mt-1 tabular-nums">目标：75%–95%</div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = clamp(weightPctRef.current + 20, 10, 86);
                minigameAudio.playRatchet(1.1);
                weightPctRef.current = next;
                setWeightPct(next);
                tryLockWeight(next);
              }}
              className="px-3 py-2 rounded-none bg-amber-600/30 hover:bg-amber-600/45 border border-amber-400/50 text-amber-100 text-xs font-medium active:scale-95"
            >
              ↑ 拉紧一格链条
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 w-full">
          <svg viewBox="0 0 280 185" className="w-[min(270px,46dvh)] h-[min(178px,30dvh)] select-none">
            <rect x="8" y="8" width="264" height="169" rx="14" fill="#13161c" stroke="#926b32" strokeWidth="2" />

            {/* Decorative Spinning Brass Gears */}
            <g transform={`translate(56, 52) rotate(${gearSpinAngle})`}>
              <circle r="22" fill="none" stroke="#b47b2b" strokeWidth="5" strokeDasharray="6 4" />
              <circle r="8" fill="#d99a2e" />
            </g>
            <g transform={`translate(224, 52) rotate(${-gearSpinAngle * 1.2})`}>
              <circle r="18" fill="none" stroke="#9a6720" strokeWidth="5" strokeDasharray="5 4" />
              <circle r="6" fill="#d99a2e" />
            </g>

            {/* Calibration Arc */}
            <path d={describeArc(140, 26, 126, 126, 234)} fill="none" stroke="#334155" strokeWidth="10" strokeLinecap="round" />
            {/* Green-Gold Sweet Spot (±24° around 180°) */}
            <path
              d={describeArc(140, 26, 126, 156, 204)}
              fill="none"
              stroke={inPendulumZone ? '#34d399' : '#10b981'}
              strokeWidth="12"
              strokeLinecap="round"
              opacity={inPendulumZone ? 0.95 : 0.55}
            />
            <line x1="140" y1="140" x2="140" y2="164" stroke="#fde047" strokeWidth="2" />

            {/* Swinging Brass Pendulum */}
            <g transform={`rotate(${pendulumDeg} 140 26)`}>
              <line x1="140" y1="26" x2="140" y2="146" stroke="#e2b45a" strokeWidth="4" />
              <circle
                cx="140"
                cy="148"
                r="14"
                fill={inPendulumZone ? '#fde047' : '#d97706'}
                stroke="#fef3c7"
                strokeWidth="2.5"
              />
              <circle cx="140" cy="148" r="5" fill="#451a03" />
            </g>
            <circle cx="140" cy="26" r="7" fill="#fde68a" stroke="#78350f" strokeWidth="2" />
          </svg>

          <div className="flex items-center gap-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-bold tabular-nums transition-all ${
                  i < hits
                    ? 'bg-emerald-500/30 border-emerald-300 text-emerald-100 scale-105'
                    : 'bg-[#140f24]/70 border-slate-600 text-slate-500'
                }`}
              >
                {i < hits ? <PixelUiIcon name="check" size={12} /> : i + 1}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              handleEngageRatchet();
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-7 py-2.5 rounded-none border-2 font-semibold text-sm transition-all active:scale-95 ${
              inPendulumZone
                ? 'bg-emerald-500/35 border-emerald-300 text-emerald-50'
                : 'bg-amber-600/30 border-amber-400/60 text-amber-100 hover:bg-amber-600/45'
            }`}
          >
            <PixelUiIcon name="settings" size={14} />
            <span>咬合棘轮（或按空格）</span>
          </button>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 4. lighthouse_fresnel — 菲涅耳三棱镜聚光 + 雾笛归航信号
// ============================================================================

const PRISM_CONFIGS = [
  { id: 0, label: '上棱镜（左）', x: 70, targetDeg: 32, initDeg: -20 },
  { id: 1, label: '中棱镜（中）', x: 180, targetDeg: 0, initDeg: 34 },
  { id: 2, label: '下棱镜（右）', x: 290, targetDeg: -32, initDeg: 18 },
];

const HORN_PATTERN: Array<'short' | 'long'> = ['short', 'short', 'long'];

export const LighthouseFresnelGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const isOccludedRef = useContext(MysteryMinigameOccludedContext);
  const [stage, setStage] = useState<1 | 2>(1);
  const [prismAngles, setPrismAngles] = useState<number[]>(PRISM_CONFIGS.map((p) => p.initDeg));
  const [hornStep, setHornStep] = useState(0);
  const [holdingHorn, setHoldingHorn] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0); // 0..1 for long press
  const [hornMessage, setHornMessage] = useState('按序拉响归航雾笛：短 · 短 · 长');

  const holdStartRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef<boolean>(false);
  const completedRef = useRef<boolean>(false);
  const { scheduleTimeout } = useSafeTimeouts();

  const alignedFlags = prismAngles.map((ang, i) => Math.abs(ang - PRISM_CONFIGS[i].targetDeg) <= 10);
  const allAligned = alignedFlags.every(Boolean);

  useEffect(() => {
    if (stage === 1 && allAligned) {
      soundEngine.playSecretUnlock();
      const t = window.setTimeout(() => setStage(2), 520);
      return () => window.clearTimeout(t);
    }
  }, [stage, allAligned]);

  // Monitor long horn hold progress smoothly
  useEffect(() => {
    if (!holdingHorn) return;
    let rafId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || completedRef.current || holdStartRef.current === null) return;
      if (isOccludedRef.current) {
        lastTime = now;
        holdStartRef.current = null;
        holdTriggeredRef.current = false;
        setHoldingHorn(false);
        setHoldProgress(0);
        return;
      }
      lastTime = now;
      const elapsed = lastTime - holdStartRef.current;
      const requiredType = HORN_PATTERN[hornStep];
      if (requiredType === 'long') {
        const p = clamp(elapsed / 440, 0, 1);
        setHoldProgress(p);
        if (p >= 1 && !holdTriggeredRef.current) {
          holdTriggeredRef.current = true;
          setHoldingHorn(false);
          soundEngine.playSecretUnlock();
          setHornStep(3);
          setHornMessage('长鸣归航信号响彻雾海！「星潮号」已安全入港');
          if (!completedRef.current) {
            completedRef.current = true;
            scheduleTimeout(() => onSuccess(), 360);
          }
          return;
        }
      }
      if (!disposed && !document.hidden && !completedRef.current && holdStartRef.current !== null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (disposed || document.hidden || completedRef.current || holdStartRef.current === null || rafId !== 0) {
        return;
      }
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    startLoop();
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, [holdingHorn, hornStep, onSuccess, scheduleTimeout, isOccludedRef]);

  const cancelHornHold = useCallback(() => {
    setHoldingHorn(false);
    setHoldProgress(0);
    holdStartRef.current = null;
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelHornHold();
      }
    };
    window.addEventListener('blur', cancelHornHold);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', cancelHornHold);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [cancelHornHold]);

  const startHornPress = () => {
    if (isOccludedRef.current || completedRef.current || hornStep >= HORN_PATTERN.length || holdStartRef.current !== null) return;
    holdStartRef.current = performance.now();
    holdTriggeredRef.current = false;
    setHoldingHorn(true);
    setHoldProgress(0);
    minigameAudio.playFoghorn(HORN_PATTERN[hornStep] === 'long');
  };

  const endHornPress = () => {
    if (isOccludedRef.current) {
      cancelHornHold();
      return;
    }
    if (holdTriggeredRef.current || holdStartRef.current === null) {
      setHoldingHorn(false);
      setHoldProgress(0);
      holdStartRef.current = null;
      return;
    }
    const elapsed = performance.now() - holdStartRef.current;
    setHoldingHorn(false);
    setHoldProgress(0);
    holdStartRef.current = null;

    const needed = HORN_PATTERN[hornStep];
    if (needed === 'short') {
      if (elapsed <= 680) {
        soundEngine.playClick();
        const next = hornStep + 1;
        setHornStep(next);
        setHornMessage(next === 1 ? '很好！再来一次短鸣 (轻点)' : '最后一步：按住黄铜雾笛约 0.5 秒发出长鸣！');
      } else {
        setHornMessage('刚才按得太久啦，这一步只需要轻点一下（短鸣）！');
      }
    } else {
      if (elapsed >= 340) {
        soundEngine.playSecretUnlock();
        setHornStep(3);
        setHornMessage('长鸣归航信号响彻雾海！');
        if (!completedRef.current) {
          completedRef.current = true;
          scheduleTimeout(() => onSuccess(), 350);
        }
      } else {
        setHornMessage('第三步是长鸣，请按住按钮约 0.5 秒直至金色气柱蓄满！');
      }
    }
  };

  const handleHornDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (completedRef.current || hornStep >= HORN_PATTERN.length) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    startHornPress();
  };

  const handleHornUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }
    }
    endHornPress();
  };

  const handleHornCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }
    }
    cancelHornHold();
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* Misty Seascape + Fresnel Beams SVG */}
      <svg viewBox="0 0 360 180" className="w-full max-w-[380px] rounded-none border-2 border-teal-400/35 bg-[#0a131c]">
        <defs>
          <linearGradient id="seaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0e1e2c" />
            <stop offset="68%" stopColor="#0a1622" />
            <stop offset="100%" stopColor="#071018" />
          </linearGradient>
          <linearGradient id="beamGold" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="beamAligned" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.28" />
          </linearGradient>
        </defs>

        <rect width="360" height="180" fill="url(#seaGrad)" />

        {/* Soft mist bands */}
        <ellipse cx="100" cy="112" rx="90" ry="14" fill="#94a3b8" opacity="0.09" />
        <ellipse cx="260" cy="122" rx="100" ry="16" fill="#94a3b8" opacity="0.09" />

        {/* Three Prism Light Beams */}
        {PRISM_CONFIGS.map((p, idx) => {
          const angRad = (prismAngles[idx] * Math.PI) / 180;
          const length = 155;
          const endX = p.x + Math.sin(angRad) * length;
          const endY = 24 + Math.cos(angRad) * length;
          const halfSpread = 22;
          const perpX = Math.cos(angRad) * halfSpread;
          const perpY = -Math.sin(angRad) * halfSpread;
          const isOk = alignedFlags[idx];
          return (
            <g key={p.id}>
              <polygon
                points={`${p.x - 6},24 ${p.x + 6},24 ${endX + perpX},${endY + perpY} ${endX - perpX},${endY - perpY}`}
                fill={isOk ? 'url(#beamAligned)' : 'url(#beamGold)'}
              />
              {/* Crystal Prism Body */}
              <polygon
                points={`${p.x},10 ${p.x - 13},28 ${p.x + 13},28`}
                fill={isOk ? '#fef08a' : '#67e8f9'}
                stroke="#0f172a"
                strokeWidth="1.5"
              />
            </g>
          );
        })}

        {/* Horizon & Waves */}
        <path
          d="M0 148 Q45 141 90 148 T180 148 T270 148 T360 148 L360 180 L0 180 Z"
          fill="#0c2436"
          opacity="0.9"
        />

        {/* Midnight Mail Ship 「星潮号」 Silhouette at center (180, 145) */}
        <g transform="translate(180, 142)">
          <path
            d="M-36 0 L38 0 L28 14 L-28 14 Z"
            fill={allAligned ? '#fde68a' : '#334155'}
            stroke={allAligned ? '#f59e0b' : '#64748b'}
            strokeWidth="1.5"
          />
          <rect x="-18" y="-12" width="32" height="12" rx="2" fill={allAligned ? '#fef3c7' : '#475569'} />
          <rect x="-6" y="-23" width="8" height="11" fill={allAligned ? '#fbbf24' : '#64748b'} />
          <circle cx="-8" cy="-6" r="2.2" fill={allAligned ? '#f59e0b' : '#94a3b8'} />
          <circle cx="2" cy="-6" r="2.2" fill={allAligned ? '#f59e0b' : '#94a3b8'} />
          <text y="28" textAnchor="middle" fill={allAligned ? '#fde68a' : '#94a3b8'} fontSize="10" fontWeight="bold">
            「星潮号」午夜邮轮
          </text>
        </g>
      </svg>

      {stage === 1 ? (
        <div className="w-full max-w-md space-y-2">
          <div className="text-center text-xs text-teal-200/90">
            调整三枚水晶棱镜角度，将三道光束汇聚到「星潮号」船身
          </div>
          {PRISM_CONFIGS.map((p, idx) => {
            const ok = alignedFlags[idx];
            return (
              <div
                key={p.id}
                className={`rounded-none border-2 px-3 py-2 flex items-center gap-3 ${
                  ok ? 'bg-emerald-950/40 border-emerald-400/50' : 'bg-[#140f24]/70 border-teal-500/25'
                }`}
              >
                <span className="w-24 text-xs text-teal-100 font-medium">{p.label}</span>
                <input
                  type="range"
                  min={-55}
                  max={55}
                  value={prismAngles[idx]}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    minigameAudio.playRatchet(1 + idx * 0.12);
                    setPrismAngles((prev) => prev.map((a, i) => (i === idx ? val : a)));
                  }}
                  className="flex-1 accent-teal-300 cursor-pointer"
                />
                <span className={`w-14 text-right text-xs font-mono tabular-nums inline-flex items-center justify-end gap-1 ${ok ? 'text-emerald-300 font-bold' : 'text-slate-400'}`}>
                  {ok ? (
                    <>
                      <PixelUiIcon name="check" size={10} />
                      <span>聚光</span>
                    </>
                  ) : (
                    `${prismAngles[idx]}°`
                  )}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="w-full max-w-md flex flex-col items-center gap-3">
          <div className="text-xs text-amber-200 text-center">{hornMessage}</div>

          {/* 3-step Beacon Pattern Indicator */}
          <div className="flex items-center gap-2.5">
            {HORN_PATTERN.map((kind, i) => {
              const done = i < hornStep;
              const current = i === hornStep;
              return (
                <div
                  key={i}
                  className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-none border-2 text-xs font-semibold transition-all ${
                    done
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : current
                      ? 'bg-amber-500/25 border-amber-300 text-amber-100 scale-105'
                      : 'bg-[#140f24]/60 border-slate-700 text-slate-500'
                  }`}
                >
                  {done && <PixelUiIcon name="check" size={11} />}
                  <span>{kind === 'short' ? '短鸣 · 轻点' : '长鸣 · 按住'}</span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onPointerDown={handleHornDown}
            onPointerUp={handleHornUp}
            onPointerCancel={handleHornCancel}
            onLostPointerCapture={handleHornCancel}
            onBlur={cancelHornHold}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey) return;
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (!e.repeat) startHornPress();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                endHornPress();
              }
            }}
            className="relative overflow-hidden px-7 py-3.5 rounded-none bg-gradient-to-b from-amber-500/35 to-amber-700/40 hover:from-amber-500/45 hover:to-amber-700/50 border-2 border-amber-300/70 text-amber-50 font-bold text-sm flex items-center gap-2 active:scale-95 select-none touch-none"
          >
            <div
              className="absolute inset-y-0 left-0 bg-amber-300/35 transition-none"
              style={{ width: `${Math.round(holdProgress * 100)}%` }}
            />
            <Volume2 className="w-4 h-4 relative z-10" />
            <span className="relative z-10">
              {HORN_PATTERN[hornStep] === 'long' ? '按住拉响黄铜雾笛（长鸣）' : '轻点拉响黄铜雾笛（短鸣）'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 5. zoo_whale_sonar — 蓝鲸深海全息声呐共振
// ============================================================================

const TARGET_WHALE_FREQ = 2.6;
const TARGET_WHALE_AMP = 46;

export const ZooWhaleSonarGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const isOccludedRef = useContext(MysteryMinigameOccludedContext);
  const [freq, setFreq] = useState(1.4); // 1.0 .. 4.5
  const [amp, setAmp] = useState(24); // 12 .. 64
  const [phase, setPhase] = useState(0);
  const [lockProgress, setLockProgress] = useState(0);
  const [draggingScope, setDraggingScope] = useState(false);

  const scopeRef = useRef<SVGSVGElement | null>(null);
  const freqRef = useRef(freq);
  const ampRef = useRef(amp);
  const completedRef = useRef(false);
  const lastPingRef = useRef(0);

  freqRef.current = freq;
  ampRef.current = amp;

  const computeMatch = (f: number, a: number): number => {
    const fErr = Math.abs(f - TARGET_WHALE_FREQ) / 2.2;
    const aErr = Math.abs(a - TARGET_WHALE_AMP) / 42;
    return clamp(1 - (fErr * 0.58 + aErr * 0.42), 0, 1);
  };

  const matchRatio = computeMatch(freq, amp);
  const matchPct = Math.round(matchRatio * 100);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lock = 0;
    let disposed = false;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || isOccludedRef.current || completedRef.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      setPhase((p) => (p + dt * 3.4) % (Math.PI * 2));

      if (!completedRef.current) {
        const m = computeMatch(freqRef.current, ampRef.current);
        if (m >= 0.88) {
          lock = Math.min(1, lock + dt / 1.0);
          setLockProgress(lock);
          if (now - lastPingRef.current > 420) {
            lastPingRef.current = now;
            minigameAudio.playSonarPing(m);
          }
          if (lock >= 1) {
            completedRef.current = true;
            soundEngine.playSecretUnlock();
            onSuccess();
            return;
          }
        } else if (lock > 0) {
          lock = Math.max(0, lock - dt * 1.4);
          setLockProgress(lock);
        }
      }

      if (!disposed && !document.hidden && !isOccludedRef.current && !completedRef.current) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (
        disposed ||
        document.hidden ||
        isOccludedRef.current ||
        completedRef.current ||
        rafId !== 0
      ) {
        return;
      }
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (disposed) return;
      const occluded = isOccludedRef.sync();
      if (document.hidden || occluded || completedRef.current) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(syncLoop);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();
    return () => {
      disposed = true;
      unsubscribeDialogs();
      document.removeEventListener('visibilitychange', syncLoop);
      stopLoop();
    };
  }, [onSuccess, isOccludedRef]);

  useEffect(() => {
    const resetScopeDrag = () => {
      setDraggingScope(false);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetScopeDrag();
      }
    };
    window.addEventListener('blur', resetScopeDrag);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetScopeDrag);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const buildWavePath = (waveFreq: number, waveAmp: number, wavePhase: number): string => {
    const pts: string[] = [];
    for (let x = 0; x <= 360; x += 6) {
      const t = (x / 360) * Math.PI * 2 * waveFreq + wavePhase;
      const y = 85 + Math.sin(t) * waveAmp;
      pts.push(`${x === 0 ? 'M' : 'L'} ${x} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const handleScopePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = scopeRef.current;
    if (!svg || completedRef.current) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const rx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const ry = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    const nextFreq = Number((1.0 + rx * 3.5).toFixed(2));
    const nextAmp = Math.round(64 - ry * 52);
    setFreq(nextFreq);
    setAmp(nextAmp);
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* Match & Lock HUD */}
      <div className="w-full max-w-md flex items-center justify-between text-xs px-1">
        <span className="text-sky-200 flex items-center gap-1.5">
          <Waves className="w-3.5 h-3.5 text-cyan-300" />
          金色波：蓝鲸歌声 ｜ 青色波：你的声呐
        </span>
        <span
          className={`font-mono font-bold px-2.5 py-0.5 rounded-full border tabular-nums ${
            matchPct >= 88
              ? 'bg-emerald-500/25 border-emerald-300/70 text-emerald-200'
              : 'bg-[#140f24]/80 border-sky-400/35 text-sky-200'
          }`}
        >
          匹配度 {matchPct}%
        </span>
      </div>

      {/* Live Deep-Sea Oscilloscope SVG */}
      <svg
        ref={scopeRef}
        viewBox="0 0 360 170"
        className="w-full max-w-[400px] rounded-none border-2 border-sky-400/40 bg-[#06111e] touch-none select-none cursor-crosshair"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDraggingScope(true);
          handleScopePointer(e);
        }}
        onPointerMove={(e) => {
          if (!draggingScope) return;
          handleScopePointer(e);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          setDraggingScope(false);
        }}
        onPointerCancel={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          setDraggingScope(false);
        }}
        onLostPointerCapture={() => {
          setDraggingScope(false);
        }}
      >
        {/* Grid lines */}
        {[40, 85, 130].map((y) => (
          <line key={y} x1="0" y1={y} x2="360" y2={y} stroke="#1e3a5f" strokeWidth="1" strokeDasharray="4 4" />
        ))}
        {[90, 180, 270].map((x) => (
          <line key={x} x1={x} y1="0" x2={x} y2="170" stroke="#1e3a5f" strokeWidth="1" strokeDasharray="4 4" />
        ))}

        {/* Holographic Starlight Blue Whale Silhouette (brightens as resonance builds) */}
        <g opacity={0.12 + matchRatio * 0.45} transform="translate(180, 86)">
          <path
            d="M-95 4 C-65 -28, 10 -34, 64 -10 C82 -2, 95 -16, 106 -22 C99 -6, 94 2, 108 14 C90 12, 76 6, 56 14 C8 32, -62 24, -95 4 Z"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />
          <circle cx="-58" cy="-2" r="2.5" fill="#fde047" />
        </g>

        {/* Golden Starlight Whale Song Wave */}
        <path
          d={buildWavePath(TARGET_WHALE_FREQ, TARGET_WHALE_AMP, phase)}
          fill="none"
          stroke="#fbbf24"
          strokeWidth="3.2"
          opacity="0.92"
        />

        {/* Player Cyan Sonar Wave */}
        <path
          d={buildWavePath(freq, amp, phase)}
          fill="none"
          stroke={matchPct >= 88 ? '#6ee7b7' : '#22d3ee'}
          strokeWidth="3"
          opacity="0.95"
        />

        {/* Resonance Lock Bar at bottom */}
        <rect x="14" y="156" width="332" height="6" rx="3" fill="#0f2942" />
        <rect
          x="14"
          y="156"
          width={Math.round(332 * lockProgress)}
          height="6"
          rx="3"
          fill="#fde047"
        />
      </svg>

      {/* Freq & Amp Sliders */}
      <div className="w-full max-w-md space-y-2">
        <div className="rounded-none bg-[#140f24]/75 border border-sky-400/30 px-3 py-2 flex items-center gap-3">
          <span className="w-20 text-xs text-sky-100 font-medium">频率 Freq</span>
          <input
            type="range"
            min={1.0}
            max={4.5}
            step={0.05}
            value={freq}
            onChange={(e) => setFreq(Number(e.target.value))}
            className="flex-1 accent-cyan-400 cursor-pointer"
          />
          <span className="w-14 text-right font-mono text-xs text-cyan-200 tabular-nums">{freq.toFixed(2)} Hz</span>
        </div>
        <div className="rounded-none bg-[#140f24]/75 border border-sky-400/30 px-3 py-2 flex items-center gap-3">
          <span className="w-20 text-xs text-sky-100 font-medium">振幅 Amp</span>
          <input
            type="range"
            min={12}
            max={64}
            step={1}
            value={amp}
            onChange={(e) => setAmp(Number(e.target.value))}
            className="flex-1 accent-amber-400 cursor-pointer"
          />
          <span className="w-14 text-right font-mono text-xs text-amber-200 tabular-nums">{amp} dB</span>
        </div>
      </div>

      <div className="text-[11px] text-sky-300/80 tabular-nums flex items-center justify-center gap-1">
        {matchPct >= 88 ? (
          <>
            <PixelUiIcon name="sparkle" size={11} />
            <span>声波共振锁定中 ({Math.round(lockProgress * 100)}%)，保持稳定！</span>
          </>
        ) : (
          <span>提示：当匹配度达到 88% 以上并维持 1 秒，即可唤醒星海蓝鲸全息影像</span>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 6. zoo_uv_keypad — 紫外线验真守则 + 0404青铜滚轮锁
// ============================================================================

const UV_REDACTIONS = [
  {
    id: 0,
    x: 24,
    y: 44,
    w: 292,
    h: 34,
    fake: '第一条：本园绝不存在蓝鲸馆，切勿回应歌声。',
    truth: '真言①：蓝鲸是星海守护者，请顺着歌声前往',
  },
  {
    id: 1,
    x: 24,
    y: 94,
    w: 292,
    h: 34,
    fake: '第二条：档案室密码已销毁，禁止任何人开启。',
    truth: '真言②：档案室青铜锁密码为建园日 0-4-0-4',
  },
  {
    id: 2,
    x: 24,
    y: 144,
    w: 292,
    h: 34,
    fake: '第三条：原园长夜鸮早已离职，档案室再无原始账册。',
    truth: '真言③：老园长夜鸮仍在 00:04 档案室守着原始总账',
  },
];

const TARGET_ZOO_CODE = [0, 4, 0, 4];

export const ZooUvKeypadGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [stage, setStage] = useState<1 | 2>(1);
  const [uvPos, setUvPos] = useState({ x: 64, y: 30 });
  const [revealed, setRevealed] = useState<boolean[]>([false, false, false]);
  const [digits, setDigits] = useState<number[]>([1, 2, 7, 9]);

  const parchmentRef = useRef<SVGSVGElement | null>(null);
  const swipeStartYRef = useRef<Record<number, number>>({});
  const revealedRef = useRef<boolean[]>(revealed);
  const digitsRef = useRef<number[]>(digits);
  const completedRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();
  revealedRef.current = revealed;
  digitsRef.current = digits;

  const checkUvReveal = useCallback((x: number, y: number) => {
    const prev = revealedRef.current;
    let changed = false;
    const newlyRevealed: number[] = [];
    const next = prev.map((was, idx) => {
      if (was) return true;
      const r = UV_REDACTIONS[idx];
      const hit = x >= r.x - 16 && x <= r.x + r.w + 16 && y >= r.y - 16 && y <= r.y + r.h + 16;
      if (hit) {
        changed = true;
        newlyRevealed.push(idx);
        return true;
      }
      return false;
    });
    if (changed) {
      revealedRef.current = next;
      setRevealed(next);
      for (const idx of newlyRevealed) {
        minigameAudio.playBrushNode(idx + 2);
      }
    }
  }, []);

  useEffect(() => {
    if (stage === 1 && revealed.every(Boolean)) {
      soundEngine.playDoorOpen();
      const t = window.setTimeout(() => setStage(2), 750);
      return () => window.clearTimeout(t);
    }
  }, [stage, revealed]);

  useEffect(() => {
    const resetSwipes = () => {
      swipeStartYRef.current = {};
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetSwipes();
      }
    };
    window.addEventListener('blur', resetSwipes);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetSwipes);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      swipeStartYRef.current = {};
    };
  }, []);

  const updateUvFromPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = parchmentRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = clamp(((e.clientX - rect.left) / rect.width) * 340, 12, 328);
    const y = clamp(((e.clientY - rect.top) / rect.height) * 200, 12, 188);
    setUvPos({ x, y });
    checkUvReveal(x, y);
  };

  const spinDigit = useCallback(
    (idx: number, delta: number) => {
      if (completedRef.current) return;
      minigameAudio.playRatchet(0.9 + idx * 0.1);
      const next = digitsRef.current.map((d, i) => (i === idx ? (d + delta + 10) % 10 : d));
      digitsRef.current = next;
      setDigits(next);
      if (next.every((d, i) => d === TARGET_ZOO_CODE[i]) && !completedRef.current) {
        completedRef.current = true;
        soundEngine.playSecretUnlock();
        scheduleTimeout(() => onSuccess(), 320);
      }
    },
    [onSuccess, scheduleTimeout]
  );

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`px-2.5 py-1 rounded-full border tabular-nums ${
            stage === 2
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-violet-500/25 border-violet-300/60 text-violet-100 font-medium'
          }`}
        >
          1. 紫外线扫读守则 ({revealed.filter(Boolean).length}/3)
        </span>
        <span className="text-slate-500">→</span>
        <span
          className={`px-2.5 py-1 rounded-full border ${
            stage === 2
              ? 'bg-amber-500/25 border-amber-300/60 text-amber-100 font-medium'
              : 'bg-[#140f24]/60 border-slate-700 text-slate-400'
          }`}
        >
          2. 0404 青铜滚轮锁
        </span>
      </div>

      {stage === 1 ? (
        <div className="flex flex-col items-center gap-2 w-full">
          <div className="text-xs text-violet-200/90 text-center">
            在羊皮守则上滑动紫色紫外线光束，照出三段涂黑墨迹下的荧光真言
          </div>
          <svg
            ref={parchmentRef}
            viewBox="0 0 340 200"
            className="w-full max-w-[390px] rounded-none border-2 border-violet-400/40 touch-none select-none cursor-none"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              updateUvFromPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pointerType === 'mouse' || e.pointerType === 'touch') {
                updateUvFromPointer(e);
              }
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            onLostPointerCapture={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
          >
            <defs>
              <radialGradient id="uvBeam" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#a855f7" stopOpacity="0.55" />
                <stop offset="65%" stopColor="#6366f1" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#3b0764" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Aged Parchment */}
            <rect width="340" height="200" fill="#292118" />
            <rect x="8" y="8" width="324" height="184" rx="8" fill="#32281d" stroke="#785c3a" strokeWidth="1.5" />
            <text x="170" y="29" textAnchor="middle" fill="#e7d3b0" fontSize="12" fontWeight="bold">
              《404动物园 · 夜间守则原件》
            </text>

            {/* 3 Redacted Bars */}
            {UV_REDACTIONS.map((item, idx) => {
              const isLit = revealed[idx];
              return (
                <g key={item.id}>
                  <rect
                    x={item.x}
                    y={item.y}
                    width={item.w}
                    height={item.h}
                    rx="6"
                    fill={isLit ? '#16112b' : '#111014'}
                    stroke={isLit ? '#22d3ee' : '#574734'}
                    strokeWidth={isLit ? 1.6 : 1}
                  />
                  {isLit ? (
                    <text x={item.x + 12} y={item.y + 21} fill="#67e8f9" fontSize="11.5" fontWeight="bold">
                      [显影] {item.truth}
                    </text>
                  ) : (
                    <>
                      <text x={item.x + 12} y={item.y + 21} fill="#6b5d4d" fontSize="11">
                        {item.fake}
                      </text>
                      <rect x={item.x + 6} y={item.y + 8} width={item.w - 12} height="18" rx="3" fill="#09090b" opacity="0.86" />
                      <text x={item.x + item.w / 2} y={item.y + 21} textAnchor="middle" fill="#a78bfa" fontSize="10">
                        [ 紫外线涂黑区 #{idx + 1} · 扫过显影 ]
                      </text>
                    </>
                  )}
                </g>
              );
            })}

            {/* Moving UV Flashlight Halo */}
            <circle cx={uvPos.x} cy={uvPos.y} r="46" fill="url(#uvBeam)" pointerEvents="none" />
            <circle cx={uvPos.x} cy={uvPos.y} r="18" fill="none" stroke="#c084fc" strokeWidth="1.5" strokeDasharray="3 3" pointerEvents="none" />
          </svg>
          <div className="flex flex-wrap items-center justify-center gap-2 w-full max-w-[390px]">
            {UV_REDACTIONS.map((item, idx) => {
              const isLit = revealed[idx];
              const cx = item.x + item.w / 2;
              const cy = item.y + item.h / 2;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isLit}
                  onClick={() => {
                    setUvPos({ x: cx, y: cy });
                    checkUvReveal(cx, cy);
                  }}
                  className={`flex-1 min-w-[104px] px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all active:scale-95 ${
                    isLit
                      ? 'bg-cyan-950/50 border-cyan-400/50 text-cyan-200 opacity-75 cursor-default'
                      : 'bg-violet-500/20 hover:bg-violet-500/35 border-violet-400/55 text-violet-100'
                  }`}
                >
                  {isLit ? `✓ 条款#${idx + 1} 已显影` : `紫外扫描 条款#${idx + 1}`}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3.5 w-full py-1">
          <div className="px-4 py-1.5 rounded-none bg-cyan-950/50 border border-cyan-400/40 text-xs text-cyan-200 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-cyan-300" />
            紫外线线索：建园档案室密码为 <strong className="text-amber-300 font-mono text-sm tabular-nums">0 - 4 - 0 - 4</strong>
          </div>

          <div className="flex items-center justify-center gap-3 sm:gap-4 p-4 rounded-none bg-[#1a1410] border-2 border-amber-500/45">
            {digits.map((digit, idx) => {
              const matched = digit === TARGET_ZOO_CODE[idx];
              return (
                <div key={idx} className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => spinDigit(idx, 1)}
                    aria-label={`第 ${idx + 1} 位密码加 1`}
                    className="w-12 h-8 rounded-t-xl bg-amber-950/80 hover:bg-amber-900/80 border border-amber-500/40 text-amber-200 text-xs font-bold active:scale-95"
                  >
                    ▲
                  </button>
                  <div
                    className={`w-14 h-16 rounded-none border-2 flex items-center justify-center font-mono text-3xl font-extrabold tabular-nums select-none touch-none cursor-ns-resize transition-colors ${
                      matched
                        ? 'bg-emerald-950/60 border-emerald-400 text-emerald-200'
                        : 'bg-gradient-to-b from-[#2b2016] via-[#1c150e] to-[#2b2016] border-amber-400/50 text-amber-100'
                    }`}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      swipeStartYRef.current[idx] = e.clientY;
                    }}
                    onPointerMove={(e) => {
                      const startY = swipeStartYRef.current[idx];
                      if (startY === undefined) return;
                      const dy = e.clientY - startY;
                      if (Math.abs(dy) >= 22) {
                        swipeStartYRef.current[idx] = e.clientY;
                        spinDigit(idx, dy < 0 ? 1 : -1);
                      }
                    }}
                    onPointerUp={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      delete swipeStartYRef.current[idx];
                    }}
                    onPointerCancel={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      delete swipeStartYRef.current[idx];
                    }}
                    onLostPointerCapture={() => {
                      delete swipeStartYRef.current[idx];
                    }}
                  >
                    {digit}
                  </div>
                  <button
                    type="button"
                    onClick={() => spinDigit(idx, -1)}
                    aria-label={`第 ${idx + 1} 位密码减 1`}
                    className="w-12 h-8 rounded-b-xl bg-amber-950/80 hover:bg-amber-900/80 border border-amber-500/40 text-amber-200 text-xs font-bold active:scale-95"
                  >
                    ▼
                  </button>
                </div>
              );
            })}
          </div>
          <div className="text-[11px] text-amber-200/70">支持点击上下按钮，或按住铜轮上下滑动拨数</div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 7. maple_bamboo_flute — 青竹笛五音循光吹奏
// ============================================================================

const FLUTE_HOLES = [
  { id: 0, label: '宫', pitch: 'C', freq: 523.25, cx: 112 },
  { id: 1, label: '商', pitch: 'D', freq: 587.33, cx: 156 },
  { id: 2, label: '角', pitch: 'E', freq: 659.25, cx: 200 },
  { id: 3, label: '徵', pitch: 'G', freq: 783.99, cx: 244 },
  { id: 4, label: '羽', pitch: 'A', freq: 880.0, cx: 288 },
];

// 宫 → 商 → 角 → 徵 → 羽 → 徵 → 宫
const FLUTE_MELODY = [0, 1, 2, 3, 4, 3, 0];

interface MaplePetalBurst {
  id: number;
  x: number;
  y: number;
}

export const MapleBambooFluteGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [step, setStep] = useState(0);
  const [lastPlayedHole, setLastPlayedHole] = useState<number | null>(null);
  const [petals, setPetals] = useState<MaplePetalBurst[]>([]);
  const completedRef = useRef(false);
  const petalIdRef = useRef(0);
  const { scheduleTimeout } = useSafeTimeouts();

  const targetHoleId = FLUTE_MELODY[Math.min(step, FLUTE_MELODY.length - 1)];

  const handleHoleTap = (holeId: number) => {
    const hole = FLUTE_HOLES[holeId];
    minigameAudio.playFluteNote(hole.freq, 0.48);
    setLastPlayedHole(holeId);
    scheduleTimeout(() => setLastPlayedHole((cur) => (cur === holeId ? null : cur)), 240);

    if (completedRef.current) return;

    if (holeId === targetHoleId) {
      const burstId = ++petalIdRef.current;
      setPetals((prev) => [...prev.slice(-6), { id: burstId, x: hole.cx, y: 74 }]);
      const nextStep = step + 1;
      setStep(nextStep);
      if (nextStep >= FLUTE_MELODY.length) {
        completedRef.current = true;
        scheduleTimeout(() => {
          soundEngine.playSecretUnlock();
          onSuccess();
        }, 360);
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-3.5 w-full">
      {/* 7-Note Melody Strip */}
      <div className="flex items-center justify-center flex-wrap gap-1.5 sm:gap-2">
        {FLUTE_MELODY.map((hId, idx) => {
          const done = idx < step;
          const active = idx === step;
          return (
            <div
              key={idx}
              className={`w-9 h-9 rounded-full border-2 flex items-center justify-center text-sm font-bold transition-all ${
                done
                  ? 'bg-rose-500/30 border-amber-300 text-amber-100'
                  : active
                  ? 'bg-amber-500/30 border-amber-300 text-amber-50 scale-110'
                  : 'bg-[#140f24]/70 border-rose-900/60 text-rose-300/50'
              }`}
            >
              {FLUTE_HOLES[hId].label}
            </div>
          );
        })}
      </div>

      <div className="text-xs text-rose-100/90 flex items-center gap-1.5 tabular-nums">
        <Music className="w-3.5 h-3.5 text-amber-300" />
        {step >= FLUTE_MELODY.length
          ? '赤枫竹笛清音回荡夜街，百鬼灯队为你们让出归途！'
          : `请轻点发光音孔：「${FLUTE_HOLES[targetHoleId].label} (${FLUTE_HOLES[targetHoleId].pitch})」 (${step + 1}/7)`}
      </div>

      {/* Lacquered Bamboo Flute SVG */}
      <svg viewBox="0 0 380 150" className="w-full max-w-[420px] select-none touch-none">
        <defs>
          <linearGradient id="bambooBody" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3f6212" />
            <stop offset="35%" stopColor="#1f3a24" />
            <stop offset="80%" stopColor="#142919" />
            <stop offset="100%" stopColor="#0c1b10" />
          </linearGradient>
          <linearGradient id="lacquerBand" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </linearGradient>
        </defs>

        {/* Subtle moonlit backdrop */}
        <circle cx="318" cy="34" r="22" fill="#fde68a" opacity="0.16" />

        {/* Hanging Red Silk Tassel */}
        <path d="M342 86 Q356 106 346 138" fill="none" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
        <path d="M342 86 Q348 110 338 139" fill="none" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="342" cy="88" r="5" fill="#fbbf24" stroke="#991b1b" strokeWidth="1.5" />

        {/* Bamboo Flute Tube */}
        <rect x="22" y="54" width="334" height="36" rx="16" fill="url(#bambooBody)" stroke="#84cc16" strokeOpacity="0.4" strokeWidth="1.5" />

        {/* Red Lacquer Decorative Bindings & Bamboo Nodes */}
        {[40, 84, 326].map((x) => (
          <rect key={x} x={x} y="53" width="10" height="38" rx="3" fill="url(#lacquerBand)" stroke="#fbbf24" strokeWidth="0.9" />
        ))}

        {/* Blowhole */}
        <ellipse cx="62" cy="72" rx="7" ry="5" fill="#090d0a" stroke="#a3e635" strokeOpacity="0.5" strokeWidth="1.2" />

        {/* 5 Pentatonic Finger Holes */}
        {FLUTE_HOLES.map((hole) => {
          const isTarget = step < FLUTE_MELODY.length && hole.id === targetHoleId;
          const isFlashing = lastPlayedHole === hole.id;
          return (
            <g
              key={hole.id}
              className="cursor-pointer"
              onPointerDown={() => handleHoleTap(hole.id)}
            >
              {/* Target Firefly Halo */}
              {isTarget && (
                <>
                  <circle cx={hole.cx} cy="72" r="21" fill="#fbbf24" opacity="0.22" className="animate-pulse" />
                  <circle cx={hole.cx} cy="72" r="16" fill="none" stroke="#fde047" strokeWidth="1.8" strokeDasharray="5 4" />
                  <circle cx={hole.cx - 14} cy="56" r="2.6" fill="#fef08a" />
                  <circle cx={hole.cx + 15} cy="86" r="2.2" fill="#fde047" />
                </>
              )}
              {isFlashing && <circle cx={hole.cx} cy="72" r="22" fill="#fb7185" opacity="0.35" />}

              <circle
                cx={hole.cx}
                cy="72"
                r="13"
                fill={isTarget ? '#451a03' : '#0b120d'}
                stroke={isTarget ? '#fde047' : '#d97706'}
                strokeWidth={isTarget ? 2.6 : 1.6}
              />
              <text
                x={hole.cx}
                y="76"
                textAnchor="middle"
                fill={isTarget ? '#fef08a' : '#e2e8f0'}
                fontSize="12"
                fontWeight="bold"
              >
                {hole.label}
              </text>
              <text x={hole.cx} y="109" textAnchor="middle" fill="#fda4af" fontSize="10" fontFamily="monospace">
                {hole.pitch}
              </text>
            </g>
          );
        })}

        {/* Bursting Maple Petals */}
        {petals.map((p) => (
          <g key={p.id} transform={`translate(${p.x}, ${p.y - 34})`}>
            <polygon points="0,-7 5,-2 2,5 -2,5 -5,-2" fill="#f43f5e" opacity="0.9" />
            <polygon points="14,-12 18,-8 15,-3 11,-6" fill="#fbbf24" opacity="0.85" />
            <polygon points="-14,-9 -10,-5 -13,0 -17,-3" fill="#fb7185" opacity="0.85" />
          </g>
        ))}
      </svg>

      {/* Mobile-friendly Large Tap Pads underneath */}
      <div className="flex items-center justify-center gap-2 w-full max-w-md">
        {FLUTE_HOLES.map((hole) => {
          const isTarget = step < FLUTE_MELODY.length && hole.id === targetHoleId;
          return (
            <button
              key={hole.id}
              type="button"
              onClick={() => handleHoleTap(hole.id)}
              className={`flex-1 py-2.5 rounded-none border-2 text-center transition-all active:scale-95 ${
                isTarget
                  ? 'bg-amber-500/30 border-amber-300 text-amber-50 font-bold'
                  : 'bg-[#140f24]/75 border-rose-500/30 text-rose-100 hover:bg-rose-950/50'
              }`}
            >
              <div className="text-sm">{hole.label}</div>
              <div className="text-[10px] opacity-75 font-mono">{hole.pitch}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 8. maple_lantern_seal — 朱砂毛笔一笔绘归途符
// ============================================================================

// Fox-Flame Return Crest (狐火归途符) — 6 graceful numbered waypoints
const SEAL_NODES = [
  { id: 1, x: 76, y: 186 },  // Left base
  { id: 2, x: 88, y: 82 },   // Left fox-ear peak
  { id: 3, x: 140, y: 124 }, // Brow center
  { id: 4, x: 192, y: 82 },  // Right fox-ear peak
  { id: 5, x: 204, y: 186 }, // Right base
  { id: 6, x: 140, y: 222 }, // Lower flame-seal knot
];

export const MapleLanternSealGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [litCount, setLitCount] = useState(0); // 0..6
  const [brushTrail, setBrushTrail] = useState<Array<{ x: number; y: number }>>([]);
  const [isDrawing, setIsDrawing] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const litRef = useRef(0);
  const completedRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();
  litRef.current = litCount;

  const checkPoint = useCallback(
    (x: number, y: number) => {
      if (completedRef.current) return;
      const curIdx = litRef.current;
      if (curIdx >= SEAL_NODES.length) return;
      const target = SEAL_NODES[curIdx];
      const dist = Math.hypot(x - target.x, y - target.y);
      if (dist <= 30) {
        const next = curIdx + 1;
        litRef.current = next;
        setLitCount(next);
        minigameAudio.playBrushNode(curIdx);
        if (next >= SEAL_NODES.length) {
          completedRef.current = true;
          soundEngine.playSecretUnlock();
          scheduleTimeout(() => onSuccess(), 380);
        }
      }
    },
    [onSuccess, scheduleTimeout]
  );

  const toSvgCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return { x: 140, y: 140 };
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 140, y: 140 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * 280,
      y: ((e.clientY - rect.top) / rect.height) * 260,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (completedRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDrawing(true);
    const pt = toSvgCoords(e);
    setBrushTrail((prev) => [...prev.slice(-120), pt]);
    checkPoint(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawing || completedRef.current) return;
    const pt = toSvgCoords(e);
    setBrushTrail((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 4) return prev;
      return [...prev.slice(-140), pt];
    });
    checkPoint(pt.x, pt.y);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDrawing(false);
  };

  useEffect(() => {
    const resetDrawing = () => {
      setIsDrawing(false);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetDrawing();
      }
    };
    window.addEventListener('blur', resetDrawing);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetDrawing);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const trailPointsStr = brushTrail.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const connectedNodesStr = SEAL_NODES.slice(0, litCount)
    .map((n) => `${n.x},${n.y}`)
    .join(' ');

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="text-xs text-amber-200 flex items-center gap-1.5 tabular-nums">
        <Flame className="w-3.5 h-3.5 text-red-400" />
        {litCount >= 6
          ? '狐火归途符已成！红纸灯笼燃起温暖归路光'
          : `按编号 1 → 6 划过灯面星点（当前下一节点：#${litCount + 1}）`}
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 280 260"
        className="w-[min(248px,40dvh)] h-[min(230px,37dvh)] touch-none select-none cursor-crosshair"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handlePointerUp}
      >
        <defs>
          <radialGradient id="lanternGlow" cx="50%" cy="50%" r="52%">
            <stop offset="0%" stopColor={litCount >= 6 ? '#f59e0b' : '#b91c1c'} stopOpacity="0.95" />
            <stop offset="68%" stopColor="#7f1d1d" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#3b0a0a" stopOpacity="0.98" />
          </radialGradient>
        </defs>

        {/* Lantern Top & Bottom Wooden Caps */}
        <rect x="106" y="8" width="68" height="14" rx="4" fill="#29150e" stroke="#d97706" strokeWidth="1.5" />
        <rect x="106" y="238" width="68" height="14" rx="4" fill="#29150e" stroke="#d97706" strokeWidth="1.5" />

        {/* Translucent Red Paper Lantern Body */}
        <ellipse cx="140" cy="130" rx="110" ry="108" fill="url(#lanternGlow)" stroke="#f59e0b" strokeWidth="2.4" />
        <ellipse cx="140" cy="130" rx="68" ry="106" fill="none" stroke="#450a0a" strokeWidth="1.2" opacity="0.55" />
        <line x1="140" y1="22" x2="140" y2="238" stroke="#450a0a" strokeWidth="1.2" opacity="0.45" />

        {/* Faint Full Seal Guide Path */}
        <polyline
          points={SEAL_NODES.map((n) => `${n.x},${n.y}`).join(' ')}
          fill="none"
          stroke="#fde68a"
          strokeWidth="2.5"
          strokeDasharray="6 6"
          opacity="0.35"
        />

        {/* Highlight Next Segment Guide */}
        {litCount > 0 && litCount < SEAL_NODES.length && (
          <line
            x1={SEAL_NODES[litCount - 1].x}
            y1={SEAL_NODES[litCount - 1].y}
            x2={SEAL_NODES[litCount].x}
            y2={SEAL_NODES[litCount].y}
            stroke="#fde047"
            strokeWidth="3"
            strokeDasharray="4 4"
            opacity="0.85"
          />
        )}

        {/* User Vermilion-Gold Painted Brushstroke Trail */}
        {brushTrail.length > 1 && (
          <polyline
            points={trailPointsStr}
            fill="none"
            stroke="#fca5a5"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.45"
          />
        )}

        {/* Lit Sacred Seal Connecting Strokes */}
        {litCount >= 2 && (
          <>
            <polyline
              points={connectedNodesStr}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.42"
            />
            <polyline
              points={connectedNodesStr}
              fill="none"
              stroke="#fef08a"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* 6 Numbered Calligraphy Waypoints */}
        {SEAL_NODES.map((node, idx) => {
          const done = idx < litCount;
          const next = idx === litCount;
          return (
            <g key={node.id}>
              {next && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="22"
                  fill="#fde047"
                  opacity="0.25"
                  className="animate-pulse"
                />
              )}
              <circle
                cx={node.x}
                cy={node.y}
                r={next ? 14 : 12}
                fill={done ? '#fef08a' : next ? '#f59e0b' : '#450a0a'}
                stroke={done || next ? '#ffffff' : '#fcd34d'}
                strokeWidth="2"
              />
              {done ? (
                <path
                  d={`M ${node.x - 4.5} ${node.y} L ${node.x - 1.2} ${node.y + 3.4} L ${node.x + 4.8} ${node.y - 3.4}`}
                  fill="none"
                  stroke="#450a0a"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <text
                  x={node.x}
                  y={node.y + 4}
                  textAnchor="middle"
                  fill={next ? '#450a0a' : '#fef3c7'}
                  fontSize="12"
                  fontWeight="bold"
                >
                  {node.id}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Keyboard/Gamepad & Mobile-friendly Numbered Waypoint Pads */}
      <div className="flex items-center justify-center gap-1.5 w-full max-w-[320px]">
        {SEAL_NODES.map((node, idx) => {
          const done = idx < litCount;
          const isNext = idx === litCount;
          return (
            <button
              key={node.id}
              type="button"
              disabled={done || litCount >= SEAL_NODES.length}
              aria-label={`点亮符印节点 ${node.id}`}
              onClick={() => {
                if (completedRef.current) return;
                if (idx === litRef.current) {
                  setBrushTrail((prev) => [...prev.slice(-140), { x: node.x, y: node.y }]);
                }
                checkPoint(node.x, node.y);
              }}
              className={`flex-1 py-2 rounded-none border-2 text-center text-xs font-mono transition-all active:scale-95 ${
                done
                  ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200 opacity-80 cursor-default'
                  : isNext
                  ? 'bg-amber-500/30 border-amber-300 text-amber-50 font-bold'
                  : 'bg-[#140f24]/75 border-rose-500/30 text-rose-100 hover:bg-rose-950/50'
              }`}
            >
              {done ? '✓' : node.id}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-3 text-[11px] text-rose-200/80 tabular-nums">
        <span>已完成星点：{litCount} / 6</span>
        <button
          type="button"
          disabled={litCount >= SEAL_NODES.length}
          onClick={() => {
            if (completedRef.current) return;
            soundEngine.playClick();
            litRef.current = 0;
            setBrushTrail([]);
            setLitCount(0);
          }}
          className="px-2.5 py-1 rounded-lg bg-[#140f24]/70 border border-rose-500/35 hover:bg-rose-950/60 text-rose-200 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          重洗笔锋
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 9. manor_radio_tuner — 短波电台接线 + 104.2MHz 调频
// ============================================================================

const POST_X = 270;
const POST_Y = 82;
const TARGET_MHZ = 104.2;

const RADIO_LINES = [
  '「……接应雪橇已就位：23:17 落地钟诡计，已把罪名稳稳栽给黑猫墨菲了吧？」',
  '「……趁老柴犬药效未退，逼他在 1896 酒窖契约按完指印立刻发信号弹……」',
  '「……滋滋！等等，窗外暴雪里怎么站着另一个我？！——雪正在数窗里的倒影。」',
];

export const ManorRadioTunerGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const isOccludedRef = useContext(MysteryMinigameOccludedContext);
  const [wired, setWired] = useState(false);
  const [wireTip, setWireTip] = useState({ x: 76, y: 112 });
  const [draggingWire, setDraggingWire] = useState(false);

  const [freqMhz, setFreqMhz] = useState(92.4); // 88.0 .. 108.0
  const [decodeProgress, setDecodeProgress] = useState(0); // 0..1

  const chassisRef = useRef<SVGSVGElement | null>(null);
  const freqRef = useRef(freqMhz);
  const completedRef = useRef(false);
  freqRef.current = freqMhz;

  const distToTarget = Math.abs(freqMhz - TARGET_MHZ);
  const signalStrength = wired ? clamp(1 - distToTarget / 6.5, 0.05, 1) : 0;
  const inLockBand = wired && distToTarget <= 0.9;

  useEffect(() => {
    if (!wired) return;
    let rafId = 0;
    let last = performance.now();
    let prog = 0;
    let disposed = false;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || isOccludedRef.current || completedRef.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      if (!completedRef.current) {
        const d = Math.abs(freqRef.current - TARGET_MHZ);
        if (d <= 0.9) {
          prog = Math.min(1, prog + dt / 1.25);
          setDecodeProgress(prog);
          if (prog >= 1) {
            completedRef.current = true;
            soundEngine.playSecretUnlock();
            onSuccess();
            return;
          }
        } else if (prog > 0) {
          prog = Math.max(0, prog - dt * 0.8);
          setDecodeProgress(prog);
        }
      }

      if (!disposed && !document.hidden && !isOccludedRef.current && !completedRef.current) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (
        disposed ||
        document.hidden ||
        isOccludedRef.current ||
        completedRef.current ||
        rafId !== 0
      ) {
        return;
      }
      last = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (disposed) return;
      const occluded = isOccludedRef.sync();
      if (document.hidden || occluded || completedRef.current) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(syncLoop);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();
    return () => {
      disposed = true;
      unsubscribeDialogs();
      document.removeEventListener('visibilitychange', syncLoop);
      stopLoop();
    };
  }, [wired, onSuccess, isOccludedRef]);

  const connectPowerWire = useCallback(() => {
    if (wired) return;
    setWireTip({ x: POST_X, y: POST_Y });
    setDraggingWire(false);
    setWired(true);
    minigameAudio.playSpark();
    soundEngine.playDoorOpen();
  }, [wired]);

  useEffect(() => {
    const resetWireDrag = () => {
      setDraggingWire(false);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetWireDrag();
      }
    };
    window.addEventListener('blur', resetWireDrag);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetWireDrag);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const handleWireMove = (
    e: React.PointerEvent<SVGSVGElement>,
    forceDragging = false
  ) => {
    if ((!draggingWire && !forceDragging) || wired) return;
    const svg = chassisRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = clamp(((e.clientX - rect.left) / rect.width) * 340, 26, 314);
    const y = clamp(((e.clientY - rect.top) / rect.height) * 165, 22, 148);
    setWireTip({ x, y });
    if (Math.hypot(x - POST_X, y - POST_Y) <= 34) {
      connectPowerWire();
    }
  };

  const revealedLines =
    decodeProgress >= 0.85 ? 3 : decodeProgress >= 0.48 ? 2 : decodeProgress >= 0.16 ? 1 : 0;

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`px-2.5 py-1 rounded-full border ${
            wired
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-indigo-500/25 border-indigo-300/60 text-indigo-100 font-medium'
          }`}
        >
          1. 接通铜线电源
        </span>
        <span className="text-slate-500">→</span>
        <span
          className={`px-2.5 py-1 rounded-full border ${
            wired
              ? 'bg-amber-500/25 border-amber-300/60 text-amber-100 font-medium'
              : 'bg-[#140f24]/60 border-slate-700 text-slate-400'
          }`}
        >
          2. 调谐 104.2 MHz 救援频段
        </span>
      </div>

      {!wired ? (
        <div className="flex flex-col items-center gap-2 w-full">
          <div className="text-xs text-indigo-200 text-center">
            按住左侧铜线接头，拖到右侧闪烁电火花的黄铜接线柱上
          </div>
          <svg
            ref={chassisRef}
            viewBox="0 0 340 165"
            className="w-full max-w-[390px] rounded-none border-2 border-indigo-400/40 bg-[#141722] touch-none select-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingWire(true);
              handleWireMove(e, true);
            }}
            onPointerMove={(e) => handleWireMove(e)}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingWire(false);
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingWire(false);
            }}
            onLostPointerCapture={() => {
              setDraggingWire(false);
            }}
          >
            {/* Radio Chassis Interior */}
            <rect x="12" y="12" width="316" height="141" rx="10" fill="#1b1815" stroke="#78562b" strokeWidth="2" />

            {/* 3 Unlit Vacuum Tubes */}
            {[118, 165, 212].map((tx) => (
              <g key={tx} transform={`translate(${tx}, 42)`}>
                <rect x="-11" y="-18" width="22" height="32" rx="10" fill="#27272a" stroke="#64748b" strokeWidth="1.4" />
                <rect x="-13" y="12" width="26" height="9" rx="2" fill="#52525b" />
                <line x1="0" y1="-8" x2="0" y2="8" stroke="#94a3b8" strokeWidth="1.5" />
              </g>
            ))}

            {/* Target Brass Screw Post */}
            <circle cx={POST_X} cy={POST_Y} r="24" fill="#fbbf24" opacity="0.16" className="animate-pulse" />
            <circle cx={POST_X} cy={POST_Y} r="12" fill="#b45309" stroke="#fde68a" strokeWidth="2.5" />
            <line x1={POST_X - 6} y1={POST_Y} x2={POST_X + 6} y2={POST_Y} stroke="#fef3c7" strokeWidth="2" />
            <text x={POST_X} y={POST_Y + 26} textAnchor="middle" fill="#fde68a" fontSize="10">
              主供电铜柱
            </text>

            {/* Guide dashed arrow */}
            <line
              x1={wireTip.x + 12}
              y1={wireTip.y}
              x2={POST_X - 18}
              y2={POST_Y}
              stroke="#818cf8"
              strokeWidth="1.6"
              strokeDasharray="5 5"
              opacity="0.6"
            />

            {/* Flexible Copper Wire */}
            <path
              d={`M 26 128 Q ${(26 + wireTip.x) / 2} ${Math.max(138, wireTip.y + 34)} ${wireTip.x} ${wireTip.y}`}
              fill="none"
              stroke="#d97706"
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Draggable Copper Terminal */}
            <circle cx={wireTip.x} cy={wireTip.y} r="13" fill="#f59e0b" stroke="#fef3c7" strokeWidth="2.5" />
            <circle cx={wireTip.x} cy={wireTip.y} r="4" fill="#451a03" />
          </svg>
          <button
            type="button"
            onClick={connectPowerWire}
            className="px-3.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/55 hover:bg-amber-500/30 text-xs font-medium text-amber-100"
          >
            接通供电铜线
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 w-full max-w-md">
          {/* Illuminated Shortwave Scale + VU Meter SVG */}
          <svg viewBox="0 0 360 132" className="w-full rounded-none border-2 border-amber-500/45 bg-[#16120e]">
            {/* Warm Vacuum Tube Glow */}
            {[42, 74, 106].map((gx) => (
              <g key={gx}>
                <circle cx={gx} cy="26" r="11" fill="#f59e0b" opacity="0.28" />
                <circle cx={gx} cy="26" r="5" fill="#fde047" />
              </g>
            ))}

            {/* VU Signal Strength Meter */}
            <g transform="translate(262, 42)">
              <rect x="-54" y="-26" width="108" height="44" rx="6" fill="#231c12" stroke="#b47b2b" strokeWidth="1.5" />
              <path d="M -38 10 A 40 40 0 0 1 38 10" fill="none" stroke="#64748b" strokeWidth="3" />
              <path d="M 14 -24 A 40 40 0 0 1 38 10" fill="none" stroke="#34d399" strokeWidth="4" />
              {(() => {
                const needleDeg = -52 + signalStrength * 104;
                return (
                  <g transform={`rotate(${needleDeg} 0 14)`}>
                    <line x1="0" y1="14" x2="0" y2="-20" stroke="#f87171" strokeWidth="2.2" />
                    <circle cx="0" cy="14" r="3.5" fill="#fde68a" />
                  </g>
                );
              })()}
              <text x="0" y="-12" textAnchor="middle" fill="#fde68a" fontSize="10">
                VU SIGNAL
              </text>
            </g>

            {/* Illuminated Glass Frequency Band (88 - 108 MHz) */}
            <rect x="20" y="72" width="320" height="44" rx="6" fill="#0f172a" stroke="#d97706" strokeWidth="1.5" />
            {[88, 92, 96, 100, 104, 108].map((mhz) => {
              const x = 32 + ((mhz - 88) / 20) * 296;
              return (
                <g key={mhz}>
                  <line x1={x} y1="76" x2={x} y2="90" stroke="#94a3b8" strokeWidth="1.5" />
                  <text x={x} y="108" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
                    {mhz}
                  </text>
                </g>
              );
            })}
            {/* Target 104.2 MHz Marker */}
            {(() => {
              const tx = 32 + ((TARGET_MHZ - 88) / 20) * 296;
              return <rect x={tx - 12} y="74" width="24" height="22" rx="3" fill="#34d399" opacity="0.28" />;
            })()}
            {/* Moving Red Frequency Needle */}
            {(() => {
              const nx = 32 + ((freqMhz - 88) / 20) * 296;
              return <line x1={nx} y1="72" x2={nx} y2="116" stroke="#f43f5e" strokeWidth="3" />;
            })()}
          </svg>

          {/* Tuning Slider + Readout */}
          <div className="w-full rounded-none bg-[#140f24]/80 border border-amber-500/35 px-3.5 py-2.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-200 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-amber-300" />
                目标救援频段：104.2 MHz
              </span>
              <span className={`font-mono font-bold text-sm tabular-nums ${inLockBand ? 'text-emerald-300' : 'text-amber-100'}`}>
                {freqMhz.toFixed(1)} MHz
              </span>
            </div>
            <input
              type="range"
              min={88.0}
              max={108.0}
              step={0.1}
              value={freqMhz}
              onChange={(e) => {
                minigameAudio.playRatchet(0.85 + (Number(e.target.value) - 88) * 0.02);
                setFreqMhz(Number(e.target.value));
              }}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Decoded Rescue Telegram Box */}
          <div className="w-full rounded-none bg-[#0d121a] border border-indigo-400/35 p-3 min-h-[78px] space-y-1">
            <div className="flex items-center justify-between text-[11px] text-indigo-300 tabular-nums">
              <span>短波解码电文</span>
              <span>{inLockBand ? `解码中 ${Math.round(decodeProgress * 100)}%` : '沙沙电流杂音……'}</span>
            </div>
            {RADIO_LINES.map((line, i) => (
              <div
                key={i}
                className={`text-xs font-mono transition-opacity ${
                  i < revealedLines ? 'text-emerald-200 opacity-100' : 'text-slate-600 opacity-50'
                }`}
              >
                {i < revealedLines ? line : '…·—·· [雪噪干扰，请调至 104.2 MHz] ·—·…'}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 10. manor_clock_deduction — 23:17 落地钟排障拨针 + 真相时间线拼证
// ============================================================================

interface EvidenceItem {
  id: 'wine_watch' | 'passage' | 'hairpin';
  title: string;
  desc: string;
}

const EVIDENCE_CARDS: EvidenceItem[] = [
  { id: 'hairpin', title: '「二楼回廊停摆金簪」', desc: '偷来鎏金发簪卡死座钟，嫁祸黑猫墨菲' },
  { id: 'wine_watch', title: '「黑莓毒酒与内碎怀表」', desc: '掺入水合氯醛镇静剂，砸碎怀表伪造搏斗' },
  { id: 'passage', title: '「书房壁炉冷风暗道」', desc: '推开壁炉后隐蔽石门，将昏睡老爷转入地下酒窖' },
];

const TIMELINE_SLOTS: Array<{
  slotId: number;
  time: string;
  label: string;
  expected: EvidenceItem['id'];
}> = [
  { slotId: 0, time: '22:50', label: '① 书房迷晕老爷并伪造搏斗现场', expected: 'wine_watch' },
  { slotId: 1, time: '22:55', label: '② 借壁炉暗道将老爷秘密转入酒窖', expected: 'passage' },
  { slotId: 2, time: '23:17', label: '③ 卡死回廊落地钟制造嫁祸时间差', expected: 'hairpin' },
];

export const ManorClockDeductionGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [stage, setStage] = useState<1 | 2>(1);
  const [hairpinRemoved, setHairpinRemoved] = useState(false);
  // Minutes progressed from 23:17 (0..43, where 43 => 00:00)
  const [minutesAdded, setMinutesAdded] = useState(0);
  const [draggingHand, setDraggingHand] = useState(false);

  // Stage 2: Evidence assignment
  const [selectedCard, setSelectedCard] = useState<EvidenceItem['id'] | null>(null);
  const [assigned, setAssigned] = useState<Record<number, EvidenceItem['id'] | null>>({
    0: null,
    1: null,
    2: null,
  });
  const [deductionHint, setDeductionHint] = useState('点击或拖拽下方物证卡，放入上方对应的真相时间线槽位');

  const clockRef = useRef<SVGSVGElement | null>(null);
  const lastHandDegRef = useRef<number | null>(null);
  const minutesAddedRef = useRef<number>(minutesAdded);
  const completedRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();
  minutesAddedRef.current = minutesAdded;

  const totalMinutes = 17 + minutesAdded; // 17 .. 60
  const isMidnight = totalMinutes >= 60;
  const displayMin = Math.min(59, Math.floor(totalMinutes));
  const displayTime = isMidnight ? '00:00' : `23:${String(displayMin).padStart(2, '0')}`;
  const minuteHandDeg = (totalMinutes % 60) * 6; // 17 min = 102°
  const hourHandDeg = 330 + (totalMinutes / 60) * 30; // 23:00 = 330°, 00:00 = 360°

  const extractHairpin = useCallback(() => {
    if (hairpinRemoved) return;
    soundEngine.playDoorOpen();
    setHairpinRemoved(true);
  }, [hairpinRemoved]);

  const advanceMinutes = useCallback((deltaMin: number) => {
    const prev = minutesAddedRef.current;
    const next = clamp(prev + deltaMin, 0, 43);
    if (next === prev) return;
    minutesAddedRef.current = next;
    setMinutesAdded(next);
    if (Math.floor(next / 3) !== Math.floor(prev / 3)) {
      minigameAudio.playRatchet(0.9 + next * 0.008);
    }
    if (next >= 43 && prev < 43) {
      minigameAudio.playClockChime();
      scheduleTimeout(() => setStage(2), 680);
    }
  }, [scheduleTimeout]);

  const getClockAngle = (e: React.PointerEvent<SVGSVGElement>): number => {
    const svg = clockRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return normalizeDeg((Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90);
  };

  const handleClockPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!hairpinRemoved || isMidnight) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastHandDegRef.current = getClockAngle(e);
    setDraggingHand(true);
  };

  const handleClockPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingHand || lastHandDegRef.current === null || isMidnight) return;
    const cur = getClockAngle(e);
    let d = cur - lastHandDegRef.current;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    lastHandDegRef.current = cur;
    if (d > 0) {
      advanceMinutes(d / 6);
    }
  };

  const handleClockPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingHand(false);
    lastHandDegRef.current = null;
  };

  useEffect(() => {
    const resetClockDrag = () => {
      setDraggingHand(false);
      lastHandDegRef.current = null;
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetClockDrag();
      }
    };
    window.addEventListener('blur', resetClockDrag);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetClockDrag);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      lastHandDegRef.current = null;
    };
  }, []);

  const tryPlaceEvidence = useCallback(
    (slotId: number, cardId: EvidenceItem['id']) => {
      const slot = TIMELINE_SLOTS[slotId];
      if (!slot || assigned[slotId]) return;
      if (slot.expected === cardId) {
        soundEngine.playSecretUnlock();
        const nextAssigned = { ...assigned, [slotId]: cardId };
        setAssigned(nextAssigned);
        setSelectedCard(null);
        const doneCount = Object.values(nextAssigned).filter(Boolean).length;
        if (doneCount >= 3 && !completedRef.current) {
          completedRef.current = true;
          setDeductionHint('真相水落石出！暴风雪山庄的伪装时间线已彻底还原');
          scheduleTimeout(() => onSuccess(), 420);
        } else {
          setDeductionHint(`推理无误！已拼合 ${doneCount}/3 条核心时间线`);
        }
      } else {
        soundEngine.playHurt();
        setDeductionHint('该物证与这个时段不符，再结合物证描述想想看！');
      }
    },
    [assigned, onSuccess, scheduleTimeout]
  );

  const usedCards = useMemo(() => new Set(Object.values(assigned).filter(Boolean)), [assigned]);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`px-2.5 py-1 rounded-full border ${
            stage === 2
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-amber-500/25 border-amber-300/60 text-amber-100 font-medium'
          }`}
        >
          1. 拔出金簪并拨至 00:00
        </span>
        <span className="text-slate-500">→</span>
        <span
          className={`px-2.5 py-1 rounded-full border ${
            stage === 2
              ? 'bg-amber-500/25 border-amber-300/60 text-amber-100 font-medium'
              : 'bg-[#140f24]/60 border-slate-700 text-slate-400'
          }`}
        >
          2. 真相时间线拼证
        </span>
      </div>

      {stage === 1 ? (
        <div className="flex flex-col items-center gap-2.5">
          <div className="text-xs text-amber-200 text-center tabular-nums">
            {!hairpinRemoved
              ? '齿轮被一枚「鎏金发簪」卡死了！请点击发簪将其拔出'
              : isMidnight
              ? '午夜 00:00 钟声敲响！正在展开真相拼证板……'
              : `顺时针拨动分针至午夜 00:00（当前 ${displayTime}）`}
          </div>

          <svg
            ref={clockRef}
            viewBox="0 0 240 240"
            className={`w-[min(224px,36dvh)] h-[min(224px,36dvh)] touch-none select-none ${
              hairpinRemoved ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
            }`}
            onPointerDown={handleClockPointerDown}
            onPointerMove={handleClockPointerMove}
            onPointerUp={handleClockPointerUp}
            onPointerCancel={handleClockPointerUp}
            onLostPointerCapture={handleClockPointerUp}
          >
            {/* Mahogany & Brass Clock Frame */}
            <circle cx="120" cy="120" r="110" fill="#231710" stroke="#c89232" strokeWidth="4" />
            <circle cx="120" cy="120" r="98" fill="#f5ead2" stroke="#784f1f" strokeWidth="2" />

            {/* Exposed Gear Window */}
            <circle cx="145" cy="136" r="22" fill="#291d12" stroke="#9a6b29" strokeWidth="1.5" />
            <circle
              cx="145"
              cy="136"
              r="14"
              fill="none"
              stroke="#d99a2e"
              strokeWidth="4"
              strokeDasharray="4 3"
              transform={`rotate(${minutesAdded * 8} 145 136)`}
            />

            {/* Roman Numerals */}
            {['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].map((num, i) => {
              const rad = ((i * 30 - 90) * Math.PI) / 180;
              return (
                <text
                  key={num}
                  x={120 + 80 * Math.cos(rad)}
                  y={124 + 80 * Math.sin(rad)}
                  textAnchor="middle"
                  fill={i === 0 ? '#b91c1c' : '#291d12'}
                  fontSize={i % 3 === 0 ? '13' : '10'}
                  fontWeight="bold"
                >
                  {num}
                </text>
              );
            })}

            {/* Clockwise Target Arc to XII */}
            {hairpinRemoved && !isMidnight && (
              <path
                d={describeArc(120, 120, 64, minuteHandDeg, 359)}
                fill="none"
                stroke="#d97706"
                strokeWidth="4"
                strokeDasharray="5 5"
                opacity="0.7"
              />
            )}

            {/* Hour Hand */}
            <g transform={`rotate(${hourHandDeg} 120 120)`}>
              <line x1="120" y1="126" x2="120" y2="70" stroke="#1e1b18" strokeWidth="5.5" strokeLinecap="round" />
            </g>

            {/* Minute Hand */}
            <g transform={`rotate(${minuteHandDeg} 120 120)`}>
              <line x1="120" y1="128" x2="120" y2="44" stroke="#7c2d12" strokeWidth="3.8" strokeLinecap="round" />
              <circle cx="120" cy="48" r="5" fill="#d97706" />
            </g>
            <circle cx="120" cy="120" r="6" fill="#d97706" stroke="#1e1b18" strokeWidth="1.5" />

            {/* Jammed Golden Hairpin (Click or press Enter/Space to extract!) */}
            {!hairpinRemoved && (
              <g
                role="button"
                tabIndex={0}
                aria-label="拔出鎏金发簪"
                className="cursor-pointer outline-none"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  extractHairpin();
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    extractHairpin();
                  }
                }}
              >
                <circle cx="164" cy="148" r="24" fill="#fbbf24" opacity="0.28" className="animate-pulse" />
                <line x1="138" y1="132" x2="205" y2="174" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round" />
                <circle cx="204" cy="173" r="9" fill="#fde047" stroke="#92400e" strokeWidth="2" />
                <text x="165" y="196" textAnchor="middle" fill="#991b1b" fontSize="10.5" fontWeight="bold">
                  点击拔出发簪
                </text>
              </g>
            )}
          </svg>

          <div className="flex items-center gap-3">
            <div className="px-3.5 py-1.5 rounded-lg bg-[#140f24]/80 border border-amber-500/35 font-mono text-sm font-bold text-amber-200 flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {displayTime}
            </div>
            {!hairpinRemoved && (
              <button
                type="button"
                onClick={extractHairpin}
                className="px-3.5 py-1.5 rounded-none bg-amber-600/30 hover:bg-amber-600/45 border border-amber-400/50 text-amber-100 text-xs font-medium active:scale-95"
              >
                拔出鎏金发簪
              </button>
            )}
            {hairpinRemoved && !isMidnight && (
              <button
                type="button"
                onClick={() => advanceMinutes(11)}
                className="px-3.5 py-1.5 rounded-none bg-amber-600/30 hover:bg-amber-600/45 border border-amber-400/50 text-amber-100 text-xs font-medium active:scale-95"
              >
                ↻ 顺时针拨动分针
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="w-full max-w-lg flex flex-col gap-3">
          <div className="rounded-none bg-[#140f24]/75 border border-amber-500/30 px-3 py-2 text-center text-xs text-amber-100 tabular-nums">
            {deductionHint}
          </div>

          {/* 3 Timeline Slots */}
          <div className="space-y-2">
            {TIMELINE_SLOTS.map((slot) => {
              const placedId = assigned[slot.slotId];
              const placedCard = EVIDENCE_CARDS.find((c) => c.id === placedId);
              return (
                <button
                  key={slot.slotId}
                  type="button"
                  disabled={Boolean(placedId)}
                  aria-label={`${slot.time} ${slot.label}${placedCard ? `，已放入${placedCard.title}` : selectedCard ? '，点击或回车放入已选物证' : '，待填入物证'}`}
                  onClick={() => {
                    if (selectedCard && !placedId) {
                      tryPlaceEvidence(slot.slotId, selectedCard);
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const cardId = e.dataTransfer.getData('text/plain') as EvidenceItem['id'];
                    if (cardId) tryPlaceEvidence(slot.slotId, cardId);
                  }}
                  className={`w-full text-left rounded-none border-2 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                    placedCard
                      ? 'bg-emerald-950/45 border-emerald-400/60'
                      : selectedCard
                      ? 'bg-amber-950/35 border-amber-400/70 cursor-pointer hover:bg-amber-900/40'
                      : 'bg-[#140f24]/70 border-slate-700/80'
                  }`}
                >
                  <span className="block">
                    <span className="block text-xs font-mono text-amber-300 font-bold tabular-nums">{slot.time}</span>
                    <span className="block text-xs text-slate-200 mt-0.5">{slot.label}</span>
                  </span>
                  <span className="shrink-0">
                    {placedCard ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-300/60 text-emerald-100 text-xs font-semibold">
                        <PixelUiIcon name="check" size={11} />
                        <span>{placedCard.title}</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg border border-dashed border-amber-400/40 text-amber-200/70 text-[11px]">
                        {selectedCard ? '点此放入物证' : '待填入物证'}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 3 Evidence Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {EVIDENCE_CARDS.map((card) => {
              const isUsed = usedCards.has(card.id);
              const isSelected = selectedCard === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={isUsed}
                  draggable={!isUsed}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', card.id);
                    setSelectedCard(card.id);
                  }}
                  onClick={() => {
                    soundEngine.playClick();
                    setSelectedCard(isSelected ? null : card.id);
                  }}
                  className={`rounded-none border-2 p-2.5 text-left transition-all ${
                    isUsed
                      ? 'opacity-35 border-slate-700 bg-[#140f24]/40 cursor-not-allowed'
                      : isSelected
                      ? 'bg-amber-500/25 border-amber-300 scale-[1.02]'
                      : 'bg-[#221a13] border-amber-600/40 hover:border-amber-400/70 cursor-grab active:scale-95'
                  }`}
                >
                  <div className="text-xs font-bold text-amber-100">{card.title}</div>
                  <div className="text-[11px] text-amber-200/75 mt-1 leading-snug">{card.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 11. k404_pocketwatch_rewind — K404 怀表倒拨 00:04→23:55 破循环
// ============================================================================

const K404_WATCH_PINS = [
  { id: 0, threshold: 2.5, label: '00:02 · 逆流金销Ⅰ', angleDeg: 12 },
  { id: 1, threshold: 5.0, label: '23:59 · 零点断环销Ⅱ', angleDeg: 354 },
  { id: 2, threshold: 9.0, label: '23:55 · 破环主销Ⅲ', angleDeg: 330 },
];

export const K404PocketwatchRewindGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const isOccludedRef = useContext(MysteryMinigameOccludedContext);
  // 0 = frozen at 00:04, 4 = 00:00, 9 = 23:55 (loop shattered)
  const [rewindProgress, setRewindProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [staticPhase, setStaticPhase] = useState(0);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastAngleRef = useRef<number | null>(null);
  const progressRef = useRef(0);
  const lockedPinsRef = useRef(0);
  const completedRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const { scheduleTimeout } = useSafeTimeouts();

  progressRef.current = rewindProgress;

  // Ambient eerie ticking while trapped in the 00:04 midnight loop
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || isOccludedRef.current) return;
      if (completedRef.current) return;
      minigameAudio.playWatchTick(true);
      setStaticPhase((p) => (p + 1) % 4);
    }, 1150);
    return () => window.clearInterval(id);
  }, [isOccludedRef]);

  const stopHoldRewind = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const resetWatchInput = () => {
      stopHoldRewind();
      setDragging(false);
      lastAngleRef.current = null;
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetWatchInput();
      }
    };
    window.addEventListener('blur', resetWatchInput);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetWatchInput);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopHoldRewind();
      lastAngleRef.current = null;
    };
  }, [stopHoldRewind]);

  const applyRewindDelta = useCallback(
    (deltaMin: number) => {
      if (isOccludedRef.current || completedRef.current || deltaMin <= 0) return;
      const prev = progressRef.current;
      const next = clamp(prev + deltaMin, 0, 9);
      if (next === prev) return;
      progressRef.current = next;
      setRewindProgress(next);

      if (Math.floor(next * 3) !== Math.floor(prev * 3)) {
        minigameAudio.playRatchet(1.05 - next * 0.03);
        if (next > 2.2 && next < 7.4) {
          setStaticPhase((p) => (p + 1) % 4);
        }
      }

      const newlyLocked = K404_WATCH_PINS.filter((pin) => next >= pin.threshold).length;
      if (newlyLocked > lockedPinsRef.current) {
        lockedPinsRef.current = newlyLocked;
        if (newlyLocked < 3) {
          minigameAudio.playSpark();
          soundEngine.playDoorOpen();
        } else {
          completedRef.current = true;
          if (holdTimerRef.current !== null) {
            window.clearInterval(holdTimerRef.current);
            holdTimerRef.current = null;
          }
          minigameAudio.playClockChime();
          soundEngine.playSecretUnlock();
          scheduleTimeout(() => onSuccess(), 450);
        }
      }
    },
    [onSuccess, scheduleTimeout, isOccludedRef]
  );

  const getPointerDeg = (e: React.PointerEvent<SVGSVGElement>): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height * 0.54;
    return normalizeDeg((Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (completedRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastAngleRef.current = getPointerDeg(e);
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || lastAngleRef.current === null || completedRef.current) return;
    const cur = getPointerDeg(e);
    let d = cur - lastAngleRef.current;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    lastAngleRef.current = cur;
    // Counterclockwise motion (d < 0) rewinds time
    if (d < 0) {
      applyRewindDelta(-d / 14);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    lastAngleRef.current = null;
  };

  const startHoldRewind = () => {
    if (isOccludedRef.current || completedRef.current || holdTimerRef.current !== null) return;
    applyRewindDelta(0.45);
    holdTimerRef.current = window.setInterval(() => {
      if (document.hidden || isOccludedRef.current) {
        stopHoldRewind();
        return;
      }
      applyRewindDelta(0.32);
    }, 75);
  };

  const minFromMidnight = 4 - rewindProgress; // +4 .. -5
  const roundedMin = Math.round(minFromMidnight);
  const displayTime =
    roundedMin >= 0
      ? `00:${String(roundedMin).padStart(2, '0')}`
      : `23:${String(60 + roundedMin).padStart(2, '0')}`;
  const minuteHandDeg = normalizeDeg(minFromMidnight * 6); // 24° -> 0° -> 330°
  const hourHandDeg = normalizeDeg((minFromMidnight / 60) * 30); // +2° -> 0° -> 357.5°
  const lockedCount = K404_WATCH_PINS.filter((p) => rewindProgress >= p.threshold).length;
  const staticActive = rewindProgress > 1.8 && rewindProgress < 7.8 && !completedRef.current;
  const isBroken = rewindProgress >= 9;

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* 3 Golden Escapement Pin Status Strip */}
      <div className="flex items-center justify-center flex-wrap gap-1.5 text-[11px]">
        {K404_WATCH_PINS.map((pin) => {
          const locked = rewindProgress >= pin.threshold;
          return (
            <span
              key={pin.id}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border tabular-nums transition-all ${
                locked
                  ? 'bg-amber-500/25 border-amber-300 text-amber-100 font-semibold'
                  : 'bg-[#140f24]/70 border-red-500/30 text-red-200/70'
              }`}
            >
              {locked ? <PixelUiIcon name="sparkle" size={10} /> : <span>○</span>}
              <span>{pin.label}</span>
            </span>
          );
        })}
      </div>

      <div className="text-xs text-red-200/90 text-center">
        {isBroken
          ? '三枚黄金擒纵销全部咬合！K404 的 00:04 死循环彻底粉碎！'
          : staticActive
          ? '警告：正在逆穿 00:00 午夜裂隙，列车杂音骤起——继续逆时针倒拨！'
          : '按住黄铜分针 ↺ 逆时针倒拨，将表针从 00:04 退回至 23:55'}
      </div>

      {/* Antique Brass Railway Pocket Watch SVG */}
      <svg
        ref={svgRef}
        viewBox="0 0 260 276"
        className="w-[min(228px,36dvh)] h-[min(242px,38dvh)] touch-none select-none cursor-grab active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handlePointerUp}
      >
        <defs>
          <radialGradient id="k404BrassBezel" cx="45%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="45%" stopColor="#b47b2b" />
            <stop offset="100%" stopColor="#45270b" />
          </radialGradient>
          <radialGradient id="k404DialFace" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={isBroken ? '#fef9e7' : '#e7dcc5'} />
            <stop offset="76%" stopColor="#cbb894" />
            <stop offset="100%" stopColor="#7a5c3a" />
          </radialGradient>
          <radialGradient id="k404CrimsonStain" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#991b1b" stopOpacity={isBroken ? '0.08' : '0.48'} />
            <stop offset="70%" stopColor="#7f1d1d" stopOpacity={isBroken ? '0.02' : '0.2'} />
            <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Pocket Watch Bow & Winder Crown */}
        <circle cx="130" cy="20" r="14" fill="none" stroke="#d99a2e" strokeWidth="4.5" />
        <rect x="118" y="30" width="24" height="14" rx="4" fill="#925e1e" stroke="#fde68a" strokeWidth="1.4" />
        <rect x="123" y="42" width="14" height="10" fill="#784915" />

        {/* Outer Brass Case */}
        <circle cx="130" cy="150" r="112" fill="url(#k404BrassBezel)" stroke="#fde68a" strokeWidth="2" />
        <circle cx="130" cy="150" r="102" fill="#23160c" stroke="#925e1e" strokeWidth="2" />
        <circle cx="130" cy="150" r="95" fill="url(#k404DialFace)" stroke="#5c3d1e" strokeWidth="1.8" />

        {/* Eerie Crimson Blood-Stain around XII - I */}
        <circle cx="152" cy="82" r="40" fill="url(#k404CrimsonStain)" />

        {/* Minute Track & Sub-Ticks */}
        {Array.from({ length: 60 }).map((_, i) => {
          const rad = ((i * 6 - 90) * Math.PI) / 180;
          const major = i % 5 === 0;
          const r1 = major ? 85 : 89;
          const r2 = 93;
          return (
            <line
              key={i}
              x1={130 + r1 * Math.cos(rad)}
              y1={150 + r1 * Math.sin(rad)}
              x2={130 + r2 * Math.cos(rad)}
              y2={150 + r2 * Math.sin(rad)}
              stroke={i <= 4 || i >= 55 ? '#991b1b' : '#4a321a'}
              strokeWidth={major ? 2 : 0.9}
            />
          );
        })}

        {/* Roman Numerals (XII & I red-stained) */}
        {['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].map((num, i) => {
          const rad = ((i * 30 - 90) * Math.PI) / 180;
          const isStained = i === 0 || i === 1 || i === 11;
          return (
            <text
              key={num}
              x={130 + 72 * Math.cos(rad)}
              y={154 + 72 * Math.sin(rad)}
              textAnchor="middle"
              fill={isStained && !isBroken ? '#991b1b' : '#2b1b0e'}
              fontSize={i % 3 === 0 ? '13' : '10'}
              fontWeight="bold"
              fontFamily="serif"
            >
              {num}
            </text>
          );
        })}

        {/* Exposed Railway Escapement Gear Cutout */}
        <circle cx="130" cy="186" r="21" fill="#1c120a" stroke="#b47b2b" strokeWidth="1.5" />
        <circle
          cx="130"
          cy="186"
          r="14"
          fill="none"
          stroke={isBroken ? '#fde047' : '#d97706'}
          strokeWidth="3.8"
          strokeDasharray="4 3"
          transform={`rotate(${-rewindProgress * 28} 130 186)`}
        />
        <text x="130" y="132" textAnchor="middle" fill="#5c3d1e" fontSize="10" fontWeight="bold" letterSpacing="1">
          K404 RAILWAY
        </text>

        {/* Counterclockwise Rewind Target Guide Arc (23:55 = 330° to 00:04 = 24°) */}
        <path
          d={describeArc(130, 150, 56, 330, 24)}
          fill="none"
          stroke={isBroken ? '#34d399' : '#dc2626'}
          strokeWidth="4.5"
          strokeDasharray="5 4"
          opacity="0.65"
        />

        {/* 3 Golden Escapement Pins along the Rewind Arc */}
        {K404_WATCH_PINS.map((pin) => {
          const locked = rewindProgress >= pin.threshold;
          const rad = ((pin.angleDeg - 90) * Math.PI) / 180;
          const px = 130 + 56 * Math.cos(rad);
          const py = 150 + 56 * Math.sin(rad);
          return (
            <g key={pin.id}>
              {locked && <circle cx={px} cy={py} r="10" fill="#fbbf24" opacity="0.32" />}
              <circle
                cx={px}
                cy={py}
                r={locked ? 6 : 4.8}
                fill={locked ? '#fde047' : '#3f1d1d'}
                stroke={locked ? '#ffffff' : '#f59e0b'}
                strokeWidth="1.8"
              />
            </g>
          );
        })}

        {/* Hour Hand */}
        <g transform={`rotate(${hourHandDeg} 130 150)`}>
          <line x1="130" y1="158" x2="130" y2="104" stroke="#26160a" strokeWidth="5.2" strokeLinecap="round" />
        </g>

        {/* Draggable Brass Minute Hand */}
        <g transform={`rotate(${minuteHandDeg} 130 150)`}>
          <line x1="130" y1="162" x2="130" y2="68" stroke="#92400e" strokeWidth="4.2" strokeLinecap="round" />
          <line x1="130" y1="156" x2="130" y2="74" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="130" cy="76" r="7" fill="#fde047" stroke="#78350f" strokeWidth="2" />
        </g>
        <circle cx="130" cy="150" r="6.5" fill="#d97706" stroke="#23160c" strokeWidth="1.6" />

        {/* Eerie Loop Static Glitch Bars near 00:00 */}
        {staticActive && (
          <g opacity="0.55">
            <rect x="44" y={102 + staticPhase * 24} width="172" height="3.5" fill="#ef4444" />
            <rect x="58" y={182 - staticPhase * 18} width="144" height="2.2" fill="#fca5a5" />
            <rect x="74" y={128 + staticPhase * 11} width="110" height="2" fill="#fef08a" opacity="0.6" />
          </g>
        )}
      </svg>

      {/* Live Watch Digital Readout + Tactile Hold Button */}
      <div className="flex items-center justify-center gap-3 flex-wrap">
        <div
          className={`px-3.5 py-1.5 rounded-none border-2 font-mono text-sm font-bold flex items-center gap-1.5 tabular-nums ${
            isBroken
              ? 'bg-emerald-950/60 border-emerald-400/60 text-emerald-200'
              : 'bg-[#130b0f]/85 border-red-500/45 text-red-200'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          {displayTime}
          <span className="text-[10px] opacity-75 ml-1">({lockedCount}/3 销)</span>
        </div>

        {!isBroken && (
          <button
            type="button"
            onPointerDown={(e) => {
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Synthetic pointer events may not support capture
              }
              startHoldRewind();
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // Ignore if capture was already released
                }
              }
              stopHoldRewind();
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // Ignore if capture was already released
                }
              }
              stopHoldRewind();
            }}
            onLostPointerCapture={stopHoldRewind}
            onBlur={stopHoldRewind}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey) return;
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (!e.repeat) startHoldRewind();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                stopHoldRewind();
              }
            }}
            className="px-4 py-1.5 rounded-none bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/55 text-amber-100 text-xs font-semibold flex items-center gap-1.5 active:scale-95 select-none touch-none"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            按住逆时针倒拨
          </button>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 12. k404_locomotive_breaker — K404 验票穿孔 + 机车黄金推进闸
// ============================================================================

const K404_TICKET_HOLES = [
  { id: 0, code: '04', x: 92, y: 122 },
  { id: 1, code: '23', x: 180, y: 122 },
  { id: 2, code: '00', x: 268, y: 122 },
];

export const K404LocomotiveBreakerGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [stage, setStage] = useState<1 | 2>(1);
  // Stage 1: Ticket Puncher
  const [puncherX, setPuncherX] = useState(136);
  const [draggingPuncher, setDraggingPuncher] = useState(false);
  const [punched, setPunched] = useState<boolean[]>([false, false, false]);
  const [jawClosed, setJawClosed] = useState(false);

  // Stage 2: Locomotive Throttle Lever (0..100)
  const [throttle, setThrottle] = useState(0);
  const [draggingThrottle, setDraggingThrottle] = useState(false);

  const ticketSvgRef = useRef<SVGSVGElement | null>(null);
  const leverSvgRef = useRef<SVGSVGElement | null>(null);
  const lastNotchRef = useRef(0);
  const completedRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();

  const alignedIdx = K404_TICKET_HOLES.findIndex(
    (h, idx) => !punched[idx] && Math.abs(puncherX - h.x) <= 22
  );
  const punchedCount = punched.filter(Boolean).length;

  const triggerPunch = useCallback(
    (forceIdx?: number) => {
      if (stage !== 1) return;
      const targetIdx = forceIdx !== undefined ? forceIdx : alignedIdx;
      setJawClosed(true);
      scheduleTimeout(() => setJawClosed(false), 180);

      if (targetIdx >= 0 && !punched[targetIdx]) {
        minigameAudio.playPunchSnap();
        const next = [...punched];
        next[targetIdx] = true;
        setPunched(next);
        setPuncherX(K404_TICKET_HOLES[targetIdx].x);
        if (next.every(Boolean)) {
          soundEngine.playDoorOpen();
          scheduleTimeout(() => setStage(2), 540);
        }
      } else {
        minigameAudio.playRatchet(0.7);
      }
    },
    [stage, alignedIdx, punched, scheduleTimeout]
  );

  const updatePuncherFromEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = ticketSvgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = clamp(((e.clientX - rect.left) / rect.width) * 360, 56, 304);
    setPuncherX(x);
  };

  const applyThrottle = useCallback(
    (nextVal: number) => {
      if (completedRef.current) return;
      const clamped = clamp(nextVal, 0, 100);
      setThrottle(clamped);
      const notch = Math.floor(clamped / 10);
      if (notch !== lastNotchRef.current) {
        lastNotchRef.current = notch;
        minigameAudio.playRatchet(0.85 + notch * 0.055);
      }
      if (clamped >= 98) {
        completedRef.current = true;
        setThrottle(100);
        minigameAudio.playFoghorn(true);
        soundEngine.playSecretUnlock();
        scheduleTimeout(() => onSuccess(), 450);
      }
    },
    [onSuccess, scheduleTimeout]
  );

  const updateThrottleFromEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = leverSvgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const svgY = ((e.clientY - rect.top) / rect.height) * 215;
    // Track bottom y = 178 (0%) -> top y = 36 (100%)
    const pct = ((178 - svgY) / (178 - 36)) * 100;
    applyThrottle(pct);
  };

  useEffect(() => {
    const resetDrags = () => {
      setDraggingPuncher(false);
      setDraggingThrottle(false);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetDrags();
      }
    };
    window.addEventListener('blur', resetDrags);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetDrags);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* 2-Stage Stepper */}
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`px-2.5 py-1 rounded-full border tabular-nums ${
            stage === 2
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-amber-500/25 border-amber-300/60 text-amber-100 font-medium'
          }`}
        >
          1. 验票星码穿孔 ({punchedCount}/3)
        </span>
        <span className="text-slate-500">→</span>
        <span
          className={`px-2.5 py-1 rounded-full border ${
            stage === 2
              ? 'bg-amber-500/25 border-amber-300/60 text-amber-100 font-medium'
              : 'bg-[#140f24]/60 border-slate-700 text-slate-400'
          }`}
        >
          2. 黄金推进闸冲破黑雾
        </span>
      </div>

      {stage === 1 ? (
        <div className="flex flex-col items-center gap-2.5 w-full">
          <div className="text-xs text-amber-200/95 text-center">
            {punchedCount >= 3
              ? '星码票证核验完成！正在步入 K404 蒸汽机车驾驶室……'
              : alignedIdx >= 0
              ? `已对准星码「${K404_TICKET_HOLES[alignedIdx].code}」，点击下方压合验票钳穿孔！`
              : '左右拖动黄铜验票钳对准发光星码（04 / 23 / 00），或轻点星码定位'}
          </div>

          <svg
            ref={ticketSvgRef}
            viewBox="0 0 360 194"
            className="w-full max-w-[400px] rounded-none border-2 border-amber-500/40 bg-[#17110d] touch-none select-none cursor-ew-resize"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingPuncher(true);
              updatePuncherFromEvent(e);
            }}
            onPointerMove={(e) => {
              if (!draggingPuncher) return;
              updatePuncherFromEvent(e);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingPuncher(false);
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingPuncher(false);
            }}
            onLostPointerCapture={() => {
              setDraggingPuncher(false);
            }}
          >
            {/* Vintage Hardboard Railway Ticket */}
            <rect x="24" y="16" width="312" height="126" rx="8" fill="#efe2c4" stroke="#92400e" strokeWidth="2.4" />
            <rect x="32" y="24" width="296" height="110" rx="4" fill="none" stroke="#991b1b" strokeWidth="1.2" strokeDasharray="4 3" />
            {/* Ticket Side Notches */}
            <circle cx="24" cy="79" r="10" fill="#17110d" />
            <circle cx="336" cy="79" r="10" fill="#17110d" />

            {/* Ticket Header Text */}
            <rect x="42" y="32" width="276" height="24" rx="3" fill="#7f1d1d" />
            <text x="180" y="48" textAnchor="middle" fill="#fef3c7" fontSize="11.5" fontWeight="bold" letterSpacing="2">
              K404 午夜专列 · 特等归途客票
            </text>
            <text x="48" y="74" fill="#451a03" fontSize="10" fontWeight="bold">
              发站：黑雾站台 ──► 终站：破晓黎明
            </text>
            <text x="312" y="74" textAnchor="end" fill="#991b1b" fontSize="10" fontFamily="monospace" fontWeight="bold">
              NO. 042300
            </text>
            <line x1="42" y1="86" x2="318" y2="86" stroke="#b45309" strokeWidth="1" strokeDasharray="3 3" />
            <text x="180" y="100" textAnchor="middle" fill="#78350f" fontSize="10">
              验票星码穿孔区（依次对准 04 · 23 · 00）
            </text>

            {/* 3 Glowing Star-Code Target Holes */}
            {K404_TICKET_HOLES.map((hole, idx) => {
              const isDone = punched[idx];
              const isAligned = !isDone && Math.abs(puncherX - hole.x) <= 22;
              return (
                <g
                  key={hole.id}
                  className="cursor-pointer"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setPuncherX(hole.x);
                    if (!isDone && Math.abs(puncherX - hole.x) <= 24) {
                      triggerPunch(idx);
                    }
                  }}
                >
                  {!isDone && (
                    <circle
                      cx={hole.x}
                      cy={hole.y}
                      r={isAligned ? 20 : 16}
                      fill={isAligned ? '#fbbf24' : '#f59e0b'}
                      opacity={isAligned ? 0.34 : 0.16}
                      className="animate-pulse"
                    />
                  )}
                  <circle
                    cx={hole.x}
                    cy={hole.y}
                    r="13"
                    fill={isDone ? '#17110d' : isAligned ? '#fef08a' : '#fef3c7'}
                    stroke={isDone ? '#fbbf24' : isAligned ? '#d97706' : '#991b1b'}
                    strokeWidth={isAligned ? 2.6 : 1.6}
                  />
                  {isDone ? (
                    <polygon
                      points={`${hole.x},${hole.y - 8} ${hole.x + 2.4},${hole.y - 2.4} ${hole.x + 8},${hole.y - 2.4} ${hole.x + 3.4},${hole.y + 1.5} ${hole.x + 5},${hole.y + 7.5} ${hole.x},${hole.y + 3.8} ${hole.x - 5},${hole.y + 7.5} ${hole.x - 3.4},${hole.y + 1.5} ${hole.x - 8},${hole.y - 2.4} ${hole.x - 2.4},${hole.y - 2.4}`}
                      fill="#fde047"
                    />
                  ) : (
                    <text
                      x={hole.x}
                      y={hole.y + 4}
                      textAnchor="middle"
                      fill="#7f1d1d"
                      fontSize="11"
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {hole.code}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Sliding Rail */}
            <rect x="44" y="164" width="272" height="8" rx="4" fill="#291d14" stroke="#78562b" strokeWidth="1.2" />

            {/* Sliding Brass Ticket Puncher */}
            <g transform={`translate(${puncherX}, ${jawClosed ? 136 : 148})`}>
              {/* Sight Line */}
              <line
                x1="0"
                y1="-30"
                x2="0"
                y2="-12"
                stroke={alignedIdx >= 0 ? '#fde047' : '#f59e0b'}
                strokeWidth="2"
                strokeDasharray="3 2"
              />
              {/* Brass Jaws */}
              <path
                d="M -14 8 L -11 -16 L -4 -16 L -4 -6 L 4 -6 L 4 -16 L 11 -16 L 14 8 Z"
                fill="#b47b2b"
                stroke="#fde68a"
                strokeWidth="1.6"
              />
              {/* Handle Grip */}
              <rect x="-20" y="6" width="40" height="24" rx="7" fill="#78350f" stroke="#fbbf24" strokeWidth="2" />
              <circle cx="0" cy="18" r="5" fill={alignedIdx >= 0 ? '#34d399' : '#fde047'} />
            </g>
          </svg>

          <div className="flex items-center justify-center gap-2 w-full max-w-[400px]">
            {K404_TICKET_HOLES.map((hole, idx) => {
              const isDone = punched[idx];
              const isAligned = !isDone && Math.abs(puncherX - hole.x) <= 22;
              return (
                <button
                  key={hole.id}
                  type="button"
                  disabled={isDone}
                  onClick={() => {
                    minigameAudio.playRatchet(0.9 + idx * 0.08);
                    setPuncherX(hole.x);
                  }}
                  className={`flex-1 py-1.5 px-2 rounded-none border text-xs font-mono font-semibold transition-all active:scale-95 ${
                    isDone
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 opacity-75 cursor-default'
                      : isAligned
                      ? 'bg-amber-500/35 border-amber-300 text-amber-50'
                      : 'bg-[#140f24]/75 border-amber-500/35 text-amber-200 hover:bg-amber-950/50'
                  }`}
                >
                  {isDone ? `✓ ${hole.code}` : `对准 ${hole.code}`}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => triggerPunch()}
            className={`inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-none border-2 text-xs font-bold transition-all active:scale-95 ${
              alignedIdx >= 0
                ? 'bg-amber-500/35 border-amber-300 text-amber-50 shadow-lg'
                : 'bg-[#140f24]/75 border-amber-500/35 text-amber-200/80 hover:bg-amber-950/50'
            }`}
          >
            {alignedIdx >= 0 ? (
              <>
                <PixelUiIcon name="sparkle" size={12} />
                <span>压合验票钳 · 穿孔「{K404_TICKET_HOLES[alignedIdx].code}」</span>
              </>
            ) : (
              <span>请先将验票钳拖至星码正下方</span>
            )}
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2.5 w-full">
          <div className="text-xs text-amber-200 text-center tabular-nums">
            {throttle >= 100
              ? '黄金推进闸满载轰鸣！K404 冲破午夜黑雾驶向黎明！'
              : `按住右侧黄金推进闸向上推满至 100%（当前推力：${Math.round(throttle)}%）`}
          </div>

          <svg
            ref={leverSvgRef}
            viewBox="0 0 360 215"
            className="w-full max-w-[400px] rounded-none border-2 border-amber-500/45 bg-[#15110e] touch-none select-none cursor-ns-resize"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingThrottle(true);
              updateThrottleFromEvent(e);
            }}
            onPointerMove={(e) => {
              if (!draggingThrottle) return;
              updateThrottleFromEvent(e);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingThrottle(false);
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingThrottle(false);
            }}
            onLostPointerCapture={() => {
              setDraggingThrottle(false);
            }}
          >
            <defs>
              <linearGradient id="k404DawnSky" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={throttle > 60 ? '#f59e0b' : '#1e1b2e'} />
                <stop offset="100%" stopColor={throttle > 35 ? '#7c2d12' : '#09090b'} />
              </linearGradient>
            </defs>

            {/* Left Cab Windshield: Black Mist -> Golden Dawn */}
            <rect x="18" y="18" width="188" height="108" rx="10" fill="url(#k404DawnSky)" stroke="#925e1e" strokeWidth="2.5" />
            {/* Dawn Sunburst Rays */}
            <circle cx="112" cy="84" r={12 + throttle * 0.32} fill="#fde047" opacity={0.14 + throttle * 0.007} />
            {/* Railway Tracks Perspectival */}
            <line x1="92" y1="84" x2="48" y2="124" stroke="#cbd5e1" strokeWidth="2.5" opacity="0.65" />
            <line x1="132" y1="84" x2="176" y2="124" stroke="#cbd5e1" strokeWidth="2.5" opacity="0.65" />
            {/* Parting Black Mist Clouds */}
            <ellipse cx={64 - throttle * 0.45} cy="68" rx="52" ry="34" fill="#09090b" opacity={clamp(0.88 - throttle * 0.0085, 0, 0.9)} />
            <ellipse cx={160 + throttle * 0.45} cy="64" rx="54" ry="36" fill="#09090b" opacity={clamp(0.88 - throttle * 0.0085, 0, 0.9)} />
            <text x="112" y="36" textAnchor="middle" fill="#fef3c7" fontSize="10" fontWeight="bold">
              {throttle >= 95 ? '破晓出雾 · 全速突围！' : '前方黑雾浓度：' + Math.max(0, Math.round(100 - throttle)) + '%'}
            </text>

            {/* Steam Pressure Brass Gauge */}
            <g transform="translate(112, 168)">
              <rect x="-92" y="-30" width="184" height="58" rx="8" fill="#1e1712" stroke="#78562b" strokeWidth="1.8" />
              <circle cx="-46" cy="0" r="22" fill="#0f0c09" stroke="#d99a2e" strokeWidth="2" />
              <path d="M -62 8 A 18 18 0 0 1 -30 8" fill="none" stroke="#64748b" strokeWidth="3" />
              <path d="M -38 -12 A 18 18 0 0 1 -30 8" fill="none" stroke="#fbbf24" strokeWidth="3.5" />
              <g transform={`rotate(${-60 + throttle * 1.2} -46 4)`}>
                <line x1="-46" y1="4" x2="-46" y2="-14" stroke="#ef4444" strokeWidth="2.2" />
                <circle cx="-46" cy="4" r="3" fill="#fde68a" />
              </g>
              <text x="26" y="-8" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="bold">
                锅炉蒸汽推力
              </text>
              <text x="26" y="14" textAnchor="middle" fill={throttle >= 85 ? '#34d399' : '#fbbf24'} fontSize="18" fontFamily="monospace" fontWeight="bold">
                {Math.round(throttle)}%
              </text>
            </g>

            {/* Right Riveted Throttle Quadrant */}
            <rect x="226" y="18" width="114" height="180" rx="12" fill="#231a13" stroke="#b47b2b" strokeWidth="2.5" />
            {/* Corner Rivets */}
            {[
              [236, 28],
              [330, 28],
              [236, 188],
              [330, 188],
            ].map(([rx, ry], idx) => (
              <circle key={idx} cx={rx} cy={ry} r="3" fill="#d99a2e" />
            ))}

            {/* Track Slot */}
            <rect x="275" y="34" width="16" height="146" rx="8" fill="#0c0907" stroke="#78562b" strokeWidth="1.5" />
            {/* Glowing Golden Fill inside Slot */}
            {(() => {
              const handleY = 178 - (throttle / 100) * 142;
              return (
                <>
                  <rect
                    x="278"
                    y={handleY}
                    width="10"
                    height={Math.max(0, 178 - handleY)}
                    rx="5"
                    fill="#f59e0b"
                    opacity="0.8"
                  />
                  {/* Scale Labels */}
                  <text x="252" y="42" textAnchor="middle" fill="#fde047" fontSize="10" fontFamily="monospace" fontWeight="bold">
                    100%
                  </text>
                  <text x="252" y="110" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
                    50%
                  </text>
                  <text x="252" y="180" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                    0%
                  </text>

                  {/* Heavy Brass T-Handle Lever */}
                  <g transform={`translate(283, ${handleY})`}>
                    <rect x="-36" y="-11" width="72" height="22" rx="8" fill="#d97706" stroke="#fef08a" strokeWidth="2.4" />
                    <line x1="-24" y1="-4" x2="24" y2="-4" stroke="#fef3c7" strokeWidth="1.5" opacity="0.7" />
                    <line x1="-24" y1="4" x2="24" y2="4" stroke="#78350f" strokeWidth="1.5" />
                    <text x="0" y="3.5" textAnchor="middle" fill="#231407" fontSize="10" fontWeight="bold">
                      ▲ 推进
                    </text>
                  </g>
                </>
              );
            })()}
          </svg>

          {throttle < 100 && (
            <button
              type="button"
              onClick={() => applyThrottle(throttle + 26)}
              className="px-4 py-1.5 rounded-none bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/50 text-amber-100 text-xs font-semibold active:scale-95"
            >
              ▲ 推动黄金推进闸 (+25%)
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 13. gaokao_omr_decrypt — 高考答题卡紫外线核对 + 抹除换分伪符
// ============================================================================

const OMR_SMUDGES = [
  { id: 'math', x: 94, y: 122, label: '数学压轴', detail: '导数大题 · 紫墨篡改' },
  { id: 'science', x: 256, y: 98, label: '理综大题', detail: '电磁压轴 · 覆写暗痕' },
  { id: 'chinese', x: 204, y: 174, label: '语文作文', detail: '作文评栏 · 换分暗印' },
] as const;

export const GaokaoOmrDecryptGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [stage, setStage] = useState<1 | 2>(1);
  // Stage 1: UV Scanner Lens
  const [lens, setLens] = useState({ x: 74, y: 66 });
  const [draggingLens, setDraggingLens] = useState(false);
  const [foundIds, setFoundIds] = useState<string[]>([]);

  // Stage 2: Scrub off the violet swap-pact seal (100 -> 0)
  const [sealHp, setSealHp] = useState(100);
  const [scrubbing, setScrubbing] = useState(false);
  const [sparks, setSparks] = useState<Array<{ id: number; x: number; y: number }>>([]);

  const omrSvgRef = useRef<SVGSVGElement | null>(null);
  const sealSvgRef = useRef<SVGSVGElement | null>(null);
  const lastScrubPtRef = useRef<{ x: number; y: number } | null>(null);
  const sparkIdRef = useRef(0);
  const foundRef = useRef<string[]>([]);
  const sealHpRef = useRef(100);
  const completedRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();

  foundRef.current = foundIds;
  sealHpRef.current = sealHp;

  const inspectAt = useCallback((x: number, y: number) => {
    setLens({ x, y });
    const newlyFound: string[] = [];
    for (const s of OMR_SMUDGES) {
      if (!foundRef.current.includes(s.id) && Math.hypot(x - s.x, y - s.y) <= 38) {
        newlyFound.push(s.id);
      }
    }
    if (newlyFound.length > 0) {
      const merged = [...foundRef.current, ...newlyFound];
      foundRef.current = merged;
      setFoundIds(merged);
      minigameAudio.playSonarPing(merged.length / 3);
      if (merged.length >= OMR_SMUDGES.length) {
        soundEngine.playDoorOpen();
        scheduleTimeout(() => setStage(2), 620);
      }
    }
  }, [scheduleTimeout]);

  const toSvgCoords = (e: React.PointerEvent<SVGSVGElement>, svg: SVGSVGElement | null) => {
    if (!svg) return { x: 180, y: 115 };
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 180, y: 115 };
    return {
      x: clamp(((e.clientX - rect.left) / rect.width) * 360, 14, 346),
      y: clamp(((e.clientY - rect.top) / rect.height) * 230, 14, 216),
    };
  };

  const applyScrubDamage = useCallback(
    (amount: number, fx?: number, fy?: number) => {
      if (completedRef.current) return;
      const next = clamp(sealHpRef.current - amount, 0, 100);
      sealHpRef.current = next;
      setSealHp(next);

      if (fx !== undefined && fy !== undefined) {
        const sid = ++sparkIdRef.current;
        setSparks((prev) => [...prev.slice(-8), { id: sid, x: fx, y: fy }]);
      }

      if (Math.floor(next / 12) !== Math.floor((next + amount) / 12)) {
        minigameAudio.playSpark();
      }

      if (next <= 0) {
        completedRef.current = true;
        minigameAudio.playShatterChime();
        soundEngine.playSecretUnlock();
        scheduleTimeout(() => onSuccess(), 500);
      }
    },
    [onSuccess, scheduleTimeout]
  );

  useEffect(() => {
    const resetDrags = () => {
      setDraggingLens(false);
      setScrubbing(false);
      lastScrubPtRef.current = null;
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetDrags();
      }
    };
    window.addEventListener('blur', resetDrags);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetDrags);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      lastScrubPtRef.current = null;
    };
  }, []);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* 2-Stage Pills */}
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`px-2.5 py-1 rounded-full border tabular-nums ${
            stage === 2
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-violet-500/25 border-violet-300/60 text-violet-100 font-medium'
          }`}
        >
          1. 紫外扫描三处篡改 ({foundIds.length}/3)
        </span>
        <span className="text-slate-500">→</span>
        <span
          className={`px-2.5 py-1 rounded-full border ${
            stage === 2
              ? 'bg-fuchsia-500/25 border-fuchsia-300/60 text-fuchsia-100 font-medium'
              : 'bg-[#140f24]/60 border-slate-700 text-slate-400'
          }`}
        >
          2. 擦拭击碎换分伪符
        </span>
      </div>

      {stage === 1 ? (
        <div className="flex flex-col items-center gap-2.5 w-full">
          <div className="flex items-center justify-center flex-wrap gap-1.5 text-[11px]">
            {OMR_SMUDGES.map((s) => {
              const found = foundIds.includes(s.id);
              return (
                <span
                  key={s.id}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border ${
                    found
                      ? 'bg-violet-500/30 border-violet-300 text-violet-100 font-semibold'
                      : 'bg-[#140f24]/70 border-slate-700 text-slate-400'
                  }`}
                >
                  {found ? <PixelUiIcon name="check" size={10} /> : <span>○</span>}
                  <span>{s.label}</span>
                </span>
              );
            })}
          </div>

          <div className="text-xs text-violet-200/90 flex items-center gap-1.5 text-center">
            <Eye className="w-3.5 h-3.5 text-violet-300 shrink-0" />
            {foundIds.length >= 3
              ? '三处紫墨篡改全数锁定！中央「换分契印」正在显形……'
              : '拖动蓝紫紫外扫描镜扫过 723 分原卷，找出三处紫墨篡改痕迹'}
          </div>

          <svg
            ref={omrSvgRef}
            viewBox="0 0 360 230"
            className="w-full max-w-[380px] rounded-none border-2 border-violet-400/45 bg-[#12101f] touch-none select-none cursor-crosshair"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingLens(true);
              const pt = toSvgCoords(e, omrSvgRef.current);
              inspectAt(pt.x, pt.y);
            }}
            onPointerMove={(e) => {
              if (!draggingLens) return;
              const pt = toSvgCoords(e, omrSvgRef.current);
              inspectAt(pt.x, pt.y);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingLens(false);
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingLens(false);
            }}
            onLostPointerCapture={() => {
              setDraggingLens(false);
            }}
          >
            <defs>
              <clipPath id="gaokaoUvLensClip">
                <circle cx={lens.x} cy={lens.y} r="48" />
              </clipPath>
              <radialGradient id="gaokaoUvBeam" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.34" />
                <stop offset="72%" stopColor="#4f46e5" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#312e81" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Realistic Gaokao OMR Answer Sheet */}
            <rect x="14" y="12" width="332" height="206" rx="6" fill="#f3ede0" stroke="#94a3b8" strokeWidth="1.5" />
            <rect x="24" y="20" width="312" height="24" rx="2" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.9" />
            <text x="180" y="36" textAnchor="middle" fill="#1e293b" fontSize="11" fontWeight="bold" letterSpacing="1.2">
              全国统一高考标准答题卡 · 723分原卷复核
            </text>

            {/* Printed Barcode & OMR Bubble Grid */}
            <g opacity="0.65">
              {[28, 33, 36, 40, 46, 49, 55, 60, 63, 68].map((bx, i) => (
                <rect key={bx} x={bx} y="52" width={i % 2 === 0 ? 2.5 : 1.5} height="16" fill="#334155" />
              ))}
              {Array.from({ length: 4 }).map((_, row) =>
                Array.from({ length: 6 }).map((__, col) => (
                  <rect
                    key={`${row}-${col}`}
                    x={30 + col * 14}
                    y={78 + row * 8}
                    width="8"
                    height="4.5"
                    rx="1"
                    fill={(row + col) % 3 === 0 ? '#1e293b' : 'none'}
                    stroke="#64748b"
                    strokeWidth="0.7"
                  />
                ))
              )}
            </g>

            {/* 3 Answer Section Boxes */}
            <rect x="28" y="114" width="134" height="88" rx="4" fill="#faf7f0" stroke="#cbd5e1" strokeWidth="1" />
            <text x="36" y="128" fill="#475569" fontSize="10" fontWeight="bold">
              二、数学压轴导数题 (14分)
            </text>
            <line x1="36" y1="142" x2="152" y2="142" stroke="#cbd5e1" strokeWidth="0.8" />
            <line x1="36" y1="158" x2="152" y2="158" stroke="#cbd5e1" strokeWidth="0.8" />
            <line x1="36" y1="174" x2="152" y2="174" stroke="#cbd5e1" strokeWidth="0.8" />

            <rect x="174" y="54" width="154" height="74" rx="4" fill="#faf7f0" stroke="#cbd5e1" strokeWidth="1" />
            <text x="182" y="68" fill="#475569" fontSize="10" fontWeight="bold">
              三、理综电磁压轴大题 (18分)
            </text>
            <line x1="182" y1="84" x2="318" y2="84" stroke="#cbd5e1" strokeWidth="0.8" />
            <line x1="182" y1="100" x2="318" y2="100" stroke="#cbd5e1" strokeWidth="0.8" />

            <rect x="174" y="138" width="154" height="64" rx="4" fill="#faf7f0" stroke="#cbd5e1" strokeWidth="1" />
            <text x="182" y="152" fill="#475569" fontSize="10" fontWeight="bold">
              四、语文作文评阅栏 (60分)
            </text>
            <line x1="182" y1="168" x2="318" y2="168" stroke="#cbd5e1" strokeWidth="0.8" />
            <line x1="182" y1="184" x2="318" y2="184" stroke="#cbd5e1" strokeWidth="0.8" />

            {/* Subtle bare-eye smudge hints (barely visible before UV) */}
            {OMR_SMUDGES.map((s) => {
              const found = foundIds.includes(s.id);
              return (
                <g key={`base-${s.id}`}>
                  <ellipse
                    cx={s.x}
                    cy={s.y}
                    rx="22"
                    ry="13"
                    fill={found ? '#7c3aed' : '#94a3b8'}
                    opacity={found ? 0.28 : 0.14}
                  />
                  {found && (
                    <>
                      <circle cx={s.x} cy={s.y} r="17" fill="none" stroke="#7c3aed" strokeWidth="2" strokeDasharray="4 2" />
                      <text x={s.x} y={s.y + 3} textAnchor="middle" fill="#5b21b6" fontSize="10" fontWeight="bold">
                        [已检] {s.label}
                      </text>
                    </>
                  )}
                </g>
              );
            })}

            {/* UV-Revealed Violet Tampered Ink Layer (only visible inside the UV Lens!) */}
            <g clipPath="url(#gaokaoUvLensClip)">
              <rect x="14" y="12" width="332" height="206" fill="#1e1136" opacity="0.72" />
              {OMR_SMUDGES.map((s) => (
                <g key={`uv-${s.id}`}>
                  <ellipse cx={s.x} cy={s.y} rx="28" ry="16" fill="#c084fc" opacity="0.45" />
                  <ellipse cx={s.x} cy={s.y} rx="18" ry="10" fill="#a855f7" opacity="0.78" />
                  <text x={s.x} y={s.y - 1} textAnchor="middle" fill="#faf5ff" fontSize="10" fontWeight="bold">
                    {s.label}
                  </text>
                  <text x={s.x} y={s.y + 13} textAnchor="middle" fill="#e9d5ff" fontSize="10">
                    {s.detail}
                  </text>
                </g>
              ))}
            </g>

            {/* UV Scanner Lens Frame */}
            <circle cx={lens.x} cy={lens.y} r="48" fill="url(#gaokaoUvBeam)" stroke="#a78bfa" strokeWidth="2.8" />
            <circle cx={lens.x} cy={lens.y} r="42" fill="none" stroke="#c4b5fd" strokeWidth="1" strokeDasharray="5 4" />
            <line x1={lens.x - 10} y1={lens.y} x2={lens.x + 10} y2={lens.y} stroke="#ddd6fe" strokeWidth="1.2" />
            <line x1={lens.x} y1={lens.y - 10} x2={lens.x} y2={lens.y + 10} stroke="#ddd6fe" strokeWidth="1.2" />
          </svg>

          <div className="flex flex-wrap items-center justify-center gap-2 w-full max-w-[380px]">
            {OMR_SMUDGES.map((s) => {
              const found = foundIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={found}
                  onClick={() => inspectAt(s.x, s.y)}
                  className={`flex-1 min-w-[104px] px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all active:scale-95 ${
                    found
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 opacity-75 cursor-default'
                      : 'bg-violet-500/20 hover:bg-violet-500/35 border-violet-400/55 text-violet-100'
                  }`}
                >
                  {found ? `✓ ${s.label}` : `扫描 ${s.label}`}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2.5 w-full">
          <div className="text-xs text-fuchsia-200 text-center tabular-nums">
            {sealHp <= 0
              ? '换分伪符彻底碎裂！723 分原卷实考真相重见天日！'
              : `在中央发光紫符上快速来回滑动擦拭，将其击碎（伪符残余：${Math.round(sealHp)}%）`}
          </div>

          <svg
            ref={sealSvgRef}
            viewBox="0 0 360 230"
            className="w-full max-w-[380px] rounded-none border-2 border-fuchsia-400/50 bg-[#141022] touch-none select-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              if (completedRef.current) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setScrubbing(true);
              const pt = toSvgCoords(e, sealSvgRef.current);
              lastScrubPtRef.current = pt;
              if (Math.hypot(pt.x - 180, pt.y - 115) <= 95) {
                applyScrubDamage(5, pt.x, pt.y);
              }
            }}
            onPointerMove={(e) => {
              if (!scrubbing || completedRef.current) return;
              const pt = toSvgCoords(e, sealSvgRef.current);
              const last = lastScrubPtRef.current;
              if (last) {
                const stepDist = Math.hypot(pt.x - last.x, pt.y - last.y);
                if (stepDist >= 10 && Math.hypot(pt.x - 180, pt.y - 115) <= 95) {
                  lastScrubPtRef.current = pt;
                  applyScrubDamage(clamp(stepDist * 0.16, 2.2, 6.5), pt.x, pt.y);
                }
              }
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setScrubbing(false);
              lastScrubPtRef.current = null;
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setScrubbing(false);
              lastScrubPtRef.current = null;
            }}
            onLostPointerCapture={() => {
              setScrubbing(false);
              lastScrubPtRef.current = null;
            }}
          >
            {/* Underlying Authentic 723 Answer Sheet */}
            <rect x="20" y="14" width="320" height="202" rx="8" fill="#f5efe2" stroke="#cbd5e1" strokeWidth="1.8" />
            <text x="180" y="42" textAnchor="middle" fill="#1e293b" fontSize="12" fontWeight="bold">
              全国统一高考原卷档案 · 原始实考成绩
            </text>
            <text x="180" y="114" textAnchor="middle" fill="#b91c1c" fontSize="42" fontWeight="bold" fontFamily="monospace">
              723 分
            </text>
            <text x="180" y="142" textAnchor="middle" fill="#475569" fontSize="10.5">
              数学 149 · 语文 138 · 英语 147 · 理综 289
            </text>

            {/* Verified Stamp once shattered */}
            {sealHp <= 0 && (
              <g transform="translate(268, 174) rotate(-14)">
                <rect x="-46" y="-16" width="92" height="32" rx="4" fill="none" stroke="#dc2626" strokeWidth="2.5" />
                <text x="0" y="4" textAnchor="middle" fill="#dc2626" fontSize="11" fontWeight="bold">
                  原卷核验无误
                </text>
              </g>
            )}

            {/* Violet Swap-Pact Seal Overlay */}
            {sealHp > 0 && (
              <g opacity={clamp(0.25 + (sealHp / 100) * 0.75, 0.25, 1)}>
                <circle cx="180" cy="115" r="76" fill="#4c1d95" opacity="0.88" stroke="#e879f9" strokeWidth="3" />
                <circle cx="180" cy="115" r="62" fill="none" stroke="#c084fc" strokeWidth="1.8" strokeDasharray="8 5" />
                <polygon
                  points="180,56 230,144 130,144"
                  fill="none"
                  stroke="#f0abfc"
                  strokeWidth="2"
                  opacity="0.7"
                />
                <polygon
                  points="180,174 230,86 130,86"
                  fill="none"
                  stroke="#f0abfc"
                  strokeWidth="2"
                  opacity="0.7"
                />
                <text x="180" y="111" textAnchor="middle" fill="#fae8ff" fontSize="16" fontWeight="bold" letterSpacing="3">
                  换分契印
                </text>
                <text x="180" y="131" textAnchor="middle" fill="#e9d5ff" fontSize="10">
                  来回滑动抹除伪符 ({Math.round(sealHp)}%)
                </text>

                {/* Fracture Cracks Appearing as Integrity Drops */}
                {sealHp < 78 && (
                  <path d="M 134 78 L 166 106 L 154 134 L 182 162" fill="none" stroke="#fde047" strokeWidth="2.4" />
                )}
                {sealHp < 48 && (
                  <path d="M 228 84 L 194 114 L 218 144 L 184 176" fill="none" stroke="#fef08a" strokeWidth="2.8" />
                )}
                {sealHp < 24 && (
                  <path d="M 118 118 L 176 112 L 244 122" fill="none" stroke="#ffffff" strokeWidth="3.2" />
                )}
              </g>
            )}

            {/* Golden Eraser Sparks */}
            {sparks.map((sp) => (
              <g key={sp.id} transform={`translate(${sp.x}, ${sp.y})`}>
                <circle cx="0" cy="0" r="6" fill="#fde047" opacity="0.65" />
                <circle cx="9" cy="-7" r="2.5" fill="#fef08a" />
                <circle cx="-8" cy="6" r="2.2" fill="#f0abfc" />
              </g>
            ))}
          </svg>

          {/* Integrity Bar + Tap Fallback */}
          <div className="w-full max-w-[404px] flex items-center gap-3">
            <div className="flex-1 h-2.5 rounded-full bg-[#140f24] border border-fuchsia-500/35 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-300 via-fuchsia-400 to-violet-500 transition-all duration-100"
                style={{ width: `${100 - sealHp}%` }}
              />
            </div>
            {sealHp > 0 && (
              <button
                type="button"
                onClick={() => applyScrubDamage(22, 180, 115)}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-fuchsia-500/25 hover:bg-fuchsia-500/35 border border-fuchsia-300/50 text-fuchsia-100 text-xs font-medium active:scale-95"
              >
                <PixelUiIcon name="sparkle" size={11} />
                <span>抹除伪符</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 14. zhenjia_vault_equity — 昭盛 51% 股权保险箱转盘解码 + 直播推闸
// ============================================================================

const VAULT_TARGETS = [5, 19, 51];
const VAULT_LABELS = ['创始日 05', '交割号 19', '控股线 51'];

export const ZhenjiaVaultEquityGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const isOccludedRef = useContext(MysteryMinigameOccludedContext);
  const [stage, setStage] = useState<1 | 2>(1);
  // Stage 1: Heavy Black-Gold Vault Dial (0..59.99)
  const [dialVal, setDialVal] = useState(32);
  const [stepIdx, setStepIdx] = useState(0); // 0 -> 05, 1 -> 19, 2 -> 51
  const [holdProg, setHoldProg] = useState(0); // 0..1
  const [draggingDial, setDraggingDial] = useState(false);

  // Stage 2: Crimson Broadcast Breaker (0..100)
  const [breakerPull, setBreakerPull] = useState(0);
  const [draggingBreaker, setDraggingBreaker] = useState(false);

  const dialSvgRef = useRef<SVGSVGElement | null>(null);
  const breakerSvgRef = useRef<SVGSVGElement | null>(null);
  const lastAngleRef = useRef<number | null>(null);
  const lastIntTickRef = useRef(32);
  const dialValRef = useRef(32);
  const stepIdxRef = useRef(0);
  const lastSparkStepRef = useRef(0);
  const completedRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();

  dialValRef.current = dialVal;
  stepIdxRef.current = stepIdx;

  const normalizeDial = (v: number) => ((v % 60) + 60) % 60;
  const dialDistance = (a: number, b: number) => {
    const d = Math.abs(normalizeDial(a) - normalizeDial(b));
    return Math.min(d, 60 - d);
  };

  // Hold-to-lock tumbler verification loop for Stage 1
  useEffect(() => {
    if (stage !== 1) return;
    let rafId = 0;
    let last = performance.now();
    let prog = 0;
    let disposed = false;

    const loop = (now: number) => {
      rafId = 0;
      if (
        disposed ||
        document.hidden ||
        isOccludedRef.current ||
        stepIdxRef.current >= VAULT_TARGETS.length
      ) {
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      const idx = stepIdxRef.current;
      if (idx < VAULT_TARGETS.length) {
        const target = VAULT_TARGETS[idx];
        const dist = dialDistance(dialValRef.current, target);
        if (dist <= 1.25) {
          prog = Math.min(1, prog + dt / 0.52);
          setHoldProg(prog);
          if (prog >= 1) {
            prog = 0;
            setHoldProg(0);
            minigameAudio.playHeavyThunk();
            soundEngine.playDoorOpen();
            const nextIdx = idx + 1;
            stepIdxRef.current = nextIdx;
            setStepIdx(nextIdx);
            if (nextIdx >= VAULT_TARGETS.length) {
              scheduleTimeout(() => setStage(2), 540);
              return;
            }
          }
        } else if (prog > 0) {
          prog = Math.max(0, prog - dt * 1.8);
          setHoldProg(prog);
        }
      }

      if (
        !disposed &&
        !document.hidden &&
        !isOccludedRef.current &&
        stepIdxRef.current < VAULT_TARGETS.length
      ) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (
        disposed ||
        document.hidden ||
        isOccludedRef.current ||
        stepIdxRef.current >= VAULT_TARGETS.length ||
        rafId !== 0
      ) {
        return;
      }
      last = performance.now();
      rafId = window.requestAnimationFrame(loop);
    };

    const syncLoop = () => {
      if (disposed) return;
      const occluded = isOccludedRef.sync();
      if (document.hidden || occluded || stepIdxRef.current >= VAULT_TARGETS.length) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(syncLoop);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();
    return () => {
      disposed = true;
      unsubscribeDialogs();
      document.removeEventListener('visibilitychange', syncLoop);
      stopLoop();
    };
  }, [stage, scheduleTimeout, isOccludedRef]);

  const spinDialBy = (deltaUnits: number) => {
    const next = normalizeDial(dialValRef.current + deltaUnits);
    dialValRef.current = next;
    setDialVal(next);
    const intTick = Math.floor(next);
    if (intTick !== lastIntTickRef.current) {
      lastIntTickRef.current = intTick;
      minigameAudio.playRatchet(0.95 + (intTick % 12) * 0.02);
    }
  };

  const getDialAngle = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = dialSvgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return normalizeDeg((Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90);
  };

  const applyBreakerPull = useCallback(
    (pct: number) => {
      if (completedRef.current) return;
      const clamped = clamp(pct, 0, 100);
      setBreakerPull(clamped);

      const milestone = clamped >= 95 ? 3 : clamped >= 65 ? 2 : clamped >= 35 ? 1 : 0;
      if (milestone > lastSparkStepRef.current) {
        lastSparkStepRef.current = milestone;
        minigameAudio.playSpark();
      }

      if (clamped >= 96) {
        completedRef.current = true;
        setBreakerPull(100);
        minigameAudio.playHeavyThunk();
        soundEngine.playSecretUnlock();
        scheduleTimeout(() => onSuccess(), 480);
      }
    },
    [onSuccess, scheduleTimeout]
  );

  const updateBreakerFromEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = breakerSvgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const svgY = ((e.clientY - rect.top) / rect.height) * 210;
    // Top y = 44 (0%) -> Bottom y = 166 (100%)
    const pct = ((svgY - 44) / (166 - 44)) * 100;
    applyBreakerPull(pct);
  };

  useEffect(() => {
    const resetDrags = () => {
      setDraggingDial(false);
      lastAngleRef.current = null;
      setDraggingBreaker(false);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetDrags();
      }
    };
    window.addEventListener('blur', resetDrags);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetDrags);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      lastAngleRef.current = null;
    };
  }, []);

  const currentReading = Math.round(dialVal) % 60;
  const activeTarget = VAULT_TARGETS[Math.min(stepIdx, VAULT_TARGETS.length - 1)];
  const isNearTarget = stepIdx < VAULT_TARGETS.length && dialDistance(dialVal, activeTarget) <= 1.25;

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* 2-Stage Header */}
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`px-2.5 py-1 rounded-full border tabular-nums ${
            stage === 2
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-yellow-500/25 border-yellow-300/60 text-yellow-100 font-medium'
          }`}
        >
          1. 股权保险箱解码 ({stepIdx}/3)
        </span>
        <span className="text-slate-500">→</span>
        <span
          className={`px-2.5 py-1 rounded-full border ${
            stage === 2
              ? 'bg-red-500/25 border-red-300/60 text-red-100 font-medium'
              : 'bg-[#140f24]/60 border-slate-700 text-slate-400'
          }`}
        >
          2. 全城大屏直播推闸
        </span>
      </div>

      {stage === 1 ? (
        <div className="flex flex-col items-center gap-2.5 w-full">
          {/* 3 Gilded Tumbler Target Boxes */}
          <div className="flex items-center justify-center gap-2">
            {VAULT_TARGETS.map((num, idx) => {
              const done = idx < stepIdx;
              const active = idx === stepIdx;
              return (
                <div
                  key={num}
                  className={`px-3 py-1.5 rounded-none border-2 text-center transition-all ${
                    done
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : active
                      ? 'bg-yellow-500/25 border-yellow-300 text-yellow-100 scale-105'
                      : 'bg-[#140f24]/75 border-slate-700 text-slate-400'
                  }`}
                >
                  <div className="text-[10px] opacity-80">{VAULT_LABELS[idx]}</div>
                  <div className="inline-flex items-center justify-center gap-1 font-mono text-sm font-extrabold tabular-nums">
                    {done && <PixelUiIcon name="check" size={11} />}
                    <span>{String(num).padStart(2, '0')}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-xs text-yellow-200/90 text-center tabular-nums">
            {stepIdx >= 3
              ? '三道黑金锁舌弹开！昭盛 51% 控股证据匣已开启！'
              : isNearTarget
              ? `已对准刻度 ${String(activeTarget).padStart(2, '0')}，稳住半秒锁舌即开！`
              : `转动黑金转盘，将刻度「${String(activeTarget).padStart(2, '0')}」对准顶部红色准星`}
          </div>

          {/* Heavy Black-and-Gold Vault Dial SVG */}
          <svg
            ref={dialSvgRef}
            viewBox="0 0 260 260"
            className="w-[min(220px,36dvh)] h-[min(220px,36dvh)] touch-none select-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              lastAngleRef.current = getDialAngle(e);
              setDraggingDial(true);
            }}
            onPointerMove={(e) => {
              if (!draggingDial || lastAngleRef.current === null || stepIdx >= 3) return;
              const cur = getDialAngle(e);
              let d = cur - lastAngleRef.current;
              if (d > 180) d -= 360;
              if (d < -180) d += 360;
              lastAngleRef.current = cur;
              // Turning dial clockwise moves lower numbers under the top index
              spinDialBy(-d / 6);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingDial(false);
              lastAngleRef.current = null;
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingDial(false);
              lastAngleRef.current = null;
            }}
            onLostPointerCapture={() => {
              setDraggingDial(false);
              lastAngleRef.current = null;
            }}
          >
            <defs>
              <radialGradient id="vaultObsidian" cx="45%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#292524" />
                <stop offset="70%" stopColor="#12100f" />
                <stop offset="100%" stopColor="#090807" />
              </radialGradient>
              <linearGradient id="vaultGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="50%" stopColor="#ca8a04" />
                <stop offset="100%" stopColor="#713f12" />
              </linearGradient>
            </defs>

            {/* Outer Brushed Gold Housing */}
            <circle cx="130" cy="130" r="118" fill="#181412" stroke="url(#vaultGoldRim)" strokeWidth="5" />
            <circle cx="130" cy="130" r="108" fill="none" stroke="#eab308" strokeOpacity="0.35" strokeWidth="1.2" />

            {/* Top Fixed Crimson-Gold Index Pointer */}
            <polygon points="130,26 122,11 138,11" fill={isNearTarget ? '#34d399' : '#ef4444'} stroke="#fef08a" strokeWidth="1.2" />

            {/* Rotating Heavy Black-Gold Dial */}
            <g transform={`rotate(${-dialVal * 6} 130 130)`}>
              <circle cx="130" cy="130" r="98" fill="url(#vaultObsidian)" stroke="#ca8a04" strokeWidth="3" />
              {/* 60 Precision Notches */}
              {Array.from({ length: 60 }).map((_, n) => {
                const rad = ((n * 6 - 90) * Math.PI) / 180;
                const major = n % 5 === 0;
                const isTargetTick = n === activeTarget;
                const r1 = major ? 82 : 89;
                const r2 = 95;
                return (
                  <g key={n}>
                    <line
                      x1={130 + r1 * Math.cos(rad)}
                      y1={130 + r1 * Math.sin(rad)}
                      x2={130 + r2 * Math.cos(rad)}
                      y2={130 + r2 * Math.sin(rad)}
                      stroke={isTargetTick ? '#fde047' : major ? '#eab308' : '#78716c'}
                      strokeWidth={isTargetTick ? 3 : major ? 2 : 1}
                    />
                    {major && (
                      <text
                        x={130 + 68 * Math.cos(rad)}
                        y={134 + 68 * Math.sin(rad)}
                        textAnchor="middle"
                        fill={isTargetTick ? '#fef08a' : '#d6d3d1'}
                        fontSize="10"
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        {String(n).padStart(2, '0')}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Knurled Brass Grip Spokes */}
              {[0, 90, 180, 270].map((deg) => (
                <rect
                  key={deg}
                  x="126"
                  y="90"
                  width="8"
                  height="80"
                  rx="4"
                  fill="#a16207"
                  opacity="0.35"
                  transform={`rotate(${deg} 130 130)`}
                />
              ))}
            </g>

            {/* Center Brass Hub + Live Reading */}
            <circle cx="130" cy="130" r="42" fill="#14110f" stroke="url(#vaultGoldRim)" strokeWidth="3.5" />
            {holdProg > 0 && (
              <path
                d={describeArc(130, 130, 47, 0, Math.max(4, holdProg * 359))}
                fill="none"
                stroke="#34d399"
                strokeWidth="4"
                strokeLinecap="round"
              />
            )}
            <text x="130" y="122" textAnchor="middle" fill="#a8a29e" fontSize="10" letterSpacing="0.5">
              ZHAOSHENG
            </text>
            <text
              x="130"
              y="143"
              textAnchor="middle"
              fill={isNearTarget ? '#34d399' : '#fef08a'}
              fontSize="20"
              fontFamily="monospace"
              fontWeight="bold"
            >
              {String(currentReading).padStart(2, '0')}
            </text>
          </svg>

          {/* Precision Fine-Step Controls */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => spinDialBy(-5)}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--px-badge-bg)] hover:brightness-115 border border-[var(--px-card-border)] text-[var(--px-fg)] text-xs font-mono active:scale-95"
            >
              ↺ -5
            </button>
            <button
              type="button"
              onClick={() => spinDialBy(-1)}
              className="px-3 py-1.5 rounded-lg bg-[var(--px-badge-bg)] hover:brightness-115 border border-[var(--px-card-border)] text-[var(--px-fg)] text-xs font-mono active:scale-95"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() => spinDialBy(1)}
              className="px-3 py-1.5 rounded-lg bg-[var(--px-badge-bg)] hover:brightness-115 border border-[var(--px-card-border)] text-[var(--px-fg)] text-xs font-mono active:scale-95"
            >
              +1
            </button>
            <button
              type="button"
              onClick={() => spinDialBy(5)}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--px-badge-bg)] hover:brightness-115 border border-[var(--px-card-border)] text-[var(--px-fg)] text-xs font-mono active:scale-95"
            >
              +5 ↻
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2.5 w-full">
          <div className="text-xs text-red-200 text-center">
            {breakerPull >= 100
              ? '全城大屏同步直播已接通！昭盛 51% 股权铁证响彻全城！'
              : '握住右侧发光猩红电闸，向下拉满启动「全城大屏同步直播」'}
          </div>

          <svg
            ref={breakerSvgRef}
            viewBox="0 0 360 210"
            className="w-full max-w-[400px] rounded-none border-2 border-red-500/45 bg-[#140e0e] touch-none select-none cursor-ns-resize"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingBreaker(true);
              updateBreakerFromEvent(e);
            }}
            onPointerMove={(e) => {
              if (!draggingBreaker) return;
              updateBreakerFromEvent(e);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingBreaker(false);
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDraggingBreaker(false);
            }}
            onLostPointerCapture={() => {
              setDraggingBreaker(false);
            }}
          >
            {/* Left Panel: 51% Equity Certificate + City Billboard Feeds */}
            <rect x="16" y="18" width="194" height="82" rx="8" fill="#1e1712" stroke="#eab308" strokeWidth="2" />
            <text x="113" y="42" textAnchor="middle" fill="#fef08a" fontSize="11" fontWeight="bold">
              昭盛集团 · 51% 控股股权凭证
            </text>
            <text x="113" y="64" textAnchor="middle" fill="#34d399" fontSize="13" fontFamily="monospace" fontWeight="bold">
              EQUITY LOCKED: 51.0%
            </text>
            <text x="113" y="84" textAnchor="middle" fill="#d6d3d1" fontSize="10">
              原始签名账本 + 董事会加密母盘已就绪
            </text>

            {/* 3 Citywide Broadcast Feed Monitors */}
            {[
              { label: 'CBD 地标巨幕', threshold: 35, x: 16 },
              { label: '昭盛总部外屏', threshold: 65, x: 83 },
              { label: '全网财媒直播', threshold: 95, x: 150 },
            ].map((feed) => {
              const live = breakerPull >= feed.threshold;
              return (
                <g key={feed.label}>
                  <rect
                    x={feed.x}
                    y="114"
                    width="60"
                    height="78"
                    rx="6"
                    fill={live ? '#450a0a' : '#18181b'}
                    stroke={live ? '#f87171' : '#52525b'}
                    strokeWidth="1.8"
                  />
                  <circle cx={feed.x + 30} cy="134" r="6" fill={live ? '#ef4444' : '#3f3f46'} />
                  <text x={feed.x + 30} y="155" textAnchor="middle" fill={live ? '#fecaca' : '#71717a'} fontSize="10" fontWeight="bold">
                    {live ? 'ON AIR' : 'STANDBY'}
                  </text>
                  <text x={feed.x + 30} y="176" textAnchor="middle" fill={live ? '#fef08a' : '#a1a1aa'} fontSize="10">
                    {feed.label}
                  </text>
                </g>
              );
            })}

            {/* Right Panel: Heavy Crimson Broadcast Breaker Switch */}
            <rect x="228" y="18" width="116" height="174" rx="10" fill="#1c1112" stroke="#dc2626" strokeWidth="2.2" />
            <text x="286" y="34" textAnchor="middle" fill="#fca5a5" fontSize="10" fontWeight="bold">
              全城大屏同步直播
            </text>

            {/* Vertical Breaker Slot */}
            <rect x="276" y="42" width="20" height="128" rx="8" fill="#090707" stroke="#7f1d1d" strokeWidth="1.6" />
            {(() => {
              const handleY = 46 + (breakerPull / 100) * 120;
              return (
                <>
                  <rect
                    x="280"
                    y="44"
                    width="12"
                    height={Math.max(0, handleY - 44)}
                    rx="5"
                    fill="#ef4444"
                    opacity="0.82"
                  />
                  {/* Copper Knife Blade Connectors */}
                  <line x1="252" y1="164" x2="320" y2="164" stroke={breakerPull >= 96 ? '#fde047' : '#991b1b'} strokeWidth="3" />
                  {/* Crimson Pull Handle */}
                  <g transform={`translate(286, ${handleY})`}>
                    <rect x="-38" y="-12" width="76" height="24" rx="8" fill="#dc2626" stroke="#fecaca" strokeWidth="2.4" />
                    <text x="0" y="3.5" textAnchor="middle" fill="#fff1f2" fontSize="10" fontWeight="bold">
                      {breakerPull >= 96 ? '● LIVE' : '▼ 拉下直播'}
                    </text>
                  </g>
                </>
              );
            })()}
          </svg>

          {breakerPull < 100 && (
            <button
              type="button"
              onClick={() => applyBreakerPull(breakerPull + 35)}
              className="px-4 py-1.5 rounded-none bg-red-600/35 hover:bg-red-600/45 border border-red-400/60 text-red-100 text-xs font-semibold flex items-center gap-1.5 tabular-nums active:scale-95"
            >
              <Power className="w-3.5 h-3.5" />
              向下拉动全城直播红闸 ({Math.round(breakerPull)}%)
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 15. moshi_bunker_seal — 雾岭防爆铁门三栓焊封 + 太阳能电网配平
// ============================================================================

const BUNKER_BOLTS = [
  { id: 0, label: '上栓', y: 58 },
  { id: 1, label: '中栓', y: 115 },
  { id: 2, label: '下栓', y: 172 },
];

const SOLAR_CHANNELS: ReadonlyArray<{ id: number; icon: PixelUiIconName; label: string; sub: string; init: number }> = [
  { id: 0, icon: 'sparkle', label: '电网', sub: '围墙电弧', init: 28 },
  { id: 1, icon: 'firework', label: '供暖', sub: '地热恒温', init: 95 },
  { id: 2, icon: 'rain', label: '净水', sub: '深井过滤', init: 34 },
];

export const MoshiBunkerSealGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const isOccludedRef = useContext(MysteryMinigameOccludedContext);
  const [stage, setStage] = useState<1 | 2>(1);
  // Stage 1: 3 Hydraulic Steel Bolts (0..100)
  const [bolts, setBolts] = useState<number[]>([0, 0, 0]);
  const [activeBolt, setActiveBolt] = useState<number | null>(null);
  const [hordeBang, setHordeBang] = useState(false);

  // Stage 2: 3 Solar Power Faders (0..100, safe zone 65..85)
  const [faders, setFaders] = useState<number[]>(SOLAR_CHANNELS.map((c) => c.init));
  const [stabilizeProg, setStabilizeProg] = useState(0); // 0..1

  const doorSvgRef = useRef<SVGSVGElement | null>(null);
  const boltsRef = useRef<number[]>([0, 0, 0]);
  const fadersRef = useRef<number[]>(SOLAR_CHANNELS.map((c) => c.init));
  const completedRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();

  boltsRef.current = bolts;
  fadersRef.current = faders;

  // Periodic atmospheric zombie horde banging on the blast door during Stage 1
  useEffect(() => {
    if (stage !== 1) return;
    const id = window.setInterval(() => {
      if (document.hidden || isOccludedRef.current) return;
      if (boltsRef.current.every((v) => v >= 100)) return;
      setHordeBang(true);
      minigameAudio.playHeavyThunk();
      scheduleTimeout(() => setHordeBang(false), 260);
    }, 2400);
    return () => window.clearInterval(id);
  }, [stage, scheduleTimeout, isOccludedRef]);

  // Stage 2 stabilization check when all 3 faders are in 65%..85%
  useEffect(() => {
    if (stage !== 2) return;
    let rafId = 0;
    let last = performance.now();
    let prog = 0;
    let disposed = false;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || isOccludedRef.current || completedRef.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      if (!completedRef.current) {
        const allSafe = fadersRef.current.every((v) => v >= 65 && v <= 85);
        if (allSafe) {
          prog = Math.min(1, prog + dt / 0.72);
          setStabilizeProg(prog);
          if (prog >= 1) {
            completedRef.current = true;
            minigameAudio.playSonarPing(1);
            soundEngine.playSecretUnlock();
            onSuccess();
            return;
          }
        } else if (prog > 0) {
          prog = Math.max(0, prog - dt * 1.4);
          setStabilizeProg(prog);
        }
      }

      if (!disposed && !document.hidden && !isOccludedRef.current && !completedRef.current) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (
        disposed ||
        document.hidden ||
        isOccludedRef.current ||
        completedRef.current ||
        rafId !== 0
      ) {
        return;
      }
      last = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (disposed) return;
      const occluded = isOccludedRef.sync();
      if (document.hidden || occluded || completedRef.current) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(syncLoop);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();
    return () => {
      disposed = true;
      unsubscribeDialogs();
      document.removeEventListener('visibilitychange', syncLoop);
      stopLoop();
    };
  }, [stage, onSuccess, isOccludedRef]);

  const setBoltVal = useCallback((idx: number, rawPct: number) => {
    const cur = boltsRef.current[idx];
    if (cur >= 100) return;
    const nextPct = rawPct >= 88 ? 100 : clamp(rawPct, 0, 100);
    if (Math.floor(nextPct / 16) !== Math.floor(cur / 16)) {
      minigameAudio.playRatchet(0.75 + idx * 0.1);
    }
    const updated = [...boltsRef.current];
    updated[idx] = nextPct;
    boltsRef.current = updated;
    setBolts(updated);

    if (nextPct >= 100) {
      minigameAudio.playHeavyThunk();
      minigameAudio.playSpark();
      setActiveBolt(null);
      if (updated.every((v) => v >= 100)) {
        soundEngine.playDoorOpen();
        scheduleTimeout(() => setStage(2), 560);
      }
    }
  }, [scheduleTimeout]);

  const updateBoltFromPointer = (e: React.PointerEvent<SVGSVGElement>, boltIdx: number) => {
    const svg = doorSvgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * 360;
    // Left rest handle x = 136 (0%) -> Right locked x = 258 (100%)
    const pct = ((svgX - 136) / (258 - 136)) * 100;
    setBoltVal(boltIdx, pct);
  };

  const updateFader = (idx: number, val: number) => {
    const clamped = Math.round(clamp(val, 0, 100));
    const prev = fadersRef.current[idx];
    if (clamped === prev) return;
    const next = [...fadersRef.current];
    next[idx] = clamped;
    fadersRef.current = next;
    setFaders(next);
    if (Math.floor(clamped / 5) !== Math.floor(prev / 5)) {
      minigameAudio.playRatchet(0.9 + clamped * 0.004);
    }
  };

  useEffect(() => {
    const resetBoltDrag = () => {
      setActiveBolt(null);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetBoltDrag();
      }
    };
    window.addEventListener('blur', resetBoltDrag);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetBoltDrag);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const lockedBoltsCount = bolts.filter((v) => v >= 100).length;
  const safeChannelsCount = faders.filter((v) => v >= 65 && v <= 85).length;

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* 2-Stage Stepper */}
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`px-2.5 py-1 rounded-full border tabular-nums ${
            stage === 2
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-amber-500/25 border-amber-300/60 text-amber-100 font-medium'
          }`}
        >
          1. 防爆三栓焊封 ({lockedBoltsCount}/3)
        </span>
        <span className="text-slate-500">→</span>
        <span
          className={`px-2.5 py-1 rounded-full border tabular-nums ${
            stage === 2
              ? 'bg-emerald-500/25 border-emerald-300/60 text-emerald-100 font-medium'
              : 'bg-[#140f24]/60 border-slate-700 text-slate-400'
          }`}
        >
          2. 太阳能电网配平 ({safeChannelsCount}/3)
        </span>
      </div>

      {stage === 1 ? (
        <div className="flex flex-col items-center gap-2.5 w-full">
          <div className="text-xs text-emerald-200/95 flex items-center gap-1.5 text-center">
            <Shield className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            {lockedBoltsCount >= 3
              ? '三根重型液压钢栓已全数焊封！正在切换太阳能电网配电台……'
              : hordeBang
              ? '砰！！门外丧尸潮正在撞击铁门——快把钢栓拖入右侧绿光装甲槽！'
              : '按住上/中/下三根液压钢栓，从左向右拖入绿色装甲插槽完成焊封'}
          </div>

          <svg
            ref={doorSvgRef}
            viewBox="0 0 360 228"
            className={`w-full max-w-[380px] rounded-none border-2 transition-transform duration-75 bg-[#121614] touch-none select-none cursor-ew-resize ${
              hordeBang ? 'border-red-400/80 translate-x-[2px]' : 'border-emerald-500/40'
            }`}
            onPointerDown={(e) => {
              const svg = doorSvgRef.current;
              if (!svg) return;
              const rect = svg.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) return;
              const svgY = ((e.clientY - rect.top) / rect.height) * 228;
              let bestIdx = -1;
              let bestDist = 42;
              BUNKER_BOLTS.forEach((b, i) => {
                if (boltsRef.current[i] >= 100) return;
                const d = Math.abs(svgY - b.y);
                if (d < bestDist) {
                  bestDist = d;
                  bestIdx = i;
                }
              });
              if (bestIdx >= 0) {
                e.currentTarget.setPointerCapture(e.pointerId);
                setActiveBolt(bestIdx);
                updateBoltFromPointer(e, bestIdx);
              }
            }}
            onPointerMove={(e) => {
              if (activeBolt === null) return;
              updateBoltFromPointer(e, activeBolt);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setActiveBolt(null);
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setActiveBolt(null);
            }}
            onLostPointerCapture={() => {
              setActiveBolt(null);
            }}
          >
            {/* Armored Steel Door Leaf (Left) & Reinforced Frame (Right) */}
            <rect x="12" y="12" width="222" height="204" rx="6" fill="#1e2523" stroke="#475569" strokeWidth="2.5" />
            <rect x="242" y="12" width="106" height="204" rx="6" fill="#141a18" stroke="#334155" strokeWidth="2.5" />
            {/* Blast Door Seam */}
            <line
              x1="238"
              y1="12"
              x2="238"
              y2="216"
              stroke={hordeBang ? '#ef4444' : '#0f172a'}
              strokeWidth="4"
            />
            {/* Hazard Stripes on Left Edge */}
            <rect x="16" y="18" width="12" height="192" rx="2" fill="#f59e0b" opacity="0.22" />
            <text x="122" y="28" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" letterSpacing="0.8">
              WULING BLAST DOOR // MK-IV
            </text>

            {/* 3 Heavy Hydraulic Locking Bolts */}
            {BUNKER_BOLTS.map((bolt, idx) => {
              const pct = bolts[idx];
              const locked = pct >= 100;
              const offsetX = (pct / 100) * 116; // slides from left into green socket
              return (
                <g key={bolt.id}>
                  {/* Horizontal Track */}
                  <rect x="40" y={bolt.y - 16} width="286" height="32" rx="6" fill="#0d1110" stroke="#334155" strokeWidth="1.4" />
                  {/* Green Armored Target Socket on Right */}
                  <rect
                    x="252"
                    y={bolt.y - 14}
                    width="70"
                    height="28"
                    rx="5"
                    fill={locked ? '#065f46' : '#064e3b'}
                    fillOpacity={locked ? 0.85 : 0.4}
                    stroke={locked ? '#34d399' : '#10b981'}
                    strokeWidth={locked ? 2.4 : 1.6}
                    strokeDasharray={locked ? undefined : '4 3'}
                  />
                  <text
                    x="287"
                    y={bolt.y + 4}
                    textAnchor="middle"
                    fill={locked ? '#d1fae5' : '#6ee7b7'}
                    fontSize="10"
                    fontWeight="bold"
                  >
                    {locked ? '已焊封' : '绿光装甲槽'}
                  </text>

                  {/* Sliding Heavy Steel Hydraulic Bolt */}
                  <g transform={`translate(${offsetX}, 0)`}>
                    <rect
                      x="46"
                      y={bolt.y - 11}
                      width="156"
                      height="22"
                      rx="4"
                      fill={locked ? '#10b981' : '#64748b'}
                      stroke={locked ? '#a7f3d0' : '#cbd5e1'}
                      strokeWidth="1.8"
                    />
                    {/* Grip Ridges & Bolt Label */}
                    <rect x="116" y={bolt.y - 14} width="46" height="28" rx="5" fill={locked ? '#047857' : '#334155'} stroke="#f8fafc" strokeWidth="1.4" />
                    <text x="139" y={bolt.y + 4} textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="bold">
                      {bolt.label} ▸
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Accessible Quick-Lock Buttons for Each Bolt */}
          <div className="flex items-center justify-center gap-2">
            {BUNKER_BOLTS.map((b, idx) => {
              const locked = bolts[idx] >= 100;
              return (
                  <button
                  key={b.id}
                  type="button"
                  disabled={locked}
                  onClick={() => setBoltVal(idx, 100)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg border text-xs font-medium transition-all ${
                    locked
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 cursor-default'
                      : 'bg-[#140f24]/80 hover:bg-emerald-950/60 border-emerald-500/40 text-emerald-100 active:scale-95'
                  }`}
                >
                  {locked ? (
                    <>
                      <PixelUiIcon name="check" size={11} />
                      <span>{b.label}</span>
                    </>
                  ) : (
                    <span>推锁{b.label} →</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 w-full max-w-md">
          <div className="text-xs text-emerald-200 flex items-center gap-1.5 text-center tabular-nums">
            <Sliders className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            {safeChannelsCount >= 3
              ? `全系统进入绿区稳态！堡垒锁定中 ${Math.round(stabilizeProg * 100)}%`
              : '将电网、供暖、净水三路推杆全部配平至安全绿区（65%–85%）'}
          </div>

          {/* 3 Illuminated Solar Bunker Power Faders */}
          <div className="w-full grid grid-cols-3 gap-3 rounded-none bg-[#0e1513] border-2 border-emerald-500/35 p-3">
            {SOLAR_CHANNELS.map((ch, idx) => {
              const val = faders[idx];
              const isSafe = val >= 65 && val <= 85;
              const isOverload = val > 85;
              return (
                <div key={ch.id} className="flex flex-col items-center gap-1.5">
                  <div className="text-center">
                    <div className="inline-flex items-center justify-center gap-1 text-xs font-bold text-emerald-100">
                      <PixelUiIcon name={ch.icon} size={13} />
                      <span>{ch.label}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">{ch.sub}</div>
                  </div>

                  {/* Interactive Vertical Fader Rail (Pointer-Captured Drag) */}
                  <div
                    className="relative w-12 h-[min(136px,24dvh)] min-h-[104px] rounded-none bg-[#09110e] border border-emerald-900/85 touch-none select-none cursor-ns-resize overflow-hidden"
                    onPointerDown={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      if (rect.width <= 0 || rect.height <= 0) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      const pct = ((rect.bottom - e.clientY) / rect.height) * 100;
                      updateFader(idx, pct);
                    }}
                    onPointerMove={(e) => {
                      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      if (rect.width <= 0 || rect.height <= 0) return;
                      const pct = ((rect.bottom - e.clientY) / rect.height) * 100;
                      updateFader(idx, pct);
                    }}
                    onPointerUp={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    }}
                    onLostPointerCapture={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    }}
                  >
                    {/* Safe Emerald Zone Band (65%..85% from bottom) */}
                    <div
                      className="absolute inset-x-0 bg-emerald-500/28 border-y border-emerald-300/75"
                      style={{ bottom: '65%', height: '20%' }}
                    />
                    {/* Current Level Bar */}
                    <div
                      className={`absolute inset-x-2 bottom-0 rounded-t-md transition-colors ${
                        isSafe ? 'bg-emerald-400/70' : isOverload ? 'bg-red-500/65' : 'bg-amber-400/65'
                      }`}
                      style={{ height: `${val}%` }}
                    />
                    {/* Draggable Tactile Fader Cap */}
                    <div
                      className={`absolute inset-x-1 h-4 -mb-2 rounded-md border-2 shadow-md ${
                        isSafe
                          ? 'bg-emerald-300 border-white'
                          : isOverload
                          ? 'bg-red-400 border-red-100'
                          : 'bg-amber-300 border-amber-100'
                      }`}
                      style={{ bottom: `${clamp(val, 6, 94)}%` }}
                    />
                  </div>

                  <div
                    className={`inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums ${
                      isSafe ? 'text-emerald-300' : isOverload ? 'text-red-300' : 'text-amber-300'
                    }`}
                  >
                    <span>{val}%</span>
                    {isSafe ? <PixelUiIcon name="check" size={11} /> : <span>{isOverload ? '过载' : '偏低'}</span>}
                  </div>

                  {/* Fine +/- Tap Buttons */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateFader(idx, val - 8)}
                      aria-label={`降低第 ${idx + 1} 路推子数值`}
                      className="w-7 h-6 rounded bg-[var(--px-badge-bg)] hover:brightness-115 border border-[var(--px-card-border)] text-[var(--px-fg)] text-xs font-bold active:scale-95"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => updateFader(idx, val + 8)}
                      aria-label={`提高第 ${idx + 1} 路推子数值`}
                      className="w-7 h-6 rounded bg-[var(--px-badge-bg)] hover:brightness-115 border border-[var(--px-card-border)] text-[var(--px-fg)] text-xs font-bold active:scale-95"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Fortress Lockdown Stability Progress Bar */}
          <div className="w-full flex items-center gap-2.5 text-[11px] text-emerald-200/85">
            <Zap className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <div className="flex-1 h-2.5 rounded-full bg-[#140f24] border border-emerald-500/35 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-75"
                style={{ width: `${Math.round(stabilizeProg * 100)}%` }}
              />
            </div>
            <span className="font-mono w-10 text-right tabular-nums">{Math.round(stabilizeProg * 100)}%</span>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 16. manor_rhyme_cipher — 暴风雪山庄：雪山童谣铜牌排序暗锁
// ============================================================================

const RHYME_PLAQUES: ReadonlyArray<{ id: string; order: number; icon: PixelUiIconName; verse: string; tag: string }> = [
  { id: 'wire', order: 3, icon: 'wand', verse: '「三兽寻丝壁炉暗，铜线牵闩闭寒门」', tag: '书房烟道' },
  { id: 'wine', order: 1, icon: 'honey', verse: '「一兽贪杯黑莓紫，烛影摇红醉不归」', tag: '烛光宴会' },
  { id: 'cellar', order: 4, icon: 'unlock', verse: '「四兽坠窖橡木空，雪夜钟鸣无人生」', tag: '寒窖暗道' },
  { id: 'clock', order: 2, icon: 'clock', verse: '「二兽听钟廿三七，金簪卡齿止流光」', tag: '二楼钟塔' },
];

export const ManorRhymeCipherGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [wrongFlash, setWrongFlash] = useState<string | null>(null);
  const doneRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();

  const handlePick = (plaque: (typeof RHYME_PLAQUES)[number]) => {
    if (doneRef.current || wrongFlash !== null || selected.includes(plaque.id)) return;
    const expectedOrder = selected.length + 1;
    if (plaque.order === expectedOrder) {
      minigameAudio.playNote(440 + expectedOrder * 75, 0.18, 'triangle');
      const next = [...selected, plaque.id];
      setSelected(next);
      if (next.length === RHYME_PLAQUES.length) {
        doneRef.current = true;
        soundEngine.playSecretUnlock();
        onSuccess();
      }
    } else {
      minigameAudio.playErrorBuzz();
      setWrongFlash(plaque.id);
      scheduleTimeout(() => {
        setWrongFlash(null);
        setSelected([]);
      }, 460);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="flex items-center gap-2 text-xs text-rose-200/90 tabular-nums">
        {[1, 2, 3, 4].map((n) => (
          <span
            key={n}
            className={`px-2.5 py-0.5 rounded-full border font-mono tabular-nums ${
              selected.length >= n
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                : 'bg-[#140f24]/70 border-rose-500/30 text-slate-400'
            }`}
          >
            第 {n} 句
          </span>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
        {RHYME_PLAQUES.map((pl) => {
          const idx = selected.indexOf(pl.id);
          const isPicked = idx >= 0;
          const isWrong = wrongFlash === pl.id;
          return (
            <button
              key={pl.id}
              type="button"
              onClick={() => handlePick(pl)}
              className={`text-left rounded-none border-2 px-3.5 py-2.5 transition-all cursor-pointer ${
                isWrong
                  ? 'border-red-500 bg-red-950/80 text-red-100 scale-95'
                  : isPicked
                  ? 'border-emerald-400/80 bg-emerald-950/45 text-emerald-100'
                  : 'border-amber-500/35 bg-[#120c0f]/80 hover:border-amber-300/80 hover:bg-amber-950/30 text-amber-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <PixelUiIcon name={pl.icon} size={13} />
                  <span>{pl.tag}</span>
                </span>
                {isPicked && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-400/25 text-emerald-200 text-[10px] font-black tabular-nums">
                    <PixelUiIcon name="check" size={10} />
                    <span>第 {idx + 1} 序</span>
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-200/95">{pl.verse}</p>
            </button>
          );
        })}
      </div>

      <div className="text-[11px] text-rose-200/80 flex items-center justify-center gap-1">
        {wrongFlash ? (
          <>
            <PixelUiIcon name="warning" size={11} />
            <span>童谣顺序错乱，铜锁弹回！请重新按 一→二→三→四 排布</span>
          </>
        ) : (
          <span>按童谣数字与案发先后顺序依次按下四枚黄铜铭牌</span>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 17. zoo_mirror_maze — 404动物园：检票镜廊紫外折射光路
// ============================================================================

const MIRROR_TARGETS = [1, 1, 3] as const; // 0=0°, 1=45°(╲), 2=90°, 3=135°(╱)

export const ZooMirrorMazeGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [angles, setAngles] = useState<[number, number, number]>([0, 2, 0]);
  const anglesRef = useRef<[number, number, number]>(angles);
  const doneRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();
  anglesRef.current = angles;

  const m1Ok = angles[0] === MIRROR_TARGETS[0];
  const m2Ok = m1Ok && angles[1] === MIRROR_TARGETS[1];
  const m3Ok = m2Ok && angles[2] === MIRROR_TARGETS[2];
  const alignedCount = angles.filter((a, i) => a === MIRROR_TARGETS[i]).length;

  const rotateMirror = (idx: 0 | 1 | 2) => {
    if (doneRef.current) return;
    minigameAudio.playRatchet(1.0 + idx * 0.14);
    const next: [number, number, number] = [...anglesRef.current] as [number, number, number];
    next[idx] = (next[idx] + 1) % 4;
    anglesRef.current = next;
    setAngles(next);
    if (
      next[0] === MIRROR_TARGETS[0] &&
      next[1] === MIRROR_TARGETS[1] &&
      next[2] === MIRROR_TARGETS[2]
    ) {
      doneRef.current = true;
      soundEngine.playSecretUnlock();
      scheduleTimeout(() => onSuccess(), 380);
    }
  };

  const mirrorPos: Array<{ x: number; y: number; label: string }> = [
    { x: 110, y: 60, label: '镜 A' },
    { x: 110, y: 155, label: '镜 B' },
    { x: 250, y: 155, label: '镜 C' },
  ];

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="text-xs text-fuchsia-200/90 bg-fuchsia-950/45 border border-fuchsia-400/35 rounded-full px-3.5 py-1 tabular-nums">
        已校准折射镜：{alignedCount} / 3 {m3Ok ? '· 光路已贯通！' : '· 点击旋转三枚黄铜棱镜'}
      </div>
      <div className="w-full max-w-md rounded-none border-2 border-fuchsia-400/35 bg-[#090814] p-2">
        <svg viewBox="0 0 360 205" className="w-full h-[min(200px,36dvh)] min-h-[136px] select-none">
          {/* Optical guide grid */}
          <line x1="25" y1="60" x2="110" y2="60" stroke="#3b0764" strokeWidth="2" strokeDasharray="4 4" />
          <line x1="110" y1="60" x2="110" y2="155" stroke="#3b0764" strokeWidth="2" strokeDasharray="4 4" />
          <line x1="110" y1="155" x2="250" y2="155" stroke="#3b0764" strokeWidth="2" strokeDasharray="4 4" />
          <line x1="250" y1="155" x2="250" y2="55" stroke="#3b0764" strokeWidth="2" strokeDasharray="4 4" />

          {/* Live UV Laser Beam */}
          <line x1="25" y1="60" x2="110" y2="60" stroke="#e879f9" strokeWidth="4" strokeLinecap="round" />
          {m1Ok && <line x1="110" y1="60" x2="110" y2="155" stroke="#e879f9" strokeWidth="4" strokeLinecap="round" />}
          {m2Ok && <line x1="110" y1="155" x2="250" y2="155" stroke="#e879f9" strokeWidth="4" strokeLinecap="round" />}
          {m3Ok && <line x1="250" y1="155" x2="250" y2="55" stroke="#34d399" strokeWidth="5" strokeLinecap="round" />}

          {/* UV Emitter */}
          <rect x="8" y="48" width="22" height="24" rx="4" fill="#4c1d95" stroke="#c084fc" strokeWidth="2" />
          <text x="19" y="85" textAnchor="middle" fill="#e9d5ff" fontSize="10">UV光源</text>

          {/* Target Photoreceptor */}
          <circle cx="250" cy="48" r="15" fill={m3Ok ? '#065f46' : '#1e1b4b'} stroke={m3Ok ? '#34d399' : '#f0abfc'} strokeWidth="2.5" />
          <text x="250" y="25" textAnchor="middle" fill={m3Ok ? '#6ee7b7' : '#f5d0fe'} fontSize="10" fontWeight="bold">
            {m3Ok ? '密档已开' : '密档光眼'}
          </text>

          {/* Three Clickable Rotating Brass Mirrors */}
          {mirrorPos.map((mp, idx) => {
            const deg = angles[idx] * 45;
            const locked = angles[idx] === MIRROR_TARGETS[idx];
            return (
              <g
                key={mp.label}
                transform={`translate(${mp.x} ${mp.y})`}
                onClick={() => rotateMirror(idx as 0 | 1 | 2)}
                className="cursor-pointer"
              >
                <circle
                  r="22"
                  fill={locked ? 'rgba(16,185,129,0.16)' : 'rgba(192,132,252,0.12)'}
                  stroke={locked ? '#34d399' : '#a855f7'}
                  strokeWidth="1.5"
                />
                <g transform={`rotate(${deg})`}>
                  <rect x="-18" y="-3.5" width="36" height="7" rx="2" fill={locked ? '#6ee7b7' : '#fbbf24'} stroke="#0f172a" strokeWidth="1.5" />
                </g>
                <text x="0" y="34" textAnchor="middle" fill="#cbd5e1" fontSize="10">
                  {mp.label} ({deg}°)
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {(['旋转 镜 A', '旋转 镜 B', '旋转 镜 C'] as const).map((lbl, idx) => (
          <button
            key={lbl}
            type="button"
            onClick={() => rotateMirror(idx as 0 | 1 | 2)}
            className="px-3 py-1.5 rounded-lg border border-fuchsia-400/50 bg-fuchsia-950/50 hover:bg-fuchsia-900/60 text-xs font-bold text-fuchsia-100 cursor-pointer"
          >
            ↻ {lbl}
          </button>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// 18. ship_morse_lamp — 星潮幽灵船：船首信号灯摩斯电码应答
// ============================================================================

const MORSE_PATTERN: ReadonlyArray<'.' | '-'> = ['.', '-', '.', '-', '-', '.', '.', '.'];

export const ShipMorseLampGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [step, setStep] = useState(0);
  const [lampLit, setLampLit] = useState<'none' | '.' | '-'>('none');
  const [errorFlash, setErrorFlash] = useState(false);
  const doneRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();

  const sendSignal = (sig: '.' | '-') => {
    if (doneRef.current) return;
    setLampLit(sig);
    scheduleTimeout(() => setLampLit('none'), sig === '.' ? 140 : 280);

    if (MORSE_PATTERN[step] === sig) {
      minigameAudio.playNote(sig === '.' ? 880 : 620, sig === '.' ? 0.1 : 0.24, 'sine');
      const next = step + 1;
      setStep(next);
      if (next >= MORSE_PATTERN.length) {
        doneRef.current = true;
        soundEngine.playSecretUnlock();
        scheduleTimeout(() => onSuccess(), 320);
      }
    } else {
      minigameAudio.playErrorBuzz();
      setErrorFlash(true);
      setStep(0);
      scheduleTimeout(() => setErrorFlash(false), 420);
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Live Aldis Brass Signal Lamp visual */}
      <div
        className={`w-28 h-28 rounded-full border-4 flex flex-col items-center justify-center transition-all duration-100 ${
          lampLit !== 'none'
            ? 'border-amber-200 bg-amber-300 text-[#140e06] scale-105'
            : errorFlash
            ? 'border-rose-500 bg-rose-950 text-rose-200'
            : 'border-sky-400/50 bg-[#08101c] text-sky-200'
        }`}
      >
        <Radio className="w-8 h-8" />
        <span className="text-[11px] font-black mt-1 tabular-nums">
          {lampLit === '.' ? '短闪 ·' : lampLit === '-' ? '长闪 —' : `进度 ${step}/${MORSE_PATTERN.length}`}
        </span>
      </div>

      {/* Target Morse sequence pills */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {MORSE_PATTERN.map((sym, idx) => {
          const done = idx < step;
          const active = idx === step;
          return (
            <span
              key={idx}
              className={`px-2.5 py-1 rounded-lg border font-mono text-sm font-black ${
                done
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                  : active
                  ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                  : 'border-slate-700 bg-[#140f24]/70 text-slate-400'
              }`}
            >
              {sym === '.' ? '· 短' : '— 长'}
            </span>
          );
        })}
      </div>

      {/* Tactile Morse Shutter Levers */}
      <div className="flex items-center justify-center gap-3 w-full max-w-sm">
        <button
          type="button"
          onClick={() => sendSignal('.')}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-none border-2 border-sky-400/70 bg-sky-950/70 hover:bg-sky-900/80 text-sm font-black text-sky-100 active:scale-95 transition cursor-pointer"
        >
          <PixelUiIcon name="sparkle" size={14} />
          <span>短闪 ( · )</span>
        </button>
        <button
          type="button"
          onClick={() => sendSignal('-')}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-none border-2 border-amber-400/75 bg-amber-950/70 hover:bg-amber-900/80 text-sm font-black text-amber-100 active:scale-95 transition cursor-pointer"
        >
          <PixelUiIcon name="firework" size={14} />
          <span>长闪 ( — )</span>
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 19. maple_talisman_seal — 枫夜百鬼行：鸟居四象咒符顺时针镇印
// ============================================================================

const TALISMAN_STONES: ReadonlyArray<{ name: string; icon: PixelUiIconName; targetDir: number }> = [
  { name: '北·月土印', icon: 'star', targetDir: 2 }, // points South toward center
  { name: '东·狐风印', icon: 'paw', targetDir: 3 }, // points West toward center
  { name: '南·枫火印', icon: 'autumn', targetDir: 0 }, // points North toward center
  { name: '西·秋水印', icon: 'rain', targetDir: 1 }, // points East toward center
];
const DIR_ARROWS = ['▲ 北', '► 东', '▼ 南', '◄ 西'] as const;

export const MapleTalismanSealGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
  const [dirs, setDirs] = useState<[number, number, number, number]>([0, 1, 2, 3]);
  const dirsRef = useRef<[number, number, number, number]>(dirs);
  const doneRef = useRef(false);
  const { scheduleTimeout } = useSafeTimeouts();
  dirsRef.current = dirs;

  const alignedCount = TALISMAN_STONES.filter((st, i) => dirs[i] === st.targetDir).length;

  const rotateStone = (idx: 0 | 1 | 2 | 3) => {
    if (doneRef.current) return;
    minigameAudio.playNote(520 + idx * 65, 0.14, 'triangle');
    const next = [...dirsRef.current] as [number, number, number, number];
    next[idx] = (next[idx] + 1) % 4;
    dirsRef.current = next;
    setDirs(next);
    const allAligned = TALISMAN_STONES.every((st, i) => next[i] === st.targetDir);
    if (allAligned) {
      doneRef.current = true;
      soundEngine.playSecretUnlock();
      scheduleTimeout(() => onSuccess(), 360);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="text-xs text-amber-200/90 bg-amber-950/45 border border-amber-400/35 rounded-full px-3.5 py-1 tabular-nums">
        已镇印符石：{alignedCount} / 4 {alignedCount === 4 ? '· 四象阵眼已合！' : '· 旋转石碑令箭头指向阵眼'}
      </div>
      <div className="grid grid-cols-3 gap-2 w-full max-w-xs items-center justify-items-center">
        <div />
        {/* North stone (idx 0) */}
        <button
          type="button"
          onClick={() => rotateStone(0)}
          className={`w-24 py-2 rounded-none border-2 text-center transition cursor-pointer ${
            dirs[0] === TALISMAN_STONES[0].targetDir
              ? 'border-emerald-400 bg-emerald-950/60 text-emerald-100'
              : 'border-amber-400/50 bg-red-950/50 hover:border-amber-300 text-amber-100'
          }`}
        >
          <div className="flex justify-center">
            <PixelUiIcon name={TALISMAN_STONES[0].icon} size={18} />
          </div>
          <div className="text-[10px] font-bold">{TALISMAN_STONES[0].name}</div>
          <div className="text-xs font-black text-amber-300 mt-0.5">{DIR_ARROWS[dirs[0]]}</div>
        </button>
        <div />

        {/* West stone (idx 3) */}
        <button
          type="button"
          onClick={() => rotateStone(3)}
          className={`w-24 py-2 rounded-none border-2 text-center transition cursor-pointer ${
            dirs[3] === TALISMAN_STONES[3].targetDir
              ? 'border-emerald-400 bg-emerald-950/60 text-emerald-100'
              : 'border-amber-400/50 bg-red-950/50 hover:border-amber-300 text-amber-100'
          }`}
        >
          <div className="flex justify-center">
            <PixelUiIcon name={TALISMAN_STONES[3].icon} size={18} />
          </div>
          <div className="text-[10px] font-bold">{TALISMAN_STONES[3].name}</div>
          <div className="text-xs font-black text-amber-300 mt-0.5">{DIR_ARROWS[dirs[3]]}</div>
        </button>

        {/* Center Bagua Eye */}
        <div className="w-16 h-16 rounded-full border-2 border-amber-400/70 bg-amber-950/50 flex flex-col items-center justify-center text-amber-200">
          <PixelUiIcon name="compass" size={18} />
          <span className="text-[10px] font-bold mt-0.5">阵眼</span>
        </div>

        {/* East stone (idx 1) */}
        <button
          type="button"
          onClick={() => rotateStone(1)}
          className={`w-24 py-2 rounded-none border-2 text-center transition cursor-pointer ${
            dirs[1] === TALISMAN_STONES[1].targetDir
              ? 'border-emerald-400 bg-emerald-950/60 text-emerald-100'
              : 'border-amber-400/50 bg-red-950/50 hover:border-amber-300 text-amber-100'
          }`}
        >
          <div className="flex justify-center">
            <PixelUiIcon name={TALISMAN_STONES[1].icon} size={18} />
          </div>
          <div className="text-[10px] font-bold">{TALISMAN_STONES[1].name}</div>
          <div className="text-xs font-black text-amber-300 mt-0.5">{DIR_ARROWS[dirs[1]]}</div>
        </button>

        <div />
        {/* South stone (idx 2) */}
        <button
          type="button"
          onClick={() => rotateStone(2)}
          className={`w-24 py-2 rounded-none border-2 text-center transition cursor-pointer ${
            dirs[2] === TALISMAN_STONES[2].targetDir
              ? 'border-emerald-400 bg-emerald-950/60 text-emerald-100'
              : 'border-amber-400/50 bg-red-950/50 hover:border-amber-300 text-amber-100'
          }`}
        >
          <div className="flex justify-center">
            <PixelUiIcon name={TALISMAN_STONES[2].icon} size={18} />
          </div>
          <div className="text-[10px] font-bold">{TALISMAN_STONES[2].name}</div>
          <div className="text-xs font-black text-amber-300 mt-0.5">{DIR_ARROWS[dirs[2]]}</div>
        </button>
        <div />
      </div>
      <p className="text-[11px] text-amber-200/85">点击四方石碑旋转箭头，使北→南、南→北、西→东、东→西全部对准中央阵眼</p>
    </div>
  );
};

// ============================================================================
// Unified Modal Shell: MysteryMinigameModal
// ============================================================================

export const MysteryMinigameModal: React.FC<MysteryMinigameModalProps> = ({
  gameId,
  onComplete,
  onClose,
  muted = false,
}) => {
  const [completedBanner, setCompletedBanner] = useState(false);
  const [showAssist, setShowAssist] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const occludedRef = useRef(false);
  const occlusionHandleRef = useRef<MinigameOcclusionHandle>({
    get current() {
      return occludedRef.current;
    },
    sync: () => {
      const next = isElementOccludedByBlockingDialog(dialogRootRef.current);
      occludedRef.current = next;
      return next;
    },
  });
  const firedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onCompleteRef = useRef(onComplete);
  onCloseRef.current = onClose;
  onCompleteRef.current = onComplete;
  const { scheduleTimeout, clearAllTimeouts } = useSafeTimeouts();
  const prevOpenRef = useRef(false);
  const prevFocusedRef = useRef<HTMLElement | null>(null);
  const restoreFocusRafRef = useRef<number | null>(null);
  const isOpen = Boolean(gameId);

  // Capture triggering element focus on open and restore it on close
  useEffect(() => {
    if (restoreFocusRafRef.current !== null) {
      window.cancelAnimationFrame(restoreFocusRafRef.current);
      restoreFocusRafRef.current = null;
    }
    if (!isOpen && prevOpenRef.current) {
      const target = prevFocusedRef.current;
      prevFocusedRef.current = null;
      if (target && target.isConnected) {
        restoreFocusRafRef.current = window.requestAnimationFrame(() => {
          restoreFocusRafRef.current = null;
          if (target.isConnected) {
            try {
              target.focus({ preventScroll: true });
            } catch {
              target.focus();
            }
          }
        });
      }
    } else if (isOpen && !prevOpenRef.current) {
      if (typeof document !== 'undefined') {
        const active = document.activeElement;
        prevFocusedRef.current = active instanceof HTMLElement ? active : null;
      }
    }
    prevOpenRef.current = isOpen;
  }, [isOpen]);

  // Restore focus safely if MysteryMinigameModal unmounts while open
  useEffect(() => {
    return () => {
      if (restoreFocusRafRef.current !== null) {
        window.cancelAnimationFrame(restoreFocusRafRef.current);
        restoreFocusRafRef.current = null;
      }
      const wasOpen = prevOpenRef.current;
      prevOpenRef.current = false;
      const target = prevFocusedRef.current;
      prevFocusedRef.current = null;
      if (wasOpen && target && target.isConnected) {
        try {
          target.focus({ preventScroll: true });
        } catch {
          target.focus();
        }
      }
    };
  }, []);

  // O(1) per-frame external dialog occlusion tracking (zero 60Hz DOM queries or reflow)
  useEffect(() => {
    if (!gameId) {
      occludedRef.current = false;
      return;
    }
    const syncOccluded = () => {
      occludedRef.current = isElementOccludedByBlockingDialog(dialogRootRef.current);
    };
    syncOccluded();
    const unsubscribe = subscribeVisibleDialogs(syncOccluded);
    return () => {
      unsubscribe();
      occludedRef.current = false;
    };
  }, [gameId]);

  useEffect(() => {
    if (!gameId) {
      minigameAudio.setMuted(false);
      return;
    }
    minigameAudio.setMuted(Boolean(muted));
    if (muted) {
      minigameAudio.suspend();
    } else {
      minigameAudio.unlock();
    }
    return () => {
      minigameAudio.setMuted(false);
    };
  }, [gameId, muted]);

  // Reset per game open & reveal subtle accessibility assist after 35s of active un-hidden & un-occluded time
  useEffect(() => {
    clearAllTimeouts();
    firedRef.current = false;
    setCompletedBanner(false);
    setShowAssist(false);
    setShowTip(false);
    setResetNonce(0);
    if (!gameId) {
      minigameAudio.suspend();
      return;
    }

    const ASSIST_DELAY_MS = 35000;
    let remainingMs = ASSIST_DELAY_MS;
    let runningSince: number | null = null;
    let timerId: number | null = null;
    let disposed = false;

    const clearAssistTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const isPaused = () =>
      (typeof document !== 'undefined' && document.hidden) ||
      isElementOccludedByBlockingDialog(dialogRootRef.current);

    const syncAssistTimer = () => {
      if (disposed) return;
      if (isPaused()) {
        if (runningSince !== null) {
          const elapsed = Math.max(0, performance.now() - runningSince);
          remainingMs = Math.max(0, remainingMs - elapsed);
          runningSince = null;
        }
        clearAssistTimer();
        return;
      }
      if (remainingMs <= 0) {
        clearAssistTimer();
        runningSince = null;
        setShowAssist(true);
        return;
      }
      if (timerId !== null) return;
      runningSince = performance.now();
      timerId = window.setTimeout(() => {
        timerId = null;
        if (disposed) return;
        if (isPaused()) {
          if (runningSince !== null) {
            const elapsed = Math.max(0, performance.now() - runningSince);
            remainingMs = Math.max(0, remainingMs - elapsed);
            runningSince = null;
          }
          return;
        }
        remainingMs = 0;
        runningSince = null;
        setShowAssist(true);
      }, remainingMs);
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(syncAssistTimer);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', syncAssistTimer);
    }
    syncAssistTimer();

    return () => {
      disposed = true;
      clearAssistTimer();
      unsubscribeDialogs();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', syncAssistTimer);
      }
      minigameAudio.suspend();
    };
  }, [gameId, clearAllTimeouts]);

  // Release AudioContext and visibility listener when modal host unmounts
  useEffect(() => {
    return () => {
      minigameAudio.dispose();
    };
  }, []);

  // Fullscreen-first Escape & H hint toggle (guarded against editable inputs, modifiers, IME & external dialogs)
  useEffect(() => {
    if (!gameId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) {
        return;
      }
      if (!isElementTopmostDialog(dialogRootRef.current)) {
        return;
      }
      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) {
          return;
        }
        if (e.repeat) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (exitActiveModalFullscreen(modalRef.current)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (!completedBanner) {
          soundEngine.playClick();
          onCloseRef.current();
        }
        return;
      }
      if (
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        isEditableKeyboardTarget(e.target)
      ) {
        return;
      }
      if (!completedBanner && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        setShowTip((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [gameId, completedBanner]);

  const handleSuccess = useCallback(() => {
    if (!gameId || firedRef.current) return;
    firedRef.current = true;
    setCompletedBanner(true);
    scheduleTimeout(() => {
      onCompleteRef.current(gameId);
    }, 850);
  }, [gameId, scheduleTimeout]);

  const handleResetGame = useCallback(() => {
    if (!gameId || completedBanner || firedRef.current) return;
    soundEngine.playClick();
    setResetNonce((n) => n + 1);
  }, [gameId, completedBanner]);

  if (!gameId) return null;

  const meta = MYSTERY_MINIGAME_META[gameId];
  const instanceKey = `${gameId}-${resetNonce}`;

  const renderGame = () => {
    switch (gameId) {
      case 'ghost_helm_wheel':
        return <GhostHelmWheelGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'ghost_astrolabe_dial':
        return <GhostAstrolabeDialGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'lighthouse_clockwork':
        return <LighthouseClockworkGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'lighthouse_fresnel':
        return <LighthouseFresnelGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'zoo_whale_sonar':
        return <ZooWhaleSonarGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'zoo_uv_keypad':
        return <ZooUvKeypadGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'maple_bamboo_flute':
        return <MapleBambooFluteGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'maple_lantern_seal':
        return <MapleLanternSealGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'manor_radio_tuner':
        return <ManorRadioTunerGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'manor_clock_deduction':
        return <ManorClockDeductionGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'k404_pocketwatch_rewind':
        return <K404PocketwatchRewindGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'k404_locomotive_breaker':
        return <K404LocomotiveBreakerGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'gaokao_omr_decrypt':
        return <GaokaoOmrDecryptGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'zhenjia_vault_equity':
        return <ZhenjiaVaultEquityGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'moshi_bunker_seal':
        return <MoshiBunkerSealGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'manor_rhyme_cipher':
        return <ManorRhymeCipherGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'zoo_mirror_maze':
        return <ZooMirrorMazeGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'ship_morse_lamp':
        return <ShipMorseLampGame key={instanceKey} onSuccess={handleSuccess} />;
      case 'maple_talisman_seal':
        return <MapleTalismanSealGame key={instanceKey} onSuccess={handleSuccess} />;
    }
  };

  const modalContent = (
    <div
      ref={dialogRootRef}
      data-px-theme="mystery"
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-[#080612]/85"
      style={
        {
          '--px-ink': '#090714',
          '--px-head-bg': '#221a38',
          '--px-head-fg': '#fef3c7',
          '--px-frame-hi': '#8b74c7',
          '--px-frame-lo': '#130e24',
          '--px-bg': '#14111f',
          '--px-bg-2': '#0d0b16',
          '--px-fg': '#f1f5f9',
          '--px-muted': '#a89ec4',
          '--px-accent': '#f59e0b',
          '--px-accent-fg': '#261304',
          '--px-btn-bg': '#31254f',
          '--px-btn-bg2': '#1f1736',
          '--px-btn-hi': '#735ea8',
          '--px-btn-lo': '#120d21',
          '--px-btn-fg': '#fef3c7',
          '--px-badge-bg': '#120d21',
          '--px-badge-fg': '#fde68a',
        } as React.CSSProperties
      }
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
    >
      <div
        ref={modalRef}
        className="px-modal relative flex w-full max-w-xl max-h-[min(96%,calc(100%-16px))] flex-col overflow-hidden text-slate-100"
      >
        {/* Strictly Single-Line Header */}
        <div className="px-modal-head shrink-0 flex-nowrap items-center gap-2 px-3.5 py-2 [@media(max-height:640px)]:py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className={`shrink-0 whitespace-nowrap px-1.5 py-0.5 border-2 text-[10px] font-black leading-none ${meta.accentBadge}`}>
              {meta.chapterTag}
            </span>
            <PixelUiIcon name="sparkle" size={13} className="shrink-0" />
            <h3 className="min-w-0 truncate text-sm font-black tracking-wide text-amber-50">{meta.title}</h3>
          </div>
          <button
            type="button"
            disabled={completedBanner}
            onClick={(e) => {
              e.currentTarget.blur();
              if (completedBanner) return;
              soundEngine.playClick();
              onCloseRef.current();
            }}
            aria-label="关闭机关"
            className="px-close shrink-0 disabled:opacity-45"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Stage Body */}
        <div className={`min-h-0 flex-1 overflow-y-auto bg-gradient-to-b ${meta.accentGlow} px-3 py-2 [@media(min-height:520px)]:px-4 [@media(min-height:520px)]:py-2.5`}>
          <div className="mb-2 text-center text-[11px] font-medium leading-snug text-slate-300/90">
            {meta.subtitle}
          </div>
          <MysteryMinigameOccludedContext.Provider value={occlusionHandleRef.current}>
            {renderGame()}
          </MysteryMinigameOccludedContext.Provider>
        </div>

        {/* Collapsible Strategy Hint Banner */}
        {showTip && !completedBanner && (
          <div className="relative z-10 shrink-0 flex items-start gap-2 border-t-2 border-amber-400/40 bg-[#2b1708] px-3.5 py-1.5 text-[11px] leading-snug text-amber-100">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="min-w-0 flex-1">{meta.helperTip}</span>
          </div>
        )}

        {/* Footer with Strategy Hint Toggle Pill, Reset Mechanism, Delayed Assist & Leave */}
        <div className="shrink-0 px-3.5 py-1.5 border-t-2 border-[var(--px-ink)] bg-[#140f24] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={completedBanner}
              aria-pressed={showTip}
              onClick={(e) => {
                e.currentTarget.blur();
                soundEngine.playClick();
                setShowTip((v) => !v);
              }}
              className={`px-btn min-h-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] disabled:opacity-45 ${
                showTip ? 'px-btn-accent' : ''
              }`}
              title="切换思路提示 (快捷键 H)"
            >
              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
              <span>思路提示</span>
              <kbd className="hidden border border-current/40 px-1 font-mono text-[10px] leading-tight opacity-85 sm:inline">
                H
              </kbd>
            </button>
            <button
              type="button"
              disabled={completedBanner}
              onClick={(e) => {
                e.currentTarget.blur();
                handleResetGame();
              }}
              className="px-btn min-h-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] disabled:opacity-45"
              title="重置当前机关至初始状态"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>重置机关</span>
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {showAssist && !completedBanner && (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  soundEngine.playSecretUnlock();
                  handleSuccess();
                }}
                className="px-btn px-btn-accent min-h-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                <PixelUiIcon name="sparkle" size={11} />
                <span>跳过机关辅助</span>
              </button>
            )}
            <button
              type="button"
              disabled={completedBanner}
              onClick={(e) => {
                e.currentTarget.blur();
                if (completedBanner) return;
                soundEngine.playClick();
                onCloseRef.current();
              }}
              className="px-btn min-h-0 px-2.5 py-1 text-[11px] disabled:opacity-45"
            >
              暂离
            </button>
          </div>
        </div>

        {/* Celebratory Completion Stamp Overlay */}
        {completedBanner && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#080612]/88">
            <div className="px-7 py-5 border-2 border-amber-300 bg-[#1a132c] text-center shadow-[inset_0_2px_0_rgba(253,224,71,0.28),5px_5px_0_#090714]">
              <CheckCircle2 className="w-11 h-11 text-emerald-300 mx-auto mb-2" />
              <div className="text-lg font-extrabold text-amber-100 tracking-wider">机关校准完成！</div>
              <div className="text-xs text-amber-200/90 mt-1">正在推进剧情线索……</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

export default MysteryMinigameModal;
