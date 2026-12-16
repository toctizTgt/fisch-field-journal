import { NextResponse } from "next/server";
import { getSessionAccount, getStorageMode } from "@/lib/db";
import {
  clearSessionCookie,
  preflightCorsResponse,
  readSessionToken,
  withCorsHeaders,
} from "@/lib/auth-http";

export async function OPTIONS() {
  return preflightCorsResponse();
}

export async function GET() {
  try {
    const token = await readSessionToken();
    const account = await getSessionAccount(token);
    if (!account) {
      const res = NextResponse.json(
        {
          authenticated: false,
          account: null,
          storageMode: getStorageMode(),
        },
        { status: 200 }
      );
      if (token) clearSessionCookie(res);
      return withCorsHeaders(res);
    }

    return withCorsHeaders(
      NextResponse.json(
        {
          authenticated: true,
          account,
          storageMode: getStorageMode(),
        },
        { status: 200 }
      )
    );
  } catch {
    return withCorsHeaders(
      NextResponse.json(
        { authenticated: false, account: null, storageMode: getStorageMode() },
        { status: 500 }
      )
    );
  }
}
