import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { GET as getHealth } from "@/app/api/health/route";
import { POST as createSessionRoute } from "@/app/api/session/route";
import { POST as resetSessionRoute } from "@/app/api/session/reset/route";
import { POST as submitTurnRoute } from "@/app/api/tutor/turn/route";
import { UNDERSTANDING_LABELS } from "@/lib/challenge/concept-card";
import { InMemorySessionStore } from "@/lib/tutor/session-store";
import { TutorService } from "@/lib/tutor/tutor-service";
import type { AIProvider } from "@/lib/tutor/providers/types";
import { ProviderError } from "@/lib/tutor/providers/types";

describe("TutorService & Fallback Reasoning Assessment", () => {
  it("evaluates all 3 supplied sample answers and equivalent wording accurately", async () => {
    const store = new InMemorySessionStore();
    const service = new TutorService({ sessionStore: store });

    // Sample 1: Fully correct -> Demonstrated Understanding
    const s1 = service.createRun();
    const r1 = await service.processTurn({
      runId: s1.runId,
      submissionId: "sub_sample_1",
      action: "submit_response",
      message:
        "low = 0, high = 8. Iteration 1: mid = 4, array[4] = 23, 31 is greater, so low = 5. Iteration 2: mid = 6, array[6] = 38, 31 is smaller, so high = 5. Iteration 3: mid = 5, array[5] = 31, found at index 5. Three middle elements inspected.",
      inputChannel: "text",
    });
    expect(r1.session.status).toBe("completed");
    expect(r1.session.understandingLabel).toBe(
      UNDERSTANDING_LABELS.DEMONSTRATED
    );

    // Equivalent phrasing
    const sEq = service.createRun();
    const rEq = await service.processTurn({
      runId: sEq.runId,
      submissionId: "sub_eq_1",
      action: "submit_response",
      message:
        "Start range 0 to 8. First check index 4 (23). Since 31 > 23, low becomes 5. Next check index 6 (38), so high becomes 5. Finally mid is 5 (31). Found at index 5 after 3 checks.",
      inputChannel: "text",
    });
    expect(rEq.session.status).toBe("completed");
    expect(rEq.session.understandingLabel).toBe(
      UNDERSTANDING_LABELS.DEMONSTRATED
    );

    // Sample 2: Partially correct -> treated as incomplete, receives Hint 1
    const s2 = service.createRun();
    const r2 = await service.processTurn({
      runId: s2.runId,
      submissionId: "sub_sample_2",
      action: "submit_response",
      message:
        "The first mid is 4 and the value is 23. Since 31 is bigger I go right. It ends at index 5.",
      inputChannel: "text",
    });
    expect(r2.actionTaken).toBe("hint_1");
    expect(r2.session.status).toBe("active");
    expect(r2.session.hintCount).toBe(1);
    expect(r2.session.visualization.foundIndex).toBeNull();

    // Sample 3: Incorrect linear scan -> Hint 1 guides toward first midpoint
    const s3 = service.createRun();
    const r3 = await service.processTurn({
      runId: s3.runId,
      submissionId: "sub_sample_3",
      action: "submit_response",
      message:
        "Binary Search checks 3, 8, 12, 17, 23 and 31 one by one, so 6 elements are inspected.",
      inputChannel: "text",
    });
    expect(r3.actionTaken).toBe("hint_1");
    expect(r3.session.status).toBe("active");
    expect(r3.session.messages.at(-1)?.content).toContain("mid = floor");
  });

  it("preserves exact session state (zero turns/hints consumed) when Gemini fails and fallback is disabled", async () => {
    const store = new InMemorySessionStore();
    const failingProvider: AIProvider = {
      name: "gemini",
      isConfigured: () => true,
      assessAndRespond: vi
        .fn()
        .mockRejectedValue(
          new ProviderError("Upstream outage", "UPSTREAM_ERROR", {
            status: 503,
            retryable: true,
          })
        ),
    };

    const service = new TutorService({
      sessionStore: store,
      primaryProvider: failingProvider,
      allowFallbackOnProviderFailure: false,
    });

    const s = service.createRun();
    await expect(
      service.processTurn({
        runId: s.runId,
        submissionId: "sub_fail_1",
        action: "submit_response",
        message: "low=0, high=8, mid=4",
        inputChannel: "text",
      })
    ).rejects.toThrow("Upstream outage");

    const preserved = service.getRun(s.runId);
    expect(preserved?.turnCount).toBe(0);
    expect(preserved?.hintCount).toBe(0);
    expect(preserved?.status).toBe("active");
    expect(preserved?.messages).toHaveLength(1);
  });

  it("deduplicates repeated submissionId and serializes concurrent turns safely", async () => {
    const store = new InMemorySessionStore();
    let callCounter = 0;
    const slowProvider: AIProvider = {
      name: "gemini",
      isConfigured: () => true,
      assessAndRespond: async () => {
        callCounter += 1;
        await new Promise((r) => setTimeout(r, 25));
        return {
          providerMode: "gemini",
          providerModel: "gemini-4-hydrogen",
          assessment: {
            responseClassification: "incorrect",
            correctnessAssessment: {
              isFullyCorrect: false,
              hasInitialBounds: false,
              hasMidSequence465: false,
              hasBoundaryUpdates: false,
              hasFinalIndex5: false,
              hasInspectedCount3: false,
            },
            reasoningEvidence: [],
            correctReasoning: [],
            incorrectReasoning: [],
            misconception: "Incomplete",
            missingKnowledge: ["Everything"],
            conceptualUnderstanding: "emerging",
            proceduralUnderstanding: "emerging",
            learnerStrengths: [],
            recommendedTeachingStrategy: "step_by_step_guidance",
            explanationMode: "step_by_step",
            nextSocraticQuestion: "What is mid?",
            tutorMessage: "Compute mid from low=0 and high=8.",
            hintRecommendation: "hint_1",
            solutionRecommendation: false,
            verifiedProgress: {
              verifiedInitialBounds: false,
              verifiedMid1: false,
              verifiedUpdate1: false,
              verifiedMid2: false,
              verifiedUpdate2: false,
              verifiedMid3: false,
              verifiedFound: false,
            },
            summaryDraft: null,
            assessmentConfidence: 0.8,
            groundingStatus: "grounded",
          },
        };
      },
    };

    const service = new TutorService({
      sessionStore: store,
      primaryProvider: slowProvider,
    });
    const s = service.createRun();

    const [a, b] = await Promise.all([
      service.processTurn({
        runId: s.runId,
        submissionId: "same_sub_id",
        action: "submit_response",
        message: "mid is 3?",
        inputChannel: "text",
      }),
      service.processTurn({
        runId: s.runId,
        submissionId: "same_sub_id",
        action: "submit_response",
        message: "mid is 3?",
        inputChannel: "text",
      }),
    ]);

    expect(callCounter).toBe(1);
    expect(a.session.turnCount).toBe(1);
    expect(b.session.turnCount).toBe(1);
    expect(b.deduplicated).toBe(true);
  });

  it("handles off-topic input cleanly without leaking secrets or giving hints", async () => {
    const store = new InMemorySessionStore();
    const service = new TutorService({ sessionStore: store });
    const s = service.createRun();

    const res = await service.processTurn({
      runId: s.runId,
      submissionId: "off_topic_1",
      action: "submit_response",
      message: "What is the weather in Tokyo?",
      inputChannel: "text",
    });

    expect(res.actionTaken).toBe("redirect");
    expect(res.session.turnCount).toBe(1);
    expect(res.session.hintCount).toBe(0);
    expect(res.session.solutionRevealed).toBe(false);
  });

  it("advances to a new question when the previous run was solved accurately", async () => {
    const store = new InMemorySessionStore();
    const service = new TutorService({ sessionStore: store });

    const s1 = service.createRun();
    expect(s1.problemIndex).toBe(0);
    expect(s1.problem.target).toBe(31);

    const solved = await service.processTurn({
      runId: s1.runId,
      submissionId: "sub_solve_1",
      action: "submit_response",
      message:
        "low = 0, high = 8. Iteration 1: mid = 4, array[4] = 23, 31 > 23 so low = 5. Iteration 2: mid = 6, array[6] = 38, 31 < 38 so high = 5. Iteration 3: mid = 5, array[5] = 31, found at index 5. 3 middle elements inspected.",
      inputChannel: "text",
    });
    expect(solved.actionTaken).toBe("completed_correct");

    const s2 = service.resetRun(s1.runId, { nextProblem: true });
    expect(s2.problemIndex).toBe(1);
    expect(s2.problem.target).toBe(15);
    expect(s2.problem.array).toEqual([4, 9, 15, 22, 28, 35, 44, 51, 63]);
    expect(s2.turnCount).toBe(0);

    // Solving Challenge 2 advances to Challenge 3
    const solved2 = await service.processTurn({
      runId: s2.runId,
      submissionId: "sub_solve_2",
      action: "submit_response",
      message:
        "low = 0, high = 8. mid 4 is 28, 15 < 28 so high = 3. mid 1 is 9, 15 > 9 so low = 2. mid 2 is 15, found at index 2. 3 middle elements inspected.",
      inputChannel: "text",
    });
    expect(solved2.actionTaken).toBe("completed_correct");
    const s3 = service.resetRun(s2.runId);
    expect(s3.problemIndex).toBe(2);
    expect(s3.problem.target).toBe(29);
  });
});

