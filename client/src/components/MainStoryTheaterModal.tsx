import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  completeStoryNode,
  formatStoryLine,
  getStoryNodeById,
  getStoryRegionArc,
  triggerMainStoryWayfindZone,
  type CompleteStoryNodeResult,
  type StoryChoice,
  type StoryMood,
  type StoryQuestNodeId,
} from '../lib/mainStoryScript';
import { soundEngine } from '../lib/sound';
import { launchFireworkShow } from '../lib/townFireworks';
import { saveEquippedTitleId } from '../lib/townPassport';
import {
  PixelPortrait,
  useTypewriterText,
  type PortraitExpression,
} from './PixelPortrait';
import { PixelUiIcon } from './PixelUiIcons';
import { MainStoryPuzzleStage } from './MainStoryPuzzleStage';
import {
  StoryBacklogModal,
  StoryBacklogTriggerButton,
  useStoryBacklog,
} from './StoryBacklogModal';

export interface MainStoryTheaterModalProps {
  open: boolean;
  nodeId: StoryQuestNodeId;
  playerName: string;
  onClose: () => void;
  onNodeCompleted?: (result: CompleteStoryNodeResult) => void;
  onOpenNextNode?: (nextNodeId: StoryQuestNodeId) => void;
}

const MOOD_OVERLAY: Record<StoryMood, string> = {
  warm: 'linear-gradient(180deg, rgba(22,12,5,0.26) 0%, rgba(36,20,9,0.18) 45%, rgba(19,10,4,0.88) 100%)',
  mystery:
    'linear-gradient(180deg, rgba(10,16,32,0.48) 0%, rgba(18,24,48,0.28) 45%, rgba(10,12,24,0.92) 100%)',
  tension:
    'linear-gradient(180deg, rgba(38,10,16,0.50) 0%, rgba(26,12,22,0.32) 45%, rgba(14,7,12,0.94) 100%)',
  sorrow:
    'linear-gradient(180deg, rgba(12,18,38,0.58) 0%, rgba(18,22,42,0.38) 45%, rgba(8,10,20,0.95) 100%)',
  action:
    'linear-gradient(180deg, rgba(30,12,18,0.44) 0%, rgba(20,14,34,0.26) 45%, rgba(14,9,18,0.92) 100%)',
  festival:
    'linear-gradient(180deg, rgba(24,14,42,0.32) 0%, rgba(44,20,12,0.18) 45%, rgba(18,10,8,0.88) 100%)',
};

const MOOD_BADGE: Record<StoryMood, { label: string; bg: string; text: string }> = {
  warm: { label: '暖阳日常', bg: '#fef3c7', text: '#78350f' },
  mystery: { label: '悬疑探查', bg: '#dbeafe', text: '#1e3a8a' },
  tension: { label: '暗潮涌动', bg: '#fee2e2', text: '#7f1d1d' },
  sorrow: { label: '尘封往事', bg: '#e0e7ff', text: '#312e81' },
  action: { label: '破局决战', bg: '#ffedd5', text: '#9a3412' },
  festival: { label: '星穹祭典', bg: '#fde68a', text: '#451a03' },
};

