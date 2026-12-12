// ============================================================================
// 16-Bit Pixel Horror Real-Time Pursuit & Room-Escape Engine
// Inspired by classic indie pixel horror chase cinematography:
//   - Restricted flickering flashlight light-cone around the player
//   - Towering blood-eyed monstrosity emerging from props (e.g. fireplace)
//   - Uncanny erratic low-FPS lurching stride + trailing crimson drips
//   - Accelerating proximity heartbeat + guttural roar + door-slam escape
//   - Leaving the room cleanly breaks pursuit and resets the haunt!
//   - Getting caught triggers bespoke direct in-scene Neck-Snap Crimson CG!
//
// Craftsmanship Rules:
//   - Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect.
//   - 100% crisp integer pixel art + zero-latency local WebAudio SFX.
// ============================================================================

import { soundEngine } from './sound';

export type ChaseMonsterKind = 'fireplace_wraith' | 'abyss_crawler';

export type ChasePhase = 'idle' | 'emerging' | 'chasing' | 'caught';

export interface BloodDrop {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
}

export interface HorrorChaseState {
  phase: ChasePhase;
  kind: ChaseMonsterKind;
  roomId: string;
  originX: number;
  originY: number;
  x: number;
  y: number;
  facing: -1 | 1;
  elapsed: number;
  emergeDur: number;
  speed: number;
  heartbeatCd: number;
  roarCd: number;
  proximity: number; // 0 (far) -> 1 (right behind player)
  bannerText: string;
  bloodDrops: BloodDrop[];
  /** Brief flash/tremor when monster bursts out */
  burstShake: number;
}

export function createHorrorChaseState(): HorrorChaseState {
  return {
    phase: 'idle',
    kind: 'fireplace_wraith',
    roomId: '',
    originX: 320,
    originY: 230,
    x: 320,
    y: 230,
    facing: 1,
    elapsed: 0,
    emergeDur: 0.92,
    speed: 96,
    heartbeatCd: 0,
    roarCd: 0,
    proximity: 0,
    bannerText: '',
    bloodDrops: [],
    burstShake: 0,
  };
}

// ----------------------------------------------------------------------------
// Zero-Latency Procedural Chase Audio (Roar, Proximity Heartbeat, Door Slam)
// ----------------------------------------------------------------------------
let chaseAudioCtx: AudioContext | null = null;

function getChaseAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (soundEngine.getSfxVolume() <= 0.001) return null;
  try {
    if (!chaseAudioCtx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      chaseAudioCtx = new AC();
    }
    if (chaseAudioCtx.state === 'suspended') {
      chaseAudioCtx.resume().catch(() => {});
    }
    return chaseAudioCtx;
  } catch {
    return null;
  }
}

