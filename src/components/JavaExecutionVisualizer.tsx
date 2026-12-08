"use client";

import React, { useEffect, useState } from "react";
import {
  Code2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Terminal,
} from "lucide-react";
import type { CustomQuestionSpec } from "@/lib/tutor/schemas";
import { resetCardMotionVars, updateSpotlightVars } from "@/lib/ui/spotlight";

interface JavaExecutionVisualizerProps {
  customQuestion: CustomQuestionSpec;
  unlocked: boolean;
}

const JAVA_TOKEN_RX =
  /(\/\/.*$|"(?:\\.|[^"])*"|\b(?:public|private|static|void|class|int|long|double|boolean|String|if|else|while|for|return|break|continue|new|true|false|null)\b|\b\d+\b)/g;

function renderHighlightedJavaLine(line: string): React.ReactNode {
  if (!line) return " ";
  const parts: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  JAVA_TOKEN_RX.lastIndex = 0;

  while ((match = JAVA_TOKEN_RX.exec(line)) !== null) {
    if (match.index > last) {
      parts.push(line.slice(last, match.index));
    }
    const tok = match[0];
    let cls = "";
    if (tok.startsWith("//")) cls = "text-white/45 italic";
    else if (tok.startsWith('"')) cls = "text-[#FDE68A]";
    else if (/^\d+$/.test(tok)) cls = "text-[#D8B4FE]";
    else cls = "text-[#F2B8CD] font-semibold";
    parts.push(
      <span key={idx} className={cls}>
        {tok}
      </span>
    );
    last = match.index + tok.length;
    idx += 1;
  }

  if (last < line.length) {
    parts.push(line.slice(last));
  }
  return parts;
}

/**
 * Interactive animated step-by-step Java & concept execution visualizer.
 * Auto-plays through every execution step when unlocked (solved or revealed).
 */
