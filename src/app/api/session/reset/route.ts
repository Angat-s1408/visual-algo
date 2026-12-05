import { NextRequest, NextResponse } from "next/server";
import { ResetRequestSchema } from "@/lib/tutor/schemas";
import { getTutorService } from "@/lib/tutor/tutor-service";

export async function POST(request: NextRequest) {
  let previousRunId: string | undefined;
  let nextProblem: boolean | undefined;
  let problemIndex: number | undefined;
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
  } catch {
    previousRunId = undefined;
  }

  const service = getTutorService();
  const session = service.resetRun(previousRunId, {
    nextProblem,
    problemIndex,
  });
  return NextResponse.json({
    session,
    providers: service.getProviderStatus(),
  });
}
