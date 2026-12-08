const SESSION_COOKIE_NAME = "svar_access";
const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30;
const encoder = new TextEncoder();

type AuthConfiguration = {
  password: string;
  sessionSecret: string;
};

function getAuthConfiguration(): AuthConfiguration | null {
  const password = process.env.SVAR_APP_PASSWORD;
  const sessionSecret = process.env.SVAR_SESSION_SECRET;
  if (
    !password ||
    !/^\d{6}$/.test(password) ||
    !sessionSecret ||
    sessionSecret.length < 32
  ) {
    return null;
  }
  return { password, sessionSecret };
}

async function createHmacKey(
  secret: string,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usage,
  );
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(value: string): Uint8Array | null {
  if (!/^[\da-f]{64}$/i.test(value)) return null;
  return Uint8Array.from(
    value.match(/.{2}/g) ?? [],
    (byte) => Number.parseInt(byte, 16),
  );
}

export function isSharedPasswordAuthConfigured(): boolean {
  return getAuthConfiguration() !== null &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getAppAccessCookieName(): string {
  return SESSION_COOKIE_NAME;
}

export function getAppAccessCookieOptions() {
  return {
    httpOnly: true,
    maxAge: SESSION_LIFETIME_SECONDS,
    path: "/",
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
}

export async function verifySharedPassword(candidate: string): Promise<boolean> {
  const config = getAuthConfiguration();
  if (!config) return false;

  const key = await createHmacKey(config.sessionSecret, ["sign"]);
  const [expected, received] = await Promise.all([
    crypto.subtle.sign("HMAC", key, encoder.encode(config.password)),
    crypto.subtle.sign("HMAC", key, encoder.encode(candidate)),
  ]);
  return equalBytes(new Uint8Array(expected), new Uint8Array(received));
}

export async function hashLoginAddress(address: string): Promise<string> {
  const config = getAuthConfiguration();
  if (!config) throw new Error("Shared PIN access is not configured.");
  const key = await createHmacKey(config.sessionSecret, ["sign"]);
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`login-rate-limit:${address}`),
  );
  return bytesToHex(new Uint8Array(digest));
}

export async function createAppAccessToken(): Promise<string> {
  const config = getAuthConfiguration();
  if (!config) throw new Error("Shared PIN access is not configured.");

  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_LIFETIME_SECONDS;
  const key = await createHmacKey(
    `${config.sessionSecret}\u0000${config.password}`,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`v1:${expiresAt}`),
  );
  return `${expiresAt}.${bytesToHex(new Uint8Array(signature))}`;
}

export async function isValidAppAccessToken(
  token: string | undefined,
): Promise<boolean> {
  const config = getAuthConfiguration();
  if (!config || !token || token.length > 100) return false;

  const [expiry, signature, extra] = token.split(".");
  if (!expiry || !signature || extra !== undefined) return false;
  const expiresAt = Number(expiry);
  const now = Math.floor(Date.now() / 1000);
  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= now ||
    expiresAt > now + SESSION_LIFETIME_SECONDS
  ) {
    return false;
  }

  const signatureBytes = hexToBytes(signature);
  if (!signatureBytes) return false;
  const key = await createHmacKey(
    `${config.sessionSecret}\u0000${config.password}`,
    ["sign"],
  );
  const expectedSignature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(`v1:${expiresAt}`)),
  );
  return equalBytes(expectedSignature, signatureBytes);
}
