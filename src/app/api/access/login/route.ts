import { NextResponse } from "next/server";
import {
  createAppAccessToken,
  getAppAccessCookieName,
  getAppAccessCookieOptions,
  isSharedPasswordAuthConfigured,
  verifySharedPassword,
} from "@/lib/auth/shared-password";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const password =
    typeof body === "object" &&
    body !== null &&
    "password" in body &&
    typeof body.password === "string"
      ? body.password
      : "";

  if (password.length === 0 || password.length > 256) {
    return Response.json({ error: "Enter the shared password." }, { status: 400 });
  }
  if (!isSharedPasswordAuthConfigured()) {
    return Response.json(
      { error: "Shared password access is not configured on the server." },
      { status: 503 },
    );
  }
  if (!(await verifySharedPassword(password))) {
    return Response.json({ error: "That password is not correct." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true }, {
    headers: { "Cache-Control": "no-store" },
  });
  response.cookies.set(
    getAppAccessCookieName(),
    await createAppAccessToken(),
    getAppAccessCookieOptions(),
  );
  return response;
}
