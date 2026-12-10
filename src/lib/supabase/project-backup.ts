import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FamilyDocument } from "@/lib/family-records";
import { getDocumentFile, saveDocumentFile } from "@/lib/family-records";
import {
  createRestoredProjectState,
  projectBackupSnapshotSchema,
  type ProjectBackupSnapshot,
  type ProjectBackupSnapshotV2,
  type ProjectState,
} from "@/lib/project-state";
import type { Database } from "@/lib/supabase/database.types";

const LEGACY_BUCKET = "svarp-project-documents";
type StorageBucket =
  | typeof LEGACY_BUCKET
  | "site-media"
  | "material-media"
  | "receipts"
  | "house-documents";
type StoredObjectRef = { bucket: StorageBucket; path: string };
type Client = SupabaseClient<Database>;

const localPhotoSchema = z.object({
  title: z.string(),
  data: z.string().startsWith("data:image/"),
});

export class ProjectBackupError extends Error {
  constructor(
    readonly reason: "missing-local-document" | "invalid-snapshot" | "missing-backup",
  ) {
    super(reason);
  }
}

function stateForBackup(state: ProjectState): ProjectBackupSnapshotV2["state"] {
  return {
    projectName: state.projectName,
    city: state.city,
    plotSize: state.plotSize,
    orientation: state.orientation,
    constructionType: state.constructionType,
    budget: state.budget,
    budgetReason: state.budgetReason,
    budgetHistory: state.budgetHistory,
    expenses: state.expenses,
    payments: state.payments,
    contractorLabour: state.contractorLabour,
    contractorEntries: state.contractorEntries,
    workersToday: state.workersToday,
    materials: state.materials.map(({ id, name, quantity, unit, date }) => ({
      id,
      name,
      quantity,
      unit,
      date,
    })),
    updates: state.updates,
    places: state.places,
    journey: state.journey,
    contacts: state.contacts,
    familyMembers: state.familyMembers,
  };
}

function safeFileName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
}

function inferredMimeType(fileName: string, mimeType: string): string {
  if (mimeType !== "application/octet-stream") return mimeType;
  const extension = fileName.split(".").pop()?.toLowerCase();
  const knownTypes: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    avif: "image/avif",
    bmp: "image/bmp",
    tif: "image/tiff",
    tiff: "image/tiff",
    heic: "image/heic",
    heif: "image/heif",
  };
  return (extension && knownTypes[extension]) || mimeType;
}

function snapshotObjectRefs(snapshot: ProjectBackupSnapshot): StoredObjectRef[] {
  const objectRef = (bucket: StorageBucket, path: string): StoredObjectRef => ({
    bucket,
    path,
  });
  if (snapshot.version === 1) {
    return [
      ...snapshot.photos.map((path) => objectRef(LEGACY_BUCKET, path)),
      ...snapshot.documents.map(({ storagePath }) => ({
        ...objectRef(LEGACY_BUCKET, storagePath),
      })),
    ];
  }
  return [
    ...snapshot.photos.map(({ bucket, storagePath }) => ({
      ...objectRef(bucket, storagePath),
    })),
    ...(snapshot.familyPhoto
      ? [objectRef(snapshot.familyPhoto.bucket, snapshot.familyPhoto.storagePath)]
      : []),
    ...snapshot.materialPhotos.map(({ bucket, storagePath }) => ({
      ...objectRef(bucket, storagePath),
    })),
    ...snapshot.documents.map(({ bucket, storagePath }) => ({
      ...objectRef(bucket, storagePath),
    })),
  ];
}

async function uploadObject(
  supabase: Client,
  bucket: StorageBucket,
  path: string,
  data: Blob,
  contentType: string,
): Promise<void> {
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, data, { contentType, upsert: false });
  if (error) throw error;
}

async function removeObjects(
  supabase: Client,
  objects: StoredObjectRef[],
  logMessage: string,
): Promise<boolean> {
  if (objects.length === 0) return true;
  const pathsByBucket = new Map<StorageBucket, string[]>();
  for (const object of objects) {
    const bucketPaths = pathsByBucket.get(object.bucket) ?? [];
    bucketPaths.push(object.path);
    pathsByBucket.set(object.bucket, bucketPaths);
  }

  let success = true;
  for (const [bucket, paths] of pathsByBucket) {
    try {
      const { error } = await supabase.storage.from(bucket).remove(paths);
      if (error) {
        console.error(logMessage, error.statusCode);
        success = false;
      }
    } catch (error) {
      console.error(
        logMessage,
        error instanceof Error ? error.name : "Unknown error",
      );
      success = false;
    }
  }
  return success;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read a backed-up photo."));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Could not read a backed-up photo."));
    reader.readAsDataURL(blob);
  });
}

