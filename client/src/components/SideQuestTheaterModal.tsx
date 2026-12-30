import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { formatStoryLine } from '../lib/mainStoryScript';
import {
  SIDE_QUESTS,
  completeSideQuest,
  getSideQuestById,
  type CompleteSideQuestResult,
  type SideQuestId,
} from '../lib/storyArcs/sideQuests';
import type { StoryChoice } from '../lib/storyArcs/types';
import { soundEngine } from '../lib/sound';
import {
  StorySpeakerPortrait,
  useTypewriterText,
  type PortraitExpression,
} from './PixelPortrait';
import { PixelUiIcon } from './PixelUiIcons';
import { MainStoryPuzzleStage } from './MainStoryPuzzleStage';
import {
  getCutsceneSpeakerAnchor,
  setActiveStoryCutscene,
  STORY_SPEAKER_POSITIONS_EVENT,
  type CutsceneSpeakerRef,
} from '../lib/storyArcs/cutsceneStaging';
import {
  StoryBacklogModal,
  StoryBacklogTriggerButton,
  useStoryBacklog,
} from './StoryBacklogModal';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';

export interface SideQuestTheaterModalProps {
  open: boolean;
  questId: SideQuestId;
  playerName: string;
  onClose: () => void;
  onCompleted?: () => void;
}

const OS_EMOJI_STRIP_RE = /[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu;

function sanitizeStoryText(text: string): string {
  return text.replace(OS_EMOJI_STRIP_RE, '');
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function isInteractiveControlTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'button, a[href], [role="button"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="switch"], summary',
    ),
  );
}

function exitActiveModalFullscreen(root: HTMLElement | null): boolean {
  if (!root) return false;
  const candidates: HTMLElement[] = [];
  if (root.matches('.px-modal[data-px-fullscreen="true"]')) {
    candidates.push(root);
  }
  candidates.push(
    ...Array.from(
      root.querySelectorAll<HTMLElement>('.px-modal[data-px-fullscreen="true"]'),
    ),
  );
  const fsModals = candidates.filter((el) => el.getClientRects().length > 0);
  const topFs = fsModals[fsModals.length - 1];
  if (!topFs) return false;
  topFs.removeAttribute('data-px-fullscreen');
  const fsBtn = topFs.querySelector<HTMLButtonElement>(
    '[data-px-fullscreen-btn], .px-fullscreen-btn',
  );
  fsBtn?.setAttribute('aria-pressed', 'false');
  soundEngine.playClick();
  window.requestAnimationFrame(() => {
    window.dispatchEvent(new Event('resize'));
  });
  return true;
}

