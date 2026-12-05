"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageSquare,
  PlayCircle,
  RotateCcw,
  Send,
} from "lucide-react";
import { CHALLENGE_LIMITS } from "@/lib/challenge/concept-card";
import type {
  ConversationMessage,
  TutorSessionState,
} from "@/lib/tutor/schemas";
import { ArrayVisualizer } from "@/components/ArrayVisualizer";
import { ConceptCardPanel } from "@/components/ConceptCardPanel";
import { LumenLogo } from "@/components/LumenLogo";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { UnderstandingSummaryCard } from "@/components/UnderstandingSummaryCard";
import { WelcomeScreen } from "@/components/WelcomeScreen";

interface ProviderStatus {
  geminiConfigured: boolean;
  geminiModel: string;
}

interface LumenWorkspaceProps {
  initialProviders?: ProviderStatus;
}

function makeSubmissionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `sub_${crypto.randomUUID()}`;
  }
  return `sub_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function actionLabel(msg: ConversationMessage): string | null {
  switch (msg.actionTaken) {
    case "clarification":
      return "Neutral Clarification";
    case "hint_1":
      return "Hint 1 of 2";
    case "hint_2":
      return "Hint 2 of 2";
    case "nudge_no_hint":
      return "Guidance (Hint Limit Reached)";
    case "redirect":
      return "Redirect";
    case "solution_reveal":
      return "Worked Solution";
    case "completed_correct":
      return "Verified Complete";
    default:
      return null;
  }
}

export function LumenWorkspace(_props: LumenWorkspaceProps) {
  const [session, setSession] = useState<TutorSessionState | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [autoAdvanceCountdown, setAutoAdvanceCountdown] = useState<
    number | null
  >(null);

  const pendingSubmissionIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages.length, session?.status]);

  // Automatically change to the next question shortly after a correct answer
  useEffect(() => {
    if (autoAdvanceCountdown === null) return;
    if (autoAdvanceCountdown <= 0) {
      setAutoAdvanceCountdown(null);
      void handleStartNewRun(true);
      return;
    }
    const timer = setTimeout(() => {
      setAutoAdvanceCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAdvanceCountdown]);

  async function startSession() {
    setIsStarting(true);
    setErrorBanner(null);
    setAutoAdvanceCountdown(null);
    try {
      const res = await fetch("/api/session", { method: "POST" });
      const data = (await res.json()) as {
        session?: TutorSessionState;
        error?: string;
      };
      if (!res.ok || !data.session) {
        setErrorBanner(data.error || "Could not start a new learning run.");
        return;
      }
      setSession(data.session);
    } catch {
      setErrorBanner("Network error while creating session. Please retry.");
    } finally {
      setIsStarting(false);
    }
  }

  async function handleStartNewRun(nextProblem = false) {
    setAutoAdvanceCountdown(null);
    setIsResetting(true);
    setErrorBanner(null);
    pendingSubmissionIdRef.current = null;

    try {
      const res = await fetch("/api/session/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          previousRunId: session?.runId,
          nextProblem,
        }),
      });
      const data = (await res.json()) as {
        session?: TutorSessionState;
        error?: string;
      };
      if (!res.ok || !data.session) {
        setErrorBanner(data.error || "Failed to reset the run.");
        return;
      }
      setSession(data.session);
      setInputValue("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    } catch {
      setErrorBanner("Network error while resetting run.");
    } finally {
      setIsResetting(false);
    }
  }

  async function submitTurn(args: {
    action: "submit_response" | "show_solution";
    message: string;
    inputChannel: "text" | "control";
  }) {
    if (!session || session.status !== "active" || isSubmitting) return;

    setErrorBanner(null);
    setIsSubmitting(true);

    const submissionId =
      pendingSubmissionIdRef.current ?? makeSubmissionId();
    pendingSubmissionIdRef.current = submissionId;

    try {
      const res = await fetch("/api/tutor/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          runId: session.runId,
          submissionId,
          action: args.action,
          message: args.message,
          inputChannel: args.inputChannel,
        }),
      });

      const data = (await res.json()) as {
        session?: TutorSessionState;
        actionTaken?: string;
        fallbackReason?: string | null;
        error?: string;
        turnConsumed?: boolean;
      };

      if (!res.ok || !data.session) {
        setErrorBanner(
          data.error ||
            "Could not process your response. Your turn was not consumed."
        );
        return;
      }

      pendingSubmissionIdRef.current = null;
      setSession(data.session);
      if (data.actionTaken === "completed_correct") {
        setAutoAdvanceCountdown(3);
      }
      if (args.inputChannel === "text") {
        setInputValue("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
      }
    } catch {
      setErrorBanner(
        "Network error reaching the learning service. Your turn was not consumed—please retry."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitTurn({
      action: "submit_response",
      message: inputValue,
      inputChannel: "text",
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submitTurn({
        action: "submit_response",
        message: inputValue,
        inputChannel: "text",
      });
    }
  }

  if (!session) {
    return (
      <WelcomeScreen
        onStart={() => void startSession()}
        isStarting={isStarting}
      />
    );
  }

  const isCompleted = session.status === "completed";
  const isSolved = isCompleted && !session.solutionRevealed;
  const maxHints = session.clarificationUsed
    ? CHALLENGE_LIMITS.maxHintsAfterClarification
    : CHALLENGE_LIMITS.maxHints;

  return (
    <div className="min-h-screen text-[#202124]">
      {/* Top Frosted Glass Workspace Header */}
      <header className="sticky top-0 z-20 border-b border-[#EAEAEA]/80 bg-white/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <LumenLogo size="sm" />

          {/* Live State Counters & Reset */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              data-testid="turn-counter"
              className="glass-card inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-[#202124]"
            >
              <PlayCircle className="h-3.5 w-3.5 text-[#4A1028]" aria-hidden="true" />
              Turn {session.turnCount} / {CHALLENGE_LIMITS.maxTurns}
            </span>
            <span
              data-testid="hint-counter"
              className="glass-card inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-[#202124]"
            >
              <Lightbulb className="h-3.5 w-3.5 text-[#641B38]" aria-hidden="true" />
              Hints {session.hintCount} / {maxHints}
            </span>
            {session.clarificationUsed && (
              <span
                data-testid="clarification-counter"
                className="glass-card inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-[#747474]"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#C58A9F]" aria-hidden="true" />
                Clarification Used
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleStartNewRun(isSolved)}
              disabled={isResetting || isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAEAEA] bg-white/90 px-3.5 py-1.5 font-semibold text-[#202124] shadow-2xs transition hover:border-[#4A1028] hover:text-[#4A1028] focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Start New Run
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace: Full-Width Hero Visualization + Two-Column Guided Session */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Prominent Full-Width Array Visualization Showcase */}
        <ArrayVisualizer
          visualization={session.visualization}
          arrayValues={session.problem?.array}
          targetValue={session.problem?.target}
        />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Section: Practice Problem + Checklist + Rules */}
          <div className="flex flex-col gap-5 lg:col-span-5">
            <ConceptCardPanel
              problem={session.problem}
              checklist={session.checklist}
            />
          </div>

          {/* Right Section: Guided Conversation + Input + Summary */}
          <div className="flex flex-col gap-5 lg:col-span-7">
            {isSolved && autoAdvanceCountdown !== null && (
              <div
                role="status"
                data-testid="next-question-banner"
                className="glass-maroon flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs text-white"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 text-[#C58A9F]" aria-hidden="true" />
                  Correct! Loading next question in {autoAdvanceCountdown}s...
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoAdvanceCountdown(null)}
                    className="rounded-lg border border-white/25 px-2.5 py-1 text-white/90 transition hover:bg-white/10"
                  >
                    Stay on Summary
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleStartNewRun(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1 font-semibold text-[#4A1028] transition hover:bg-[#FDF8FA]"
                  >
                    Next Question Now
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Conversation Panel */}
            <section
              aria-label="Guided Session"
              className="glass-card flex flex-col rounded-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#EAEAEA]/80 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <MessageSquare
                    className="h-4 w-4 text-[#4A1028]"
                    aria-hidden="true"
                  />
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#202124]">
                    Guided Session
                  </h2>
                </div>

                <span
                  className={`rounded-full px-3 py-0.5 text-[11px] font-semibold ${
                    isCompleted
                      ? "bg-[#4A1028] text-white"
                      : "border border-[#C58A9F] bg-[#FDF8FA]/90 text-[#4A1028]"
                  }`}
                >
                  {isCompleted ? "Run Completed" : "Active Run"}
                </span>
              </div>

              <div
                aria-live="polite"
                className="max-h-[500px] space-y-4 overflow-y-auto p-5"
              >
                {session.messages.map((msg) => {
                  const isTutor = msg.role === "tutor";
                  const tag = actionLabel(msg);

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isTutor ? "items-start" : "items-end"
                      }`}
                    >
                      <div
                        className={`max-w-[92%] rounded-2xl px-4 py-3.5 sm:max-w-[85%] ${
                          isTutor
                            ? "border border-[#EAEAEA]/90 bg-white/80 text-[#202124] shadow-2xs backdrop-blur-sm"
                            : "glass-maroon text-white"
                        }`}
                      >
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`font-semibold ${
                              isTutor ? "text-[#4A1028]" : "text-[#F2D5DF]"
                            }`}
                          >
                            {isTutor ? "LUMEN Guide" : "You"}
                            {msg.turnNumber > 0 ? ` · Turn ${msg.turnNumber}` : ""}
                          </span>

                          {tag && (
                            <span className="rounded-full border border-[#C58A9F]/50 bg-[#FDF8FA] px-2 py-0.5 text-[10px] font-semibold text-[#4A1028]">
                              {tag}
                            </span>
                          )}
                        </div>

                        <MarkdownRenderer content={msg.content} inverted={!isTutor} />
                      </div>
                    </div>
                  );
                })}

                {isSubmitting && (
                  <div className="flex items-start">
                    <div className="inline-flex items-center gap-2.5 rounded-2xl border border-[#EAEAEA] bg-white/85 px-4 py-3 text-xs text-[#747474] backdrop-blur-sm">
                      <Loader2
                        className="h-4 w-4 animate-spin text-[#4A1028]"
                        aria-hidden="true"
                      />
                      <span>Reviewing your reasoning...</span>
                    </div>
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>

              {errorBanner && (
                <div
                  role="alert"
                  className="mx-5 mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#4A1028] bg-[#FDF8FA]/90 px-3.5 py-2.5 text-xs text-[#4A1028] backdrop-blur-sm"
                >
                  <span>{errorBanner}</span>
                  <button
                    type="button"
                    onClick={() => setErrorBanner(null)}
                    className="rounded px-2 py-0.5 font-semibold text-[#4A1028] hover:bg-[#F5E9EE]"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Learner Answer Input & Controls */}
              <div className="border-t border-[#EAEAEA]/80 p-4 sm:p-5">
                {isCompleted ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAEAEA]/80 bg-white/70 px-4 py-3 text-xs text-[#747474] backdrop-blur-sm">
                    <span>
                      {isSolved
                        ? "Great work! Advance to the next question or review your Understanding Summary below."
                        : "This run is complete. Review your Understanding Summary below or start a fresh run."}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {isSolved && (
                        <button
                          type="button"
                          onClick={() => void handleStartNewRun(true)}
                          disabled={isResetting}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#4A1028] px-4 py-2 font-semibold text-white transition hover:bg-[#641B38]"
                        >
                          Next Question
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleStartNewRun(isSolved)}
                        disabled={isResetting}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold transition ${
                          isSolved
                            ? "border border-[#EAEAEA] bg-white text-[#202124] hover:border-[#4A1028]"
                            : "bg-[#4A1028] text-white hover:bg-[#641B38]"
                        }`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Start New Run
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleFormSubmit} className="space-y-3">
                    <label htmlFor="learner-response-input" className="sr-only">
                      Your Binary Search explanation
                    </label>
                    <textarea
                      ref={textareaRef}
                      id="learner-response-input"
                      rows={3}
                      value={inputValue}
                      onChange={(e) => {
                        setInputValue(e.target.value);
                        e.target.style.height = "auto";
                        e.target.style.height = `${Math.min(
                          e.target.scrollHeight,
                          200
                        )}px`;
                      }}
                      onKeyDown={handleKeyDown}
                      disabled={isSubmitting || isCompleted}
                      placeholder="Explain your Binary Search trace..."
                      className="w-full resize-none rounded-xl border border-[#EAEAEA] bg-white/85 px-4 py-3 text-sm text-[#202124] placeholder:text-[#747474] backdrop-blur-sm focus:border-[#4A1028] focus:outline-none focus:ring-1 focus:ring-[#4A1028] disabled:opacity-50"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          void submitTurn({
                            action: "show_solution",
                            message: "Show Solution",
                            inputChannel: "control",
                          })
                        }
                        disabled={isSubmitting || isCompleted}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAEAEA] bg-white/90 px-3.5 py-2 text-xs font-medium text-[#202124] transition hover:border-[#4A1028] hover:text-[#4A1028] focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-50"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#641B38]" aria-hidden="true" />
                        Show Solution
                      </button>

                      <button
                        type="submit"
                        disabled={isSubmitting || isCompleted}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#4A1028] px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#641B38] focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-50"
                      >
                        {isSubmitting ? "Submitting..." : "Submit Response"}
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </section>

            {isCompleted && session.summary && (
              <UnderstandingSummaryCard
                summary={session.summary}
                onStartNewRun={() => void handleStartNewRun(isSolved)}
                onNextQuestion={
                  isSolved ? () => void handleStartNewRun(true) : undefined
                }
                solved={isSolved}
                isResetting={isResetting}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
