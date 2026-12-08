import { z } from "zod";
import { hasAppAccess } from "@/lib/auth/require-app-access";
import { projectStateSchema } from "@/lib/project-state";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";

const saveRequestSchema = z.object({
  expected_revision: z.number().int().nonnegative(),
  new_payload: projectStateSchema,
});

function isSameOrigin(request: Request): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

function setupError(error: { code?: string }) {
  return ["42P01", "42883", "PGRST202", "PGRST205"].includes(error.code ?? "");
}

export async function GET() {
  if (!(await hasAppAccess())) {
    return Response.json({ error: "Enter the shared password to continue." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  let supabase;
  try {
    supabase = createSupabaseAdminClient();
  } catch (error) {
    console.error("Shared sync server credentials are missing.", error);
    return Response.json(
      { code: "SUPABASE_SERVER_CONFIG", error: "Shared sync is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { data, error } = await supabase
    .from("shared_project_state")
    .select("id,payload,revision,updated_at")
    .eq("id", "global")
    .maybeSingle();
  if (error) {
    console.error("Could not read the shared project state.", error);
    return Response.json(
      {
        code: error.code,
        error: setupError(error)
          ? "Supabase shared-sync migration is not applied."
          : "Could not read the shared project state.",
      },
      {
        status: setupError(error) ? 503 : 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!(await hasAppAccess())) {
    return Response.json({ error: "Enter the shared password to continue." }, { status: 401 });
  }
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }

  const parsed = saveRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return Response.json({ error: "Invalid shared project state." }, { status: 400 });
  }

  let supabase;
  try {
    supabase = createSupabaseAdminClient();
  } catch (error) {
    console.error("Shared sync server credentials are missing.", error);
    return Response.json(
      { code: "SUPABASE_SERVER_CONFIG", error: "Shared sync is not configured." },
      { status: 503 },
    );
  }

  const { data: revision, error } = await supabase.rpc(
    "save_shared_project_state",
    {
      expected_revision: parsed.data.expected_revision,
      new_payload: parsed.data.new_payload as Json,
    },
  );
  if (error) {
    if (error.code === "40001") {
      return Response.json(
        { code: error.code, error: "Shared project state changed." },
        { status: 409 },
      );
    }
    console.error("Could not save the shared project state.", error);
    return Response.json(
      {
        code: error.code,
        error: setupError(error)
          ? "Supabase shared-sync migration is not applied."
          : "Could not save the shared project state.",
      },
      {
        status: setupError(error) ? 503 : 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
  if (typeof revision !== "number") {
    console.error("Supabase returned an invalid shared-state revision.");
    return Response.json({ error: "Invalid shared-state revision." }, { status: 502 });
  }
  return Response.json({ revision }, { headers: { "Cache-Control": "no-store" } });
}
