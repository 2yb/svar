import { z } from "zod";
import { createInitialJourney } from "@/lib/construction-journey";
import type { FamilyDocument } from "@/lib/family-records";
import type { Language } from "@/lib/translations";

export const STORAGE_KEY = "svarp-family-ledger-v1";

export const expenseCategorySchema = z.enum([
  "contractor",
  "labor",
  "cement",
  "steel",
  "sand",
  "bricks",
  "aggregate",
  "plumbing",
  "electrical",
  "tiles",
  "paint",
  "doors",
  "woodwork",
  "transport",
  "equipment",
  "engineer",
  "architect",
  "miscellaneous",
]);

export type Category = z.infer<typeof expenseCategorySchema>;

const expenseSchema = z.object({
  id: z.string(),
  title: z.string(),
  amount: z.number().finite(),
  category: expenseCategorySchema,
  person: z.string(),
  date: z.string(),
});

const paymentSchema = z.object({
  id: z.string(),
  person: z.string(),
  amount: z.number().finite(),
  method: z.string(),
  date: z.string(),
  description: z.string().default(""),
  payer: z.string().max(200).default(""),
  advance: z.boolean().default(false),
  contractorLedger: z.boolean().default(false),
});

const contractorLabourSchema = z.object({
  id: z.string(),
  person: z.string().min(1),
  count: z.number().int().positive(),
  amount: z.number().finite().positive(),
  date: z.string(),
  description: z.string(),
});

const contractorEntrySchema = z.object({
  id: z.string(),
  person: z.string().min(1),
  date: z.string(),
  createdAt: z.string(),
  advance: z.number().finite().nonnegative(),
  labourCount: z.number().int().nonnegative().nullable(),
  workAmount: z.number().finite().nonnegative().nullable(),
  description: z.string(),
  paymentId: z.string().nullable(),
});

const workUpdateSchema = z.object({
  id: z.string(),
  title: z.string(),
  stage: z.string(),
  date: z.string(),
});

const materialSchema = z.object({
  id: z.string(),
  name: z.string(),
  quantity: z.number().finite(),
  unit: z.string(),
  date: z.string(),
  photo: z.string().nullable().default(null),
});

const budgetChangeSchema = z.object({
  id: z.string(),
  amount: z.number().finite(),
  reason: z.string(),
  date: z.string(),
});

const constructionStatusSchema = z.enum([
  "not_started",
  "in_progress",
  "completed",
  "needs_check",
  "paused",
  "not_applicable",
]);
const verificationStatusSchema = z.enum(["unverified", "pending", "verified"]);
const nullableNumberSchema = z.number().finite().nullable();
const nullableDateSchema = z.string().nullable();

const progressUpdateSchema = z.object({
  id: z.string(),
  updateDate: z.string(),
  quantityCompleted: nullableNumberSchema,
  status: constructionStatusSchema,
  description: z.string(),
  reportedBy: z.string(),
  verificationStatus: verificationStatusSchema,
  verifiedBy: z.string().nullable(),
  verifiedAt: z.string().nullable(),
});

const constructionActivitySchema = z.object({
  id: z.string(),
  nameHi: z.string(),
  nameEn: z.string(),
  explanationHi: z.string(),
  explanationEn: z.string(),
  whyHi: z.string(),
  whyEn: z.string(),
  importance: z.enum(["normal", "critical"]),
  status: constructionStatusSchema,
  notApplicableReason: z.string(),
  unit: z.string().nullable(),
  plannedQuantity: nullableNumberSchema,
  completedQuantity: nullableNumberSchema,
  weight: nullableNumberSchema,
  plannedStartDate: nullableDateSchema,
  actualStartDate: nullableDateSchema,
  plannedEndDate: nullableDateSchema,
  actualEndDate: nullableDateSchema,
  responsiblePerson: z.string(),
  relatedExpenseIds: z.array(z.string()),
  relatedMaterialIds: z.array(z.string()),
  photoIds: z.array(z.string()),
  notes: z.string(),
  verificationStatus: verificationStatusSchema,
  verifiedBy: z.string().nullable(),
  verifiedAt: z.string().nullable(),
  updates: z.array(progressUpdateSchema),
  quantityRevisionReason: z.string().nullable(),
});

const constructionStageSchema = z.object({
  id: z.string(),
  templateId: z.string().nullable(),
  nameHi: z.string(),
  nameEn: z.string(),
  descriptionHi: z.string(),
  descriptionEn: z.string(),
  whyHi: z.string(),
  whyEn: z.string(),
  sequence: z.number().int(),
  status: constructionStatusSchema,
  notApplicableReason: z.string(),
  weight: nullableNumberSchema,
  isApplicable: z.boolean(),
  plannedStartDate: nullableDateSchema,
  actualStartDate: nullableDateSchema,
  plannedEndDate: nullableDateSchema,
  actualEndDate: nullableDateSchema,
  familyQuestionsHi: z.array(z.string()),
  familyQuestionsEn: z.array(z.string()),
  engineerCheckRequired: z.boolean(),
  activities: z.array(constructionActivitySchema),
});

const contactSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["family", "contractor", "supplier", "engineer", "architect", "labor", "other"]),
  phone: z.string(),
  whatsapp: z.string(),
  notes: z.string(),
});

const familyMemberSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  relation: z.enum(["self", "brother", "sisterInLaw", "mother", "father"]),
});

