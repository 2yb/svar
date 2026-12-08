import { NextResponse } from "next/server";
import {
  createAppAccessToken,
  hashLoginAddress,
  getAppAccessCookieName,
  getAppAccessCookieOptions,
  isSharedPasswordAuthConfigured,
  verifySharedPassword,
} from "@/lib/auth/shared-password";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const pin =
    typeof body === "object" &&
    body !== null &&
    "pin" in body &&
    typeof body.pin === "string"
      ? body.pin
      : "";

  if (!/^\d{6}$/.test(pin)) {
    return Response.json({ error: "Enter the six-digit shared PIN." }, { status: 400 });
  }
  if (!isSharedPasswordAuthConfigured()) {
    return Response.json(
      {
        error: "Configure the six-digit PIN, session secret, Supabase URL, and server key.",
      },
      { status: 503 },
    );
  }

  let supabase;
  try {
    supabase = createSupabaseAdminClient();
  } catch (error) {
    console.error("Could not initialize PIN rate limiting.", error);
    return Response.json(
      { error: "Server access protection is not configured." },
      { status: 503 },
    );
  }

  const forwardedAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const clientAddress =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    forwardedAddress ??
    "unknown";
  const [passwordMatches, attemptKey] = await Promise.all([
    verifySharedPassword(pin),
    hashLoginAddress(clientAddress),
  ]);
  const { data: attempt, error: rateLimitError } = await supabase.rpc(
    "consume_shared_password_login_attempt",
    {
      p_attempt_key: attemptKey,
      p_password_matches: passwordMatches,
    },
  );
  if (rateLimitError) {
    console.error("Could not check the PIN attempt limit.", rateLimitError);
    return Response.json(
      {
        error: ["PGRST202", "PGRST205"].includes(rateLimitError.code)
          ? "Apply the Supabase PIN rate-limit migration, then try again."
          : "Could not verify access right now. Please try again.",
      },
      { status: 503 },
    );
  }

  const result = Array.isArray(attempt) ? attempt[0] : null;
  if (!result) {
    console.error("Supabase returned an invalid PIN rate-limit response.");
    return Response.json({ error: "Could not verify access right now." }, { status: 502 });
  }
  if (!result.allowed) {
    const retryAfter = Math.max(0, result.retry_after_seconds);
    return Response.json(
      {
        error: retryAfter > 0
          ? "Too many incorrect PIN attempts. Please wait before trying again."
          : "That PIN is not correct.",
      },
      {
        status: retryAfter > 0 ? 429 : 401,
        headers: {
          "Cache-Control": "no-store",
          ...(retryAfter > 0 ? { "Retry-After": String(retryAfter) } : {}),
        },
      },
    );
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
