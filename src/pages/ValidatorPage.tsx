import { useMemo, useState } from "react";
import { summarize } from "../lib/calc";
import { cycleBounds, cycleLabel, inCycle } from "../lib/cycle";
import { useFinance } from "../lib/finance";
import { formatDate, formatMoney, monthTitle, shiftMonth } from "../lib/money";
import { usePeriod } from "../lib/period";
import type { Tx } from "../lib/types";
import { KIND_LABEL } from "../lib/types";

function signedAmount(tx: Tx) {
  if (tx.kind === "refund" || tx.kind === "settlement") return -tx.amount;
  return tx.amount;
}

export function ValidatorPage() {
  const finance = useFinance();
  const { year, month, setPeriod } = usePeriod();
  const [methodId, setMethodId] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const periodKey = `${year}-${month}-${finance.closingDay ?? "mes"}`;
  const [seenPeriod, setSeenPeriod] = useState(periodKey);
  if (seenPeriod !== periodKey) {
    setSeenPeriod(periodKey);
    setPicked(new Set());
  }

  const bounds = useMemo(
    () => cycleBounds(year, month, finance.closingDay),
    [year, month, finance.closingDay],
  );
  const rows = useMemo(
    () => finance.transactions
      .filter((tx) => inCycle(tx.occurred_on, year, month, finance.closingDay))
      .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on) || a.description.localeCompare(b.description, "pt-BR")),
    [finance.transactions, year, month, finance.closingDay],
  );
  const summary = useMemo(
    () => summarize(rows, finance.people, finance.categories, finance.methods),
    [rows, finance.people, finance.categories, finance.methods],
  );
  const visible = methodId ? rows.filter((tx) => tx.payment_method_id === methodId) : rows;
  const categories = useMemo(() => new Map(finance.categories.map((category) => [category.id, category])), [finance.categories]);
  const people = useMemo(() => new Map(finance.people.map((person) => [person.id, person])), [finance.people]);
  const methods = useMemo(() => new Map(finance.methods.map((method) => [method.id, method])), [finance.methods]);

  const sum = visible.reduce((total, tx) => total + (picked.has(tx.id) ? signedAmount(tx) : 0), 0);
  const marked = visible.filter((tx) => picked.has(tx.id)).length;
  const credit = summary.byMethod.find((row) => row.name === "Crédito")?.total ?? 0;

  function move(delta: number) {
    const next = shiftMonth(year, month, delta);
    setPeriod(next.year, next.month);
  }

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function markVisible() {
    setPicked((current) => {
      const next = new Set(current);
      for (const tx of visible) next.add(tx.id);
      return next;
    });
  }

  return (
    <section className="page">
      <header className="month-bar">
        <div className="month-nav">
          <button type="button" className="ghost" onClick={() => move(-1)} aria-label="Fatura anterior">←</button>
          <div>
            <h1>Validar {monthTitle(year, month)}</h1>
            <p className="cycle-note">{cycleLabel(bounds.start, bounds.end, finance.closingDay)}</p>
          </div>
          <button type="button" className="ghost" onClick={() => move(1)} aria-label="Próxima fatura">→</button>
        </div>
        <div className="month-actions">
          <label className="closing-day">
            Fecha dia
            <select
              aria-label="Dia de fechamento da fatura"
              value={finance.closingDay ?? ""}
              onChange={(event) => void finance.setClosingDay(event.target.value ? Number(event.target.value) : null)}
            >
              <option value="">Mês corrido</option>
              {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                <option key={day} value={day}>{day}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="validator-board">
        <article className="stat emphasis">
          <span className="label">Soma marcada</span>
          <strong className="value">{formatMoney(sum)}</strong>
          <span className="hint">{marked} de {visible.length} lançamentos</span>
        </article>
        <article className="stat">
          <span className="label">Gastos da fatura</span>
          <strong className="value">{formatMoney(summary.spent)}</strong>
          <span className="hint">Crédito {formatMoney(credit)}</span>
        </article>
        <div className="validator-tools">
          <select aria-label="Forma na validação" value={methodId} onChange={(event) => setMethodId(event.target.value)}>
            <option value="">Todas as formas</option>
            {finance.methods.map((method) => (
              <option key={method.id} value={method.id}>{method.name}</option>
            ))}
          </select>
          <button type="button" className="ghost" onClick={markVisible}>Marcar estes</button>
          <button type="button" className="ghost" onClick={() => setPicked(new Set())}>Limpar</button>
        </div>
      </div>
      <p className="logic-note">Marque o que entra na conta. Estorno e pagamento de fatura diminuem a soma.</p>

      {finance.loading && <p className="empty">Carregando lançamentos…</p>}
      {!finance.loading && visible.length === 0 && <p className="empty">Nenhum lançamento nesta fatura.</p>}
      <div className="validator-list">
        {visible.map((tx) => {
          const on = picked.has(tx.id);
          const amount = signedAmount(tx);
          const category = categories.get(tx.category_id ?? "");
          const person = people.get(tx.person_id ?? "");
          const method = methods.get(tx.payment_method_id ?? "");
          return (
            <label key={tx.id} className={on ? "validator-row on" : "validator-row"}>
              <input type="checkbox" checked={on} onChange={() => toggle(tx.id)} />
              <time>{formatDate(tx.occurred_on)}</time>
              <span>
                <strong>{tx.description || "Sem descrição"}</strong>
                <span className="tx-meta">
                  {category?.name ?? (tx.kind === "expense" ? "Sem categoria" : KIND_LABEL[tx.kind])}
                  {" · "}{person?.name ?? "—"}
                  {" · "}{method?.name ?? "—"}
                </span>
              </span>
              <strong className={amount < 0 ? "minus" : ""}>{formatMoney(amount)}</strong>
            </label>
          );
        })}
      </div>
    </section>
  );
}
