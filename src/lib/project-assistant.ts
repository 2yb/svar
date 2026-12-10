import { z } from "zod";
import type { ProjectState } from "@/lib/project-state";

export function prepareHindiSpeech(text: string): string {
  return text.replace(/\bSVAR\b/gi, "स्वर");
}

const sourceId = z.string().min(1).max(100);
const sourceLabel = z.string().min(1).max(300);
const sourceDate = z.string().max(40).nullable();

const assistantSourceSchema = z.object({
  id: sourceId,
  label: sourceLabel,
  date: sourceDate,
});

const assistantPointSchema = z.object({
  text: z.string().min(1).max(1200),
  sourceIds: z.array(sourceId).max(10),
});

export const projectAssistantContextSchema = z.object({
  project: z.object({
    name: z.string().max(200),
    city: z.string().max(200),
    plotSize: z.string().max(100),
    orientation: z.string().max(100),
    constructionType: z.string().max(100),
    budget: z.number().finite().nullable(),
    budgetReason: z.string().max(1500),
    workersToday: z.number().finite().nullable(),
    photosCount: z.number().int().nonnegative(),
  }),
  budgetHistory: z.array(z.object({
    id: sourceId,
    amount: z.number().finite(),
    reason: z.string().max(1500),
    date: z.string().max(40),
  })).max(500),
  expenses: z.array(z.object({
    id: sourceId,
    title: z.string().max(300),
    amount: z.number().finite(),
    category: z.string().max(100),
    person: z.string().max(200),
    date: z.string().max(40),
  })).max(1000),
  payments: z.array(z.object({
    id: sourceId,
    person: z.string().max(200),
    amount: z.number().finite(),
    method: z.string().max(100),
    date: z.string().max(40),
    description: z.string().max(1500),
  })).max(1000),
  totals: z.object({
    expenses: z.number().finite(),
    payments: z.number().finite(),
    recordedDifference: z.number().finite(),
  }),
  materials: z.array(z.object({
    id: sourceId,
    name: z.string().max(300),
    quantity: z.number().finite(),
    unit: z.string().max(100),
    date: z.string().max(40),
    hasPhoto: z.boolean(),
  })).max(1000),
  updates: z.array(z.object({
    id: sourceId,
    title: z.string().max(1000),
    stage: z.string().max(100),
    date: z.string().max(40),
  })).max(1000),
  places: z.array(z.object({
    id: sourceId,
    name: z.string().max(300),
    category: z.string().max(100),
  })).max(500),
  photos: z.array(z.object({
    id: sourceId,
    title: z.string().max(300),
  })).max(500),
  familyMembers: z.array(z.object({
    id: sourceId,
    name: z.string().max(200),
    relation: z.string().max(100),
  })).max(100),
  contacts: z.array(z.object({
    id: sourceId,
    name: z.string().max(200),
    role: z.string().max(100),
    notes: z.string().max(1500),
  })).max(500),
  documents: z.array(z.object({
    id: sourceId,
    title: z.string().max(300),
    category: z.string().max(100),
    date: z.string().max(40),
  })).max(500),
  constructionStages: z.array(z.object({
    id: sourceId,
    name: z.string().max(300),
    status: z.string().max(100),
    plannedStartDate: z.string().max(40).nullable(),
    actualStartDate: z.string().max(40).nullable(),
    plannedEndDate: z.string().max(40).nullable(),
    actualEndDate: z.string().max(40).nullable(),
    activities: z.array(z.object({
      id: sourceId,
      name: z.string().max(300),
      status: z.string().max(100),
      plannedQuantity: z.number().finite().nullable(),
      completedQuantity: z.number().finite().nullable(),
      unit: z.string().max(100).nullable(),
      responsiblePerson: z.string().max(200),
      notes: z.string().max(1500),
      updates: z.array(z.object({
        id: sourceId,
        date: z.string().max(40),
        status: z.string().max(100),
        quantityCompleted: z.number().finite().nullable(),
        description: z.string().max(1000),
        reportedBy: z.string().max(200),
        verificationStatus: z.string().max(100),
        verifiedBy: z.string().max(200).nullable(),
      })).max(500),
    })).max(1000),
  })).max(200),
}).strict();

