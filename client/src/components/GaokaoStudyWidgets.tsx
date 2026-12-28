import { useState } from 'react';
import { BookOpen, CheckCircle2, ChevronDown, ChevronRight, XCircle } from 'lucide-react';
import type { ChapterCheatCard, GaokaoQuestion } from '../lib/gaokaoQuizBank';
import { GaokaoRichText } from './GaokaoRichText';
import { PixelUiIcon } from './PixelUiIcons';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

/**
 * Editorial Margin Cheat Sheet (Warm Cream Paper · Single Hairline Container · Zero Box-in-Box)
 */
export function GaokaoCheatCardBanner({
  card,
  defaultExpanded = true,
  compact = false,
}: {
  card: ChapterCheatCard;
  defaultExpanded?: boolean;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);

  return (
    <div className="border-l-[3px] border-l-[#1e6b52] border-y border-r border-[#dfd6c5] bg-[#f2ece0]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[#ebe3d3] transition-colors cursor-pointer"
        aria-expanded={expanded}
      >
        <div className="flex items-baseline gap-2.5 min-w-0 flex-wrap">
          <span className="text-[13px] font-bold tracking-tight text-[#1e6b52] shrink-0">
            考点速查
          </span>
          <span className="text-xs font-medium text-[#6b6052] truncate">
            {card.teacherStyle}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#5c5346] shrink-0">
          <span>{expanded ? '收起' : '展开'}</span>
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {expanded && (
        <div
          className={`${
            compact ? 'px-4 py-3 space-y-3' : 'px-4 py-3.5 space-y-3.5'
          } border-t border-[#dfd6c5] text-[13px] leading-relaxed text-[#231f1a]`}
        >
          {/* Core Idea */}
          <div>
            <div className="text-[11px] font-semibold tracking-wider text-[#786c5c] mb-1">
              核心抓手
            </div>
            <p className="overflow-x-auto max-w-full text-[#1f1b16] leading-relaxed">
              <GaokaoRichText text={card.coreIdea} />
            </p>
          </div>

          {/* Key Formulas & Models (Hairline divided, no nested box) */}
          <div className="border-t border-[#e3dac9] pt-3">
            <div className="text-[11px] font-semibold tracking-wider text-[#1e6b52] mb-1.5">
              必背公式与通法
            </div>
            <ol className="space-y-1.5 text-[13px] text-[#231f1a]">
              {card.keyFormulas.map((formula, idx) => (
                <li key={idx} className="flex items-baseline gap-2">
                  <span className="shrink-0 text-xs font-semibold text-[#786c5c] tabular-nums w-4">
                    {idx + 1}.
                  </span>
                  <span className="min-w-0 flex-1 overflow-x-auto max-w-full leading-relaxed">
                    <GaokaoRichText text={formula} />
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {/* Common Traps (Subtle vermilion left rule, no nested colored box) */}
          <div className="border-t border-[#e3dac9] pt-3">
            <div className="text-[11px] font-semibold tracking-wider text-[#a93838] mb-1.5">
              高频易错与避坑
            </div>
            <ul className="space-y-1 border-l-2 border-[#d49a95] pl-3 text-[13px] text-[#3a2a26]">
              {card.commonTraps.map((trap, idx) => (
                <li key={idx} className="overflow-x-auto max-w-full leading-relaxed">
                  <GaokaoRichText text={trap} />
                </li>
              ))}
            </ul>
          </div>

          {/* 3-Second Memory Chant */}
          <div className="border-t border-[#e3dac9] pt-2.5 flex items-baseline gap-2 text-[13px]">
            <span className="shrink-0 text-[11px] font-semibold text-[#8c5a14]">三秒口诀</span>
            <span className="min-w-0 flex-1 overflow-x-auto max-w-full font-medium text-[#2c2214]">
              <GaokaoRichText text={card.memoryChant} />
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Editorial Textbook Solution Panel (Zero Box-in-Box · Clear Visual Hierarchy)
 */
export function GaokaoDeepExplanationCard({
  question,
  isCorrect,
  firstMasteryBonus,
  onJumpToLesson,
  onNext,
  nextLabel,
  hintFooter,
}: {
  question: GaokaoQuestion;
  isCorrect: boolean;
  firstMasteryBonus?: { coins: number; xp: number } | null;
  onJumpToLesson?: () => void;
  onNext: () => void;
  nextLabel: string;
  hintFooter?: string;
}) {
  return (
    <div className="border border-[#d8cebc] bg-[#fffdf8] gk-pop">
      {/* Calm Semantic Result Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b ${
          isCorrect
            ? 'bg-[#e6f2ec] border-[#c4dfd1] text-[#175440]'
            : 'bg-[#fbeceb] border-[#e8c6c3] text-[#8f2d2d]'
        }`}
      >
        <div className="flex items-center gap-2 text-[13px] font-semibold">
          {isCorrect ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1e6b52]" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0 text-[#b83b3b]" />
          )}
          <span>
            {isCorrect
              ? `回答正确 · 答案 ${OPTION_LETTERS[question.correctIndex]}`
              : `答案应为 ${OPTION_LETTERS[question.correctIndex]} · 已记入错题本`}
          </span>
        </div>

        {isCorrect && firstMasteryBonus && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8c5a14] tabular-nums">
            <span>首通 +{firstMasteryBonus.coins}</span>
            <PixelUiIcon name="honey" size={12} />
            <span className="text-[#5c5346]">· +{firstMasteryBonus.xp} XP</span>
          </span>
        )}
      </div>

      {/* Editorial Body — Flowing Hairline Sections, ZERO Nested Boxes */}
      <div className="px-4 py-3.5 space-y-3.5 text-[13px] text-[#231f1a]">
        {/* Model */}
        <div className="flex items-baseline gap-2.5">
          <span className="shrink-0 text-[11px] font-semibold tracking-wider text-[#786c5c]">
            模型
          </span>
          <span className="min-w-0 flex-1 overflow-x-auto max-w-full font-semibold text-[#1f1b16]">
            <GaokaoRichText text={question.modelTag} />
          </span>
        </div>

        {/* Step-by-Step Derivation */}
        <div className="border-t border-[#ebe3d5] pt-3">
          <div className="text-[11px] font-semibold tracking-wider text-[#786c5c] mb-1.5">
            推导过程
          </div>
          <ol className="space-y-1.5 leading-relaxed text-[#231f1a]">
            {question.steps.map((step, idx) => (
              <li key={idx} className="flex items-baseline gap-2">
                <span className="shrink-0 text-xs font-semibold text-[#1e6b52] tabular-nums w-4">
                  {idx + 1}.
                </span>
                <span className="min-w-0 flex-1 overflow-x-auto max-w-full">
                  <GaokaoRichText text={step} />
                </span>
              </li>
            ))}
          </ol>
        </div>

        {/* Pitfalls */}
        <div className="border-t border-[#ebe3d5] pt-3">
          <div className="text-[11px] font-semibold tracking-wider text-[#a93838] mb-1">
            排错与易错点
          </div>
          <p className="border-l-2 border-[#d49a95] pl-3 overflow-x-auto max-w-full leading-relaxed text-[#3a2a26]">
            <GaokaoRichText text={question.pitfalls} />
          </p>
        </div>

        {/* Takeaway */}
        <div className="border-t border-[#ebe3d5] pt-3">
          <div className="text-[11px] font-semibold tracking-wider text-[#1e6b52] mb-1">
            结论与口诀
          </div>
          <p className="border-l-2 border-[#1e6b52] pl-3 overflow-x-auto max-w-full font-medium leading-relaxed text-[#1a3a2f]">
            <GaokaoRichText text={question.takeaway} />
          </p>
        </div>

        {/* Clean Action Footer */}
        <div className="border-t border-[#ebe3d5] pt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {onJumpToLesson && (
              <button
                type="button"
                onClick={onJumpToLesson}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c5346] hover:text-[#1e6b52] transition-colors cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>对照本节讲义</span>
              </button>
            )}
            {hintFooter && (
              <span className="text-[11px] text-[#8a7f6f] hidden sm:inline">
                {hintFooter}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onNext}
            className="inline-flex items-center gap-1.5 bg-[#1e6b52] hover:bg-[#175440] active:translate-y-px text-[#faf6ee] px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>{nextLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
