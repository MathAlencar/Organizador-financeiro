import type { Kind } from "../types";

export type BankId = "nubank";

export type BankRow = {
  occurredOn: string;
  description: string;
  amount: number;
  kind: Kind;
  baseKey: string;
  chargeKey: string;
};

export type BankDraft = BankRow & {
  externalKey: string;
  categoryId: string;
  personId: string;
};

export function normalizeTitle(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === "\"") {
        if (source[index + 1] === "\"") {
          cell += "\"";
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === "\"") {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((item) => item.some((value) => value.trim() !== ""));
}

export function parseBrazilianAmount(raw: string) {
  const trimmed = raw.trim().replace(/\s/g, "");
  if (!trimmed) return null;
  const negative = trimmed.startsWith("-");
  const numeric = trimmed.replace(/-/g, "").replace(/\./g, "").replace(",", ".");
  const value = Number(numeric);
  if (!Number.isFinite(value)) return null;
  const signed = negative ? -value : value;
  return Math.round(signed * 100) / 100;
}

export function baseKey(bank: BankId, occurredOn: string, description: string, amount: number) {
  return `${bank}|${occurredOn}|${normalizeTitle(description)}|${Math.abs(amount).toFixed(2)}`;
}

export function matchNewRows<T extends { chargeKey: string }>(rows: T[], existingChargeKeys: Iterable<string>) {
  const counts = new Map<string, number>();
  for (const key of existingChargeKeys) {
    const bare = key.replace(/#\d+$/, "");
    counts.set(bare, (counts.get(bare) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  const fresh: (T & { externalKey: string })[] = [];
  let kept = 0;

  for (const row of rows) {
    const occurrence = (seen.get(row.chargeKey) ?? 0) + 1;
    seen.set(row.chargeKey, occurrence);
    if (occurrence <= (counts.get(row.chargeKey) ?? 0)) {
      kept += 1;
      continue;
    }
    fresh.push({ ...row, externalKey: `${row.chargeKey}#${occurrence}` });
  }

  return { fresh, kept };
}
