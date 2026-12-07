import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UNDERSTANDING_LABELS } from "@/lib/challenge/concept-card";
import { createNewSessionState } from "@/lib/tutor/state-machine";
import { LumenWorkspace } from "@/components/LumenWorkspace";

describe("LUMEN Workspace UI & Accessibility", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("renders Welcome screen -> starts run -> keeps fixed problem visible -> handles Show Solution & Start New Run", async () => {
    const initialSession = createNewSessionState("run_ui_1");
    const completedSession = {
      ...initialSession,
      turnCount: 1,
      status: "completed" as const,
      solutionRevealed: true,
      understandingLabel: UNDERSTANDING_LABELS.GETTING_STARTED,
      summary: {
        label: UNDERSTANDING_LABELS.GETTING_STARTED,
        whyAssigned:
          'Assigned "Getting Started" because the worked solution was required to complete this run.',
        demonstratedUnderstanding: "No complete trace demonstrated.",
        observedGap: "Needs midpoint and boundary update practice.",
        nextStepRecommendation:
          "Trace Binary Search on an absent target to practice low > high termination.",
        evidence: ["Worked solution requested."],
      },
      visualization: {
        low: 5,
        high: 5,
        mid: 5,
        eliminatedIndices: [0, 1, 2, 3, 4, 6, 7, 8],
        foundIndex: 5,
        verifiedStepCount: 3,
        stageLabel: "Worked solution revealed",
        solutionRevealed: true,
      },
    };
    const freshSession = createNewSessionState("run_ui_2");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ session: initialSession }), { status: 201 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session: completedSession,
            actionTaken: "solution_reveal",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ session: freshSession }), { status: 200 })
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LumenWorkspace
        initialProviders={{
          geminiConfigured: true,
          geminiModel: "gemini-4-hydrogen",
        }}
      />
    );

    expect(
      screen.getByText(/Learn by Understanding\./i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Today's Challenge/i)).toBeInTheDocument();
    expect(screen.queryByText(/gemini|ai tutor|fallback mode/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Start Learning/i }));

    await waitFor(() => {
      expect(screen.getByTestId("turn-counter")).toHaveTextContent("Turn 0 / 5");
    });

    expect(screen.getByText(/Search Range Explorer/i)).toBeInTheDocument();
    expect(screen.queryByText(/gemini|fallback mode/i)).toBeNull();

    // Fixed problem always visible
    expect(
      screen.getAllByText(/\[3, 8, 12, 17, 23, 31, 38, 42, 56\]/).length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Target: 31/)).toBeInTheDocument();

    // Click Show Solution
    fireEvent.click(screen.getByRole("button", { name: /Show Solution/i }));

    await waitFor(() => {
      expect(screen.getByTestId("understanding-label")).toHaveTextContent(
        UNDERSTANDING_LABELS.GETTING_STARTED
      );
      expect(screen.getByTestId("visualizer-step-controls")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^Step 1$/i })).toBeInTheDocument();
    });

    // Start New Run resets state cleanly
    const resetButtons = screen.getAllByRole("button", {
      name: /Start New Run/i,
    });
    fireEvent.click(resetButtons[0]);

    await waitFor(() => {
      expect(screen.getByTestId("turn-counter")).toHaveTextContent("Turn 0 / 5");
      expect(screen.queryByTestId("understanding-label")).not.toBeInTheDocument();
    });
  });

  it("preserves turn and shows clear alert when Gemini tutor request fails", async () => {
    const initialSession = createNewSessionState("run_ui_err");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ session: initialSession }), { status: 201 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: "Gemini API timed out. Your turn was not consumed.",
            turnConsumed: false,
          }),
          { status: 504 }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LumenWorkspace
        initialProviders={{
          geminiConfigured: true,
          geminiModel: "gemini-4-hydrogen",
        }}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Start Learning/i }));
    await waitFor(() =>
      expect(
        screen.getByLabelText(/Your Binary Search explanation/i)
      ).toBeInTheDocument()
    );

    const textarea = screen.getByLabelText(/Your Binary Search explanation/i);
    fireEvent.change(textarea, { target: { value: "low=0, high=8" } });
    fireEvent.click(screen.getByRole("button", { name: /Submit Response/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Your turn was not consumed/i
      );
    });
    expect(screen.getByTestId("turn-counter")).toHaveTextContent("Turn 0 / 5");
  });

  it("changes to the next question when the user gives the right answer", async () => {
    const initialSession = createNewSessionState("run_q1", 0);
    const solvedSession = {
      ...initialSession,
      turnCount: 1,
      status: "completed" as const,
      solutionRevealed: false,
      understandingLabel: UNDERSTANDING_LABELS.DEMONSTRATED,
      summary: {
        label: UNDERSTANDING_LABELS.DEMONSTRATED,
        whyAssigned:
          'Assigned "Demonstrated Understanding" because you gave a complete trace.',
        demonstratedUnderstanding: "Complete trace.",
        observedGap: "None.",
        nextStepRecommendation: "Try the next challenge.",
        evidence: ["Mid sequence 4, 6, 5."],
      },
    };
    const nextQuestionSession = createNewSessionState("run_q2", 1);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ session: initialSession }), { status: 201 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session: solvedSession,
            actionTaken: "completed_correct",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ session: nextQuestionSession }), {
          status: 200,
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LumenWorkspace
        initialProviders={{
          geminiConfigured: true,
          geminiModel: "gemini-3.5-flash-lite",
        }}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Start Learning/i }));
    await waitFor(() => expect(screen.getByText(/Target: 31/)).toBeInTheDocument());

    const textarea = screen.getByLabelText(/Your Binary Search explanation/i);
    fireEvent.change(textarea, {
      target: {
        value:
          "low=0, high=8, mid 4=23, low=5, mid 6=38, high=5, mid 5=31, index 5, 3 inspected.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Response/i }));

    await waitFor(() => {
      expect(screen.getByTestId("next-question-banner")).toBeInTheDocument();
    });

    // Remains on the solved question until the user clicks Next Question
    expect(screen.getByText(/Target: 31/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const nextButtons = screen.getAllByRole("button", {
      name: /^Next Question$/i,
    });
    fireEvent.click(nextButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/Target: 15/)).toBeInTheDocument();
      expect(
        screen.getAllByText(/\[4, 9, 15, 22, 28, 35, 44, 51, 63\]/).length
      ).toBeGreaterThanOrEqual(1);
    });
  });

  it("checks off question checklist items as the learner gets parts right", async () => {
    const initialSession = createNewSessionState("run_chk_1", 0);
    const partialSession = {
      ...initialSession,
      turnCount: 1,
      hintCount: 1,
      checklist: {
        hasInitialBounds: true,
        hasMidSequence: true,
        hasBoundaryUpdates: false,
        hasFinalOutcome: false,
        hasInspectedCount: false,
      },
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ session: initialSession }), { status: 201 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session: partialSession,
            actionTaken: "hint_1",
          }),
          { status: 200 }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LumenWorkspace
        initialProviders={{
          geminiConfigured: true,
          geminiModel: "gemini-3.5-flash-lite",
        }}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Start Learning/i }));

    await waitFor(() => {
      expect(screen.getByTestId("checklist-progress")).toHaveTextContent("0 / 5");
    });

    const initialBoxes = screen.getAllByRole("checkbox");
    expect(initialBoxes).toHaveLength(5);
    expect(initialBoxes.every((b) => b.getAttribute("aria-checked") === "false")).toBe(
      true
    );

    const textarea = screen.getByLabelText(/Your Binary Search explanation/i);
    fireEvent.change(textarea, {
      target: { value: "low=0, high=8, mid 4=23" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Response/i }));

    await waitFor(() => {
      expect(screen.getByTestId("checklist-progress")).toHaveTextContent("2 / 5");
    });

    const updatedBoxes = screen.getAllByRole("checkbox");
    expect(updatedBoxes[0]).toHaveAttribute("aria-checked", "true");
    expect(updatedBoxes[1]).toHaveAttribute("aria-checked", "true");
    expect(updatedBoxes[2]).toHaveAttribute("aria-checked", "false");
  });
});
