import { NextRequest, NextResponse } from "next/server";
import { getTutorService } from "@/lib/tutor/tutor-service";

export async function POST() {
  const service = getTutorService();
  const session = service.createRun();
  const providers = service.getProviderStatus();

  return NextResponse.json(
    {
      session,
      providers,
    },
    { status: 201 }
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
  const session = service.getRun(runId);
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
