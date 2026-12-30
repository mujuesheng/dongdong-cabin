import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CloudRain, KeyRound, Music, Sparkles, Sun, Sunset, VolumeX } from 'lucide-react';
import { EDITION } from '../lib/editionConfig';
import { getFreshVisibleDialogs } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import type { CharacterConfig, PetConfig } from '../lib/character';
import { PixelCharacterSvg, PixelPetSvg } from './PixelSprites';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export type SkyMode = 'day' | 'sunset' | 'night';

interface PixelCabinExteriorProps {
  siteTitle: string;
  stats?: { noteCount: number; resourceCount: number; gameCount?: number };
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  onCycleSky: () => void;
  onEnterRoom: () => void;
  onOpenStudio: (tab?: 'character' | 'pet') => void;
}

interface FloatingDialogue {
  speaker: string;
  icon: PixelUiIconName;
  text: string;
}

export function PixelCabinExterior({
  siteTitle,
  stats,
  skyMode,
  character,
  pet,
  onCycleSky,
  onEnterRoom,
  onOpenStudio,
}: PixelCabinExteriorProps) {
  const navigate = useNavigate();
  const [entering, setEntering] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [musicOn, setMusicOn] = useState(soundEngine.bgmPlaying);
  const [dialogue, setDialogue] = useState<FloatingDialogue | null>(null);
  const [appleShaken, setAppleShaken] = useState(0);
  const enterTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (enterTimerRef.current !== null) {
        window.clearTimeout(enterTimerRef.current);
        enterTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!dialogue) return;
    const onEscapeCapture = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229 ||
        (typeof document !== 'undefined' && Boolean(document.fullscreenElement))
      ) {
        return;
      }
      if (getFreshVisibleDialogs().some((el) => !el.closest('[data-exterior-inline-dialog]'))) {
        return;
      }
      if (e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      soundEngine.playClick();
      setDialogue(null);
    };
    window.addEventListener('keydown', onEscapeCapture, true);
    return () => window.removeEventListener('keydown', onEscapeCapture, true);
  }, [dialogue]);

  const handleEnter = () => {
    if (entering) return;
    soundEngine.playDoorOpen();
    setEntering(true);
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current);
    }
    enterTimerRef.current = window.setTimeout(() => {
      enterTimerRef.current = null;
      onEnterRoom();
    }, 520);
  };

  const handleToggleMusic = () => {
    const playing = soundEngine.toggleBgm();
    setMusicOn(playing);
  };

  const palette = {
    day: {
      sky1: '#4993e8',
      sky2: '#75bdf7',
      sky3: '#b9e5ff',
      mountainFar: '#5c85b8',
      mountainNear: '#477865',
      grass1: '#59a64c',
      grass2: '#488f41',
      grass3: '#377334',
      water1: '#38bdf8',
      water2: '#0284c7',
      windowGlow: '#fef08a',
      ambient: 'transparent',
      ambientOpacity: 0,
    },
    sunset: {
      sky1: '#3b2868',
      sky2: '#a84b6e',
      sky3: '#f59f64',
      mountainFar: '#6b426c',
      mountainNear: '#4c4654',
      grass1: '#557d42',
      grass2: '#436636',
      grass3: '#314c29',
      water1: '#f59e0b',
      water2: '#b45309',
      windowGlow: '#fde047',
      ambient: '#fb923c',
      ambientOpacity: 0.12,
    },
    night: {
      sky1: '#0c1328',
      sky2: '#1a2346',
      sky3: '#2c3566',
      mountainFar: '#1f294d',
      mountainNear: '#19303b',
      grass1: '#234a3c',
      grass2: '#1a392f',
      grass3: '#122822',
      water1: '#1d4ed8',
      water2: '#1e3a8a',
      windowGlow: '#fde047',
      ambient: '#0f172a',
      ambientOpacity: 0.24,
    },
  }[skyMode];

  const weatherName = skyMode === 'day' ? '晴朗午后' : skyMode === 'sunset' ? '温柔黄昏' : '星空雨夜';

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#1a1410] ${
        entering ? 'anim-cabin-enter' : ''
      }`}
    >
      {/* FULLSCREEN PANORAMIC PIXEL WORLD (320 x 180) */}
      <svg
        viewBox="0 0 320 180"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="pixel-art block h-full w-full"
        role="img"
        aria-label={EDITION.isPureGame ? '福瑞小镇全景像素庭院' : '东东的小屋全景像素庭院'}
      >
        {/* ========== SKY ========== */}
        <rect x="0" y="0" width="320" height="36" fill={palette.sky1} />
        <rect x="0" y="36" width="320" height="30" fill={palette.sky2} />
        <rect x="0" y="66" width="320" height="28" fill={palette.sky3} />
        {/* Pixel dither strips */}
        {Array.from({ length: 80 }).map((_, i) => (
          <g key={i}>
            <rect x={i * 4} y="35" width="2" height="1" fill={palette.sky2} />
            <rect x={i * 4 + 2} y="36" width="2" height="1" fill={palette.sky1} />
            <rect x={i * 4} y="65" width="2" height="1" fill={palette.sky3} />
            <rect x={i * 4 + 2} y="66" width="2" height="1" fill={palette.sky2} />
          </g>
        ))}

        {/* Stars at sunset / night */}
        {skyMode !== 'day' && (
          <g>
            {[
              [18, 12], [44, 22], [72, 10], [104, 18], [136, 9], [172, 20],
              [210, 11], [244, 19], [286, 13], [302, 28], [58, 34], [192, 31],
            ].map(([sx, sy], i) => (
              <rect
                key={i}
                x={sx}
                y={sy}
                width={i % 3 === 0 ? 2 : 1}
                height={i % 3 === 0 ? 2 : 1}
                fill="#fef9c3"
                className="anim-twinkle"
                style={{ animationDelay: `${i * 0.32}s` }}
              />
            ))}
          </g>
        )}

        {/* Clickable Celestial Body (Sun / Sunset / Moon) */}
        <g
          className="pixel-hotspot"
          onMouseEnter={() => setHovered('sky')}
          onMouseLeave={() => setHovered(null)}
          onClick={() => {
            soundEngine.playClick();
            onCycleSky();
          }}
        >
          {skyMode === 'night' ? (
            <g>
              <rect x="252" y="16" width="14" height="14" fill="#fef08a" />
              <rect x="250" y="18" width="18" height="10" fill="#fef08a" />
              <rect x="254" y="14" width="10" height="18" fill="#fef08a" />
              <rect x="258" y="16" width="9" height="11" fill={palette.sky1} />
            </g>
          ) : skyMode === 'sunset' ? (
            <g>
              <rect x="238" y="54" width="24" height="16" fill="#fde047" />
              <rect x="241" y="51" width="18" height="20" fill="#facc15" />
              <rect x="245" y="54" width="10" height="10" fill="#fef9c3" />
            </g>
          ) : (
            <g>
              <rect x="248" y="15" width="14" height="14" fill="#fde047" />
              <rect x="251" y="12" width="8" height="20" fill="#fde047" />
              <rect x="245" y="18" width="20" height="8" fill="#fde047" />
              <rect x="251" y="18" width="8" height="8" fill="#fef9c3" />
            </g>
          )}
        </g>

        {/* Pixel Clouds */}
        <g className="anim-cloud-slow" opacity={skyMode === 'night' ? 0.25 : 0.92}>
          <rect x="28" y="20" width="28" height="6" fill="#ffffff" />
          <rect x="33" y="16" width="16" height="4" fill="#ffffff" />
          <rect x="37" y="14" width="8" height="2" fill="#ffffff" />
          <rect x="30" y="25" width="24" height="1" fill="#dbeafe" />
        </g>
        <g className="anim-cloud-fast" opacity={skyMode === 'night' ? 0.2 : 0.88}>
          <rect x="166" y="26" width="32" height="6" fill="#ffffff" />
          <rect x="172" y="22" width="18" height="4" fill="#ffffff" />
          <rect x="168" y="31" width="28" height="1" fill="#dbeafe" />
        </g>

        {/* ========== DISTANT MOUNTAINS & FOREST ========== */}
        <g fill={palette.mountainFar}>
          <polygon points="0,92 38,62 78,92" />
          <polygon points="56,92 108,56 164,92" />
          <polygon points="184,92 238,58 292,92" />
          <polygon points="262,92 308,64 320,76 320,92" />
        </g>
        <g fill={palette.mountainNear}>
          <rect x="0" y="84" width="320" height="16" />
          {[8, 22, 36, 52, 68, 86, 228, 244, 260, 278, 294, 308].map((tx, i) => (
            <g key={tx}>
              <rect x={tx} y={76 + (i % 3)} width="8" height="10" />
              <rect x={tx + 2} y={73 + (i % 3)} width="4" height="3" />
            </g>
          ))}
        </g>

        {/* ========== ROLLING PIXEL MEADOW GROUND ========== */}
        <rect x="0" y="96" width="320" height="84" fill={palette.grass1} />
        <rect x="0" y="128" width="320" height="52" fill={palette.grass2} />
        <rect x="0" y="158" width="320" height="22" fill={palette.grass3} />
        {/* Meadow texture tufts & wildflowers */}
        {[
          [16, 112, '#fef08a'], [34, 152, '#f9a8d4'], [92, 146, '#ffffff'],
          [214, 150, '#fef08a'], [258, 136, '#f9a8d4'], [290, 156, '#93c5fd'],
          [116, 166, '#fef08a'], [238, 168, '#ffffff'],
        ].map(([fx, fy, col], i) => (
          <g key={i}>
            <rect x={Number(fx)} y={Number(fy)} width="2" height="2" fill={String(col)} />
            <rect x={Number(fx)} y={Number(fy) + 2} width="1" height="2" fill="#1e4620" />
          </g>
        ))}

        {/* ========== SHIMMERING PIXEL POND (Left Meadow - Interactive!) ========== */}
        <g
          className="pixel-hotspot"
          onMouseEnter={() => setHovered('pond')}
          onMouseLeave={() => setHovered(null)}
          onClick={() => {
            soundEngine.playClick();
            setDialogue({
              speaker: '门前小池塘',
              icon: 'spring',
              text: '池水清澈见底，几条像素小鱼正在水草间游来游去……（以后可以在这里做一个像素钓鱼小游戏！）',
            });
          }}
        >
          {/* Sandy bank */}
          <rect x="14" y="124" width="66" height="28" fill="#c89f6b" />
          <rect x="20" y="121" width="54" height="34" fill="#c89f6b" />
          {/* Pond water */}
          <rect x="17" y="126" width="60" height="24" fill={palette.water2} />
          <rect x="22" y="123" width="50" height="30" fill={palette.water1} />
          {/* Shimmering pixel ripples */}
          <g className="anim-water">
            <rect x="26" y="130" width="10" height="1" fill="#e0f2fe" />
            <rect x="46" y="137" width="12" height="1" fill="#e0f2fe" />
            <rect x="32" y="144" width="9" height="1" fill="#bae6fd" />
          </g>
          {/* Lily pads */}
          <rect x="54" y="128" width="6" height="4" fill="#16a34a" />
          <rect x="57" y="129" width="2" height="2" fill="#f472b6" />
          <rect x="26" y="140" width="5" height="3" fill="#22c55e" />
          {/* Tiny wooden dock */}
          <rect x="66" y="133" width="16" height="7" fill="#8b5a2b" />
          <rect x="66" y="134" width="16" height="1" fill="#a47148" />
          <rect x="66" y="137" width="16" height="1" fill="#a47148" />
          <rect x="67" y="140" width="2" height="4" fill="#5c3420" />
        </g>

        {/* ========== WOODEN GARDEN FENCE ========== */}
        {[86, 94, 102, 214, 222, 230, 238].map((fx) => (
          <g key={fx}>
            <rect x={fx} y="108" width="3" height="11" fill="#9a6338" />
            <rect x={fx} y="107" width="3" height="1" fill="#c68b59" />
          </g>
        ))}
        <rect x="84" y="111" width="23" height="2" fill="#7c4d2b" />
        <rect x="84" y="115" width="23" height="2" fill="#7c4d2b" />
        <rect x="212" y="111" width="31" height="2" fill="#7c4d2b" />
        <rect x="212" y="115" width="31" height="2" fill="#7c4d2b" />

        {/* ========== LEFT PINE TREES ========== */}
        <g className="anim-sway">
          <rect x="40" y="96" width="6" height="16" fill="#6b4226" />
          <rect x="28" y="88" width="30" height="8" fill="#1e5631" />
          <rect x="31" y="80" width="24" height="8" fill="#276b3d" />
          <rect x="34" y="72" width="18" height="8" fill="#32824b" />
          <rect x="37" y="65" width="12" height="7" fill="#3e9a59" />
          <rect x="40" y="60" width="6" height="5" fill="#4db369" />
        </g>

        {/* ========== RIGHT INTERACTIVE APPLE TREE ========== */}
        <g
          className="pixel-hotspot anim-sway"
          style={{ animationDelay: '0.8s' }}
          onMouseEnter={() => setHovered('tree')}
          onMouseLeave={() => setHovered(null)}
          onClick={() => {
            soundEngine.playClick();
            const n = appleShaken + 1;
            setAppleShaken(n);
            setDialogue({
              speaker: '庭院苹果树',
              icon: 'autumn',
              text: `沙沙沙～ 摇晃了树干，掉下一颗甜滋滋的像素红苹果！(已收获 ${n} 颗苹果)`,
            });
          }}
        >
          <rect x="268" y="98" width="8" height="24" fill="#6b4226" />
          <rect x="270" y="98" width="2" height="24" fill="#8b5a2b" />
          <rect x="252" y="78" width="40" height="22" fill="#276b3d" />
          <rect x="256" y="70" width="32" height="12" fill="#34844c" />
          <rect x="262" y="65" width="20" height="7" fill="#469e5d" />
          {/* Pixel apples */}
          <rect x="260" y="82" width="4" height="4" fill="#ef4444" />
          <rect x="261" y="82" width="1" height="1" fill="#fecaca" />
          <rect x="277" y="77" width="4" height="4" fill="#ef4444" />
          <rect x="282" y="89" width="4" height="4" fill="#dc2626" />
          <rect x="266" y="91" width="4" height="4" fill="#ef4444" />
        </g>

        {/* ========== COBBLESTONE PATH ========== */}
        <g>
          <rect x="150" y="122" width="20" height="7" fill="#c7c2ba" />
          <rect x="152" y="123" width="16" height="4" fill="#e5e0d8" />
          <rect x="146" y="132" width="28" height="8" fill="#c7c2ba" />
          <rect x="148" y="133" width="24" height="5" fill="#e5e0d8" />
          <rect x="140" y="143" width="40" height="9" fill="#b8b2a8" />
          <rect x="143" y="144" width="34" height="6" fill="#dcd6cc" />
          <rect x="132" y="155" width="56" height="11" fill="#b8b2a8" />
          <rect x="136" y="157" width="48" height="7" fill="#dcd6cc" />
          <rect x="122" y="169" width="76" height="11" fill="#a8a29e" />
        </g>

        {/* ========== CHIMNEY + ANIMATED PIXEL SMOKE ========== */}
        <g>
          <rect x="184" y="45" width="13" height="24" fill="#7c4a3a" />
          <rect x="182" y="43" width="17" height="3" fill="#5c3428" />
          <rect x="186" y="48" width="4" height="2" fill="#9a6350" />
          <rect x="191" y="53" width="4" height="2" fill="#9a6350" />
          <g className="anim-smoke-1">
            <rect x="188" y="36" width="6" height="6" fill="#f5f5f4" />
            <rect x="189" y="34" width="4" height="10" fill="#f5f5f4" />
          </g>
          <g className="anim-smoke-2">
            <rect x="190" y="37" width="5" height="5" fill="#e7e5e4" />
          </g>
          <g className="anim-smoke-3">
            <rect x="187" y="38" width="6" height="4" fill="#ffffff" />
          </g>
        </g>

        {/* ========== THE STARDEW PIXEL CABIN (CLICK TO ENTER!) ========== */}
        <g
          className="pixel-hotspot"
          onMouseEnter={() => setHovered('cabin')}
          onMouseLeave={() => setHovered(null)}
          onClick={handleEnter}
        >
          {/* Ground shadow */}
          <rect x="104" y="118" width="112" height="6" fill="rgba(0,0,0,0.25)" />

          {/* Cabin timber walls */}
          <rect x="110" y="76" width="100" height="44" fill="#d9a066" />
          {[82, 88, 94, 100, 106, 112].map((ly) => (
            <rect key={ly} x="110" y={ly} width="100" height="1" fill="#bf854c" />
          ))}
          {/* Timber corner beams */}
          <rect x="108" y="76" width="5" height="44" fill="#7c4d2b" />
          <rect x="207" y="76" width="5" height="44" fill="#7c4d2b" />
          {/* Stone foundation */}
          <rect x="108" y="116" width="104" height="6" fill="#78716c" />
          {[112, 124, 136, 180, 192, 202].map((sx) => (
            <rect key={sx} x={sx} y="117" width="8" height="3" fill="#a8a29e" />
          ))}

          {/* Stepped Shingle Roof */}
          <rect x="100" y="72" width="120" height="6" fill="#8c3b2b" />
          <rect x="105" y="66" width="110" height="6" fill="#a44835" />
          <rect x="111" y="60" width="98" height="6" fill="#b8533d" />
          <rect x="118" y="54" width="84" height="6" fill="#a44835" />
          <rect x="126" y="48" width="68" height="6" fill="#b8533d" />
          <rect x="136" y="43" width="48" height="5" fill="#cc6249" />
          <rect x="148" y="40" width="24" height="3" fill="#7a3022" />
          {/* Shingle texture */}
          {[108, 122, 136, 150, 164, 178, 192, 204].map((rx) => (
            <g key={rx}>
              <rect x={rx} y="73" width="5" height="2" fill="#6e2b1f" />
              <rect x={rx + 3} y="67" width="5" height="2" fill="#823425" />
            </g>
          ))}
          {/* Attic glowing window */}
          <rect x="155" y="50" width="10" height="10" fill="#5c3420" />
          <rect x="157" y="52" width="6" height="6" fill={palette.windowGlow} className="anim-pulse-soft" />
          <rect x="159" y="52" width="2" height="6" fill="#5c3420" />

          {/* Left glowing window + flowerbox */}
          <rect x="119" y="87" width="22" height="18" fill="#5c3420" />
          <rect x="121" y="89" width="18" height="14" fill={palette.windowGlow} className="anim-pulse-soft" />
          <rect x="129" y="89" width="2" height="14" fill="#5c3420" />
          <rect x="121" y="95" width="18" height="2" fill="#5c3420" />
          <rect x="118" y="105" width="24" height="4" fill="#7c4d2b" />
          <rect x="121" y="102" width="3" height="3" fill="#f43f5e" />
          <rect x="128" y="102" width="3" height="3" fill="#fbbf24" />
          <rect x="135" y="102" width="3" height="3" fill="#ec4899" />

          {/* Right glowing window + flowerbox */}
          <rect x="179" y="87" width="22" height="18" fill="#5c3420" />
          <rect x="181" y="89" width="18" height="14" fill={palette.windowGlow} className="anim-pulse-soft" />
          <rect x="189" y="89" width="2" height="14" fill="#5c3420" />
          <rect x="181" y="95" width="18" height="2" fill="#5c3420" />
          <rect x="178" y="105" width="24" height="4" fill="#7c4d2b" />
          <rect x="182" y="102" width="3" height="3" fill="#38bdf8" />
          <rect x="189" y="102" width="3" height="3" fill="#fbbf24" />
          <rect x="195" y="102" width="3" height="3" fill="#f43f5e" />

          {/* Wooden Signboard above the Door */}
          <rect x="138" y="75" width="44" height="10" fill="#5c3420" />
          <rect x="140" y="77" width="40" height="6" fill="#fef3c7" />
          <text
            x="160"
            y="81.6"
            textAnchor="middle"
            fontSize="5"
            fontWeight="bold"
            fill="#5c3420"
            fontFamily="Microsoft YaHei, PingFang SC, sans-serif"
          >
            {siteTitle || (EDITION.isPureGame ? '福瑞小镇' : '东东的小屋')}
          </text>

          {/* Front Door (swings ajar with warm glow on hover!) */}
          <rect x="150" y="88" width="20" height="34" fill="#4a2816" />
          {hovered === 'cabin' ? (
            <g>
              <rect x="152" y="90" width="16" height="32" fill="#fde047" />
              <rect x="154" y="92" width="12" height="29" fill="#fef9c3" />
              <rect x="152" y="90" width="6" height="32" fill="#7c4223" />
              <rect x="156" y="105" width="2" height="3" fill="#fbbf24" />
              {/* Warm golden light spill onto stone step */}
              <polygon points="152,122 168,122 178,136 142,136" fill="#fde047" opacity="0.34" />
            </g>
          ) : (
            <g>
              <rect x="152" y="90" width="16" height="32" fill="#7c4223" />
              <rect x="154" y="92" width="12" height="12" fill="#633219" />
              <rect x="154" y="107" width="12" height="12" fill="#633219" />
              <rect x="157" y="94" width="6" height="6" fill={palette.windowGlow} />
              <rect x="165" y="106" width="2" height="3" fill="#fbbf24" />
            </g>
          )}

          {/* Hanging Porch Lantern */}
          <rect x="172" y="88" width="3" height="4" fill="#3f3f46" />
          <rect x="172" y="91" width="3" height="3" fill="#fef08a" className="anim-pulse-soft" />
        </g>

        {/* ========== INTERACTIVE RED MAILBOX ========== */}
        <g
          className="pixel-hotspot"
          onMouseEnter={() => setHovered('mailbox')}
          onMouseLeave={() => setHovered(null)}
          onClick={() => {
            soundEngine.playClick();
            setDialogue({
              speaker: '门前小信箱',
              icon: 'mail',
              text: EDITION.hasStudyFeatures
                ? `欢迎来到${siteTitle || (EDITION.isPureGame ? '福瑞小镇' : '东东的小屋')}！屋里目前收藏了 ${stats?.noteCount ?? 0} 篇学习笔记、${stats?.resourceCount ?? 0} 份可下载资料和 ${stats?.gameCount ?? 0} 张游戏好友名片，快推门进来逛逛吧！`
                : `欢迎来到${siteTitle || '福瑞小镇'}！温馨木屋里藏着 25 款内置像素街机、百变家具与星穹展馆，推门出去还能漫步绒谷农场、鱼塘与各大主题外镇奇遇，快来逛逛吧！`,
            });
          }}
        >
          <rect x="197" y="124" width="3" height="12" fill="#6b4226" />
          <rect x="193" y="117" width="12" height="8" fill="#dc2626" />
          <rect x="195" y="115" width="8" height="2" fill="#ef4444" />
          <rect x="195" y="120" width="5" height="2" fill="#fef2f2" />
          <rect x="205" y="116" width="2" height="5" fill="#facc15" />
        </g>

        {/* ========== VISITOR'S UNIQUE PIXEL CHARACTER & PET IN THE YARD ========== */}
        <g
          transform="translate(125, 125)"
          className="pixel-hotspot"
          onMouseEnter={() => setHovered('dongdong')}
          onMouseLeave={() => setHovered(null)}
          onClick={() => {
            soundEngine.playClick();
            onOpenStudio('character');
          }}
        >
          <PixelCharacterSvg config={character} facing="right" />
        </g>

        <g
          transform="translate(102, 134)"
          className="pixel-hotspot"
          onMouseEnter={() => setHovered('yardPet')}
          onMouseLeave={() => setHovered(null)}
          onClick={() => {
            soundEngine.playCatMeow();
            onOpenStudio('pet');
          }}
        >
          <PixelPetSvg config={pet} facing="right" state="idle" />
        </g>

        {/* ========== FIREFLIES & RAIN ========== */}
        {skyMode !== 'day' && (
          <g pointerEvents="none">
            {[
              [42, 134], [96, 128], [220, 132], [254, 118], [110, 152], [284, 140],
            ].map(([fx, fy], idx) => (
              <rect
                key={idx}
                x={fx}
                y={fy}
                width="2"
                height="2"
                fill="#fde047"
                className="anim-firefly"
                style={{ animationDelay: `${idx * 0.7}s` }}
              />
            ))}
          </g>
        )}

        {skyMode === 'night' && (
          <g pointerEvents="none" opacity="0.55">
            {[24, 62, 108, 144, 186, 224, 268, 302].map((rx, idx) => (
              <rect
                key={rx}
                x={rx}
                y="12"
                width="1"
                height="6"
                fill="#93c5fd"
                className="anim-rain"
                style={{ animationDelay: `${idx * 0.19}s` }}
              />
            ))}
          </g>
        )}

        {palette.ambientOpacity > 0 && (
          <rect
            x="0"
            y="0"
            width="320"
            height="180"
            fill={palette.ambient}
            opacity={palette.ambientOpacity}
            pointerEvents="none"
          />
        )}

        {/* ========== IN-WORLD FLOATING PIXEL PROMPT RIGHT ABOVE THE CABIN DOOR ========== */}
        <g
          className="pixel-hotspot anim-bob"
          onMouseEnter={() => setHovered('cabin')}
          onMouseLeave={() => setHovered(null)}
          onClick={handleEnter}
        >
          <rect x="133" y="25" width="54" height="12" fill="#593318" />
          <rect x="134" y="26" width="52" height="10" fill="#fef3c7" />
          <polygon points="157,37 163,37 160,40" fill="#593318" />
          <text
            x="160"
            y="32.8"
            textAnchor="middle"
            fontSize="5"
            fontWeight="bold"
            fill="#593318"
            fontFamily="Microsoft YaHei, PingFang SC, sans-serif"
          >
            ► 点击推门进入
          </text>
        </g>

        {/* Contextual floating in-world tags right beside hovered yard objects */}
        {hovered === 'mailbox' && (
          <g pointerEvents="none">
            <rect x="176" y="102" width="46" height="10" fill="#593318" />
            <rect x="177" y="103" width="44" height="8" fill="#fef3c7" />
            <text x="199" y="108.5" textAnchor="middle" fontSize="4.5" fontWeight="bold" fill="#593318">
              ◆ 查看信箱纸条
            </text>
          </g>
        )}
        {hovered === 'pond' && (
          <g pointerEvents="none">
            <rect x="24" y="110" width="46" height="10" fill="#593318" />
            <rect x="25" y="111" width="44" height="8" fill="#fef3c7" />
            <text x="47" y="116.5" textAnchor="middle" fontSize="4.5" fontWeight="bold" fill="#593318">
              ◆ 门前小池塘
            </text>
          </g>
        )}
        {hovered === 'tree' && (
          <g pointerEvents="none">
            <rect x="248" y="53" width="46" height="10" fill="#593318" />
            <rect x="249" y="54" width="44" height="8" fill="#fef3c7" />
            <text x="271" y="59.5" textAnchor="middle" fontSize="4.5" fontWeight="bold" fill="#593318">
              ★ 摇一摇苹果树
            </text>
          </g>
        )}
        {hovered === 'dongdong' && (
          <g pointerEvents="none">
            <rect x="105" y="112" width="58" height="10" fill="#593318" />
            <rect x="106" y="113" width="56" height="8" fill="#fef3c7" />
            <text x="134" y="118.5" textAnchor="middle" fontSize="4.5" fontWeight="bold" fill="#593318">
              ✦ 点击打开魔法穿衣镜
            </text>
          </g>
        )}
        {hovered === 'yardPet' && (
          <g pointerEvents="none">
            <rect x="88" y="122" width="48" height="10" fill="#593318" />
            <rect x="89" y="123" width="46" height="8" fill="#fef3c7" />
            <text x="112" y="128.5" textAnchor="middle" fontSize="4.5" fontWeight="bold" fill="#593318">
              ★ {pet.name} · 换装
            </text>
          </g>
        )}
        {hovered === 'sky' && (
          <g pointerEvents="none">
            <rect x="234" y="34" width="42" height="10" fill="#593318" />
            <rect x="235" y="35" width="40" height="8" fill="#fef3c7" />
            <text x="255" y="40.5" textAnchor="middle" fontSize="4.5" fontWeight="bold" fill="#593318">
              ✦ 切换天色
            </text>
          </g>
        )}
      </svg>

      {/* ========== STARDEW-STYLE FLOATING TOP-LEFT SIGNBOARD ========== */}
      <div className="stardew-wood pointer-events-auto fixed top-4 left-4 z-20 flex items-center gap-2.5 rounded-xl px-3.5 py-2">
        <PixelUiIcon name="door" size={20} />
        <div className="leading-tight">
          <div className="text-sm font-black tracking-wide">{siteTitle || (EDITION.isPureGame ? '福瑞小镇' : '东东的小屋')}</div>
          <div className="text-[11px] font-bold opacity-80">点击小屋推门进入探索</div>
        </div>
      </div>

      {/* ========== STARDEW-STYLE FLOATING TOP-RIGHT WEATHER & CONTROLS HUD ========== */}
      <div className="stardew-wood pointer-events-auto fixed top-4 right-4 z-20 flex items-center gap-1.5 rounded-xl px-2.5 py-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenStudio('character');
          }}
          title="魔法穿衣镜 · 切换福瑞物种与 7 套专属时装"
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-700" />
          <span className="hidden sm:inline">魔法换装</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onCycleSky();
          }}
          title="点击切换天气与昼夜"
          className="stardew-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-black"
        >
          {skyMode === 'day' ? (
            <Sun className="h-4 w-4 text-amber-600" />
          ) : skyMode === 'sunset' ? (
            <Sunset className="h-4 w-4 text-orange-600" />
          ) : (
            <CloudRain className="h-4 w-4 text-indigo-700" />
          )}
          <span>{weatherName}</span>
        </button>

        <button
          type="button"
          onClick={handleToggleMusic}
          title={musicOn ? '暂停背景轻音乐' : '播放 8-bit 轻音乐'}
          aria-label={musicOn ? '暂停背景轻音乐' : '播放 8-bit 轻音乐'}
          aria-pressed={musicOn}
          className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg"
        >
          {musicOn ? <Music className="h-4 w-4 text-emerald-700" /> : <VolumeX className="h-4 w-4 opacity-70" />}
        </button>

        {EDITION.hasAdminFeatures && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              navigate('/admin');
            }}
            title="屋主管理后台"
            aria-label="屋主管理后台"
            className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg"
          >
            <KeyRound className="h-4 w-4 text-amber-900" />
          </button>
        )}
      </div>

      {/* ========== IN-WORLD STARDEW RPG DIALOGUE (ONLY WHEN TALKING TO AN OBJECT) ========== */}
      {dialogue && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={dialogue.speaker}
          data-exterior-inline-dialog="dialogue"
          onClick={() => setDialogue(null)}
          className="stardew-wood fixed right-4 bottom-5 left-4 z-30 mx-auto max-w-2xl cursor-pointer rounded-2xl p-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#593318] bg-[#fff5d6] shadow-inner">
              <PixelUiIcon name={dialogue.icon} size={26} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-black text-[#8c4a18]">{dialogue.speaker}</div>
              <p className="mt-1 text-sm leading-relaxed font-bold">{dialogue.text}</p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDialogue(null);
              }}
              className="anim-bob appearance-none shrink-0 cursor-pointer self-end border-0 bg-transparent p-0 text-xs font-black text-[#8c4a18]"
            >
              ▼ 点击关闭
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
