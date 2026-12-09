import type { Category, Method, Person, Tx } from "./types";

export type Summary = {
  spent: number;
  ownSpent: number;
  pending: number;
  income: number;
  incomePending: number;
  receivable: number;
  balance: number;
  byCategory: { name: string; color: string; total: number }[];
  byPerson: { name: string; color: string; total: number; receivable: number; isSelf: boolean }[];
  byMethod: { name: string; total: number }[];
};

export function inMonth(iso: string, year: number, month: number) {
  const [y, m] = iso.split("-").map(Number);
  return y === year && m === month;
}

export function summarize(rows: Tx[], people: Person[], categories: Category[], methods: Method[]): Summary {
  const peopleById = new Map(people.map((person) => [person.id, person]));
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const methodsById = new Map(methods.map((method) => [method.id, method]));

  let spent = 0;
  let ownSpent = 0;
  let pending = 0;
  let income = 0;
  let incomePending = 0;
  let receivable = 0;

  const byCategory = new Map<string, { name: string; color: string; total: number }>();
  const byPerson = new Map<string, { name: string; color: string; total: number; receivable: number; isSelf: boolean }>();
  const byMethod = new Map<string, { name: string; total: number }>();

  for (const tx of rows) {
    const person = tx.person_id ? peopleById.get(tx.person_id) : undefined;
    const isSelf = !person || person.is_self;

    if (tx.kind === "income") {
      income += tx.amount;
      if (tx.status === "pending") incomePending += tx.amount;
    }

    if (tx.status === "pending") {
      if (tx.kind === "expense") pending += tx.amount;
      if (tx.kind === "refund" || tx.kind === "settlement") pending -= tx.amount;
    }

    const sign = tx.kind === "expense" ? 1 : tx.kind === "refund" ? -1 : 0;
    if (sign === 0) continue;

    const value = sign * tx.amount;
    spent += value;
    if (isSelf) ownSpent += value;
    else if (!tx.reimbursed) receivable += value;

    const category = tx.category_id ? categoriesById.get(tx.category_id) : undefined;
    const categoryKey = category?.id ?? "none";
    const categoryBucket = byCategory.get(categoryKey) ?? {
      name: category?.name ?? "Sem categoria",
      color: category?.color ?? "#8a8175",
      total: 0,
    };
    categoryBucket.total += value;
    byCategory.set(categoryKey, categoryBucket);

    const personKey = person?.id ?? "self";
    const personBucket = byPerson.get(personKey) ?? {
      name: person?.name ?? "Matheus",
      color: person?.color ?? "#1f6b4a",
      total: 0,
      receivable: 0,
      isSelf,
    };
    personBucket.total += value;
    if (!isSelf && !tx.reimbursed) personBucket.receivable += value;
    byPerson.set(personKey, personBucket);

    const method = tx.payment_method_id ? methodsById.get(tx.payment_method_id) : undefined;
    const methodKey = method?.id ?? "none";
    const methodBucket = byMethod.get(methodKey) ?? { name: method?.name ?? "Sem forma", total: 0 };
    methodBucket.total += value;
    byMethod.set(methodKey, methodBucket);
  }

  const keep = <T extends { total: number }>(items: T[]) =>
    items.filter((item) => Math.abs(item.total) >= 0.005).sort((a, b) => b.total - a.total);

  return {
    spent,
    ownSpent,
    pending,
    income,
    incomePending,
    receivable,
    balance: income - spent + receivable,
    byCategory: keep([...byCategory.values()]),
    byPerson: keep([...byPerson.values()]),
    byMethod: keep([...byMethod.values()]),
  };
}
