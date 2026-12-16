import { NextResponse } from "next/server";
import { logoutSession } from "@/lib/db";
import {
  clearSessionCookie,
  preflightCorsResponse,
  readSessionToken,
  withCorsHeaders,
} from "@/lib/auth-http";

export async function OPTIONS() {
  return preflightCorsResponse();
}

export async function POST() {
  try {
    const token = await readSessionToken();
    await logoutSession(token);
  } catch {
    // Always clear cookie even if DB cleanup had transient issues
  }
  const res = NextResponse.json({ ok: true }, { status: 200 });
  clearSessionCookie(res);
  return withCorsHeaders(res);
}
