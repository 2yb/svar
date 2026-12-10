import { strict as assert } from "node:assert";
import { test } from "node:test";
import { latestContractorAdvance } from "./contractor-ledger.ts";

test("shows the latest entered amount across old contractor names", () => {
  const entries = [
    { id: "1", person: " Ram ", date: "2026-01-01", createdAt: "2026-01-01T10:00:00Z", advance: 500, workAmount: 100 },
    { id: "2", person: "ram", date: "2026-01-03", createdAt: "2026-01-03T10:00:00Z", advance: 0 },
    { id: "3", person: "Sita", date: "2026-01-02", createdAt: "2026-01-02T10:00:00Z", advance: 250 },
    { id: "4", person: "Ram", date: "2026-01-02", createdAt: "2026-01-04T10:00:00Z", advance: 999 },
  ];
  assert.equal(latestContractorAdvance(entries, "2026-01-02").advance, 999);
  assert.equal(latestContractorAdvance(entries, "2026-01-03").advance, 0);
});

test("uses the last entered update on the same date and ignores future entries", () => {
  const entries = [
    { id: "a", person: "A", date: "2026-01-01", createdAt: "2026-01-01T08:00:00Z", advance: 100 },
    { id: "b", person: "A", date: "2026-01-01", createdAt: "2026-01-01T09:00:00Z", advance: 75.5 },
    { id: "c", person: "A", date: "2026-01-02", createdAt: "2026-01-01T10:00:00Z", advance: 50 },
  ];
  assert.equal(latestContractorAdvance(entries, "2026-01-01").advance, 75.5);
  assert.equal(latestContractorAdvance(entries, "2025-12-31"), null);
});