/**
 * Live Overworld Guardian-Tales Floating Speech Bubble Player for all 12 Side Quests.
 * Keeps the animated town 100% live underneath with anchored speech bubbles & embedded puzzles.
 */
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
  const [replyFollowUpIdx, setReplyFollowUpIdx] = useState(-1);
  const [revealSignal, setRevealSignal] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [bubbleMode, setBubbleMode] = useState(true);
  const [puzzleOpen, setPuzzleOpen] = useState(false);
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  const [result, setResult] = useState<CompleteSideQuestResult | null>(null);
  const [saveErrorToast, setSaveErrorToast] = useState<string | null>(null);
  const [backlogOpen, setBacklogOpen] = useState(false);
  const [speakerPosTick, setSpeakerPosTick] = useState(0);
  const [beatPulse, setBeatPulse] = useState<'none' | 'shake' | 'strike'>('none');
  const [choiceFocusIdx, setChoiceFocusIdx] = useState(0);
  const lastCueKeyRef = useRef<string>('');
  const saveErrorToastTimerRef = useRef<number | null>(null);

  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [toolbarBottom, setToolbarBottom] = useState(92);
  const completionCardRef = useRef<HTMLDivElement | null>(null);
  const completionCloseButtonRef = useRef<HTMLButtonElement | null>(null);
  const choiceButtonsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const backlog = useStoryBacklog(160);
  const completedRef = useRef(false);
  const choiceSubmittedRef = useRef(false);
  const finishedAtRef = useRef<number>(0);
  const speakerSideMapRef = useRef<Map<string, -1 | 0 | 1>>(new Map());
  const ownsCutsceneRef = useRef(false);

  useEffect(() => {
    if (saveErrorToastTimerRef.current !== null) {
      window.clearTimeout(saveErrorToastTimerRef.current);
      saveErrorToastTimerRef.current = null;
    }
    setSaveErrorToast(null);
    if (!open) {
      lastCueKeyRef.current = '';
      return;
    }
    setBeatIndex(0);
    setActiveReply(null);
    setReplyFollowUpIdx(-1);
    setRevealSignal(0);
    setPuzzleOpen(false);
    setPuzzleSolved(false);
    setResult(null);
    setBacklogOpen(false);
    setBeatPulse('none');
    lastCueKeyRef.current = '';
    completedRef.current = false;
    choiceSubmittedRef.current = false;
    finishedAtRef.current = 0;
    speakerSideMapRef.current.clear();
    backlog.clearEntries();
    soundEngine.playPageTurn();
  }, [open, questId, backlog.clearEntries]);

  useEffect(() => {
    return () => {
      if (saveErrorToastTimerRef.current !== null) {
        window.clearTimeout(saveErrorToastTimerRef.current);
        saveErrorToastTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onSaveSlotChanged = () => {
      completedRef.current = false;
      if (ownsCutsceneRef.current) {
        ownsCutsceneRef.current = false;
        setActiveStoryCutscene(null);
      }
      onClose();
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const claimDialogFocus = () => {
      const root = dialogRootRef.current;
      if (!root) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && !root.contains(active)) {
        active.blur();
      }
      if (!root.contains(document.activeElement)) {
        root.focus({ preventScroll: true });
      }
    };
    claimDialogFocus();
    const rafId = window.requestAnimationFrame(claimDialogFocus);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [open, questId]);

  const finished = result !== null;
  const puzzleTriggerIndex = quest.puzzle
    ? (quest.puzzleTriggerBeatIndex ?? Math.max(1, Math.floor(quest.beats.length * 0.5)))
    : -1;
  const currentBeat = quest.beats[Math.min(beatIndex, quest.beats.length - 1)];
  const activeFollowUp =
    activeReply && replyFollowUpIdx >= 0 && activeReply.followUpBeats
      ? (activeReply.followUpBeats[replyFollowUpIdx] ?? null)
      : null;

  const activeSpeakerId: string | null = activeFollowUp
    ? (activeFollowUp.speakerId ?? null)
    : activeReply
      ? activeReply.replySpeakerId
      : (currentBeat?.speakerId ?? null);
  const activeSpeakerName = activeFollowUp
    ? activeFollowUp.speakerName
    : activeReply
      ? activeReply.replySpeakerName
      : (currentBeat?.speakerName ?? '小镇奇闻');
  const activeSpeakerTitle = activeFollowUp
    ? activeFollowUp.speakerTitle
    : activeReply
      ? activeReply.replySpeakerTitle
      : currentBeat?.speakerTitle;
  const activeExpression: PortraitExpression | undefined = activeFollowUp
    ? activeFollowUp.expression
    : activeReply
      ? activeReply.replyExpression
      : currentBeat?.expression;
  const isNarratorBeat = !activeSpeakerId;
  const activeMood = currentBeat?.mood ?? 'warm';

  const rawText = activeFollowUp
    ? activeFollowUp.text
    : activeReply
      ? activeReply.replyText
      : (currentBeat?.text ?? '');
  const formattedText = useMemo(
    () => sanitizeStoryText(formatStoryLine(rawText, playerName)),
    [rawText, playerName],
  );
  const waitingForChoice = Boolean(
    !finished && !activeReply && currentBeat?.choices && currentBeat.choices.length > 0,
  );

  // Trigger dramatic mood audio cues & micro-shake matching Main Story parity
  useEffect(() => {
    if (!open || finished || puzzleOpen || activeReply) return;
    const cueKey = `${quest.id}:${beatIndex}`;
    if (lastCueKeyRef.current === cueKey) return;
    lastCueKeyRef.current = cueKey;
    if (activeMood === 'tension' || activeMood === 'action') {
      soundEngine.playStoryBeatCue(activeMood);
      setBeatPulse('shake');
    } else if (activeMood === 'mystery' && beatIndex === 0) {
      soundEngine.playStoryBeatCue('mystery');
    } else if (activeMood === 'sorrow' && beatIndex === 0) {
      soundEngine.playStoryBeatCue('sorrow');
    } else if (activeMood === 'festival' && beatIndex === 0) {
      soundEngine.playStoryBeatCue('festival');
    }
  }, [open, finished, puzzleOpen, activeReply, quest.id, beatIndex, activeMood]);

  useEffect(() => {
    if (beatPulse === 'none') return;
    const timer = window.setTimeout(() => setBeatPulse('none'), 360);
    return () => window.clearTimeout(timer);
  }, [beatPulse]);

  const castSpeakers = useMemo<CutsceneSpeakerRef[]>(() => {
    const seen = new Set<string>();
    const list: CutsceneSpeakerRef[] = [];
    const add = (id?: string | null, name?: string | null) => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      list.push({ speakerId: id, name: name?.trim() || id });
    };
    for (const beat of quest.beats) {
      add(beat.speakerId, beat.speakerName);
      add(beat.coStarId, beat.coStarName);
      if (beat.choices) {
        for (const ch of beat.choices) {
          add(ch.replySpeakerId, ch.replySpeakerName);
          if (ch.followUpBeats) {
            for (const fb of ch.followUpBeats) {
              add(fb.speakerId, fb.speakerName);
            }
          }
        }
      }
    }
    return list;
  }, [quest]);

  useEffect(() => {
    if (!open) return;
    const onPos = () => setSpeakerPosTick((t) => t + 1);
    window.addEventListener(STORY_SPEAKER_POSITIONS_EVENT, onPos);
    return () => window.removeEventListener(STORY_SPEAKER_POSITIONS_EVENT, onPos);
  }, [open]);

  const bubblePos = useMemo(() => {
    void speakerPosTick;
    const minBottom = waitingForChoice ? 8 : 18;
    const maxBottom = waitingForChoice ? 20 : 46;
    const fallbackBottom = waitingForChoice ? 14 : 34;
    const liveSpeaker = getCutsceneSpeakerAnchor(activeSpeakerId);
    if (liveSpeaker) {
      const boxLeftPct = Math.max(22, Math.min(78, liveSpeaker.xPct));
      const bottomPct = Math.max(minBottom, Math.min(maxBottom, 100 - liveSpeaker.yPct + 14));
      const tailLeftPct = Math.max(12, Math.min(88, 50 + (liveSpeaker.xPct - boxLeftPct) * 3.1));
      return { leftPct: boxLeftPct, bottomPct, tailLeftPct, hasLiveAnchor: true };
    }
    if (!activeSpeakerId) {
      return { leftPct: 50, bottomPct: fallbackBottom, tailLeftPct: 50, hasLiveAnchor: false };
    }
    const map = speakerSideMapRef.current;
    let offset = map.get(activeSpeakerId);
    if (offset === undefined) {
      const idx = map.size;
      offset = idx === 0 ? 0 : idx % 2 === 1 ? -1 : 1;
      map.set(activeSpeakerId, offset);
    }
    return {
      leftPct: Math.max(26, Math.min(74, 50 + offset * 14)),
      bottomPct: fallbackBottom,
      tailLeftPct: 50,
      hasLiveAnchor: false,
    };
  }, [activeSpeakerId, speakerPosTick, waitingForChoice]);

  // Broadcast Cutscene Lock while side-quest Guardian-Tales bubbles are open so town NPCs pause calmly
  useEffect(() => {
    if (!open) {
      if (ownsCutsceneRef.current) {
        ownsCutsceneRef.current = false;
        setActiveStoryCutscene(null);
      }
      return;
    }
    ownsCutsceneRef.current = true;
    setActiveStoryCutscene({
      active: true,
      kind: 'side',
      zone: null,
      triggerX: 320,
      triggerY: 274,
      targetNpcIds: activeSpeakerId ? [activeSpeakerId] : [],
      activeSpeakerId,
      castSpeakers,
    });
  }, [open, quest.id, activeSpeakerId, castSpeakers]);

  useEffect(() => () => {
    if (ownsCutsceneRef.current) {
      ownsCutsceneRef.current = false;
      setActiveStoryCutscene(null);
    }
  }, []);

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

  const {
    visibleText,
    isTyping: typewriterIsTyping,
    shownCount,
    total: totalLineChars,
  } = useTypewriterText(
    open && !finished ? formattedText : '',
    18,
    activeSpeakerId ?? 'narrator',
    revealSignal,
    setIsTyping,
  );
  const isLineComplete = totalLineChars === 0 || shownCount >= totalLineChars;
  const isLineTyping = !isLineComplete && (typewriterIsTyping || isTyping);
  const isFinalLineOfQuest = useMemo(() => {
    if (waitingForChoice) return false;
    if (activeReply) {
      const followUps = activeReply.followUpBeats ?? [];
      if (replyFollowUpIdx + 1 < followUps.length) return false;
    }
    if (quest.puzzle && !puzzleSolved && beatIndex === puzzleTriggerIndex) return false;
    return beatIndex + 1 >= quest.beats.length;
  }, [
    waitingForChoice,
    activeReply,
    replyFollowUpIdx,
    quest.puzzle,
    puzzleSolved,
    beatIndex,
    puzzleTriggerIndex,
    quest.beats.length,
  ]);

  const finalizeQuest = useCallback(() => {
    if (completedRef.current) return;
    const res = completeSideQuest(quest.id);
    if (!res.ok) {
      setSaveErrorToast('存储空间不足，进度保存失败，请清理空间后重试');
      if (saveErrorToastTimerRef.current !== null) {
        window.clearTimeout(saveErrorToastTimerRef.current);
      }
      saveErrorToastTimerRef.current = window.setTimeout(() => {
        setSaveErrorToast(null);
        saveErrorToastTimerRef.current = null;
      }, 4500);
      return;
    }
    if (saveErrorToastTimerRef.current !== null) {
      window.clearTimeout(saveErrorToastTimerRef.current);
      saveErrorToastTimerRef.current = null;
    }
    setSaveErrorToast(null);
    completedRef.current = true;
    setPuzzleOpen(false);
    finishedAtRef.current =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    setResult(res);
    soundEngine.playSecretUnlock();
    onCompleted?.();
  }, [quest.id, onCompleted]);

  useEffect(() => {
    if (!open || !finished) return;
    if (finishedAtRef.current === 0) {
      finishedAtRef.current =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
    completionCloseButtonRef.current?.focus({ preventScroll: true });
    const rafId = window.requestAnimationFrame(() => {
      completionCloseButtonRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, finished]);

  useEffect(() => {
    if (!activeReply) {
      choiceSubmittedRef.current = false;
    }
  }, [open, questId, beatIndex, activeReply]);

  const handleSelectChoice = useCallback(
    (choice: StoryChoice) => {
      if (
        choiceSubmittedRef.current ||
        activeReply ||
        finished ||
        puzzleOpen ||
        backlogOpen
      ) {
        return;
      }
      choiceSubmittedRef.current = true;
      if (choice.isContradictionStrike) {
        soundEngine.playStoryBeatCue('strike');
        setBeatPulse('strike');
      } else {
        soundEngine.playClick();
      }
      backlog.pushEntry({
        speaker: playerName || '你',
        speakerId: null,
        text: `「${choice.label}」`,
        chapter: `支线 · ${quest.title}`,
        tag: 'choice',
      });
      setActiveReply(choice);
      setReplyFollowUpIdx(-1);
      setRevealSignal(0);
    },
    [activeReply, finished, puzzleOpen, backlogOpen, backlog, playerName, quest.title],
  );

  const handleAdvance = useCallback(() => {
    if (finished || backlogOpen || puzzleOpen) return;
    if (isLineTyping) {
      soundEngine.playClick();
      setRevealSignal((n) => n + 1);
      return;
    }
    if (waitingForChoice) return;
    if (activeReply) {
      const followUps = activeReply.followUpBeats ?? [];
      if (replyFollowUpIdx + 1 < followUps.length) {
        soundEngine.playPageTurn();
        setReplyFollowUpIdx((i) => i + 1);
        setRevealSignal(0);
        return;
      }
      soundEngine.playPageTurn();
      choiceSubmittedRef.current = false;
      setActiveReply(null);
      setReplyFollowUpIdx(-1);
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
    isLineTyping,
    waitingForChoice,
    activeReply,
    replyFollowUpIdx,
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
    backlog.pushEntry({
      speaker: '机关破解',
      speakerId: null,
      text: quest.puzzle
        ? `成功破解机关【${quest.puzzle.title}】：${quest.puzzle.solvedMessage}`
        : '机关已破解',
      chapter: `支线 · ${quest.title}`,
      tag: 'clue',
    });
    if (beatIndex + 1 >= quest.beats.length) {
      finalizeQuest();
    } else {
      setBeatIndex((idx) => idx + 1);
    }
  }, [backlog, beatIndex, finalizeQuest, quest.beats.length, quest.puzzle, quest.title]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.isComposing || ev.keyCode === 229) {
        return;
      }
      if (!isElementTopmostDialog(dialogRootRef.current)) {
        return;
      }
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (backlogOpen || puzzleOpen) {
        // StoryBacklogModal & MainStoryPuzzleStage own Escape, L, and H cleanly while open
        return;
      }
      const hasModifier = ev.ctrlKey || ev.metaKey || ev.altKey;
      if (!hasModifier && finished && (ev.key === ' ' || ev.key === 'Enter')) {
        const isCompletionDismissBtn =
          completionCloseButtonRef.current !== null &&
          ev.target === completionCloseButtonRef.current;
        if (
          !isCompletionDismissBtn &&
          ev.target instanceof Node &&
          dialogRootRef.current?.contains(ev.target) &&
          isInteractiveControlTarget(ev.target)
        ) {
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (ev.repeat || now - finishedAtRef.current < 400) {
          return;
        }
        soundEngine.playClick();
        onClose();
        return;
      }
      if (!hasModifier && !finished && (ev.key === ' ' || ev.key === 'Enter')) {
        if (
          ev.target instanceof Node &&
          dialogRootRef.current?.contains(ev.target) &&
          isInteractiveControlTarget(ev.target)
        ) {
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.repeat) {
          return;
        }
        handleAdvance();
        return;
      }
      if (ev.repeat) {
        return;
      }
      if (!hasModifier && ev.key === 'Escape') {
        if (document.fullscreenElement) {
          return;
        }
        if (exitActiveModalFullscreen(dialogRootRef.current)) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        soundEngine.playClick();
        onClose();
        return;
      }
      if (!hasModifier && (ev.key === 'l' || ev.key === 'L')) {
        ev.preventDefault();
        ev.stopPropagation();
        soundEngine.playClick();
        setBacklogOpen(true);
        return;
      }
      if (
        !hasModifier &&
        waitingForChoice &&
        currentBeat?.choices &&
        ['1', '2', '3', '4'].includes(ev.key)
      ) {
        const picked = currentBeat.choices[Number(ev.key) - 1];
        if (picked) {
          ev.preventDefault();
          ev.stopPropagation();
          handleSelectChoice(picked);
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, backlogOpen, finished, puzzleOpen, waitingForChoice, currentBeat, handleSelectChoice, handleAdvance, onClose]);

  // Reset choice cursor cleanly whenever the active choice beat changes
  useEffect(() => {
    setChoiceFocusIdx(0);
    choiceButtonsRef.current = [];
  }, [open, questId, beatIndex, waitingForChoice]);

  // Gamepad controls: A reveal/advance/confirm choice/dismiss, D-Pad/Stick cycle choices, B close, X/LB backlog
  const gamepadStateRef = useRef({
    backlogOpen,
    puzzleOpen,
    finished,
    waitingForChoice,
    isLineTyping,
    choiceFocusIdx,
    choices: (currentBeat?.choices ?? []) as readonly StoryChoice[],
    handleAdvance,
    handleSelectChoice,
    onClose,
  });
  gamepadStateRef.current = {
    backlogOpen,
    puzzleOpen,
    finished,
    waitingForChoice,
    isLineTyping,
    choiceFocusIdx,
    choices: (currentBeat?.choices ?? []) as readonly StoryChoice[],
    handleAdvance,
    handleSelectChoice,
    onClose,
  };

  useEffect(() => {
    if (!open) return;
    return subscribeGamepadFrame((snap) => {
      if (!snap.connected) return;
      const st = gamepadStateRef.current;
      if (st.backlogOpen || st.puzzleOpen) return;
      if (!isElementTopmostDialog(dialogRootRef.current)) return;
      if (isEditableKeyboardTarget(document.activeElement)) return;

      if (snap.justPressed.cancel) {
        if (exitActiveModalFullscreen(dialogRootRef.current)) return;
        soundEngine.playClick();
        st.onClose();
        return;
      }

      if (snap.justPressed.attack || snap.justPressed.lb) {
        soundEngine.playClick();
        setBacklogOpen(true);
        return;
      }

      if (st.finished) {
        const card = completionCardRef.current;
        if (card && (snap.navUp || snap.navDown || snap.navLeft || snap.navRight)) {
          const btns = Array.from(
            card.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
          );
          if (btns.length > 0) {
            const curIdx = btns.indexOf(document.activeElement as HTMLButtonElement);
            const delta = snap.navUp || snap.navLeft ? -1 : 1;
            const nextIdx =
              curIdx < 0
                ? delta > 0
                  ? 0
                  : btns.length - 1
                : (curIdx + delta + btns.length) % btns.length;
            soundEngine.playClick();
            btns[nextIdx]?.focus();
          }
          return;
        }
        if (snap.justPressed.confirm) {
          const activeBtn =
            document.activeElement instanceof HTMLButtonElement &&
            card?.contains(document.activeElement) &&
            !document.activeElement.disabled
              ? document.activeElement
              : null;
          if (activeBtn) {
            activeBtn.click();
          } else {
            soundEngine.playClick();
            st.onClose();
          }
        }
        return;
      }

      if (st.waitingForChoice && st.choices.length > 0) {
        if (snap.navUp) {
          const next = (st.choiceFocusIdx - 1 + st.choices.length) % st.choices.length;
          soundEngine.playClick();
          setChoiceFocusIdx(next);
          choiceButtonsRef.current[next]?.focus();
          return;
        }
        if (snap.navDown) {
          const next = (st.choiceFocusIdx + 1) % st.choices.length;
          soundEngine.playClick();
          setChoiceFocusIdx(next);
          choiceButtonsRef.current[next]?.focus();
          return;
        }
        if (snap.justPressed.confirm) {
          if (st.isLineTyping) {
            soundEngine.playClick();
            setRevealSignal((n) => n + 1);
            return;
          }
          const picked =
            st.choices[Math.min(st.choiceFocusIdx, st.choices.length - 1)] ?? st.choices[0];
          if (picked) {
            st.handleSelectChoice(picked);
          }
        }
        return;
      }

      if (snap.justPressed.confirm) {
        st.handleAdvance();
      }
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const measureToolbar = () => {
      const tb = toolbarRef.current;
      if (tb) {
        const rect = tb.getBoundingClientRect();
        if (rect.height > 0) {
          setToolbarBottom(Math.ceil(rect.bottom));
        }
      }
    };
    measureToolbar();
    const rafId = window.requestAnimationFrame(measureToolbar);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && toolbarRef.current) {
      ro = new ResizeObserver(measureToolbar);
      ro.observe(toolbarRef.current);
    }
    window.addEventListener('resize', measureToolbar);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', measureToolbar);
    };
  }, [open, quest.id, finished, puzzleOpen]);

  if (!open) return null;

  const narratorTopPx = toolbarBottom + 10;

  const categoryLabel =
    quest.category === 'epilogue'
      ? '终章后日谈'
      : quest.category === 'friend'
        ? '亲友传说支线'
        : '地区奇闻支线';

  return (
    <>
      <div
        ref={dialogRootRef}
        tabIndex={-1}
        data-px-theme="cabin"
        data-no-scrim="true"
        data-gamepad-owned="true"
        className="pointer-events-none fixed inset-0 z-[46] select-none outline-none"
        role="dialog"
        aria-modal="false"
        aria-label={`支线实机气泡对话：${quest.title}`}
      >
      {/* Subtle non-blocking atmospheric edge glow matching Main Story mood staging */}
      {!finished && !puzzleOpen && activeMood !== 'warm' && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-all duration-300"
          aria-hidden="true"
          style={{
            boxShadow:
              activeMood === 'tension' || activeMood === 'action'
                ? 'inset 0 0 64px rgba(153, 27, 27, 0.30)'
                : activeMood === 'sorrow'
                  ? 'inset 0 0 60px rgba(30, 58, 138, 0.28)'
                  : activeMood === 'mystery'
                    ? 'inset 0 0 56px rgba(88, 28, 135, 0.28)'
                    : 'inset 0 0 50px rgba(217, 119, 6, 0.22)',
          }}
        />
      )}

      {!finished && !puzzleOpen && !backlogOpen && !waitingForChoice && (
        <div
          onClick={handleAdvance}
          className="pointer-events-auto fixed inset-0 cursor-pointer bg-transparent"
          aria-hidden="true"
        />
      )}

      {/* Slim Floating Top Ribbon */}
      <div
        ref={toolbarRef}
        data-story-toolbar="true"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        className="pointer-events-auto fixed top-[calc(max(0.5rem,var(--safe-top))+46px)] left-1/2 z-40 flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 border-2 border-[#2a170b] bg-[#4c2b56]/94 px-2.5 py-1 text-[#fdf4ff] shadow-[3px_3px_0_rgba(8,5,3,0.75)] lg:flex-nowrap [@media(max-height:500px)]:top-[max(0.375rem,var(--safe-top))]"
      >
        <span className="inline-flex shrink-0 items-center gap-1 border border-[#2a170b] bg-[#fde047] px-1.5 py-0.5 text-[10px] font-black text-[#3b1b06]">
          <PixelUiIcon name="sparkle" size={10} />
          <span>{categoryLabel}</span>
        </span>
        <span
          title={quest.title}
          className="min-w-0 shrink max-w-[140px] truncate text-[11px] font-black md:max-w-[240px]"
        >
          {quest.title}
        </span>
        {!finished && !puzzleOpen && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              soundEngine.playClick();
              setBubbleMode((v) => !v);
            }}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap border border-[#c084fc] bg-[#2e1636] px-1.5 py-0.5 text-[10px] font-black text-[#f3e8ff] hover:bg-[#3f1f4a]"
          >
            <MessageCircle className="h-3 w-3" />
            <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
          </button>
        )}
        <StoryBacklogTriggerButton
          count={backlog.count}
          onClick={() => {
            if (document.activeElement instanceof HTMLElement) {
              document.activeElement.blur();
            }
            setBacklogOpen(true);
          }}
          variant="compact"
        />
        {!finished && !puzzleOpen && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              soundEngine.playClick();
              finalizeQuest();
            }}
            className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap border border-[#c084fc] bg-[#2e1636] px-1.5 py-0.5 text-[10px] font-black text-[#fde68a]"
          >
            <PixelUiIcon name="play" size={9} />
            <span>跳过</span>
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            soundEngine.playClick();
            onClose();
          }}
          className="inline-flex min-h-[28px] min-w-[28px] shrink-0 cursor-pointer items-center justify-center border border-[#2a170b] bg-[#b91c1c] text-white hover:bg-[#dc2626] [@media(pointer:coarse)]:min-h-[34px] [@media(pointer:coarse)]:min-w-[34px]"
          aria-label="关闭支线对话"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      {/* Storage Save Failure Retry Toast */}
      {saveErrorToast && (
        <div
          role="alert"
          aria-live="assertive"
          onClick={(e) => e.stopPropagation()}
          style={{ top: `${toolbarBottom + 8}px` }}
          className="pointer-events-auto fixed left-1/2 z-50 max-w-[calc(100vw-24px)] -translate-x-1/2 border-2 border-rose-300 bg-[#3b1219]/96 px-3 py-1.5 text-center text-xs font-black text-rose-100 shadow-[3px_3px_0_rgba(8,5,3,0.8)]"
        >
          {saveErrorToast}
        </div>
      )}

      {/* Puzzle Overlay */}
      {!finished && puzzleOpen && quest.puzzle && (
        <div
          data-no-scrim="true"
          style={{ paddingTop: `${toolbarBottom + 10}px` }}
          className="safe-modal-pad pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090604]/45"
        >
          <MainStoryPuzzleStage
            puzzle={quest.puzzle}
            onSolved={handlePuzzleSolved}
            onCancel={onClose}
            continueLabel="继续支线剧情"
          />
        </div>
      )}

      {/* Completion Keepsake Banner */}
      {finished && result && (
        <div
          data-no-scrim="true"
          style={{ paddingTop: `${toolbarBottom + 10}px` }}
          className="safe-modal-pad pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090604]/38"
        >
          <div
            ref={completionCardRef}
            data-gamepad-scope="modal"
            data-gamepad-owned="true"
            className="flex max-h-full w-full max-w-[480px] flex-col overflow-hidden border-2 border-[#2a170b] bg-[#fdf4dc]/97 text-center text-[#3b210e]"
            style={{
              boxShadow: 'inset 0 0 0 2px #7e22ce, 0 6px 0 rgba(10,6,3,0.75)',
            }}
          >
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="mb-1.5 inline-flex items-center gap-1.5 border-2 border-[#2a170b] bg-[#fde047] px-3 py-0.5 text-[11px] font-black text-[#451a03]">
                <PixelUiIcon name="check" size={12} />
                <span>{categoryLabel} · 已完成</span>
              </div>
              <h3 className="text-base font-black text-[#2e1809]">{quest.title}</h3>
              <p className="mt-1 text-xs leading-relaxed font-semibold text-[#6b3d1e]">
                {quest.synopsis}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 border-2 border-[#c084fc] bg-[#faf5ff] px-3 py-1.5 text-xs font-black">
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
            </div>
            <div className="flex shrink-0 justify-center border-t-2 border-[#d9a660] bg-[#f7ead0] px-4 py-2.5">
              <button
                ref={completionCloseButtonRef}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                className="px-btn px-btn-accent !min-h-[30px] !px-4 text-xs font-black"
              >
                <PixelUiIcon name="door" size={13} />
                <span>收好信物 · 返回小镇</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Speech Bubble */}
      {!finished && !puzzleOpen && bubbleMode && currentBeat && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            handleAdvance();
          }}
          className={`pointer-events-auto fixed z-20 flex max-h-[calc(96%-62px)] cursor-pointer flex-col transition-all duration-200 ${
            isNarratorBeat
              ? '[@media(max-height:460px)]:!top-[var(--narrator-top,64px)] [@media(max-height:460px)]:!max-h-[calc(100%-var(--narrator-top,64px)-max(8px,var(--safe-bottom))-8px)]'
              : '[@media(max-height:460px)]:!bottom-[max(8px,var(--safe-bottom))] [@media(max-height:460px)]:!max-h-[calc(100%-var(--narrator-top,64px)-max(8px,var(--safe-bottom))-8px)]'
          }`}
          style={
            (isNarratorBeat
              ? {
                  '--narrator-top': `${narratorTopPx}px`,
                  left: '50%',
                  top: `max(${toolbarBottom + 10}px, 14%)`,
                  transform: 'translateX(-50%)',
                  width: 'min(460px, 86%)',
                  maxHeight: `calc(100% - ${toolbarBottom + 26}px)`,
                }
              : {
                  '--narrator-top': `${narratorTopPx}px`,
                  left: `clamp(calc(min(410px, 92vw) / 2 + max(8px, var(--safe-left))), ${bubblePos.leftPct}%, calc(100% - min(410px, 92vw) / 2 - max(8px, var(--safe-right))))`,
                  bottom: `max(${bubblePos.bottomPct}%, calc(var(--safe-bottom) + 8px))`,
                  transform: 'translateX(-50%)',
                  width: 'min(410px, 92vw)',
                  maxHeight: `calc(100% - max(${bubblePos.bottomPct}%, calc(var(--safe-bottom) + 8px)) - ${narratorTopPx}px)`,
                }) as React.CSSProperties & Record<'--narrator-top', string>
          }
        >
          <div
            className={`min-h-0 flex-1 overflow-y-auto border-2 px-3 py-2.5 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)] transition-transform duration-150 ${
              beatPulse === 'shake'
                ? 'translate-x-1.5 -translate-y-0.5'
                : beatPulse === 'strike'
                  ? 'scale-[1.03]'
                  : ''
            } ${
              isNarratorBeat
                ? 'border-purple-400/80 bg-[#1a1026]/95 text-purple-50'
                : 'border-[#593318] bg-[#fffbeb]/97 text-[#29170a]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <StorySpeakerPortrait
                speakerId={activeSpeakerId ?? undefined}
                speakerName={activeSpeakerName}
                dialogueText={formattedText}
                expression={activeExpression}
                typedLength={shownCount}
                muteBlips={true}
                isNarrator={isNarratorBeat}
                size="sm"
                tone={isNarratorBeat ? 'sky' : 'wood'}
              />
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`px-1.5 py-0.5 text-[11px] font-black ${
                      isNarratorBeat
                        ? 'bg-purple-500/25 text-purple-200'
                        : 'bg-[#4c2b56] text-[#fef08a]'
                    }`}
                  >
                    {activeSpeakerName}
                  </span>
                  <span className="text-[10px] font-black opacity-75">
                    {waitingForChoice
                      ? '请选择'
                      : !isLineComplete
                        ? '显示全文'
                        : isFinalLineOfQuest
                          ? '结束对话 ▼'
                          : '继续 ▼'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed font-bold whitespace-pre-wrap break-words sm:text-[13px]">
                  {visibleText}
                </p>
              </div>
            </div>
          </div>

          {!isNarratorBeat && bubblePos.hasLiveAnchor && (
            <div className="relative h-1.5 w-full shrink-0">
              <div
                style={{ left: `${bubblePos.tailLeftPct}%` }}
                className="absolute -top-1.5 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#593318] bg-[#fffbeb]"
              />
            </div>
          )}

          {waitingForChoice && currentBeat.choices && (
            <div
              data-gamepad-scope="modal"
              data-gamepad-owned="true"
              onClick={(e) => e.stopPropagation()}
              className="mt-2.5 grid shrink-0 gap-1.5 [@media(max-height:460px)]:max-h-[46%] [@media(max-height:460px)]:overflow-y-auto"
            >
              {currentBeat.choices.map((choice, idx) => (
                <button
                  key={choice.id}
                  ref={(el) => {
                    choiceButtonsRef.current[idx] = el;
                  }}
                  type="button"
                  data-choice-focused={choiceFocusIdx === idx ? 'true' : undefined}
                  onMouseEnter={() => setChoiceFocusIdx(idx)}
                  onClick={() => handleSelectChoice(choice)}
                  className={`flex cursor-pointer items-center gap-2 border-2 border-[#2a170b] px-2.5 py-1.5 text-left text-xs font-black text-[#3b210e] shadow-[3px_3px_0_rgba(12,7,3,0.72)] transition hover:bg-[#fde68a] focus-visible:outline-2 focus-visible:outline-[#fde047] ${
                    choiceFocusIdx === idx ? 'bg-[#fef08a]/97 ring-2 ring-[#a855f7]' : 'bg-[#fff7df]/97'
                  }`}
                >
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center border border-[#2a170b] bg-[#c084fc] font-mono text-[10px] font-black text-[#2e1065]">
                    {idx + 1}
                  </span>
                  <span className="flex-1 leading-snug">{choice.label}</span>
                  <PixelUiIcon name="play" size={10} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Optional Subtitle Bar */}
      {!finished && !puzzleOpen && !bubbleMode && currentBeat && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            handleAdvance();
          }}
          style={{ maxHeight: `calc(100% - ${narratorTopPx + 12}px)` }}
          className="pointer-events-auto fixed inset-x-3 bottom-[max(0.75rem,var(--safe-bottom))] z-20 mx-auto flex max-h-[calc(96%-62px)] max-w-3xl cursor-pointer flex-col"
        >
          {waitingForChoice && currentBeat.choices && (
            <div
              data-gamepad-scope="modal"
              data-gamepad-owned="true"
              onClick={(e) => e.stopPropagation()}
              className="mb-2 grid shrink-0 gap-1.5 [@media(max-height:460px)]:max-h-[46%] [@media(max-height:460px)]:overflow-y-auto"
            >
              {currentBeat.choices.map((choice, idx) => (
                <button
                  key={choice.id}
                  ref={(el) => {
                    choiceButtonsRef.current[idx] = el;
                  }}
                  type="button"
                  data-choice-focused={choiceFocusIdx === idx ? 'true' : undefined}
                  onMouseEnter={() => setChoiceFocusIdx(idx)}
                  onClick={() => handleSelectChoice(choice)}
                  className={`flex cursor-pointer items-center gap-2 border-2 border-[#2a170b] px-3 py-1.5 text-left text-xs font-black text-[#3b210e] hover:bg-[#fde68a] focus-visible:outline-2 focus-visible:outline-[#fde047] ${
                    choiceFocusIdx === idx ? 'bg-[#fef08a]/97 ring-2 ring-[#a855f7]' : 'bg-[#fff7df]/97'
                  }`}
                >
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center border border-[#2a170b] bg-[#c084fc] font-mono text-[10px] font-black text-[#2e1065]">
                    {idx + 1}
                  </span>
                  <span className="flex-1 leading-snug">{choice.label}</span>
                </button>
              ))}
            </div>
          )}
          <div className="min-h-0 overflow-y-auto border-2 border-purple-400/85 bg-[#160d20]/94 px-3.5 py-2.5 text-purple-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]">
            <div className="flex items-start gap-2.5">
              <StorySpeakerPortrait
                speakerId={activeSpeakerId ?? undefined}
                speakerName={activeSpeakerName}
                dialogueText={formattedText}
                expression={activeExpression}
                typedLength={shownCount}
                muteBlips={true}
                isNarrator={isNarratorBeat}
                size="sm"
                tone="amber"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-xs font-black text-purple-200">
                  <span>
                    {activeSpeakerName}
                    {activeSpeakerTitle ? ` · ${activeSpeakerTitle}` : ''}
                  </span>
                  <span className="text-[10px] opacity-75">
                    {waitingForChoice ? (
                      <>
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          按键 1-4 选择
                        </span>
                        <span className="md:hidden [@media(pointer:coarse)]:inline">请选择回应</span>
                      </>
                    ) : !isLineComplete ? (
                      <>
                        点击
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          {' '}/ Space
                        </span>{' '}
                        显示全文
                      </>
                    ) : isFinalLineOfQuest ? (
                      <>
                        点击
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          {' '}/ Space
                        </span>{' '}
                        结束对话 ▼
                      </>
                    ) : (
                      <>
                        点击
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          {' '}/ Space
                        </span>{' '}
                        继续 ▼
                      </>
                    )}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed font-bold sm:text-sm">
                  {visibleText}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      </div>

      {/* Story Backlog Overlay (rendered outside z-[46] stacking context so z-[75] stays on top) */}
      <StoryBacklogModal
        open={backlogOpen}
        onClose={() => setBacklogOpen(false)}
        title={`支线回放 · ${quest.title}`}
        entries={backlog.entries}
        theme="warm"
      />
    </>
  );
};
