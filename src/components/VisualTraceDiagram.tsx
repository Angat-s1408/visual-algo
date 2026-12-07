"use client";

import React from "react";
import type { PracticeProblemSpec } from "@/lib/challenge/concept-card";
import type { VisualizationState } from "@/lib/tutor/schemas";

interface VisualTraceDiagramProps {
  mode: "rules" | "progress" | "solution";
  problem?: PracticeProblemSpec;
  visualization?: VisualizationState;
  compact?: boolean;
}

/**
 * Animated SVG visual diagram translating Binary Search steps and answers
 * into clean architectural picture graphics.
 */
export function VisualTraceDiagram({
  mode,
  problem,
  visualization,
  compact = false,
}: VisualTraceDiagramProps) {
  if (mode === "rules") {
    return (
      <div className="overflow-hidden rounded-2xl border border-[#EAEAEA]/90 bg-white/80 p-3.5 backdrop-blur-sm">
        <svg
          viewBox="0 0 380 124"
          className="h-auto w-full"
          role="img"
          aria-label="Visual diagram of Binary Search range halving"
        >
          {/* Full Array Capsule */}
          <rect
            x="16"
            y="14"
            width="348"
            height="30"
            rx="10"
            fill="#F9F4F6"
            stroke="#E5D5DC"
          />
          <text
            x="34"
            y="33"
            fontSize="10"
            fontFamily="monospace"
            fill="#747474"
            fontWeight="600"
          >
            LOW
          </text>
          <text
            x="346"
            y="33"
            textAnchor="end"
            fontSize="10"
            fontFamily="monospace"
            fill="#747474"
            fontWeight="600"
          >
            HIGH
          </text>

          {/* Animated Midpoint Node */}
          <rect
            x="154"
            y="11"
            width="72"
            height="36"
            rx="10"
            fill="#4A1028"
          />
          <text
            x="190"
            y="33"
            textAnchor="middle"
            fontSize="11"
            fontFamily="monospace"
            fill="#FFFFFF"
            fontWeight="700"
          >
            MID
          </text>

          {/* Animated Left Branch */}
          <path
            d="M 152 46 C 120 62, 102 68, 86 78"
            fill="none"
            stroke="#641B38"
            strokeWidth="1.8"
            className="lusion-flow-dash"
          />
          <rect
            x="18"
            y="80"
            width="148"
            height="34"
            rx="10"
            fill="#FFFFFF"
            stroke="#C58A9F"
          />
          <text
            x="92"
            y="95"
            textAnchor="middle"
            fontSize="9.5"
            fontFamily="monospace"
            fill="#4A1028"
            fontWeight="700"
          >
            target &lt; array[mid]
          </text>
          <text
            x="92"
            y="108"
            textAnchor="middle"
            fontSize="9.5"
            fontFamily="monospace"
            fill="#747474"
          >
            high = mid - 1
          </text>

          {/* Animated Right Branch */}
          <path
            d="M 228 46 C 260 62, 278 68, 294 78"
            fill="none"
            stroke="#641B38"
            strokeWidth="1.8"
            className="lusion-flow-dash"
          />
          <rect
            x="214"
            y="80"
            width="148"
            height="34"
            rx="10"
            fill="#FFFFFF"
            stroke="#C58A9F"
          />
          <text
            x="288"
            y="95"
            textAnchor="middle"
            fontSize="9.5"
            fontFamily="monospace"
            fill="#4A1028"
            fontWeight="700"
          >
            target &gt; array[mid]
          </text>
          <text
            x="288"
            y="108"
            textAnchor="middle"
            fontSize="9.5"
            fontFamily="monospace"
            fill="#747474"
          >
            low = mid + 1
          </text>
        </svg>
      </div>
    );
  }

  if (mode === "solution" && problem) {
    const arr = problem.array;
    const n = arr.length;
    return (
      <div
        className={`mt-3 overflow-hidden rounded-2xl border border-[#C58A9F]/45 bg-[#FFFDFE]/95 ${
          compact ? "p-3" : "p-4"
        }`}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#4A1028]">
            Visual Step-by-Step Trace
          </span>
          <span className="rounded-full bg-[#4A1028] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white">
            {problem.searchSuccessful
              ? `Found @ idx ${problem.foundAtIndex}`
              : "Absent (low > high)"}
          </span>
        </div>

        <div className="space-y-2.5">
          {problem.iterations.map((it, stepIdx) => (
            <div
              key={it.iteration}
              style={{ animationDelay: `${stepIdx * 90}ms` }}
              className="lusion-bubble-in rounded-xl border border-[#EAEAEA] bg-white p-2.5 shadow-2xs"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                <span className="font-bold text-[#4A1028]">
                  STEP {it.iteration}
                </span>
                <span className="text-[#747474]">
                  [{it.low}..{it.high}] · mid={it.mid} ({it.arrayMid})
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-semibold ${
                    it.found
                      ? "bg-[#4A1028] text-white"
                      : "bg-[#F5E9EE] text-[#4A1028]"
                  }`}
                >
                  {it.found
                    ? "Target Matched"
                    : it.arrayMid < problem.target
                      ? `low -> ${it.nextLow}`
                      : `high -> ${it.nextHigh}`}
                </span>
              </div>

              {/* Visual Array Slice Strip */}
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
              >
                {arr.map((val, idx) => {
                  const inRange = idx >= it.low && idx <= it.high;
                  const isMid = idx === it.mid;
                  return (
                    <div
                      key={idx}
                      className={`flex h-7 items-center justify-center rounded-md font-mono text-[10px] font-bold transition-all ${
                        isMid
                          ? "bg-[#4A1028] text-white shadow-xs ring-1 ring-[#C58A9F]"
                          : inRange
                            ? "border border-[#C58A9F]/60 bg-[#FDF8FA] text-[#202124]"
                            : "bg-[#F3F3F3] text-[#747474]/45 line-through"
                      }`}
                    >
                      {val}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Non-spoiler live verified range snapshot for hints/clarifications
  if (mode === "progress" && problem && visualization) {
    const arr = problem.array;
    return (
      <div className="mt-3 overflow-hidden rounded-2xl border border-[#EAEAEA] bg-[#FDF9FB]/90 p-3">
        <div className="mb-2 flex items-center justify-between font-mono text-[10px]">
          <span className="font-semibold uppercase tracking-[0.14em] text-[#4A1028]">
            Verified Range Snapshot
          </span>
          <span className="text-[#747474]">
            low={visualization.low} · high={visualization.high}
          </span>
        </div>
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${arr.length}, minmax(0, 1fr))` }}
        >
          {arr.map((val, idx) => {
            const isEliminated = visualization.eliminatedIndices.includes(idx);
            const isMid = visualization.mid === idx;
            return (
              <div
                key={idx}
                className={`flex h-7 items-center justify-center rounded-md font-mono text-[10px] font-bold ${
                  isMid
                    ? "bg-[#4A1028] text-white"
                    : isEliminated
                      ? "bg-[#F2F2F2] text-[#747474]/45 line-through"
                      : "border border-[#C58A9F]/55 bg-white text-[#202124]"
                }`}
              >
                {val}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
}
