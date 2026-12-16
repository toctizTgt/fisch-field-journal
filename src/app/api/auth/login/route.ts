import { NextRequest, NextResponse } from "next/server";
import { AccountError, getStorageMode, loginGuestAccount } from "@/lib/db";
import {
  attachSessionCookie,
  preflightCorsResponse,
  withCorsHeaders,
} from "@/lib/auth-http";

export async function OPTIONS() {
  return preflightCorsResponse();
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      username?: unknown;
      password?: unknown;
    };
    const username = typeof body.username === "string" ? body.username : "";
    const password = typeof body.password === "string" ? body.password : "";

    const result = await loginGuestAccount(username, password);
    const res = NextResponse.json(
      {
        account: result.account,
        storageMode: getStorageMode(),
      },
      { status: 200 }
    );
    attachSessionCookie(res, result.sessionToken);
    return withCorsHeaders(res);
  } catch (err) {
    if (err instanceof AccountError) {
      return withCorsHeaders(
        NextResponse.json(
          {
            error: err.messageEn,
            errorVi: err.messageVi,
            errorEn: err.messageEn,
            code: err.code,
          },
          { status: err.status }
        )
      );
    }
    return withCorsHeaders(
      NextResponse.json({ error: "Login failed." }, { status: 500 })
    );
  }
}
