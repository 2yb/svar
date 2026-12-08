import { cookies } from "next/headers";
import {
  getAppAccessCookieName,
  isValidAppAccessToken,
} from "@/lib/auth/shared-password";

export async function hasAppAccess(): Promise<boolean> {
  const cookieStore = await cookies();
  return isValidAppAccessToken(
    cookieStore.get(getAppAccessCookieName())?.value,
  );
}
