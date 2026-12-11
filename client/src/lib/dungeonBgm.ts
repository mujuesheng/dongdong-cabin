import type { BiomeBackdropStyle } from './dungeonBiomes';
import {
  BIOME_BGM_CATALOG,
  MOOD_LABELS,
  type BgmMood,
  type DrumStyle,
  type SynthTimbre,
} from './dungeonBgmTracks';
import {
  formatDurationMMSS,
  getArrangedSong,
  getSectionAtStep,
  type ArrangedSong,
  type SongSectionSpec,
} from './dungeonBgmArranger';

// ============================================================================
// Hybrid Studio-Grade Dungeon BGM Engine:
// 1. Automatically streams real Suno / ACE-Step 1.5 .mp3/.ogg/.wav tracks placed
//    in `client/public/bgm/<biome>_<mood>.mp3` via `/api/bgm/list` with 0.8s crossfade!
// 2. Seamlessly synthesizes ALL 120 full-length (~2:00-2:30) multi-section songs
//    using 25 physically-modeled acoustic & electronic instruments (Grand Piano,
//    Bamboo Flute w/ breath+vibrato, Parisian Musette Accordion, Pipa w/ tremolo,
//    Guzheng w/ pentatonic glissando, Shamisen, Bowed Violin & Cello, Harp,
//    Celesta, Marimba, Jazz Saxophone, Rhodes, Oud, Pipe Organ, Brass Horn,
//    Steel Drum, Kalimba, Banjo, Gliding Theremin, Synthwave, Acid303, NES Pulse,
//    Steam Calliope) inspired by Terraria, Dead Cells & Soul Knight!
// ============================================================================

export interface ActiveBgmStatus {
  biome: BiomeBackdropStyle | null;
  mood: BgmMood;
  moodLabel: string;
  title: string;
  instrumentLabel: string;
  bpm: number;
  durationSec: number;
  durationText: string;
  sectionLabel: string;
  usingCustomAudio: boolean;
  muted: boolean;
  volume: number;
  playing: boolean;
}

interface BgmDeck {
  gain: GainNode;
  filter: BiquadFilterNode;
  echoSend: GainNode;
  timer: number | null;
  song: ArrangedSong | null;
  step: number;
  lastSectionRole: string;
  lastThereminFreq: number;
  nextNoteTime: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function scaleDegreeToMidi(
  rootMidi: number,
  scale: readonly number[],
  degree: number,
  transposeSemi = 0
): number {
  const len = scale.length;
  const oct = Math.floor(degree / len);
  const idx = ((degree % len) + len) % len;
  return rootMidi + transposeSemi + oct * 12 + scale[idx];
}

class DungeonBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private decks: [BgmDeck, BgmDeck] | null = null;
  private activeDeckIdx: 0 | 1 = 0;

  // Optional Real Audio (Suno / ACE-Step 1.5) Auto-Loader & Dual Crossfade Players
  private customTrackMap: Record<string, string> = {};
  private customAudioCurrent: HTMLAudioElement | null = null;
  private customFadeMap = new Map<HTMLAudioElement, number>();
  private usingCustomAudio = false;

