import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { summarize } from "../lib/calc";
import { cycleBounds, cycleSpan, inCycle } from "../lib/cycle";
import { useFinance } from "../lib/finance";
import { formatMoney, monthParam, monthTitle } from "../lib/money";
import { usePeriod } from "../lib/period";

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function YearPage() {
  const finance = useFinance();
  const { year, setPeriod } = usePeriod();
  const navigate = useNavigate();
  const cards = useMemo(
    () => MONTHS.map((month) => {
      const rows = finance.transactions.filter((tx) => inCycle(tx.occurred_on, year, month, finance.closingDay));
      const bounds = cycleBounds(year, month, finance.closingDay);
      return { month, span: cycleSpan(bounds.start, bounds.end, finance.closingDay), ...summarize(rows, finance.people, finance.categories, finance.methods) };
    }),
    [finance.transactions, finance.people, finance.categories, finance.methods, finance.closingDay, year],
  );
  const totals = cards.reduce(
    (acc, card) => ({
      spent: acc.spent + card.spent,
      income: acc.income + card.income,
      balance: acc.balance + card.balance,
      pending: acc.pending + card.pending,
    }),
    { spent: 0, income: 0, balance: 0, pending: 0 },
  );

  if (finance.loading) {
    return <section className="page"><p className="empty">Carregando o ano…</p></section>;
  }

  function openMonth(month: number) {
    setPeriod(year, month);
    navigate(`/?m=${monthParam(year, month)}`);
  }

  return (
    <section className="page">
      <header className="month-bar">
        <div className="month-nav">
          <button type="button" className="ghost" onClick={() => setPeriod(year - 1, 1)}>←</button>
          <h1>{year}</h1>
          <button type="button" className="ghost" onClick={() => setPeriod(year + 1, 1)}>→</button>
        </div>
      </header>
      <div className="stats year-totals">
        <article className="stat"><span className="label">Gastos no ano</span><strong className="value">{formatMoney(totals.spent)}</strong></article>
        <article className="stat"><span className="label">Entradas</span><strong className="value">{formatMoney(totals.income)}</strong></article>
        <article className={`stat emphasis ${totals.balance < 0 ? "bad" : ""}`}><span className="label">Saldo</span><strong className="value">{formatMoney(totals.balance)}</strong></article>
        <article className="stat"><span className="label">Ainda em aberto</span><strong className="value">{formatMoney(totals.pending)}</strong></article>
      </div>
      <div className="year-grid">
        {cards.map((card) => (
          <button key={card.month} type="button" className="year-card" onClick={() => openMonth(card.month)}>
            <span>{monthTitle(year, card.month).replace(` de ${year}`, "")}</span>
            {finance.closingDay ? <small>{card.span}</small> : null}
            <strong className={card.balance < 0 ? "bad-text" : ""}>{formatMoney(card.balance)}</strong>
            <small>Gastos {formatMoney(card.spent)}</small>
            <small>Entradas {formatMoney(card.income)}</small>
            {card.pending > 0 && <em>{formatMoney(card.pending)} em aberto</em>}
          </button>
        ))}
      </div>
    </section>
  );
}
