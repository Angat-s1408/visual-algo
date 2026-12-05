import crypto from "node:crypto";
import zlib from "node:zlib";
import type { NextRequest, NextResponse } from "next/server";
import type { TutorSessionState } from "@/lib/tutor/schemas";

export const SESSION_COOKIE_NAME = "lumen_session";
const MAX_COOKIE_BYTES = 3800;

function getCookieSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.GEMINI_API_KEY ||
    "lumen-local-session-secret"
  );
}

function signPayload(payload: string): string {
  return crypto
    .createHmac("sha256", getCookieSecret())
    .update(payload)
    .digest("base64url");
}

export function encodeSignedSession(session: TutorSessionState): string | null {
  try {
    const compressed = zlib
      .deflateRawSync(Buffer.from(JSON.stringify(session), "utf8"))
      .toString("base64url");
    const sig = signPayload(compressed);
    const token = `${compressed}.${sig}`;
    return token.length <= MAX_COOKIE_BYTES ? token : null;
  } catch {
    return null;
  }
}

export function decodeSignedSession(
  token: string | undefined,
  expectedRunId?: string
): TutorSessionState | null {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = signPayload(payload);

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const raw = zlib
      .inflateRawSync(Buffer.from(payload, "base64url"))
      .toString("utf8");
    const parsed = JSON.parse(raw) as TutorSessionState;
    if (!parsed || typeof parsed.runId !== "string") return null;
    if (expectedRunId && parsed.runId !== expectedRunId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readSessionFromCookie(
  request: NextRequest,
  expectedRunId?: string
): TutorSessionState | null {
  const token = request.cookies?.get?.(SESSION_COOKIE_NAME)?.value;
  return decodeSignedSession(token, expectedRunId);
}

export function attachSessionCookie(
  response: NextResponse,
  session: TutorSessionState
): NextResponse {
  const token = encodeSignedSession(session);
  if (token && response.cookies?.set) {
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 2 * 60 * 60,
    });
  }
  return response;
}
