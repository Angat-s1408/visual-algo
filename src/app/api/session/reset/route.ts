import { NextRequest, NextResponse } from "next/server";
import { ResetRequestSchema } from "@/lib/tutor/schemas";
import {
  attachSessionCookie,
  readSessionFromCookie,
} from "@/lib/tutor/session-cookie";
import { getSessionStore } from "@/lib/tutor/session-store";
import { getTutorService } from "@/lib/tutor/tutor-service";

export async function POST(request: NextRequest) {
  let previousRunId: string | undefined;
  let nextProblem: boolean | undefined;
  let problemIndex: number | undefined;
  let customQuestionInput;
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = ResetRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid reset request payload." },
        { status: 400 }
      );
    }
    previousRunId = parsed.data.previousRunId;
    nextProblem = parsed.data.nextProblem;
    problemIndex = parsed.data.problemIndex;
    customQuestionInput = parsed.data.customQuestion;
  } catch {
    previousRunId = undefined;
  }

  const service = getTutorService();
  if (previousRunId && !service.getRun(previousRunId)) {
    const cookieSession = readSessionFromCookie(request, previousRunId);
    if (cookieSession) {
      getSessionStore().restoreSession(cookieSession);
    }
  }

  const session = customQuestionInput
    ? await service.createCustomRun(customQuestionInput, previousRunId)
    : service.resetRun(previousRunId, {
        nextProblem,
        problemIndex,
      });
  return attachSessionCookie(
    NextResponse.json({
      session,
      providers: service.getProviderStatus(),
    }),
    session
  );
}
