// Lightweight 8-bit / cozy chiptune Web Audio synthesizer + pixelfx & Earshot studio OGG SFX bridge
import { pixelfxAudio, type PixelFxSfxId } from './pixelfxAudio';
import { earshotAudio, type EarshotSfxId } from './earshotAudio';

const AUDIO_PREFS_KEY = 'dongdong_audio_prefs_v1';
const DEFAULT_SFX_VOLUME = 0.8;

function clampUnit(v: number): number {
  return Math.max(0, Math.min(1, v));
}

class PixelSoundEngine {
  private ctx: AudioContext | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private sfxVolume = DEFAULT_SFX_VOLUME;
  public bgmPlaying = false;

  constructor() {
    this.loadSfxVolume();
  }

  private loadSfxVolume(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { sfxVolume?: unknown };
      if (typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)) {
        this.sfxVolume = clampUnit(parsed.sfxVolume);
      }
    } catch {
      // Ignore restricted or malformed storage
    }
  }

  private saveSfxVolume(): void {
    if (typeof window === 'undefined') return;
    try {
      let existing: Record<string, unknown> = {};
      const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          existing = parsed as Record<string, unknown>;
        }
      }
      window.localStorage.setItem(
        AUDIO_PREFS_KEY,
        JSON.stringify({
          ...existing,
          sfxVolume: Number(this.sfxVolume.toFixed(3)),
        })
      );
    } catch {
      // Ignore restricted storage
    }
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setSfxVolume(v: number): void {
    if (!Number.isFinite(v)) return;
    this.sfxVolume = clampUnit(v);
    this.saveSfxVolume();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent<number>('dongdong:sfx-volume-changed', { detail: this.sfxVolume })
      );
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.07,
    delay = 0
  ) {
    if (this.sfxVolume <= 0.001) return;
    const scaledVolume = volume * this.sfxVolume;
    if (scaledVolume <= 0.0002) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const startGain = Math.max(0.00005, Math.min(0.0008, scaledVolume * 0.1));
    const endGain = Math.max(0.00005, Math.min(0.0006, scaledVolume * 0.05));

    gain.gain.setValueAtTime(startGain, now);
    gain.gain.linearRampToValueAtTime(scaledVolume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(endGain, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick() {
    if (earshotAudio.play('ui_click', 0.92)) return;
    this.playTone(587.33, 0.07, 'square', 0.035);
    this.playTone(880, 0.08, 'triangle', 0.04, 0.04);
  }

  public playDoorOpen() {
    if (earshotAudio.play('door_open', 0.95)) return;
    this.playTone(392.0, 0.11, 'triangle', 0.06, 0);
    this.playTone(523.25, 0.11, 'triangle', 0.06, 0.09);
    this.playTone(659.25, 0.16, 'triangle', 0.07, 0.18);
    this.playTone(783.99, 0.25, 'triangle', 0.07, 0.28);
  }

  public playCatMeow() {
    if (earshotAudio.play('pet_chirp', 0.88)) return;
    this.playTone(740, 0.09, 'triangle', 0.06, 0);
    this.playTone(987.77, 0.13, 'sine', 0.06, 0.07);
    this.playTone(830.61, 0.14, 'triangle', 0.05, 0.17);
  }

  public playLampSwitch(on: boolean) {
    if (earshotAudio.play(on ? 'lamp_on' : 'lamp_off', 0.9)) return;
    this.playTone(on ? 660 : 420, 0.06, 'square', 0.035);
  }

  public playSleepChime() {
    if (earshotAudio.play('sleep_chime', 0.92)) return;
    this.playTone(523.25, 0.28, 'sine', 0.05, 0);
    this.playTone(440.0, 0.28, 'sine', 0.05, 0.2);
    this.playTone(392.0, 0.45, 'sine', 0.05, 0.4);
  }

  /** Play any curated Earshot procedural studio OGG SFX directly with zero latency. */
  public playEarshotSfx(id: EarshotSfxId, volumeMultiplier = 1): boolean {
    if (this.sfxVolume <= 0.001) return false;
    return earshotAudio.play(id, volumeMultiplier);
  }

  public playTavernClink() {
    if (earshotAudio.play('tavern_clink', 0.95)) return;
    this.playHeal();
  }

  public playHearthWarm() {
    if (earshotAudio.play('hearth_warm', 0.92)) return;
    this.playHeal();
  }

  public playBountyStamp() {
    if (earshotAudio.play('bounty_stamp', 0.95)) return;
    this.playSecretUnlock();
  }

  public playMagicSparkle() {
    if (earshotAudio.play('magic_sparkle', 0.92)) return;
    this.playHeal();
  }

  public playBossRoar() {
    if (earshotAudio.play('boss_roar', 0.95)) return;
    this.playHurt();
  }

  public playBossDefeat() {
    if (earshotAudio.play('boss_defeat', 0.96)) return;
    this.playSecretUnlock();
  }

  public playCoinPickup() {
    if (earshotAudio.play('coin_jingle', 0.92)) return;
    this.playPixelSfx('coin_collect', 0.9);
  }

  public playChestOpen() {
    if (earshotAudio.play('chest_unlock', 0.95)) return;
    this.playPixelSfx('chest_open', 0.9);
  }

  public playLevelUp() {
    if (earshotAudio.play('level_up', 0.95)) return;
    this.playSecretUnlock();
  }

  public playPortalWarp() {
    if (earshotAudio.play('portal_warp', 0.95)) return;
    this.playDoorOpen();
  }

  public playShopBuy() {
    if (earshotAudio.play('shop_buy', 0.95)) return;
    this.playCoinPickup();
  }

  public playHealPotion() {
    if (earshotAudio.play('heal_potion', 0.95)) return;
    this.playHeal();
  }

  public playEnemyPop() {
    if (earshotAudio.play('enemy_pop', 0.9)) return;
    this.playHit();
  }

  public playTrapSpike() {
    if (earshotAudio.play('trap_spike', 0.92)) return;
    this.playHurt();
  }

  public playDodge() {
    if (earshotAudio.play('dodge_whoosh', 0.92)) return;
    this.playDash();
  }

  public playLowHpBeat() {
    earshotAudio.play('low_hp_beat', 0.85);
  }

  public playWaterSplash() {
    if (earshotAudio.play('water_splash', 0.95)) return;
    this.playJump();
  }

  public playFishCatch() {
    if (earshotAudio.play('fish_catch', 0.96)) return;
    this.playSecretUnlock();
  }

  public playCookSizzle() {
    if (earshotAudio.play('cook_sizzle', 0.94)) return;
    this.playHeal();
  }

  public playPlantWater() {
    if (earshotAudio.play('plant_water', 0.94)) return;
    this.playHeal();
  }

  public playPhotoShutter() {
    if (earshotAudio.play('photo_shutter', 0.96)) return;
    this.playLampSwitch(true);
  }

  public playGachaCrank() {
    if (earshotAudio.play('gacha_crank', 0.94)) return;
    this.playLampSwitch(true);
  }

  public playTrainWhistle() {
    if (earshotAudio.play('train_whistle', 0.94)) return;
    this.playDoorOpen();
  }

  public playBellChime() {
    if (earshotAudio.play('bell_chime', 0.94)) return;
    this.playHeal();
  }

  /** Play any curated 8-bit pixelfx OGG sound effect directly with zero latency. */
  public playPixelSfx(id: PixelFxSfxId, volumeMultiplier = 1): boolean {
    if (this.sfxVolume <= 0.001) return false;
    return pixelfxAudio.play(id, volumeMultiplier);
  }

  public playSecretUnlock() {
    if (earshotAudio.play('bounty_stamp', 0.92)) return;
    if (pixelfxAudio.play('achievement', 0.9)) return;
    this.playTone(523.25, 0.09, 'square', 0.04, 0);
    this.playTone(659.25, 0.09, 'square', 0.04, 0.08);
    this.playTone(783.99, 0.09, 'square', 0.04, 0.16);
    this.playTone(1046.5, 0.3, 'triangle', 0.07, 0.24);
  }

  public playSlash() {
    if (pixelfxAudio.play('sword_slash', 0.9)) return;
    this.playTone(460, 0.05, 'sawtooth', 0.035, 0);
    this.playTone(260, 0.06, 'triangle', 0.03, 0.025);
  }

  public playHit() {
    if (pixelfxAudio.play('hit_spark', 0.9)) return;
    this.playTone(150, 0.08, 'square', 0.055, 0);
    this.playTone(95, 0.1, 'sawtooth', 0.05, 0.03);
  }

  public playJump() {
    if (earshotAudio.play('jump_pop', 0.65)) return;
    this.playTone(300, 0.06, 'triangle', 0.018, 0);
    this.playTone(460, 0.07, 'triangle', 0.015, 0.035);
  }

  public playDash() {
    if (earshotAudio.play('dash_whoosh', 0.92)) return;
    this.playTone(220, 0.09, 'sawtooth', 0.04, 0);
    this.playTone(520, 0.08, 'sine', 0.04, 0.03);
  }

  public playHeal() {
    if (pixelfxAudio.play('heal', 0.9)) return;
    this.playTone(523.25, 0.16, 'sine', 0.055, 0);
    this.playTone(659.25, 0.18, 'sine', 0.055, 0.1);
    this.playTone(783.99, 0.28, 'sine', 0.06, 0.2);
  }

  public playHurt() {
    if (pixelfxAudio.play('blunt_hit', 0.9)) return;
    this.playTone(180, 0.12, 'sawtooth', 0.065, 0);
    this.playTone(110, 0.18, 'square', 0.055, 0.07);
  }

  /** Cozy Undertale / Animal-Crossing style soft character voice blip for typewriter dialogues */
  public playDialogueBlip(speakerId?: string | null) {
    if (this.sfxVolume <= 0) return;
    const key = (speakerId ?? '').toLowerCase();
    let baseFreq = 460;
    let wave: OscillatorType = 'triangle';
    if (key.includes('dongdong')) {
      baseFreq = 540;
      wave = 'triangle';
    } else if (key.includes('cuicuisha')) {
      baseFreq = 430;
      wave = 'triangle';
    } else if (key.includes('mingsu')) {
      baseFreq = 350;
      wave = 'sine';
    } else if (key.includes('xiaoyu')) {
      baseFreq = 620;
      wave = 'sine';
    } else if (key.includes('lingxun')) {
      baseFreq = 390;
      wave = 'triangle';
    } else if (key.includes('ramian')) {
      baseFreq = 490;
      wave = 'triangle';
    } else if (key.includes('rf_cui') || key.includes('cui')) {
      baseFreq = 410;
      wave = 'sine';
    }
    const jitter = (Math.random() - 0.5) * 44;
    this.playTone(baseFreq + jitter, 0.042, wave, 0.026, 0);
  }

  public toggleBgm(): boolean {
    if (this.bgmPlaying) {
      this.stopBgm();
      return false;
    }
    this.startBgm();
    return true;
  }

  public startBgm() {
    if (this.bgmPlaying) return;
    this.ensureContext();
    this.bgmPlaying = true;
    // Cozy pentatonic 8-bit music-box arpeggio (C major / A minor warm loop)
    const melody = [
      523.25, 659.25, 783.99, 659.25,
      587.33, 659.25, 523.25, 440.0,
      392.0, 523.25, 659.25, 587.33,
      523.25, 440.0, 493.88, 392.0,
    ];
    const bass = [
      261.63, 0, 196.0, 0,
      220.0, 0, 164.81, 0,
      174.61, 0, 261.63, 0,
      196.0, 0, 146.83, 0,
    ];

    const tick = () => {
      if (!this.bgmPlaying) return;
      const idx = this.bgmStep % melody.length;
      this.playTone(melody[idx], 0.34, 'triangle', 0.042);
      if (bass[idx]) {
        this.playTone(bass[idx], 0.52, 'sine', 0.035);
      }
      this.bgmStep++;
    };

    tick();
    this.bgmTimer = window.setInterval(tick, 420);
  }

  public stopBgm() {
    this.bgmPlaying = false;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const soundEngine = new PixelSoundEngine();