  private currentBiome: BiomeBackdropStyle | null = null;
  private currentMood: BgmMood = 'explore';
  private currentSectionLabel = '前奏序章';
  private desiredBiome: BiomeBackdropStyle | null = null;
  private desiredMood: BgmMood = 'explore';
  private muted = false;
  private volume = 0.36;
  private isRunning = false;
  private listeners = new Set<(info: ActiveBgmStatus) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedMute = window.localStorage.getItem('dongdong_dungeon_bgm_muted');
        if (savedMute === '1') this.muted = true;
        const savedVol = Number(window.localStorage.getItem('dongdong_dungeon_bgm_vol'));
        if (Number.isFinite(savedVol) && savedVol >= 0.05 && savedVol <= 1) {
          this.volume = savedVol;
        }
      } catch {
        // Ignore restricted storage
      }
      // Auto-discover any Suno / ACE-Step 1.5 audio files dropped in client/public/bgm/ (local server mode only)
      if (import.meta.env.VITE_STATIC_MODE !== 'true') {
        fetch('/api/bgm/list')
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && data.tracks && typeof data.tracks === 'object') {
              this.customTrackMap = data.tracks as Record<string, string>;
              if (this.desiredBiome && this.isRunning) {
                const key = `${this.desiredBiome}_${this.desiredMood}`;
                if (this.customTrackMap[key] && !this.usingCustomAudio) {
                  const b = this.desiredBiome;
                  const m = this.desiredMood;
                  this.currentBiome = null;
                  this.setTrack(b, m);
                }
              }
            }
          })
          .catch(() => {});
      }
    }
  }

  public subscribe(fn: (info: ActiveBgmStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this.getStatus());
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const info = this.getStatus();
    for (const fn of this.listeners) fn(info);
  }

  public getStatus(): ActiveBgmStatus {
    const track =
      this.currentBiome && BIOME_BGM_CATALOG[this.currentBiome]
        ? BIOME_BGM_CATALOG[this.currentBiome][this.currentMood]
        : null;
    const song = track ? getArrangedSong(track) : null;
    const durationSec = song?.durationSec ?? 130;
    return {
      biome: this.currentBiome,
      mood: this.currentMood,
      moodLabel: MOOD_LABELS[this.currentMood],
      title: track?.title ?? '等待进入地牢',
      instrumentLabel: track?.instrumentLabel ?? '25乐器合奏',
      bpm: track?.bpm ?? 100,
      durationSec,
      durationText: formatDurationMMSS(durationSec),
      sectionLabel: this.usingCustomAudio ? '真实音频原声' : this.currentSectionLabel,
      usingCustomAudio: this.usingCustomAudio,
      muted: this.muted,
      volume: this.volume,
      playing: this.isRunning && !this.muted,
    };
  }

  private ensureAudio(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0.0001 : this.volume;

      // Lush Warm Hall Echo Bus (gives flute/piano/guzheng/harp/violin true acoustic depth!)
      this.echoDelay = this.ctx.createDelay(1.0);
      this.echoDelay.delayTime.value = 0.34;
      const echoFilter = this.ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 2100;
      this.echoFeedback = this.ctx.createGain();
      this.echoFeedback.gain.value = 0.3;
      this.echoWet = this.ctx.createGain();
      this.echoWet.gain.value = 0.28;

      this.echoDelay.connect(echoFilter);
      echoFilter.connect(this.echoFeedback);
      this.echoFeedback.connect(this.echoDelay);
      echoFilter.connect(this.echoWet);
      this.echoWet.connect(this.masterGain);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      const createDeck = (): BgmDeck => {
        const gain = this.ctx!.createGain();
        gain.gain.value = 0.0001;
        const filter = this.ctx!.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 3400;
        filter.Q.value = 0.6;
        const echoSend = this.ctx!.createGain();
        echoSend.gain.value = 0.55;

        filter.connect(gain);
        gain.connect(this.masterGain!);
        gain.connect(echoSend);
        echoSend.connect(this.echoDelay!);

        return {
          gain,
          filter,
          echoSend,
          timer: null,
          song: null,
          step: 0,
          lastSectionRole: '',
          lastThereminFreq: 0,
          nextNoteTime: 0,
        };
      };

      this.decks = [createDeck(), createDeck()];

      // 1-second noise buffer for breathy bamboo flute, shamisen slap, snares & cymbals
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < sr; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  public unlock(): void {
    if (!this.ensureAudio()) return;
    if (this.customAudioCurrent && !this.muted && this.customAudioCurrent.paused) {
      this.customAudioCurrent.play().catch(() => {});
    }
    if (
      this.desiredBiome &&
      (!this.isRunning ||
        this.currentBiome !== this.desiredBiome ||
        this.currentMood !== this.desiredMood)
    ) {
      this.setTrack(this.desiredBiome, this.desiredMood);
    }
  }

  private rampParamSmooth(param: AudioParam, now: number, target: number, durationSec: number): void {
    const safeDur = Math.max(0.02, durationSec);
    if (typeof param.cancelAndHoldAtTime === 'function') {
      try {
        param.cancelAndHoldAtTime(now);
      } catch {
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
      }
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
    param.linearRampToValueAtTime(target, now + safeDur);
  }

  private fadeHtmlAudio(audio: HTMLAudioElement, targetVol: number, durationMs: number, stopAtZero = false): void {
    const existing = this.customFadeMap.get(audio);
    if (existing !== undefined) {
      window.clearInterval(existing);
      this.customFadeMap.delete(audio);
    }
    const clampedTarget = Math.max(0, Math.min(1, targetVol));
    if (durationMs <= 16) {
      audio.volume = clampedTarget;
      if (stopAtZero && clampedTarget <= 0.001) {
        audio.pause();
        audio.currentTime = 0;
      }
      return;
    }
    const startVol = audio.volume;
    const steps = 16;
    const stepMs = Math.max(16, Math.round(durationMs / steps));
    let cur = 0;
    const id = window.setInterval(() => {
      cur += 1;
      const frac = Math.min(1, cur / steps);
      audio.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * frac));
      if (frac >= 1) {
        window.clearInterval(id);
        this.customFadeMap.delete(audio);
        if (stopAtZero && clampedTarget <= 0.001) {
          audio.pause();
          audio.currentTime = 0;
        }
      }
    }, stepMs);
    this.customFadeMap.set(audio, id);
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      window.localStorage.setItem('dongdong_dungeon_bgm_muted', mute ? '1' : '0');
    } catch {
      // ignore
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.rampParamSmooth(this.masterGain.gain, now, mute ? 0 : this.volume, 0.16);
    }
    if (this.customAudioCurrent) {
      this.fadeHtmlAudio(this.customAudioCurrent, mute ? 0 : this.volume, 160, false);
    }
    if (!mute && this.desiredBiome && !this.isRunning) {
      this.setTrack(this.desiredBiome, this.desiredMood);
    }
    this.emit();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return !this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0.05, Math.min(1, vol));
    try {
      window.localStorage.setItem('dongdong_dungeon_bgm_vol', String(this.volume));
    } catch {
      // ignore
    }
    if (this.ctx && this.masterGain && !this.muted) {
      const now = this.ctx.currentTime;
      this.rampParamSmooth(this.masterGain.gain, now, this.volume, 0.1);
    }
    if (this.customAudioCurrent && !this.muted) {
      this.customAudioCurrent.volume = this.volume;
    }
    this.emit();
  }

  public setTrack(biome: BiomeBackdropStyle, mood: BgmMood, crossfadeSec = 0.78): void {
    this.desiredBiome = biome;
    this.desiredMood = mood;

    const nextTrack = BIOME_BGM_CATALOG[biome]?.[mood];
    if (!nextTrack) return;
    const nextSong = getArrangedSong(nextTrack);

    if (this.isRunning && this.currentBiome === biome && this.currentMood === mood) {
      return;
    }

    // 1) Check if a real Suno / ACE-Step 1.5 audio file exists in client/public/bgm/!
    const exactUrl = this.customTrackMap[`${biome}_${mood}`];
    if (exactUrl && typeof Audio !== 'undefined') {
      this.stopSynthDecks(crossfadeSec);
      const prevAudio = this.customAudioCurrent;
      if (prevAudio) {
        this.fadeHtmlAudio(prevAudio, 0, Math.round(crossfadeSec * 1000), true);
      }
      const nextAudio = new Audio(exactUrl);
      nextAudio.loop = true;
      nextAudio.volume = 0;
      nextAudio.play().catch(() => {});
      this.fadeHtmlAudio(nextAudio, this.muted ? 0 : this.volume, Math.round(crossfadeSec * 1000), false);
      this.customAudioCurrent = nextAudio;
      this.usingCustomAudio = true;
      this.currentBiome = biome;
      this.currentMood = mood;
      this.currentSectionLabel = '真实音频原声';
      this.isRunning = true;
      this.emit();
      return;
    }

    // Fade out any previously playing custom MP3 if switching to synth track
    if (this.customAudioCurrent) {
      this.fadeHtmlAudio(this.customAudioCurrent, 0, Math.round(crossfadeSec * 1000), true);
      this.customAudioCurrent = null;
    }
    this.usingCustomAudio = false;

    if (!this.ensureAudio() || !this.ctx || !this.decks) {
      this.currentBiome = biome;
      this.currentMood = mood;
      this.currentSectionLabel = nextSong.sections[0]?.label ?? '前奏序章';
      this.emit();
      return;
    }

    const sameBiome = this.isRunning && this.currentBiome === biome;
    const oldDeck = this.decks[this.activeDeckIdx];
    const nextIdx: 0 | 1 = this.activeDeckIdx === 0 ? 1 : 0;
    const newDeck = this.decks[nextIdx];
    const now = this.ctx.currentTime;

    if (oldDeck.timer !== null) {
      window.clearInterval(oldDeck.timer);
      oldDeck.timer = null;
    }
    oldDeck.song = null;
    this.rampParamSmooth(oldDeck.gain.gain, now, 0, crossfadeSec);

    if (this.echoDelay) {
      const dotted8th = Math.min(0.62, Math.max(0.18, (60 / nextTrack.bpm) * 0.75));
      this.echoDelay.delayTime.setTargetAtTime(dotted8th, now, 0.25);
    }

    if (newDeck.timer !== null) {
      window.clearInterval(newDeck.timer);
      newDeck.timer = null;
    }
    newDeck.song = nextSong;
    newDeck.step =
      sameBiome && mood === 'combat'
        ? (4 * 16 + (oldDeck.step % 16)) % nextSong.totalSteps
        : 0;
    newDeck.lastSectionRole = '';
    newDeck.lastThereminFreq = 0;
    newDeck.nextNoteTime = now + 0.05;

    const initSec = getSectionAtStep(nextSong, newDeck.step);
    newDeck.filter.frequency.setValueAtTime(
      Math.max(950, Math.min(6800, nextTrack.filterCutoff * initSec.brightness)),
      now
    );

    this.rampParamSmooth(newDeck.gain.gain, now, 1.0, crossfadeSec);

    const scheduleDeck = () => {
      if (!this.ctx || !newDeck.song) return;
      if (this.ctx.state !== 'running') return;
      const song = newDeck.song;
      const cur = this.ctx.currentTime;
      // Guard against tab-sleep / suspended-context catch-up oscillator bursts
      if (newDeck.nextNoteTime < cur - 0.18) {
        newDeck.nextNoteTime = cur + 0.04;
      }
      const lookahead = 0.14;
      while (newDeck.nextNoteTime < cur + lookahead) {
        const sec = getSectionAtStep(song, newDeck.step);
        if (sec.role !== newDeck.lastSectionRole) {
          newDeck.lastSectionRole = sec.role;
          const targetCutoff = Math.max(
            950,
            Math.min(6800, song.track.filterCutoff * sec.brightness)
          );
          newDeck.filter.frequency.setTargetAtTime(targetCutoff, newDeck.nextNoteTime, 0.35);
          if (this.decks && this.decks[this.activeDeckIdx] === newDeck) {
            this.currentSectionLabel = sec.label;
            this.emit();
          }
        }
        this.scheduleArrangedStep(newDeck, song, sec, newDeck.step, newDeck.nextNoteTime);
        const stepDur = 60 / song.track.bpm / 4;
        const swingOff =
          newDeck.step % 2 === 0 ? stepDur * song.track.swing : -stepDur * song.track.swing;
        newDeck.nextNoteTime += Math.max(0.04, stepDur + swingOff);
        newDeck.step = (newDeck.step + 1) % song.totalSteps;
      }
    };

    scheduleDeck();
    newDeck.timer = window.setInterval(scheduleDeck, 45);

    this.activeDeckIdx = nextIdx;
    this.currentBiome = biome;
    this.currentMood = mood;
    this.currentSectionLabel = initSec.label;
    this.isRunning = true;
    this.emit();
  }

  private stopSynthDecks(fadeSec: number): void {
    if (!this.ctx || !this.decks) return;
    const now = this.ctx.currentTime;
    for (const deck of this.decks) {
      if (deck.timer !== null) {
        window.clearInterval(deck.timer);
        deck.timer = null;
      }
      deck.song = null;
      this.rampParamSmooth(deck.gain.gain, now, 0, fadeSec);
    }
  }

  public stop(fadeSec = 0.4): void {
    this.isRunning = false;
    this.desiredBiome = null;
    this.usingCustomAudio = false;
    this.stopSynthDecks(fadeSec);

    // Stop any previously fading custom HTMLAudio elements cleanly before fading the current one
    const currentAudio = this.customAudioCurrent;
    this.customAudioCurrent = null;
    for (const [audio, timerId] of this.customFadeMap.entries()) {
      window.clearInterval(timerId);
      if (audio !== currentAudio) {
        audio.pause();
        audio.currentTime = 0;
      }
    }
    this.customFadeMap.clear();
    if (currentAudio) {
      this.fadeHtmlAudio(currentAudio, 0, Math.round(Math.max(0, fadeSec) * 1000), true);
    }
    this.emit();
  }

  // ==========================================================================
  // Multi-Layer Arranged Song Step Scheduler
  // ==========================================================================
  private scheduleArrangedStep(
    deck: BgmDeck,
    song: ArrangedSong,
    sec: SongSectionSpec,
    stepIdx: number,
    time: number
  ): void {
    const track = song.track;
    const st = song.steps[stepIdx];
    const stepDur = 60 / track.bpm / 4;
    const tr = sec.transposeSemi;

    // 0. Pentatonic Guzheng / Harp Glissando Sweep on new section downbeats!
    if (st.glissChordRoot !== null) {
      const glissTimbre: SynthTimbre =
        track.genre === 'imperialGuofeng'
          ? 'guzheng'
          : track.genre === 'sakuraWagakki'
          ? 'kotoShamisen'
          : 'harp';
      for (let g = 0; g < 6; g++) {
        const gm = scaleDegreeToMidi(track.rootMidi, track.scale, st.glissChordRoot + g * 2, tr);
        this.playVoice(deck, glissTimbre, midiToFreq(gm), time + g * 0.042, 0.55, 0.085 * sec.energy);
      }
    }

    // 1. Expressive Lead Instrument
    if (st.leadDeg !== null) {
      const midi =
        scaleDegreeToMidi(track.rootMidi + 12, track.scale, st.leadDeg, tr) + st.leadOctShift;
      const timbre = sec.useAltTimbre ? song.altLeadTimbre : track.leadTimbre;
      const dur = Math.max(stepDur * 1.15, stepDur * st.leadDurSteps * 0.94);
      this.playVoice(deck, timbre, midiToFreq(midi), time, dur, 0.17 * st.leadVel);
    }

    // 2. Harmonizing Counter-Melody Voice
    if (st.counterDeg !== null) {
      const midi = scaleDegreeToMidi(track.rootMidi + 12, track.scale, st.counterDeg, tr);
      const dur = stepDur * st.counterDurSteps * 0.9;
      this.playVoice(deck, track.arpTimbre, midiToFreq(midi), time, dur, 0.09 * sec.energy);
    }

    // 3. Genre-Specific Arpeggio / Comping
    if (st.arpDeg !== null) {
      const midi = scaleDegreeToMidi(track.rootMidi, track.scale, st.arpDeg, tr);
      const arpBase = track.mood === 'treasure' ? 0.12 : track.mood === 'explore' ? 0.09 : 0.08;
      this.playVoice(deck, track.arpTimbre, midiToFreq(midi), time, stepDur * 1.85, arpBase * sec.energy);
    }

    // 4. Genre-Specific Bassline (Cello / Piano / Walking / Pumping Synth)
    if (st.bassDeg !== null) {
      const midi = scaleDegreeToMidi(track.rootMidi - 12, track.scale, st.bassDeg, tr);
      const bassBase = track.mood === 'boss' || track.mood === 'combat' ? 0.2 : 0.15;
      this.playVoice(deck, track.bassTimbre, midiToFreq(midi), time, stepDur * 1.85, bassBase * sec.energy);
    }

    // 5. Lush 3-Note Ambient Chord Pad
    if (st.chordPadDegs) {
      const padVol =
        (track.mood === 'explore' || track.mood === 'treasure' ? 0.044 : 0.032) * sec.energy;
      for (const cd of st.chordPadDegs) {
        const midi = scaleDegreeToMidi(track.rootMidi, track.scale, cd, tr);
        this.playVoice(deck, 'glassPad', midiToFreq(midi), time, stepDur * 15.2, padVol);
      }
    }

    // 6. Dynamic Drums + Fills + Section Crash
    if (st.drumFillHit !== 'none') {
      this.playDrumFillHit(deck, st.drumFillHit, time, sec.energy);
    }
    if (track.drumStyle !== 'none' && sec.drumMode !== 'off') {
      this.playDrumStep(deck, track.drumStyle, stepIdx % 16, time, track.mood, sec.drumMode);
    }
  }

  // ==========================================================================
  // 25 Distinct Physically-Modeled Acoustic & Electronic Instrument Synthesizers!
  // ==========================================================================
  private addBreathNoise(
    dest: AudioNode,
    time: number,
    dur: number,
    centerHz: number,
    q: number,
    vol: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(centerHz, time);
    bp.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + Math.min(0.025, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0004, time + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private addVibrato(osc: OscillatorNode, time: number, dur: number, rateHz: number, depthHz: number, delaySec = 0.08): void {
    if (!this.ctx || dur < delaySec + 0.06) return;
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.setValueAtTime(rateHz, time);
    lfoGain.gain.setValueAtTime(0.001, time);
    lfoGain.gain.linearRampToValueAtTime(depthHz, time + Math.min(delaySec + 0.14, dur * 0.7));
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start(time);
    lfo.stop(time + dur + 0.03);
  }

  private playVoice(
    deck: BgmDeck,
    timbre: SynthTimbre,
    freq: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    // 1. GRAND PIANO — Warm hammer strike + decaying bright harmonics (Library, Crystal, School, Astral)
    if (timbre === 'grandPiano') {
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(5400, freq * 8), time);
      lp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.9), time + Math.min(0.9, dur));
      lp.connect(g);
      g.connect(deck.filter);

      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'triangle';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq, time);
      o2.frequency.setValueAtTime(freq * 2.001, time);
      const o2g = ctx.createGain();
      o2g.gain.setValueAtTime(0.24, time);
      o2g.gain.exponentialRampToValueAtTime(0.02, time + Math.min(0.35, dur));
      o1.connect(lp);
      o2.connect(o2g);
      o2g.connect(lp);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 1.05, time + 0.006);
      g.gain.exponentialRampToValueAtTime(vol * 0.38, time + Math.min(0.22, dur * 0.5));
      g.gain.exponentialRampToValueAtTime(0.0004, time + dur * 1.15);
      o1.start(time);
      o2.start(time);
      o1.stop(time + dur * 1.18);
      o2.stop(time + dur * 1.18);
      this.addBreathNoise(deck.filter, time, 0.018, 2200, 1.4, vol * 0.14);
      return;
    }

    // 2. BAMBOO FLUTE / DIZI — Pure woody air column + breath noise + expressive vibrato!
    if (timbre === 'bambooFlute') {
      const g = ctx.createGain();
      g.connect(deck.filter);
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq * 0.985, time);
      o1.frequency.exponentialRampToValueAtTime(freq, time + 0.045);
      o2.frequency.setValueAtTime(freq * 2, time);
      const o2g = ctx.createGain();
      o2g.gain.value = 0.14;
      o1.connect(g);
      o2.connect(o2g);
      o2g.connect(g);
      this.addVibrato(o1, time, dur, 5.4, freq * 0.014, 0.1);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 0.95, time + Math.min(0.065, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0004, time + dur);
      o1.start(time);
      o2.start(time);
      o1.stop(time + dur + 0.02);
      o2.stop(time + dur + 0.02);
      this.addBreathNoise(deck.filter, time, Math.min(0.14, dur * 0.6), Math.min(3600, freq * 2.4), 3.2, vol * 0.16);
      return;
    }

    // 3. PARISIAN MUSETTE ACCORDION — Triple detuned reeds through warm nasal formant!
    if (timbre === 'accordion' || timbre === 'steamCalliope') {
      const isSteam = timbre === 'steamCalliope';
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isSteam ? 1450 : 1120, time);
      bp.Q.value = isSteam ? 1.8 : 1.15;
      const g = ctx.createGain();
      bp.connect(g);
      g.connect(deck.filter);
      const detunes = isSteam ? [1.0, 1.009, 2.002] : [1.0, 1.006, 0.994];
      for (const ratio of detunes) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(freq * ratio, time);
        o.connect(bp);
        o.start(time);
        o.stop(time + dur + 0.02);
      }
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 0.62, time + Math.min(0.035, dur * 0.25));
      g.gain.setValueAtTime(vol * 0.56, time + Math.max(0.04, dur * 0.75));
      g.gain.exponentialRampToValueAtTime(0.0004, time + dur);
      if (isSteam) this.addBreathNoise(deck.filter, time, Math.min(0.1, dur), 2800, 2.5, vol * 0.12);
      return;
    }

    // 4. PIPA (琵琶) — Sharp fingernail pluck + woody body resonance + rapid tremolo ("轮指")!
    if (timbre === 'pipa') {
      const body = ctx.createBiquadFilter();
      body.type = 'bandpass';
      body.frequency.setValueAtTime(Math.min(3200, Math.max(950, freq * 2.2)), time);
      body.Q.value = 1.6;
      const g = ctx.createGain();
      body.connect(g);
      g.connect(deck.filter);

      const plucks = dur > 0.3 ? 3 : 1;
      for (let p = 0; p < plucks; p++) {
        const pt = time + p * 0.085;
        const pd = p === plucks - 1 ? Math.max(0.14, dur - p * 0.085) : 0.08;
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(freq * (p === 0 ? 1.008 : 1.0), pt);
        o.frequency.exponentialRampToValueAtTime(freq, pt + 0.025);
        const pg = ctx.createGain();
        pg.gain.setValueAtTime(0.0001, pt);
        pg.gain.linearRampToValueAtTime(vol * (p === 0 ? 0.92 : 0.65), pt + 0.004);
        pg.gain.exponentialRampToValueAtTime(0.0005, pt + pd);
        o.connect(pg);
        pg.connect(body);
        o.start(pt);
        o.stop(pt + pd + 0.02);
      }
      g.gain.value = 1;
      this.addBreathNoise(deck.filter, time, 0.014, 3400, 2.0, vol * 0.18);
      return;
    }

    // 5. GUZHENG (古筝) — Shimmering silk-string pluck + characteristic graceful pitch-bend!
    if (timbre === 'guzheng' || timbre === 'harp') {
      const isGuzheng = timbre === 'guzheng';
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(5800, freq * 7.5), time);
      lp.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 2.0), time + Math.min(0.6, dur * 1.2));
      lp.connect(g);
      g.connect(deck.filter);

      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'triangle';
      o2.type = isGuzheng ? 'sawtooth' : 'sine';
      if (isGuzheng) {
        o1.frequency.setValueAtTime(freq * 0.975, time);
        o1.frequency.exponentialRampToValueAtTime(freq, time + 0.045);
      } else {
        o1.frequency.setValueAtTime(freq, time);
      }
      o2.frequency.setValueAtTime(freq * 2, time);
      const o2g = ctx.createGain();
      o2g.gain.setValueAtTime(isGuzheng ? 0.28 : 0.35, time);
      o2g.gain.exponentialRampToValueAtTime(0.01, time + Math.min(0.28, dur));
      o1.connect(lp);
      o2.connect(o2g);
      o2g.connect(lp);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 1.0, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0004, time + Math.max(0.25, dur * 1.3));
      o1.start(time);
      o2.start(time);
      o1.stop(time + Math.max(0.28, dur * 1.35));
      o2.stop(time + Math.max(0.28, dur * 1.35));
      return;
    }

    // 6. BOWED VIOLIN & CELLO (Dead Cells / Gothic Castlevania warmth!)
    if (timbre === 'violin' || timbre === 'cello') {
      const isCello = timbre === 'cello';
      const f1 = ctx.createBiquadFilter();
      f1.type = 'peaking';
      f1.frequency.value = isCello ? 320 : 620;
      f1.gain.value = 5;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = isCello ? 1250 : 2850;
      const g = ctx.createGain();
      f1.connect(lp);
      lp.connect(g);
      g.connect(deck.filter);

      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq, time);
      o2.frequency.setValueAtTime(freq * 1.0035, time);
      o1.connect(f1);
      o2.connect(f1);
      this.addVibrato(o1, time, dur, isCello ? 4.8 : 5.8, freq * 0.012, 0.12);

      const atk = Math.min(isCello ? 0.09 : 0.075, dur * 0.35);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 0.52, time + atk);
      g.gain.exponentialRampToValueAtTime(0.0004, time + dur * 1.08);
      o1.start(time);
      o2.start(time);
      o1.stop(time + dur * 1.12);
      o2.stop(time + dur * 1.12);
      return;
    }

    // 7. SAXOPHONE — Jazzy upward pitch scoop + warm reed formant + subtle breath!
    if (timbre === 'saxophone') {
      const reed = ctx.createBiquadFilter();
      reed.type = 'bandpass';
      reed.frequency.setValueAtTime(Math.min(2200, freq * 2.1), time);
      reed.Q.value = 1.4;
      const g = ctx.createGain();
      reed.connect(g);
      g.connect(deck.filter);

      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq * 0.94, time);
      o.frequency.exponentialRampToValueAtTime(freq, time + 0.055);
      o.connect(reed);
      this.addVibrato(o, time, dur, 5.2, freq * 0.015, 0.14);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 0.88, time + Math.min(0.05, dur * 0.28));
      g.gain.exponentialRampToValueAtTime(0.0004, time + dur);
      o.start(time);
      o.stop(time + dur + 0.02);
      this.addBreathNoise(deck.filter, time, Math.min(0.09, dur), 1900, 2.2, vol * 0.1);
      return;
    }

    // 8. PIPE ORGAN — Cathedral 4-rank drawbars (0.5x + 1x + 2x + 3x)!
    if (timbre === 'pipeOrgan') {
      const g = ctx.createGain();
      g.connect(deck.filter);
      const ranks: readonly [number, OscillatorType, number][] = [
        [0.5, 'sine', 0.4],
        [1.0, 'triangle', 0.7],
        [2.0, 'sine', 0.35],
        [3.0, 'sine', 0.16],
      ];
      for (const [r, t, w] of ranks) {
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.type = t;
        o.frequency.setValueAtTime(freq * r, time);
        og.gain.value = w;
        o.connect(og);
        og.connect(g);
        o.start(time);
        o.stop(time + dur + 0.03);
      }
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 0.75, time + 0.025);
      g.gain.setValueAtTime(vol * 0.72, time + Math.max(0.03, dur * 0.82));
      g.gain.exponentialRampToValueAtTime(0.0004, time + dur);
      return;
    }

    // 9. THEREMIN — Continuous sci-fi pitch glide + wide alien vibrato!
    if (timbre === 'theremin') {
      const g = ctx.createGain();
      g.connect(deck.filter);
      const o = ctx.createOscillator();
      o.type = 'sine';
      const prevF = deck.lastThereminFreq > 80 ? deck.lastThereminFreq : freq * 0.9;
      o.frequency.setValueAtTime(prevF, time);
      o.frequency.exponentialRampToValueAtTime(freq, time + Math.min(0.09, dur * 0.35));
      deck.lastThereminFreq = freq;
      this.addVibrato(o, time, dur, 6.6, freq * 0.026, 0.05);
      o.connect(g);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol * 0.85, time + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0004, time + dur * 1.1);
      o.start(time);
      o.stop(time + dur * 1.15);
      return;
    }

    // 10. REMAINING SPECIALIZED TIMBRES (Celesta, Marimba, SteelDrum, Kalimba, Banjo, Oud, Shamisen, Rhodes, Brass, Synthwave, Acid303, NES Pulse, GlassPad)
    const lp = ctx.createBiquadFilter();
    lp.type = timbre === 'banjo' || timbre === 'oud' ? 'bandpass' : 'lowpass';
    const g = ctx.createGain();
    lp.connect(g);
    g.connect(deck.filter);

    const osc = ctx.createOscillator();
    let osc2: OscillatorNode | null = null;
    let attack = 0.008;
    let peak = vol;

    switch (timbre) {
      case 'kotoShamisen':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(freq * 1.003, time);
        lp.frequency.setValueAtTime(3400, time);
        lp.frequency.exponentialRampToValueAtTime(900, time + Math.min(0.2, dur));
        attack = 0.003;
        this.addBreathNoise(deck.filter, time, 0.015, 2400, 1.5, vol * 0.22);
        break;
      case 'celesta':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 2.756, time);
        lp.frequency.value = 6000;
        attack = 0.004;
        break;
      case 'marimba':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 4, time);
        lp.frequency.value = 2600;
        attack = 0.003;
        break;
      case 'steelDrum':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 2.008, time);
        lp.frequency.value = 4600;
        attack = 0.005;
        break;
      case 'kalimba':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 2.92, time);
        lp.frequency.value = 3400;
        attack = 0.003;
        break;
      case 'banjo':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq * 1.01, time);
        osc.frequency.exponentialRampToValueAtTime(freq, time + 0.02);
        lp.frequency.value = 1550;
        lp.Q.value = 1.9;
        attack = 0.003;
        peak = vol * 0.85;
        break;
      case 'oud':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 0.997, time);
        lp.frequency.value = 1280;
        lp.Q.value = 1.3;
        attack = 0.005;
        peak = vol * 0.82;
        break;
      case 'rhodes':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 3, time);
        lp.frequency.value = 3000;
        attack = 0.009;
        break;
      case 'brassHorn':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 0.5, time);
        lp.frequency.setValueAtTime(480, time);
        lp.frequency.exponentialRampToValueAtTime(2700, time + Math.min(0.11, dur * 0.45));
        attack = 0.036;
        peak = vol * 0.65;
        break;
      case 'synthwave':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(freq * 1.007, time);
        lp.frequency.setValueAtTime(3400, time);
        lp.frequency.exponentialRampToValueAtTime(1100, time + dur);
        attack = 0.012;
        peak = vol * 0.58;
        break;
      case 'acid303':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        lp.Q.value = 4.2;
        lp.frequency.setValueAtTime(Math.min(4200, freq * 8), time);
        lp.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.4), time + Math.min(0.16, dur));
        attack = 0.004;
        peak = vol * 0.52;
        break;
      case 'nesPulse':
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, time);
        lp.frequency.value = 4200;
        attack = 0.004;
        peak = vol * 0.52;
        break;
      case 'glassPad':
      default:
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, time);
        osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 1.004, time);
        lp.frequency.value = 1850;
        attack = 0.18;
        peak = vol * 0.8;
        break;
    }

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + Math.min(attack, dur * 0.35));
    g.gain.exponentialRampToValueAtTime(0.0004, time + dur);

    osc.connect(lp);
    osc.start(time);
    osc.stop(time + dur + 0.02);

    if (osc2) {
      const subGain = ctx.createGain();
      const quickDecay = timbre === 'celesta' || timbre === 'marimba' || timbre === 'kalimba' || timbre === 'rhodes' || timbre === 'kotoShamisen';
      subGain.gain.setValueAtTime(quickDecay ? 0.24 : 0.3, time);
      if (quickDecay) {
        subGain.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.09, dur * 0.45));
      }
      osc2.connect(subGain);
      subGain.connect(lp);
      osc2.start(time);
      osc2.stop(time + dur + 0.02);
    }
  }

  private playDrumFillHit(
    deck: BgmDeck,
    hit: 'tomHigh' | 'tomMid' | 'tomLow' | 'snareRoll' | 'crash',
    time: number,
    energy: number
  ): void {
    if (hit === 'crash') {
      this.triggerHat(deck, time, 0.095 * energy, 0.42);
    } else if (hit === 'snareRoll') {
      this.triggerSnare(deck, time, 0.125 * energy);
    } else if (hit === 'tomHigh') {
      this.triggerKick(deck, time, 0.18 * energy, 210, 115);
    } else if (hit === 'tomMid') {
      this.triggerKick(deck, time, 0.19 * energy, 165, 88);
    } else if (hit === 'tomLow') {
      this.triggerKick(deck, time, 0.21 * energy, 130, 62);
    }
  }

  private playDrumStep(
    deck: BgmDeck,
    style: DrumStyle,
    s: number,
    time: number,
    mood: BgmMood,
    mode: SongSectionSpec['drumMode']
  ): void {
    if (mode === 'light') {
      if (s === 0 || s === 8) this.triggerKick(deck, time, 0.13);
      if (s === 4 || s === 12) this.triggerHat(deck, time, 0.036, 0.03);
      return;
    }
    if (mode === 'half') {
      if (s === 0) this.triggerKick(deck, time, 0.17);
      if (s === 8) this.triggerSnare(deck, time, 0.095);
      return;
    }
    const intensity =
      (mood === 'boss' ? 1.12 : mood === 'combat' ? 0.96 : 0.64) *
      (mode === 'climax' ? 1.1 : 1.0);
    if (style === 'softPulse') {
      if (s === 0 || s === 8) this.triggerKick(deck, time, 0.14 * intensity);
      if (s === 4 || s === 12) this.triggerHat(deck, time, 0.04 * intensity, 0.035);
      return;
    }
    if (style === 'lofiSwing') {
      if (s === 0 || s === 10) this.triggerKick(deck, time, 0.18 * intensity);
      if (s === 4 || s === 12) this.triggerSnare(deck, time, 0.095 * intensity);
      if (s % 2 === 0) this.triggerHat(deck, time, 0.036 * intensity, 0.03);
      return;
    }
    if (style === 'march') {
      if (s === 0 || s === 8) this.triggerKick(deck, time, 0.21 * intensity);
      if (s === 4 || s === 12 || s === 14) this.triggerSnare(deck, time, 0.125 * intensity);
      if (s % 2 === 0) this.triggerHat(deck, time, 0.04 * intensity, 0.028);
      return;
    }
    if (style === 'breakbeat') {
      if (s === 0 || s === 6 || s === 10) this.triggerKick(deck, time, 0.23 * intensity);
      if (s === 4 || s === 12) this.triggerSnare(deck, time, 0.145 * intensity);
      if (s % 2 === 0 || s === 15) this.triggerHat(deck, time, 0.048 * intensity, 0.028);
      return;
    }
    if (style === 'taiko') {
      if (s === 0 || s === 3 || s === 8 || s === 11) this.triggerKick(deck, time, 0.23 * intensity, 118, 56);
      if (s === 4 || s === 12 || s === 14) this.triggerSnare(deck, time, 0.105 * intensity);
      if (s === 2 || s === 6 || s === 10) this.triggerHat(deck, time, 0.04 * intensity, 0.025);
      return;
    }
    if (style === 'industrial') {
      if (s === 0 || s === 4 || s === 8 || s === 12) this.triggerKick(deck, time, 0.24 * intensity);
      if (s === 4 || s === 12) this.triggerSnare(deck, time, 0.155 * intensity);
      if (s % 2 === 1) this.triggerHat(deck, time, 0.052 * intensity, 0.04);
      return;
    }
    if (style === 'doubleKick') {
      if (s === 0 || s === 2 || s === 6 || s === 8 || s === 10 || s === 14) {
        this.triggerKick(deck, time, 0.25 * intensity);
      }
      if (s === 4 || s === 12) this.triggerSnare(deck, time, 0.165 * intensity);
      if (s % 2 === 0) this.triggerHat(deck, time, 0.052 * intensity, 0.032);
    }
  }

  private triggerKick(
    deck: BgmDeck,
    time: number,
    vol: number,
    startHz = 138,
    endHz = 42
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + 0.11);
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0005, time + 0.14);
    osc.connect(g);
    g.connect(deck.gain);
    osc.start(time);
    osc.stop(time + 0.15);
  }

  private triggerSnare(deck: BgmDeck, time: number, vol: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, time);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0005, time + 0.11);
    src.connect(bp);
    bp.connect(g);
    g.connect(deck.gain);
    src.start(time);
    src.stop(time + 0.12);
  }

  private triggerHat(deck: BgmDeck, time: number, vol: number, dur: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(deck.gain);
    src.start(time);
    src.stop(time + dur + 0.01);
  }
}

export const dungeonBgmEngine = new DungeonBgmEngine();
