import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lightbulb,
  Sparkles,
  Target,
} from 'lucide-react';
import type { ChapterCheatCard, GaokaoQuestion } from '../lib/gaokaoQuizBank';
import { GaokaoRichText } from './GaokaoRichText';
import { PixelUiIcon } from './PixelUiIcons';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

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
    <div className="border-2 border-amber-400/65 bg-[#191628] shadow-[2px_2px_0_rgba(0,0,0,0.45)]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left bg-[#231d36] hover:bg-[#2b2442] transition cursor-pointer"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="inline-flex items-center gap-1 border border-amber-400/70 bg-[#362208] px-2 py-0.5 text-[10px] font-black text-amber-200 shrink-0">
            <Sparkles className="h-3 w-3 text-amber-300" />
            <span>名师考点速查卡</span>
          </span>
          <span className="text-xs font-extrabold text-sky-200 truncate">
            {card.teacherStyle}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-300 shrink-0">
          <span>{expanded ? '收起' : '展开公式与口诀'}</span>
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-amber-300" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-amber-300" />
          )}
        </span>
      </button>

      {expanded && (
        <div className={`${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'} text-xs border-t border-amber-400/30`}>
          {/* Core Idea */}
          <div className="flex items-start gap-2 text-slate-100 leading-relaxed">
            <Target className="h-3.5 w-3.5 shrink-0 text-emerald-300 mt-0.5" />
            <div>
              <span className="font-black text-emerald-300 mr-1">核心抓手：</span>
              <GaokaoRichText text={card.coreIdea} />
            </div>
          </div>

          {/* Key Formulas & Models */}
          <div className="border border-sky-400/35 bg-[#0e1a2e] p-2.5 space-y-1.5">
            <div className="text-[11px] font-black text-sky-300">必背公式 / 母题通法</div>
            <ul className="space-y-1 text-[12px] text-slate-100 leading-relaxed">
              {card.keyFormulas.map((formula, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="shrink-0 font-black text-sky-400 tabular-nums">
                    {idx + 1}.
                  </span>
                  <span className="min-w-0 flex-1">
                    <GaokaoRichText text={formula} />
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Common Traps */}
          <div className="border border-rose-400/35 bg-[#24131d] p-2.5 space-y-1">
            <div className="inline-flex items-center gap-1 text-[11px] font-black text-rose-300">
              <AlertTriangle className="h-3 w-3" />
              <span>高考高频避坑</span>
            </div>
            <ul className="space-y-1 text-[12px] text-rose-100/95 leading-relaxed">
              {card.commonTraps.map((trap, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="shrink-0 text-rose-400 font-black">×</span>
                  <span className="min-w-0 flex-1">
                    <GaokaoRichText text={trap} />
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* 3-Second Memory Chant */}
          <div className="flex items-start gap-2 border border-amber-400/55 bg-[#2e1e09] px-2.5 py-2 text-amber-100 leading-relaxed">
            <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300 mt-0.5" />
            <div>
              <span className="font-black text-amber-300 mr-1">3 秒口诀：</span>
              <GaokaoRichText text={card.memoryChant} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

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
    <div
      className={`border-2 p-3.5 space-y-3 gk-pop ${
        isCorrect
          ? 'border-emerald-400/80 bg-[#0c231f]'
          : 'border-rose-400/80 bg-[#2a1119]'
      }`}
    >
      {/* Result Header + Instant First-Mastery Reward */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-black ${
              isCorrect ? 'text-emerald-200' : 'text-rose-200'
            }`}
          >
            {isCorrect ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-300 shrink-0" />
            )}
            <span>
              {isCorrect
                ? `答对了！正确答案 ${OPTION_LETTERS[question.correctIndex]}`
                : `差一点！正确答案是 ${OPTION_LETTERS[question.correctIndex]}（已自动记入错题急救本）`}
            </span>
          </span>
        </div>

        {isCorrect && firstMasteryBonus && (
          <span className="inline-flex items-center gap-1 border border-amber-300/80 bg-[#362208] px-2 py-0.5 text-[11px] font-black text-amber-200 tabular-nums">
            <span>首通即时 +{firstMasteryBonus.coins}</span>
            <PixelUiIcon name="honey" size={12} />
            <span className="text-cyan-200">+{firstMasteryBonus.xp} XP</span>
          </span>
        )}
      </div>

      {/* Part 1: Master Model Tag */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="border border-sky-400/50 bg-sky-950/80 px-2 py-0.5 font-black text-sky-200">
          名师模型
        </span>
        <span className="font-bold text-slate-100">
          <GaokaoRichText text={question.modelTag} />
        </span>
      </div>

      {/* Part 2: Step-by-Step Derivation */}
      <div className="border border-slate-700/80 bg-slate-950/75 p-2.5 space-y-1.5">
        <div className="text-[11px] font-black text-sky-300">分步推导与解题路径</div>
        <ol className="space-y-1.5 text-xs leading-relaxed text-slate-100">
          {question.steps.map((step, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border border-sky-400/50 bg-sky-950 text-[10px] font-black text-sky-200 tabular-nums">
                {idx + 1}
              </span>
              <span className="min-w-0 flex-1">
                <GaokaoRichText text={step} />
              </span>
            </li>
          ))}
        </ol>
      </div>

      {/* Part 3: Distractor Analysis & Common Pitfalls */}
      <div className="border border-amber-400/45 bg-[#24170a]/90 p-2.5 text-xs leading-relaxed text-amber-100/95">
        <span className="font-black text-amber-300 mr-1">逐项排错与避坑：</span>
        <GaokaoRichText text={question.pitfalls} />
      </div>

      {/* Part 4: 3-Second Takeaway / Secondary Conclusion */}
      <div className="border border-emerald-400/45 bg-[#0e2620]/90 px-2.5 py-2 text-xs leading-relaxed text-emerald-100">
        <span className="font-black text-emerald-300 mr-1">3 秒口诀 / 二级结论：</span>
        <GaokaoRichText text={question.takeaway} />
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          {onJumpToLesson && (
            <button
              type="button"
              onClick={onJumpToLesson}
              className="inline-flex items-center gap-1 border-2 border-sky-400/60 bg-[#0e263b] hover:brightness-115 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>对照本节讲义</span>
            </button>
          )}
          {hintFooter && (
            <span className="text-[11px] font-bold text-slate-300/85 hidden sm:inline">
              {hintFooter}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onNext}
          className="px-btn px-btn-accent px-4 py-1.5 text-xs"
        >
          <span>{nextLabel}</span>
        </button>
      </div>
    </div>
  );
}
