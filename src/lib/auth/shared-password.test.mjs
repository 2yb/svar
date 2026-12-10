import { strict as assert } from "node:assert";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  createAppAccessToken,
  getAppAccessCookieOptions,
  isValidAppAccessToken,
} from "./shared-password.ts";

process.env.SVAR_APP_PASSWORD = "123456";
process.env.SVAR_SESSION_SECRET = "a".repeat(32);

test("access expires 24 hours after PIN entry", async (t) => {
  t.mock.method(Date, "now", () => 1_800_000_000_000);

  const token = await createAppAccessToken();
  assert.equal(getAppAccessCookieOptions().maxAge, 24 * 60 * 60);
  assert.equal(await isValidAppAccessToken(token), true);

  Date.now.mock.mockImplementation(() => 1_800_000_000_000 + 86_399_000);
  assert.equal(await isValidAppAccessToken(token), true);
  Date.now.mock.mockImplementation(() => 1_800_000_000_000 + 86_400_000);
  assert.equal(await isValidAppAccessToken(token), false);
});

test("rejects old 30-day sessions even in their final 24 hours", async (t) => {
  t.mock.method(Date, "now", () => 1_800_000_000_000);

  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const signature = createHmac("sha256", `${"a".repeat(32)}\0${"123456"}`)
    .update(`v1:${expiresAt}`)
    .digest("hex");
  assert.equal(await isValidAppAccessToken(`${expiresAt}.${signature}`), false);
});
