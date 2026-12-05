"use client";

import React from "react";
import { BarChart3, Crosshair } from "lucide-react";
import { DEFAULT_PROBLEM } from "@/lib/challenge/concept-card";
import type { VisualizationState } from "@/lib/tutor/schemas";

interface ArrayVisualizerProps {
  visualization: VisualizationState;
  arrayValues?: number[];
  targetValue?: number;
}

export function ArrayVisualizer({
  visualization,
  arrayValues = DEFAULT_PROBLEM.array,
  targetValue = DEFAULT_PROBLEM.target,
}: ArrayVisualizerProps) {
  const eliminatedSet = new Set(visualization.eliminatedIndices);
  const maxIndex = Math.max(1, arrayValues.length - 1);
  const lowPct = Math.min(100, Math.max(0, (visualization.low / maxIndex) * 100));
  const highPct = Math.min(100, Math.max(0, (visualization.high / maxIndex) * 100));
  const midPct =
    visualization.mid !== null
      ? Math.min(100, Math.max(0, (visualization.mid / maxIndex) * 100))
      : null;

  const colCount = arrayValues.length;
  const gridColsClass =
    colCount <= 5
      ? "grid-cols-3 sm:grid-cols-5"
      : colCount <= 7
        ? "grid-cols-3 sm:grid-cols-7"
        : colCount === 8
          ? "grid-cols-4 sm:grid-cols-8"
          : "grid-cols-3 sm:grid-cols-9";

  return (
    <section
      aria-label="Binary Search Array Visualization"
      className="glass-card rounded-3xl p-6 sm:p-8"
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAEAEA]/80 pb-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#4A1028] text-white shadow-sm">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#747474]">
              Search Range Explorer
            </h2>
            <p className="mt-1 text-base font-semibold text-[#202124] sm:text-lg">
              {visualization.stageLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {visualization.mid !== null && (
            <span className="rounded-xl bg-[#4A1028] px-3 py-1.5 font-semibold text-white shadow-sm">
              mid = {visualization.mid} ({arrayValues[visualization.mid]})
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#C58A9F] bg-[#FDF8FA]/90 px-3 py-1.5 font-semibold text-[#4A1028]">
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            target = {targetValue}
          </span>
        </div>
      </div>

      {/* Large Interactive-Looking Array Tiles */}
      <div
        className={`mt-6 grid gap-3 ${gridColsClass}`}
        role="list"
        aria-label="Array elements"
      >
        {arrayValues.map((value, idx) => {
          const isEliminated = eliminatedSet.has(idx);
          const isFound = visualization.foundIndex === idx;
          const isMid = visualization.mid === idx;
          const isInRange =
            idx >= visualization.low && idx <= visualization.high && !isEliminated;
          const isLow = idx === visualization.low;
          const isHigh = idx === visualization.high;

          let cardClass =
            "border-[#EAEAEA] bg-white/85 text-[#202124] hover:-translate-y-0.5";
          if (isFound || isMid) {
            cardClass =
              "glass-maroon text-white scale-[1.03] ring-2 ring-[#C58A9F] shadow-[0_14px_28px_rgba(74,16,40,0.24)]";
          } else if (isEliminated) {
            cardClass =
              "border-[#EAEAEA]/70 bg-[#F4F4F4]/60 text-[#747474]/60 opacity-60";
          } else if (isInRange) {
            cardClass =
              "border-[#C58A9F] bg-white/95 text-[#202124] shadow-[0_6px_18px_rgba(74,16,40,0.06)] hover:-translate-y-0.5";
          }

          return (
            <div
              key={idx}
              role="listitem"
              aria-label={`Index ${idx}, value ${value}${
                isFound
                  ? ", target found"
                  : isMid
                    ? ", current midpoint"
                    : isEliminated
                      ? ", eliminated"
                      : ", active range"
              }`}
              className={`relative flex min-h-[116px] flex-col items-center justify-between rounded-2xl border px-3 py-3.5 transition-all duration-300 sm:min-h-[132px] ${cardClass}`}
            >
              <span
                className={`font-mono text-[11px] font-medium ${
                  isFound || isMid ? "text-[#C58A9F]" : "text-[#747474]"
                }`}
              >
                idx {idx}
              </span>

              <span
                className={`my-1 font-mono text-2xl font-bold tracking-tight sm:text-3xl ${
                  isEliminated ? "line-through decoration-[#747474]/60" : ""
                }`}
              >
                {value}
              </span>

              <div className="flex min-h-[22px] flex-wrap items-center justify-center gap-1">
                {isLow && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      isFound || isMid
                        ? "bg-white/20 text-white"
                        : "bg-[#F5E9EE] text-[#4A1028]"
                    }`}
                  >
                    LOW
                  </span>
                )}
                {isMid && (
                  <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4A1028]">
                    {isFound ? "FOUND" : "MID"}
                  </span>
                )}
                {isHigh && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      isFound || isMid
                        ? "bg-white/20 text-white"
                        : "bg-[#F5E9EE] text-[#4A1028]"
                    }`}
                  >
                    HIGH
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Range Slider & Pointer Track */}
      <div className="mt-7 rounded-2xl border border-[#EAEAEA]/80 bg-white/70 px-5 py-4 backdrop-blur-xs">
        <div className="relative flex h-8 items-center">
          <div className="h-1.5 w-full rounded-full bg-[#EAEAEA]" />
          <div
            className="absolute h-1.5 rounded-full bg-gradient-to-r from-[#4A1028] via-[#641B38] to-[#C58A9F] transition-all duration-300"
            style={{
              left: `${Math.min(lowPct, highPct)}%`,
              width: `${Math.max(2, Math.abs(highPct - lowPct))}%`,
            }}
          />

          {/* Low node */}
          <div
            className="absolute -translate-x-1/2 transition-all duration-300"
            style={{ left: `${lowPct}%` }}
          >
            <div className="h-4 w-4 rounded-full border-2 border-white bg-[#4A1028] shadow-sm" />
          </div>

          {/* High node */}
          <div
            className="absolute -translate-x-1/2 transition-all duration-300"
            style={{ left: `${highPct}%` }}
          >
            <div className="h-4 w-4 rounded-full border-2 border-white bg-[#641B38] shadow-sm" />
          </div>

          {/* Mid node */}
          {midPct !== null && (
            <div
              className="absolute -translate-x-1/2 transition-all duration-300"
              style={{ left: `${midPct}%` }}
            >
              <div className="h-5 w-5 rounded-full border-2 border-[#4A1028] bg-[#C58A9F] shadow-md" />
            </div>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="rounded-lg bg-[#F5E9EE] px-2.5 py-1 font-mono font-semibold text-[#4A1028]">
            Low ({visualization.low})
          </span>

          <span className="font-medium text-[#747474]">
            Verified Steps: {visualization.verifiedStepCount}
          </span>

          <span className="rounded-lg bg-[#F5E9EE] px-2.5 py-1 font-mono font-semibold text-[#4A1028]">
            High ({visualization.high})
          </span>
        </div>
      </div>

      {/* Compact Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-5 text-xs text-[#747474]">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm border border-[#C58A9F] bg-white" />
          Active
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm bg-[#4A1028]" />
          Midpoint / Found
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm border border-[#EAEAEA] bg-[#F4F4F4]" />
          Eliminated
        </span>
      </div>
    </section>
  );
}
