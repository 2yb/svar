import {
  createInitialProjectState,
  projectStateSchema,
  type ProjectState,
} from "@/lib/project-state";
import {
  deleteDocumentFile,
  getDocumentFile,
  saveDocumentFile,
  type FamilyDocument,
} from "@/lib/family-records";

class SharedSyncRequestError extends Error {
  constructor(message: string, readonly code = "") {
    super(message);
    this.name = "SharedSyncRequestError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSame(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function recordId(value: unknown): string | null {
  return isRecord(value) && typeof value.id === "string" ? value.id : null;
}

function mergeValues(local: unknown, remote: unknown, base: unknown): unknown {
  if (isSame(local, base)) return remote;
  if (isSame(remote, base)) return local;

  if (Array.isArray(local) && Array.isArray(remote) && Array.isArray(base)) {
    const allItems = [...local, ...remote, ...base];
    if (allItems.every((item) => recordId(item) !== null)) {
      const localById = new Map(local.map((item) => [recordId(item)!, item]));
      const remoteById = new Map(remote.map((item) => [recordId(item)!, item]));
      const baseById = new Map(base.map((item) => [recordId(item)!, item]));
      const order = [
        ...remote.map((item) => recordId(item)!),
        ...local.map((item) => recordId(item)!),
        ...base.map((item) => recordId(item)!),
      ];
      return [...new Set(order)].flatMap((id) => {
        const merged = mergeValues(
          localById.get(id),
          remoteById.get(id),
          baseById.get(id),
        );
        return merged === undefined ? [] : [merged];
      });
    }

    if (allItems.every((item) => typeof item === "string")) {
      const localSet = new Set(local);
      const remoteSet = new Set(remote);
      const baseSet = new Set(base);
      const order = [...remote, ...local, ...base] as string[];
      return [...new Set(order)].filter((value) => {
        const localHas = localSet.has(value);
        const remoteHas = remoteSet.has(value);
        const baseHas = baseSet.has(value);
        return localHas === baseHas ? remoteHas : localHas;
      });
    }
    return local;
  }

  if (isRecord(local) && isRecord(remote) && isRecord(base)) {
    const keys = new Set([
      ...Object.keys(local),
      ...Object.keys(remote),
      ...Object.keys(base),
    ]);
    return Object.fromEntries([...keys].flatMap((key) => {
      const value = mergeValues(local[key], remote[key], base[key]);
      return value === undefined ? [] : [[key, value]];
    }));
  }

  return local;
}

export function mergeProjectStates(
  local: ProjectState,
  remote: ProjectState,
  base: ProjectState,
): ProjectState {
  return projectStateSchema.parse(mergeValues(
    toSharedProjectState(local),
    toSharedProjectState(remote),
    toSharedProjectState(base),
  ));
}

export function toSharedProjectState(state: ProjectState): ProjectState {
  return projectStateSchema.parse({
    ...state,
    familyMembers: [],
    familyPhoto: null,
    cloudProjectId: null,
    cloudRevision: 0,
  });
}

export function parseSharedProjectState(payload: unknown): ProjectState {
  return toSharedProjectState(projectStateSchema.parse({
    ...createInitialProjectState(),
    ...(isRecord(payload) ? payload : {}),
  }));
}

function sharedDocumentPath(document: FamilyDocument): string {
  const safeId = document.id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  const safeName = document.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return `documents/${safeId}/${safeName || "document"}`;
}

async function throwApiError(response: Response): Promise<never> {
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
  throw new SharedSyncRequestError(message, code);
}

async function downloadSharedFile(path: string): Promise<Blob> {
  const response = await fetch(
    `/api/shared-files?path=${encodeURIComponent(path)}`,
    { cache: "no-store" },
  );
  if (!response.ok) await throwApiError(response);
  return response.blob();
}

export async function uploadSharedDocuments(
  documents: FamilyDocument[],
  remoteDocuments: FamilyDocument[],
  uploaded: Map<string, string>,
): Promise<void> {
  const remoteById = new Map(remoteDocuments.map((document) => [document.id, document]));
  for (const document of documents) {
    const signature = `${document.fileName}:${document.mimeType}:${document.size}:${document.date}`;
    if (uploaded.get(document.id) === signature) continue;

    const path = sharedDocumentPath(document);
    const localFile = await getDocumentFile(document.id);
    if (localFile) {
      const remoteDocument = remoteById.get(document.id);
      const remoteSignature = remoteDocument
        ? `${remoteDocument.fileName}:${remoteDocument.mimeType}:${remoteDocument.size}:${remoteDocument.date}`
        : null;
      if (remoteSignature !== signature) {
        const form = new FormData();
        form.set("path", path);
        form.set("file", localFile, document.fileName);
        const response = await fetch("/api/shared-files", {
          method: "POST",
          body: form,
        });
        if (!response.ok) await throwApiError(response);
      }
      uploaded.set(document.id, signature);
    } else {
      if (!remoteById.has(document.id)) {
        throw new Error(`Local document is missing: ${document.fileName}`);
      }
      await saveDocumentFile(
        document.id,
        new File(
          [await downloadSharedFile(path)],
          document.fileName,
          { type: document.mimeType },
        ),
      );
      uploaded.set(document.id, signature);
    }
  }
}

export async function restoreSharedDocuments(
  documents: FamilyDocument[],
  uploaded: Map<string, string>,
): Promise<void> {
  for (const document of documents) {
    const signature = `${document.fileName}:${document.mimeType}:${document.size}:${document.date}`;
    const localFile = await getDocumentFile(document.id);
    if (localFile) {
      uploaded.set(document.id, signature);
      continue;
    }

    await saveDocumentFile(
      document.id,
      new File(
        [await downloadSharedFile(sharedDocumentPath(document))],
        document.fileName,
        { type: document.mimeType },
      ),
    );
    uploaded.set(document.id, signature);
  }
}

export async function removeSharedDocuments(
  documents: FamilyDocument[],
): Promise<void> {
  if (documents.length > 0) {
    const response = await fetch("/api/shared-files", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paths: documents.map(sharedDocumentPath) }),
    });
    if (!response.ok) await throwApiError(response);
  }
  await Promise.all(documents.map((document) => deleteDocumentFile(document.id)));
}
