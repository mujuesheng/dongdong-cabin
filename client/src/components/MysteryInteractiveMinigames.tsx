import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Sparkles,
  Volume2,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { soundEngine } from '../lib/sound';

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
  | 'moshi_bunker_seal';     // 末世重生：雾岭防爆铁门三栓焊封 + 太阳能电网配平

export interface MysteryMinigameModalProps {
  gameId: MysteryMinigameId | null;
  onComplete: (gameId: MysteryMinigameId) => void;
  onClose: () => void;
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
    accentGlow: 'from-slate-900/80 via-[#1a1513] to-[#120f0e]',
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
};

// ============================================================================
// Lightweight Tactile WebAudio Synthesizer (respects soundEngine volume)
// ============================================================================

class MinigameAudioSynth {
  private ctx: AudioContext | null = null;

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (soundEngine.getSfxVolume() <= 0.001) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private vol(base: number): number {
    return Math.max(0.0005, base * soundEngine.getSfxVolume());
  }

  public playRatchet(pitchScale = 1): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(160 * pitchScale, now + 0.035);
    const v = this.vol(0.05);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playFluteNote(freq: number, duration = 0.42): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    const v = this.vol(0.085);
    master.gain.setValueAtTime(0.0005, now);
    master.gain.linearRampToValueAtTime(v, now + 0.045);
    master.gain.exponentialRampToValueAtTime(v * 0.65, now + duration * 0.65);
    master.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    master.connect(ctx.destination);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.16, now);

    osc1.connect(master);
    osc2.connect(g2);
    g2.connect(master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.03);
    osc2.stop(now + duration + 0.03);
  }

  public playFoghorn(isLong: boolean): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = isLong ? 0.62 : 0.24;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);

    const gain = ctx.createGain();
    const v = this.vol(0.095);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.04);
    gain.gain.setValueAtTime(v * 0.9, now + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(116.5, now);
    osc1.frequency.linearRampToValueAtTime(110, now + dur);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(174.6, now);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.04);
    osc2.stop(now + dur + 0.04);
  }

  public playSonarPing(matchRatio: number): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freq = 260 + matchRatio * 260;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.28);
    const v = this.vol(0.065);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playSpark(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [920, 1480, 740];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.03);
      const v = this.vol(0.045);
      gain.gain.setValueAtTime(v, now + idx * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + idx * 0.03 + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.03);
      osc.stop(now + idx * 0.03 + 0.055);
    });
  }

  public playBrushNode(index: number): void {
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const freq = pentatonic[index % pentatonic.length];
    this.playFluteNote(freq, 0.26);
  }

  public playClockChime(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [659.25, 523.25, 587.33, 392.0];
    notes.forEach((freq, i) => {
      const t = now + i * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const v = this.vol(0.075);
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(v, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playWatchTick(eerie = false): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = eerie ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(eerie ? 1180 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(eerie ? 420 : 310, now + 0.028);
    const v = this.vol(eerie ? 0.032 : 0.042);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  public playPunchSnap(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
    const v = this.vol(0.07);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.072);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playHeavyThunk(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    const v = this.vol(0.11);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playShatterChime(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [1174.66, 1396.91, 1760, 2093];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const v = this.vol(0.055);
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(v, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }
}

const minigameAudio = new MinigameAudioSynth();

// ============================================================================
// Geometry & Math Utilities
// ============================================================================

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Shortest signed angle delta in [-180, 180] from `fromDeg` to `toDeg` (clockwise positive). */
function shortestSignedAngle(fromDeg: number, toDeg: number): number {
  const diff = ((toDeg - fromDeg + 540) % 360) - 180;
  return diff;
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

  wheelAngleRef.current = wheelAngle;
  stageIdxRef.current = stageIdx;

  const currentStage = HELM_STAGES[Math.min(stageIdx, HELM_STAGES.length - 1)];
  const displayDeg = Math.round(normalizeDeg(wheelAngle));
  const delta = shortestSignedAngle(wheelAngle, currentStage.targetDeg);
  const inZone = Math.abs(delta) <= 18;

  const applyDelta = useCallback((dAngle: number) => {
    setWheelAngle((prev) => {
      const next = prev + dAngle;
      if (Math.abs(next - lastTickAngleRef.current) >= 16) {
        lastTickAngleRef.current = next;
        minigameAudio.playRatchet(0.95 + (Math.abs(next) % 60) * 0.004);
      }
      return next;
    });
  }, []);

  // Smooth lock timer & button-hold rotation via rAF
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let progress = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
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
            window.setTimeout(() => setLockedFlash(false), 380);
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

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [applyDelta, onSuccess]);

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
    <div className="flex flex-col items-center gap-3">
      {/* Stage pills */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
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
                  : 'bg-slate-900/60 border-slate-700/60 text-slate-400'
              }`}
            >
              {done ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> : <span>{idx + 1}</span>}
              <span>{st.targetDeg}°</span>
            </div>
          );
        })}
      </div>

      {/* Live guidance banner */}
      <div
        className={`w-full max-w-md rounded-xl border px-3.5 py-2 text-center transition-colors ${
          inZone
            ? 'bg-amber-500/20 border-amber-300/70 text-amber-100'
            : 'bg-slate-900/70 border-cyan-400/30 text-cyan-100'
        }`}
      >
        <div className="text-sm font-semibold tracking-wide">{currentStage.label}</div>
        <div className="text-xs mt-0.5 flex items-center justify-center gap-2 text-amber-200/90">
          {inZone ? (
            <span className="animate-pulse font-semibold text-amber-200">
              ✦ 已进入星潮航向！保持稳定锁定 ({Math.round(lockProgress * 100)}%)
            </span>
          ) : delta > 0 ? (
            <span>↻ 顺时针划动方向舵（当前 {displayDeg}°）</span>
          ) : (
            <span>↺ 逆时针划动方向舵（当前 {displayDeg}°）</span>
          )}
        </div>
      </div>

      {/* Interactive 240x240 Ship Helm SVG */}
      <div className="relative select-none">
        <svg
          ref={svgRef}
          viewBox="0 0 260 260"
          className="w-[240px] h-[240px] sm:w-[252px] sm:h-[252px] touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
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
      <div className="flex items-center gap-3">
        <button
          type="button"
          onPointerDown={() => {
            holdDirRef.current = -1;
            applyDelta(-14);
          }}
          onPointerUp={() => {
            holdDirRef.current = 0;
          }}
          onPointerLeave={() => {
            holdDirRef.current = 0;
          }}
          className="px-3.5 py-2 rounded-xl bg-amber-950/60 hover:bg-amber-900/70 active:scale-95 border border-amber-400/40 text-amber-100 text-xs font-medium flex items-center gap-1.5 select-none touch-none"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          逆时针拨动
        </button>
        <div className="px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/70 font-mono text-xs text-cyan-200 min-w-[74px] text-center">
          {String(displayDeg).padStart(3, '0')}°
        </div>
        <button
          type="button"
          onPointerDown={() => {
            holdDirRef.current = 1;
            applyDelta(14);
          }}
          onPointerUp={() => {
            holdDirRef.current = 0;
          }}
          onPointerLeave={() => {
            holdDirRef.current = 0;
          }}
          className="px-3.5 py-2 rounded-xl bg-amber-950/60 hover:bg-amber-900/70 active:scale-95 border border-amber-400/40 text-amber-100 text-xs font-medium flex items-center gap-1.5 select-none touch-none"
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
  const completedRef = useRef<boolean>(false);
  anglesRef.current = angles;

  const updateRingAngle = useCallback(
    (ringIdx: number, nextAngle: number) => {
      if (completedRef.current) return;
      setLocked((prevLocked) => {
        if (prevLocked[ringIdx]) return prevLocked;
        const norm = normalizeDeg(nextAngle);
        const distFromZenith = Math.abs(shortestSignedAngle(norm, 0));

        if (distFromZenith <= 15) {
          anglesRef.current = anglesRef.current.map((a, i) => (i === ringIdx ? 0 : a));
          setAngles(anglesRef.current);
          const updated = prevLocked.map((l, i) => (i === ringIdx ? true : l));
          soundEngine.playSecretUnlock();
          if (updated.every(Boolean) && !completedRef.current) {
            completedRef.current = true;
            window.setTimeout(() => onSuccess(), 320);
          }
          return updated;
        }

        anglesRef.current = anglesRef.current.map((a, i) => (i === ringIdx ? norm : a));
        setAngles(anglesRef.current);
        return prevLocked;
      });
    },
    [onSuccess]
  );

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || completedRef.current) return;
    const rect = svg.getBoundingClientRect();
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

  const lockedCount = locked.filter(Boolean).length;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-xs text-amber-200/90 bg-amber-950/40 border border-amber-400/30 rounded-full px-3.5 py-1">
        已对齐天顶星环：{lockedCount} / 3 {lockedCount === 3 ? '· 珍珠罗盘已苏醒！' : '· 将三枚珍珠旋至正上方金标'}
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 260 260"
        className="w-[232px] h-[232px] sm:w-[244px] sm:h-[244px] touch-none select-none cursor-grab active:cursor-grabbing"
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={handleSvgPointerUp}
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
              className={`rounded-xl border px-3 py-2 flex items-center gap-3 transition-colors ${
                isLocked
                  ? 'bg-emerald-950/40 border-emerald-400/50'
                  : 'bg-slate-900/65 border-amber-500/25'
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
              <span className="w-11 text-right font-mono text-xs text-amber-200/80">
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
  const [stage, setStage] = useState<1 | 2>(1);
  const [weightPct, setWeightPct] = useState(20); // 0..100, target 75..95
  const [draggingWeight, setDraggingWeight] = useState(false);

  const [pendulumDeg, setPendulumDeg] = useState(0);
  const [hits, setHits] = useState(0);
  const [feedback, setFeedback] = useState('向上拖拽青铜配重至琥珀色张力框 (75%–95%)');
  const [gearSpinAngle, setGearSpinAngle] = useState(0);

  const railRef = useRef<SVGSVGElement | null>(null);
  const pendulumRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);

  // Stage 2 pendulum swing loop
  useEffect(() => {
    if (stage !== 2) return;
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const deg = Math.sin(t * 2.55) * 52;
      pendulumRef.current = deg;
      setPendulumDeg(deg);
      setGearSpinAngle((t * 36) % 360);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [stage]);

  const handleStage1Pointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = railRef.current;
    if (!svg || stage !== 1) return;
    const rect = svg.getBoundingClientRect();
    const relY = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    // Top = 100%, Bottom = 0%
    const pct = clamp(Math.round((1 - relY) * 115 - 8), 8, 98);
    if (Math.abs(pct - weightPct) >= 5) {
      minigameAudio.playRatchet(0.85 + pct * 0.004);
    }
    setWeightPct(pct);
    if (pct >= 75 && pct <= 95) {
      setFeedback('已抵达琥珀张力区间！松手即可卡紧销钉');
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
    if (stage !== 2 || completedRef.current) return;
    const curDeg = Math.abs(pendulumRef.current);
    if (curDeg <= 24) {
      soundEngine.playSecretUnlock();
      setHits((prev) => {
        const next = prev + 1;
        if (next >= 3) {
          completedRef.current = true;
          setFeedback('铜齿 60-BPM 稳频恢复！灯塔主轴开始平稳旋转');
          window.setTimeout(() => onSuccess(), 320);
        } else {
          setFeedback(`精准咬合！已完成 ${next}/3 组铜齿稳频`);
        }
        return next;
      });
    } else {
      soundEngine.playClick();
      setFeedback('稍早或稍晚了些——待钟摆摆入绿色中心区再点击！');
    }
  }, [onSuccess, stage]);

  // Keyboard Space support in Stage 2
  useEffect(() => {
    if (stage !== 2) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleEngageRatchet();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, handleEngageRatchet]);

  const inPendulumZone = Math.abs(pendulumDeg) <= 24;

  return (
    <div className="flex flex-col items-center gap-3">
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
          className={`px-2.5 py-1 rounded-full border ${
            stage === 2
              ? 'bg-amber-500/20 border-amber-400/60 text-amber-100 font-medium'
              : 'bg-slate-900/60 border-slate-700/60 text-slate-400'
          }`}
        >
          2. 三次咬合棘轮 ({hits}/3)
        </span>
      </div>

      <div className="w-full max-w-md rounded-xl bg-slate-900/75 border border-amber-500/30 px-3 py-2 text-center text-xs text-amber-100">
        {feedback}
      </div>

      {stage === 1 ? (
        <div className="flex items-center gap-5">
          <svg
            ref={railRef}
            viewBox="0 0 180 230"
            className="w-[170px] h-[220px] touch-none select-none cursor-ns-resize"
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
              tryLockWeight(weightPct);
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

          <div className="flex flex-col gap-2.5 w-36">
            <div className="rounded-xl bg-slate-900/70 border border-amber-500/30 p-3 text-center">
              <div className="text-[11px] text-slate-400">当前张力</div>
              <div
                className={`text-2xl font-mono font-bold mt-0.5 ${
                  weightPct >= 75 && weightPct <= 95 ? 'text-amber-300' : 'text-slate-200'
                }`}
              >
                {weightPct}%
              </div>
              <div className="text-[11px] text-amber-200/80 mt-1">目标：75%–95%</div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = clamp(weightPct + 20, 10, 86);
                minigameAudio.playRatchet(1.1);
                setWeightPct(next);
                tryLockWeight(next);
              }}
              className="px-3 py-2 rounded-xl bg-amber-600/30 hover:bg-amber-600/45 border border-amber-400/50 text-amber-100 text-xs font-medium active:scale-95"
            >
              ↑ 拉紧一格链条
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 w-full">
          <svg viewBox="0 0 280 185" className="w-[270px] h-[178px] select-none">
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
                className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-bold transition-all ${
                  i < hits
                    ? 'bg-emerald-500/30 border-emerald-300 text-emerald-100 scale-105'
                    : 'bg-slate-900/70 border-slate-600 text-slate-500'
                }`}
              >
                {i < hits ? '✓' : i + 1}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleEngageRatchet}
            className={`px-7 py-2.5 rounded-xl border-2 font-semibold text-sm transition-all active:scale-95 ${
              inPendulumZone
                ? 'bg-emerald-500/35 border-emerald-300 text-emerald-50'
                : 'bg-amber-600/30 border-amber-400/60 text-amber-100 hover:bg-amber-600/45'
            }`}
          >
            ⚙ 咬合棘轮（或按空格）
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
  const [stage, setStage] = useState<1 | 2>(1);
  const [prismAngles, setPrismAngles] = useState<number[]>(PRISM_CONFIGS.map((p) => p.initDeg));
  const [hornStep, setHornStep] = useState(0);
  const [holdingHorn, setHoldingHorn] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0); // 0..1 for long press
  const [hornMessage, setHornMessage] = useState('按序拉响归航雾笛：短 · 短 · 长');

  const holdStartRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef<boolean>(false);
  const completedRef = useRef<boolean>(false);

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
    const tick = (now: number) => {
      if (holdStartRef.current === null) return;
      const elapsed = now - holdStartRef.current;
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
            window.setTimeout(() => onSuccess(), 360);
          }
          return;
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [holdingHorn, hornStep, onSuccess]);

  const handleHornDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (completedRef.current || hornStep >= HORN_PATTERN.length) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    holdStartRef.current = performance.now();
    holdTriggeredRef.current = false;
    setHoldingHorn(true);
    setHoldProgress(0);
    minigameAudio.playFoghorn(HORN_PATTERN[hornStep] === 'long');
  };

  const handleHornUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!holdingHorn || holdTriggeredRef.current || holdStartRef.current === null) {
      setHoldingHorn(false);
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
          window.setTimeout(() => onSuccess(), 350);
        }
      } else {
        setHornMessage('第三步是长鸣，请按住按钮约 0.5 秒直至金色气柱蓄满！');
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* Misty Seascape + Fresnel Beams SVG */}
      <svg viewBox="0 0 360 180" className="w-full max-w-[380px] rounded-xl border border-teal-400/35 bg-[#0a131c]">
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
                className={`rounded-xl border px-3 py-2 flex items-center gap-3 ${
                  ok ? 'bg-emerald-950/40 border-emerald-400/50' : 'bg-slate-900/70 border-teal-500/25'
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
                <span className={`w-14 text-right text-xs font-mono ${ok ? 'text-emerald-300 font-bold' : 'text-slate-400'}`}>
                  {ok ? '✓ 聚光' : `${prismAngles[idx]}°`}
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
                  className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                    done
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : current
                      ? 'bg-amber-500/25 border-amber-300 text-amber-100 scale-105'
                      : 'bg-slate-900/60 border-slate-700 text-slate-500'
                  }`}
                >
                  {done ? '✓ ' : ''}
                  {kind === 'short' ? '短鸣 · 轻点' : '长鸣 · 按住'}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onPointerDown={handleHornDown}
            onPointerUp={handleHornUp}
            onPointerCancel={handleHornUp}
            className="relative overflow-hidden px-7 py-3.5 rounded-2xl bg-gradient-to-b from-amber-500/35 to-amber-700/40 hover:from-amber-500/45 hover:to-amber-700/50 border-2 border-amber-300/70 text-amber-50 font-bold text-sm flex items-center gap-2 active:scale-95 select-none touch-none"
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

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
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

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [onSuccess]);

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
          className={`font-mono font-bold px-2.5 py-0.5 rounded-full border ${
            matchPct >= 88
              ? 'bg-emerald-500/25 border-emerald-300/70 text-emerald-200'
              : 'bg-slate-900/80 border-sky-400/35 text-sky-200'
          }`}
        >
          匹配度 {matchPct}%
        </span>
      </div>

      {/* Live Deep-Sea Oscilloscope SVG */}
      <svg
        ref={scopeRef}
        viewBox="0 0 360 170"
        className="w-full max-w-[400px] rounded-xl border-2 border-sky-400/40 bg-[#06111e] touch-none select-none cursor-crosshair"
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
        <div className="rounded-xl bg-slate-900/75 border border-sky-400/30 px-3 py-2 flex items-center gap-3">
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
          <span className="w-14 text-right font-mono text-xs text-cyan-200">{freq.toFixed(2)} Hz</span>
        </div>
        <div className="rounded-xl bg-slate-900/75 border border-sky-400/30 px-3 py-2 flex items-center gap-3">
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
          <span className="w-14 text-right font-mono text-xs text-amber-200">{amp} dB</span>
        </div>
      </div>

      <div className="text-[11px] text-sky-300/80">
        {matchPct >= 88
          ? `✦ 声波共振锁定中 (${Math.round(lockProgress * 100)}%)，保持稳定！`
          : '提示：当匹配度达到 88% 以上并维持 1 秒，即可唤醒星海蓝鲸全息影像'}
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
    fake: '第三条：若见白兔钟表匠，请立刻背身离开。',
    truth: '真言③：白兔园长替大家保留了原始入园名册',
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
  const completedRef = useRef(false);

  const checkUvReveal = useCallback((x: number, y: number) => {
    setRevealed((prev) => {
      let changed = false;
      const next = prev.map((was, idx) => {
        if (was) return true;
        const r = UV_REDACTIONS[idx];
        const hit = x >= r.x - 16 && x <= r.x + r.w + 16 && y >= r.y - 16 && y <= r.y + r.h + 16;
        if (hit) {
          changed = true;
          minigameAudio.playBrushNode(idx + 2);
          return true;
        }
        return false;
      });
      return changed ? next : prev;
    });
  }, []);

  useEffect(() => {
    if (stage === 1 && revealed.every(Boolean)) {
      soundEngine.playDoorOpen();
      const t = window.setTimeout(() => setStage(2), 750);
      return () => window.clearTimeout(t);
    }
  }, [stage, revealed]);

  const updateUvFromPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = parchmentRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = clamp(((e.clientX - rect.left) / rect.width) * 340, 12, 328);
    const y = clamp(((e.clientY - rect.top) / rect.height) * 200, 12, 188);
    setUvPos({ x, y });
    checkUvReveal(x, y);
  };

  const spinDigit = useCallback(
    (idx: number, delta: number) => {
      if (completedRef.current) return;
      minigameAudio.playRatchet(0.9 + idx * 0.1);
      setDigits((prev) => {
        const next = prev.map((d, i) => (i === idx ? (d + delta + 10) % 10 : d));
        if (next.every((d, i) => d === TARGET_ZOO_CODE[i]) && !completedRef.current) {
          completedRef.current = true;
          soundEngine.playSecretUnlock();
          window.setTimeout(() => onSuccess(), 320);
        }
        return next;
      });
    },
    [onSuccess]
  );

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`px-2.5 py-1 rounded-full border ${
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
              : 'bg-slate-900/60 border-slate-700 text-slate-400'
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
            className="w-full max-w-[390px] rounded-xl border-2 border-violet-400/40 touch-none select-none cursor-none"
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
                      ✦ {item.truth}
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
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3.5 w-full py-1">
          <div className="px-4 py-1.5 rounded-xl bg-cyan-950/50 border border-cyan-400/40 text-xs text-cyan-200 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-cyan-300" />
            紫外线线索：建园档案室密码为 <strong className="text-amber-300 font-mono text-sm">0 - 4 - 0 - 4</strong>
          </div>

          <div className="flex items-center justify-center gap-3 sm:gap-4 p-4 rounded-2xl bg-[#1a1410] border-2 border-amber-500/45">
            {digits.map((digit, idx) => {
              const matched = digit === TARGET_ZOO_CODE[idx];
              return (
                <div key={idx} className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => spinDigit(idx, 1)}
                    className="w-12 h-8 rounded-t-xl bg-amber-950/80 hover:bg-amber-900/80 border border-amber-500/40 text-amber-200 text-xs font-bold active:scale-95"
                  >
                    ▲
                  </button>
                  <div
                    className={`w-14 h-16 rounded-xl border-2 flex items-center justify-center font-mono text-3xl font-extrabold select-none touch-none cursor-ns-resize transition-colors ${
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
                  >
                    {digit}
                  </div>
                  <button
                    type="button"
                    onClick={() => spinDigit(idx, -1)}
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

  const targetHoleId = FLUTE_MELODY[Math.min(step, FLUTE_MELODY.length - 1)];

  const handleHoleTap = (holeId: number) => {
    const hole = FLUTE_HOLES[holeId];
    minigameAudio.playFluteNote(hole.freq, 0.48);
    setLastPlayedHole(holeId);
    window.setTimeout(() => setLastPlayedHole((cur) => (cur === holeId ? null : cur)), 240);

    if (completedRef.current) return;

    if (holeId === targetHoleId) {
      const burstId = ++petalIdRef.current;
      setPetals((prev) => [...prev.slice(-6), { id: burstId, x: hole.cx, y: 74 }]);
      const nextStep = step + 1;
      setStep(nextStep);
      if (nextStep >= FLUTE_MELODY.length) {
        completedRef.current = true;
        window.setTimeout(() => {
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
                  : 'bg-slate-900/70 border-rose-900/60 text-rose-300/50'
              }`}
            >
              {FLUTE_HOLES[hId].label}
            </div>
          );
        })}
      </div>

      <div className="text-xs text-rose-100/90 flex items-center gap-1.5">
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
              className={`flex-1 py-2.5 rounded-xl border text-center transition-all active:scale-95 ${
                isTarget
                  ? 'bg-amber-500/30 border-amber-300 text-amber-50 font-bold'
                  : 'bg-slate-900/75 border-rose-500/30 text-rose-100 hover:bg-rose-950/50'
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
          window.setTimeout(() => onSuccess(), 380);
        }
      }
    },
    [onSuccess]
  );

  const toSvgCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return { x: 140, y: 140 };
    const rect = svg.getBoundingClientRect();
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

  const trailPointsStr = brushTrail.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const connectedNodesStr = SEAL_NODES.slice(0, litCount)
    .map((n) => `${n.x},${n.y}`)
    .join(' ');

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="text-xs text-amber-200 flex items-center gap-1.5">
        <Flame className="w-3.5 h-3.5 text-red-400" />
        {litCount >= 6
          ? '狐火归途符已成！红纸灯笼燃起温暖归路光'
          : `按编号 1 → 6 划过灯面星点（当前下一节点：#${litCount + 1}）`}
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 280 260"
        className="w-[248px] h-[230px] sm:w-[266px] sm:h-[246px] touch-none select-none cursor-crosshair"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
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
              <text
                x={node.x}
                y={node.y + 4}
                textAnchor="middle"
                fill={done || next ? '#450a0a' : '#fef3c7'}
                fontSize="12"
                fontWeight="bold"
              >
                {done ? '✓' : node.id}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex items-center gap-3 text-[11px] text-rose-200/80">
        <span>已完成星点：{litCount} / 6</span>
        <button
          type="button"
          onClick={() => {
            setBrushTrail([]);
            setLitCount(0);
          }}
          className="px-2.5 py-1 rounded-lg bg-slate-900/70 border border-rose-500/35 hover:bg-rose-950/60 text-rose-200"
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
  '「……风雪已减弱，盘山道北口畅通……」',
  '「……救援雪橇队将于黎明前抵达山庄……」',
  '「……切记：勿信落地钟时间，壁炉后有暗道……」',
];

export const ManorRadioTunerGame: React.FC<MinigameInnerProps> = ({ onSuccess }) => {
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

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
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

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [wired, onSuccess]);

  const handleWireMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingWire || wired) return;
    const svg = chassisRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = clamp(((e.clientX - rect.left) / rect.width) * 340, 26, 314);
    const y = clamp(((e.clientY - rect.top) / rect.height) * 165, 22, 148);
    setWireTip({ x, y });
    if (Math.hypot(x - POST_X, y - POST_Y) <= 34) {
      setWireTip({ x: POST_X, y: POST_Y });
      setDraggingWire(false);
      setWired(true);
      minigameAudio.playSpark();
      soundEngine.playDoorOpen();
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
              : 'bg-slate-900/60 border-slate-700 text-slate-400'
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
            className="w-full max-w-[390px] rounded-xl border-2 border-indigo-400/40 bg-[#141722] touch-none select-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingWire(true);
            }}
            onPointerMove={handleWireMove}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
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
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 w-full max-w-md">
          {/* Illuminated Shortwave Scale + VU Meter SVG */}
          <svg viewBox="0 0 360 132" className="w-full rounded-xl border-2 border-amber-500/45 bg-[#16120e]">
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
              <text x="0" y="-12" textAnchor="middle" fill="#fde68a" fontSize="8">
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
                  <text x={x} y="108" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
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
          <div className="w-full rounded-xl bg-slate-900/80 border border-amber-500/35 px-3.5 py-2.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-200 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-amber-300" />
                目标救援频段：104.2 MHz
              </span>
              <span className={`font-mono font-bold text-sm ${inLockBand ? 'text-emerald-300' : 'text-amber-100'}`}>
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
          <div className="w-full rounded-xl bg-[#0d121a] border border-indigo-400/35 p-3 min-h-[78px] space-y-1">
            <div className="flex items-center justify-between text-[11px] text-indigo-300">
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
  id: 'barrel' | 'hairpin' | 'passage';
  title: string;
  desc: string;
}

const EVIDENCE_CARDS: EvidenceItem[] = [
  { id: 'barrel', title: '「1896空心酒桶」', desc: '酒窖夹层藏有失踪手稿与暗室钥匙' },
  { id: 'hairpin', title: '「23:17停摆发簪」', desc: '卡死落地钟齿轮伪造案发时间差' },
  { id: 'passage', title: '「书房冷风暗道」', desc: '壁炉后直通大厅的隐蔽往返廊道' },
];

const TIMELINE_SLOTS: Array<{
  slotId: number;
  time: string;
  label: string;
  expected: EvidenceItem['id'];
}> = [
  { slotId: 0, time: '22:40', label: '① 密室转移与藏匿关键手稿', expected: 'barrel' },
  { slotId: 1, time: '23:17', label: '② 令大厅落地钟停摆制造时间差', expected: 'hairpin' },
  { slotId: 2, time: '23:35', label: '③ 避开走廊众人迅速折返大厅', expected: 'passage' },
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
  const completedRef = useRef(false);

  const totalMinutes = 17 + minutesAdded; // 17 .. 60
  const isMidnight = totalMinutes >= 60;
  const displayTime = isMidnight ? '00:00' : `23:${String(totalMinutes).padStart(2, '0')}`;
  const minuteHandDeg = (totalMinutes % 60) * 6; // 17 min = 102°
  const hourHandDeg = 330 + (totalMinutes / 60) * 30; // 23:00 = 330°, 00:00 = 360°

  const advanceMinutes = useCallback((deltaMin: number) => {
    setMinutesAdded((prev) => {
      const next = clamp(prev + deltaMin, 0, 43);
      if (Math.floor(next / 3) !== Math.floor(prev / 3)) {
        minigameAudio.playRatchet(0.9 + next * 0.008);
      }
      if (next >= 43 && prev < 43) {
        minigameAudio.playClockChime();
        window.setTimeout(() => setStage(2), 680);
      }
      return next;
    });
  }, []);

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
          window.setTimeout(() => onSuccess(), 420);
        } else {
          setDeductionHint(`推理无误！已拼合 ${doneCount}/3 条核心时间线`);
        }
      } else {
        soundEngine.playHurt();
        setDeductionHint('该物证与这个时段不符，再结合物证描述想想看！');
      }
    },
    [assigned, onSuccess]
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
              : 'bg-slate-900/60 border-slate-700 text-slate-400'
          }`}
        >
          2. 真相时间线拼证
        </span>
      </div>

      {stage === 1 ? (
        <div className="flex flex-col items-center gap-2.5">
          <div className="text-xs text-amber-200 text-center">
            {!hairpinRemoved
              ? '齿轮被一枚「鎏金发簪」卡死了！请点击发簪将其拔出'
              : isMidnight
              ? '午夜 00:00 钟声敲响！正在展开真相拼证板……'
              : `顺时针拨动分针至午夜 00:00（当前 ${displayTime}）`}
          </div>

          <svg
            ref={clockRef}
            viewBox="0 0 240 240"
            className={`w-[224px] h-[224px] touch-none select-none ${
              hairpinRemoved ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
            }`}
            onPointerDown={handleClockPointerDown}
            onPointerMove={handleClockPointerMove}
            onPointerUp={handleClockPointerUp}
            onPointerCancel={handleClockPointerUp}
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

            {/* Jammed Golden Hairpin (Click to extract!) */}
            {!hairpinRemoved && (
              <g
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  soundEngine.playDoorOpen();
                  setHairpinRemoved(true);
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
            <div className="px-3.5 py-1.5 rounded-lg bg-slate-900/80 border border-amber-500/35 font-mono text-sm font-bold text-amber-200 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {displayTime}
            </div>
            {hairpinRemoved && !isMidnight && (
              <button
                type="button"
                onClick={() => advanceMinutes(11)}
                className="px-3.5 py-1.5 rounded-xl bg-amber-600/30 hover:bg-amber-600/45 border border-amber-400/50 text-amber-100 text-xs font-medium active:scale-95"
              >
                ↻ 顺时针拨动分针
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="w-full max-w-lg flex flex-col gap-3">
          <div className="rounded-xl bg-slate-900/75 border border-amber-500/30 px-3 py-2 text-center text-xs text-amber-100">
            {deductionHint}
          </div>

          {/* 3 Timeline Slots */}
          <div className="space-y-2">
            {TIMELINE_SLOTS.map((slot) => {
              const placedId = assigned[slot.slotId];
              const placedCard = EVIDENCE_CARDS.find((c) => c.id === placedId);
              return (
                <div
                  key={slot.slotId}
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
                  className={`rounded-xl border-2 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-all ${
                    placedCard
                      ? 'bg-emerald-950/45 border-emerald-400/60'
                      : selectedCard
                      ? 'bg-amber-950/35 border-amber-400/70 cursor-pointer hover:bg-amber-900/40'
                      : 'bg-slate-900/70 border-slate-700/80'
                  }`}
                >
                  <div>
                    <div className="text-xs font-mono text-amber-300 font-bold">{slot.time}</div>
                    <div className="text-xs text-slate-200 mt-0.5">{slot.label}</div>
                  </div>
                  <div className="shrink-0">
                    {placedCard ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-300/60 text-emerald-100 text-xs font-semibold">
                        ✓ {placedCard.title}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg border border-dashed border-amber-400/40 text-amber-200/70 text-[11px]">
                        {selectedCard ? '点此放入物证' : '待填入物证'}
                      </span>
                    )}
                  </div>
                </div>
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
                  className={`rounded-xl border-2 p-2.5 text-left transition-all ${
                    isUsed
                      ? 'opacity-35 border-slate-700 bg-slate-900/40 cursor-not-allowed'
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
// Unified Modal Shell: MysteryMinigameModal
// ============================================================================

export const MysteryMinigameModal: React.FC<MysteryMinigameModalProps> = ({
  gameId,
  onComplete,
  onClose,
}) => {
  const [completedBanner, setCompletedBanner] = useState(false);
  const [showAssist, setShowAssist] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const firedRef = useRef(false);

  // Reset per game open & reveal subtle accessibility assist after 12s
  useEffect(() => {
    firedRef.current = false;
    setCompletedBanner(false);
    setShowAssist(false);
    setShowTip(false);
    if (!gameId) return;
    const t = window.setTimeout(() => setShowAssist(true), 12000);
    return () => window.clearTimeout(t);
  }, [gameId]);

  // Escape closes modal cleanly
  useEffect(() => {
    if (!gameId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !completedBanner) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameId, completedBanner, onClose]);

  const handleSuccess = useCallback(() => {
    if (!gameId || firedRef.current) return;
    firedRef.current = true;
    setCompletedBanner(true);
    window.setTimeout(() => {
      onComplete(gameId);
    }, 850);
  }, [gameId, onComplete]);

  if (!gameId) return null;

  const meta = MYSTERY_MINIGAME_META[gameId];

  const renderGame = () => {
    switch (gameId) {
      case 'ghost_helm_wheel':
        return <GhostHelmWheelGame onSuccess={handleSuccess} />;
      case 'ghost_astrolabe_dial':
        return <GhostAstrolabeDialGame onSuccess={handleSuccess} />;
      case 'lighthouse_clockwork':
        return <LighthouseClockworkGame onSuccess={handleSuccess} />;
      case 'lighthouse_fresnel':
        return <LighthouseFresnelGame onSuccess={handleSuccess} />;
      case 'zoo_whale_sonar':
        return <ZooWhaleSonarGame onSuccess={handleSuccess} />;
      case 'zoo_uv_keypad':
        return <ZooUvKeypadGame onSuccess={handleSuccess} />;
      case 'maple_bamboo_flute':
        return <MapleBambooFluteGame onSuccess={handleSuccess} />;
      case 'maple_lantern_seal':
        return <MapleLanternSealGame onSuccess={handleSuccess} />;
      case 'manor_radio_tuner':
        return <ManorRadioTunerGame onSuccess={handleSuccess} />;
      case 'manor_clock_deduction':
        return <ManorClockDeductionGame onSuccess={handleSuccess} />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
    >
      <div
        className={`relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border-2 ${meta.accentBorder} bg-gradient-to-b ${meta.accentGlow} text-slate-100 shadow-2xl`}
      >
        {/* Decorative Brass Corner Rivets */}
        <span className="pointer-events-none absolute top-2.5 left-2.5 w-2 h-2 rounded-full bg-amber-400/50" />
        <span className="pointer-events-none absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-amber-400/50" />
        <span className="pointer-events-none absolute bottom-2.5 left-2.5 w-2 h-2 rounded-full bg-amber-400/50" />
        <span className="pointer-events-none absolute bottom-2.5 right-2.5 w-2 h-2 rounded-full bg-amber-400/50" />

        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-amber-500/20 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${meta.accentBadge}`}>
                {meta.chapterTag}
              </span>
              <span className="text-[11px] text-amber-300/75 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                实感互动机关
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-amber-50 mt-1 tracking-wide">{meta.title}</h3>
            <p className="text-xs text-slate-300/85 mt-0.5 leading-relaxed">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            aria-label="关闭机关"
            className="shrink-0 w-8 h-8 rounded-xl bg-slate-900/70 hover:bg-slate-800 border border-amber-500/30 text-amber-200 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Stage Body */}
        <div className="px-4 sm:px-6 py-4">{renderGame()}</div>

        {/* Footer with gentle tip & delayed accessibility assist */}
        <div className="px-5 py-2.5 border-t border-amber-500/15 bg-black/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => setShowTip((v) => !v)}
            className="text-amber-300/85 hover:text-amber-200 flex items-center gap-1"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            {showTip ? meta.helperTip : '操作提示'}
          </button>
          <div className="flex items-center gap-2">
            {showAssist && !completedBanner && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  handleSuccess();
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 transition-colors"
              >
                ✦ 自动辅助校准
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 rounded-lg bg-slate-900/60 hover:bg-slate-800 border border-slate-700/70 text-slate-300"
            >
              暂离
            </button>
          </div>
        </div>

        {/* Celebratory Completion Stamp Overlay */}
        {completedBanner && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/75 backdrop-blur-[2px] rounded-2xl animate-fadeIn">
            <div className="px-7 py-5 rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-amber-900/90 to-slate-950/95 text-center shadow-2xl">
              <CheckCircle2 className="w-11 h-11 text-emerald-300 mx-auto mb-2" />
              <div className="text-lg font-extrabold text-amber-100 tracking-wider">机关校准完成！</div>
              <div className="text-xs text-amber-200/85 mt-1">正在推进剧情线索……</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MysteryMinigameModal;
