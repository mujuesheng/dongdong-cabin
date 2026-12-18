import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { formatStoryLine } from '../lib/mainStoryScript';
import {
  SIDE_QUESTS,
  completeSideQuest,
  getSideQuestById,
  type SideQuestId,
} from '../lib/storyArcs/sideQuests';
import type { StoryChoice, StoryMood } from '../lib/storyArcs/types';
import { soundEngine } from '../lib/sound';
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

export interface SideQuestTheaterModalProps {
  open: boolean;
  questId: SideQuestId;
  playerName: string;
  onClose: () => void;
  onCompleted?: () => void;
}

const MOOD_OVERLAY: Record<StoryMood, string> = {
  warm: 'linear-gradient(180deg, rgba(22,12,5,0.24) 0%, rgba(36,20,9,0.16) 45%, rgba(19,10,4,0.88) 100%)',
  mystery:
    'linear-gradient(180deg, rgba(10,16,32,0.45) 0%, rgba(18,24,48,0.26) 45%, rgba(10,12,24,0.92) 100%)',
  tension:
    'linear-gradient(180deg, rgba(38,10,16,0.48) 0%, rgba(26,12,22,0.30) 45%, rgba(14,7,12,0.92) 100%)',
  sorrow:
    'linear-gradient(180deg, rgba(12,18,38,0.56) 0%, rgba(18,22,42,0.36) 45%, rgba(8,10,20,0.94) 100%)',
  action:
    'linear-gradient(180deg, rgba(30,12,18,0.42) 0%, rgba(20,14,34,0.24) 45%, rgba(14,9,18,0.92) 100%)',
  festival:
    'linear-gradient(180deg, rgba(24,14,42,0.30) 0%, rgba(44,20,12,0.16) 45%, rgba(18,10,8,0.88) 100%)',
};

