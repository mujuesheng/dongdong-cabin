import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import {
  completeStoryNode,
  formatStoryLine,
  getStoryNodeById,
  getStoryRegionArc,
  isStoryNodeGateSatisfied,
  loadMainStoryState,
  matchesStoryBeatFlags,
  recordStoryChoiceOutcome,
  resolveActiveStoryEnding,
  STORY_ENDINGS_CATALOG,
  STORY_NODE_WORLD_SPOTS,
  triggerMainStoryWayfindZone,
  unlockMandatoryActClues,
  type CompleteStoryNodeResult,
  type StoryChoice,
  type StoryQuestNodeId,
  type StoryWorldAnchor,
} from '../lib/mainStoryScript';
import { soundEngine } from '../lib/sound';
import { disposeFireworkAudio, launchFireworkShow } from '../lib/townFireworks';
import { saveEquippedTitleId } from '../lib/townPassport';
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
import {
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';

export interface MainStoryTheaterModalProps {
  open: boolean;
  nodeId: StoryQuestNodeId;
  playerName: string;
  /** Optional live screen anchor (0..100%) from the clicked NPC / ground spot in the overworld */
  anchor?: StoryWorldAnchor | null;
  onClose: () => void;
  onNodeCompleted?: (result: CompleteStoryNodeResult) => void;
}

const OS_EMOJI_STRIP_RE = /[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu;

function sanitizeStoryText(text: string): string {
  return text.replace(OS_EMOJI_STRIP_RE, '');
}

const VN_AUTO_SPEED_STORAGE_KEY = 'dongdong_vn_auto_speed_v1';
type VnAutoPlaySpeed = 1 | 1.5 | 2;
const VN_AUTO_SPEED_OPTIONS: readonly VnAutoPlaySpeed[] = [1, 1.5, 2];

function loadVnAutoSpeed(): VnAutoPlaySpeed {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 1;
    const raw = window.localStorage.getItem(VN_AUTO_SPEED_STORAGE_KEY);
    if (raw === '1.5') return 1.5;
    if (raw === '2') return 2;
    if (raw === '1') return 1;
  } catch {
    // Ignore storage quota or restricted context errors
  }
  return 1;
}

function saveVnAutoSpeed(speed: VnAutoPlaySpeed): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(VN_AUTO_SPEED_STORAGE_KEY, String(speed));
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

function nextVnAutoSpeed(current: VnAutoPlaySpeed): VnAutoPlaySpeed {
  const idx = VN_AUTO_SPEED_OPTIONS.indexOf(current);
  return VN_AUTO_SPEED_OPTIONS[(idx + 1) % VN_AUTO_SPEED_OPTIONS.length];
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

function isOutdoorWorldMounted(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector(
      '[data-outdoor-world-root], [data-outdoor-portal="true"], [data-outdoor-tag="true"], [data-outdoor-tags]',
    ),
  );
}

function exitActiveModalFullscreen(): boolean {
  const fsModals = Array.from(
    document.querySelectorAll<HTMLElement>('.px-modal[data-px-fullscreen="true"]'),
  ).filter((el) => el.getClientRects().length > 0);
  const topFs = fsModals[fsModals.length - 1];
  if (!topFs) return false;
  topFs.removeAttribute('data-px-fullscreen');
  const fsBtn = topFs.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
  fsBtn?.setAttribute('aria-pressed', 'false');
  soundEngine.playClick();
  window.requestAnimationFrame(() => {
    window.dispatchEvent(new Event('resize'));
  });
  return true;
}

/**
 * Live Overworld Guardian-Tales Floating Speech Bubble Controller for all 36 Main Story Acts.
 * - Zero opaque black backdrop covering the world: the real animated town stays 100% live behind it!
 * - Defaults to Floating Speech Bubbles anchored over the speaking actor (matching Mystery Instances 1:1),
 *   with a live toggle to classic compact Subtitle Bar.
 * - Embedded 5-mechanism pixel puzzles float cleanly only when triggered.
 */
export const MainStoryTheaterModal: React.FC<MainStoryTheaterModalProps> = ({
  open,
  nodeId,
  playerName,
  anchor,
  onClose,
  onNodeCompleted,
}) => {
  const node = useMemo(() => getStoryNodeById(nodeId), [nodeId]);
  const regionArc = useMemo(() => getStoryRegionArc(node.regionId), [node.regionId]);

  const [beatIndex, setBeatIndex] = useState(0);
  const [activeReply, setActiveReply] = useState<StoryChoice | null>(null);
  const [replyFollowUpIdx, setReplyFollowUpIdx] = useState(-1);
  const [consequenceToast, setConsequenceToast] = useState<{
    text: string;
    tone: 'strike' | 'note';
  } | null>(null);
  const [chosenId, setChosenId] = useState<string | undefined>(undefined);
  const [revealSignal, setRevealSignal] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [bubbleMode, setBubbleMode] = useState(true);
  const [puzzleOpen, setPuzzleOpen] = useState(false);
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  const [completionResult, setCompletionResult] =
    useState<CompleteStoryNodeResult | null>(null);
  const [saveErrorToast, setSaveErrorToast] = useState<string | null>(null);
  const saveErrorToastTimerRef = useRef<number | null>(null);
  const [titleEquipped, setTitleEquipped] = useState(false);
  const [backlogOpen, setBacklogOpen] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [autoSpeed, setAutoSpeed] = useState<VnAutoPlaySpeed>(() => loadVnAutoSpeed());
  const autoSpeedRef = useRef<VnAutoPlaySpeed>(autoSpeed);
  autoSpeedRef.current = autoSpeed;
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );
  const [isDialogTopmost, setIsDialogTopmost] = useState<boolean>(true);
  const [wasNodeCompleted, setWasNodeCompleted] = useState<boolean>(() =>
    loadMainStoryState().completedNodeIds.includes(nodeId),
  );
  const [speakerPosTick, setSpeakerPosTick] = useState(0);
  const [beatPulse, setBeatPulse] = useState<'none' | 'shake' | 'strike'>('none');
  const [choiceFocusIdx, setChoiceFocusIdx] = useState(0);
  const lastCueKeyRef = useRef<string>('');
  const finishedAtRef = useRef<number>(0);
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const [toolbarBottom, setToolbarBottom] = useState(92);
  const [bannerHeight, setBannerHeight] = useState(0);
  const [isShortViewport, setIsShortViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight <= 460 : false,
  );
  const completionCardRef = useRef<HTMLDivElement | null>(null);
  const choiceButtonsRef = useRef<Array<HTMLButtonElement | null>>([]);

  const backlog = useStoryBacklog(240);
  const completedRef = useRef(false);
  const choiceSubmittedRef = useRef(false);
  const launchedFireworksRef = useRef(false);
  const loggedBeatKeysRef = useRef<Set<string>>(new Set());
  const ownsCutsceneRef = useRef(false);

  // Track a stable speaker-slot side so multi-character exchanges bounce naturally left/right in-world
  const speakerSideMapRef = useRef<Map<string, -1 | 0 | 1>>(new Map());

  const findNextEligibleBeatIndex = useCallback(
    (startIdx: number): number => {
      for (let i = Math.max(0, startIdx); i < node.beats.length; i++) {
        if (matchesStoryBeatFlags(node.beats[i])) return i;
      }
      return -1;
    },
    [node.beats],
  );

  useEffect(() => {
    return () => {
      if (saveErrorToastTimerRef.current !== null) {
        window.clearTimeout(saveErrorToastTimerRef.current);
        saveErrorToastTimerRef.current = null;
      }
      if (launchedFireworksRef.current) {
        launchedFireworksRef.current = false;
        if (!isOutdoorWorldMounted()) {
          disposeFireworkAudio();
        }
      }
    };
  }, []);

  useEffect(() => {
    if (saveErrorToastTimerRef.current !== null) {
      window.clearTimeout(saveErrorToastTimerRef.current);
      saveErrorToastTimerRef.current = null;
    }
    setSaveErrorToast(null);
    if (!open) {
      setAutoPlay(false);
      lastCueKeyRef.current = '';
      if (launchedFireworksRef.current) {
        launchedFireworksRef.current = false;
        if (!isOutdoorWorldMounted()) {
          disposeFireworkAudio();
        }
      }
      return;
    }
    const firstIdx = findNextEligibleBeatIndex(0);
    setBeatIndex(firstIdx >= 0 ? firstIdx : 0);
    setActiveReply(null);
    setReplyFollowUpIdx(-1);
    setConsequenceToast(null);
    setChosenId(undefined);
    setRevealSignal(0);
    setPuzzleOpen(false);
    setPuzzleSolved(false);
    setCompletionResult(null);
    setTitleEquipped(false);
    setBacklogOpen(false);
    setAutoPlay(false);
    setAutoSpeed(loadVnAutoSpeed());
    setWasNodeCompleted(loadMainStoryState().completedNodeIds.includes(nodeId));
    lastCueKeyRef.current = '';
    completedRef.current = false;
    choiceSubmittedRef.current = false;
    finishedAtRef.current = 0;
    speakerSideMapRef.current.clear();
    loggedBeatKeysRef.current.clear();
    backlog.clearEntries();
    soundEngine.playPageTurn();
  }, [open, nodeId, backlog.clearEntries, findNextEligibleBeatIndex]);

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
  }, [open, nodeId]);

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
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === VN_AUTO_SPEED_STORAGE_KEY) {
        setAutoSpeed(loadVnAutoSpeed());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setIsDialogTopmost(true);
      return;
    }
    const syncTopmost = () => {
      const root = dialogRootRef.current;
      setIsDialogTopmost(isElementTopmostDialog(root));
    };
    syncTopmost();
    const rafId = window.requestAnimationFrame(syncTopmost);
    const unsub = subscribeVisibleDialogs(syncTopmost);
    return () => {
      window.cancelAnimationFrame(rafId);
      unsub();
    };
  }, [open, backlogOpen, puzzleOpen, completionResult]);

  useEffect(() => {
    if (!consequenceToast) return;
    const timer = window.setTimeout(() => setConsequenceToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [consequenceToast]);

  const finished = completionResult !== null;
  const isGrandFinale = node.id === 'q06_6';
  const hasMadeFinaleEndingChoice = Boolean(
    chosenId &&
      (chosenId === 'q06_6_end_truth' ||
        chosenId === 'q06_6_end_shelter' ||
        chosenId === 'q06_6_end_true'),
  );
  const skipBlockedForFinale = isGrandFinale && !hasMadeFinaleEndingChoice;
  const eligibleBeatIndices = useMemo(() => {
    const state = loadMainStoryState();
    const indices: number[] = [];
    for (let i = 0; i < node.beats.length; i++) {
      if (matchesStoryBeatFlags(node.beats[i], state)) {
        indices.push(i);
      }
    }
    return indices;
  }, [node.beats, beatIndex, chosenId, activeReply]);
  const totalEligibleBeats = Math.max(1, eligibleBeatIndices.length);
  const currentEligiblePosition = useMemo(() => {
    const exactIdx = eligibleBeatIndices.indexOf(beatIndex);
    if (exactIdx >= 0) return exactIdx + 1;
    const passed = eligibleBeatIndices.filter((idx) => idx <= beatIndex).length;
    return Math.max(1, Math.min(totalEligibleBeats, passed || 1));
  }, [eligibleBeatIndices, beatIndex, totalEligibleBeats]);
  const puzzleTriggerIndex = node.puzzle
    ? (node.puzzleTriggerBeatIndex ?? Math.max(1, Math.floor(node.beats.length * 0.55)))
    : -1;
  const currentBeat = node.beats[Math.min(beatIndex, node.beats.length - 1)];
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
      : (currentBeat?.speakerName ?? '404 档案记录');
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
  const isCrossExamBeat = Boolean(!activeReply && currentBeat?.isCrossExam);

  const rawText = activeFollowUp
    ? activeFollowUp.text
    : activeReply
      ? activeReply.replyText
      : (currentBeat?.text ?? '');
  const formattedText = useMemo(
    () => sanitizeStoryText(formatStoryLine(rawText, playerName)),
    [rawText, playerName],
  );
  const chapterBanner = activeReply ? undefined : currentBeat?.chapterBanner;
  const activeMood = currentBeat?.mood ?? 'warm';
  const isStrikeReply = Boolean(activeReply?.isContradictionStrike);

  // Trigger tasteful dramatic micro-shake & procedural audio cue on tension/plot-twist/sorrow beats
  useEffect(() => {
    if (!open) {
      lastCueKeyRef.current = '';
      return;
    }
    if (finished || puzzleOpen) return;
    const cueKey = `${node.id}:${beatIndex}:${activeReply?.id ?? 'beat'}:${replyFollowUpIdx}`;
    if (lastCueKeyRef.current === cueKey) return;
    lastCueKeyRef.current = cueKey;

    if (activeReply) return; // Choice cues are handled immediately in handleSelectChoice
    if (chapterBanner || activeMood === 'tension' || activeMood === 'action') {
      soundEngine.playStoryBeatCue(activeMood === 'action' ? 'action' : 'tension');
      setBeatPulse('shake');
    } else if (activeMood === 'mystery' && isCrossExamBeat) {
      soundEngine.playStoryBeatCue('mystery');
    } else if (activeMood === 'sorrow' && beatIndex === 0) {
      soundEngine.playStoryBeatCue('sorrow');
    } else if (activeMood === 'festival' && beatIndex === 0) {
      soundEngine.playStoryBeatCue('festival');
    }
  }, [open, finished, puzzleOpen, node.id, beatIndex, activeReply, replyFollowUpIdx, chapterBanner, activeMood, isCrossExamBeat]);

  useEffect(() => {
    if (beatPulse === 'none') return;
    const timer = window.setTimeout(() => setBeatPulse('none'), 380);
    return () => window.clearTimeout(timer);
  }, [beatPulse]);

  const waitingForChoice = Boolean(
    !finished &&
      !activeReply &&
      currentBeat?.choices &&
      currentBeat.choices.length > 0,
  );

  // Extract all distinct speaking cast members in this act so off-schedule speakers can step on-stage!
  const castSpeakers = useMemo<CutsceneSpeakerRef[]>(() => {
    const seen = new Set<string>();
    const list: CutsceneSpeakerRef[] = [];
    const add = (id?: string | null, name?: string | null) => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      list.push({ speakerId: id, name: name?.trim() || id });
    };
    for (const beat of node.beats) {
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
  }, [node]);

  // Listen for live speaker-coordinate updates reported by the active overworld canvas
  useEffect(() => {
    if (!open) return;
    const onPos = () => setSpeakerPosTick((t) => t + 1);
    window.addEventListener(STORY_SPEAKER_POSITIONS_EVENT, onPos);
    return () => window.removeEventListener(STORY_SPEAKER_POSITIONS_EVENT, onPos);
  }, [open]);

  // Compute live anchor for the floating speech bubble (locks straight onto the active speaker's head!)
  const bubblePos = useMemo(() => {
    void speakerPosTick;
    const worldSpot = STORY_NODE_WORLD_SPOTS[node.id];
    const minBottom = waitingForChoice ? 8 : 18;
    const maxBottom = waitingForChoice ? 20 : 46;
    const liveSpeaker = getCutsceneSpeakerAnchor(activeSpeakerId);
    if (liveSpeaker) {
      const boxLeftPct = Math.max(22, Math.min(78, liveSpeaker.xPct));
      const bottomPct = Math.max(minBottom, Math.min(maxBottom, 100 - liveSpeaker.yPct + 14));
      const tailLeftPct = Math.max(12, Math.min(88, 50 + (liveSpeaker.xPct - boxLeftPct) * 3.1));
      return { leftPct: boxLeftPct, bottomPct, tailLeftPct, hasLiveAnchor: true };
    }

    const baseX = anchor?.xPct ?? (worldSpot ? (worldSpot.x / 640) * 100 : 50);
    const baseBottom = anchor
      ? Math.max(minBottom, Math.min(maxBottom, 100 - anchor.yPct + 10))
      : worldSpot
        ? Math.max(minBottom, Math.min(maxBottom, ((360 - worldSpot.y) / 360) * 100 + 14))
        : waitingForChoice
          ? 14
          : 30;

    if (!activeSpeakerId) {
      return { leftPct: 50, bottomPct: baseBottom, tailLeftPct: 50, hasLiveAnchor: false };
    }
    const map = speakerSideMapRef.current;
    let offset = map.get(activeSpeakerId);
    if (offset === undefined) {
      const idx = map.size;
      offset = idx === 0 ? 0 : idx % 2 === 1 ? -1 : 1;
      map.set(activeSpeakerId, offset);
    }
    const shiftedX = Math.max(24, Math.min(76, baseX + offset * 14));
    return { leftPct: shiftedX, bottomPct: baseBottom, tailLeftPct: 50, hasLiveAnchor: false };
  }, [anchor, node.id, activeSpeakerId, speakerPosTick, waitingForChoice]);

  // Broadcast live Cutscene Actor Staging & AI Freeze state while main story dialogue is open
  useEffect(() => {
    if (!open) {
      if (ownsCutsceneRef.current) {
        ownsCutsceneRef.current = false;
        setActiveStoryCutscene(null);
      }
      return;
    }
    const worldSpot = STORY_NODE_WORLD_SPOTS[node.id];
    const triggerX = anchor ? (anchor.xPct / 100) * 640 : (worldSpot?.x ?? 320);
    const triggerY = anchor ? (anchor.yPct / 100) * 360 : (worldSpot?.y ?? 274);
    ownsCutsceneRef.current = true;
    setActiveStoryCutscene({
      active: true,
      kind: 'main',
      zone: node.targetZone,
      triggerX,
      triggerY,
      targetNpcIds: node.targetNpcIds,
      activeSpeakerId,
      castSpeakers,
    });
  }, [open, node.id, node.targetZone, node.targetNpcIds, anchor, activeSpeakerId, castSpeakers]);

  useEffect(() => () => {
    if (ownsCutsceneRef.current) {
      ownsCutsceneRef.current = false;
      setActiveStoryCutscene(null);
    }
  }, []);

  // Log spoken lines into Story Backlog (deduplicated per beat key so Cross-Exam retryOnMiss never duplicates witness testimony)
  useEffect(() => {
    if (!open || finished || !formattedText) return;
    const beatLogKey = `${node.id}:${beatIndex}:${activeReply?.id ?? 'beat'}:${replyFollowUpIdx}`;
    if (loggedBeatKeysRef.current.has(beatLogKey)) return;
    loggedBeatKeysRef.current.add(beatLogKey);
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
    node.id,
    beatIndex,
    activeReply?.id,
    replyFollowUpIdx,
    formattedText,
    activeSpeakerName,
    activeSpeakerId,
    regionArc.regionName,
    node.title,
    activeExpression,
    backlog.pushEntry,
  ]);

  const typewriterIntervalMs = autoPlay ? Math.max(8, Math.round(18 / autoSpeed)) : 18;
  const {
    visibleText,
    isTyping: typewriterIsTyping,
    shownCount,
    total: totalLineChars,
  } = useTypewriterText(
    open && !finished ? formattedText : '',
    typewriterIntervalMs,
    activeSpeakerId ?? 'narrator',
    revealSignal,
    setIsTyping,
  );
  const isLineComplete = totalLineChars === 0 || shownCount >= totalLineChars;
  const isLineTyping = !isLineComplete && (typewriterIsTyping || isTyping);
  const isFinalLineOfAct = useMemo(() => {
    if (waitingForChoice) return false;
    if (activeReply) {
      const followUps = activeReply.followUpBeats ?? [];
      if (replyFollowUpIdx + 1 < followUps.length) return false;
      if (activeReply.retryOnMiss) return false;
    }
    if (node.puzzle && !puzzleSolved && beatIndex === puzzleTriggerIndex) return false;
    return findNextEligibleBeatIndex(beatIndex + 1) < 0;
  }, [
    waitingForChoice,
    activeReply,
    replyFollowUpIdx,
    node.puzzle,
    puzzleSolved,
    beatIndex,
    puzzleTriggerIndex,
    findNextEligibleBeatIndex,
  ]);

  const toggleAutoPlay = useCallback(() => {
    soundEngine.playClick();
    setAutoPlay((prev) => !prev);
  }, []);

  const cycleAutoSpeed = useCallback(() => {
    soundEngine.playClick();
    const next = nextVnAutoSpeed(autoSpeedRef.current);
    autoSpeedRef.current = next;
    saveVnAutoSpeed(next);
    setAutoSpeed(next);
  }, []);

  const finalizeNode = useCallback(
    (choiceOverride?: string) => {
      if (completedRef.current) return;
      const result = completeStoryNode(node.id, choiceOverride ?? chosenId);
      if ('persisted' in result && result.persisted === false) {
        setAutoPlay(false);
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
      setAutoPlay(false);
      finishedAtRef.current =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      setCompletionResult(result);
      if (node.id === 'q06_6') {
        soundEngine.playSecretUnlock();
        launchedFireworksRef.current = true;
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

  const handleSkipClick = useCallback(() => {
    if (finished || puzzleOpen || completedRef.current || skipBlockedForFinale) return;
    soundEngine.playClick();
    unlockMandatoryActClues(node.id);
    finalizeNode();
  }, [finished, puzzleOpen, skipBlockedForFinale, node.id, finalizeNode]);

  useEffect(() => {
    if (!activeReply) {
      choiceSubmittedRef.current = false;
    }
  }, [open, nodeId, beatIndex, activeReply]);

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
      } else if (choice.retryOnMiss) {
        soundEngine.playStoryBeatCue('miss');
        setBeatPulse('shake');
      } else {
        soundEngine.playClick();
      }
      if (!choice.retryOnMiss) {
        setChosenId(choice.id);
        recordStoryChoiceOutcome(node.id, choice);
      }
      if (choice.consequenceTag) {
        setConsequenceToast({
          text: choice.consequenceTag,
          tone: choice.isContradictionStrike ? 'strike' : 'note',
        });
      }
      backlog.pushEntry({
        speaker: playerName || '你',
        speakerId: null,
        text: choice.isContradictionStrike
          ? `【指证矛盾】「${choice.label}」`
          : `「${choice.label}」`,
        chapter: `${regionArc.regionName} · ${node.title}`,
        tag: choice.isContradictionStrike ? 'clue' : 'choice',
      });
      setActiveReply(choice);
      setReplyFollowUpIdx(-1);
      setRevealSignal(0);
    },
    [
      activeReply,
      finished,
      puzzleOpen,
      backlogOpen,
      regionArc.regionName,
      node.id,
      node.title,
      backlog,
      playerName,
    ],
  );

  const advanceToNextBeatOrFinish = useCallback(
    (fromIdx: number) => {
      const nextIdx = findNextEligibleBeatIndex(fromIdx);
      if (nextIdx < 0) {
        finalizeNode();
      } else {
        setBeatIndex(nextIdx);
      }
    },
    [findNextEligibleBeatIndex, finalizeNode],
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
      const shouldRetry = Boolean(activeReply.retryOnMiss);
      soundEngine.playPageTurn();
      choiceSubmittedRef.current = false;
      setActiveReply(null);
      setReplyFollowUpIdx(-1);
      if (shouldRetry) {
        // Witness pushed back on wrong strike — return immediately to the Cross-Examination choices
        return;
      }
      if (node.puzzle && !puzzleSolved && beatIndex === puzzleTriggerIndex) {
        setPuzzleOpen(true);
        return;
      }
      advanceToNextBeatOrFinish(beatIndex + 1);
      return;
    }
    if (node.puzzle && !puzzleSolved && beatIndex === puzzleTriggerIndex) {
      soundEngine.playEasterEggChime();
      setPuzzleOpen(true);
      return;
    }
    soundEngine.playPageTurn();
    advanceToNextBeatOrFinish(beatIndex + 1);
  }, [
    finished,
    backlogOpen,
    puzzleOpen,
    isLineTyping,
    waitingForChoice,
    activeReply,
    replyFollowUpIdx,
    node.puzzle,
    puzzleSolved,
    puzzleTriggerIndex,
    beatIndex,
    advanceToNextBeatOrFinish,
  ]);

  // Persisted VN Auto-Play dwell timer (1x / 1.5x / 2x), pauses cleanly on hidden tab, occluded modal, choices, puzzles, backlog, or typing
  useEffect(() => {
    if (
      !open ||
      !autoPlay ||
      isTabHidden ||
      !isDialogTopmost ||
      finished ||
      backlogOpen ||
      puzzleOpen ||
      waitingForChoice ||
      isLineTyping ||
      !currentBeat
    ) {
      return;
    }
    const baseDelayMs = Math.min(4600, Math.max(1350, 1100 + formattedText.length * 36));
    const delayMs = Math.max(550, Math.round(baseDelayMs / autoSpeed));
    const timer = window.setTimeout(() => {
      if (document.hidden || !isElementTopmostDialog(dialogRootRef.current)) {
        return;
      }
      handleAdvance();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    open,
    autoPlay,
    autoSpeed,
    isTabHidden,
    isDialogTopmost,
    finished,
    backlogOpen,
    puzzleOpen,
    waitingForChoice,
    isLineTyping,
    currentBeat,
    beatIndex,
    activeReply,
    replyFollowUpIdx,
    formattedText.length,
    handleAdvance,
  ]);

  const handlePuzzleSolved = useCallback(() => {
    setPuzzleSolved(true);
    setPuzzleOpen(false);
    backlog.pushEntry({
      speaker: '机关破解',
      speakerId: null,
      text: node.puzzle
        ? `成功破解机关【${node.puzzle.title}】：${node.puzzle.solvedMessage}`
        : '机关已破解',
      chapter: `${regionArc.regionName} · ${node.title}`,
      tag: 'clue',
    });
    advanceToNextBeatOrFinish(beatIndex + 1);
  }, [
    advanceToNextBeatOrFinish,
    backlog,
    beatIndex,
    node.puzzle,
    node.title,
    regionArc.regionName,
  ]);

  const handleEquipFinaleTitle = useCallback(() => {
    const savedId = saveEquippedTitleId('starlight_watcher');
    if (savedId === 'starlight_watcher') {
      soundEngine.playSecretUnlock();
      setTitleEquipped(true);
      if (saveErrorToastTimerRef.current !== null) {
        window.clearTimeout(saveErrorToastTimerRef.current);
        saveErrorToastTimerRef.current = null;
      }
      setSaveErrorToast(null);
      return;
    }
    soundEngine.playHurt();
    setSaveErrorToast('存储空间不足，称号佩戴保存失败，请清理空间后重试');
    if (saveErrorToastTimerRef.current !== null) {
      window.clearTimeout(saveErrorToastTimerRef.current);
    }
    saveErrorToastTimerRef.current = window.setTimeout(() => {
      setSaveErrorToast(null);
      saveErrorToastTimerRef.current = null;
    }, 4500);
  }, []);

  // Keyboard ergonomics: Space/Enter instant reveal or next line (guarded for button/input/IME),
  // 1-4 choice pick, A toggle Auto-play, L toggle Backlog, fullscreen-first Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (
        ev.defaultPrevented ||
        ev.altKey ||
        ev.ctrlKey ||
        ev.metaKey ||
        ev.isComposing ||
        ev.keyCode === 229
      ) {
        return;
      }
      if (!isElementTopmostDialog(dialogRootRef.current)) {
        return;
      }
      if (isEditableKeyboardTarget(ev.target)) {
        return;
      }
      if (backlogOpen || puzzleOpen) {
        // StoryBacklogModal & MainStoryPuzzleStage own Escape, L, and H cleanly while open
        return;
      }
      if (ev.key === 'Escape') {
        if (ev.repeat) return;
        if (document.fullscreenElement) {
          return;
        }
        if (exitActiveModalFullscreen()) {
          ev.preventDefault();
          ev.stopPropagation();
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        soundEngine.playClick();
        onClose();
        return;
      }
      if (ev.key === 'l' || ev.key === 'L') {
        if (ev.repeat) return;
        ev.preventDefault();
        ev.stopPropagation();
        soundEngine.playClick();
        setBacklogOpen(true);
        return;
      }
      if (!finished && !puzzleOpen && (ev.key === 'a' || ev.key === 'A')) {
        if (ev.repeat) return;
        ev.preventDefault();
        ev.stopPropagation();
        toggleAutoPlay();
        return;
      }
      if (
        !puzzleOpen &&
        !finished &&
        waitingForChoice &&
        currentBeat?.choices &&
        ['1', '2', '3', '4'].includes(ev.key)
      ) {
        if (ev.repeat) return;
        const idx = Number(ev.key) - 1;
        const picked = currentBeat.choices[idx];
        if (picked) {
          ev.preventDefault();
          ev.stopPropagation();
          handleSelectChoice(picked);
          return;
        }
      }
      if (
        !backlogOpen &&
        finished &&
        !puzzleOpen &&
        (ev.key === ' ' || ev.key === 'Enter')
      ) {
        if (
          ev.target instanceof Node &&
          dialogRootRef.current?.contains(ev.target) &&
          isInteractiveControlTarget(ev.target)
        ) {
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        const nowMs =
          typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (ev.repeat || nowMs - finishedAtRef.current < 400) {
          return;
        }
        soundEngine.playClick();
        onClose();
        return;
      }
      if (
        !backlogOpen &&
        !finished &&
        !puzzleOpen &&
        (ev.key === ' ' || ev.key === 'Enter')
      ) {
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
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    open,
    backlogOpen,
    finished,
    puzzleOpen,
    waitingForChoice,
    currentBeat,
    handleSelectChoice,
    handleAdvance,
    toggleAutoPlay,
    onClose,
  ]);

  // Reset choice cursor cleanly whenever the active choice beat changes
  useEffect(() => {
    setChoiceFocusIdx(0);
    choiceButtonsRef.current = [];
  }, [open, nodeId, beatIndex, waitingForChoice]);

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
        if (exitActiveModalFullscreen()) return;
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
    const measureTopChrome = () => {
      setIsShortViewport(window.innerHeight <= 460);
      const rootTop = dialogRootRef.current?.getBoundingClientRect().top ?? 0;
      const tb = toolbarRef.current;
      if (tb) {
        const rect = tb.getBoundingClientRect();
        if (rect.height > 0) {
          setToolbarBottom(Math.max(0, Math.ceil(rect.bottom - rootTop)));
        }
      }
      const bn = bannerRef.current;
      if (bn) {
        const rect = bn.getBoundingClientRect();
        setBannerHeight(rect.height > 0 ? Math.ceil(rect.height) : 0);
      } else {
        setBannerHeight(0);
      }
    };
    measureTopChrome();
    const rafId = window.requestAnimationFrame(measureTopChrome);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measureTopChrome);
      if (toolbarRef.current) ro.observe(toolbarRef.current);
      if (bannerRef.current) ro.observe(bannerRef.current);
    }
    window.addEventListener('resize', measureTopChrome);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', measureTopChrome);
    };
  }, [open, node.id, beatIndex, finished, puzzleOpen, consequenceToast, chapterBanner]);

  if (!open) return null;

  const hasTopBanner = Boolean(chapterBanner || consequenceToast);
  const narratorTopPx = isShortViewport
    ? toolbarBottom + 4 + (hasTopBanner ? Math.max(24, bannerHeight) + 4 : 0)
    : hasTopBanner
      ? toolbarBottom + 8 + Math.max(36, bannerHeight) + 10
      : toolbarBottom + 10;

  const unlockedRegion = completionResult?.unlockedRegion ?? null;
  const nextNode = completionResult?.nextNode ?? null;
  const resolvedFinaleEnding =
    isGrandFinale && completionResult
      ? (completionResult.state.activeEnding ?? resolveActiveStoryEnding(completionResult.state))
      : null;
  const finaleEndingMeta = resolvedFinaleEnding
    ? (STORY_ENDINGS_CATALOG.find((e) => e.id === resolvedFinaleEnding) ?? null)
    : null;

  return (
    <>
      <div
        ref={dialogRootRef}
        tabIndex={-1}
        data-px-theme="cabin"
        data-no-scrim="true"
        data-gamepad-owned="true"
        className="pointer-events-none fixed inset-0 z-[45] select-none outline-none"
        role="dialog"
        aria-modal="false"
        aria-label={`大世界实机主线对话：${node.title}`}
      >
      {/* Subtle non-blocking atmospheric edge vignette keyed to active beat mood (zero full-screen scrim!) */}
      {!finished && !puzzleOpen && (isCrossExamBeat || activeMood !== 'warm') && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-all duration-300"
          aria-hidden="true"
          style={{
            boxShadow: isStrikeReply
              ? 'inset 0 0 72px rgba(250, 204, 21, 0.34)'
              : isCrossExamBeat || activeMood === 'tension' || activeMood === 'action'
                ? 'inset 0 0 68px rgba(153, 27, 27, 0.32)'
                : activeMood === 'sorrow'
                  ? 'inset 0 0 64px rgba(30, 58, 138, 0.30)'
                  : activeMood === 'mystery'
                    ? 'inset 0 0 58px rgba(49, 46, 129, 0.26)'
                    : 'inset 0 0 52px rgba(217, 119, 6, 0.22)',
          }}
        />
      )}

      {/* Invisible click-anywhere-to-advance catcher over the live overworld during bubble dialogue */}
      {!finished && !puzzleOpen && !backlogOpen && !waitingForChoice && (
        <div
          onClick={handleAdvance}
          className="pointer-events-auto fixed inset-0 cursor-pointer bg-transparent"
          aria-hidden="true"
        />
      )}

      {/* ========== SLIM FLOATING TOP STORY CONTROL RIBBON ========== */}
      <div
        ref={toolbarRef}
        data-story-toolbar="true"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto fixed top-[calc(max(0.5rem,var(--safe-top))+46px)] left-1/2 z-50 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 border-2 border-[#2a170b] bg-[#3b210e]/95 px-2.5 py-1 text-[#fff3d1] shadow-[3px_3px_0_rgba(8,5,3,0.75)] lg:flex-nowrap [@media(max-height:500px)]:top-[max(0.375rem,var(--safe-top))] [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:overflow-x-auto [@media(max-height:460px)]:gap-1 [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0.5"
      >
        <span
          className="inline-flex shrink-0 items-center gap-1 border border-[#2a170b] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#fffbeb]"
          style={{ backgroundColor: regionArc.themeAccent }}
        >
          <PixelUiIcon name={isGrandFinale ? 'crown' : 'star'} size={10} />
          <span>{node.code}</span>
        </span>
        <span
          title={node.title}
          className="min-w-0 shrink max-w-[140px] truncate text-[11px] font-black md:max-w-[240px] [@media(max-height:460px)]:max-w-[88px]"
        >
          {node.title}
        </span>
        {!finished && (
          <span
            className={`inline-flex shrink-0 items-center gap-0.5 border px-1.5 py-0.5 text-[10px] font-black [@media(max-height:460px)]:hidden ${
              wasNodeCompleted
                ? 'border-emerald-400/70 bg-emerald-950/75 text-emerald-200'
                : 'border-amber-300/70 bg-amber-950/70 text-amber-200'
            }`}
            title={wasNodeCompleted ? '本幕主线已通关（重温模式）' : '首次阅读本幕主线'}
          >
            <PixelUiIcon name={wasNodeCompleted ? 'check' : 'sparkle'} size={9} />
            <span>{wasNodeCompleted ? '已通' : '未读'}</span>
          </span>
        )}
        {!finished && (
          <span className="shrink-0 font-mono text-[10px] font-bold text-[#fde68a] tabular-nums">
            第 {currentEligiblePosition}/{totalEligibleBeats} 句
          </span>
        )}
        {!finished && !puzzleOpen && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                soundEngine.playClick();
                setBubbleMode((v) => !v);
              }}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 border border-[#c88e52] bg-[#5a3217] px-1.5 py-0.5 text-[10px] font-black text-[#fef3c7] hover:bg-[#6e3e1e]"
              title="切换气泡模式 / 底部字幕模式"
            >
              <MessageCircle className="h-3 w-3 shrink-0" />
              <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
            </button>
            <button
              type="button"
              aria-label="自动播放"
              aria-pressed={autoPlay}
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                toggleAutoPlay();
              }}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 border px-1.5 py-0.5 text-[10px] font-black transition ${
                autoPlay
                  ? 'border-[#fde047] bg-[#b45309] text-[#fef9c3]'
                  : 'border-[#c88e52] bg-[#462410] text-[#fde68a] hover:bg-[#5a3217]'
              }`}
              title={autoPlay ? '关闭自动播放（快捷键 A）' : '开启自动播放（快捷键 A）'}
            >
              <PixelUiIcon name={autoPlay ? 'clock' : 'play'} size={9} />
              <span>{autoPlay ? '自动中' : '自动'}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                cycleAutoSpeed();
              }}
              className={`inline-flex shrink-0 cursor-pointer items-center border px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums transition ${
                autoPlay
                  ? 'border-[#fde047] bg-[#78350f] text-[#fef08a] hover:bg-[#92400e]'
                  : 'border-[#c88e52] bg-[#2a170b] text-[#fde68a] hover:bg-[#462410]'
              }`}
              title={`切换自动播放速度（当前 ${autoSpeed}×，可选 1× / 1.5× / 2×）`}
              aria-label={`自动播放速度 ${autoSpeed} 倍，点击切换`}
            >
              {autoSpeed}×
            </button>
          </>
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
            disabled={skipBlockedForFinale}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              handleSkipClick();
            }}
            aria-label={
              skipBlockedForFinale
                ? '请先完成终章三结局抉择后再跳过'
                : '跳过本幕剧情并结算'
            }
            title={
              skipBlockedForFinale
                ? '请先完成终章三结局抉择后再跳过'
                : wasNodeCompleted
                  ? '跳过本幕重温并结算'
                  : '跳过本幕剧情并直接结算奖励'
            }
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-0.5 whitespace-nowrap border border-[#c88e52] bg-[#2a170b] px-1.5 py-0.5 text-[10px] font-black text-[#fde68a] transition-colors hover:bg-[#462410] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-[#2a170b]"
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
          aria-label="结束本次对话"
          title="退出 (Esc)"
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
          className="pointer-events-auto fixed left-1/2 z-50 max-w-[calc(100%-24px)] -translate-x-1/2 border-2 border-rose-300 bg-[#3b1219]/96 px-3 py-1.5 text-center text-xs font-black text-rose-100 shadow-[3px_3px_0_rgba(8,5,3,0.8)]"
        >
          {saveErrorToast}
        </div>
      )}

      {/* Persistent Choice Consequence Toast (Telltale / Detective Case Note feedback) */}
      {consequenceToast && !finished && !puzzleOpen && (
        <div
          ref={bannerRef}
          style={{ top: `${toolbarBottom + 8}px` }}
          className="pointer-events-none fixed left-1/2 z-30 w-max max-w-[calc(100%-24px)] -translate-x-1/2 px-3"
        >
          <div
            className={`inline-flex items-center gap-1.5 border-2 px-3 py-1 text-[11px] font-black shadow-[3px_3px_0_rgba(8,5,3,0.78)] ${
              consequenceToast.tone === 'strike'
                ? 'border-[#fde047] bg-[#7f1d1d]/95 text-[#fef9c3]'
                : 'border-[#f59e0b] bg-[#1c130d]/92 text-[#fde68a]'
            }`}
          >
            <PixelUiIcon
              name={consequenceToast.tone === 'strike' ? 'sparkle' : 'book'}
              size={11}
            />
            <span>{consequenceToast.text}</span>
          </div>
        </div>
      )}

      {/* Optional Dramatic Intertitle Banner (flashbacks / plot twists) */}
      {!finished && !puzzleOpen && chapterBanner && !consequenceToast && (
        <div
          ref={bannerRef}
          style={{ top: `${toolbarBottom + 8}px` }}
          className="pointer-events-none fixed left-1/2 z-20 w-max max-w-[calc(100%-24px)] -translate-x-1/2 px-3"
        >
          <div className="inline-flex items-center gap-2 border-y-2 border-[#facc15]/85 bg-[#120b06]/85 px-4 py-1 text-xs font-black tracking-widest text-[#fef08a] shadow-[0_3px_0_rgba(0,0,0,0.65)]">
            <PixelUiIcon name="sparkle" size={11} />
            <span>{chapterBanner}</span>
            <PixelUiIcon name="sparkle" size={11} />
          </div>
        </div>
      )}

      {/* ========== 1. EMBEDDED INTERACTIVE PUZZLE OVERLAY (Translucent scrim keeps world visible) ========== */}
      {puzzleOpen && !finished && node.puzzle && (
        <div
          data-no-scrim="true"
          style={{ paddingTop: `${toolbarBottom + 10}px` }}
          className="safe-modal-pad pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090604]/45"
        >
          <MainStoryPuzzleStage
            puzzle={node.puzzle}
            onSolved={handlePuzzleSolved}
            onCancel={onClose}
          />
        </div>
      )}

      {/* ========== 2. COMPACT COMPLETION & REGION-UNLOCK CARD OVER LIVE WORLD ========== */}
      {finished && completionResult && (
        <div
          data-no-scrim="true"
          style={{ paddingTop: `${toolbarBottom + 10}px` }}
          className="safe-modal-pad pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090604]/38"
        >
          <div
            ref={completionCardRef}
            data-no-fullscreen="true"
            data-gamepad-scope="modal"
            data-gamepad-owned="true"
            className="flex max-h-full w-full max-w-[540px] flex-col overflow-hidden border-2 border-[#2a170b] bg-[#fdf4dc]/97 text-center text-[#3b210e]"
            style={{
              boxShadow: 'inset 0 0 0 2px #b45309, 0 6px 0 rgba(10,6,3,0.75)',
            }}
          >
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5 sm:px-3.5 sm:py-3">
              <div className="mb-1 inline-flex items-center gap-1.5 border-2 border-[#2a170b] bg-[#fde047] px-2.5 py-0.5 text-[11px] font-black text-[#451a03] tabular-nums">
                <PixelUiIcon name={isGrandFinale ? 'crown' : 'check'} size={12} />
                <span>
                  {isGrandFinale
                    ? resolvedFinaleEnding === 'ending_true_404'
                      ? '真结局 · 共担罪与记忆的第四百零四拍'
                      : resolvedFinaleEnding === 'ending_dawn_truth'
                        ? '结局 I · 破晓：直面残缺的真实'
                        : resolvedFinaleEnding === 'ending_eternal_shelter'
                          ? '结局 II · 永昼：续签温柔的谎言'
                          : '《第 404 号完美小镇》六大地区 36 幕终审落幕'
                    : `${node.code} · 主线推进（${node.order}/36）`}
                </span>
              </div>

              <h3 className="text-base font-black text-[#2e1809]">{node.title}</h3>
              {isGrandFinale && (
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2 font-mono text-[10.5px] font-black tabular-nums">
                  <span className="border border-[#991b1b] bg-[#fee2e2] px-2 py-0.5 text-[#7f1d1d]">
                    直面真实 {completionResult.state.stance.truth}
                  </span>
                  <span className="border border-[#1e40af] bg-[#dbeafe] px-2 py-0.5 text-[#1e3a8a]">
                    护住安稳 {completionResult.state.stance.shelter}
                  </span>
                  <span className="border border-[#b45309] bg-[#fef3c7] px-2 py-0.5 text-[#78350f]">
                    卷宗物证 {completionResult.state.collectedCaseClues.length} 份
                  </span>
                </div>
              )}
              <p className="mt-0.5 text-xs leading-snug font-semibold text-[#6b3d1e]">
                {isGrandFinale
                  ? resolvedFinaleEnding === 'ending_dawn_truth'
                    ? `谢谢你，${playerName || '新旅人'}！七年恒温温室结界已撤除，真实的海风与外域航线重返福瑞绒谷——${finaleEndingMeta?.quote ?? '「真相或许带刺，但这座小镇经得起天亮。」'}`
                    : resolvedFinaleEnding === 'ending_eternal_shelter'
                      ? `谢谢你，${playerName || '新旅人'}！五座外域节点已共同分担庇护负荷，为所爱之人守住安稳灯火——${finaleEndingMeta?.quote ?? '「东东不再孤军奋战——这是我们用温柔换来的喘息之年。」'}`
                      : `谢谢你，${playerName || '新旅人'}！104.2MHz 强制屏蔽已永久停机，六境见证下的三十七份密封档案归还居民自决，东东终于自由跨出绒谷边界，「404」从此意味着四海零距离、四季常相见。`
                  : node.synopsis}
              </p>

              {(completionResult.rewardCoinsGranted > 0 ||
                completionResult.newlyMetCast.length > 0) && (
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 border-2 border-[#d9a660] bg-[#fff8e7] px-2.5 py-1 text-[11px] font-black">
                  {completionResult.rewardCoinsGranted > 0 && (
                    <span className="inline-flex items-center gap-1 border border-[#b45309] bg-[#fef3c7] px-2 py-0.5 text-[#78350f]">
                      <PixelUiIcon name="honey" size={12} />
                      <span>+{completionResult.rewardCoinsGranted} 蜜罐币</span>
                    </span>
                  )}
                  {completionResult.newlyMetCast.length > 0 && (
                    <span className="inline-flex flex-wrap items-center gap-1 border border-[#7c3aed] bg-[#f3e8ff] px-2 py-0.5 text-[#4c1d95]">
                      <PixelUiIcon name="paw" size={11} />
                      <span>
                        结识人物：{completionResult.newlyMetCast.map((c) => c.name).join('、')}
                      </span>
                    </span>
                  )}
                </div>
              )}

              {unlockedRegion && (
                <div className="mt-1.5 border-2 border-[#15803d] bg-gradient-to-b from-[#dcfce7] to-[#bbf7d0] px-2.5 py-1.5 text-left">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[#14532d]">
                    <PixelUiIcon name="map" size={13} />
                    <span>
                      {node.unlocksRegionBanner ?? `新地区解锁 · ${unlockedRegion.regionName}！`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#166534]">
                    {unlockedRegion.chapterCode} · 《{unlockedRegion.arcTitle}》已在大地图解除迷雾锁链！
                  </p>
                </div>
              )}

              {isGrandFinale && (
                <div className="mt-2 flex flex-col items-center gap-1 border-2 border-[#b45309] bg-[#fef3c7] p-2">
                  <div className="inline-flex items-center gap-1.5 border-2 border-[#78350f] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] px-3 py-0.5 text-sm font-black text-[#3b1b06]">
                    <PixelUiIcon name="crown" size={14} />
                    <span>永久称号解锁：星穹归航守望者</span>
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
                        launchedFireworksRef.current = true;
                        launchFireworkShow(12, true);
                      }}
                      className="px-btn !min-h-[28px] !px-3 text-xs font-black"
                    >
                      <PixelUiIcon name="firework" size={12} />
                      <span>再放一轮烟花</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 border-t-2 border-[#d9a660] bg-[#f7ead0] px-3 py-2 sm:px-3.5">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {unlockedRegion && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onClose();
                      triggerMainStoryWayfindZone(unlockedRegion.entryZone);
                    }}
                    className="px-btn px-btn-accent !min-h-[30px] !px-3.5 text-xs font-black"
                  >
                    <PixelUiIcon name="map" size={13} />
                    <span>启程前往{unlockedRegion.regionName}</span>
                  </button>
                )}

                {!unlockedRegion && nextNode && (() => {
                  const activeGate =
                    nextNode.gate.type !== 'none' && !isStoryNodeGateSatisfied(nextNode)
                      ? nextNode.gate
                      : null;
                  const target = activeGate ? activeGate.targetZone : nextNode.targetZone;
                  const buttonLabel = activeGate
                    ? activeGate.actionLabel
                    : `前往下一地点（${nextNode.targetNpcLabel}）`;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onClose();
                        triggerMainStoryWayfindZone(target);
                      }}
                      className="px-btn px-btn-accent !min-h-[30px] !px-3.5 text-xs font-black"
                    >
                      <PixelUiIcon name="compass" size={13} />
                      <span>{buttonLabel}</span>
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onClose();
                  }}
                  className="px-btn !min-h-[30px] !px-3.5 text-xs font-black"
                >
                  <PixelUiIcon name="door" size={13} />
                  <span>留在大世界探索</span>
                </button>
              </div>
              <div className="mt-1.5 hidden text-[10px] font-bold text-[#754a26] md:block [@media(pointer:coarse)]:hidden">
                按 Space / Enter / Esc 收下奖励并返回大世界
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== 3. GUARDIAN-TALES FLOATING SPEECH BUBBLE (DEFAULT, ZERO MODAL OVERLAY!) ========== */}
      {!finished && !puzzleOpen && bubbleMode && currentBeat && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            handleAdvance();
          }}
          className="pointer-events-auto fixed z-20 flex cursor-pointer flex-col transition-all duration-200"
          style={
            (isNarratorBeat
              ? {
                  '--narrator-top': `${narratorTopPx}px`,
                  left: '50%',
                  top: isShortViewport
                    ? `${narratorTopPx}px`
                    : `max(${narratorTopPx}px, ${hasTopBanner ? '22%' : '16%'})`,
                  transform: 'translateX(-50%)',
                  width: 'min(480px, 88%)',
                  maxHeight: isShortViewport
                    ? `calc(100% - ${narratorTopPx + 10}px)`
                    : `calc(100% - ${narratorTopPx + 16}px)`,
                }
              : {
                  '--narrator-top': `${narratorTopPx}px`,
                  left: `clamp(calc(min(410px, calc(100% - 24px)) / 2 + max(12px, var(--safe-left))), ${bubblePos.leftPct}%, calc(100% - min(410px, calc(100% - 24px)) / 2 - max(12px, var(--safe-right))))`,
                  bottom: isShortViewport
                    ? 'max(8px, var(--safe-bottom))'
                    : `max(${bubblePos.bottomPct}%, calc(var(--safe-bottom) + 8px))`,
                  transform: 'translateX(-50%)',
                  width: 'min(410px, calc(100% - 24px))',
                  maxHeight: isShortViewport
                    ? `calc(100% - ${narratorTopPx + 16}px)`
                    : `calc(100% - max(${bubblePos.bottomPct}%, calc(var(--safe-bottom) + 8px)) - ${narratorTopPx}px)`,
                }) as React.CSSProperties & Record<'--narrator-top', string>
          }
        >
          <div
            className={`min-h-0 shrink overflow-y-auto border-2 px-3 py-2.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1.5 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)] transition-transform duration-150 ${
              beatPulse === 'shake'
                ? 'translate-x-1.5 -translate-y-0.5'
                : beatPulse === 'strike'
                  ? 'scale-[1.03]'
                  : ''
            } ${
              isStrikeReply
                ? 'border-[#f59e0b] bg-[#fefce8]/98 text-[#29170a]'
                : isCrossExamBeat
                  ? 'border-[#dc2626] bg-[#fff7ed]/98 text-[#29170a]'
                  : isNarratorBeat
                    ? 'border-amber-400/80 bg-[#0b182c]/94 text-amber-50'
                    : 'border-[#593318] bg-[#fffbeb]/97 text-[#29170a]'
            }`}
          >
            {isStrikeReply && (
              <div className="mb-2 flex items-center justify-between gap-2 border-b-2 border-[#f59e0b]/60 bg-[#92400e] px-2 py-1 text-[10px] font-black tracking-wide text-[#fef08a]">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="sparkle" size={10} />
                  <span>破绽指证成功 · 证言击穿！</span>
                </span>
                <span className="text-[#fde68a]">真相推进</span>
              </div>
            )}
            {isCrossExamBeat && (
              <div className="mb-2 flex items-center justify-between gap-2 border-b-2 border-[#dc2626]/40 bg-[#7f1d1d] px-2 py-1 text-[10px] font-black tracking-wide text-[#fef08a]">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="sparkle" size={10} />
                  <span>举证对质 · 指出证言矛盾</span>
                </span>
                <span className="text-[#fecaca]">选错将被对方反驳</span>
              </div>
            )}
            {isCrossExamBeat && currentBeat.testimonyQuote && (
              <div className="mb-2 border-l-4 border-[#b91c1c] bg-[#fef2f2] px-2.5 py-1 text-[11px] font-black text-[#7f1d1d]">
                「{currentBeat.testimonyQuote}」
              </div>
            )}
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
                className="[@media(max-height:480px)]:!h-10 [@media(max-height:480px)]:!w-10"
              />
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 text-[11px] font-black ${
                        isNarratorBeat
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'bg-[#1e3a5f] text-[#fef08a]'
                      }`}
                    >
                      {activeSpeakerName}
                    </span>
                    {activeSpeakerTitle && !isNarratorBeat && (
                      <span className="text-[10px] font-bold text-[#7c370f]">
                        {activeSpeakerTitle}
                      </span>
                    )}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-black opacity-75 tabular-nums">
                    {autoPlay && !waitingForChoice && (
                      <span className="border border-amber-500/55 bg-amber-500/15 px-1 py-[1px] font-mono text-[10px]">
                        自动 {autoSpeed}×
                      </span>
                    )}
                    <span>
                      {waitingForChoice
                        ? '请选择'
                        : !isLineComplete
                          ? '显示全文'
                          : isFinalLineOfAct
                            ? '结束对话 ▼'
                            : '继续 ▼'}
                    </span>
                  </span>
                </div>
                <p className="text-xs leading-relaxed font-bold whitespace-pre-wrap break-words sm:text-[13px] [@media(max-height:480px)]:leading-snug">
                  {visibleText}
                </p>
              </div>
            </div>
          </div>

          {/* Crisp Guardian-Tales downward speech bubble tail pointer aimed straight at active speaker (hidden cleanly when speaker isn't staged on screen) */}
          {!isNarratorBeat && bubblePos.hasLiveAnchor && (
            <div className="relative h-1.5 w-full shrink-0">
              <div
                style={{ left: `${bubblePos.tailLeftPct}%` }}
                className={`absolute -top-1.5 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 ${
                  isStrikeReply
                    ? 'border-[#f59e0b] bg-[#fefce8]'
                    : isCrossExamBeat
                      ? 'border-[#dc2626] bg-[#fff7ed]'
                      : 'border-[#593318] bg-[#fffbeb]'
                }`}
              />
            </div>
          )}

          {/* Compact floating interactive choice pills right beneath the speech bubble */}
          {waitingForChoice && currentBeat.choices && (
            <div
              data-gamepad-scope="modal"
              data-gamepad-owned="true"
              onClick={(e) => e.stopPropagation()}
              className="mt-2 grid shrink-0 gap-1.5 [@media(max-height:460px)]:max-h-[46%] [@media(max-height:460px)]:overflow-y-auto"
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
                  className={`flex cursor-pointer items-center gap-2 border-2 border-[#2a170b] px-2.5 py-1.5 text-left text-xs font-black text-[#3b210e] shadow-[3px_3px_0_rgba(12,7,3,0.72)] transition hover:-translate-y-0.5 hover:bg-[#fde68a] focus-visible:outline-2 focus-visible:outline-[#fde047] ${
                    choiceFocusIdx === idx ? 'bg-[#fef08a]/97 ring-2 ring-[#f59e0b]' : 'bg-[#fff7df]/97'
                  }`}
                >
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center border border-[#2a170b] bg-[#f59e0b] font-mono text-[10px] font-black text-[#2a170b]">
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

      {/* ========== 4. OPTIONAL COMPACT SUBTITLE BAR (When player toggles 字幕模式) ========== */}
      {!finished && !puzzleOpen && !bubbleMode && currentBeat && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            handleAdvance();
          }}
          style={{ maxHeight: `calc(100% - ${narratorTopPx + 12}px)` }}
          className="pointer-events-auto fixed inset-x-3 bottom-[max(0.75rem,var(--safe-bottom))] [@media(max-height:480px)]:bottom-[max(0.375rem,var(--safe-bottom))] z-20 mx-auto flex max-w-[min(42rem,calc(100%-1.5rem))] cursor-pointer flex-col md:max-w-[min(42rem,calc(100%-240px))]"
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
                  className={`flex cursor-pointer items-center gap-2 border-2 border-[#2a170b] px-3 py-1.5 text-left text-xs font-black text-[#3b210e] shadow-[3px_3px_0_rgba(12,7,3,0.72)] transition hover:bg-[#fde68a] focus-visible:outline-2 focus-visible:outline-[#fde047] ${
                    choiceFocusIdx === idx ? 'bg-[#fef08a]/97 ring-2 ring-[#f59e0b]' : 'bg-[#fff7df]/97'
                  }`}
                >
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center border border-[#2a170b] bg-[#f59e0b] font-mono text-[10px] font-black text-[#2a170b]">
                    {idx + 1}
                  </span>
                  <span className="flex-1 leading-snug">{choice.label}</span>
                </button>
              ))}
            </div>
          )}
          <div
            className={`min-h-0 overflow-y-auto border-2 px-3.5 py-2.5 [@media(max-height:480px)]:py-1.5 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] ${
              isStrikeReply
                ? 'border-[#fde047] bg-[#2a1806]/95'
                : isCrossExamBeat
                  ? 'border-[#ef4444] bg-[#1f0d0f]/95'
                  : 'border-amber-400/85 bg-[#0b1622]/94'
            }`}
          >
            {isStrikeReply && (
              <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[#f59e0b]/50 pb-1 text-[10px] font-black text-[#fef08a]">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="sparkle" size={10} />
                  <span>破绽指证成功 · 证言击穿！</span>
                </span>
                <span className="text-[#fde68a]">真相推进</span>
              </div>
            )}
            {isCrossExamBeat && (
              <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[#ef4444]/45 pb-1 text-[10px] font-black text-[#fef08a]">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="sparkle" size={10} />
                  <span>举证对质 · 指出证言矛盾</span>
                </span>
                <span className="text-[#fecaca]">
                  <span className="hidden md:inline [@media(pointer:coarse)]:hidden">1-4 选证 · </span>
                  选错将被反驳
                </span>
              </div>
            )}
            {isCrossExamBeat && currentBeat.testimonyQuote && (
              <div className="mb-1.5 border-l-4 border-[#ef4444] bg-[#450a0a]/75 px-2.5 py-1 text-[11px] font-black text-[#fee2e2]">
                「{currentBeat.testimonyQuote}」
              </div>
            )}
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
                className="[@media(max-height:480px)]:!h-10 [@media(max-height:480px)]:!w-10"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-amber-300">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate">
                      {activeSpeakerName}
                      {activeSpeakerTitle ? ` · ${activeSpeakerTitle}` : ''}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] font-bold text-amber-200/80 tabular-nums">
                      第 {currentEligiblePosition}/{totalEligibleBeats} 句
                    </span>
                  </div>
                  <span className="shrink-0 text-[10px] text-amber-200/75 tabular-nums">
                    {waitingForChoice ? (
                      <>
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          按键 1-4 选择
                        </span>
                        <span className="md:hidden [@media(pointer:coarse)]:inline">请选择回应</span>
                      </>
                    ) : (
                      <>
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          {`${!isLineComplete ? 'Space 显示全文' : isFinalLineOfAct ? 'Space 结束对话' : 'Space 继续'} · A ${autoPlay ? `自动中 ${autoSpeed}×` : `自动 ${autoSpeed}×`} · L 回放 ▼`}
                        </span>
                        <span className="md:hidden [@media(pointer:coarse)]:inline">
                          {!isLineComplete
                            ? '点击显示全文'
                            : isFinalLineOfAct
                              ? '点击结束对话 ▼'
                              : '点击继续 ▼'}
                        </span>
                      </>
                    )}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed font-bold whitespace-pre-wrap break-words sm:text-sm">
                  {visibleText}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      </div>

      {/* Story Backlog Overlay (rendered outside z-[45] stacking context so z-[75] stays on top) */}
      <StoryBacklogModal
        open={backlogOpen}
        onClose={() => setBacklogOpen(false)}
        title={`主线剧情回放 · ${node.title}`}
        entries={backlog.entries}
        theme="warm"
      />
    </>
  );
};
