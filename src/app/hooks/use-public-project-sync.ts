"use client";

import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import {
  createInitialProjectState,
  type ProjectState,
} from "@/lib/project-state";
import {
  mergeProjectStates,
  parseSharedProjectState,
  removeSharedDocuments,
  toSharedProjectState,
  uploadSharedDocuments,
} from "@/lib/supabase/public-project-sync";
import type { Database } from "@/lib/supabase/database.types";

export type PublicSyncStatus =
  | "connecting"
  | "saving"
  | "synced"
  | "unconfigured"
  | "setup-needed"
  | "error";

type SharedRow = Database["public"]["Tables"]["shared_project_state"]["Row"];

class SharedSyncApiError extends Error {
  constructor(message: string, readonly code = "") {
    super(message);
    this.name = "SharedSyncApiError";
  }
}

async function throwSharedSyncApiError(response: Response): Promise<never> {
  const body: unknown = await response.json().catch(() => null);
  const code =
    typeof body === "object" &&
    body !== null &&
    "code" in body &&
    typeof body.code === "string"
      ? body.code
      : "";
  const message =
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
      ? body.error
      : `Shared sync returned HTTP ${response.status}.`;
  throw new SharedSyncApiError(message, code);
}

function isSameState(left: ProjectState, right: ProjectState): boolean {
  return JSON.stringify(toSharedProjectState(left)) ===
    JSON.stringify(toSharedProjectState(right));
}

function syncErrorDetails(error: unknown): { code: string; message: string } {
  if (typeof error === "object" && error !== null) {
    const details = error as { code?: unknown; message?: unknown };
    return {
      code: typeof details.code === "string" ? details.code : "",
      message: typeof details.message === "string"
        ? details.message
        : error instanceof Error ? error.message : "Unexpected Supabase response.",
    };
  }
  return {
    code: "",
    message: error instanceof Error ? error.message : "Unexpected sync error.",
  };
}

function isMissingSyncSetup(error: unknown): boolean {
  const { code, message } = syncErrorDetails(error);
  return [
    "42P01",
    "42883",
    "PGRST202",
    "PGRST205",
    "SUPABASE_SERVER_CONFIG",
  ].includes(code) ||
    /migration is not applied|not configured/i.test(message) ||
    /bucket not found/i.test(message);
}

function reportSyncFailure(
  context: string,
  error: unknown,
  updateStatus: (status: PublicSyncStatus) => void,
): void {
  const details = syncErrorDetails(error);
  if (isMissingSyncSetup(error)) {
    console.warn("Public sync setup is incomplete.", details);
    updateStatus("setup-needed");
    return;
  }
  console.error(context, details);
  updateStatus("error");
}

