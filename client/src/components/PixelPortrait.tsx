import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../lib/sound';

export type PortraitFriendId =
  | 'dongdong'
  | 'cuicuisha'
  | 'mingsu'
  | 'xiaoyu'
  | 'lingxun'
  | 'ramian'
  | 'rf_cui';

export type PortraitExpression = 'neutral' | 'happy' | 'surprised' | 'serious';

const PORTRAIT_FRIEND_SET: ReadonlySet<string> = new Set<PortraitFriendId>([
  'dongdong',
  'cuicuisha',
  'mingsu',
  'xiaoyu',
  'lingxun',
  'ramian',
  'rf_cui',
]);

/** Resolve any NPC id, prefixed building id (`npc_ramian`), or Chinese display name to its HD portrait key. */
export function resolvePortraitId(
  npcId?: string | null,
  speakerName?: string | null
): PortraitFriendId | null {
  const raw = (npcId ?? '').toLowerCase().replace(/^npc_/, '');
  if (PORTRAIT_FRIEND_SET.has(raw)) {
    return raw as PortraitFriendId;
  }
  const combined = `${raw} ${speakerName ?? ''}`.toLowerCase();
  if (combined.includes('dongdong') || combined.includes('东东')) return 'dongdong';
  if (combined.includes('cuicuisha') || combined.includes('脆脆鲨')) return 'cuicuisha';
  if (combined.includes('mingsu') || combined.includes('溟溯')) return 'mingsu';
  if (combined.includes('xiaoyu') || combined.includes('萧羽')) return 'xiaoyu';
  if (combined.includes('lingxun') || combined.includes('凌巽')) return 'lingxun';
  if (combined.includes('ramian') || combined.includes('拉面')) return 'ramian';
  if (combined.includes('rf_cui') || combined.includes('崔铭哲')) return 'rf_cui';
  return null;
}

/** Infer expressive portrait mood directly from Chinese dialogue phrasing. */
export function inferDialogueExpression(text: string): PortraitExpression {
  if (!text) return 'neutral';
  if (/满级|解锁|升级|？！|\?!|哇[！!]|居然|竟然|惊喜|吓|太厉害|太强/.test(text)) {
    return 'surprised';
  }
  if (/哈哈|开心|谢谢|拉面|蛋糕|暖茶|贴贴|抱抱|喜欢|可爱|美味|干杯|太棒|治愈|欢迎|❤️|💖|✨|🎵/.test(text)) {
    return 'happy';
  }
  if (/异象|小心|守护|秘密|规则|风暴|战斗|警惕|认真|调查|危机|真相|深渊|怪谈/.test(text)) {
    return 'serious';
  }
  return 'neutral';
}

export function getPortraitSrc(friendId: PortraitFriendId, expression: PortraitExpression): string {
  return `./portraits/hd/${friendId}_${expression}.webp`;
}

export interface PixelPortraitProps {
  npcId?: string | null;
  speakerName?: string | null;
  expression?: PortraitExpression;
  dialogueText?: string;
  fallbackEmoji?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'wood' | 'sky' | 'amber';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-14 w-14',
  md: 'h-[72px] w-[72px]',
  lg: 'h-[84px] w-[84px]',
};

const FRAME_TONES: Record<'wood' | 'sky' | 'amber', string> = {
  wood: 'border-[#4a260f] bg-[#2a1509] shadow-[3px_3px_0_0_rgba(24,12,5,0.55)]',
  sky: 'border-sky-300 bg-[#0b1730] shadow-[3px_3px_0_0_rgba(6,10,24,0.75)]',
  amber: 'border-amber-300 bg-[#231409] shadow-[3px_3px_0_0_rgba(24,12,5,0.75)]',
};

/**
 * 16-bit Stardew-Valley style framed dialogue bust portrait with live expression switching.
 * Falls back cleanly to a compact framed icon box for non-friend generic villagers.
 */
