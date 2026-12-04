export type Kind = "expense" | "income" | "refund" | "settlement";
export type Status = "pending" | "paid";

export type Person = {
  id: string;
  name: string;
  is_self: boolean;
  color: string;
  sort_order: number;
};

export type Category = {
  id: string;
  name: string;
  group_name: string;
  color: string;
  archived: boolean;
  sort_order: number;
};

export type Method = {
  id: string;
  name: string;
  sort_order: number;
};

export type Recurring = {
  id: string;
  description: string;
  amount: number;
  kind: "expense" | "income";
  category_id: string | null;
  person_id: string | null;
  payment_method_id: string | null;
  day_of_month: number;
  active: boolean;
};

export type Vault = {
  id: string;
  name: string;
  target_amount: number;
  due_year: number;
  due_month: number;
  color: string;
};

export type VaultDeposit = {
  id: string;
  vault_id: string;
  year: number;
  month: number;
  amount: number;
};

export type Tx = {
  id: string;
  occurred_on: string;
  description: string;
  amount: number;
  kind: Kind;
  category_id: string | null;
  person_id: string | null;
  payment_method_id: string | null;
  status: Status;
  reimbursed: boolean;
  notes: string;
  recurring_id: string | null;
  source: string;
  external_key: string | null;
};

export type TxInput = Omit<Tx, "id">;

export const KIND_LABEL: Record<Kind, string> = {
  expense: "Despesa",
  income: "Entrada",
  refund: "Estorno",
  settlement: "Pagamento de fatura",
};

export function statusLabel(kind: Kind, status: Status) {
  if (kind === "income") return status === "paid" ? "Recebido" : "Previsto";
  return status === "paid" ? "Pago" : "A pagar";
}
