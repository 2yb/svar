import { NextResponse, type NextRequest } from "next/server";
import {
  getAppAccessCookieName,
  isValidAppAccessToken,
} from "@/lib/auth/shared-password";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (pathname === "/unlock" || pathname === "/api/access/login") {
    return NextResponse.next();
  }

  const token = request.cookies.get(getAppAccessCookieName())?.value;
  if (await isValidAppAccessToken(token)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Enter the shared password to continue." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return NextResponse.redirect(new URL("/unlock", request.url));
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|apple-icon|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