export const MainStoryTheaterModal: React.FC<MainStoryTheaterModalProps> = ({
  open,
  nodeId,
  playerName,
  onClose,
  onNodeCompleted,
  onOpenNextNode,
}) => {
  const node = useMemo(() => getStoryNodeById(nodeId), [nodeId]);
  const regionArc = useMemo(() => getStoryRegionArc(node.regionId), [node.regionId]);

  const [beatIndex, setBeatIndex] = useState(0);
  const [activeReply, setActiveReply] = useState<StoryChoice | null>(null);
  const [chosenId, setChosenId] = useState<string | undefined>(undefined);
  const [revealSignal, setRevealSignal] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [puzzleOpen, setPuzzleOpen] = useState(false);
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  const [completionResult, setCompletionResult] =
    useState<CompleteStoryNodeResult | null>(null);
  const [titleEquipped, setTitleEquipped] = useState(false);
  const [backlogOpen, setBacklogOpen] = useState(false);

  const backlog = useStoryBacklog(240);
  const completedRef = useRef(false);

  // Reset theater whenever modal opens or nodeId changes
  useEffect(() => {
    if (!open) return;
    setBeatIndex(0);
    setActiveReply(null);
    setChosenId(undefined);
    setRevealSignal(0);
    setPuzzleOpen(false);
    setPuzzleSolved(false);
    setCompletionResult(null);
    setTitleEquipped(false);
    setBacklogOpen(false);
    completedRef.current = false;
    backlog.clearEntries();
    soundEngine.playPageTurn();
  }, [open, nodeId, backlog.clearEntries]);

  const finished = completionResult !== null;
  const isGrandFinale = node.id === 'q06_6';
  const puzzleTriggerIndex = node.puzzle
    ? (node.puzzleTriggerBeatIndex ?? Math.max(1, Math.floor(node.beats.length * 0.55)))
    : -1;
  const currentBeat = node.beats[Math.min(beatIndex, node.beats.length - 1)];

  const activeSpeakerId: string | null = activeReply
    ? activeReply.replySpeakerId
    : (currentBeat?.speakerId ?? null);
  const activeSpeakerName = activeReply
    ? activeReply.replySpeakerName
    : (currentBeat?.speakerName ?? '星轨纪事');
  const activeSpeakerTitle = activeReply
    ? activeReply.replySpeakerTitle
    : currentBeat?.speakerTitle;
  const activeExpression: PortraitExpression | undefined = activeReply
    ? activeReply.replyExpression
    : currentBeat?.expression;
  const coStarId: string | null = activeReply
    ? null
    : (currentBeat?.coStarId ?? null);
  const coStarName: string | undefined = activeReply
    ? undefined
    : currentBeat?.coStarName;
  const coStarExpression: PortraitExpression | undefined = activeReply
    ? undefined
    : currentBeat?.coStarExpression;

  // Resolve current scene backdrop (inherits the latest backdropOverride up to current beat)
  const activeBackdrop = useMemo(() => {
    let bg = node.backdrop;
    for (let i = 0; i <= Math.min(beatIndex, node.beats.length - 1); i++) {
      const ov = node.beats[i]?.backdropOverride;
      if (ov) bg = ov;
    }
    return bg;
  }, [node.backdrop, node.beats, beatIndex]);

  const rawText = activeReply ? activeReply.replyText : (currentBeat?.text ?? '');
  const formattedText = useMemo(
    () => formatStoryLine(rawText, playerName),
    [rawText, playerName],
  );

  const mood: StoryMood = currentBeat?.mood ?? 'warm';
  const chapterBanner = activeReply ? undefined : currentBeat?.chapterBanner;

  const waitingForChoice = Boolean(
    !finished &&
      !activeReply &&
      currentBeat?.choices &&
      currentBeat.choices.length > 0,
  );

  // Log spoken lines into Story Backlog
  useEffect(() => {
    if (!open || finished || !formattedText) return;
    backlog.pushEntry({
      speaker: activeSpeakerName,
      speakerId: activeSpeakerId,
      text: formattedText,
      chapter: `${regionArc.regionName} · ${node.title}`,
      tag: activeSpeakerId ? 'dialogue' : 'system',
      expression: activeExpression,
    });
  }, [
    open,
    finished,
    formattedText,
    activeSpeakerName,
    activeSpeakerId,
    regionArc.regionName,
    node.title,
    activeExpression,
    backlog.pushEntry,
  ]);

  const { visibleText } = useTypewriterText(
    open && !finished ? formattedText : '',
    18,
    activeSpeakerId ?? 'narrator',
    revealSignal,
    setIsTyping,
  );

  const finalizeNode = useCallback(
    (choiceOverride?: string) => {
      if (completedRef.current) return;
      completedRef.current = true;
      const result = completeStoryNode(node.id, choiceOverride ?? chosenId);
      setCompletionResult(result);
      if (node.id === 'q06_6') {
        soundEngine.playSecretUnlock();
        launchFireworkShow(14, true);
      } else if (result.unlockedRegion) {
        soundEngine.playSecretUnlock();
      } else {
        soundEngine.playEasterEggChime();
      }
      onNodeCompleted?.(result);
    },
    [node.id, chosenId, onNodeCompleted],
  );

  const handleSelectChoice = useCallback(
    (choice: StoryChoice) => {
      soundEngine.playClick();
      setChosenId(choice.id);
      backlog.pushEntry({
        speaker: playerName || '你',
        speakerId: null,
        text: `「${choice.label}」`,
        chapter: `${regionArc.regionName} · ${node.title}`,
        tag: 'choice',
      });
      setActiveReply(choice);
      setRevealSignal(0);
    },
    [regionArc.regionName, node.title, backlog, playerName],
  );

  const handleAdvance = useCallback(() => {
    if (finished || backlogOpen || puzzleOpen) return;
    if (isTyping) {
      soundEngine.playClick();
      setRevealSignal((n) => n + 1);
      return;
    }
    if (waitingForChoice) return;
    if (activeReply) {
      soundEngine.playPageTurn();
      setActiveReply(null);
      if (node.puzzle && !puzzleSolved && beatIndex === puzzleTriggerIndex) {
        setPuzzleOpen(true);
        return;
      }
      if (beatIndex + 1 >= node.beats.length) {
        finalizeNode();
      } else {
        setBeatIndex((idx) => idx + 1);
      }
      return;
    }
    if (node.puzzle && !puzzleSolved && beatIndex === puzzleTriggerIndex) {
      soundEngine.playEasterEggChime();
      setPuzzleOpen(true);
      return;
    }
    soundEngine.playPageTurn();
    if (beatIndex + 1 >= node.beats.length) {
      finalizeNode();
    } else {
      setBeatIndex((idx) => idx + 1);
    }
  }, [
    finished,
    backlogOpen,
    puzzleOpen,
    isTyping,
    waitingForChoice,
    activeReply,
    node.puzzle,
    puzzleSolved,
    puzzleTriggerIndex,
    beatIndex,
    node.beats.length,
    finalizeNode,
  ]);

  const handlePuzzleSolved = useCallback(() => {
    setPuzzleSolved(true);
    setPuzzleOpen(false);
    backlog.pushEntry({
      speaker: '机关破解',
      speakerId: null,
      text: node.puzzle ? `成功破解机关【${node.puzzle.title}】：${node.puzzle.solvedMessage}` : '机关已破解',
      chapter: `${regionArc.regionName} · ${node.title}`,
      tag: 'clue',
    });
    if (beatIndex + 1 >= node.beats.length) {
      finalizeNode();
    } else {
      setBeatIndex((idx) => idx + 1);
    }
  }, [backlog, beatIndex, finalizeNode, node.beats.length, node.puzzle, node.title, regionArc.regionName]);

  const handleSkipAct = useCallback(() => {
    soundEngine.playClick();
    finalizeNode();
  }, [finalizeNode]);

  const handleEquipFinaleTitle = useCallback(() => {
    soundEngine.playSecretUnlock();
    saveEquippedTitleId('starlight_watcher');
    setTitleEquipped(true);
  }, []);

  // Keyboard shortcuts: Space/Enter advance, L toggle backlog, Esc close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        if (backlogOpen) {
          setBacklogOpen(false);
        } else {
          soundEngine.playClick();
          onClose();
        }
        return;
      }
      if (ev.key === 'l' || ev.key === 'L') {
        ev.preventDefault();
        soundEngine.playClick();
        setBacklogOpen((prev) => !prev);
        return;
      }
      if (!backlogOpen && !finished && !puzzleOpen && (ev.key === ' ' || ev.key === 'Enter')) {
        ev.preventDefault();
        handleAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, backlogOpen, finished, puzzleOpen, handleAdvance, onClose]);

  if (!open) return null;

  const progressPct = finished
    ? 100
    : Math.round(((beatIndex + 1) / Math.max(1, node.beats.length)) * 100);
  const moodBadge = MOOD_BADGE[mood];
  const nextNode = completionResult?.nextNode ?? null;
  const unlockedRegion = completionResult?.unlockedRegion ?? null;

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#090604]/84 p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`主线剧情剧场：${node.title}`}
    >
      <div
        className="relative flex max-h-[calc(100dvh-20px)] w-full max-w-[940px] flex-col overflow-hidden border-2 border-[#2a170b] bg-[#f6e6c4] text-[#3b210e]"
        style={{
          boxShadow:
            'inset 0 0 0 2px #6b3d1e, inset 0 2px 0 2px #c88e52, inset 0 -2px 0 2px #3e210e, 0 10px 0 0 rgba(8, 5, 3, 0.80)',
        }}
      >
        {/* ========== TOP CINEMA HEADER ========== */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#2a170b] bg-[#5a3217] px-3 py-2 text-[#fff3d1]">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="inline-flex shrink-0 items-center gap-1 border-2 border-[#2a170b] px-2 py-0.5 font-mono text-[10px] font-black text-[#fffbeb]"
              style={{ backgroundColor: regionArc.themeAccent }}
            >
              <PixelUiIcon name={isGrandFinale ? 'crown' : 'star'} size={11} />
              <span>{node.code}</span>
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-xs font-black tracking-wide sm:text-sm">
                {node.title}
              </h2>
              <p className="hidden truncate text-[10px] font-semibold text-[#f3d8a7] sm:block">
                {regionArc.chapterCode} · {regionArc.regionName}《{regionArc.arcTitle}》 ·{' '}
                {node.locationLabel}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden border border-[#2a170b] bg-[#3b210e] px-2 py-0.5 font-mono text-[10px] font-black text-[#fde68a] sm:inline-block">
              {finished
                ? `${node.beats.length}/${node.beats.length}`
                : `${beatIndex + 1}/${node.beats.length}`}
            </span>

            <StoryBacklogTriggerButton
              count={backlog.count}
              onClick={() => setBacklogOpen(true)}
              variant="warm"
            />

            {!finished && (
              <button
                type="button"
                onClick={handleSkipAct}
                className="inline-flex cursor-pointer items-center gap-1 border-2 border-[#2a170b] bg-[#3b210e] px-2 py-1 text-[11px] font-black text-[#fde68a] transition hover:bg-[#4e2c14]"
                title="跳过本幕并推进主线任务"
              >
                <PixelUiIcon name="play" size={10} />
                <span>跳过</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close !h-7 !w-7"
              aria-label="关闭剧情剧场"
              title="关闭 (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Thin golden progress rail */}
        <div className="h-1.5 w-full shrink-0 border-b border-[#2a170b] bg-[#3b210e]">
          <div
            className="h-full bg-gradient-to-r from-[#f59e0b] via-[#fde047] to-[#fbbf24] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* ========== MAIN STAGE (HD BACKDROP + PORTRAITS + DIALOGUE OR COMPLETION) ========== */}
        <div className="relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden bg-[#16100a]">
          {/* HD Scene Backdrop */}
          <img
            src={`./scenes/hd/${activeBackdrop}`}
            alt={node.locationLabel}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-92 transition-opacity duration-300"
            style={{ imageRendering: 'pixelated' }}
            draggable={false}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: MOOD_OVERLAY[mood] }}
          />

          {/* Stage Top Status Pills */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5 sm:px-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1.5 border-2 border-[#2a170b] px-2 py-0.5 text-[10px] font-black shadow-[2px_2px_0_rgba(12,7,3,0.65)]"
                style={{ backgroundColor: moodBadge.bg, color: moodBadge.text }}
              >
                <PixelUiIcon
                  name={mood === 'festival' ? 'firework' : mood === 'sorrow' ? 'clock' : 'compass'}
                  size={11}
                />
                <span>{moodBadge.label}</span>
              </span>
              <span className="border border-[#facc15]/45 bg-[#1a1008]/82 px-2 py-0.5 text-[10px] font-bold text-[#fef3c7]">
                {node.locationLabel}
              </span>
            </div>

            <span className="hidden items-center gap-1 border border-[#facc15]/45 bg-[#1a1008]/80 px-2 py-0.5 text-[10px] font-bold text-[#fde68a] sm:inline-flex">
              <PixelUiIcon name="keyboard" size={11} />
              <span>Space / 点击继续 · L 剧情回放</span>
            </span>
          </div>

          {/* Dramatic Intertitle Chapter Banner (for twists / flashbacks / finale) */}
          {!finished && chapterBanner && (
            <div className="pointer-events-none relative z-10 mt-1 flex justify-center px-3">
              <div className="inline-flex items-center gap-2 border-y-2 border-[#facc15]/85 bg-[#120b06]/86 px-4 py-1 text-xs font-black tracking-widest text-[#fef08a] shadow-[0_3px_0_rgba(0,0,0,0.65)]">
                <PixelUiIcon name="sparkle" size={11} />
                <span>{chapterBanner}</span>
                <PixelUiIcon name="sparkle" size={11} />
              </div>
            </div>
          )}

          {puzzleOpen && node.puzzle ? (
            /* ========== EMBEDDED PLAYABLE PIXEL PUZZLE STAGE ========== */
            <div className="relative z-10 flex flex-1 items-center justify-center overflow-y-auto p-3 sm:p-5">
              <MainStoryPuzzleStage puzzle={node.puzzle} onSolved={handlePuzzleSolved} />
            </div>
          ) : finished && completionResult ? (
            /* ========== ACT COMPLETION / REGION UNLOCK / FINALE CARD ========== */
            <div className="relative z-10 flex flex-1 items-center justify-center overflow-y-auto p-3 sm:p-5">
              <div
                className="w-full max-w-[590px] border-2 border-[#2a170b] bg-[#fdf4dc]/96 p-4 text-center text-[#3b210e] sm:p-5"
                style={{
                  boxShadow:
                    'inset 0 0 0 2px #b45309, 0 6px 0 rgba(10,6,3,0.78)',
                }}
              >
                <div className="mb-1.5 inline-flex items-center gap-1.5 border-2 border-[#2a170b] bg-[#fde047] px-3 py-0.5 text-[11px] font-black text-[#451a03]">
                  <PixelUiIcon name={isGrandFinale ? 'crown' : 'check'} size={12} />
                  <span>
                    {isGrandFinale
                      ? '《星穹归航纪事》六大地区 36 幕圆满落幕'
                      : `${node.code} · 主线任务推进（${node.order}/36）`}
                  </span>
                </div>

                <h3 className="text-base font-black text-[#2e1809] sm:text-lg">
                  {node.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed font-semibold text-[#6b3d1e]">
                  {isGrandFinale
                    ? `谢谢你，${playerName || '新旅人'}！五枚星穹锚点全频共振，东东终于自由跨出绒谷边界，「404」从此意味着四海零距离、四季常相见。`
                    : node.synopsis}
                </p>

                {/* Rewards & Newly Met Cast Strip */}
                {(completionResult.rewardCoinsGranted > 0 ||
                  completionResult.newlyMetCast.length > 0) && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 border-2 border-[#d9a660] bg-[#fff8e7] px-3 py-2 text-[11px] font-black">
                    {completionResult.rewardCoinsGranted > 0 && (
                      <span className="inline-flex items-center gap-1 border border-[#b45309] bg-[#fef3c7] px-2 py-0.5 text-[#78350f]">
                        <PixelUiIcon name="honey" size={12} />
                        <span>首通奖励 +{completionResult.rewardCoinsGranted} 蜜罐币</span>
                      </span>
                    )}
                    {completionResult.newlyMetCast.length > 0 && (
                      <span className="inline-flex flex-wrap items-center gap-1 border border-[#7c3aed] bg-[#f3e8ff] px-2 py-0.5 text-[#4c1d95]">
                        <PixelUiIcon name="paw" size={11} />
                        <span>
                          结识人物：
                          {completionResult.newlyMetCast.map((c) => c.name).join('、')}
                        </span>
                      </span>
                    )}
                  </div>
                )}

                {/* New Region Unlocked Celebration Banner */}
                {unlockedRegion && (
                  <div className="mt-2.5 border-2 border-[#15803d] bg-gradient-to-b from-[#dcfce7] to-[#bbf7d0] px-3 py-2 text-left">
                    <div className="flex items-center gap-1.5 text-xs font-black text-[#14532d]">
                      <PixelUiIcon name="map" size={13} />
                      <span>
                        {node.unlocksRegionBanner ??
                          `新地区解锁 · ${unlockedRegion.regionName}！`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#166534]">
                      {unlockedRegion.chapterCode} · 《{unlockedRegion.arcTitle}》已在大地图解除迷雾锁链，可立即启程前往！
                    </p>
                  </div>
                )}

                {/* Act 24 Grand Finale Permanent Title & Fireworks */}
                {isGrandFinale && (
                  <div className="mt-2.5 flex flex-col items-center gap-1.5 border-2 border-[#b45309] bg-[#fef3c7] p-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-black text-[#78350f]">
                      <PixelUiIcon name="star" size={13} />
                      <span>永久解锁主线终章称号</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 border-2 border-[#78350f] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] px-3 py-0.5 text-sm font-black text-[#3b1b06]">
                      <PixelUiIcon name="crown" size={14} />
                      <span>星穹归航守望者</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={handleEquipFinaleTitle}
                        disabled={titleEquipped}
                        className="px-btn px-btn-accent !min-h-[28px] !px-3 text-xs font-black disabled:opacity-75"
                      >
                        <PixelUiIcon name={titleEquipped ? 'check' : 'star'} size={12} />
                        <span>{titleEquipped ? '已佩戴称号' : '立即佩戴该称号'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playEasterEggChime();
                          launchFireworkShow(12, true);
                        }}
                        className="px-btn !min-h-[28px] !px-3 text-xs font-black"
                      >
                        <PixelUiIcon name="firework" size={12} />
                        <span>再放一轮星穹烟花</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Next Step Action Buttons */}
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                  {unlockedRegion && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onClose();
                        triggerMainStoryWayfindZone(unlockedRegion.entryZone);
                      }}
                      className="px-btn px-btn-accent !min-h-[32px] !px-3.5 text-xs font-black"
                    >
                      <PixelUiIcon name="map" size={13} />
                      <span>启程前往{unlockedRegion.regionName}</span>
                    </button>
                  )}

                  {!unlockedRegion && nextNode && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onClose();
                          const target =
                            nextNode.gate.type !== 'none'
                              ? nextNode.gate.targetZone
                              : nextNode.targetZone;
                          triggerMainStoryWayfindZone(target);
                        }}
                        className="px-btn px-btn-accent !min-h-[32px] !px-3.5 text-xs font-black"
                      >
                        <PixelUiIcon name="compass" size={13} />
                        <span>前往下一目标（{nextNode.targetNpcLabel}）</span>
                      </button>
                      {nextNode.gate.type === 'none' && onOpenNextNode && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playPageTurn();
                            onOpenNextNode(nextNode.id);
                          }}
                          className="px-btn !min-h-[32px] !px-3 text-xs font-black"
                        >
                          <PixelUiIcon name="play" size={12} />
                          <span>连播下一幕</span>
                        </button>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onClose();
                    }}
                    className="px-btn !min-h-[32px] !px-3.5 text-xs font-black"
                  >
                    <PixelUiIcon name="door" size={13} />
                    <span>返回小镇</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* ========== ACTIVE CUTSCENE STAGE + PORTRAITS + DIALOGUE CARD ========== */
            <div className="relative z-10 flex flex-1 flex-col justify-end gap-2 px-3 pt-2 pb-3 sm:px-5 sm:pb-4">
              {/* Character Portrait Staging Row */}
              <div className="flex min-h-[104px] items-end justify-between gap-3 sm:min-h-[126px]">
                {activeSpeakerId ? (
                  <div className="flex items-end gap-2.5">
                    <PixelPortrait
                      npcId={activeSpeakerId}
                      speakerName={activeSpeakerName}
                      expression={activeExpression}
                      dialogueText={formattedText}
                      size="lg"
                      tone="amber"
                      className="!h-[92px] !w-[92px] sm:!h-[112px] sm:!w-[112px]"
                    />
                    <div className="mb-1 border-2 border-[#2a170b] bg-[#fef3c7]/96 px-2.5 py-1 shadow-[3px_3px_0_rgba(12,7,3,0.75)]">
                      <div className="flex items-center gap-1.5 text-xs font-black text-[#3b210e] sm:text-sm">
                        <PixelUiIcon name="paw" size={12} />
                        <span>{activeSpeakerName}</span>
                      </div>
                      {activeSpeakerTitle && (
                        <div className="text-[10px] font-bold text-[#7c370f]">
                          {activeSpeakerTitle}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mb-1 inline-flex items-center gap-1.5 border-2 border-[#facc15]/70 bg-[#1a120b]/92 px-3 py-1 text-xs font-black text-[#fde68a] shadow-[3px_3px_0_rgba(0,0,0,0.65)]">
                    <PixelUiIcon
                      name={mood === 'festival' ? 'firework' : mood === 'sorrow' ? 'clock' : 'book'}
                      size={13}
                    />
                    <span>{activeSpeakerName}</span>
                  </div>
                )}

                {coStarId && (
                  <div className="hidden items-end gap-1.5 opacity-88 sm:flex">
                    {coStarName && (
                      <span className="mb-1 border border-[#2a170b] bg-[#1a120b]/82 px-2 py-0.5 text-[10px] font-bold text-[#f3d8a7]">
                        {coStarName}
                      </span>
                    )}
                    <PixelPortrait
                      npcId={coStarId}
                      speakerName={coStarName}
                      expression={coStarExpression ?? 'neutral'}
                      size="md"
                      tone="wood"
                      className="!h-[82px] !w-[82px] brightness-90"
                    />
                  </div>
                )}
              </div>

              {/* Interactive Choice Buttons */}
              {waitingForChoice && currentBeat?.choices && (
                <div className="grid gap-1.5">
                  {currentBeat.choices.map((choice, idx) => (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => handleSelectChoice(choice)}
                      className="flex cursor-pointer items-center gap-2 border-2 border-[#2a170b] bg-[#fff7df]/96 px-3 py-1.5 text-left text-xs font-black text-[#3b210e] transition hover:-translate-y-0.5 hover:bg-[#fde68a] active:translate-y-0"
                      style={{
                        boxShadow:
                          'inset 0 2px 0 rgba(255,255,255,0.65), 0 3px 0 rgba(16,9,4,0.72)',
                      }}
                    >
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center border border-[#2a170b] bg-[#f59e0b] font-mono text-[10px] font-black text-[#2a170b]">
                        {idx + 1}
                      </span>
                      <span className="flex-1 leading-snug">{choice.label}</span>
                      <PixelUiIcon name="play" size={11} />
                    </button>
                  ))}
                </div>
              )}

              {/* RPG Dialogue Box */}
              <div
                onClick={handleAdvance}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleAdvance();
                  }
                }}
                className="relative cursor-pointer border-2 border-[#2a170b] bg-[#fdf5e0]/96 px-3.5 py-2.5 text-[#2e1809] transition hover:bg-[#fff9eb] sm:px-4 sm:py-3"
                style={{
                  boxShadow:
                    'inset 0 0 0 2px #b87c47, inset 0 2px 0 2px #fffbeb, 0 5px 0 rgba(10,6,3,0.72)',
                }}
              >
                <p className="min-h-[52px] text-xs leading-relaxed font-bold sm:min-h-[58px] sm:text-[13.5px]">
                  {visibleText}
                  {isTyping && (
                    <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-[#b45309] align-middle" />
                  )}
                </p>

                <div className="mt-2 flex items-center justify-between border-t border-dashed border-[#c8a26a] pt-1.5 text-[10px] font-black text-[#7c370f]">
                  <span>
                    {waitingForChoice
                      ? '请选择你的回应选项'
                      : isTyping
                        ? '点击文本框立即显示全文'
                        : beatIndex + 1 >= node.beats.length && !activeReply
                          ? '点击完成本幕演出'
                          : '点击或按 Space 继续下一句'}
                  </span>
                  {!waitingForChoice && (
                    <span className="inline-flex items-center gap-1 border border-[#7c370f] bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#451a03]">
                      <span>
                        {beatIndex + 1 >= node.beats.length && !activeReply
                          ? '落幕'
                          : '继续'}
                      </span>
                      <span aria-hidden="true">▸</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Story Backlog Overlay */}
      <StoryBacklogModal
        open={backlogOpen}
        onClose={() => setBacklogOpen(false)}
        title={`主线剧情回放 · ${node.title}`}
        entries={backlog.entries}
        theme="warm"
      />
    </div>
  );
};
