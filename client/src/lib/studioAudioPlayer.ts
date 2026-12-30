// ============================================================================
// 《东东的小屋》 Studio Audio Player — Dual-Deck HTML5 Crossfade Engine
// ============================================================================
// • Seamless 0.85s dual-deck crossfade between studio-recorded MP3 tracks
// • Automatic remote URL -> local bundled `./music/...` fallback (error + timeout)
// • `import.meta.env.BASE_URL` aware relative path resolution (works on `/` & subpaths)
// • Autoplay-safe `.unlock()` + automatic first-gesture recovery
// ============================================================================

export interface StudioTrackSource {
  /** Unique track identifier (used to skip redundant transitions). */
  readonly id: string;
  /** Primary audio URL (local `./music/...` or remote HTTPS MP3). */
  readonly primaryUrl: string;
  /** Optional local bundled fallback URL when `primaryUrl` is remote & fails/times out. */
  readonly fallbackUrl?: string;
}

export interface StudioPlayerCallbacks {
  onPlaybackChange?: (info: {
    trackId: string | null;
    playing: boolean;
    usingFallback: boolean;
    pendingUnlock: boolean;
  }) => void;
}

const DEFAULT_CROSSFADE_SEC = 0.85;
const REMOTE_TIMEOUT_MS = 6500;
const FADE_TICK_MS = 25;

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function isRemoteUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/**
 * Resolves a public asset path (e.g. `./music/yard.mp3` or `music/yard.mp3`)
 * safely against Vite's `import.meta.env.BASE_URL` (works for `/`, `./`, `/repo/`).
 * Absolute `http(s)://`, `data:`, and `blob:` URLs are returned unchanged.
 */
