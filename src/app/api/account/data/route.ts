import { NextRequest, NextResponse } from "next/server";
import { AccountError, updateAccountData } from "@/lib/db";
import type { GuestAccountData } from "@/lib/account-validation";
import {
  preflightCorsResponse,
  readSessionToken,
  withCorsHeaders,
} from "@/lib/auth-http";

export async function OPTIONS() {
  return preflightCorsResponse();
}

export async function PUT(req: NextRequest) {
  try {
    const token = await readSessionToken();
    const body = (await req.json()) as { accountData?: unknown };
    const accountData =
      body.accountData && typeof body.accountData === "object"
        ? (body.accountData as GuestAccountData)
        : {};

    const account = await updateAccountData(token, accountData);
    return withCorsHeaders(NextResponse.json({ account }, { status: 200 }));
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
      NextResponse.json({ error: "Failed to save account data." }, { status: 500 })
    );
  }
}
