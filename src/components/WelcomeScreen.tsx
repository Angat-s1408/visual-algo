"use client";

import React from "react";
import { ArrowRight, Compass } from "lucide-react";
import { LumenLogo } from "@/components/LumenLogo";

interface WelcomeScreenProps {
  onStart: () => void;
  isStarting: boolean;
  geminiConfigured?: boolean;
}

export function WelcomeScreen({
  onStart,
  isStarting,
}: WelcomeScreenProps) {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-4 py-12 sm:px-6">
      {/* Minimal Header */}
      <div className="mb-10 flex items-center justify-between border-b border-[#EAEAEA]/80 pb-5">
        <LumenLogo size="lg" />
      </div>

      {/* Hero Headline */}
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-[#202124] sm:text-5xl">
          Learn by Understanding.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#747474] sm:text-lg">
          Think through concepts one step at a time with interactive visual
          feedback.
        </p>
      </div>

      {/* Prominent Deep Maroon Glass Challenge Card */}
      <section
        aria-label="Today's Challenge"
        className="glass-maroon mt-8 rounded-3xl p-6 text-white sm:p-9"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F2D5DF]">
            <Compass className="h-4 w-4" aria-hidden="true" />
            Today&apos;s Challenge
          </div>
          <span className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
            Beginner Friendly
          </span>
        </div>

        <div className="mt-6 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Binary Search
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-white/85">
              Trace search boundaries on a sorted array and discover how each
              midpoint halves the search space.
            </p>
          </div>

          <button
            type="button"
            onClick={onStart}
            disabled={isStarting}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-[#4A1028] shadow-sm transition hover:bg-[#FDF8FA] focus:outline-none focus:ring-2 focus:ring-[#C58A9F] focus:ring-offset-2 focus:ring-offset-[#4A1028] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isStarting ? "Starting..." : "Start Learning"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </main>
  );
}
