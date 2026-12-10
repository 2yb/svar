import type { ContractorEntry } from "./project-state";

export const CONTRACTOR_NAME = "ArunJi";

export function latestContractorAdvance(
  entries: ContractorEntry[],
  date: string,
): ContractorEntry | null {
  let latest: ContractorEntry | null = null;
  for (const entry of entries) {
    if (entry.date > date) continue;
    if (!latest || entry.date > latest.date ||
      (entry.date === latest.date && entry.createdAt > latest.createdAt) ||
      (entry.date === latest.date && entry.createdAt === latest.createdAt && entry.id > latest.id)) {
      latest = entry;
    }
  }
  return latest;
}
