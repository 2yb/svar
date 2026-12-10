import assert from "node:assert/strict";
import test from "node:test";
import { removePayment, updatePayment } from "./payment-corrections.ts";

const payment = {
  id: "p1", person: "ArunJi", amount: 1000, method: "cash", date: "2026-01-01",
  description: "Work", payer: "", advance: true, contractorLedger: true,
};
const entry = { id: "c1", paymentId: "p1", date: "2026-01-01", advance: 500, description: "Work" };

test("editing preserves payment flags and leaves linked manual contractor balances unchanged", () => {
  const state = { payments: [payment], contractorEntries: [entry] };
  const changes = { person: "ArunJi", amount: 1500, method: "upi", date: "2026-01-02", description: "Corrected", payer: "Ak" };
  const result = updatePayment(state, "p1", changes);
  assert.deepEqual(result.payments[0], { ...payment, ...changes });
  assert.deepEqual(result.contractorEntries, [entry]);
  assert.equal(state.payments[0].amount, 1000);
});

test("deleting a payment also deletes only its linked contractor updates", () => {
  const otherPayment = { ...payment, id: "p2" };
  const laterEntry = { ...entry, id: "c2", paymentId: "p2", advance: 900 };
  const manualEntry = { ...entry, id: "c3", paymentId: null, advance: 300 };
  const state = { payments: [payment, otherPayment], contractorEntries: [entry, laterEntry, manualEntry] };
  const result = removePayment(state, "p1");
  assert.deepEqual(result.payments, [otherPayment]);
  assert.deepEqual(result.contractorEntries, [laterEntry, manualEntry]);
});
