import { NextRequest, NextResponse } from "next/server";
import { ProviderError } from "@/lib/tutor/providers/types";
import { TurnRequestSchema } from "@/lib/tutor/schemas";
import {
  attachSessionCookie,
  readSessionFromCookie,
} from "@/lib/tutor/session-cookie";
import { getSessionStore } from "@/lib/tutor/session-store";
import { getTutorService } from "@/lib/tutor/tutor-service";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body." },
      { status: 400 }
    );
  }

  const parsed = TurnRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid turn request.",
        issues: parsed.error.issues.map((i) => i.message),
      },
      { status: 400 }
    );
  }

  const service = getTutorService();
  if (!service.getRun(parsed.data.runId)) {
    const cookieSession = readSessionFromCookie(request, parsed.data.runId);
    if (cookieSession) {
      getSessionStore().restoreSession(cookieSession);
    }
  }

  try {
    const result = await service.processTurn(parsed.data);
    return attachSessionCookie(
      NextResponse.json({
        session: result.session,
        actionTaken: result.actionTaken,
        deduplicated: result.deduplicated,
        fallbackReason: result.fallbackReason ?? null,
      }),
      result.session
    );
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "SESSION_NOT_FOUND") {
        return NextResponse.json(
          { error: "Session not found or expired. Please start a new run." },
          { status: 404 }
        );
      }
      if (err.message === "SESSION_COMPLETED") {
        return NextResponse.json(
          {
            error:
              "This run is already completed. Click Start New Run to begin a fresh attempt.",
          },
          { status: 409 }
        );
      }
    }

    if (err instanceof ProviderError) {
      const status =
        err.code === "RATE_LIMITED"
          ? 429
          : err.code === "TIMEOUT"
            ? 504
            : 503;
      return NextResponse.json(
        {
          error: err.message,
          retryable: err.retryable,
          turnConsumed: false,
        },
        { status }
      );
    }

    return NextResponse.json(
      {
        error: "An unexpected server error occurred. Your turn was not consumed.",
        turnConsumed: false,
      },
      { status: 500 }
    );
  }
}