export type ProjectAssistantContext = z.infer<
  typeof projectAssistantContextSchema
>;

export const projectAssistantRequestSchema = z.object({
  mode: z.enum(["summary", "chat"]),
  context: projectAssistantContextSchema,
  question: z.string().trim().min(1).max(1000).optional(),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    text: z.string().min(1).max(2000),
  })).max(10).default([]),
}).strict().superRefine((request, context) => {
  if (request.mode === "chat" && !request.question) {
    context.addIssue({
      code: "custom",
      message: "A question is required for chat.",
      path: ["question"],
    });
  }
});

export const projectAssistantSummarySchema = z.object({
  summary: assistantPointSchema,
  progress: z.array(assistantPointSchema).max(8),
  goingWell: z.array(assistantPointSchema).max(8),
  attention: z.array(assistantPointSchema).max(8),
  nextActions: z.array(z.object({
    text: z.string().min(1).max(1000),
    owner: z.string().max(200).nullable(),
    sourceIds: z.array(sourceId).max(10),
  })).max(8),
  spokenSummary: z.string().min(1).max(2500),
});

export const projectAssistantChatSchema = z.object({
  answer: z.string().min(1).max(4000),
  sourceIds: z.array(sourceId).max(15),
});

export type ProjectAssistantSummary = z.infer<
  typeof projectAssistantSummarySchema
>;
export type ProjectAssistantChatResponse = z.infer<
  typeof projectAssistantChatSchema
>;
export type ProjectAssistantSource = z.infer<typeof assistantSourceSchema>;

const cleanText = (value: string, maximumLength = 1500) =>
  value
    .replace(/(?:\+?91[\s().-]*)?[6-9](?:[\s().-]*\d){9}/g, "[phone number removed]")
    .slice(0, maximumLength);

function getPhotoTitle(photo: string, index: number): string {
  try {
    const parsed: unknown = JSON.parse(photo);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "title" in parsed &&
      typeof parsed.title === "string"
    ) {
      return cleanText(parsed.title, 300);
    }
  } catch {
    return `Photo ${index + 1}`;
  }
  return `Photo ${index + 1}`;
}