async function readDataUrl(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  if (!response.ok) throw new Error("Could not read a local image.");
  return response.blob();
}

export async function uploadProjectBackup(
  supabase: Client,
  projectId: string,
  expectedRevision: number,
  state: ProjectState,
  onProgress: (completed: number, total: number) => void,
): Promise<{ revision: number; cleanupWarning: boolean }> {
  const backupId = crypto.randomUUID();
  const photos: ProjectBackupSnapshotV2["photos"] = [];
  let familyPhoto: ProjectBackupSnapshotV2["familyPhoto"] = null;
  const materialPhotos: ProjectBackupSnapshotV2["materialPhotos"] = [];
  const documents: ProjectBackupSnapshotV2["documents"] = [];
  const uploadedObjects: StoredObjectRef[] = [];
  const totalFiles =
    state.photos.length +
    Number(Boolean(state.familyPhoto)) +
    state.materials.filter((material) => material.photo).length +
    state.documents.length;
  let completedFiles = 0;
  let rpcAttempted = false;
  const { data: previousBackup, error: previousBackupError } = await supabase
    .from("project_state_backups")
    .select("payload")
    .eq("project_id", projectId)
    .maybeSingle();
  if (previousBackupError) throw previousBackupError;
  const previousSnapshot = previousBackup
    ? projectBackupSnapshotSchema.safeParse(previousBackup.payload)
    : null;
  const previousObjects = previousSnapshot?.success
    ? snapshotObjectRefs(previousSnapshot.data)
    : [];

  try {
    for (const [index, rawPhoto] of state.photos.entries()) {
      let photoRecord: unknown;
      try {
        photoRecord = JSON.parse(rawPhoto);
      } catch {
        throw new ProjectBackupError("invalid-snapshot");
      }
      const parsedPhoto = localPhotoSchema.safeParse(photoRecord);
      if (!parsedPhoto.success) throw new ProjectBackupError("invalid-snapshot");
      const photo = await readDataUrl(parsedPhoto.data.data);
      const extension = photo.type.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "jpg";
      const path = `${projectId}/backups/${backupId}/photos/${index}.${extension}`;
      await uploadObject(supabase, "site-media", path, photo, photo.type || "image/jpeg");
      uploadedObjects.push({ bucket: "site-media", path });
      photos.push({ title: parsedPhoto.data.title, bucket: "site-media", storagePath: path });
      completedFiles += 1;
      onProgress(completedFiles, totalFiles);
    }

    if (state.familyPhoto) {
      const photo = await readDataUrl(state.familyPhoto);
      const extension = photo.type.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "jpg";
      const path = `${projectId}/backups/${backupId}/family-photo.${extension}`;
      await uploadObject(supabase, "site-media", path, photo, photo.type || "image/jpeg");
      uploadedObjects.push({ bucket: "site-media", path });
      familyPhoto = { bucket: "site-media", storagePath: path };
      completedFiles += 1;
      onProgress(completedFiles, totalFiles);
    }

    for (const material of state.materials) {
      if (!material.photo) continue;
      const photo = await readDataUrl(material.photo);
      const path = `${projectId}/backups/${backupId}/materials/${material.id}.jpg`;
      await uploadObject(supabase, "material-media", path, photo, photo.type || "image/jpeg");
      uploadedObjects.push({ bucket: "material-media", path });
      materialPhotos.push({ materialId: material.id, bucket: "material-media", storagePath: path });
      completedFiles += 1;
      onProgress(completedFiles, totalFiles);
    }

    for (const metadata of state.documents) {
      const file = await getDocumentFile(metadata.id);
      if (!file) throw new ProjectBackupError("missing-local-document");
      const bucket = metadata.category === "receipt" ? "receipts" : "house-documents";
      const mimeType = inferredMimeType(metadata.fileName, metadata.mimeType);
      const path = `${projectId}/backups/${backupId}/documents/${metadata.id}/${safeFileName(metadata.fileName)}`;
      await uploadObject(supabase, bucket, path, file, mimeType);
      uploadedObjects.push({ bucket, path });
      documents.push({ metadata, bucket, storagePath: path });
      completedFiles += 1;
      onProgress(completedFiles, totalFiles);
    }

    const payload = projectBackupSnapshotSchema.parse({
      version: 2,
      state: stateForBackup(state),
      photos,
      materialPhotos,
      documents,
      familyPhoto,
    });
    rpcAttempted = true;
    const { data: revision, error } = await supabase.rpc("save_project_state_backup", {
      target_project_id: projectId,
      expected_revision: expectedRevision,
      backup_payload: payload,
    });
    if (error) throw error;
    if (typeof revision !== "number") {
      throw new Error("Supabase returned an invalid backup revision.");
    }
    const cleanupWarning = !(await removeObjects(
      supabase,
      previousObjects,
      "Could not remove older backup attachments.",
    ));
    return { revision, cleanupWarning };
  } catch (error) {
    const definiteErrorCode =
      typeof error === "object" && error !== null && "code" in error &&
      typeof error.code === "string"
        ? error.code
        : "";
    const didNotCommit = !rpcAttempted ||
      ["40001", "42501", "22023"].includes(definiteErrorCode);
    if (didNotCommit && uploadedObjects.length > 0) {
      await removeObjects(
        supabase,
        uploadedObjects,
        "Could not clean up incomplete backup attachments.",
      );
    }
    throw error;
  }
}