export const SideQuestTheaterModal: React.FC<SideQuestTheaterModalProps> = ({
  open,
  questId,
  playerName,
  onClose,
  onCompleted,
}) => {
  const quest = useMemo(() => getSideQuestById(questId) ?? SIDE_QUESTS[0], [questId]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [activeReply, setActiveReply] = useState<StoryChoice | null>(null);
  const [revealSignal, setRevealSignal] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [puzzleOpen, setPuzzleOpen] = useState(false);
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  const [result, setResult] = useState<{
    firstClear: boolean;
    rewardCoinsGranted: number;
    keepsakeName: string;
  } | null>(null);
  const [backlogOpen, setBacklogOpen] = useState(false);

  const backlog = useStoryBacklog(160);
  const completedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setBeatIndex(0);
    setActiveReply(null);
    setRevealSignal(0);
    setPuzzleOpen(false);
    setPuzzleSolved(false);
    setResult(null);
    setBacklogOpen(false);
    completedRef.current = false;
    backlog.clearEntries();
    soundEngine.playPageTurn();
  }, [open, questId, backlog.clearEntries]);

  const finished = result !== null;
  const puzzleTriggerIndex = quest.puzzle
    ? (quest.puzzleTriggerBeatIndex ?? Math.max(1, Math.floor(quest.beats.length * 0.5)))
    : -1;
  const currentBeat = quest.beats[Math.min(beatIndex, quest.beats.length - 1)];

  const activeSpeakerId: string | null = activeReply
    ? activeReply.replySpeakerId
    : (currentBeat?.speakerId ?? null);
  const activeSpeakerName = activeReply
    ? activeReply.replySpeakerName
    : (currentBeat?.speakerName ?? '小镇奇闻');
  const activeSpeakerTitle = activeReply
    ? activeReply.replySpeakerTitle
    : currentBeat?.speakerTitle;
  const activeExpression: PortraitExpression | undefined = activeReply
    ? activeReply.replyExpression
    : currentBeat?.expression;
  const coStarId: string | null = activeReply ? null : (currentBeat?.coStarId ?? null);
  const coStarName = activeReply ? undefined : currentBeat?.coStarName;
  const coStarExpression = activeReply ? undefined : currentBeat?.coStarExpression;

  const activeBackdrop = useMemo(() => {
    let bg = quest.backdrop;
    for (let i = 0; i <= Math.min(beatIndex, quest.beats.length - 1); i++) {
      const ov = quest.beats[i]?.backdropOverride;
      if (ov) bg = ov;
    }
    return bg;
  }, [quest.backdrop, quest.beats, beatIndex]);

  const rawText = activeReply ? activeReply.replyText : (currentBeat?.text ?? '');
  const formattedText = useMemo(
    () => formatStoryLine(rawText, playerName),
    [rawText, playerName],
  );
  const mood: StoryMood = currentBeat?.mood ?? 'warm';
  const waitingForChoice = Boolean(
    !finished && !activeReply && currentBeat?.choices && currentBeat.choices.length > 0,
  );

  useEffect(() => {
    if (!open || finished || !formattedText) return;
    backlog.pushEntry({
      speaker: activeSpeakerName,
      speakerId: activeSpeakerId,
      text: formattedText,
      chapter: `支线 · ${quest.title}`,
      tag: activeSpeakerId ? 'dialogue' : 'system',
      expression: activeExpression,
    });
  }, [
    open,
    finished,
    formattedText,
    activeSpeakerName,
    activeSpeakerId,
    quest.title,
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

  const finalizeQuest = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    const res = completeSideQuest(quest.id);
    setResult(res);
    soundEngine.playSecretUnlock();
    onCompleted?.();
  }, [quest.id, onCompleted]);

  const handleSelectChoice = useCallback(
    (choice: StoryChoice) => {
      soundEngine.playClick();
      backlog.pushEntry({
        speaker: playerName || '你',
        speakerId: null,
        text: `「${choice.label}」`,
        chapter: `支线 · ${quest.title}`,
        tag: 'choice',
      });
      setActiveReply(choice);
      setRevealSignal(0);
    },
    [backlog, playerName, quest.title],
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
      if (quest.puzzle && !puzzleSolved && beatIndex === puzzleTriggerIndex) {
        setPuzzleOpen(true);
        return;
      }
      if (beatIndex + 1 >= quest.beats.length) {
        finalizeQuest();
      } else {
        setBeatIndex((idx) => idx + 1);
      }
      return;
    }
    if (quest.puzzle && !puzzleSolved && beatIndex === puzzleTriggerIndex) {
      soundEngine.playEasterEggChime();
      setPuzzleOpen(true);
      return;
    }
    soundEngine.playPageTurn();
    if (beatIndex + 1 >= quest.beats.length) {
      finalizeQuest();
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
    quest.puzzle,
    puzzleSolved,
    beatIndex,
    puzzleTriggerIndex,
    quest.beats.length,
    finalizeQuest,
  ]);

  const handlePuzzleSolved = useCallback(() => {
    setPuzzleSolved(true);
    setPuzzleOpen(false);
    if (beatIndex + 1 >= quest.beats.length) {
      finalizeQuest();
    } else {
      setBeatIndex((idx) => idx + 1);
    }
  }, [beatIndex, finalizeQuest, quest.beats.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        if (backlogOpen) setBacklogOpen(false);
        else {
          soundEngine.playClick();
          onClose();
        }
        return;
      }
      if (ev.key === 'l' || ev.key === 'L') {
        ev.preventDefault();
        soundEngine.playClick();
        setBacklogOpen((p) => !p);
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
    : Math.round(((beatIndex + 1) / Math.max(1, quest.beats.length)) * 100);
  const categoryLabel =
    quest.category === 'epilogue'
      ? '终章后日谈'
      : quest.category === 'friend'
        ? '亲友传说支线'
        : '地区奇闻支线';

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#090604]/84 p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`支线剧场：${quest.title}`}
    >
      <div
        className="relative flex max-h-[calc(100dvh-20px)] w-full max-w-[920px] flex-col overflow-hidden border-2 border-[#2a170b] bg-[#f6e6c4] text-[#3b210e]"
        style={{
          boxShadow:
            'inset 0 0 0 2px #6b3d1e, inset 0 2px 0 2px #c88e52, inset 0 -2px 0 2px #3e210e, 0 10px 0 0 rgba(8, 5, 3, 0.80)',
        }}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#2a170b] bg-[#4c2b56] px-3 py-2 text-[#fdf4ff]">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 border-2 border-[#2a170b] bg-[#fde047] px-2 py-0.5 text-[10px] font-black text-[#3b1b06]">
              <PixelUiIcon name="sparkle" size={11} />
              <span>{categoryLabel}</span>
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-xs font-black sm:text-sm">{quest.title}</h2>
              <p className="hidden truncate text-[10px] font-semibold text-[#e9d5ff] sm:block">
                {quest.regionName} · {quest.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <StoryBacklogTriggerButton
              count={backlog.count}
              onClick={() => setBacklogOpen(true)}
              variant="warm"
            />
            {!finished && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  finalizeQuest();
                }}
                className="inline-flex cursor-pointer items-center gap-1 border-2 border-[#2a170b] bg-[#2e1636] px-2 py-1 text-[11px] font-black text-[#fde68a] transition hover:bg-[#3f1f4a]"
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
              aria-label="关闭支线剧场"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full shrink-0 border-b border-[#2a170b] bg-[#2e1636]">
          <div
            className="h-full bg-gradient-to-r from-[#c084fc] via-[#f472b6] to-[#fde047] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden bg-[#16100a]">
          <img
            src={`./scenes/hd/${activeBackdrop}`}
            alt={quest.regionName}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-92"
            style={{ imageRendering: 'pixelated' }}
            draggable={false}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: MOOD_OVERLAY[mood] }}
          />

          {puzzleOpen && quest.puzzle ? (
            <div className="relative z-10 flex flex-1 items-center justify-center overflow-y-auto p-3 sm:p-5">
              <MainStoryPuzzleStage puzzle={quest.puzzle} onSolved={handlePuzzleSolved} />
            </div>
          ) : finished && result ? (
            <div className="relative z-10 flex flex-1 items-center justify-center overflow-y-auto p-4">
              <div
                className="w-full max-w-[520px] border-2 border-[#2a170b] bg-[#fdf4dc]/96 p-4 text-center text-[#3b210e] sm:p-5"
                style={{
                  boxShadow: 'inset 0 0 0 2px #7e22ce, 0 6px 0 rgba(10,6,3,0.78)',
                }}
              >
                <div className="mb-1.5 inline-flex items-center gap-1.5 border-2 border-[#2a170b] bg-[#fde047] px-3 py-0.5 text-[11px] font-black text-[#451a03]">
                  <PixelUiIcon name="check" size={12} />
                  <span>{categoryLabel} · 已圆满完成</span>
                </div>
                <h3 className="text-base font-black text-[#2e1809] sm:text-lg">
                  {quest.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed font-semibold text-[#6b3d1e]">
                  {quest.synopsis}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 border-2 border-[#c084fc] bg-[#faf5ff] px-3 py-2 text-xs font-black">
                  <span className="inline-flex items-center gap-1 border border-[#7e22ce] bg-[#f3e8ff] px-2 py-0.5 text-[#581c87]">
                    <PixelUiIcon name="star" size={12} />
                    <span>纪念信物：{result.keepsakeName}</span>
                  </span>
                  {result.rewardCoinsGranted > 0 && (
                    <span className="inline-flex items-center gap-1 border border-[#b45309] bg-[#fef3c7] px-2 py-0.5 text-[#78350f]">
                      <PixelUiIcon name="honey" size={12} />
                      <span>+{result.rewardCoinsGranted} 蜜罐币</span>
                    </span>
                  )}
                </div>

                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onClose();
                    }}
                    className="px-btn px-btn-accent !min-h-[32px] !px-4 text-xs font-black"
                  >
                    <PixelUiIcon name="door" size={13} />
                    <span>收好信物 · 返回手账</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex flex-1 flex-col justify-end gap-2 px-3 pt-4 pb-3 sm:px-5 sm:pb-4">
              <div className="flex min-h-[104px] items-end justify-between gap-3 sm:min-h-[122px]">
                {activeSpeakerId ? (
                  <div className="flex items-end gap-2.5">
                    <PixelPortrait
                      npcId={activeSpeakerId}
                      speakerName={activeSpeakerName}
                      expression={activeExpression}
                      dialogueText={formattedText}
                      size="lg"
                      tone="amber"
                      className="!h-[92px] !w-[92px] sm:!h-[110px] sm:!w-[110px]"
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
                  <div className="mb-1 inline-flex items-center gap-1.5 border-2 border-[#facc15]/70 bg-[#1a120b]/92 px-3 py-1 text-xs font-black text-[#fde68a]">
                    <PixelUiIcon name="book" size={13} />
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

              {waitingForChoice && currentBeat?.choices && (
                <div className="grid gap-1.5">
                  {currentBeat.choices.map((choice, idx) => (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => handleSelectChoice(choice)}
                      className="flex cursor-pointer items-center gap-2 border-2 border-[#2a170b] bg-[#fff7df]/96 px-3 py-1.5 text-left text-xs font-black text-[#3b210e] transition hover:-translate-y-0.5 hover:bg-[#fde68a]"
                    >
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center border border-[#2a170b] bg-[#c084fc] font-mono text-[10px] font-black text-[#2e1065]">
                        {idx + 1}
                      </span>
                      <span className="flex-1 leading-snug">{choice.label}</span>
                      <PixelUiIcon name="play" size={11} />
                    </button>
                  ))}
                </div>
              )}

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
                    <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-[#7e22ce] align-middle" />
                  )}
                </p>
                <div className="mt-2 flex items-center justify-between border-t border-dashed border-[#c8a26a] pt-1.5 text-[10px] font-black text-[#7c370f]">
                  <span>
                    {waitingForChoice
                      ? '请选择你的回应'
                      : isTyping
                        ? '点击立即显示全文'
                        : '点击或按 Space 继续 · L 回放'}
                  </span>
                  {!waitingForChoice && (
                    <span className="inline-flex items-center gap-1 border border-[#7c370f] bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#451a03]">
                      <span>继续</span>
                      <span aria-hidden="true">▸</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <StoryBacklogModal
        open={backlogOpen}
        onClose={() => setBacklogOpen(false)}
        title={`支线回放 · ${quest.title}`}
        entries={backlog.entries}
        theme="warm"
      />
    </div>
  );
};
