import { readFileSync } from "node:fs";
import { matchNewRows } from "../src/lib/banks/csv.ts";
import { parseNubankCsv } from "../src/lib/banks/nubank.ts";

const text = readFileSync(new URL("../Planilha Exemplo/Nubank_2026-12-13.csv", import.meta.url), "utf8");
const rows = parseNubankCsv(text);
const failures: string[] = [];

function expect(condition: unknown, message: string) {
  if (!condition) failures.push(message);
}

expect(rows.length === 73, `esperava 73 linhas, veio ${rows.length}`);

const iof = rows.filter((row) => row.baseKey.endsWith("|iof de compra internacional|2.02"));
expect(iof.length === 2, `IOF 2,02 repetido: ${iof.length}`);

const paypal = rows.filter((row) => row.description.startsWith("Paypal"));
expect(paypal.length === 2 && paypal.every((row) => row.amount === 57.91), "Paypal duplicado");

const payment = rows.find((row) => row.description === "Pagamento recebido" && row.amount === 1500);
expect(payment?.kind === "settlement", "pagamento recebido deveria ser fatura");

const apple = rows.find((row) => row.description.includes("APPLE.COM/BILL"));
expect(apple?.kind === "refund" && apple.amount === 1.64, `estorno Apple: ${apple?.kind} ${apple?.amount}`);

const parcela = rows.find((row) => row.description.includes("1.266,04") || row.amount === 1266.04);
expect(parcela?.amount === 1266.04, "parcela de 1.266,04");

const first = matchNewRows(rows, []);
expect(first.fresh.length === 73 && first.kept === 0, "primeira importação entra tudo");
const keys = first.fresh.map((row) => row.externalKey);
expect(new Set(keys).size === 73, "chaves únicas na primeira carga");

const second = matchNewRows(rows, keys);
expect(second.fresh.length === 0 && second.kept === 73, "reimportação não cria linha nova");

const partial = matchNewRows(rows, keys.slice(0, 70));
expect(partial.fresh.length === 3 && partial.kept === 70, `parcial: novas ${partial.fresh.length} mantidas ${partial.kept}`);

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("nubank ok", rows.length);
