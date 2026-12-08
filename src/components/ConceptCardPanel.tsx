"use client";

import React, { useState } from "react";
import { BookOpen, Check, ChevronDown, ChevronUp, Target } from "lucide-react";
import {
  CONCEPT_CARD,
  DEFAULT_PROBLEM,
  type PracticeProblemSpec,
} from "@/lib/challenge/concept-card";
import type {
  CustomQuestionSpec,
  QuestionChecklist,
} from "@/lib/tutor/schemas";
import { VisualTraceDiagram } from "@/components/VisualTraceDiagram";
import { updateSpotlightVars, resetCardMotionVars } from "@/lib/ui/spotlight";

interface ConceptCardPanelProps {
  problem?: PracticeProblemSpec;
  checklist?: QuestionChecklist;
  customQuestion?: CustomQuestionSpec;
}

const DEFAULT_CHECKLIST: QuestionChecklist = {
  hasInitialBounds: false,
  hasMidSequence: false,
  hasBoundaryUpdates: false,
  hasFinalOutcome: false,
  hasInspectedCount: false,
};

export function ConceptCardPanel({
  problem = DEFAULT_PROBLEM,
  checklist = DEFAULT_CHECKLIST,
  customQuestion,
}: ConceptCardPanelProps) {
  const [showFullNotes, setShowFullNotes] = useState(false);

  const checklistStatus = [
    checklist.hasInitialBounds,
    checklist.hasMidSequence,
    checklist.hasBoundaryUpdates,
    checklist.hasFinalOutcome,
    checklist.hasInspectedCount,
  ];
  const items = customQuestion
    ? customQuestion.checklistLabels.slice(0, 5)
    : problem.requiredElements;
  const completedCount = items.filter((_, idx) => checklistStatus[idx]).length;
  const firstStepArray = customQuestion?.steps[0]?.arrayValues;

  return (
    <aside
      aria-label="Binary Search Concept Card and Practice Problem"
      className="flex flex-col gap-5"
    >
      {/* Practice Problem — Deep Maroon Frosted Primary Card, Always Visible */}
      <section
        onPointerMove={(e) => updateSpotlightVars(e, 2.4)}
        onPointerLeave={resetCardMotionVars}
        className="glass-maroon lusion-card lusion-spotlight lusion-enter-delay-1 rounded-[24px] p-6 text-white"
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-3.5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F2D5DF]">
              <Target className="h-4 w-4" aria-hidden="true" />
              {customQuestion ? "Custom Question" : "Practice Problem"}
            </div>
            <p className="mt-0.5 text-[11px] text-white/75">
              {customQuestion ? customQuestion.title : problem.title}
            </p>
          </div>
          <span className="rounded-full border border-white/20 bg-white/12 px-3 py-1 font-mono text-xs font-semibold text-white backdrop-blur-sm">
            {customQuestion
              ? customQuestion.language.toUpperCase()
              : `Target: ${problem.target}`}
          </span>
        </div>

        {(firstStepArray || !customQuestion) && (
          <div className="mt-4 rounded-xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-sm">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#F2D5DF]">
              Sorted / Input Array (0-indexed)
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-white break-words">
              [{(firstStepArray ?? problem.array).join(", ")}]
            </p>
          </div>
        )}

        <p className="mt-4 text-sm font-medium text-white">
          {customQuestion ? customQuestion.question : problem.prompt}
        </p>

        {/* Live Question Checklist showing what the learner got right */}
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F2D5DF]">
              Your Progress Checklist
            </span>
            <span
              data-testid="checklist-progress"
              className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white"
            >
              {completedCount} / {items.length}
            </span>
          </div>

          {/* Smooth Animated Progress Rail */}
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F2D5DF] to-white transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `${
                  items.length > 0
                    ? Math.round((completedCount / items.length) * 100)
                    : 0
                }%`,
              }}
            />
          </div>

          <ul
            data-testid="question-checklist"
            className="mt-2.5 space-y-2"
            aria-label="What you have done right on this question"
          >
            {items.map((item, idx) => {
              const checked = Boolean(checklistStatus[idx]);
              return (
                <li
                  key={idx}
                  role="checkbox"
                  aria-checked={checked}
                  style={{ animationDelay: `${idx * 55}ms` }}
                  className={`lusion-bubble-in flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs leading-relaxed transition-all duration-300 ${
                    checked
                      ? "border-white/40 bg-white/20 text-white shadow-xs"
                      : "border-white/12 bg-white/5 text-white/80 hover:border-white/25"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all ${
                      checked
                        ? "lusion-check-pop border-white bg-white text-[#4A1028]"
                        : "border-white/40 bg-transparent"
                    }`}
                  >
                    {checked && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <span className={checked ? "font-medium text-white" : ""}>
                    {item}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Concept Card — Compact Frosted Glass Rules Card with Visual Diagram */}
      <section
        onPointerMove={(e) => updateSpotlightVars(e, 2.4)}
        onPointerLeave={resetCardMotionVars}
        className="glass-card lusion-card lusion-spotlight lusion-enter-delay-2 rounded-[24px] p-5"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#EAEAEA]/80 pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#4A1028]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#202124]">
              {customQuestion ? "Concept Focus" : "Binary Search Rules"}
            </h2>
          </div>

          {!customQuestion && (
            <button
              type="button"
              onClick={() => setShowFullNotes((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#4A1028] transition hover:bg-[#FDF8FA]"
            >
              {showFullNotes ? "Hide Notes" : "Full Notes"}
              {showFullNotes ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {customQuestion ? (
          <p className="relative z-10 mt-3.5 text-xs leading-relaxed text-[#747474]">
            {customQuestion.conceptSummary}
          </p>
        ) : (
          <div className="relative z-10 mt-3.5 space-y-3 text-xs text-[#202124]">
          <VisualTraceDiagram mode="rules" />
          <div className="rounded-xl border border-[#EAEAEA]/80 bg-white/70 p-3 font-mono text-[11px] leading-relaxed backdrop-blur-sm">
            <div>low = 0, high = n - 1 (while low &lt;= high)</div>
            <div>mid = floor((low + high) / 2)</div>
            <div className="text-[#4A1028]">
              array[mid] &lt; target → low = mid + 1
            </div>
            <div className="text-[#4A1028]">
              array[mid] &gt; target → high = mid - 1
            </div>
          </div>

          {showFullNotes && (
            <div className="space-y-3 pt-1 leading-relaxed text-[#747474]">
              <p>{CONCEPT_CARD.learningObjective}</p>
              <ul className="list-disc space-y-1 pl-4">
                {CONCEPT_CARD.importantPoints.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>
          )}
          </div>
        )}
      </section>
    </aside>
  );
}
