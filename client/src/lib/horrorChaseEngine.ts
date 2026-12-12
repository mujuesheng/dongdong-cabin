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
// 16-Bit Pixel-Art Rendering: Blood-Eyed Roaring Stalker + Flashlight Darkness
// Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect!
// ----------------------------------------------------------------------------

function drawPixelMonsterSprite(
  ctx: CanvasRenderingContext2D,
  chase: HorrorChaseState,
  t: number
): void {
  const emergeScale =
    chase.phase === 'emerging'
      ? Math.min(1, chase.elapsed / Math.max(0.1, chase.emergeDur))
      : 1;

  // Uncanny low-FPS twitchy frame snap (updates pose at ~8fps while gliding smoothly!)
  const snapTick = Math.floor(t * 9);
  const twitchX = ((snapTick * 7) % 3) - 1;
  const stride = snapTick % 2 === 0 ? 4 : -4;
  const cx = Math.round(chase.x) + twitchX;
  const footY = Math.round(chase.y) + 12;

  ctx.save();
  if (chase.phase === 'emerging') {
    // Clip bottom while crawling out of the fireplace / drain!
    ctx.beginPath();
    ctx.rect(cx - 42, footY - 88, 84, Math.round(88 * emergeScale) + 6);
    ctx.clip();
  }

  // Dark blood-mist floor shadow
  ctx.fillStyle = 'rgba(10, 2, 6, 0.78)';
  ctx.fillRect(cx - 22, footY - 4, 44, 8);
  ctx.fillStyle = 'rgba(153, 27, 27, 0.55)';
  ctx.fillRect(cx - 16, footY - 2, 32, 4);

  // Towering gaunt soot-black / corpse-ash torso (elongated uncanny proportions!)
  const torsoTop = footY - 64;
  const cloakCol = chase.kind === 'abyss_crawler' ? '#08131d' : '#12080d';
  const ashSkin = chase.kind === 'abyss_crawler' ? '#cbd5e1' : '#e2e8f0';

  // Shredded trailing shadow legs / tendrils
  ctx.fillStyle = cloakCol;
  ctx.fillRect(cx - 13 + stride * 0.5, footY - 22, 9, 22);
  ctx.fillRect(cx + 4 - stride * 0.5, footY - 22, 9, 22);
  ctx.fillRect(cx - 16, torsoTop + 18, 32, 30);
  // Exposed gaunt rib-like pale scratches across chest
  ctx.fillStyle = '#475569';
  for (let r = 0; r < 4; r++) {
    ctx.fillRect(cx - 9, torsoTop + 23 + r * 5, 18, 2);
  }

  // Unnaturally long reaching clawed arms lunging toward player
  const reachDir = chase.facing;
  const armY = torsoTop + 20 + (snapTick % 2) * 2;
  ctx.fillStyle = cloakCol;
  ctx.fillRect(cx + reachDir * 10, armY, reachDir * 24, 6);
  ctx.fillRect(cx - reachDir * 14, armY + 5, -reachDir * 14, 5);
  // Blood-drenched claws at fingertips
  const clawTipX = cx + reachDir * 34;
  ctx.fillStyle = ashSkin;
  ctx.fillRect(clawTipX - 3, armY - 1, 6, 8);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(clawTipX + reachDir * 2, armY - 3, 4, 2);
  ctx.fillRect(clawTipX + reachDir * 3, armY + 1, 4, 2);
  ctx.fillRect(clawTipX + reachDir * 2, armY + 5, 4, 2);

  // Elongated crooked corpse-pale head tilted unnaturally
  const headX = cx + reachDir * 3;
  const headY = torsoTop - 16;
  ctx.fillStyle = '#09040a';
  ctx.fillRect(headX - 15, headY - 2, 30, 32);
  ctx.fillStyle = ashSkin;
  ctx.fillRect(headX - 13, headY, 26, 28);
  // Sunken hollow cheek shading
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(headX - 13, headY + 14, 5, 12);
  ctx.fillRect(headX + 8, headY + 14, 5, 12);

  // HUGE HOLLOW BLEEDING EYES POURING CRIMSON BLOOD TEARS!
  for (const side of [-1, 1]) {
    const ex = headX + side * 6;
    const ey = headY + 8;
    // Pitch-black orbital socket
    ctx.fillStyle = '#020104';
    ctx.fillRect(ex - 4, ey - 3, 8, 7);
    // Glowing blood-red sclera / pinpoint pupil locked on player
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(ex - 2, ey - 1, 4, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ex + (reachDir > 0 ? 0 : -1), ey, 2, 1);
    // Streaming blood tears pouring down cheeks!
    const tearLen = 10 + ((snapTick * 3 + (side > 0 ? 4 : 0)) % 9);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(ex - 1, ey + 4, 3, tearLen);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(ex, ey + 5, 1, Math.max(4, tearLen - 3));
  }

  // Roaring wide unhinged pixel jaw dripping crimson
  const jawH = 6 + (snapTick % 2) * 4;
  ctx.fillStyle = '#020104';
  ctx.fillRect(headX - 8, headY + 18, 16, jawH);
  ctx.fillStyle = '#f8fafc';
  for (let tx = -6; tx <= 4; tx += 4) {
    ctx.fillRect(headX + tx, headY + 18, 2, 2);
    ctx.fillRect(headX + tx + 1, headY + 18 + jawH - 2, 2, 2);
  }
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(headX - 3, headY + 18 + jawH, 2, 6);
  ctx.fillRect(headX + 2, headY + 18 + jawH, 2, 5);

  ctx.restore();
}

