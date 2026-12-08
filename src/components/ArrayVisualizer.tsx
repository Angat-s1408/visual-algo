"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import {
  DEFAULT_PROBLEM,
  type PracticeProblemSpec,
} from "@/lib/challenge/concept-card";
import type { VisualizationState } from "@/lib/tutor/schemas";
import { updateSpotlightVars, resetCardMotionVars } from "@/lib/ui/spotlight";

interface ArrayVisualizerProps {
  visualization: VisualizationState;
  arrayValues?: number[];
  targetValue?: number;
  problem?: PracticeProblemSpec;
}

export function ArrayVisualizer({
  visualization,
  arrayValues = DEFAULT_PROBLEM.array,
  targetValue = DEFAULT_PROBLEM.target,
  problem,
}: ArrayVisualizerProps) {
  const iterations = problem?.iterations ?? [];
  const isUnlocked =
    (visualization.solutionRevealed || visualization.foundIndex !== null) &&
    iterations.length > 0;

  const [playIdx, setPlayIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(1150);

  useEffect(() => {
    if (isUnlocked) {
      setPlayIdx(0);
      setIsPlaying(true);
    } else {
      setPlayIdx(0);
      setIsPlaying(false);
    }
  }, [isUnlocked, problem?.id]);

  useEffect(() => {
    if (!isUnlocked || !isPlaying) return;
    if (playIdx >= iterations.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setPlayIdx((prev) => Math.min(iterations.length - 1, prev + 1));
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [isUnlocked, isPlaying, playIdx, iterations.length, speedMs]);

  let activeVis = visualization;
  if (isUnlocked && iterations[playIdx]) {
    const it = iterations[playIdx];
    const elim: number[] = [];
    for (let i = 0; i < arrayValues.length; i += 1) {
      if (i < it.low || i > it.high) elim.push(i);
    }
    activeVis = {
      low: it.low,
      high: it.high,
      mid: it.mid,
      eliminatedIndices: elim,
      foundIndex: it.found ? it.mid : null,
      verifiedStepCount: playIdx + 1,
      stageLabel: `Step ${it.iteration} / ${iterations.length}: mid = ${it.mid} (arr[${it.mid}] = ${it.arrayMid})`,
      solutionRevealed: visualization.solutionRevealed,
    };
  }

  const eliminatedSet = new Set(activeVis.eliminatedIndices);
  const maxIndex = Math.max(1, arrayValues.length - 1);
  const lowPct = Math.min(100, Math.max(0, (activeVis.low / maxIndex) * 100));
  const highPct = Math.min(100, Math.max(0, (activeVis.high / maxIndex) * 100));
  const midPct =
    activeVis.mid !== null
      ? Math.min(100, Math.max(0, (activeVis.mid / maxIndex) * 100))
      : null;
  const currentIteration = isUnlocked ? iterations[playIdx] : null;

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
      onPointerMove={(e) => updateSpotlightVars(e, 1.8)}
      onPointerLeave={resetCardMotionVars}
      className="glass-card lusion-card lusion-spotlight lusion-enter rounded-[28px] p-6 sm:p-8"
    >
      {/* Top Header */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 border-b border-[#EAEAEA]/80 pb-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#4A1028] text-white shadow-[0_8px_22px_rgba(74,16,40,0.22)]">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#747474]">
              Search Range Explorer
            </h2>
            <p className="mt-1 text-lg font-semibold tracking-[-0.02em] text-[#202124] sm:text-xl">
              {activeVis.stageLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {isUnlocked && (
            <>
              <button
                type="button"
                aria-label="Previous step"
                onClick={() => {
                  setIsPlaying(false);
                  setPlayIdx((prev) => Math.max(0, prev - 1));
                }}
                disabled={playIdx === 0}
                className="lusion-pill flex h-8 w-8 items-center justify-center rounded-full border border-[#EAEAEA] bg-white text-[#202124] hover:border-[#4A1028] disabled:opacity-40"
              >
                <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (playIdx >= iterations.length - 1 && !isPlaying) {
                    setPlayIdx(0);
                    setIsPlaying(true);
                  } else {
                    setIsPlaying((prev) => !prev);
                  }
                }}
                className="lusion-pill inline-flex items-center gap-1.5 rounded-full bg-[#4A1028] px-3.5 py-1.5 font-semibold text-white shadow-sm hover:bg-[#641B38]"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3 w-3" aria-hidden="true" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" aria-hidden="true" />
                    {playIdx >= iterations.length - 1 ? "Replay" : "Animate"}
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Next step"
                onClick={() => {
                  setIsPlaying(false);
                  setPlayIdx((prev) => Math.min(iterations.length - 1, prev + 1));
                }}
                disabled={playIdx >= iterations.length - 1}
                className="lusion-pill flex h-8 w-8 items-center justify-center rounded-full border border-[#EAEAEA] bg-white text-[#202124] hover:border-[#4A1028] disabled:opacity-40"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Restart animation"
                onClick={() => {
                  setPlayIdx(0);
                  setIsPlaying(true);
                }}
                className="lusion-pill inline-flex items-center gap-1 rounded-full border border-[#EAEAEA] bg-white px-2.5 py-1.5 font-semibold text-[#4A1028] hover:border-[#4A1028]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setSpeedMs((prev) =>
                    prev === 1150 ? 700 : prev === 700 ? 1750 : 1150
                  )
                }
                className="rounded-full border border-[#EAEAEA] bg-white/85 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#747474] hover:text-[#4A1028]"
              >
                {speedMs === 700 ? "1.5x" : speedMs === 1750 ? "0.6x" : "1x"}
              </button>
            </>
          )}
          {activeVis.mid !== null && (
            <span className="rounded-full bg-[#4A1028] px-3.5 py-1.5 font-semibold text-white shadow-sm">
              mid = {activeVis.mid} ({arrayValues[activeVis.mid]})
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C58A9F] bg-[#FDF8FA]/90 px-3.5 py-1.5 font-semibold text-[#4A1028]">
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            target = {targetValue}
          </span>
        </div>
      </div>

      {/* Large Sculptural Interactive Tiles */}
      <div
        className={`relative z-10 mt-6 grid gap-3 ${gridColsClass}`}
        role="list"
        aria-label="Array elements"
      >
        {arrayValues.map((value, idx) => {
          const isEliminated = eliminatedSet.has(idx);
          const isFound = activeVis.foundIndex === idx;
          const isMid = activeVis.mid === idx;
          const isInRange =
            idx >= activeVis.low && idx <= activeVis.high && !isEliminated;
          const isLow = idx === activeVis.low;
          const isHigh = idx === activeVis.high;

          let cardClass =
            "border-[#EAEAEA] bg-white/85 text-[#202124] hover:-translate-y-0.5";
          if (isFound || isMid) {
            cardClass =
              "glass-maroon lusion-pulse-ring text-white scale-[1.04] ring-2 ring-[#C58A9F] shadow-[0_14px_28px_rgba(74,16,40,0.28)]";
          } else if (isEliminated) {
            cardClass =
              "border-[#EAEAEA]/70 bg-[#F4F4F4]/60 text-[#747474]/60 opacity-60";
          } else if (isInRange) {
            cardClass =
              "border-[#C58A9F] bg-white/95 text-[#202124] shadow-[0_6px_18px_rgba(74,16,40,0.06)] hover:-translate-y-1.5 hover:shadow-[0_14px_26px_rgba(74,16,40,0.12)]";
          }

          return (
            <div
              key={idx}
              role="listitem"
              style={{ animationDelay: `${idx * 45}ms` }}
              aria-label={`Index ${idx}, value ${value}${
                isFound
                  ? ", target found"
                  : isMid
                    ? ", current midpoint"
                    : isEliminated
                      ? ", eliminated"
                      : ", active range"
              }`}
              className={`lusion-bubble-in relative flex min-h-[124px] flex-col items-center justify-between rounded-2xl border px-3 py-4 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:min-h-[144px] ${cardClass}`}
            >
              <span
                className={`font-mono text-[11px] font-medium tracking-wider ${
                  isFound || isMid ? "text-[#C58A9F]" : "text-[#747474]"
                }`}
              >
                {String(idx).padStart(2, "0")}
              </span>

              <span
                className={`my-1 font-mono text-2xl font-bold tracking-tight sm:text-4xl ${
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
            Low ({activeVis.low})
          </span>

          <span className="font-mono text-[11px] font-medium text-[#747474]">
            Range: {Math.max(0, activeVis.high - activeVis.low + 1)} elements · Steps:{" "}
            {activeVis.verifiedStepCount}
          </span>

          <span className="rounded-lg bg-[#F5E9EE] px-2.5 py-1 font-mono font-semibold text-[#4A1028]">
            High ({activeVis.high})
          </span>
        </div>
      </div>

      {/* Animated Step Decision & Timeline Scrubber when unlocked */}
      {isUnlocked && currentIteration && (
        <div
          data-testid="visualizer-step-controls"
          className="lusion-bubble-in relative z-10 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C58A9F]/55 bg-[#FDF8FA]/90 px-4 py-3"
        >
          <div className="text-xs">
            <span className="font-mono font-bold text-[#4A1028]">
              mid = floor(({currentIteration.low} + {currentIteration.high}) / 2) ={" "}
              {currentIteration.mid}
            </span>
            <p className="mt-0.5 text-[#202124]">{currentIteration.decision}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {iterations.map((it, idx) => (
              <button
                key={it.iteration}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setPlayIdx(idx);
                }}
                className={`lusion-pill rounded-full px-3 py-1 font-mono text-[11px] font-semibold transition-all ${
                  idx === playIdx
                    ? "bg-[#4A1028] text-white shadow-xs"
                    : idx < playIdx
                      ? "border border-[#C58A9F] bg-white text-[#4A1028]"
                      : "border border-[#EAEAEA] bg-white text-[#747474]"
                }`}
              >
                Step {it.iteration}
              </button>
            ))}
          </div>
        </div>
      )}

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