/** Deep guttural demonic roar + stone crumble when the blood-eyed entity crawls out! */
export function playMonsterSpawnRoar(): void {
  const ctx = getChaseAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const vol = Math.max(0.2, Math.min(1, soundEngine.getSfxVolume()));

  // Waveshaper for raw monstrous vocal grit
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i * 2) / 256 - 1;
    curve[i] = Math.tanh(x * 4.4);
  }
  shaper.curve = curve;

  const master = ctx.createGain();
  master.gain.setValueAtTime(vol * 0.48, now);
  master.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
  shaper.connect(master);
  master.connect(ctx.destination);

  // FM growl carrier + modulator
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  mod.type = 'sawtooth';
  mod.frequency.setValueAtTime(34, now);
  mod.frequency.linearRampToValueAtTime(19, now + 1.0);
  modGain.gain.setValueAtTime(68, now);
  mod.connect(modGain);

  const car = ctx.createOscillator();
  car.type = 'sawtooth';
  car.frequency.setValueAtTime(142, now);
  car.frequency.exponentialRampToValueAtTime(52, now + 0.95);
  modGain.connect(car.frequency);

  const filt = ctx.createBiquadFilter();
  filt.type = 'bandpass';
  filt.frequency.setValueAtTime(520, now);
  filt.frequency.exponentialRampToValueAtTime(210, now + 0.95);
  filt.Q.setValueAtTime(2.4, now);

  car.connect(filt);
  filt.connect(shaper);
  mod.start(now);
  car.start(now);
  mod.stop(now + 1.15);
  car.stop(now + 1.15);

  // High metallic vocal rasp overlay
  const dur = 0.72;
  const count = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, count, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < count; i++) {
    const env = Math.sin((i / count) * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const n = ctx.createBufferSource();
  n.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(980, now);
  bp.Q.setValueAtTime(1.8, now);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(vol * 0.28, now);
  ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
  n.connect(bp);
  bp.connect(ng);
  ng.connect(ctx.destination);
  n.start(now);
}

/** Accelerating double-thump proximity heartbeat + heavy scraping step during pursuit. */
function playProximityHeartbeat(proximity: number): void {
  const ctx = getChaseAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const vol = Math.max(0.16, Math.min(1, soundEngine.getSfxVolume())) * (0.26 + proximity * 0.36);

  for (const [offset, amp] of [
    [0, vol],
    [0.14, vol * 0.68],
  ] as const) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(62 + proximity * 14, now + offset);
    osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.13);
    g.gain.setValueAtTime(0.001, now + offset);
    g.gain.linearRampToValueAtTime(amp, now + offset + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.18);
  }
}

