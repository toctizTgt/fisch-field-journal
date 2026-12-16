import { NextResponse } from "next/server";
import { deleteGuestAccount } from "@/lib/db";
import {
  clearSessionCookie,
  preflightCorsResponse,
  readSessionToken,
  withCorsHeaders,
} from "@/lib/auth-http";

export async function OPTIONS() {
  return preflightCorsResponse();
}

export async function DELETE() {
  try {
    const token = await readSessionToken();
    const deleted = await deleteGuestAccount(token);
    const res = NextResponse.json({ deleted }, { status: deleted ? 200 : 401 });
    clearSessionCookie(res);
    return withCorsHeaders(res);
  } catch {
    return withCorsHeaders(
      NextResponse.json({ error: "Failed to delete account." }, { status: 500 })
    );
  }
}