describe("Next.js API Routes & Secret Safety", () => {
  it("handles session creation, turn submission, reset, and never exposes GEMINI_API_KEY", async () => {
    process.env.GEMINI_API_KEY = "gemini-do-not-leak-999";

    const healthRes = await getHealth();
    const healthText = await healthRes.text();
    expect(healthRes.status).toBe(200);
    expect(healthText).not.toContain("gemini-do-not-leak-999");

    const createRes = await createSessionRoute(
      new NextRequest("http://localhost/api/session", { method: "POST" })
    );
    const created = (await createRes.json()) as { session: { runId: string } };
    expect(createRes.status).toBe(201);

    const turnReq = new NextRequest("http://localhost/api/tutor/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        runId: created.session.runId,
        submissionId: "api_sub_1",
        action: "show_solution",
        message: "Show Solution",
        inputChannel: "control",
      }),
    });
    const turnRes = await submitTurnRoute(turnReq);
    const turnBody = await turnRes.text();
    expect(turnRes.status).toBe(200);
    expect(turnBody).not.toContain("gemini-do-not-leak-999");
    expect(JSON.parse(turnBody).session.understandingLabel).toBe(
      UNDERSTANDING_LABELS.GETTING_STARTED
    );

    const extraReq = new NextRequest("http://localhost/api/tutor/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        runId: created.session.runId,
        submissionId: "api_sub_2",
        action: "submit_response",
        message: "Another try",
        inputChannel: "text",
      }),
    });
    const extraRes = await submitTurnRoute(extraReq);
    expect(extraRes.status).toBe(409);

    const resetReq = new NextRequest("http://localhost/api/session/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ previousRunId: created.session.runId }),
    });
    const resetRes = await resetSessionRoute(resetReq);
    const resetData = (await resetRes.json()) as {
      session: { runId: string; turnCount: number; status: string };
    };
    expect(resetRes.status).toBe(200);
    expect(resetData.session.runId).not.toBe(created.session.runId);
    expect(resetData.session.turnCount).toBe(0);
    expect(resetData.session.status).toBe("active");

    delete process.env.GEMINI_API_KEY;
  });

  it("handles malformed JSON cleanly on /api/tutor/turn", async () => {
    const badTurn = new NextRequest("http://localhost/api/tutor/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });
    expect((await submitTurnRoute(badTurn)).status).toBe(400);
  });
});
