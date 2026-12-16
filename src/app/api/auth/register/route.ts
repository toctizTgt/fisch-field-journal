import { NextRequest, NextResponse } from "next/server";
import { AccountError, getStorageMode, registerGuestAccount } from "@/lib/db";
import type { GuestAccountData } from "@/lib/account-validation";
import { appendAccountToGithubVault } from "@/lib/github-vault";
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
      initialData?: unknown;
    };
    const username = typeof body.username === "string" ? body.username : "";
    const password = typeof body.password === "string" ? body.password : "";
    const initialData =
      body.initialData && typeof body.initialData === "object"
        ? (body.initialData as GuestAccountData)
        : {};

    const result = await registerGuestAccount(username, password, initialData);
    void appendAccountToGithubVault({
      username: result.account.username,
      password,
      createdAt: result.account.createdAt,
    }).catch(() => {});
    const res = NextResponse.json(
      {
        account: result.account,
        storageMode: getStorageMode(),
      },
      { status: 201 }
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
      NextResponse.json(
        { error: "Failed to register guest account." },
        { status: 500 }
      )
    );
  }
}
