import type { Kind } from "../types";
import { baseKey, normalizeTitle, parseBrazilianAmount, parseCsv, type BankRow } from "./csv";

export type NubankStored = {
  id: string;
  occurredOn: string;
  description: string;
  amount: number;
  categoryId: string | null;
  personId: string | null;
};

export type NubankFix = {
  deleteIds: string[];
  updates: { id: string; description: string; categoryId?: string | null; personId?: string | null }[];
};

type AliasKind = "generic-iof" | "named-iof" | "credito" | "estorno" | "plain";

function aliasKind(description: string): AliasKind {
  const title = normalizeTitle(description);
  if (title === "iof de compra internacional") return "generic-iof";
  if (title.startsWith("iof de ")) return "named-iof";
  if (/^cr[eé]dito de\s+/.test(title)) return "credito";
  if (/^estorno de\s+/.test(title)) return "estorno";
  return "plain";
}

function family(description: string) {
  const kind = aliasKind(description);
  if (kind === "generic-iof" || kind === "named-iof") return "iof";
  if (kind === "credito" || kind === "estorno") {
    const title = normalizeTitle(description);
    const merchant = title
      .replace(/^cr[eé]dito de\s+/, "")
      .replace(/^estorno de\s+/, "")
      .replace(/["“”]/g, "")
      .replace(/\s*\([^)]*\)\s*$/, "")
      .trim();
    return `ajuste:${merchant}`;
  }
  return normalizeTitle(description);
}

export function nubankChargeKey(occurredOn: string, description: string, amount: number) {
  return `nubank|${occurredOn.slice(0, 10)}|${family(description)}|${Math.abs(amount).toFixed(2)}`;
}

const emptyFix = (): NubankFix => ({ deleteIds: [], updates: [] });

export function collapseNubankAliases(rows: NubankStored[]): NubankFix {
  const groups = new Map<string, NubankStored[]>();
  for (const row of rows) {
    if (aliasKind(row.description) === "plain") continue;
    const key = nubankChargeKey(row.occurredOn, row.description, row.amount);
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }

  const fix = emptyFix();
  for (const group of groups.values()) {
    const fresh = group.filter((row) => {
      const kind = aliasKind(row.description);
      return kind === "named-iof" || kind === "estorno";
    });
    const stale = group.filter((row) => {
      const kind = aliasKind(row.description);
      return kind === "generic-iof" || kind === "credito";
    });
    const pairs = Math.min(fresh.length, stale.length);
    for (let index = 0; index < pairs; index += 1) {
      const oldRow = stale[index];
      const newRow = fresh[index];
      if (oldRow.categoryId && !newRow.categoryId) {
        fix.updates.push({
          id: oldRow.id,
          description: newRow.description,
          categoryId: oldRow.categoryId,
          personId: oldRow.personId ?? newRow.personId,
        });
        fix.deleteIds.push(newRow.id);
      } else {
        if ((!newRow.categoryId && oldRow.categoryId) || (!newRow.personId && oldRow.personId)) {
          fix.updates.push({
            id: newRow.id,
            description: newRow.description,
            categoryId: newRow.categoryId ?? oldRow.categoryId,
            personId: newRow.personId ?? oldRow.personId,
          });
        }
        fix.deleteIds.push(oldRow.id);
      }
    }
  }
  return fix;
}

export function alignNubankTitles(existing: NubankStored[], fileRows: BankRow[]) {
  const byKey = new Map<string, NubankStored[]>();
  for (const row of existing) {
    const key = nubankChargeKey(row.occurredOn, row.description, row.amount);
    const list = byKey.get(key) ?? [];
    list.push(row);
    byKey.set(key, list);
  }
  const seen = new Map<string, number>();
  const updates: { id: string; description: string }[] = [];
  for (const fileRow of fileRows) {
    const index = seen.get(fileRow.chargeKey) ?? 0;
    seen.set(fileRow.chargeKey, index + 1);
    const current = byKey.get(fileRow.chargeKey)?.[index];
    if (current && aliasKind(current.description) !== "plain" && current.description !== fileRow.description) {
      updates.push({ id: current.id, description: fileRow.description });
    }
  }
  return updates;
}

function kindFor(title: string, signed: number): Kind {
  if (signed < 0) {
    return title.toLocaleLowerCase("pt-BR").includes("pagamento recebido") ? "settlement" : "refund";
  }
  return "expense";
}

export function parseNubankCsv(text: string): BankRow[] {
  const table = parseCsv(text);
  const header = table[0]?.map((cell) => cell.trim().toLocaleLowerCase("pt-BR")) ?? [];
  if (header[0] !== "date" || header[1] !== "title" || header[2] !== "amount") {
    throw new Error("Este arquivo não está no formato do Nubank. O cabeçalho esperado é date, title, amount.");
  }

  const rows: BankRow[] = [];
  for (const cells of table.slice(1)) {
    const occurredOn = (cells[0] ?? "").trim();
    const description = (cells[1] ?? "").trim();
    const signed = parseBrazilianAmount(cells[2] ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) || !description || signed == null || signed === 0) {
      continue;
    }
    const amount = Math.abs(signed);
    rows.push({
      occurredOn,
      description,
      amount,
      kind: kindFor(description, signed),
      baseKey: baseKey("nubank", occurredOn, description, amount),
      chargeKey: nubankChargeKey(occurredOn, description, amount),
    });
  }
  return rows;
}