/**
 * Render the blood trail, roaring pixel monstrosity, classic RPG-horror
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
  if (chase.phase === 'idle') return;

  ctx.save();

  // 1. Floor crimson blood-trail drops left by the pursuer
  for (const drop of chase.bloodDrops) {
    ctx.fillStyle = `rgba(136, 19, 55, ${drop.alpha.toFixed(2)})`;
    ctx.fillRect(drop.x, drop.y, drop.w, drop.h);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.55)';
    ctx.fillRect(drop.x + 1, drop.y, Math.max(1, drop.w - 2), 1);
  }

  // 2. Render the towering blood-eyed roaring pixel monstrosity
  drawPixelMonsterSprite(ctx, chase, t);

  // 3. Classic Indie Pixel Horror Restricted Flashlight Cone Darkness!
  //    Darkens the entire room except a tight flickering visibility pool around the player
  //    (plus faint eerie crimson glow around the monster's bleeding eyes!)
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

  // 4. Proximity blood-edge panic pulse (red throbbing frame as monster closes in!)
  const pulse =
    (0.18 + chase.proximity * 0.48) * (0.65 + 0.35 * Math.sin(t * (7 + chase.proximity * 10)));
  const edgeW = 18 + Math.round(chase.proximity * 18);
  ctx.fillStyle = `rgba(185, 28, 28, ${pulse.toFixed(3)})`;
  ctx.fillRect(0, 0, w, edgeW);
  ctx.fillRect(0, h - edgeW, w, edgeW);
  ctx.fillRect(0, edgeW, edgeW, h - edgeW * 2);
  ctx.fillRect(w - edgeW, edgeW, edgeW, h - edgeW * 2);

  // 5. Pulsing Escape Door Arrows at far left & far right edges so player knows how to escape!
  const arrowPulse = 0.55 + 0.45 * Math.sin(t * 10);
  ctx.fillStyle = `rgba(16, 185, 129, ${(0.88 * arrowPulse).toFixed(3)})`;
  ctx.font = 'bold 11px "Microsoft YaHei", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('◀ 逃离房门!', 12, Math.round(h * 0.56));
  ctx.textAlign = 'right';
  ctx.fillText('逃离房门! ▶', w - 12, Math.round(h * 0.56));

  // 6. Urgent top-center panic strip (strictly high up at y=10 so it never blocks doors or character!)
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