export function resolvePublicAudioUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return pathOrUrl;
  if (/^(https?:|blob:|data:|file:)/i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const cleanRel = pathOrUrl.replace(/^\.\//, '').replace(/^\/+/, '');
  const base =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    './';
  if (base === './' || base === '.') {
    return `./${cleanRel}`;
  }
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${cleanRel}`;
}

interface AudioDeck {
  audio: HTMLAudioElement;
  trackId: string | null;
  url: string;
  fallbackUrl: string | undefined;
  usingFallback: boolean;
  loadToken: number;
  fadeTimer: number | null;
  remoteTimer: number | null;
  onError: (() => void) | null;
  onCanPlay: (() => void) | null;
}

export class StudioAudioPlayer {
  private decks: [AudioDeck, AudioDeck] | null = null;
  private activeIdx: 0 | 1 = 0;

  private volume = 0.72;
  private volumeCeiling = 0.85;
  private muted = false;

  private desiredSource: StudioTrackSource | null = null;
  private currentTrackId: string | null = null;
  private isPlaying = false;
  private paused = false;
  private usingFallback = false;
  private pendingUnlock = false;
  private gestureHooked = false;
  private gestureCleanup: (() => void) | null = null;
  private pausedByVisibility = false;
  private visibilityCleanup: (() => void) | null = null;
  private disposed = false;
  private callbacks: StudioPlayerCallbacks;

  constructor(options?: {
    volume?: number;
    volumeCeiling?: number;
    muted?: boolean;
    callbacks?: StudioPlayerCallbacks;
  }) {
    if (typeof options?.volume === 'number' && Number.isFinite(options.volume)) {
      this.volume = clamp(options.volume, 0, 1);
    }
    if (typeof options?.volumeCeiling === 'number' && Number.isFinite(options.volumeCeiling)) {
      this.volumeCeiling = clamp(options.volumeCeiling, 0.05, 1);
    }
    if (typeof options?.muted === 'boolean') {
      this.muted = options.muted;
    }
    this.callbacks = options?.callbacks ?? {};
    this.bindVisibilityListener();
  }

  private bindVisibilityListener(): void {
    if (this.disposed || typeof document === 'undefined' || this.visibilityCleanup) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (this.decks) {
          const active = this.decks[this.activeIdx];
          for (const deck of this.decks) {
            this.clearFade(deck);
            const isActive = this.isPlaying && deck === active && deck.trackId !== null;
            if (!isActive) {
              if (deck.trackId !== null || !deck.audio.paused || deck.audio.volume > 0.001) {
                this.resetDeck(deck);
              }
            } else {
              if (deck.remoteTimer !== null) {
                window.clearTimeout(deck.remoteTimer);
                deck.remoteTimer = null;
              }
              this.pauseDeckPreserveTime(deck);
            }
          }
          if (
            this.isPlaying &&
            active.trackId !== null &&
            !this.muted &&
            !this.paused &&
            this.volume > 0.001 &&
            !this.pendingUnlock
          ) {
            this.pausedByVisibility = true;
          }
        }
        return;
      }

      if (!this.pausedByVisibility) return;
      this.pausedByVisibility = false;
      if (!this.isPlaying || this.muted || this.paused || this.volume <= 0.001 || !this.decks) return;
      const active = this.decks[this.activeIdx];
      if (!active.trackId || !active.audio.paused) return;
      this.clearFade(active);
      try {
        active.audio.volume = 0;
      } catch {
        // Ignore volume assignment errors
      }
      this.resumeActiveDeck(active, 0.25);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private ensureDecks(): [AudioDeck, AudioDeck] | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (this.decks) return this.decks;

    const makeDeck = (): AudioDeck => {
      const audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      return {
        audio,
        trackId: null,
        url: '',
        fallbackUrl: undefined,
        usingFallback: false,
        loadToken: 0,
        fadeTimer: null,
        remoteTimer: null,
        onError: null,
        onCanPlay: null,
      };
    };

    this.decks = [makeDeck(), makeDeck()];
    return this.decks;
  }

  private getTargetVolume(): number {
    if (this.muted || this.paused || this.volume <= 0.001) return 0;
    return clamp(this.volume * this.volumeCeiling, 0, 1);
  }

  private notify(): void {
    this.callbacks.onPlaybackChange?.({
      trackId: this.currentTrackId,
      playing: this.isPlaying && !this.muted && !this.paused && this.volume > 0.001,
      usingFallback: this.usingFallback,
      pendingUnlock: this.pendingUnlock,
    });
  }

  private clearDeckHandlers(deck: AudioDeck): void {
    if (deck.remoteTimer !== null) {
      window.clearTimeout(deck.remoteTimer);
      deck.remoteTimer = null;
    }
    if (deck.onError) {
      deck.audio.removeEventListener('error', deck.onError);
      deck.onError = null;
    }
    if (deck.onCanPlay) {
      deck.audio.removeEventListener('canplay', deck.onCanPlay);
      deck.onCanPlay = null;
    }
  }

  private clearFade(deck: AudioDeck): void {
    if (deck.fadeTimer !== null) {
      window.clearInterval(deck.fadeTimer);
      deck.fadeTimer = null;
    }
  }

  private fadeDeck(
    deck: AudioDeck,
    targetVol: number,
    durationSec: number,
    stopAtZero: boolean,
    pauseAtZero = false
  ): void {
    this.clearFade(deck);
    const safeTarget = Number.isFinite(targetVol) ? clamp(targetVol, 0, 1) : 0;
    const safeDurSec = Number.isFinite(durationSec) ? Math.max(0, Math.min(30, durationSec)) : 0;
    const durMs = Math.max(0, Math.round(safeDurSec * 1000));

    if (durMs <= FADE_TICK_MS) {
      try {
        deck.audio.volume = safeTarget;
      } catch {
        this.clearFade(deck);
      }
      if (stopAtZero && safeTarget <= 0.001) {
        this.resetDeck(deck);
      } else if (pauseAtZero && safeTarget <= 0.001) {
        this.pauseDeckPreserveTime(deck);
      }
      return;
    }

    const rawStartVol = deck.audio.volume;
    const startVol = Number.isFinite(rawStartVol) ? clamp(rawStartVol, 0, 1) : 0;
    const totalSteps = Math.max(2, Math.round(durMs / FADE_TICK_MS));
    let step = 0;

    deck.fadeTimer = window.setInterval(() => {
      step += 1;
      const frac = Math.min(1, step / totalSteps);
      // Smooth ease-in-out curve for natural studio crossfades
      const eased = frac < 0.5 ? 2 * frac * frac : 1 - Math.pow(-2 * frac + 2, 2) / 2;
      try {
        deck.audio.volume = clamp(startVol + (safeTarget - startVol) * eased, 0, 1);
      } catch {
        this.clearFade(deck);
        return;
      }
      if (frac >= 1) {
        this.clearFade(deck);
        if (stopAtZero && safeTarget <= 0.001) {
          this.resetDeck(deck);
        } else if (pauseAtZero && safeTarget <= 0.001) {
          this.pauseDeckPreserveTime(deck);
        }
      }
    }, FADE_TICK_MS);
  }

  private pauseDeckPreserveTime(deck: AudioDeck): void {
    this.clearFade(deck);
    try {
      if (!deck.audio.paused) {
        deck.audio.pause();
      }
      deck.audio.volume = 0;
    } catch {
      // Ignore media pause errors
    }
  }

  private armRemoteFallbackTimer(
    deck: AudioDeck,
    token: number,
    trackId: string,
    fadeSec: number
  ): void {
    if (deck.remoteTimer !== null) {
      window.clearTimeout(deck.remoteTimer);
      deck.remoteTimer = null;
    }
    if (
      deck.usingFallback ||
      !deck.fallbackUrl ||
      deck.fallbackUrl === deck.url ||
      !isRemoteUrl(deck.url) ||
      deck.audio.readyState >= 2
    ) {
      return;
    }
    const fallbackUrl = deck.fallbackUrl;
    deck.remoteTimer = window.setTimeout(() => {
      deck.remoteTimer = null;
      if (
        this.disposed ||
        !this.isPlaying ||
        !this.decks ||
        this.decks[this.activeIdx] !== deck ||
        deck.loadToken !== token ||
        deck.trackId !== trackId ||
        deck.usingFallback ||
        deck.audio.readyState >= 2 ||
        this.muted ||
        this.paused ||
        this.volume <= 0.001 ||
        (typeof document !== 'undefined' && document.hidden)
      ) {
        return;
      }
      this.usingFallback = true;
      this.loadAndStartDeck(deck, trackId, fallbackUrl, undefined, Math.min(fadeSec, 0.55), true);
      this.notify();
    }, REMOTE_TIMEOUT_MS);
  }

  private clearGestureHook(): void {
    if (this.gestureCleanup) {
      this.gestureCleanup();
    } else {
      this.gestureHooked = false;
    }
  }

  private resumeActiveDeck(deck: AudioDeck, rampSec: number): void {
    if (
      this.disposed ||
      !this.isPlaying ||
      !this.decks ||
      this.decks[this.activeIdx] !== deck ||
      !deck.trackId
    ) {
      return;
    }
    if (this.muted || this.paused || this.volume <= 0.001) {
      this.pausedByVisibility = false;
      this.fadeDeck(deck, 0, Math.max(0, rampSec), false, true);
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      this.pausedByVisibility = true;
      return;
    }
    if (
      !deck.usingFallback &&
      deck.remoteTimer === null &&
      deck.audio.readyState < 2 &&
      deck.fallbackUrl &&
      isRemoteUrl(deck.url)
    ) {
      this.armRemoteFallbackTimer(deck, deck.loadToken, deck.trackId, Math.max(0.25, rampSec));
    }
    if (!deck.audio.paused) {
      this.pendingUnlock = false;
      this.clearGestureHook();
      this.fadeDeck(deck, this.getTargetVolume(), rampSec, false);
      this.notify();
      return;
    }

    const token = deck.loadToken;
    const p = deck.audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (
          !this.isPlaying ||
          !this.decks ||
          this.decks[this.activeIdx] !== deck ||
          deck.loadToken !== token
        ) {
          if (deck.loadToken === token) {
            this.resetDeck(deck);
          }
          return;
        }
        if (this.muted || this.paused || this.volume <= 0.001) {
          this.pauseDeckPreserveTime(deck);
          this.pausedByVisibility = false;
          return;
        }
        if (typeof document !== 'undefined' && document.hidden) {
          this.pauseDeckPreserveTime(deck);
          this.pausedByVisibility = true;
          return;
        }
        this.pendingUnlock = false;
        this.clearGestureHook();
        this.fadeDeck(deck, this.getTargetVolume(), rampSec, false);
        this.notify();
      }).catch((err: unknown) => {
        if (
          !this.isPlaying ||
          !this.decks ||
          this.decks[this.activeIdx] !== deck ||
          deck.loadToken !== token
        ) {
          if (deck.loadToken === token) {
            this.resetDeck(deck);
          }
          return;
        }
        const name = (err as { name?: string } | null)?.name ?? '';
        if (name === 'NotAllowedError') {
          this.pendingUnlock = true;
          this.hookFirstUserGesture();
          this.notify();
        } else if (
          name !== 'AbortError' &&
          !deck.usingFallback &&
          deck.fallbackUrl &&
          deck.fallbackUrl !== deck.url &&
          deck.trackId
        ) {
          this.usingFallback = true;
          this.loadAndStartDeck(
            deck,
            deck.trackId,
            deck.fallbackUrl,
            undefined,
            Math.min(Math.max(0.25, rampSec), 0.55),
            true
          );
          this.notify();
        }
      });
    } else {
      this.pendingUnlock = false;
      this.clearGestureHook();
      this.fadeDeck(deck, this.getTargetVolume(), rampSec, false);
      this.notify();
    }
  }

  private resetDeck(deck: AudioDeck): void {
    deck.loadToken += 1;
    this.clearFade(deck);
    this.clearDeckHandlers(deck);
    try {
      deck.audio.pause();
      deck.audio.currentTime = 0;
      deck.audio.volume = 0;
    } catch {
      // Ignore media state errors
    }
    try {
      if (typeof deck.audio.removeAttribute === 'function') {
        deck.audio.removeAttribute('src');
      }
      if (typeof deck.audio.load === 'function') {
        deck.audio.load();
      }
    } catch {
      // Ignore media element release errors
    }
    deck.trackId = null;
    deck.url = '';
    deck.fallbackUrl = undefined;
    deck.usingFallback = false;
  }

  private hookFirstUserGesture(): void {
    if (this.disposed || this.gestureHooked || typeof window === 'undefined') return;
    this.gestureHooked = true;
    const cleanup = () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('touchstart', onGesture, true);
      this.gestureHooked = false;
      this.gestureCleanup = null;
    };
    const onGesture = (event: Event) => {
      if (
        typeof Element !== 'undefined' &&
        event.target instanceof Element &&
        event.target.closest('[data-bgm-mute-toggle]')
      ) {
        return;
      }
      cleanup();
      this.unlock();
    };
    this.gestureCleanup = cleanup;
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('touchstart', onGesture, true);
  }

  public getTrackId(): string | null {
    return this.currentTrackId;
  }

  public isActive(): boolean {
    return this.isPlaying;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setPlaybackRate(rate: number, activeDeckOnly = false): void {
    const safeRate = clamp(Number.isFinite(rate) ? rate : 1.0, 0.5, 2.0);
    const decks = this.decks;
    if (!decks) return;
    const targets: AudioDeck[] = activeDeckOnly ? [decks[this.activeIdx]] : [...decks];
    for (const deck of targets) {
      const audio = deck.audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
        mozPreservesPitch?: boolean;
      };
      try {
        if ('preservesPitch' in audio) audio.preservesPitch = true;
        if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
        if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
        audio.defaultPlaybackRate = safeRate;
        audio.playbackRate = safeRate;
      } catch {
        // Guard environments without full HTMLAudioElement playbackRate support
      }
    }
  }

  public pause(fadeSec = 0.12): void {
    if (this.disposed) return;
    this.paused = true;
    this.pausedByVisibility = false;
    this.pendingUnlock = false;
    this.clearGestureHook();
    const dur = Number.isFinite(fadeSec) ? Math.max(0, fadeSec) : 0.12;
    const decks = this.decks;
    if (decks) {
      for (const deck of decks) {
        const isInactive = !this.isPlaying || decks[this.activeIdx] !== deck;
        if (
          deck.trackId !== null ||
          !deck.audio.paused ||
          deck.fadeTimer !== null ||
          deck.audio.volume > 0.001
        ) {
          this.fadeDeck(deck, 0, dur, isInactive, !isInactive);
        }
      }
    }
    this.notify();
  }

  public resume(fadeSec = 0.25): void {
    if (this.disposed) return;
    this.paused = false;
    const dur = Number.isFinite(fadeSec) ? Math.max(0, fadeSec) : 0.25;
    const decks = this.decks;
    if (this.isPlaying && decks) {
      const active = decks[this.activeIdx];
      if (active.trackId && !this.muted && this.volume > 0.001) {
        this.resumeActiveDeck(active, dur);
      }
    }
    this.notify();
  }

  public isUsingFallback(): boolean {
    return this.usingFallback;
  }

  public getCurrentTime(): number {
    const decks = this.decks;
    if (!decks) return 0;
    const active = decks[this.activeIdx];
    return Number.isFinite(active.audio.currentTime) ? active.audio.currentTime : 0;
  }

  public getDuration(): number {
    const decks = this.decks;
    if (!decks) return 0;
    const active = decks[this.activeIdx];
    return Number.isFinite(active.audio.duration) ? active.audio.duration : 0;
  }

  public play(source: StudioTrackSource, crossfadeSec = DEFAULT_CROSSFADE_SEC): void {
    if (this.disposed) return;
    this.desiredSource = source;
    const decks = this.ensureDecks();
    if (!decks) {
      this.currentTrackId = source.id;
      this.isPlaying = false;
      this.notify();
      return;
    }

    const activeDeck = decks[this.activeIdx];
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (
      this.isPlaying &&
      this.currentTrackId === source.id &&
      activeDeck.trackId === source.id &&
      !this.pendingUnlock
    ) {
      if (this.muted || this.paused || this.volume <= 0.001) {
        this.pausedByVisibility = false;
        this.notify();
        return;
      }
      if (isHidden) {
        this.pausedByVisibility = true;
        this.notify();
        return;
      }
      // Already playing this exact track; ensure audio is unpaused & at target gain
      this.resumeActiveDeck(activeDeck, 0.25);
      return;
    }

    const nextIdx: 0 | 1 = this.activeIdx === 0 ? 1 : 0;
    const outDeck = decks[this.activeIdx];
    const inDeck = decks[nextIdx];
    const safeCrossfade = Number.isFinite(crossfadeSec) ? crossfadeSec : DEFAULT_CROSSFADE_SEC;
    const fadeSec = Math.max(0.05, Math.min(30, safeCrossfade));

    this.clearDeckHandlers(outDeck);
    if (outDeck.trackId !== null) {
      this.fadeDeck(outDeck, 0, fadeSec, true);
    }

    this.activeIdx = nextIdx;
    this.currentTrackId = source.id;
    this.isPlaying = true;
    this.usingFallback = false;

    const primaryResolved = resolvePublicAudioUrl(source.primaryUrl);
    const fallbackResolved = source.fallbackUrl
      ? resolvePublicAudioUrl(source.fallbackUrl)
      : undefined;

    this.loadAndStartDeck(inDeck, source.id, primaryResolved, fallbackResolved, fadeSec, false);
    this.notify();
  }

  private loadAndStartDeck(
    deck: AudioDeck,
    trackId: string,
    url: string,
    fallbackUrl: string | undefined,
    fadeSec: number,
    isFallbackAttempt: boolean
  ): void {
    this.clearFade(deck);
    this.clearDeckHandlers(deck);

    deck.loadToken += 1;
    const token = deck.loadToken;
    deck.trackId = trackId;
    deck.url = url;
    deck.fallbackUrl = isFallbackAttempt ? undefined : fallbackUrl;
    deck.usingFallback = isFallbackAttempt;
    deck.audio.loop = true;
    deck.audio.volume = 0;
    try {
      const audioWithPitch = deck.audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
        mozPreservesPitch?: boolean;
      };
      if ('preservesPitch' in audioWithPitch) audioWithPitch.preservesPitch = true;
      if ('webkitPreservesPitch' in audioWithPitch) audioWithPitch.webkitPreservesPitch = true;
      if ('mozPreservesPitch' in audioWithPitch) audioWithPitch.mozPreservesPitch = true;
      deck.audio.defaultPlaybackRate = 1;
      deck.audio.playbackRate = 1;
    } catch {
      // Ignore playbackRate reset errors
    }

    const triggerFallback = () => {
      if (
        !this.isPlaying ||
        !this.decks ||
        this.decks[this.activeIdx] !== deck ||
        deck.loadToken !== token ||
        deck.trackId !== trackId ||
        isFallbackAttempt ||
        !fallbackUrl ||
        fallbackUrl === url
      ) {
        return;
      }
      this.usingFallback = true;
      this.loadAndStartDeck(deck, trackId, fallbackUrl, undefined, Math.min(fadeSec, 0.55), true);
      this.notify();
    };

    const onError = () => {
      this.clearDeckHandlers(deck);
      triggerFallback();
    };

    const onCanPlay = () => {
      if (deck.remoteTimer !== null) {
        window.clearTimeout(deck.remoteTimer);
        deck.remoteTimer = null;
      }
    };

    deck.onError = onError;
    deck.onCanPlay = onCanPlay;
    deck.audio.addEventListener('error', onError, { once: true });
    deck.audio.addEventListener('canplay', onCanPlay, { once: true });

    try {
      deck.audio.src = url;
      deck.audio.load();
    } catch {
      triggerFallback();
      return;
    }

    if (this.muted || this.paused || this.volume <= 0.001) {
      this.pausedByVisibility = false;
      return;
    }

    if (typeof document !== 'undefined' && document.hidden) {
      this.pausedByVisibility = true;
      return;
    }

    // Arm remote offline fallback timer ONLY when actively attempting playback in a visible, unmuted tab
    this.armRemoteFallbackTimer(deck, token, trackId, fadeSec);

    const playPromise = deck.audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (
            !this.isPlaying ||
            !this.decks ||
            this.decks[this.activeIdx] !== deck ||
            deck.loadToken !== token
          ) {
            if (deck.loadToken === token) {
              this.resetDeck(deck);
            }
            return;
          }
          if (this.muted || this.paused || this.volume <= 0.001) {
            this.pauseDeckPreserveTime(deck);
            this.pausedByVisibility = false;
            return;
          }
          if (typeof document !== 'undefined' && document.hidden) {
            this.pauseDeckPreserveTime(deck);
            this.pausedByVisibility = true;
            return;
          }
          this.pendingUnlock = false;
          this.clearGestureHook();
          this.fadeDeck(deck, this.getTargetVolume(), fadeSec, false);
          this.notify();
        })
        .catch((err: unknown) => {
          if (
            !this.isPlaying ||
            !this.decks ||
            this.decks[this.activeIdx] !== deck ||
            deck.loadToken !== token
          ) {
            if (deck.loadToken === token) {
              this.resetDeck(deck);
            }
            return;
          }
          const name = (err as { name?: string } | null)?.name ?? '';
          if (name === 'NotAllowedError') {
            this.pendingUnlock = true;
            this.hookFirstUserGesture();
            this.notify();
          } else if (name !== 'AbortError') {
            triggerFallback();
          }
        });
    } else {
      this.pendingUnlock = false;
      this.clearGestureHook();
      this.fadeDeck(deck, this.getTargetVolume(), fadeSec, false);
    }
  }

  public unlock(): void {
    if (this.disposed) return;
    if (this.muted || this.paused || this.volume <= 0.001) {
      this.pausedByVisibility = false;
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      if (this.isPlaying) {
        this.pausedByVisibility = true;
      }
      return;
    }
    const decks = this.ensureDecks();
    if (!decks) return;

    const active = decks[this.activeIdx];
    if (this.isPlaying && active.trackId && active.audio.paused) {
      this.resumeActiveDeck(active, 0.35);
      return;
    }

    if (this.pendingUnlock && this.desiredSource) {
      this.pendingUnlock = false;
      this.clearGestureHook();
      this.play(this.desiredSource, 0.45);
    }
  }

  public stop(fadeSec = 0.55): void {
    this.isPlaying = false;
    this.paused = false;
    this.pendingUnlock = false;
    this.pausedByVisibility = false;
    this.desiredSource = null;
    this.currentTrackId = null;
    this.usingFallback = false;
    this.clearGestureHook();

    const safeFade = Number.isFinite(fadeSec) ? Math.max(0.03, Math.min(30, fadeSec)) : 0.55;
    const decks = this.decks;
    if (decks) {
      for (const deck of decks) {
        this.clearDeckHandlers(deck);
        if (deck.trackId !== null || !deck.audio.paused) {
          this.fadeDeck(deck, 0, safeFade, true);
        } else {
          this.resetDeck(deck);
        }
      }
    }
    this.notify();
  }

  public dispose(fadeSec = 0.15): void {
    this.disposed = true;
    this.visibilityCleanup?.();
    this.visibilityCleanup = null;
    this.gestureCleanup?.();
    this.gestureCleanup = null;
    this.stop(fadeSec);
    if (this.decks) {
      for (const deck of this.decks) {
        this.resetDeck(deck);
        try {
          deck.audio.pause();
          if (typeof deck.audio.removeAttribute === 'function') {
            deck.audio.removeAttribute('src');
          }
          if (typeof deck.audio.load === 'function') {
            deck.audio.load();
          }
        } catch {
          // Ignore media element release errors
        }
      }
      this.decks = null;
    }
    this.currentTrackId = null;
    this.callbacks = {};
  }

  public setMuted(muted: boolean, rampSec = 0.16): void {
    this.muted = Boolean(muted);
    const safeRamp = Number.isFinite(rampSec) ? Math.max(0, Math.min(30, rampSec)) : 0.16;
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (this.muted) {
      this.pausedByVisibility = false;
      this.pendingUnlock = false;
      this.clearGestureHook();
    }
    const decks = this.decks;
    if (decks) {
      if (this.muted) {
        for (const deck of decks) {
          const isInactive = !this.isPlaying || decks[this.activeIdx] !== deck;
          if (
            deck.trackId !== null ||
            !deck.audio.paused ||
            deck.fadeTimer !== null ||
            deck.audio.volume > 0.001
          ) {
            this.fadeDeck(deck, 0, safeRamp, isInactive, !isInactive);
          }
        }
      } else if (this.isPlaying && !this.paused) {
        const active = decks[this.activeIdx];
        if (active.trackId) {
          if (isHidden) {
            if (this.volume > 0.001) {
              this.pausedByVisibility = true;
            } else {
              this.pausedByVisibility = false;
              this.fadeDeck(active, 0, safeRamp, false, true);
            }
          } else if (this.volume > 0.001) {
            this.resumeActiveDeck(active, safeRamp);
          } else {
            this.fadeDeck(active, 0, safeRamp, false, true);
          }
        }
      }
    }
    this.notify();
  }

  public setVolume(vol: number, rampSec = 0.08): void {
    if (!Number.isFinite(vol)) return;
    this.volume = clamp(vol, 0, 1);
    const safeRamp = Number.isFinite(rampSec) ? Math.max(0, Math.min(30, rampSec)) : 0.08;
    const isHidden = typeof document !== 'undefined' && document.hidden;
    const decks = this.decks;
    if (decks) {
      if (this.volume <= 0.001 || this.muted || this.paused) {
        this.pausedByVisibility = false;
        for (const deck of decks) {
          const isInactive = !this.isPlaying || decks[this.activeIdx] !== deck;
          if (
            deck.trackId !== null ||
            !deck.audio.paused ||
            deck.fadeTimer !== null ||
            deck.audio.volume > 0.001
          ) {
            this.fadeDeck(deck, 0, safeRamp, isInactive, !isInactive);
          }
        }
      } else if (this.isPlaying) {
        const active = decks[this.activeIdx];
        if (active.trackId) {
          if (isHidden) {
            this.pausedByVisibility = true;
          } else {
            this.resumeActiveDeck(active, safeRamp);
          }
        }
      }
    }
    this.notify();
  }
}