const placeSchema = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string(),
  latitude: nullableNumberSchema,
  longitude: nullableNumberSchema,
  category: z.string(),
}).refine(
  (place) =>
    (place.latitude === null) === (place.longitude === null) &&
    (place.latitude === null || (place.latitude >= -90 && place.latitude <= 90)) &&
    (place.longitude === null || (place.longitude >= -180 && place.longitude <= 180)),
);

const documentSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.enum(["receipt", "plan", "contract", "other"]),
  fileName: z.string(),
  mimeType: z.string(),
  size: z.number().int().positive().max(20 * 1024 * 1024),
  date: z.string(),
});

export const projectStateSchema = z.object({
  language: z.enum(["hi", "en"]),
  projectName: z.string(),
  city: z.string(),
  plotSize: z.string(),
  orientation: z.enum(["north", "other"]),
  constructionType: z.enum(["gPlusOne", "other"]),
  budget: nullableNumberSchema,
  budgetReason: z.string(),
  budgetHistory: z.array(budgetChangeSchema),
  expenses: z.array(expenseSchema),
  payments: z.array(paymentSchema),
  contractorLabour: z.array(contractorLabourSchema).default(() => []),
  contractorEntries: z.array(contractorEntrySchema).default(() => []),
  workersToday: nullableNumberSchema,
  materials: z.array(materialSchema),
  updates: z.array(workUpdateSchema),
  places: z.array(placeSchema),
  photos: z.array(z.string()),
  familyMembers: z.array(familyMemberSchema).default(() => []),
  familyPhoto: z.string().nullable().default(null),
  journey: z.array(constructionStageSchema),
  contacts: z.array(contactSchema),
  documents: z.array(documentSchema),
  cloudProjectId: z.string().nullable(),
  cloudRevision: z.number().int().nonnegative(),
});

export type ProjectState = z.infer<typeof projectStateSchema>;
export type Expense = z.infer<typeof expenseSchema>;
export type Payment = z.infer<typeof paymentSchema>;
export type ContractorLabour = z.infer<typeof contractorLabourSchema>;
export type ContractorEntry = z.infer<typeof contractorEntrySchema>;
export type WorkUpdate = z.infer<typeof workUpdateSchema>;
export type Material = z.infer<typeof materialSchema>;
export type BudgetChange = z.infer<typeof budgetChangeSchema>;
export type FamilyMember = z.infer<typeof familyMemberSchema>;

const backupStateSchema = projectStateSchema.omit({
  language: true,
  photos: true,
  familyPhoto: true,
  documents: true,
  cloudProjectId: true,
  cloudRevision: true,
}).extend({
  materials: z.array(materialSchema.omit({ photo: true })),
});

const legacyProjectBackupSnapshotSchema = z.object({
  version: z.literal(1),
  state: backupStateSchema,
  photos: z.array(z.string()),
  documents: z.array(z.object({
    metadata: documentSchema,
    storagePath: z.string().min(1),
  })),
});

const projectBackupSnapshotV2Schema = z.object({
  version: z.literal(2),
  state: backupStateSchema,
  photos: z.array(z.object({
    title: z.string(),
    bucket: z.literal("site-media"),
    storagePath: z.string().min(1),
  })),
  materialPhotos: z.array(z.object({
    materialId: z.string(),
    bucket: z.literal("material-media"),
    storagePath: z.string().min(1),
  })),
  documents: z.array(z.object({
    metadata: documentSchema,
    bucket: z.enum(["receipts", "house-documents"]),
    storagePath: z.string().min(1),
  })),
  familyPhoto: z.object({
    bucket: z.literal("site-media"),
    storagePath: z.string().min(1),
  }).nullable().optional(),
});

export const projectBackupSnapshotSchema = z.discriminatedUnion("version", [
  legacyProjectBackupSnapshotSchema,
  projectBackupSnapshotV2Schema,
]);

export type ProjectBackupSnapshot = z.infer<typeof projectBackupSnapshotSchema>;
export type ProjectBackupSnapshotV2 = z.infer<typeof projectBackupSnapshotV2Schema>;

export function createInitialProjectState(): ProjectState {
  return {
    language: "hi",
    projectName: "SVAR House",
    city: "Bettiah, Bihar",
    plotSize: "60 × 34",
    orientation: "north",
    constructionType: "gPlusOne",
    budget: null,
    budgetReason: "",
    budgetHistory: [],
    expenses: [],
    payments: [],
    contractorLabour: [],
    contractorEntries: [],
    workersToday: null,
    materials: [],
    updates: [],
    places: [],
    photos: [],
    familyMembers: [],
    familyPhoto: null,
    journey: createInitialJourney(),
    contacts: [],
    documents: [],
    cloudProjectId: null,
    cloudRevision: 0,
  };
}

export function createRestoredProjectState(
  snapshot: ProjectBackupSnapshot,
  photos: string[],
  documents: FamilyDocument[],
  language: Language,
  projectId: string,
  revision: number,
  materialPhotos: Record<string, string> = {},
  familyPhoto: string | null = null,
): ProjectState {
  return projectStateSchema.parse({
    ...snapshot.state,
    projectName: snapshot.state.projectName.replace(/SVARP/g, "SVAR"),
    materials: snapshot.state.materials.map((material) => ({
      ...material,
      photo: materialPhotos[material.id] ?? null,
    })),
    language,
    photos,
    familyPhoto,
    documents,
    cloudProjectId: projectId,
    cloudRevision: revision,
  });
}
