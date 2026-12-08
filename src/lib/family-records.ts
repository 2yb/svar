export type ContactKind =
  | "family"
  | "contractor"
  | "supplier"
  | "engineer"
  | "architect"
  | "labor"
  | "other";

export type FamilyContact = {
  id: string;
  name: string;
  kind: ContactKind;
  phone: string;
  whatsapp: string;
  notes: string;
};

export type SavedPlace = {
  id: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  category: string;
};

export type FamilyDocument = {
  id: string;
  title: string;
  category: "receipt" | "plan" | "contract" | "other";
  fileName: string;
  mimeType: string;
  size: number;
  date: string;
};

export function normalizePlaces(value: unknown): SavedPlace[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (typeof item === "string" && item.trim()) {
      return [{
        id: `saved-place-${index}`,
        name: item.trim(),
        address: "",
        latitude: null,
        longitude: null,
        category: "other",
      }];
    }
    if (typeof item !== "object" || item === null) return [];
    const place = item as Partial<SavedPlace>;
    if (
      typeof place.id !== "string" ||
      typeof place.name !== "string" ||
      typeof place.address !== "string"
    ) return [];
    const latitude = typeof place.latitude === "number" ? place.latitude : null;
    const longitude = typeof place.longitude === "number" ? place.longitude : null;
    const hasValidCoordinates =
      latitude !== null &&
      longitude !== null &&
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180;
    return [{
      id: place.id,
      name: place.name,
      address: place.address,
      latitude: hasValidCoordinates ? latitude : null,
      longitude: hasValidCoordinates ? longitude : null,
      category: typeof place.category === "string" ? place.category : "other",
    }];
  });
}

const DATABASE_NAME = "svarp-family-files";
const STORE_NAME = "documents";
const DATABASE_VERSION = 1;

type StoredDocument = {
  id: string;
  file: Blob;
};

function openDocumentDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("This browser does not support private document storage."));
      return;
    }

    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open document storage."));
    request.onblocked = () => reject(new Error("Document storage is busy in another tab."));
  });
}

export async function saveDocumentFile(id: string, file: File): Promise<void> {
  const database = await openDocumentDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put({ id, file } satisfies StoredDocument);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not save this document."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not save this document."));
    };
  });
}

export async function getDocumentFile(id: string): Promise<Blob | null> {
  const database = await openDocumentDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(id);
    request.onsuccess = () => {
      database.close();
      const result = request.result as StoredDocument | undefined;
      resolve(result?.file ?? null);
    };
    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error("Could not read this document."));
    };
  });
}

export async function deleteDocumentFile(id: string): Promise<void> {
  const database = await openDocumentDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not remove this document."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not remove this document."));
    };
  });
}
