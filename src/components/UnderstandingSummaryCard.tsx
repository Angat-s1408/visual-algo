"use client";

import React from "react";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  RotateCcw,
} from "lucide-react";
import { UNDERSTANDING_LABELS } from "@/lib/challenge/concept-card";
import type { UnderstandingSummary } from "@/lib/tutor/schemas";
import { updateSpotlightVars, resetCardMotionVars } from "@/lib/ui/spotlight";

interface UnderstandingSummaryCardProps {
  summary: UnderstandingSummary;
  onStartNewRun: () => void;
  onNextQuestion?: () => void;
  solved?: boolean;
  isResetting: boolean;
}

export function UnderstandingSummaryCard({
  summary,
  onStartNewRun,
  onNextQuestion,
  solved = false,
  isResetting,
}: UnderstandingSummaryCardProps) {
  const badgeStyle =
    summary.label === UNDERSTANDING_LABELS.DEMONSTRATED
      ? "bg-white text-[#4A1028]"
      : summary.label === UNDERSTANDING_LABELS.DEVELOPING
        ? "bg-[#641B38] text-white border border-[#C58A9F]"
        : "bg-[#641B38] text-[#C58A9F] border border-[#C58A9F]/50";

  return (
    <section
      aria-label="Understanding Summary"
      onPointerMove={(e) => updateSpotlightVars(e, 2.0)}
      onPointerLeave={resetCardMotionVars}
      className="glass-card lusion-card lusion-spotlight lusion-enter overflow-hidden rounded-[24px]"
    >
      {/* Maroon Summary Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#4A1028] to-[#641B38] px-5 py-4 text-white">
        <div className="flex items-center gap-2.5">
          <Award className="h-5 w-5 text-[#C58A9F]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-white">
            Understanding Summary
          </h2>
        </div>

        <span
          data-testid="understanding-label"
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${badgeStyle}`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {summary.label}
        </span>
      </div>

      <div className="space-y-4 p-5 text-sm">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#747474]">
            Why this level was assigned
          </h3>
          <p className="mt-1 text-[#202124]">{summary.whyAssigned}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="lusion-bubble-in rounded-xl border border-[#EAEAEA]/80 bg-white/75 p-4 backdrop-blur-sm transition-transform duration-300 hover:-translate-y-0.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A1028]">
              What You Demonstrated
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#202124]">
              {summary.demonstratedUnderstanding}
            </p>
          </div>

          <div
            style={{ animationDelay: "90ms" }}
            className="lusion-bubble-in rounded-xl border border-[#EAEAEA]/80 bg-white/75 p-4 backdrop-blur-sm transition-transform duration-300 hover:-translate-y-0.5"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#641B38]">
              Observed Gap
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#747474]">
              {summary.observedGap}
            </p>
          </div>
        </div>

        {summary.evidence.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#747474]">
              Evidence Observed
            </h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-[#202124]">
              {summary.evidence.map((ev, idx) => (
                <li key={idx}>{ev}</li>
              ))}
            </ul>
          </div>
        )}

        <div
          style={{ animationDelay: "160ms" }}
          className="lusion-bubble-in rounded-xl border border-[#C58A9F]/60 bg-[#FDF8FA]/85 p-4 backdrop-blur-sm transition-transform duration-300 hover:-translate-y-0.5"
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#4A1028]">
            <Compass className="h-4 w-4" aria-hidden="true" />
            Recommended Next Learning Step
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#202124]">
            {summary.nextStepRecommendation}
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2.5 pt-1">
          {solved && onNextQuestion && (
            <button
              type="button"
              onClick={onNextQuestion}
              disabled={isResetting}
              className="lusion-pill inline-flex items-center gap-2 rounded-full bg-[#4A1028] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#641B38] focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-60"
            >
              {isResetting ? "Loading..." : "Next Question"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onStartNewRun}
            disabled={isResetting}
            className={`lusion-pill inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-60 ${
              solved && onNextQuestion
                ? "border border-[#EAEAEA] bg-[#FFFFFF] text-[#202124] hover:border-[#4A1028] hover:text-[#4A1028]"
                : "bg-[#4A1028] text-white hover:bg-[#641B38]"
            }`}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {isResetting ? "Resetting..." : "Start New Run"}
          </button>
        </div>
      </div>
    </section>
  );
}