export function usePublicProjectSync({
  data,
  enabled,
  setData,
}: {
  data: ProjectState;
  enabled: boolean;
  setData: Dispatch<SetStateAction<ProjectState>>;
}): PublicSyncStatus {
  const [status, setStatus] = useState<PublicSyncStatus>("connecting");
  const dataRef = useRef(data);
  const revisionRef = useRef(0);
  const baselineRef = useRef<ProjectState | null>(null);
  const initializedRef = useRef(false);
  const savingRef = useRef(false);
  const saveRequestedRef = useRef(false);
  const uploadedDocumentsRef = useRef(new Map<string, string>());
  const saveLatestRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    const fetchCurrentRow = async (): Promise<SharedRow | null> => {
      const response = await fetch("/api/shared-state", { cache: "no-store" });
      if (!response.ok) {
        await throwSharedSyncApiError(response);
      }
      return response.json() as Promise<SharedRow | null>;
    };

    const persistSnapshot = async (snapshot: ProjectState): Promise<void> => {
      let candidate = toSharedProjectState(snapshot);
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const base = baselineRef.current ?? createInitialProjectState();
        const previousDocuments = baselineRef.current?.documents ?? [];
        await uploadSharedDocuments(
          candidate.documents,
          previousDocuments,
          uploadedDocumentsRef.current,
        );
        if (!active) return;
        const response = await fetch("/api/shared-state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expected_revision: revisionRef.current,
            new_payload: candidate,
          }),
        });
        if (response.ok) {
          if (!active) return;
          const result: unknown = await response.json();
          const revision =
            typeof result === "object" &&
            result !== null &&
            "revision" in result &&
            typeof result.revision === "number"
              ? result.revision
              : null;
          if (typeof revision !== "number") {
            throw new Error("Supabase returned an invalid shared-state revision.");
          }
          revisionRef.current = revision;
          baselineRef.current = candidate;
          const removedDocuments = previousDocuments.filter((document) =>
            !candidate.documents.some((current) =>
              current.id === document.id &&
              current.fileName === document.fileName &&
              current.mimeType === document.mimeType &&
              current.size === document.size &&
              current.date === document.date,
            ),
          );
          await removeSharedDocuments(removedDocuments);
          if (active) setStatus("synced");
          return;
        }
        if (response.status !== 409) {
          await throwSharedSyncApiError(response);
        }

        const latestRow = await fetchCurrentRow();
        if (!active) return;
        if (!latestRow) {
          revisionRef.current = 0;
          baselineRef.current = null;
          continue;
        }
        const latestState = parseSharedProjectState(latestRow.payload);
        revisionRef.current = latestRow.revision;
        baselineRef.current = latestState;
        candidate = mergeProjectStates(
          toSharedProjectState(dataRef.current),
          latestState,
          base,
        );
        if (active) setData(candidate);
      }
      throw new Error("Could not save shared changes after repeated concurrent updates.");
    };

    const applyRemoteRow = async (row: SharedRow): Promise<void> => {
      if (row.revision <= revisionRef.current) return;
      const remote = parseSharedProjectState(row.payload);
      const base = baselineRef.current ?? createInitialProjectState();
      let merged = mergeProjectStates(toSharedProjectState(dataRef.current), remote, base);
      await uploadSharedDocuments(
        merged.documents,
        remote.documents,
        uploadedDocumentsRef.current,
      );
      if (!active) return;
      merged = mergeProjectStates(toSharedProjectState(dataRef.current), remote, base);
      const removedDocuments = (baselineRef.current?.documents ?? []).filter((document) =>
        !merged.documents.some((current) =>
          current.id === document.id &&
          current.fileName === document.fileName &&
          current.mimeType === document.mimeType &&
          current.size === document.size &&
          current.date === document.date,
        ),
      );
      await removeSharedDocuments(removedDocuments);
      baselineRef.current = remote;
      revisionRef.current = row.revision;
      if (active) {
        setData(merged);
        setStatus(isSameState(merged, remote) ? "synced" : "saving");
      }
    };

    const refreshFromServer = async (): Promise<void> => {
      try {
        const row = await fetchCurrentRow();
        if (active && row) await applyRemoteRow(row);
      } catch (error) {
        if (active) {
          reportSyncFailure(
            "Could not refresh the shared project state.",
            error,
            setStatus,
          );
        }
      }
    };

    const runSave = (): void => {
      if (!active) return;
      if (savingRef.current) {
        saveRequestedRef.current = true;
        return;
      }
      savingRef.current = true;
      setStatus("saving");
      void persistSnapshot(dataRef.current)
        .catch((error: unknown) => {
          if (active) {
            reportSyncFailure(
              "Could not save the shared project state.",
              error,
              setStatus,
            );
          }
        })
        .finally(() => {
          savingRef.current = false;
          if (!active) return;
          if (
            saveRequestedRef.current ||
            (baselineRef.current &&
              !isSameState(dataRef.current, baselineRef.current))
          ) {
            saveRequestedRef.current = false;
            window.setTimeout(runSave, 0);
          }
        });
    };

    const initialize = async (): Promise<void> => {
      savingRef.current = true;
      setStatus("connecting");
      try {
        const row = await fetchCurrentRow();
        if (!active) return;
        const local = toSharedProjectState(dataRef.current);

        if (row) {
          const remote = parseSharedProjectState(row.payload);
          const merged = mergeProjectStates(
            local,
            remote,
            createInitialProjectState(),
          );
          baselineRef.current = remote;
          revisionRef.current = row.revision;
          await uploadSharedDocuments(
            merged.documents,
            remote.documents,
            uploadedDocumentsRef.current,
          );
          if (!active) return;
          const currentLocal = toSharedProjectState(dataRef.current);
          const latestMerged = mergeProjectStates(
            currentLocal,
            remote,
            createInitialProjectState(),
          );
          setData(latestMerged);
          initializedRef.current = true;
          if (!isSameState(latestMerged, remote)) {
            setStatus("saving");
            await persistSnapshot(latestMerged);
          } else {
            setStatus("synced");
          }
          return;
        }

        baselineRef.current = null;
        revisionRef.current = 0;
        initializedRef.current = true;
        setStatus("saving");
        await persistSnapshot(local);
      } finally {
        savingRef.current = false;
      }
    };

    saveLatestRef.current = runSave;
    const refreshTimer = window.setInterval(() => {
      if (initializedRef.current && !savingRef.current) {
        void refreshFromServer();
      }
    }, 5_000);

    void initialize()
      .then(async () => {
        if (!active) return;
        if (
          saveRequestedRef.current ||
          (baselineRef.current &&
            !isSameState(dataRef.current, baselineRef.current))
        ) {
          saveRequestedRef.current = false;
          runSave();
        }
      })
      .catch((error: unknown) => {
        if (active) {
          reportSyncFailure(
            "Could not initialize public project sync.",
            error,
            setStatus,
          );
        }
      });

    return () => {
      active = false;
      initializedRef.current = false;
      window.clearInterval(refreshTimer);
      saveLatestRef.current = null;
    };
  }, [enabled, setData]);

  useEffect(() => {
    if (!enabled || !initializedRef.current) return;
    const sharedData = toSharedProjectState(data);
    if (baselineRef.current && isSameState(sharedData, baselineRef.current)) return;

    const timer = window.setTimeout(() => {
      saveLatestRef.current?.();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [data, enabled, setData]);

  return status;
}