/** Heavy wooden/iron door slam when player escapes into another room! */
export function playChaseEscapeSlam(): void {
  const ctx = getChaseAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const vol = Math.max(0.18, Math.min(1, soundEngine.getSfxVolume()));

  const thud = ctx.createOscillator();
  const g = ctx.createGain();
  thud.type = 'triangle';
  thud.frequency.setValueAtTime(118, now);
  thud.frequency.exponentialRampToValueAtTime(34, now + 0.22);
  g.gain.setValueAtTime(vol * 0.55, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
  thud.connect(g);
  g.connect(ctx.destination);
  thud.start(now);
  thud.stop(now + 0.28);

  // Sharp door latch bolt click
  const click = ctx.createOscillator();
  const cg = ctx.createGain();
  click.type = 'square';
  click.frequency.setValueAtTime(840, now + 0.06);
  click.frequency.exponentialRampToValueAtTime(280, now + 0.11);
  cg.gain.setValueAtTime(vol * 0.22, now + 0.06);
  cg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  click.connect(cg);
  cg.connect(ctx.destination);
  click.start(now + 0.06);
  click.stop(now + 0.13);
}

// ----------------------------------------------------------------------------
// State Transitions
// ----------------------------------------------------------------------------

export function spawnHorrorChaser(
  chase: HorrorChaseState,
  opts: {
    kind: ChaseMonsterKind;
    roomId: string;
    originX: number;
    originY: number;
    playerX: number;
    speed?: number;
    bannerText?: string;
  }
): boolean {
  if (chase.phase === 'emerging' || chase.phase === 'chasing') {
    return false;
  }
  chase.phase = 'emerging';
  chase.kind = opts.kind;
  chase.roomId = opts.roomId;
  chase.originX = opts.originX;
  chase.originY = opts.originY;
  chase.x = opts.originX;
  chase.y = opts.originY;
  chase.facing = opts.playerX >= opts.originX ? 1 : -1;
  chase.elapsed = 0;
  chase.emergeDur = 0.95;
  chase.speed = opts.speed ?? 102;
  chase.heartbeatCd = 0.35;
  chase.roarCd = 2.6;
  chase.proximity = 0.3;
  chase.bannerText =
    opts.bannerText ?? '⚠️ 诡异破壁而出！快逃向左右房门离开当前场景！';
  chase.bloodDrops = [];
  chase.burstShake = 1.0;

  playMonsterSpawnRoar();
  return true;
}

/**
 * Cleanly terminate the chase when the player flees the room (or retries/exits).
 * Returns true if an active chase was just shaken off!
 */
export function resetHorrorChase(
  chase: HorrorChaseState,
  playEscapeSound = false
): boolean {
  const wasActive = chase.phase === 'emerging' || chase.phase === 'chasing';
  chase.phase = 'idle';
  chase.elapsed = 0;
  chase.proximity = 0;
  chase.burstShake = 0;
  chase.bloodDrops = [];
  if (wasActive && playEscapeSound) {
    playChaseEscapeSlam();
  }
  return wasActive;
}

/**
 * Advance the real-time pursuit every frame (`rawDt` in seconds).
 * Returns `'caught'` on the exact frame the monster grabs the player!
 */
export function stepHorrorChase(
  chase: HorrorChaseState,
  rawDt: number,
  playerX: number,
  playerY: number,
  currentRoomId: string
): 'idle' | 'emerging' | 'chasing' | 'caught' {
  if (chase.phase === 'idle' || chase.phase === 'caught') {
    return chase.phase;
  }

  // Automatic escape safety check if room changed
  if (currentRoomId !== chase.roomId) {
    resetHorrorChase(chase, true);
    return 'idle';
  }

  const dt = Math.min(0.045, Math.max(0.001, rawDt));
  chase.elapsed += dt;
  chase.burstShake = Math.max(0, chase.burstShake - dt * 1.6);

  const dx = playerX - chase.x;
  const dy = playerY - chase.y;
  const dist = Math.hypot(dx, dy);
  chase.facing = dx >= 0 ? 1 : -1;
  chase.proximity = Math.max(0, Math.min(1, 1 - dist / 280));

  if (chase.phase === 'emerging') {
    // Crawls slightly forward out of the hearth/hatch while roaring (fair reaction window!)
    const emergeFrac = Math.min(1, chase.elapsed / chase.emergeDur);
    chase.y = chase.originY + emergeFrac * 18;
    if (chase.elapsed >= chase.emergeDur) {
      chase.phase = 'chasing';
      chase.heartbeatCd = 0.1;
    }
    return chase.phase;
  }

  // Phase: 'chasing' — relentless rubber-banded pursuit (escapable if player flees!)
  const rubberSpeed =
    dist > 180 ? chase.speed * 1.18 : dist < 72 ? chase.speed * 0.94 : chase.speed;
  // Uncanny stutter-lunge cadence (surges forward on jerky half-second beats!)
  const lungePulse = 0.78 + 0.44 * Math.pow(Math.max(0, Math.sin(chase.elapsed * 7.5)), 2);
  const stepDist = rubberSpeed * lungePulse * dt;

  if (dist > 1) {
    chase.x += (dx / dist) * stepDist;
    // Align gently to player's walkway Y
    chase.y += ((playerY - chase.y) / Math.max(1, Math.abs(playerY - chase.y))) * Math.min(Math.abs(playerY - chase.y), 48 * dt);
  }

  // Drip crimson blood drops along the floor behind the stalker
  if (Math.random() < dt * 8.5 && chase.bloodDrops.length < 36) {
    chase.bloodDrops.push({
      x: Math.round(chase.x + (Math.random() - 0.5) * 20),
      y: Math.round(chase.y + 8 + (Math.random() - 0.5) * 10),
      w: 3 + Math.floor(Math.random() * 5),
      h: 2 + Math.floor(Math.random() * 2),
      alpha: 0.82,
    });
  }

  // Accelerating heartbeat + occasional roar
  chase.heartbeatCd -= dt;
  if (chase.heartbeatCd <= 0) {
    playProximityHeartbeat(chase.proximity);
    chase.heartbeatCd = Math.max(0.24, 0.78 - chase.proximity * 0.52);
  }
  chase.roarCd -= dt;
  if (chase.roarCd <= 0) {
    playMonsterSpawnRoar();
    chase.roarCd = 3.2;
  }

  // Catch radius check (24px horizontal collision on same walkway)
  if (Math.abs(playerX - chase.x) < 25 && Math.abs(playerY - chase.y) < 34) {
    chase.phase = 'caught';
    return 'caught';
  }

  return 'chasing';
}

// ----------------------------------------------------------------------------
// Koi-Grade 16-Bit Corrupted Horror Furry Entity Renderer
// (Tattered Victorian Ashen Stag-Wolf Wraith — jagged broken antlers, torn wolf
//  ears, layered matted fur tufts, snarling fanged furry muzzle, deep hollow
//  bleeding eye sockets, gaunt clawed wolf-paws & dragging shadow tail!)
// Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect!
// ----------------------------------------------------------------------------

function p(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: string
): void {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

export interface HorrorFurryDrawOpts {
  kind?: ChaseMonsterKind;
  facing: -1 | 1;
  t: number;
  scale?: number;
  emergeFrac?: number;
  /** 'stalk' = chasing lunge; 'execute_grab' = clamping victim; 'execute_loom' = looming after snap */
  mode?: 'stalk' | 'execute_grab' | 'execute_loom';
}

/**
 * Shared Koi-grade corrupted horror Furry sprite (usable both in real-time chase
 * AND in-scene execution CG so the visual continuity is 100% seamless!).
 */
export function drawKoiHorrorFurryWraith(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  opts: HorrorFurryDrawOpts
): void {
  const kind = opts.kind ?? 'fireplace_wraith';
  const facing = opts.facing;
  const t = opts.t;
  const sc = opts.scale ?? 1;
  const mode = opts.mode ?? 'stalk';
  const emergeFrac = opts.emergeFrac ?? 1;

  // Uncanny low-FPS erratic horror frame cadence (~8.5 fps twitchy lurch!)
  const tick = Math.floor(t * 8.5);
  const twitchX = mode === 'execute_loom' ? (tick % 5 === 0 ? 1 : 0) : ((tick * 7) % 3) - 1;
  const stride = mode === 'stalk' ? (tick % 2 === 0 ? 3 : -3) : 0;
  const breathe = Math.round(Math.sin(t * 4.2) * 1.2);

  // Palette: gothic ash-slate corrupted wolf/stag vs abyssal drowned shark-wolf
  const furDark = kind === 'abyss_crawler' ? '#13202d' : '#231d29';
  const furMid = kind === 'abyss_crawler' ? '#25384a' : '#3a3242';
  const furLight = kind === 'abyss_crawler' ? '#49667e' : '#5e536b';
  const furRim = kind === 'abyss_crawler' ? '#7ea2bc' : '#857894';
  const coatDark = kind === 'abyss_crawler' ? '#091119' : '#160c14';
  const coatMid = kind === 'abyss_crawler' ? '#122230' : '#2a121d';
  const coatLining = '#5c0e1c';
  const boneLight = '#e5dccb';
  const boneShade = '#9b8f7d';
  const bloodDark = '#7f1d1d';
  const bloodBright = '#dc2626';

  ctx.save();
  ctx.translate(Math.round(cx + twitchX), Math.round(footY));
  ctx.scale(sc, sc);

  if (emergeFrac < 0.99) {
    ctx.beginPath();
    ctx.rect(-52, -96, 104, Math.round(98 * emergeFrac) + 4);
    ctx.clip();
  }

  // 1. Dark creeping mist & crimson floor pool beneath clawed feet
  p(ctx, -20, -4, 40, 7, 'rgba(8, 2, 7, 0.78)');
  p(ctx, -14, -2, 28, 4, 'rgba(136, 19, 55, 0.52)');

  // 2. Matted ragged wolf tail dragging behind opposite to facing direction
  const tailDir = -facing;
  const tailSway = Math.round(Math.sin(t * 5.1) * 2);
  p(ctx, tailDir * 10 - (tailDir < 0 ? 18 : 0), -24 + tailSway, 18, 9, '#09040a');
  p(ctx, tailDir * 11 - (tailDir < 0 ? 15 : 0), -23 + tailSway, 15, 7, furDark);
  p(ctx, tailDir * 15 - (tailDir < 0 ? 13 : 0), -25 + tailSway, 11, 5, furMid);
  p(ctx, tailDir * 22 - (tailDir < 0 ? 6 : 0), -22 + tailSway, 6, 4, bloodDark);

  // 3. Digitigrade gaunt wolf legs & dark-red clawed hind paws
  const legL = -10 + stride;
  const legR = 3 - stride;
  // Left leg
  p(ctx, legL - 1, -22, 9, 21, '#09040a');
  p(ctx, legL, -21, 7, 19, furDark);
  p(ctx, legL + 1, -18, 4, 11, furMid);
  p(ctx, legL - 1, -4, 9, 4, furLight);
  p(ctx, legL + (facing > 0 ? 5 : -2), -3, 4, 3, bloodBright);
  // Right leg
  p(ctx, legR - 1, -22, 9, 21, '#09040a');
  p(ctx, legR, -21, 7, 19, furDark);
  p(ctx, legR + 1, -18, 4, 11, furMid);
  p(ctx, legR - 1, -4, 9, 4, furLight);
  p(ctx, legR + (facing > 0 ? 5 : -2), -3, 4, 3, bloodBright);

  // 4. Hunched tattered aristocratic Victorian tailcoat & exposed shaggy chest fur
  const torsoY = -56 + breathe;
  // Shredded coattails swaying at hem
  p(ctx, -17, torsoY + 24, 34, 14, '#09040a');
  p(ctx, -15, torsoY + 25, 9, 13, coatDark);
  p(ctx, -4, torsoY + 25, 8, 10, coatLining);
  p(ctx, 6, torsoY + 25, 9, 14, coatDark);
  // Main hunched torso
  p(ctx, -17, torsoY, 34, 28, '#09040a');
  p(ctx, -15, torsoY + 2, 30, 25, coatDark);
  p(ctx, -13, torsoY + 3, 10, 22, coatMid);
  p(ctx, 3, torsoY + 3, 10, 22, coatMid);
  // Torn jagged crimson coat lapels + shaggy ash-fur chest ruff & blood-stained ribs
  p(ctx, -5, torsoY + 4, 10, 18, furDark);
  p(ctx, -3, torsoY + 5, 6, 13, furMid);
  p(ctx, -2, torsoY + 6, 4, 6, furLight);
  p(ctx, -6, torsoY + 4, 2, 16, coatLining);
  p(ctx, 4, torsoY + 4, 2, 16, coatLining);
  // Tarnished brass buttons & blood stains on coat front
  p(ctx, -9, torsoY + 9, 2, 2, '#b45309');
  p(ctx, -9, torsoY + 15, 2, 2, '#b45309');
  p(ctx, 7, torsoY + 10, 3, 5, bloodDark);
  p(ctx, -1, torsoY + 11, 3, 4, bloodBright);
  // Broad hunched fur collar shoulders
  p(ctx, -20, torsoY - 2, 40, 8, '#09040a');
  p(ctx, -18, torsoY, 36, 5, furDark);
  p(ctx, -16, torsoY - 1, 10, 3, furLight);
  p(ctx, 6, torsoY - 1, 10, 3, furLight);

  // 5. Long gaunt furry wolf arms with blood-drenched splayed claws!
  const armY = torsoY + 5;
  if (mode === 'execute_grab' || mode === 'execute_loom') {
    const spread = mode === 'execute_loom' ? 18 : 14;
    for (const side of [-1, 1]) {
      const ax = side * spread;
      p(ctx, ax - 4, armY, 8, 22, '#09040a');
      p(ctx, ax - 3, armY + 1, 6, 18, coatMid);
      // Shaggy fur wrist & bloody claws reaching down
      p(ctx, ax - 4, armY + 17, 8, 6, furLight);
      p(ctx, ax - 4, armY + 23, 2, 5, bloodBright);
      p(ctx, ax - 1, armY + 24, 2, 5, bloodBright);
      p(ctx, ax + 2, armY + 23, 2, 5, bloodBright);
    }
  } else {
    // Trailing back arm
    const backX = -facing * 15;
    p(ctx, backX - 4, armY + 4, 8, 17, '#09040a');
    p(ctx, backX - 3, armY + 5, 6, 14, coatDark);
    p(ctx, backX - 3, armY + 17, 6, 4, furMid);
    // Lunging front wolf-claw arm stretching aggressively toward player!
    const reachLen = 20 + (tick % 2) * 3;
    const fx = facing > 0 ? 11 : -11 - reachLen;
    p(ctx, fx, armY + 1, reachLen, 8, '#09040a');
    p(ctx, fx + 1, armY + 2, reachLen - 2, 6, coatMid);
    // Paw + razor crimson-stained wolf claws
    const pawX = facing > 0 ? 11 + reachLen - 4 : -11 - reachLen - 3;
    p(ctx, pawX, armY, 7, 9, furLight);
    p(ctx, pawX + (facing > 0 ? 6 : -4), armY - 1, 5, 2, bloodBright);
    p(ctx, pawX + (facing > 0 ? 7 : -5), armY + 3, 5, 2, bloodBright);
    p(ctx, pawX + (facing > 0 ? 6 : -4), armY + 7, 5, 2, bloodBright);
  }

  // 6. KOI-GRADE CORRUPTED FURRY HEAD (Pointed Wolf Ears, Broken Stag Antlers,
  //    Cheek Fur Tufts, Tapered Snarling Muzzle, Hollow Bleeding Eyes!)
  const hx = facing * 3;
  const hy = torsoY - 26;

  // 6a. Jagged Asymmetrical Broken Bone Antlers (Wendigo-Stag horror silhouette!)
  // Left antler (tall jagged 3-tine branch)
  p(ctx, hx - 12, hy - 14, 3, 14, '#09040a');
  p(ctx, hx - 11, hy - 13, 2, 12, boneLight);
  p(ctx, hx - 18, hy - 18, 7, 3, boneLight);
  p(ctx, hx - 19, hy - 23, 3, 6, boneLight);
  p(ctx, hx - 14, hy - 11, 4, 2, boneShade);
  p(ctx, hx - 19, hy - 24, 3, 2, bloodDark);
  // Right antler (snapped violently mid-branch with crimson stain!)
  p(ctx, hx + 9, hy - 10, 3, 10, '#09040a');
  p(ctx, hx + 10, hy - 9, 2, 9, boneLight);
  p(ctx, hx + 12, hy - 13, 6, 3, boneShade);
  p(ctx, hx + 16, hy - 15, 3, 3, bloodBright);

  // 6b. Pointed Torn Furry Wolf Ears (distinctly Furry, notched tip!)
  // Left ear
  p(ctx, hx - 17, hy - 10, 9, 13, '#09040a');
  p(ctx, hx - 16, hy - 9, 7, 11, furDark);
  p(ctx, hx - 15, hy - 8, 5, 8, furMid);
  p(ctx, hx - 14, hy - 6, 3, 6, '#4c1422'); // inner torn ear flesh
  p(ctx, hx - 17, hy - 7, 2, 2, '#09040a'); // ear notch!
  // Right ear
  p(ctx, hx + 8, hy - 10, 9, 13, '#09040a');
  p(ctx, hx + 9, hy - 9, 7, 11, furDark);
  p(ctx, hx + 10, hy - 8, 5, 8, furMid);
  p(ctx, hx + 11, hy - 6, 3, 6, '#4c1422');
  p(ctx, hx + 15, hy - 5, 2, 2, '#09040a');

  // 6c. Shaggy Layered Furry Cranium + Flared Cheek Fur Tufts (zero square box!)
  p(ctx, hx - 15, hy, 30, 24, '#09040a');
  // Rounded stepped furry dome
  p(ctx, hx - 12, hy - 2, 24, 4, '#09040a');
  p(ctx, hx - 11, hy - 1, 22, 22, furDark);
  p(ctx, hx - 13, hy + 2, 26, 17, furMid);
  // Moonlight brow highlight & matted tuft streaks
  p(ctx, hx - 10, hy, 20, 4, furLight);
  p(ctx, hx - 6, hy - 1, 12, 2, furRim);
  // Flared pointed cheek-fur ruffs extending left & right!
  p(ctx, hx - 19, hy + 11, 6, 4, '#09040a');
  p(ctx, hx - 18, hy + 12, 5, 2, furLight);
  p(ctx, hx - 17, hy + 15, 5, 3, furMid);
  p(ctx, hx + 13, hy + 11, 6, 4, '#09040a');
  p(ctx, hx + 13, hy + 12, 5, 2, furLight);
  p(ctx, hx + 12, hy + 15, 5, 3, furMid);

  // 6d. Deep Hollow Shadow Eye Sockets + Burning Crimson Pinpricks + Wet Blood Tears!
  for (const side of [-1, 1]) {
    const ex = hx + side * 6;
    const ey = hy + 7;
    // Furrowed angry brow ridge
    p(ctx, ex - 4, ey - 4, 8, 2, '#09040a');
    p(ctx, ex - 3, ey - 3, 6, 1, furRim);
    // Deep sunken black orbital hollow
    p(ctx, ex - 4, ey - 2, 8, 6, '#030105');
    // Glowing crimson iris + 1px white predator glint locked onto player!
    p(ctx, ex - 2, ey, 4, 2, bloodBright);
    p(ctx, ex + (facing > 0 ? 1 : -1), ey, 1, 1, '#ffffff');
    // Streaming wet crimson blood tears coursing down through cheek fur!
    const dripH = 8 + ((tick * 3 + (side > 0 ? 4 : 0)) % 8);
    p(ctx, ex - 1, ey + 4, 2, dripH, bloodDark);
    p(ctx, ex, ey + 5, 1, Math.max(3, dripH - 3), bloodBright);
  }

  // 6e. Tapered Snarling Furry Wolf Snout + Wide Ripped Jaw Packed with Sharp Fangs!
  const snoutX = hx + facing * 2;
  const snoutY = hy + 13;
  // Upper furry muzzle bridge + dark wolf nose
  p(ctx, snoutX - 8, snoutY, 16, 6, furLight);
  p(ctx, snoutX - 6, snoutY + 1, 12, 4, furRim);
  p(ctx, snoutX - 3, snoutY + 1, 6, 3, '#09040a'); // dark wolf nose
  p(ctx, snoutX - 2, snoutY + 1, 2, 1, '#64748b'); // wet nose glint
  // Unhinged snarling crimson jaw & jagged ivory fangs!
  const jawOpen = mode === 'execute_loom' ? 7 : 6 + (tick % 2) * 3;
  p(ctx, snoutX - 9, snoutY + 5, 18, jawOpen + 2, '#09040a');
  p(ctx, snoutX - 7, snoutY + 6, 14, jawOpen, '#3b0712');
  // Upper & lower needle-sharp wolf canines + fangs
  p(ctx, snoutX - 7, snoutY + 5, 2, 4, '#f8fafc'); // left upper canine
  p(ctx, snoutX + 5, snoutY + 5, 2, 4, '#f8fafc'); // right upper canine
  p(ctx, snoutX - 3, snoutY + 5, 2, 2, '#e2e8f0');
  p(ctx, snoutX + 1, snoutY + 5, 2, 2, '#e2e8f0');
  p(ctx, snoutX - 5, snoutY + 5 + jawOpen - 3, 2, 3, '#f8fafc'); // lower canine
  p(ctx, snoutX + 3, snoutY + 5 + jawOpen - 3, 2, 3, '#f8fafc');
  // Dripping crimson saliva from jaws
  p(ctx, snoutX - 2, snoutY + 6 + jawOpen, 2, 5 + (tick % 3), bloodBright);
  p(ctx, snoutX + 4, snoutY + 6 + jawOpen, 1, 4, bloodDark);

  ctx.restore();
}

/**
 * Render the blood trail, roaring Koi-grade horror Furry stalker, classic pixel-horror
 * restricted flashlight cone darkness, proximity red pulse, and escape cue!
 */
export function renderHorrorChaseOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  chase: HorrorChaseState,
  playerX: number,
  playerY: number
): void {
  // Hide live chase overlay once caught so the in-scene execution takes over cleanly (zero duplicate monster!)
  if (chase.phase === 'idle' || chase.phase === 'caught') return;

  ctx.save();

  // 1. Floor crimson blood-trail drops left by the pursuer
  for (const drop of chase.bloodDrops) {
    ctx.fillStyle = `rgba(136, 19, 55, ${drop.alpha.toFixed(2)})`;
    ctx.fillRect(drop.x, drop.y, drop.w, drop.h);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.55)';
    ctx.fillRect(drop.x + 1, drop.y, Math.max(1, drop.w - 2), 1);
  }

  // 2. Render the Koi-grade Corrupted Horror Furry Stag-Wolf Wraith
  const emergeFrac =
    chase.phase === 'emerging'
      ? Math.min(1, chase.elapsed / Math.max(0.1, chase.emergeDur))
      : 1;
  drawKoiHorrorFurryWraith(ctx, chase.x, chase.y + 14, {
    kind: chase.kind,
    facing: chase.facing,
    t,
    scale: 1.04,
    emergeFrac,
    mode: 'stalk',
  });

  // 3. Classic Indie Pixel Horror Restricted Flashlight Cone Darkness!
  const flicker =
    Math.sin(t * 31.4) * Math.sin(t * 11.7) > 0.72 ? 0.16 : 0;
  const coneRadius = Math.max(
    78,
    132 - chase.proximity * 38 - flicker * 42
  );
  const darkAlpha = Math.min(0.88, 0.62 + chase.proximity * 0.22 + flicker);

  const grad = ctx.createRadialGradient(
    Math.round(playerX),
    Math.round(playerY - 14),
    Math.round(coneRadius * 0.34),
    Math.round(playerX),
    Math.round(playerY - 14),
    Math.round(coneRadius * 2.15)
  );
  grad.addColorStop(0, 'rgba(6, 2, 8, 0)');
  grad.addColorStop(0.55, `rgba(10, 2, 8, ${(darkAlpha * 0.52).toFixed(3)})`);
  grad.addColorStop(1, `rgba(5, 1, 6, ${darkAlpha.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 4. Proximity blood-edge panic pulse
  const pulse =
    (0.18 + chase.proximity * 0.48) * (0.65 + 0.35 * Math.sin(t * (7 + chase.proximity * 10)));
  const edgeW = 18 + Math.round(chase.proximity * 18);
  ctx.fillStyle = `rgba(185, 28, 28, ${pulse.toFixed(3)})`;
  ctx.fillRect(0, 0, w, edgeW);
  ctx.fillRect(0, h - edgeW, w, edgeW);
  ctx.fillRect(0, edgeW, edgeW, h - edgeW * 2);
  ctx.fillRect(w - edgeW, edgeW, edgeW, h - edgeW * 2);

  // 5. Pulsing Escape Door Arrows at far left & far right edges
  const arrowPulse = 0.55 + 0.45 * Math.sin(t * 10);
  ctx.fillStyle = `rgba(16, 185, 129, ${(0.88 * arrowPulse).toFixed(3)})`;
  ctx.font = 'bold 11px "Microsoft YaHei", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('◀ 逃离房门!', 12, Math.round(h * 0.56));
  ctx.textAlign = 'right';
  ctx.fillText('逃离房门! ▶', w - 12, Math.round(h * 0.56));

  // 6. Urgent top-center panic strip
  const bw = 348;
  const bx = Math.round((w - bw) / 2);
  ctx.fillStyle = 'rgba(28, 4, 10, 0.92)';
  ctx.fillRect(bx, 10, bw, 26);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(bx, 10, bw, 2);
  ctx.fillRect(bx, 34, bw, 2);
  ctx.fillRect(bx, 10, 2, 26);
  ctx.fillRect(bx + bw - 2, 10, 2, 26);

  ctx.fillStyle = '#fecaca';
  ctx.font = 'bold 11px "Microsoft YaHei", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(chase.bannerText, w / 2, 23);

  ctx.restore();
}
