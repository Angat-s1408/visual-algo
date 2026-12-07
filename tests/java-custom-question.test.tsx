import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDeterministicCustomQuestion,
  JAVA_PRESETS,
} from "@/lib/challenge/java-analyzer";
import { FallbackTutorProvider } from "@/lib/tutor/providers/fallback-tutor";
import { InMemorySessionStore } from "@/lib/tutor/session-store";
import { TutorService } from "@/lib/tutor/tutor-service";
import { createNewSessionState } from "@/lib/tutor/state-machine";
import { LumenWorkspace } from "@/components/LumenWorkspace";

describe("Custom Java Question Analyzer & Service", () => {
  it("traces Java Binary Search, Array Max, and Two-Pointer snippets into animated steps", () => {
    const bs = buildDeterministicCustomQuestion({
      code: JAVA_PRESETS[0].code,
      language: "java",
      question: JAVA_PRESETS[0].question,
    });
    expect(bs.steps.length).toBeGreaterThanOrEqual(4);
    expect(bs.finalOutput).toContain("Found at index 5");
    expect(bs.steps.at(-1)?.foundIndex).toBe(5);
    expect(bs.steps.at(-1)?.consoleOutput).toContain("Found at index 5");

    const maxSpec = buildDeterministicCustomQuestion({
      code: JAVA_PRESETS[1].code,
      language: "java",
      question: JAVA_PRESETS[1].question,
    });
    expect(maxSpec.finalOutput).toBe("Max = 42");
    expect(maxSpec.steps.some((s) => s.variables.max === 42)).toBe(true);

    const twoPtr = buildDeterministicCustomQuestion({
      code: JAVA_PRESETS[2].code,
      language: "java",
      question: JAVA_PRESETS[2].question,
    });
    expect(twoPtr.finalOutput).toContain("Pair:");
  });

  it("creates custom Java run via TutorService and unlocks full solution on Show Solution", async () => {
    const store = new InMemorySessionStore();
    const fallback = new FallbackTutorProvider();
    const service = new TutorService({
      sessionStore: store,
      primaryProvider: fallback,
      fallbackProvider: fallback,
    });

    const session = await service.createCustomRun({
      title: "Custom Java Max",
      code: JAVA_PRESETS[1].code,
      language: "java",
      question: JAVA_PRESETS[1].question,
    });

    expect(session.customQuestion?.title).toBe("Custom Java Max");

    const revealed = await service.processTurn({
      runId: session.runId,
      submissionId: "sub_custom_reveal",
      action: "show_solution",
      message: "Show Solution",
      inputChannel: "control",
    });

    expect(revealed.actionTaken).toBe("solution_reveal");
    expect(revealed.session.status).toBe("completed");
    expect(revealed.session.messages.at(-1)?.content).toContain("Max = 42");
  });
});

describe("Custom Java Question & Animated Execution UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("opens Custom Java modal -> starts custom session -> animates full answer on Show Solution", async () => {
    const spec = buildDeterministicCustomQuestion({
      title: JAVA_PRESETS[1].title,
      code: JAVA_PRESETS[1].code,
      language: "java",
      question: JAVA_PRESETS[1].question,
    });
    const customSession = createNewSessionState("run_java_1", 0, spec);
    const completedCustom = {
      ...customSession,
      turnCount: 1,
      status: "completed" as const,
      solutionRevealed: true,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ session: customSession }), { status: 201 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session: completedCustom,
            actionTaken: "solution_reveal",
          }),
          { status: 200 }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    render(<LumenWorkspace />);

    fireEvent.click(
      screen.getByRole("button", { name: /Java \/ Custom Question/i })
    );
    expect(
      screen.getByRole("dialog", { name: /Custom Java or Concept Question/i })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Java Array Maximum/i })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Visualize & Start/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Animated Code & Execution Explorer/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Animated Array & Pointers/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Solve or Show Solution to animate/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Show Solution/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Restart/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Jump to step 1/i })
      ).toBeInTheDocument();
    });
  });
});
