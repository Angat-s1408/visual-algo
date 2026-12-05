import request from "supertest";
import { describe, expect, it } from "vitest";
import { UNDERSTANDING_LABELS } from "@/lib/challenge/concept-card";
import { InMemorySessionStore } from "@/lib/tutor/session-store";
import { TutorService } from "@/lib/tutor/tutor-service";
import { createApp } from "../src/app";

describe("Standalone Node.js Express Backend", () => {
  it("handles health, session lifecycle, full Binary Search trace, and reset", async () => {
    const store = new InMemorySessionStore();
    const tutorService = new TutorService({ sessionStore: store });
    const app = createApp({ tutorService });

    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);
    expect(health.body.runtime).toBe("nodejs-express");
    expect(health.body.providers).toHaveProperty("geminiConfigured");

    const created = await request(app).post("/api/session");
    expect(created.status).toBe(201);
    const runId = created.body.session.runId as string;

    const fetched = await request(app).get(`/api/session?runId=${runId}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.session.runId).toBe(runId);

    const turn = await request(app)
      .post("/api/tutor/turn")
      .send({
        runId,
        submissionId: "node_sub_1",
        action: "submit_response",
        message:
          "low = 0, high = 8. Iteration 1: mid = 4, array[4] = 23, 31 > 23 so low = 5. Iteration 2: mid = 6, array[6] = 38, 31 < 38 so high = 5. Iteration 3: mid = 5, array[5] = 31, found at index 5. 3 middle elements inspected.",
        inputChannel: "text",
      });
    expect(turn.status).toBe(200);
    expect(turn.body.actionTaken).toBe("completed_correct");
    expect(turn.body.session.understandingLabel).toBe(
      UNDERSTANDING_LABELS.DEMONSTRATED
    );

    const afterDone = await request(app)
      .post("/api/tutor/turn")
      .send({
        runId,
        submissionId: "node_sub_2",
        action: "submit_response",
        message: "Another message",
        inputChannel: "text",
      });
    expect(afterDone.status).toBe(409);

    const reset = await request(app)
      .post("/api/session/reset")
      .send({ previousRunId: runId });
    expect(reset.status).toBe(200);
    expect(reset.body.session.runId).not.toBe(runId);
    expect(reset.body.session.turnCount).toBe(0);
  });

  it("handles malformed JSON cleanly on /api/tutor/turn", async () => {
    const app = createApp({
      tutorService: new TutorService({ sessionStore: new InMemorySessionStore() }),
    });

    const badJson = await request(app)
      .post("/api/tutor/turn")
      .set("Content-Type", "application/json")
      .send("{not-valid-json");
    expect(badJson.status).toBe(400);
  });
});