export async function restoreProjectBackup(
  supabase: Client,
  projectId: string,
  language: ProjectState["language"],
): Promise<{ state: ProjectState; revision: number }> {
  const { data: backup, error } = await supabase
    .from("project_state_backups")
    .select("payload,revision")
    .eq("project_id", projectId)
    .maybeSingle();
  if (error) throw error;
  if (!backup) throw new ProjectBackupError("missing-backup");

  const parsed = projectBackupSnapshotSchema.safeParse(backup.payload);
  if (!parsed.success) {
    console.error("Cloud backup did not match the supported format.", parsed.error);
    throw new ProjectBackupError("invalid-snapshot");
  }

  const photoReferences = parsed.data.version === 1
    ? parsed.data.photos.map((storagePath) => ({
        title: "",
        bucket: LEGACY_BUCKET,
        storagePath,
      }))
    : parsed.data.photos;
  const photos: string[] = [];
  for (const reference of photoReferences) {
    const { data, error: downloadError } = await supabase.storage
      .from(reference.bucket)
      .download(reference.storagePath);
    if (downloadError) throw downloadError;
    photos.push(JSON.stringify({
      title: reference.title,
      data: await readBlobAsDataUrl(data),
    }));
  }

  const materialPhotos: Record<string, string> = {};
  let familyPhoto: string | null = null;
  if (parsed.data.version === 2) {
    if (parsed.data.familyPhoto) {
      const { data, error: downloadError } = await supabase.storage
        .from(parsed.data.familyPhoto.bucket)
        .download(parsed.data.familyPhoto.storagePath);
      if (downloadError) throw downloadError;
      familyPhoto = await readBlobAsDataUrl(data);
    }
    for (const reference of parsed.data.materialPhotos) {
      const { data, error: downloadError } = await supabase.storage
        .from(reference.bucket)
        .download(reference.storagePath);
      if (downloadError) throw downloadError;
      materialPhotos[reference.materialId] = await readBlobAsDataUrl(data);
    }
  }

  const documentReferences = parsed.data.version === 1
    ? parsed.data.documents.map((entry) => ({
        metadata: entry.metadata,
        bucket: LEGACY_BUCKET,
        storagePath: entry.storagePath,
      }))
    : parsed.data.documents;
  const documents: FamilyDocument[] = [];
  for (const entry of documentReferences) {
    const { data, error: downloadError } = await supabase.storage
      .from(entry.bucket)
      .download(entry.storagePath);
    if (downloadError) throw downloadError;
    const file = new File([data], entry.metadata.fileName, {
      type: entry.metadata.mimeType,
    });
    await saveDocumentFile(entry.metadata.id, file);
    documents.push(entry.metadata);
  }

  return {
    state: createRestoredProjectState(
      parsed.data,
      photos,
      documents,
      language,
      projectId,
      backup.revision,
      materialPhotos,
      familyPhoto,
    ),
    revision: backup.revision,
  };
}
