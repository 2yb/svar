import { hasAppAccess } from "@/lib/auth/require-app-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const BUCKET = "svar-shared-files";
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const PATH_PATTERN = /^documents\/[A-Za-z0-9_-]{1,120}\/[A-Za-z0-9._-]{1,120}$/;

function isSameOrigin(request: Request): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

function isSafePath(value: unknown): value is string {
  return typeof value === "string" && PATH_PATTERN.test(value);
}

function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function setupError(message: string) {
  return /bucket not found|not found.*bucket/i.test(message);
}

export async function GET(request: Request) {
  if (!(await hasAppAccess())) return errorResponse("Enter the shared password to continue.", 401);
  const path = new URL(request.url).searchParams.get("path");
  if (!isSafePath(path)) return errorResponse("Invalid file path.", 400);

  let supabase;
  try {
    supabase = createSupabaseAdminClient();
  } catch (error) {
    console.error("Shared file server credentials are missing.", error);
    return errorResponse("Shared file storage is not configured.", 503);
  }

  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) {
    console.error("Could not download a shared project file.", error);
    return errorResponse(
      setupError(error.message) ? "Supabase shared-sync migration is not applied." : "Could not download the file.",
      setupError(error.message) ? 503 : 404,
    );
  }
  return new Response(data, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Length": String(data.size),
      "Content-Type": data.type || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: Request) {
  if (!(await hasAppAccess())) return errorResponse("Enter the shared password to continue.", 401);
  if (!isSameOrigin(request)) return errorResponse("Cross-origin requests are not allowed.", 403);

  const form = await request.formData().catch(() => null);
  const path = form?.get("path");
  const file = form?.get("file");
  if (
    !isSafePath(path) ||
    !(file instanceof File) ||
    file.size <= 0 ||
    file.size > MAX_FILE_SIZE
  ) {
    return errorResponse("Invalid file upload.", 400);
  }

  let supabase;
  try {
    supabase = createSupabaseAdminClient();
  } catch (error) {
    console.error("Shared file server credentials are missing.", error);
    return errorResponse("Shared file storage is not configured.", 503);
  }

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: true,
  });
  if (error) {
    console.error("Could not upload a shared project file.", error);
    return errorResponse("Could not upload the file.", 502);
  }
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request) {
  if (!(await hasAppAccess())) return errorResponse("Enter the shared password to continue.", 401);
  if (!isSameOrigin(request)) return errorResponse("Cross-origin requests are not allowed.", 403);

  const body: unknown = await request.json().catch(() => null);
  const paths =
    typeof body === "object" &&
    body !== null &&
    "paths" in body &&
    Array.isArray(body.paths)
      ? body.paths
      : null;
  if (
    !paths ||
    paths.length > 100 ||
    paths.some((path: unknown) => !isSafePath(path))
  ) {
    return errorResponse("Invalid file paths.", 400);
  }
  if (paths.length === 0) {
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  let supabase;
  try {
    supabase = createSupabaseAdminClient();
  } catch (error) {
    console.error("Shared file server credentials are missing.", error);
    return errorResponse("Shared file storage is not configured.", 503);
  }

  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) {
    console.error("Could not delete shared project files.", error);
    return errorResponse("Could not delete the files.", 502);
  }
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
