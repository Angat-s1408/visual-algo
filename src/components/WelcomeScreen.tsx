"use client";

import React from "react";
import { ArrowRight, Code2, Compass } from "lucide-react";
import { LumenLogo } from "@/components/LumenLogo";
import { LusionAmbientCanvas } from "@/components/LusionAmbientCanvas";
import { updateSpotlightVars, resetCardMotionVars } from "@/lib/ui/spotlight";

interface WelcomeScreenProps {
  onStart: () => void;
  onOpenCustom?: () => void;
  isStarting: boolean;
  geminiConfigured?: boolean;
}

export function WelcomeScreen({
  onStart,
  onOpenCustom,
  isStarting,
}: WelcomeScreenProps) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <LusionAmbientCanvas />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-5 py-10 sm:px-8 sm:py-14">
        {/* Editorial Studio Header */}
        <header className="lusion-enter flex items-center justify-between border-b border-[#EAEAEA]/80 pb-5">
          <LumenLogo size="lg" />
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#747474]">
            01 · Binary Search
          </span>
        </header>

        {/* Monumental Display Hero */}
        <section className="my-auto py-10">
          <div className="lusion-enter max-w-4xl">
            <h1 className="bg-gradient-to-r from-[#202124] via-[#4A1028] to-[#641B38] bg-clip-text text-4xl font-bold tracking-[-0.04em] leading-[0.98] text-transparent sm:text-6xl lg:text-[4.5rem]">
              Learn by Understanding.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#747474] sm:text-lg">
              Think through algorithms one step at a time inside an interactive
              spatial workspace.
            </p>
          </div>

          {/* Tactile Maroon Spotlight Hero Slab */}
          <section
            aria-label="Today's Challenge"
            onPointerMove={updateSpotlightVars}
            onPointerLeave={resetCardMotionVars}
            className="glass-maroon lusion-card lusion-spotlight lusion-enter-delay-1 group mt-10 rounded-[28px] p-7 text-white sm:p-10"
          >
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-5">
              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F2D5DF]">
                <Compass className="h-4 w-4" aria-hidden="true" />
                Today&apos;s Challenge
              </div>
              <span className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1 font-mono text-[11px] font-medium text-white backdrop-blur-sm">
                Beginner Friendly
              </span>
            </div>

            <div className="relative z-10 mt-7 flex flex-col justify-between gap-8 md:flex-row md:items-end">
              <div className="space-y-3">
                <h2 className="text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">
                  Binary Search
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
                  Trace search boundaries on a sorted array and discover how
                  every midpoint halves the search space.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {onOpenCustom && (
                  <button
                    type="button"
                    onClick={onOpenCustom}
                    disabled={isStarting}
                    className="lusion-pill inline-flex shrink-0 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 py-3 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-60"
                  >
                    <Code2 className="h-4 w-4" aria-hidden="true" />
                    Java / Custom Question
                  </button>
                )}

                <button
                  type="button"
                  onClick={onStart}
                  disabled={isStarting}
                  className="lusion-pill group/btn inline-flex shrink-0 items-center gap-3 rounded-full bg-white py-2.5 pl-6 pr-2.5 text-sm font-semibold text-[#4A1028] shadow-[0_10px_30px_rgba(0,0,0,0.16)] hover:bg-[#FDF8FA] focus:outline-none focus:ring-2 focus:ring-[#C58A9F] focus:ring-offset-2 focus:ring-offset-[#4A1028] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>{isStarting ? "Starting..." : "Start Learning"}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#4A1028] text-white transition-transform duration-300 group-hover/btn:translate-x-0.5 group-hover/btn:scale-105">
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </button>
              </div>
            </div>
          </section>
        </section>

        <footer className="lusion-enter-delay-2 flex items-center justify-between border-t border-[#EAEAEA]/60 pt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-[#747474]">
          <span>LUMEN Studio</span>
          <span>O(log n) Interactive Trace</span>
        </footer>
      </main>
    </div>
  );
}
