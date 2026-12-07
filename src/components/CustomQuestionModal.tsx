"use client";

import React, { useState } from "react";
import { ArrowRight, Code2, X } from "lucide-react";
import { JAVA_PRESETS } from "@/lib/challenge/java-analyzer";
import type { CustomQuestionInput } from "@/lib/tutor/schemas";

interface CustomQuestionModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: CustomQuestionInput) => void;
}

export function CustomQuestionModal({
  isOpen,
  isSubmitting,
  onClose,
  onSubmit,
}: CustomQuestionModalProps) {
  const [title, setTitle] = useState(JAVA_PRESETS[0].title);
  const [code, setCode] = useState(JAVA_PRESETS[0].code);
  const [question, setQuestion] = useState(JAVA_PRESETS[0].question);

  if (!isOpen) return null;

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() && !question.trim()) return;
    onSubmit({
      title: title.trim() || "Custom Java Trace",
      code,
      language: code.trim() ? "java" : "concept",
      question,
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Custom Java or Concept Question"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#201319]/45 p-4 backdrop-blur-sm"
    >
      <div className="glass-card lusion-enter relative w-full max-w-2xl rounded-[28px] p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#EAEAEA]/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#4A1028] text-white">
              <Code2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[#202124]">
                Custom Java / Code Studio
              </h2>
              <p className="text-xs text-[#747474]">
                Paste Java code or ask a question to trace and animate the full answer.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom question dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EAEAEA] bg-white text-[#747474] hover:border-[#4A1028] hover:text-[#4A1028]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Preset Pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#747474]">
            Presets:
          </span>
          {JAVA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setTitle(preset.title);
                setCode(preset.code);
                setQuestion(preset.question);
              }}
              className="lusion-pill rounded-full border border-[#C58A9F]/55 bg-[#FDF8FA] px-3 py-1 text-xs font-medium text-[#4A1028] hover:bg-[#4A1028] hover:text-white"
            >
              {preset.title}
            </button>
          ))}
        </div>

        <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="custom-question-title"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#747474]"
            >
              Topic Title
            </label>
            <input
              id="custom-question-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Java Binary Search Trace"
              className="mt-1.5 w-full rounded-xl border border-[#EAEAEA] bg-white px-3.5 py-2 text-sm text-[#202124] focus:border-[#4A1028] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="custom-java-code"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#747474]"
            >
              Java Code Snippet
            </label>
            <textarea
              id="custom-java-code"
              rows={7}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Paste your Java code here..."
              className="mt-1.5 w-full rounded-xl border border-[#EAEAEA] bg-[#1F1218] p-3.5 font-mono text-xs leading-relaxed text-white placeholder:text-white/40 focus:border-[#C58A9F] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="custom-question-prompt"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#747474]"
            >
              Your Question
            </label>
            <input
              id="custom-question-prompt"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="What happens step by step and what is printed?"
              className="mt-1.5 w-full rounded-xl border border-[#EAEAEA] bg-white px-3.5 py-2 text-sm text-[#202124] focus:border-[#4A1028] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="lusion-pill rounded-full border border-[#EAEAEA] bg-white px-4 py-2 text-xs font-semibold text-[#202124] hover:border-[#4A1028]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || (!code.trim() && !question.trim())}
              className="lusion-pill inline-flex items-center gap-2 rounded-full bg-[#4A1028] px-6 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#641B38] disabled:opacity-50"
            >
              {isSubmitting ? "Preparing Trace..." : "Visualize & Start"}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
