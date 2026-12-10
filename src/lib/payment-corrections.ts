import type { Payment, ProjectState } from "./project-state";

type PaymentChanges = Pick<Payment, "person" | "amount" | "method" | "date" | "description" | "payer">;

export function updatePayment(state: ProjectState, id: string, changes: PaymentChanges): ProjectState {
  return {
    ...state,
    payments: state.payments.map((payment) =>
      payment.id === id ? { ...payment, ...changes } : payment,
    ),
  };
}

export function removePayment(state: ProjectState, id: string): ProjectState {
  return {
    ...state,
    payments: state.payments.filter((payment) => payment.id !== id),
    contractorEntries: state.contractorEntries.filter((entry) => entry.paymentId !== id),
  };
}
