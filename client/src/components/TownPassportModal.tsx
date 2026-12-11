import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Lock, Sparkles, Stamp, Trophy, X } from 'lucide-react';
import {
  PET_SPECIES_OPTIONS,
  SPECIES_OPTIONS,
  type CharacterConfig,
  type PetConfig,
} from '../lib/character';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import { soundEngine } from '../lib/sound';
import {
  PASSPORT_TITLES,
  computePassportProfile,
  saveEquippedTitleId,
  type PassportProfile,
  type PassportRadarAxis,
  type PassportTitleDef,
  type PassportTitleId,
} from '../lib/townPassport';

export interface TownPassportModalProps {
  open: boolean;
  character: CharacterConfig;
  pet: PetConfig;
  onClose: () => void;
  onOpenBackup?: () => void;
}

const PORTRAIT_LOGICAL_W = 112;
const PORTRAIT_LOGICAL_H = 68;
const PORTRAIT_SCALE = 2;

const RADAR_W = 260;
const RADAR_H = 230;

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * Draws a crisp Stardew sunlit cabin-porch pixel backdrop for the character & pet portrait.
 */
function drawPassportPortraitBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeMs: number
) {
  // Warm golden morning sky bands
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(0, 0, w, 16);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 16, w, 14);
  ctx.fillStyle = '#fed7aa';
  ctx.fillRect(0, 30, w, 12);

  // Soft pixel sun disc
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(w - 22, 6, 10, 10);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(w - 21, 7, 8, 8);

  // Drifting pixel clouds
  const cloudShift = Math.floor(timeMs / 900) % (w + 30);
  const cx1 = (14 + cloudShift) % (w + 24) - 12;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx1, 8, 16, 4);
  ctx.fillRect(cx1 + 3, 6, 10, 2);

  const cx2 = (66 + Math.floor(cloudShift * 0.6)) % (w + 24) - 12;
  ctx.fillStyle = '#fff7ed';
  ctx.fillRect(cx2, 16, 12, 3);
  ctx.fillRect(cx2 + 2, 14, 7, 2);

  // Distant emerald hills
  ctx.fillStyle = '#86efac';
  ctx.fillRect(0, 34, w, 10);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(0, 37, 42, 7);
  ctx.fillRect(58, 36, 54, 8);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(0, 41, w, 5);

  // Cozy wooden porch deck floor
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 45, w, 23);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 46, w, 4);
  ctx.fillRect(0, 52, w, 4);
  ctx.fillRect(0, 58, w, 4);
  ctx.fillRect(0, 64, w, 4);

  // Plank seam details
  ctx.fillStyle = '#78350f';
  ctx.fillRect(0, 45, w, 1);
  ctx.fillRect(0, 50, w, 1);
  ctx.fillRect(0, 56, w, 1);
  ctx.fillRect(0, 62, w, 1);

  // Tiny porch flowers
  const sway = Math.floor(timeMs / 500) % 2;
  ctx.fillStyle = '#15803d';
  ctx.fillRect(8, 41, 2, 4);
  ctx.fillRect(w - 11, 41, 2, 4);
  ctx.fillStyle = '#fb7185';
  ctx.fillRect(7 + sway, 39, 4, 2);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(w - 12 - sway, 39, 4, 2);

  // Twinkling pixel star motes
  const twinkle = Math.floor(timeMs / 360) % 3;
  if (twinkle !== 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(18, 22, 1, 1);
    ctx.fillRect(92, 24, 1, 1);
  }
  if (twinkle !== 1) {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(54, 12, 1, 1);
  }
}

/**
 * Renders the crisp 260x230 6-Axis Radar Chart on canvas with smooth fill animation.
 */