export const PixelPortrait: React.FC<PixelPortraitProps> = ({
  npcId,
  speakerName,
  expression,
  dialogueText = '',
  fallbackEmoji = '💬',
  size = 'md',
  tone = 'wood',
  className = '',
}) => {
  const friendId = resolvePortraitId(npcId, speakerName);
  const resolvedExpr = expression ?? inferDialogueExpression(dialogueText);
  const [pulseKey, setPulseKey] = useState(0);

  useEffect(() => {
    if (friendId && (resolvedExpr === 'happy' || resolvedExpr === 'surprised')) {
      setPulseKey((k) => k + 1);
    }
  }, [friendId, resolvedExpr, dialogueText]);

  if (!friendId) {
    return (
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#593318] bg-[#fff5d6] text-xl shadow-[2px_2px_0_0_rgba(36,19,8,0.45)] ${className}`}
      >
        {fallbackEmoji}
      </div>
    );
  }

  return (
    <div
      key={pulseKey}
      className={`relative shrink-0 overflow-hidden border-[3px] p-[2px] ${SIZE_CLASSES[size]} ${FRAME_TONES[tone]} ${className}`}
      style={{
        animation:
          resolvedExpr === 'happy' || resolvedExpr === 'surprised'
            ? 'pxPortraitPop 260ms steps(3, end)'
            : undefined,
      }}
    >
      <img
        src={getPortraitSrc(friendId, resolvedExpr)}
        alt={speakerName ?? friendId}
        className="block h-full w-full object-cover"
        style={{ imageRendering: 'pixelated' }}
        draggable={false}
      />
      {/* Corner brass pixel rivets */}
      <span className="pointer-events-none absolute top-0.5 left-0.5 h-1 w-1 bg-[#facc15]" />
      <span className="pointer-events-none absolute top-0.5 right-0.5 h-1 w-1 bg-[#facc15]" />
      <span className="pointer-events-none absolute bottom-0.5 left-0.5 h-1 w-1 bg-[#facc15]" />
      <span className="pointer-events-none absolute right-0.5 bottom-0.5 h-1 w-1 bg-[#facc15]" />
    </div>
  );
};

export interface PixelTypewriterTextProps {
  text: string;
  speakerId?: string | null;
  speedMs?: number;
  className?: string;
  /** Increment to immediately reveal full line (e.g. player tapped box mid-typing) */
  revealSignal?: number;
  onTypingStateChange?: (isTyping: boolean) => void;
}

/**
 * Smooth 16-bit RPG typewriter dialogue text with soft character-voiced blips.
 */
export const PixelTypewriterText: React.FC<PixelTypewriterTextProps> = ({
  text,
  speakerId,
  speedMs = 22,
  className = '',
  revealSignal = 0,
  onTypingStateChange,
}) => {
  const [shownCount, setShownCount] = useState(0);
  const chars = Array.from(text);
  const total = chars.length;
  const lastRevealRef = useRef(revealSignal);
  const onStateRef = useRef(onTypingStateChange);
  onStateRef.current = onTypingStateChange;

  useEffect(() => {
    setShownCount(0);
    onStateRef.current?.(total > 0);
  }, [text, total]);

  useEffect(() => {
    if (revealSignal !== lastRevealRef.current) {
      lastRevealRef.current = revealSignal;
      setShownCount(total);
      onStateRef.current?.(false);
    }
  }, [revealSignal, total]);

  useEffect(() => {
    if (shownCount >= total) {
      onStateRef.current?.(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const next = shownCount + 1;
      setShownCount(next);
      if (next % 3 === 1 && !/\s|[，。！？、,.!?~～「」]/.test(chars[next - 1] ?? '')) {
        soundEngine.playDialogueBlip(speakerId);
      }
      if (next >= total) {
        onStateRef.current?.(false);
      }
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [shownCount, total, speedMs, speakerId, chars]);

  const isTyping = shownCount < total;

  return (
    <span className={className}>
      {chars.slice(0, shownCount).join('')}
      {isTyping && (
        <span className="ml-0.5 inline-block animate-pulse text-[#b45309]">▌</span>
      )}
    </span>
  );
};