export function createProjectAssistantContext(
  data: ProjectState,
): ProjectAssistantContext {
  const expensesTotal = data.expenses.reduce((total, item) => total + item.amount, 0);
  const paymentsTotal = data.payments.reduce((total, item) => total + item.amount, 0);

  return projectAssistantContextSchema.parse({
    project: {
      name: cleanText(data.projectName, 200),
      city: cleanText(data.city, 200),
      plotSize: cleanText(data.plotSize, 100),
      orientation: cleanText(data.orientation, 100),
      constructionType: cleanText(data.constructionType, 100),
      budget: data.budget,
      budgetReason: cleanText(data.budgetReason),
      workersToday: data.workersToday,
      photosCount: data.photos.length,
    },
    budgetHistory: data.budgetHistory.map((item) => ({
      id: item.id,
      amount: item.amount,
      reason: cleanText(item.reason),
      date: cleanText(item.date, 40),
    })),
    expenses: data.expenses.map((item) => ({
      id: item.id,
      title: cleanText(item.title, 300),
      amount: item.amount,
      category: cleanText(item.category, 100),
      person: cleanText(item.person, 200),
      date: cleanText(item.date, 40),
    })),
    payments: data.payments.map((item) => ({
      id: item.id,
      person: cleanText(item.person, 200),
      amount: item.amount,
      method: cleanText(item.method, 100),
      date: cleanText(item.date, 40),
      description: cleanText(item.description),
    })),
    materials: data.materials.map((item) => ({
      id: item.id,
      name: cleanText(item.name, 300),
      quantity: item.quantity,
      unit: cleanText(item.unit, 100),
      date: cleanText(item.date, 40),
      hasPhoto: Boolean(item.photo),
    })),
    updates: data.updates.map((item) => ({
      id: item.id,
      title: cleanText(item.title, 1000),
      stage: cleanText(item.stage, 100),
      date: cleanText(item.date, 40),
    })),
    places: data.places.map((item) => ({
      id: item.id,
      name: cleanText(item.name, 300),
      category: cleanText(item.category, 100),
    })),
    photos: data.photos.map((photo, index) => ({
      id: `photo-${index + 1}`,
      title: getPhotoTitle(photo, index),
    })),
    familyMembers: data.familyMembers.map((member, index) => ({
      id: `family-member-${index + 1}`,
      name: cleanText(member.name, 200),
      relation: cleanText(member.relation, 100),
    })),
    contacts: data.contacts.map((contact) => ({
      id: contact.id,
      name: cleanText(contact.name, 200),
      role: cleanText(contact.kind, 100),
      notes: cleanText(contact.notes),
    })),
    documents: data.documents.map((document) => ({
      id: document.id,
      title: cleanText(document.title, 300),
      category: cleanText(document.category, 100),
      date: cleanText(document.date, 40),
    })),
    constructionStages: data.journey.map((stage) => ({
      id: stage.id,
      name: cleanText(stage.nameHi || stage.nameEn, 300),
      status: cleanText(stage.status, 100),
      plannedStartDate: stage.plannedStartDate,
      actualStartDate: stage.actualStartDate,
      plannedEndDate: stage.plannedEndDate,
      actualEndDate: stage.actualEndDate,
      activities: stage.activities.map((activity) => ({
        id: activity.id,
        name: cleanText(activity.nameHi || activity.nameEn, 300),
        status: cleanText(activity.status, 100),
        plannedQuantity: activity.plannedQuantity,
        completedQuantity: activity.completedQuantity,
        unit: activity.unit ? cleanText(activity.unit, 100) : null,
        responsiblePerson: cleanText(activity.responsiblePerson, 200),
        notes: cleanText(activity.notes),
        updates: activity.updates.map((update) => ({
          id: update.id,
          date: cleanText(update.updateDate, 40),
          status: cleanText(update.status, 100),
          quantityCompleted: update.quantityCompleted,
          description: cleanText(update.description, 1000),
          reportedBy: cleanText(update.reportedBy, 200),
          verificationStatus: cleanText(update.verificationStatus, 100),
          verifiedBy: update.verifiedBy ? cleanText(update.verifiedBy, 200) : null,
        })),
      })),
    })),
    totals: {
      expenses: expensesTotal,
      payments: paymentsTotal,
      recordedDifference: expensesTotal - paymentsTotal,
    },
  });
}

export function getProjectAssistantSources(
  context: ProjectAssistantContext,
): ProjectAssistantSource[] {
  const sources: ProjectAssistantSource[] = [];
  const addSource = (id: string, label: string, date: string | null = null) => {
    sources.push({
      id: cleanText(id, 100),
      label: cleanText(label, 300),
      date: date ? cleanText(date, 40) : null,
    });
  };

  addSource("financial-totals", "Expense and payment totals");
  addSource("site-attendance", "Today's worker count");
  addSource("photo-count", "Saved site photos");

  for (const item of context.budgetHistory) {
    addSource(item.id, `Budget change: ${item.reason}`, item.date);
  }
  for (const item of context.expenses) {
    addSource(item.id, `Expense: ${item.title}`, item.date);
  }
  for (const item of context.payments) {
    addSource(item.id, `Payment to ${item.person}`, item.date);
  }
  for (const item of context.materials) {
    addSource(item.id, `Material: ${item.name}`, item.date);
  }
  for (const item of context.updates) {
    addSource(item.id, `Work update: ${item.title}`, item.date);
  }
  for (const item of context.places) {
    addSource(item.id, `Place: ${item.name}`);
  }
  for (const item of context.photos) {
    addSource(item.id, `Photo: ${item.title}`);
  }
  for (const item of context.contacts) {
    addSource(item.id, `Contact: ${item.name} (${item.role})`);
  }
  for (const item of context.documents) {
    addSource(item.id, `Document: ${item.title}`, item.date);
  }
  for (const stage of context.constructionStages) {
    addSource(stage.id, `Stage: ${stage.name}`);
    for (const activity of stage.activities) {
      addSource(activity.id, `Activity: ${activity.name}`);
      for (const update of activity.updates) {
        addSource(update.id, `Progress: ${activity.name} - ${update.description}`, update.date);
      }
    }
  }

  return assistantSourceSchema.array().parse(sources);
}