function drawPassportRadarChart(
  ctx: CanvasRenderingContext2D,
  axes: readonly PassportRadarAxis[],
  progress: number,
  pulsePhase: number
) {
  const w = RADAR_W;
  const h = RADAR_H;
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2 + 2;
  const radius = 64;
  const count = axes.length || 6;
  const startAngle = -Math.PI / 2;

  const getVertex = (index: number, r: number): [number, number] => {
    const angle = startAngle + (index * Math.PI * 2) / count;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  };

  // 1. Soft parchment backdrop octagon disc
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const [vx, vy] = getVertex(i, radius);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(254, 243, 199, 0.55)';
  ctx.fill();

  // 2. Concentric hexagonal grid rings (25%, 50%, 75%, 100%)
  const rings = [0.25, 0.5, 0.75, 1];
  for (let ri = 0; ri < rings.length; ri++) {
    const ringR = radius * rings[ri];
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const [vx, vy] = getVertex(i, ringR);
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.strokeStyle =
      ri === rings.length - 1
        ? 'rgba(146, 64, 14, 0.55)'
        : 'rgba(146, 64, 14, 0.22)';
    ctx.lineWidth = ri === rings.length - 1 ? 1.5 : 1;
    ctx.stroke();
  }

  // 3. Radial spokes from center to each vertex
  for (let i = 0; i < count; i++) {
    const [vx, vy] = getVertex(i, radius);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(vx, vy);
    ctx.strokeStyle = 'rgba(146, 64, 14, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Center pin dot
  ctx.beginPath();
  ctx.arc(cx, cy, 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(146, 64, 14, 0.45)';
  ctx.fill();

  // 4. Animated Data Polygon (minimum visual floor 8% so even newcomers see a crisp golden star)
  const animT = easeOutCubic(progress);
  const dataPoints: Array<[number, number]> = axes.map((axis, i) => {
    const ratio = Math.max(0.08, axis.score / 100) * animT;
    return getVertex(i, radius * ratio);
  });

  if (dataPoints.length > 0) {
    const polyGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    polyGrad.addColorStop(0, 'rgba(251, 191, 36, 0.52)');
    polyGrad.addColorStop(0.65, 'rgba(245, 158, 11, 0.36)');
    polyGrad.addColorStop(1, 'rgba(217, 119, 6, 0.24)');

    ctx.beginPath();
    dataPoints.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = polyGrad;
    ctx.fill();

    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Inner bright highlight rim
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.75)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Crisp ringed vertex markers
    const pulseR = 3.2 + Math.sin(pulsePhase) * 0.5;
    for (let i = 0; i < dataPoints.length; i++) {
      const [px, py] = dataPoints[i];
      ctx.beginPath();
      ctx.arc(px, py, pulseR + 1.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  // 5. Crisp Vertex Labels + Scores around the hexagon
  ctx.textBaseline = 'middle';
  for (let i = 0; i < count; i++) {
    const axis = axes[i];
    const angle = startAngle + (i * Math.PI * 2) / count;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    let lx = cx + cosA * (radius + 20);
    let ly = cy + sinA * (radius + 17);

    if (Math.abs(cosA) < 0.2) {
      ctx.textAlign = 'center';
      ly = sinA < 0 ? cy - radius - 22 : cy + radius + 21;
    } else if (cosA > 0) {
      ctx.textAlign = 'left';
      lx = cx + cosA * (radius + 12);
      ly = cy + sinA * (radius + 13);
    } else {
      ctx.textAlign = 'right';
      lx = cx + cosA * (radius + 12);
      ly = cy + sinA * (radius + 13);
    }

    // Clamp cleanly inside 260x230 viewport
    lx = Math.max(6, Math.min(w - 6, lx));
    ly = Math.max(14, Math.min(h - 16, ly));

    ctx.font =
      '700 11px ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#451a03';
    ctx.fillText(axis.label, lx, ly - 5);

    ctx.font =
      '800 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.fillStyle = axis.score >= 70 ? '#b45309' : '#78350f';
    ctx.fillText(`${axis.score} pt`, lx, ly + 8);
  }
}

export function TownPassportModal({
  open,
  character,
  pet,
  onClose,
  onOpenBackup,
}: TownPassportModalProps) {
  const [profile, setProfile] = useState<PassportProfile>(() =>
    computePassportProfile()
  );
  const [equipToast, setEquipToast] = useState<string | null>(null);
  const [selectedAxisKey, setSelectedAxisKey] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const portraitCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const refreshProfile = useCallback(() => {
    setProfile(computePassportProfile());
  }, []);

  // Recompute live data whenever the Passport opens or storage updates
  useEffect(() => {
    if (!open) return;
    refreshProfile();

    const handleRefresh = () => refreshProfile();
    window.addEventListener('storage', handleRefresh);
    window.addEventListener('dongdong:equipped-title-changed', handleRefresh);
    return () => {
      window.removeEventListener('storage', handleRefresh);
      window.removeEventListener(
        'dongdong:equipped-title-changed',
        handleRefresh
      );
    };
  }, [open, refreshProfile]);

  // ESC key dismissal (only close if no child/overlay dialog is stacked above)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Escape') return;
      const openDialogs = document.querySelectorAll('[role="dialog"]');
      if (
        openDialogs.length > 0 &&
        dialogRef.current &&
        openDialogs[openDialogs.length - 1] !== dialogRef.current
      ) {
        return;
      }
      soundEngine.playClick();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Cleanup toast timer
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Animated Pixel Character + Pet Portrait Canvas
  useEffect(() => {
    if (!open) return;
    const canvas = portraitCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const render = (now: number) => {
      ctx.save();
      ctx.setTransform(PORTRAIT_SCALE, 0, 0, PORTRAIT_SCALE, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, PORTRAIT_LOGICAL_W, PORTRAIT_LOGICAL_H);

      drawPassportPortraitBackdrop(
        ctx,
        PORTRAIT_LOGICAL_W,
        PORTRAIT_LOGICAL_H,
        now
      );
      drawWorldCharacter(ctx, 38, 60, character, 'right', false, now, false);
      drawWorldPet(ctx, 78, 60, pet, 'left', 'happy', now);

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, character, pet]);

  // Animated 260x230 6-Axis Radar Chart Canvas
  useEffect(() => {
    if (!open) return;
    const canvas = radarCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = RADAR_W * dpr;
    canvas.height = RADAR_H * dpr;

    const startedAt = performance.now();
    const animDurationMs = 680;
    let rafId = 0;

    const renderRadar = (now: number) => {
      const elapsed = now - startedAt;
      const progress = Math.min(1, elapsed / animDurationMs);
      const pulsePhase = elapsed / 520;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawPassportRadarChart(ctx, profile.axes, progress, pulsePhase);
      ctx.restore();

      rafId = window.requestAnimationFrame(renderRadar);
    };

    rafId = window.requestAnimationFrame(renderRadar);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, profile.axes]);

  const titleStates = useMemo(() => {
    return PASSPORT_TITLES.map((def) => ({
      def,
      unlocked: def.isUnlocked(),
      equipped: profile.equippedTitle.id === def.id,
    }));
  }, [profile]);

  const speciesMeta = useMemo(
    () => SPECIES_OPTIONS.find((s) => s.id === character.species),
    [character.species]
  );

  const petSpeciesMeta = useMemo(
    () => PET_SPECIES_OPTIONS.find((s) => s.id === pet.species),
    [pet.species]
  );

  const nextRankProgressPct = useMemo(() => {
    const { minScore, nextScore } = profile.rankMeta;
    if (nextScore === null) return 100;
    const span = Math.max(1, nextScore - minScore);
    return Math.max(
      0,
      Math.min(100, Math.round(((profile.totalScore - minScore) / span) * 100))
    );
  }, [profile]);

  const activeAxisInfo = useMemo(() => {
    if (!selectedAxisKey) return null;
    return profile.axes.find((a) => a.key === selectedAxisKey) ?? null;
  }, [profile.axes, selectedAxisKey]);

  const handleEquipTitle = useCallback(
    (title: PassportTitleDef, unlocked: boolean) => {
      if (!unlocked) {
        soundEngine.playClick();
        return;
      }
      if (profile.equippedTitle.id === title.id) {
        soundEngine.playClick();
        return;
      }
      const savedId: PassportTitleId = saveEquippedTitleId(title.id);
      if (savedId === title.id) {
        soundEngine.playSecretUnlock();
        refreshProfile();
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        setEquipToast(`已佩戴专属称号「${title.emoji} ${title.name}」`);
        toastTimerRef.current = window.setTimeout(() => {
          setEquipToast(null);
          toastTimerRef.current = null;
        }, 2600);
      }
    },
    [profile.equippedTitle.id, refreshProfile]
  );

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="东东小镇全站冒险者护照"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Illustrated Stardew Leather-Bound Passport Book Frame */}
      <div
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden border-[4px] border-[#c68a28]"
        style={{
          background:
            'linear-gradient(180deg, #542817 0%, #3d1b0e 22%, #2f140a 100%)',
          boxShadow:
            '0 24px 64px rgba(0, 0, 0, 0.78), inset 0 0 0 2px rgba(254, 240, 138, 0.32)',
        }}
      >
        {/* Decorative Brass Corner Rivets */}
        <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />

        {/* ==================== Leather Cover Header ==================== */}
        <div
          className="relative px-4 sm:px-6 py-3.5 border-b-2 border-[#b4741a]/75 shrink-0"
          style={{
            background:
              'linear-gradient(135deg, #632f1a 0%, #482011 55%, #37160b 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-[#fde047] via-[#f59e0b] to-[#b45309] border-2 border-[#fef08a] shrink-0 text-xl">
                🪪
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-xl font-black tracking-wide text-[#fef3c7] truncate">
                    东东小镇 · 全站冒险者护照
                  </h2>
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#fbbf24]/20 text-[#fde68a] border border-[#fbbf24]/50">
                    <Stamp className="w-3 h-3" />
                    DONGDONG GUILD PASSPORT
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-[#e7c79a]/90 truncate">
                  25 款游戏 &amp; {profile.achievementsTotal} 项成就六维认证 · 9 种福瑞物种 / 8 种宠物 · {profile.totalTitleCount} 款荣耀称号
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onOpenBackup && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenBackup();
                  }}
                  title="打开全站 JSON 存档备份舱（导出 / 导入全站进度）"
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#f59e0b]/80 bg-[#5a2d12] px-3 py-1.5 text-xs font-black text-[#fef08a] shadow-sm transition hover:bg-[#78350f] cursor-pointer"
                >
                  <span>💾</span>
                  <span>存档备份舱</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#2a120a]/85 hover:bg-[#7c2d12] text-[#fde68a] border-2 border-[#b4741a]/75 hover:border-[#fbbf24] transition-colors cursor-pointer shrink-0"
                aria-label="关闭冒险者护照"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* ==================== Open Two-Page Leather Passport Spread ==================== */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          <div
            className="relative grid grid-cols-1 lg:grid-cols-2 rounded-xl overflow-hidden border-2 border-[#a16207]/80"
            style={{
              background:
                'linear-gradient(180deg, #fdf6e3 0%, #f7ebd0 52%, #efe0be 100%)',
            }}
          >
            {/* Central Stitched Book Spine (Desktop) */}
            <div
              className="hidden lg:block pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-5 z-10"
              style={{
                background:
                  'linear-gradient(90deg, rgba(120,53,15,0) 0%, rgba(120,53,15,0.22) 45%, rgba(69,26,3,0.34) 50%, rgba(120,53,15,0.22) 55%, rgba(120,53,15,0) 100%)',
              }}
            />

            {/* ==================== LEFT PAGE: Portrait, Rank Crest, Ribbon & 6-Axis Radar ==================== */}
            <section className="relative p-4 sm:p-5 lg:pr-6 flex flex-col gap-3.5 border-b-2 lg:border-b-0 lg:border-r border-[#d4b581]/80">
              {/* Page Corner Label */}
              <div className="flex items-center justify-between text-[11px] font-bold text-[#92400e]/85 border-b border-dashed border-[#c8a26a] pb-1.5">
                <span className="tracking-wider">PAGE 01 · 冒险者档案</span>
                <span className="font-mono text-[10px] text-[#78350f]">
                  NO. DD-{String(profile.totalScore).padStart(3, '0')}
                </span>
              </div>

              {/* Portrait Canvas + Identity Card */}
              <div className="flex flex-col sm:flex-row items-center sm:items-stretch gap-3.5">
                {/* Side-by-Side Pixel Character & Pet Canvas Frame */}
                <div className="relative shrink-0 p-1.5 rounded-xl bg-[#fffbeb] border-2 border-[#b4741a] shadow-sm">
                  <canvas
                    ref={portraitCanvasRef}
                    width={PORTRAIT_LOGICAL_W * PORTRAIT_SCALE}
                    height={PORTRAIT_LOGICAL_H * PORTRAIT_SCALE}
                    className="block w-[224px] max-w-full h-[136px] rounded-lg border border-[#78350f]/40"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  {/* Official Wax-Ink Passport Stamp */}
                  <div className="pointer-events-none absolute -bottom-2 -right-2 px-1.5 py-0.5 rounded-full bg-[#b91c1c] text-[#fef2f2] border border-[#fca5a5] text-[9px] font-black tracking-wider rotate-[-8deg]">
                    东东认证
                  </div>
                </div>

                {/* Nickname + Golden Explorer Rank Crest */}
                <div className="flex-1 w-full flex flex-col justify-between gap-2 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#92400e]/80">
                        ADVENTURER
                      </div>
                      <h3 className="text-base sm:text-lg font-black text-[#451a03] truncate">
                        {character.nickname}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] font-semibold text-[#78350f]">
                        <span>
                          {speciesMeta?.emoji ?? '🧑'}{' '}
                          {speciesMeta?.label ?? '旅人'}
                        </span>
                        <span className="text-[#c0955a]">·</span>
                        <span>
                          {petSpeciesMeta?.emoji ?? '🐾'} {pet.name} Lv.
                          {profile.petLevel}
                        </span>
                      </div>
                    </div>

                    {/* Explorer Rank Golden Crest */}
                    <div
                      className="shrink-0 flex flex-col items-center justify-center w-14 h-14 rounded-xl border-2"
                      style={{
                        background:
                          'linear-gradient(145deg, #fef08a 0%, #f59e0b 55%, #b45309 100%)',
                        borderColor: '#78350f',
                      }}
                      title={`探险等级：${profile.rank} · ${profile.rankMeta.label}`}
                    >
                      <span className="text-[8px] font-black tracking-wider text-[#451a03]/85 leading-none">
                        RANK
                      </span>
                      <span className="text-xl font-black text-[#451a03] leading-tight tracking-tight">
                        {profile.rank}
                      </span>
                    </div>
                  </div>

                  {/* Rank Title & Score Bar */}
                  <div className="rounded-lg bg-[#fef9e7]/90 border border-[#d6b278] px-2.5 py-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#78350f]">
                      <span className="flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-[#d97706]" />
                        {profile.rankMeta.label}
                      </span>
                      <span className="font-mono font-black text-[#92400e]">
                        {profile.totalScore} / {profile.maxScore}
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full rounded-full bg-[#e7d4b1] overflow-hidden border border-[#caa46b]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${nextRankProgressPct}%`,
                          background:
                            'linear-gradient(90deg, #f59e0b 0%, #fbbf24 60%, #fde047 100%)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Active Equipped Title Ribbon */}
              <div
                className="relative flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border-2"
                style={{
                  backgroundColor: profile.equippedTitle.bg,
                  borderColor: profile.equippedTitle.color,
                  color: profile.equippedTitle.color,
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg leading-none shrink-0">
                    {profile.equippedTitle.emoji}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold opacity-80 leading-none">
                      当前佩戴称号
                    </div>
                    <div className="text-sm sm:text-base font-black tracking-wide truncate mt-0.5">
                      {profile.equippedTitle.name}
                    </div>
                  </div>
                </div>
                <span
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border"
                  style={{
                    borderColor: profile.equippedTitle.color,
                    backgroundColor: 'rgba(255, 255, 255, 0.72)',
                  }}
                >
                  <Sparkles className="w-3 h-3" />
                  佩戴中
                </span>
              </div>

              {/* Live Honey Coins & Global Achievement Count */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#fffbeb] border border-[#d6b278]">
                  <span className="text-xl leading-none">🍯</span>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-[#92400e]/85">
                      蜜罐币余额
                    </div>
                    <div className="text-sm sm:text-base font-black text-[#451a03] tabular-nums">
                      {profile.honeyCoins.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#fffbeb] border border-[#d6b278]">
                  <div className="w-7 h-7 rounded-lg bg-[#fef3c7] border border-[#f59e0b]/70 flex items-center justify-center shrink-0">
                    <Trophy className="w-4 h-4 text-[#b45309]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-[#92400e]/85">
                      全站成就进度
                    </div>
                    <div className="text-sm sm:text-base font-black text-[#451a03] tabular-nums">
                      {profile.achievementsUnlocked} /{' '}
                      {profile.achievementsTotal}
                    </div>
                  </div>
                </div>
              </div>

              {/* Crisp 260 x 230 6-Axis Explorer Radar Chart */}
              <div className="rounded-xl bg-[#fffbeb]/90 border-2 border-[#d4af73] p-3 flex flex-col items-center">
                <div className="w-full flex flex-wrap items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-black text-[#5c2b12] flex items-center gap-1.5">
                    <span>🧭</span>
                    六维探险能力雷达
                  </span>
                  <span className="text-[10px] font-bold text-[#92400e]">
                    满分 600 · 点击下方维度查看明细
                  </span>
                </div>

                <canvas
                  ref={radarCanvasRef}
                  width={RADAR_W}
                  height={RADAR_H}
                  className="block w-[260px] max-w-full h-auto aspect-[260/230]"
                  aria-label="六维探险能力雷达图"
                />

                {/* Interactive 6-Pillar Compact Strip */}
                <div className="w-full grid grid-cols-2 sm:grid-cols-3 gap-1.5 mt-1">
                  {profile.axes.map((axis) => {
                    const isSelected = selectedAxisKey === axis.key;
                    return (
                      <button
                        key={axis.key}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedAxisKey(isSelected ? null : axis.key);
                        }}
                        className={`flex items-center justify-between px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#fef3c7] border-[#d97706] text-[#78350f]'
                            : 'bg-[#fdf6e3] border-[#dfc08d] text-[#5c2b12] hover:bg-[#fef3c7]/70'
                        }`}
                      >
                        <span className="truncate">
                          {axis.emoji} {axis.label}
                        </span>
                        <span className="font-mono font-black text-[#b45309] ml-1">
                          {axis.score}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeAxisInfo && (
                  <div className="w-full mt-2 px-2.5 py-1.5 rounded-lg bg-[#fef3c7] border border-[#e5b869] text-[11px] font-semibold text-[#78350f] flex items-center justify-between gap-2">
                    <span>
                      {activeAxisInfo.emoji} {activeAxisInfo.label}：
                      {activeAxisInfo.detail}
                    </span>
                    <span className="font-mono font-black text-[#b45309] shrink-0">
                      {activeAxisInfo.score}/100
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* ==================== RIGHT PAGE: 12 Unlockable Adventurer Title Cabinet ==================== */}
            <section className="relative p-4 sm:p-5 lg:pl-6 flex flex-col gap-3">
              {/* Page Corner Label */}
              <div className="flex items-center justify-between text-[11px] font-bold text-[#92400e]/85 border-b border-dashed border-[#c8a26a] pb-1.5">
                <span className="tracking-wider">PAGE 02 · 荣耀称号徽章柜</span>
                <span className="font-mono text-[10px] text-[#78350f]">
                  已解锁 {profile.unlockedTitleCount} / {profile.totalTitleCount}
                </span>
              </div>

              {/* Cabinet Heading */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-[#451a03] flex items-center gap-1.5">
                    <span>🏷️</span>
                    <span>12 款专属称号徽章柜</span>
                  </h3>
                  <p className="text-[11px] text-[#78350f]/90 mt-0.5">
                    解锁小镇各大玩法即可点亮限定徽章，点击即可切换佩戴
                  </p>
                </div>
                <div className="shrink-0 px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#d97706]/70 text-xs font-black text-[#92400e] tabular-nums">
                  {profile.unlockedTitleCount} / {profile.totalTitleCount}
                </div>
              </div>

              {/* Equip Confirmation Toast */}
              {equipToast && (
                <div className="px-3 py-1.5 rounded-lg bg-[#fef08a] border border-[#ca8a04] text-xs font-extrabold text-[#713f12] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#b45309] shrink-0" />
                  <span>{equipToast}</span>
                </div>
              )}

              {/* 12 Title Badge Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {titleStates.map(({ def, unlocked, equipped }) => (
                  <div
                    key={def.id}
                    className={`relative rounded-xl p-2.5 border-2 flex flex-col justify-between gap-2 transition-all ${
                      equipped
                        ? 'bg-[#fffbeb] border-[#d97706]'
                        : unlocked
                          ? 'bg-[#fffdf7] border-[#d6b278] hover:border-[#b45309]'
                          : 'bg-[#f3e6cc]/75 border-dashed border-[#c7aa7c] opacity-85'
                    }`}
                  >
                    {/* Badge Pill + Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0 border ${
                            unlocked ? '' : 'grayscale opacity-60'
                          }`}
                          style={
                            unlocked
                              ? {
                                  backgroundColor: def.bg,
                                  borderColor: def.color,
                                }
                              : {
                                  backgroundColor: '#e7dac0',
                                  borderColor: '#bfa47a',
                                }
                          }
                        >
                          {def.emoji}
                        </span>
                        <div className="min-w-0">
                          <div
                            className="text-xs sm:text-[13px] font-black truncate"
                            style={{
                              color: unlocked ? def.color : '#785a3a',
                            }}
                          >
                            {def.name}
                          </div>
                          <div className="text-[10px] font-semibold text-[#855830]/85 leading-snug mt-0.5">
                            {unlocked ? '已点亮荣耀徽章' : def.unlockHint}
                          </div>
                        </div>
                      </div>

                      {!unlocked && (
                        <Lock className="w-3.5 h-3.5 text-[#9a784d] shrink-0 mt-0.5" />
                      )}
                    </div>

                    {/* Action Row */}
                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => handleEquipTitle(def, unlocked)}
                        className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 border transition-all cursor-pointer ${
                          equipped
                            ? 'bg-gradient-to-r from-[#fde047] via-[#facc15] to-[#f59e0b] text-[#451a03] border-[#b45309]'
                            : 'bg-gradient-to-r from-[#fef3c7] to-[#fde68a] hover:from-[#fde68a] hover:to-[#fcd34d] text-[#78350f] border-[#d97706]/70'
                        }`}
                      >
                        {equipped ? (
                          <span>✓ 佩戴中</span>
                        ) : (
                          <span>✨ 佩戴称号</span>
                        )}
                      </button>
                    ) : (
                      <div className="w-full py-1 px-2 rounded-lg bg-[#e9d9ba]/80 border border-[#cbb084] text-[10px] font-bold text-[#7c5c36] text-center">
                        🔒 达成条件后自动解锁
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* ==================== Leather Footer Strip ==================== */}
        <div className="px-4 sm:px-6 py-2.5 border-t border-[#8b541d]/70 bg-[#32150b] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#e7c79a]/90 shrink-0">
          <span>
            💡 提示：佩戴中的称号会自动保存，按{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-[#4e2413] border border-[#a16207] text-[#fef08a] font-mono text-[10px]">
              ESC
            </kbd>{' '}
            可随时合上护照
          </span>
          <span className="font-bold text-[#fde68a]">
            {profile.petBondEmoji} 萌宠羁绊：{profile.petBondTitle}（Lv.
            {profile.petLevel}）
          </span>
        </div>
      </div>
    </div>
  );
}
