import type { Kind } from "../types";
import { baseKey, parseBrazilianAmount, parseCsv, type BankRow } from "./csv";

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
    });
  }
  return rows;
}
