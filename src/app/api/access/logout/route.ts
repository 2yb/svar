import { NextResponse } from "next/server";
import { getAppAccessCookieName } from "@/lib/auth/shared-password";
import { hasAppAccess } from "@/lib/auth/require-app-access";

export async function POST(request: Request) {
  if (!(await hasAppAccess())) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }

  const response = NextResponse.json({ ok: true }, {
    headers: { "Cache-Control": "no-store" },
  });
  response.cookies.set(
    getAppAccessCookieName(),
    "",
    { httpOnly: true, maxAge: 0, path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production" },
  );
  return response;
}
