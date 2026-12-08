"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Eye,
  HelpCircle,
  Lightbulb,
  MessageSquare,
  PlayCircle,
  RotateCcw,
  Send,
} from "lucide-react";
import { CHALLENGE_LIMITS } from "@/lib/challenge/concept-card";
import type {
  ConversationMessage,
  CustomQuestionInput,
  TutorSessionState,
} from "@/lib/tutor/schemas";
import { ArrayVisualizer } from "@/components/ArrayVisualizer";
import { ConceptCardPanel } from "@/components/ConceptCardPanel";
import { CustomQuestionModal } from "@/components/CustomQuestionModal";
import { JavaExecutionVisualizer } from "@/components/JavaExecutionVisualizer";
import { LumenLogo } from "@/components/LumenLogo";
import { LusionAmbientCanvas } from "@/components/LusionAmbientCanvas";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { UnderstandingSummaryCard } from "@/components/UnderstandingSummaryCard";
import { VisualTraceDiagram } from "@/components/VisualTraceDiagram";
import { WelcomeScreen } from "@/components/WelcomeScreen";
import { updateSpotlightVars, resetCardMotionVars } from "@/lib/ui/spotlight";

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

function actionLabel(msg: ConversationMessage, maxHints: number): string | null {
  switch (msg.actionTaken) {
    case "clarification":
      return "Neutral Clarification";
    case "hint_1":
      return `Hint 1 of ${maxHints}`;
    case "hint_2":
      return `Hint 2 of ${maxHints}`;
    case "hint_3":
      return `Hint 3 of ${maxHints}`;
    case "hint_4":
      return `Hint 4 of ${maxHints}`;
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
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  const pendingSubmissionIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages.length, session?.status]);

  async function startSession(customQuestion?: CustomQuestionInput) {
    setIsStarting(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: customQuestion
          ? { "Content-Type": "application/json" }
          : undefined,
        body: customQuestion
          ? JSON.stringify({ customQuestion })
          : undefined,
      });
      const data = (await res.json()) as {
        session?: TutorSessionState;
        error?: string;
      };
      if (!res.ok || !data.session) {
        setErrorBanner(data.error || "Could not start a new learning run.");
        return;
      }
      setIsCustomModalOpen(false);
      setSession(data.session);
    } catch {
      setErrorBanner("Network error while creating session. Please retry.");
    } finally {
      setIsStarting(false);
    }
  }

  async function handleStartNewRun(
    nextProblem = false,
    customQuestion?: CustomQuestionInput
  ) {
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
          ...(customQuestion ? { customQuestion } : {}),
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
      setIsCustomModalOpen(false);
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
      <>
        <WelcomeScreen
          onStart={() => void startSession()}
          onOpenCustom={() => setIsCustomModalOpen(true)}
          isStarting={isStarting}
        />
        <CustomQuestionModal
          isOpen={isCustomModalOpen}
          isSubmitting={isStarting}
          onClose={() => setIsCustomModalOpen(false)}
          onSubmit={(customInput) => void startSession(customInput)}
        />
      </>
    );
  }

  const isCompleted = session.status === "completed";
  const isSolved = isCompleted && !session.solutionRevealed;
  const maxHints = session.clarificationUsed
    ? CHALLENGE_LIMITS.maxHintsAfterClarification
    : CHALLENGE_LIMITS.maxHints;

  return (
    <div className="relative min-h-screen text-[#202124]">
      <LusionAmbientCanvas subtle />

      {/* Top Frosted Glass Studio Header */}
      <header className="sticky top-0 z-20 border-b border-[#EAEAEA]/80 bg-white/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <LumenLogo size="sm" />
            <span className="hidden rounded-full border border-[#EAEAEA] bg-white/80 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#747474] sm:inline-flex">
              {session.customQuestion
                ? "Java Studio"
                : `Challenge ${session.problemIndex + 1} / 5`}
            </span>
          </div>

          {/* Live State Counters & Reset */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              data-testid="turn-counter"
              className="glass-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[#202124]"
            >
              <PlayCircle className="h-3.5 w-3.5 text-[#4A1028]" aria-hidden="true" />
              Turn {session.turnCount} / {CHALLENGE_LIMITS.maxTurns}
            </span>
            <span
              data-testid="hint-counter"
              className="glass-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[#202124]"
            >
              <Lightbulb className="h-3.5 w-3.5 text-[#641B38]" aria-hidden="true" />
              Hints {session.hintCount} / {maxHints}
            </span>
            {session.clarificationUsed && (
              <span
                data-testid="clarification-counter"
                className="glass-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[#747474]"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#C58A9F]" aria-hidden="true" />
                Clarification Used
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsCustomModalOpen(true)}
              disabled={isResetting || isSubmitting}
              className="lusion-pill inline-flex items-center gap-1.5 rounded-full border border-[#C58A9F]/60 bg-[#FDF8FA]/90 px-4 py-1.5 font-semibold text-[#4A1028] shadow-2xs hover:bg-[#4A1028] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-50"
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              Java / Custom
            </button>
            <button
              type="button"
              onClick={() => void handleStartNewRun(false)}
              disabled={isResetting || isSubmitting}
              className="lusion-pill inline-flex items-center gap-1.5 rounded-full border border-[#EAEAEA] bg-white/90 px-4 py-1.5 font-semibold text-[#202124] shadow-2xs hover:border-[#4A1028] hover:text-[#4A1028] focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Start New Run
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace: Full-Width Hero Visualization + Two-Column Guided Session */}
      <main className="relative z-10 mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Prominent Full-Width Array or Animated Java Execution Showcase */}
        {session.customQuestion ? (
          <JavaExecutionVisualizer
            customQuestion={session.customQuestion}
            unlocked={isCompleted}
          />
        ) : (
          <ArrayVisualizer
            visualization={session.visualization}
            arrayValues={session.problem?.array}
            targetValue={session.problem?.target}
            problem={session.problem}
          />
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Section: Practice Problem + Checklist + Rules */}
          <div className="flex flex-col gap-5 lg:col-span-5">
            <ConceptCardPanel
              problem={session.problem}
              checklist={session.checklist}
              customQuestion={session.customQuestion}
            />
          </div>

          {/* Right Section: Guided Conversation + Input + Summary */}
          <div className="flex flex-col gap-5 lg:col-span-7">
            {isSolved && !session.customQuestion && (
              <div
                role="status"
                data-testid="next-question-banner"
                className="glass-maroon lusion-bubble-in flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs text-white"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 text-[#C58A9F]" aria-hidden="true" />
                  Correct! Click Next Question whenever you are ready to continue.
                </span>
                <button
                  type="button"
                  onClick={() => void handleStartNewRun(true)}
                  disabled={isResetting}
                  className="lusion-pill inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 font-semibold text-[#4A1028] transition hover:bg-[#FDF8FA] disabled:opacity-60"
                >
                  Next Question
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Conversation Panel */}
            <section
              aria-label="Guided Session"
              onPointerMove={(e) => updateSpotlightVars(e, 1.6)}
              onPointerLeave={resetCardMotionVars}
              className="glass-card lusion-card lusion-spotlight lusion-enter-delay-1 flex flex-col rounded-[24px]"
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
                  const tag = actionLabel(msg, maxHints);

                  return (
                    <div
                      key={msg.id}
                      className={`lusion-bubble-in flex flex-col ${
                        isTutor ? "items-start" : "items-end"
                      }`}
                    >
                      <div
                        className={`max-w-[92%] rounded-2xl px-4 py-3.5 transition-transform duration-300 hover:-translate-y-0.5 sm:max-w-[88%] ${
                          isTutor
                            ? "border border-[#EAEAEA]/90 bg-white/85 text-[#202124] shadow-2xs backdrop-blur-sm"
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

                        {!session.customQuestion &&
                          isTutor &&
                          (msg.actionTaken === "solution_reveal" ||
                            msg.actionTaken === "completed_correct") && (
                            <VisualTraceDiagram
                              mode="solution"
                              problem={session.problem}
                              compact
                            />
                          )}
                        {!session.customQuestion &&
                          isTutor &&
                          (msg.actionTaken === "hint_1" ||
                            msg.actionTaken === "hint_2" ||
                            msg.actionTaken === "hint_3" ||
                            msg.actionTaken === "hint_4" ||
                            msg.actionTaken === "clarification") && (
                            <VisualTraceDiagram
                              mode="progress"
                              problem={session.problem}
                              visualization={session.visualization}
                            />
                          )}
                      </div>
                    </div>
                  );
                })}

                {isSubmitting && (
                  <div className="lusion-bubble-in flex items-start">
                    <div className="inline-flex items-center gap-2.5 rounded-2xl border border-[#EAEAEA] bg-white/90 px-4 py-3 text-xs text-[#747474] shadow-2xs backdrop-blur-sm">
                      <span className="flex items-center gap-1" aria-hidden="true">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#4A1028] [animation-delay:-0.25s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#641B38] [animation-delay:-0.12s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#C58A9F]" />
                      </span>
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
                        onClick={() => void handleStartNewRun(false)}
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
                        className="lusion-pill inline-flex items-center gap-1.5 rounded-full border border-[#EAEAEA] bg-white/90 px-4 py-2 text-xs font-medium text-[#202124] hover:border-[#4A1028] hover:text-[#4A1028] focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-50"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#641B38]" aria-hidden="true" />
                        Show Solution
                      </button>

                      <button
                        type="submit"
                        disabled={isSubmitting || isCompleted}
                        className="lusion-pill inline-flex items-center gap-2 rounded-full bg-[#4A1028] px-6 py-2.5 text-xs font-semibold text-white shadow-[0_8px_22px_rgba(74,16,40,0.2)] hover:bg-[#641B38] focus:outline-none focus:ring-2 focus:ring-[#C58A9F] disabled:opacity-50"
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
                onStartNewRun={() => void handleStartNewRun(false)}
                onNextQuestion={
                  isSolved && !session.customQuestion
                    ? () => void handleStartNewRun(true)
                    : undefined
                }
                solved={isSolved}
                isResetting={isResetting}
              />
            )}
          </div>
        </div>
      </main>

      <CustomQuestionModal
        isOpen={isCustomModalOpen}
        isSubmitting={isResetting}
        onClose={() => setIsCustomModalOpen(false)}
        onSubmit={(customInput) => void handleStartNewRun(false, customInput)}
      />
    </div>
  );
}
