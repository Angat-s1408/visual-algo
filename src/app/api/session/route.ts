import { NextRequest, NextResponse } from "next/server";
import { CreateSessionRequestSchema } from "@/lib/tutor/schemas";
import {
  attachSessionCookie,
  readSessionFromCookie,
} from "@/lib/tutor/session-cookie";
import { getSessionStore } from "@/lib/tutor/session-store";
import { getTutorService } from "@/lib/tutor/tutor-service";

export async function POST(request: NextRequest) {
  let problemIndex = 0;
  let customQuestionInput;

  try {
    const rawBody = await request.text();
    if (rawBody.trim()) {
      const parsed = CreateSessionRequestSchema.safeParse(JSON.parse(rawBody));
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid session creation payload." },
          { status: 400 }
        );
      }
      problemIndex = parsed.data?.problemIndex ?? 0;
      customQuestionInput = parsed.data?.customQuestion;
    }
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body." },
      { status: 400 }
    );
  }

  const service = getTutorService();
  const session = customQuestionInput
    ? await service.createCustomRun(customQuestionInput)
    : service.createRun(problemIndex);
  const providers = service.getProviderStatus();

  return attachSessionCookie(
    NextResponse.json(
      {
        session,
        providers,
      },
      { status: 201 }
    ),
    session
  );
}

export async function GET(request: NextRequest) {
  const runId = request.nextUrl.searchParams.get("runId");
  if (!runId) {
    return NextResponse.json(
      { error: "Missing required query parameter: runId" },
      { status: 400 }
    );
  }

  const service = getTutorService();
  let session = service.getRun(runId);
  if (!session) {
    const cookieSession = readSessionFromCookie(request, runId);
    if (cookieSession) {
      getSessionStore().restoreSession(cookieSession);
      session = service.getRun(runId);
    }
  }
  if (!session) {
    return NextResponse.json(
      { error: "Session not found or expired. Please start a new run." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    session,
    providers: service.getProviderStatus(),
  });
}
