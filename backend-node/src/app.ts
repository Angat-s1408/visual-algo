import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { ProviderError } from "@/lib/tutor/providers/types";
import {
  CreateSessionRequestSchema,
  ResetRequestSchema,
  TurnRequestSchema,
} from "@/lib/tutor/schemas";
import { getTutorService, type TutorService } from "@/lib/tutor/tutor-service";

export interface AppDependencies {
  tutorService?: TutorService;
}

/**
 * Creates the standalone Express application exposing all LUMEN API endpoints.
 */
export function createApp(deps: AppDependencies = {}) {
  const app = express();
  app.disable("x-powered-by");

  const allowedOrigins = (
    process.env.CORS_ORIGIN ??
    "http://localhost:3005,http://127.0.0.1:3005,http://localhost:3000,http://127.0.0.1:3000"
  )
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (
          !origin ||
          allowedOrigins.includes("*") ||
          allowedOrigins.includes(origin)
        ) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "1mb" }));

  // Catch malformed JSON bodies consistently across all JSON endpoints
  app.use(
    (err: unknown, _req: Request, res: Response, next: NextFunction) => {
      if (
        err instanceof SyntaxError &&
        "status" in err &&
        (err as { status?: number }).status === 400
      ) {
        res.status(400).json({ error: "Malformed JSON request body." });
        return;
      }
      next(err);
    }
  );

  const resolveTutorService = () => deps.tutorService ?? getTutorService();

  app.get("/", (_req: Request, res: Response) => {
    const status = resolveTutorService().getProviderStatus();
    res.json({
      ok: true,
      service: "lumen",
      runtime: "nodejs-express",
      endpoints: ["/api/health", "/api/session", "/api/session/reset", "/api/tutor/turn"],
      providers: {
        geminiConfigured: status.geminiConfigured,
        geminiModel: status.geminiModel,
      },
    });
  });

  app.get("/api/health", (_req: Request, res: Response) => {
    const status = resolveTutorService().getProviderStatus();
    res.json({
      ok: true,
      service: "lumen",
      runtime: "nodejs-express",
      providers: {
        geminiConfigured: status.geminiConfigured,
        geminiModel: status.geminiModel,
      },
    });
  });

  app.post("/api/session", async (req: Request, res: Response) => {
    const parsed = CreateSessionRequestSchema.safeParse(
      req.body && Object.keys(req.body).length > 0 ? req.body : undefined
    );
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid session creation payload." });
      return;
    }

    const service = resolveTutorService();
    const session = parsed.data?.customQuestion
      ? await service.createCustomRun(parsed.data.customQuestion)
      : service.createRun(parsed.data?.problemIndex ?? 0);
    const providers = service.getProviderStatus();
    res.status(201).json({ session, providers });
  });

  app.get("/api/session", (req: Request, res: Response) => {
    const runId = typeof req.query.runId === "string" ? req.query.runId : "";
    if (!runId) {
      res
        .status(400)
        .json({ error: "Missing required query parameter: runId" });
      return;
    }

    const service = resolveTutorService();
    const session = service.getRun(runId);
    if (!session) {
      res
        .status(404)
        .json({ error: "Session not found or expired. Please start a new run." });
      return;
    }

    res.json({
      session,
      providers: service.getProviderStatus(),
    });
  });

  app.post("/api/session/reset", async (req: Request, res: Response) => {
    const parsed = ResetRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid reset request payload." });
      return;
    }

    const service = resolveTutorService();
    const session = parsed.data.customQuestion
      ? await service.createCustomRun(
          parsed.data.customQuestion,
          parsed.data.previousRunId
        )
      : service.resetRun(parsed.data.previousRunId, {
          nextProblem: parsed.data.nextProblem,
          problemIndex: parsed.data.problemIndex,
        });
    res.json({
      session,
      providers: service.getProviderStatus(),
    });
  });

  app.post("/api/tutor/turn", async (req: Request, res: Response) => {
    const parsed = TurnRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid turn request.",
        issues: parsed.error.issues.map((i: { message: string }) => i.message),
      });
      return;
    }

    const service = resolveTutorService();

    try {
      const result = await service.processTurn(parsed.data);
      res.json({
        session: result.session,
        actionTaken: result.actionTaken,
        deduplicated: result.deduplicated,
        fallbackReason: result.fallbackReason ?? null,
      });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "SESSION_NOT_FOUND") {
          res.status(404).json({
            error: "Session not found or expired. Please start a new run.",
          });
          return;
        }
        if (err.message === "SESSION_COMPLETED") {
          res.status(409).json({
            error:
              "This run is already completed. Click Start New Run to begin a fresh attempt.",
          });
          return;
        }
      }

      if (err instanceof ProviderError) {
        const status =
          err.code === "RATE_LIMITED"
            ? 429
            : err.code === "TIMEOUT"
              ? 504
              : 503;
        res.status(status).json({
          error: err.message,
          retryable: err.retryable,
          turnConsumed: false,
        });
        return;
      }

      res.status(500).json({
        error: "An unexpected server error occurred. Your turn was not consumed.",
        turnConsumed: false,
      });
    }
  });

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "API route not found." });
  });

  return app;
}