export function JavaExecutionVisualizer({
  customQuestion,
  unlocked,
}: JavaExecutionVisualizerProps) {
  const steps = customQuestion.steps;
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(1250);

  // Auto-start full animation playback when the answer is unlocked
  useEffect(() => {
    if (unlocked) {
      setStepIdx(0);
      setIsPlaying(true);
    } else {
      setStepIdx(0);
      setIsPlaying(false);
    }
  }, [unlocked, customQuestion.id]);

  // Step timer loop
  useEffect(() => {
    if (!unlocked || !isPlaying || steps.length <= 1) return;
    if (stepIdx >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [unlocked, isPlaying, stepIdx, steps.length, speedMs]);

  const effectiveIdx = unlocked ? Math.min(stepIdx, Math.max(0, steps.length - 1)) : 0;
  const activeStep = steps[effectiveIdx] ?? steps[0];
  const prevStep = effectiveIdx > 0 ? steps[effectiveIdx - 1] : null;
  const codeLines = customQuestion.code.split("\n");
  const consoleLines = steps
    .slice(0, effectiveIdx + 1)
    .map((s) => s.consoleOutput)
    .filter((line): line is string => Boolean(line && line.trim()));

  const arrLen = activeStep?.arrayValues?.length ?? 0;
  const maxArrIdx = Math.max(1, arrLen - 1);
  const lowBound =
    typeof activeStep?.variables?.low === "number"
      ? activeStep.variables.low
      : typeof activeStep?.variables?.left === "number"
        ? activeStep.variables.left
        : 0;
  const highBound =
    typeof activeStep?.variables?.high === "number"
      ? activeStep.variables.high
      : typeof activeStep?.variables?.right === "number"
        ? activeStep.variables.right
        : Math.max(0, arrLen - 1);
  const pointerMid =
    typeof activeStep?.variables?.mid === "number"
      ? activeStep.variables.mid
      : typeof activeStep?.variables?.i === "number"
        ? activeStep.variables.i
        : activeStep?.activeIndices?.[0] ?? null;
  const lowPct = Math.min(100, Math.max(0, (lowBound / maxArrIdx) * 100));
  const highPct = Math.min(100, Math.max(0, (highBound / maxArrIdx) * 100));
  const midPct =
    pointerMid !== null
      ? Math.min(100, Math.max(0, (pointerMid / maxArrIdx) * 100))
      : null;

  return (
    <section
      aria-label="Java Execution Visualizer"
      onPointerMove={(e) => updateSpotlightVars(e, 1.6)}
      onPointerLeave={resetCardMotionVars}
      className="glass-card lusion-card lusion-spotlight lusion-enter rounded-[28px] p-6 sm:p-8"
    >
      {/* Top Studio Bar */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 border-b border-[#EAEAEA]/80 pb-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#4A1028] text-white shadow-[0_8px_22px_rgba(74,16,40,0.22)]">
            <Code2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#747474]">
              Animated Code &amp; Execution Explorer
            </h2>
            <p className="mt-1 text-lg font-semibold tracking-[-0.02em] text-[#202124] sm:text-xl">
              {unlocked && activeStep
                ? `Step ${effectiveIdx + 1} / ${steps.length} · ${activeStep.headline}`
                : `${customQuestion.title} · Ready to Trace`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!unlocked ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C58A9F] bg-[#FDF8FA]/90 px-3.5 py-1.5 font-mono text-xs font-semibold text-[#4A1028]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Solve or Show Solution to animate
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous step"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIdx((prev) => Math.max(0, prev - 1));
                }}
                disabled={effectiveIdx === 0}
                className="lusion-pill flex h-9 w-9 items-center justify-center rounded-full border border-[#EAEAEA] bg-white text-[#202124] hover:border-[#4A1028] disabled:opacity-40"
              >
                <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (effectiveIdx >= steps.length - 1 && !isPlaying) {
                    setStepIdx(0);
                    setIsPlaying(true);
                  } else {
                    setIsPlaying((prev) => !prev);
                  }
                }}
                className="lusion-pill inline-flex items-center gap-1.5 rounded-full bg-[#4A1028] px-4 py-2 font-mono text-xs font-semibold text-white shadow-sm hover:bg-[#641B38]"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    {effectiveIdx >= steps.length - 1 ? "Replay" : "Animate"}
                  </>
                )}
              </button>

              <button
                type="button"
                aria-label="Next step"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
                }}
                disabled={effectiveIdx >= steps.length - 1}
                className="lusion-pill flex h-9 w-9 items-center justify-center rounded-full border border-[#EAEAEA] bg-white text-[#202124] hover:border-[#4A1028] disabled:opacity-40"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setStepIdx(0);
                  setIsPlaying(true);
                }}
                className="lusion-pill inline-flex items-center gap-1 rounded-full border border-[#EAEAEA] bg-white px-3 py-2 font-mono text-[11px] font-semibold text-[#4A1028] hover:border-[#4A1028]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Restart
              </button>

              <button
                type="button"
                onClick={() =>
                  setSpeedMs((prev) =>
                    prev === 1250 ? 750 : prev === 750 ? 1900 : 1250
                  )
                }
                className="rounded-full border border-[#EAEAEA] bg-white/80 px-2.5 py-2 font-mono text-[11px] font-semibold text-[#747474] hover:text-[#4A1028]"
              >
                {speedMs === 750 ? "1.5x" : speedMs === 1900 ? "0.6x" : "1x"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Dual Stage: Java Code Lines + Live Memory / Array Visualization */}
      <div className="relative z-10 mt-6 grid gap-5 lg:grid-cols-12">
        {/* Code Stage */}
        <div className="overflow-hidden rounded-2xl border border-[#EAEAEA]/90 bg-[#1F1218] text-white shadow-sm lg:col-span-6">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 font-mono text-[11px] text-[#F2D5DF]">
            <span>{customQuestion.language === "java" ? "Main.java" : "Trace"}</span>
            {activeStep && (
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px]">
                Line {activeStep.lineNumber}
              </span>
            )}
          </div>
          <pre className="max-h-[320px] overflow-auto p-3 font-mono text-xs leading-6">
            {codeLines.map((line, idx) => {
              const lineNum = idx + 1;
              const isActiveLine = activeStep?.lineNumber === lineNum;
              return (
                <div
                  key={lineNum}
                  className={`flex items-center gap-3 rounded-lg px-2.5 py-0.5 transition-all duration-300 ${
                    isActiveLine
                      ? "bg-[#641B38] text-white shadow-[0_0_0_1px_rgba(197,138,159,0.5)]"
                      : "text-white/75"
                  }`}
                >
                  <span className="w-5 shrink-0 select-none text-right text-[10px] text-white/40">
                    {lineNum}
                  </span>
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full transition-all ${
                      isActiveLine
                        ? "lusion-pulse-ring bg-[#C58A9F]"
                        : "bg-transparent"
                    }`}
                  />
                  <code className="whitespace-pre">
                    {renderHighlightedJavaLine(line)}
                  </code>
                </div>
              );
            })}
          </pre>
        </div>

        {/* Live Animated Memory, Array & Console Stage */}
        <div className="flex flex-col justify-between gap-4 lg:col-span-6">
          {/* Active Step Explanation Card */}
          {activeStep && (
            <div className="lusion-bubble-in rounded-2xl border border-[#C58A9F]/50 bg-[#FDF8FA]/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#4A1028]">
                  {unlocked ? `Step ${effectiveIdx + 1} Insight` : "Initial Setup"}
                </span>
                {unlocked && effectiveIdx === steps.length - 1 && (
                  <span className="rounded-full bg-[#4A1028] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                    Final Output: {customQuestion.finalOutput}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm font-medium text-[#202124]">
                {unlocked ? activeStep.explanation : customQuestion.question}
              </p>
            </div>
          )}

          {/* Animated Variable Chips */}
          {activeStep && Object.keys(activeStep.variables).length > 0 && (
            <div>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#747474]">
                Live Variables
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {Object.entries(activeStep.variables).map(([name, value]) => {
                  const changed =
                    unlocked &&
                    prevStep &&
                    prevStep.variables[name] !== value;
                  return (
                    <div
                      key={`${name}-${String(value)}-${effectiveIdx}`}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 font-mono text-xs transition-all duration-300 ${
                        changed
                          ? "lusion-check-pop border-[#4A1028] bg-[#4A1028] text-white shadow-sm"
                          : "border-[#EAEAEA] bg-white text-[#202124]"
                      }`}
                    >
                      <span
                        className={changed ? "text-[#F2D5DF]" : "text-[#747474]"}
                      >
                        {name} =
                      </span>
                      <span className="font-bold">{String(value)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Animated Array Tiles + Binary-Search-style Pointer Track */}
          {activeStep?.arrayValues && activeStep.arrayValues.length > 0 && (
            <div className="space-y-3">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#747474]">
                Animated Array &amp; Pointers
              </span>
              <div className="flex flex-wrap gap-2">
                {activeStep.arrayValues.map((val, idx) => {
                  const isFound = activeStep.foundIndex === idx;
                  const isActive = activeStep.activeIndices?.includes(idx);
                  const isElim = activeStep.eliminatedIndices?.includes(idx);
                  const isLow = arrLen > 0 && idx === lowBound;
                  const isHigh = arrLen > 0 && idx === highBound;
                  return (
                    <div
                      key={idx}
                      className={`flex min-h-[68px] min-w-[54px] flex-col items-center justify-between rounded-xl border px-2 py-2 font-mono transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isFound || isActive
                          ? "glass-maroon lusion-pulse-ring scale-105 text-white ring-2 ring-[#C58A9F]"
                          : isElim
                            ? "border-[#EAEAEA]/60 bg-[#F3F3F3] text-[#747474]/50 opacity-55"
                            : "border-[#C58A9F]/50 bg-white text-[#202124]"
                      }`}
                    >
                      <span
                        className={`text-[9px] ${
                          isFound || isActive ? "text-[#F2D5DF]" : "text-[#747474]"
                        }`}
                      >
                        [{idx}]
                      </span>
                      <span className="text-sm font-bold">{val}</span>
                      <span className="text-[8px] font-bold uppercase tracking-wider">
                        {isFound
                          ? "FOUND"
                          : isActive
                            ? "ACTIVE"
                            : isLow
                              ? "LOW"
                              : isHigh
                                ? "HIGH"
                                : ""}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Sliding Range Pointer Track */}
              <div className="rounded-xl border border-[#EAEAEA]/80 bg-white/75 px-3.5 py-2.5">
                <div className="relative flex h-5 items-center">
                  <div className="h-1 w-full rounded-full bg-[#EAEAEA]" />
                  <div
                    className="absolute h-1 rounded-full bg-gradient-to-r from-[#4A1028] via-[#641B38] to-[#C58A9F] transition-all duration-300"
                    style={{
                      left: `${Math.min(lowPct, highPct)}%`,
                      width: `${Math.max(2, Math.abs(highPct - lowPct))}%`,
                    }}
                  />
                  <div
                    className="absolute -translate-x-1/2 transition-all duration-300"
                    style={{ left: `${lowPct}%` }}
                  >
                    <div className="h-3 w-3 rounded-full border border-white bg-[#4A1028]" />
                  </div>
                  <div
                    className="absolute -translate-x-1/2 transition-all duration-300"
                    style={{ left: `${highPct}%` }}
                  >
                    <div className="h-3 w-3 rounded-full border border-white bg-[#641B38]" />
                  </div>
                  {midPct !== null && (
                    <div
                      className="absolute -translate-x-1/2 transition-all duration-300"
                      style={{ left: `${midPct}%` }}
                    >
                      <div className="h-4 w-4 rounded-full border-2 border-[#4A1028] bg-[#C58A9F]" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Live Console Output */}
          {unlocked && consoleLines.length > 0 && (
            <div className="lusion-bubble-in rounded-xl border border-[#4A1028]/25 bg-[#201319] px-3.5 py-2.5 font-mono text-xs text-[#F2D5DF]">
              <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-white/60">
                <Terminal className="h-3 w-3" aria-hidden="true" />
                System.out
              </div>
              {consoleLines.map((out, i) => (
                <div key={i} className="text-white">
                  &gt; {out}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Step Timeline Scrubber */}
      {unlocked && steps.length > 1 && (
        <div className="relative z-10 mt-6 border-t border-[#EAEAEA]/80 pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {steps.map((s, idx) => {
              const isCurrent = idx === effectiveIdx;
              const isVisited = idx < effectiveIdx;
              return (
                <button
                  key={s.stepNumber}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIdx(idx);
                  }}
                  aria-label={`Jump to step ${idx + 1}: ${s.headline}`}
                  className={`lusion-pill h-7 min-w-[28px] rounded-full px-2.5 font-mono text-[11px] font-semibold transition-all ${
                    isCurrent
                      ? "bg-[#4A1028] text-white shadow-sm"
                      : isVisited
                        ? "border border-[#C58A9F] bg-[#FDF8FA] text-[#4A1028]"
                        : "border border-[#EAEAEA] bg-white text-[#747474] hover:border-[#C58A9F]"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
