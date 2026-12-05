import { NextResponse } from "next/server";
import { getTutorService } from "@/lib/tutor/tutor-service";

export async function GET() {
  const status = getTutorService().getProviderStatus();
  return NextResponse.json({
    ok: true,
    service: "lumen",
    providers: {
      geminiConfigured: status.geminiConfigured,
      geminiModel: status.geminiModel,
    },
  });
}
