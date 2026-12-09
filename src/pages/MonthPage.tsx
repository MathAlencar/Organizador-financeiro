import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { TransactionDialog } from "../components/TransactionDialog";
import { NubankImport } from "../components/NubankImport";
import { summarize } from "../lib/calc";
import { cycleBounds, cycleContaining, cycleLabel, inCycle } from "../lib/cycle";
import { useFinance } from "../lib/finance";
import { formatDate, formatMoney, monthParam, monthTitle, shiftMonth } from "../lib/money";
import { usePeriod } from "../lib/period";
import type { Kind, Tx } from "../lib/types";
import { KIND_LABEL, statusLabel } from "../lib/types";

type Filter = "all" | Kind | "open" | "uncategorized";
type FixedFilter = "all" | "fixed" | "once";
type OwnerFilter = "all" | "mine" | "other";

function localISO(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function MonthPage() {
  const finance = useFinance();
  const { year, month, setPeriod } = usePeriod();
  const [filter, setFilter] = useState<Filter>("all");
  const [fixedFilter, setFixedFilter] = useState<FixedFilter>("all");
  const [methodId, setMethodId] = useState("");
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>("all");
  const [categoryId, setCategoryId] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Tx | null>(null);
  const [creating, setCreating] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [generating, setGenerating] = useState(false);

  const bounds = useMemo(
    () => cycleBounds(year, month, finance.closingDay),
    [year, month, finance.closingDay],
  );
  const monthRows = useMemo(
    () => finance.transactions.filter((tx) => inCycle(tx.occurred_on, year, month, finance.closingDay)),
    [finance.transactions, year, month, finance.closingDay],
  );
  const summary = useMemo(
    () => summarize(monthRows, finance.people, finance.categories, finance.methods),
    [monthRows, finance.people, finance.categories, finance.methods],
  );
  const maxCategory = summary.byCategory[0]?.total ?? 1;

  const peopleById = useMemo(() => new Map(finance.people.map((person) => [person.id, person])), [finance.people]);
  const categoriesById = useMemo(() => new Map(finance.categories.map((category) => [category.id, category])), [finance.categories]);
  const methodsById = useMemo(() => new Map(finance.methods.map((method) => [method.id, method])), [finance.methods]);

  const categoryGroups = useMemo(() => {
    const used = new Set(monthRows.flatMap((tx) => (tx.category_id ? [tx.category_id] : [])));
    const available = finance.categories.filter((category) => !category.archived || used.has(category.id));
    const groups = new Map<string, typeof available>();
    for (const category of available) {
      const list = groups.get(category.group_name) ?? [];
      list.push(category);
      groups.set(category.group_name, list);
    }
    return [...groups.entries()];
  }, [finance.categories, monthRows]);

  const visible = monthRows.filter((tx) => {
    const matchesFilter = filter === "all"
      || (filter === "open" && tx.status === "pending")
      || (filter === "uncategorized" && tx.kind === "expense" && !tx.category_id)
      || tx.kind === filter;
    if (!matchesFilter) return false;
    if (fixedFilter === "fixed" && !tx.recurring_id) return false;
    if (fixedFilter === "once" && tx.recurring_id) return false;
    if (methodId === "none" && tx.payment_method_id) return false;
    if (methodId && methodId !== "none" && tx.payment_method_id !== methodId) return false;
    const mine = peopleById.get(tx.person_id ?? "")?.is_self !== false;
    if (ownerFilter === "mine" && !mine) return false;
    if (ownerFilter === "other" && mine) return false;
    if (categoryId && tx.category_id !== categoryId) return false;
    if (!query.trim()) return true;
    const haystack = [
      tx.description,
      tx.notes,
      categoriesById.get(tx.category_id ?? "")?.name,
      peopleById.get(tx.person_id ?? "")?.name,
      methodsById.get(tx.payment_method_id ?? "")?.name,
    ].join(" ").toLocaleLowerCase("pt-BR");
    return haystack.includes(query.trim().toLocaleLowerCase("pt-BR"));
  });
  const visibleSum = visible.reduce((total, tx) => total + (tx.kind === "expense" ? tx.amount : 0), 0);
  const hasLooseMethod = monthRows.some((tx) => !tx.payment_method_id);

  const today = localISO();
  const defaultDate = inCycle(today, year, month, finance.closingDay) ? today : bounds.start;

  async function generate() {
    setGenerating(true);
    setBanner(null);
    const message = await finance.generateRecurring(year, month);
    setGenerating(false);
    if (message) setBanner(message);
  }

  function move(delta: number) {
    const next = shiftMonth(year, month, delta);
    setPeriod(next.year, next.month);
  }

  const uncategorizedHere = monthRows.filter((tx) => tx.kind === "expense" && !tx.category_id).length;

  return (
    <section className="page">
      <header className="month-bar">
        <div className="month-nav">
          <button type="button" className="ghost" onClick={() => move(-1)} aria-label="Mês anterior">←</button>
          <div>
            <h1>{finance.closingDay ? `Fatura de ${monthTitle(year, month)}` : monthTitle(year, month)}</h1>
            <p className="cycle-note">{cycleLabel(bounds.start, bounds.end, finance.closingDay)}</p>
          </div>
          <button type="button" className="ghost" onClick={() => move(1)} aria-label="Próximo mês">→</button>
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
          <button type="button" className="ghost" onClick={() => setImportOpen(true)}>Importar Nubank</button>
          <button type="button" className="ghost" disabled={generating} onClick={() => void generate()}>
            {generating ? "Lançando…" : "Lançar contas fixas"}
          </button>
          <button type="button" className="primary" onClick={() => { setEditing(null); setCreating(true); }}>Novo lançamento</button>
        </div>
      </header>

      {(banner || finance.error) && <p className={finance.error ? "error" : "logic-note"}>{finance.error ?? banner}</p>}

      <div className="stats">
        <article className="stat">
          <span className="label">Gastos</span>
          <strong className="value">{formatMoney(summary.spent)}</strong>
          <span className="hint">Seus: {formatMoney(summary.ownSpent)}</span>
        </article>
        <article className="stat">
          <span className="label">A pagar</span>
          <strong className="value">{formatMoney(summary.pending)}</strong>
          <span className="hint">Só o que ainda está aberto</span>
        </article>
        <article className="stat">
          <span className="label">Entradas</span>
          <strong className="value">{formatMoney(summary.income)}</strong>
          <span className="hint">{summary.incomePending > 0 ? `${formatMoney(summary.incomePending)} previsto` : "Tudo recebido"}</span>
        </article>
        <article className="stat">
          <span className="label">A receber</span>
          <strong className="value">{formatMoney(summary.receivable)}</strong>
          <span className="hint">Já desconta o que você devolve</span>
        </article>
        <article className={`stat emphasis ${summary.balance < 0 ? "bad" : ""}`}>
          <span className="label">Saldo</span>
          <strong className="value">{formatMoney(summary.balance)}</strong>
          <span className="hint">Salário menos os lançamentos, mais o que há para receber</span>
        </article>
      </div>

      <p className="logic-note">
        O saldo tira todos os lançamentos, no crédito ou no dinheiro, e soma o que cada pessoa fica devendo. Se alguém pagou a mais, esse valor entra negativo.
        Pagamento de fatura não conta como gasto de novo. <Link to={`/ano?m=${monthParam(year, month)}`}>Ver o ano</Link>
      </p>

      <div className="month-grid">
        <section className="panel">
          <div className="filters">
            <input className="filter-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar lançamento" />
            <select className="category-filter" value={categoryId} aria-label="Filtrar por categoria" onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">Todas as categorias</option>
              {categoryGroups.map(([group, items]) => (
                <optgroup key={group} label={group}>
                  {items.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <div className="chips">
              {([
                ["all", "Tudo"],
                ["open", "Em aberto"],
                ["expense", "Despesas"],
                ["income", "Entradas"],
                ["refund", "Estornos"],
                ["settlement", "Fatura"],
                ["uncategorized", uncategorizedHere ? `Sem categoria (${uncategorizedHere})` : "Sem categoria"],
              ] as const).map(([key, label]) => (
                <button key={key} type="button" className={filter === key ? "chip on" : "chip"} onClick={() => setFilter(key)}>{label}</button>
              ))}
            </div>
            <div className="chips">
              <span className="chip-label">Conta</span>
              {([
                ["all", "Todas"],
                ["fixed", "Fixas"],
                ["once", "Avulsas"],
              ] as const).map(([key, label]) => (
                <button key={key} type="button" className={fixedFilter === key ? "chip on" : "chip"} onClick={() => setFixedFilter(key)}>{label}</button>
              ))}
            </div>
            <div className="chips">
              <span className="chip-label">Forma</span>
              <button type="button" className={methodId === "" ? "chip on" : "chip"} onClick={() => setMethodId("")}>Todas</button>
              {finance.methods.map((method) => (
                <button key={method.id} type="button" className={methodId === method.id ? "chip on" : "chip"} onClick={() => setMethodId(method.id)}>{method.name}</button>
              ))}
              {hasLooseMethod && (
                <button type="button" className={methodId === "none" ? "chip on" : "chip"} onClick={() => setMethodId("none")}>Sem forma</button>
              )}
            </div>
            <div className="chips">
              <span className="chip-label">De quem</span>
              {([
                ["all", "Todos"],
                ["mine", "Meu"],
                ["other", "Outra pessoa"],
              ] as const).map(([key, label]) => (
                <button key={key} type="button" className={ownerFilter === key ? "chip on" : "chip"} onClick={() => setOwnerFilter(key)}>{label}</button>
              ))}
            </div>
            <p className="filter-sum">
              <span>{visible.length === 1 ? "1 lançamento" : `${visible.length} lançamentos`}</span>
              <span className="filter-sum-value">
                <strong>Soma {formatMoney(visibleSum)}</strong>
                <small>Só os gastos. Entradas ficam de fora.</small>
              </span>
            </p>
          </div>
          {finance.loading && <p className="empty">Carregando lançamentos…</p>}
          {!finance.loading && visible.length === 0 && (
            <p className="empty">
              {monthRows.length === 0
                ? "Nenhum lançamento neste recorte. Use Importar Nubank, Novo lançamento ou Lançar contas fixas."
                : "Nenhum lançamento com esse filtro."}
            </p>
          )}
          <div className="tx-list">
            {visible.map((tx) => {
              const category = categoriesById.get(tx.category_id ?? "");
              const person = peopleById.get(tx.person_id ?? "");
              const method = methodsById.get(tx.payment_method_id ?? "");
              const incoming = tx.kind === "income" || tx.kind === "refund";
              return (
                <article key={tx.id} className="tx">
                  <button type="button" className="tx-open" onClick={() => { setEditing(tx); setCreating(true); }}>
                    <time>{formatDate(tx.occurred_on)}</time>
                    <span className="tx-title">{tx.description || "Sem descrição"}</span>
                    <span className="tx-meta">
                      <i style={{ background: category?.color ?? "#8a8175" }} />
                      {category?.name ?? (tx.kind === "expense" ? "Sem categoria" : KIND_LABEL[tx.kind])} · {person?.name ?? "—"} · {method?.name ?? "—"}
                      {person && !person.is_self && tx.kind === "expense" ? (tx.reimbursed ? " · reembolsado" : " · a receber") : ""}
                    </span>
                  </button>
                  <div className="tx-side">
                    {tx.kind === "expense" && !category && (
                      <select
                        className="inline-category"
                        value=""
                        aria-label={`Categorizar ${tx.description}`}
                        onChange={(event) => {
                          if (event.target.value) void finance.setCategory(tx.id, event.target.value);
                        }}
                      >
                        <option value="">Categorizar</option>
                        {finance.categories.filter((item) => !item.archived).map((item) => (
                          <option key={item.id} value={item.id}>{item.name}</option>
                        ))}
                      </select>
                    )}
                    <strong className={incoming ? "in" : ""}>
                      {incoming ? "+" : ""}{formatMoney(tx.amount)}
                    </strong>
                    <button
                      type="button"
                      className={tx.status === "paid" ? "tag paid" : "tag pending"}
                      onClick={() => void finance.setStatus(tx.id, tx.status === "paid" ? "pending" : "paid")}
                    >
                      {statusLabel(tx.kind, tx.status)}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <aside className="side">
          <Breakdown title="Por categoria" rows={summary.byCategory.map((row) => ({ ...row, width: row.total / maxCategory }))} />
          <section className="panel">
            <h2>Por responsável</h2>
            {summary.byPerson.length === 0 && <p className="empty">Sem gastos neste mês.</p>}
            {summary.byPerson.map((row) => (
              <div key={row.name} className="person-row">
                <span><i style={{ background: row.color }} />{row.name}</span>
                <strong>{formatMoney(row.total)}</strong>
                {!row.isSelf && row.receivable > 0 && <em>a receber {formatMoney(row.receivable)}</em>}
                {!row.isSelf && row.receivable < 0 && <em>a devolver {formatMoney(-row.receivable)}</em>}
              </div>
            ))}
          </section>
          <section className="panel">
            <h2>Cofres</h2>
            {finance.vaults.length === 0 && <p className="empty">Nenhum cofre. <Link to={`/cofres?m=${monthParam(year, month)}`}>Criar um</Link></p>}
            {finance.vaults.map((vault) => {
              const deposit = finance.vaultDeposits.find((item) => item.vault_id === vault.id && item.year === year && item.month === month);
              return (
                <div key={vault.id} className="person-row">
                  <span><i style={{ background: vault.color }} />{vault.name}</span>
                  <strong>{formatMoney(deposit?.amount ?? 0)}</strong>
                </div>
              );
            })}
            {finance.vaults.length > 0 && <p className="hint"><Link to={`/cofres?m=${monthParam(year, month)}`}>Separar neste mês</Link></p>}
          </section>
          <section className="panel">
            <h2>Por forma</h2>
            {summary.byMethod.length === 0 && <p className="empty">Sem gastos neste mês.</p>}
            <div className="method-row">
              {summary.byMethod.map((row) => (
                <div key={row.name}>
                  <span>{row.name}</span>
                  <strong>{formatMoney(row.total)}</strong>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <NubankImport
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onDone={(message, focusDate) => {
          setImportOpen(false);
          setBanner(message);
          if (focusDate) {
            const next = cycleContaining(focusDate, finance.closingDay);
            setPeriod(next.year, next.month);
            setFilter("uncategorized");
          }
        }}
      />
      <TransactionDialog
        open={creating}
        tx={editing}
        defaultDate={defaultDate}
        people={finance.people}
        categories={finance.categories}
        methods={finance.methods}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSave={finance.saveTransaction}
        onDelete={finance.deleteTransaction}
      />
    </section>
  );
}

function Breakdown({ title, rows }: { title: string; rows: { name: string; color: string; total: number; width: number }[] }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {rows.length === 0 && <p className="empty">Sem gastos neste mês.</p>}
      {rows.map((row) => (
        <div key={row.name} className="bar">
          <div className="bar-row">
            <span><i style={{ background: row.color }} />{row.name}</span>
            <strong>{formatMoney(row.total)}</strong>
          </div>
          <div className="meter"><span style={{ width: `${Math.max(4, Math.min(100, row.width * 100))}%`, background: row.color }} /></div>
        </div>
      ))}
    </section>
  );
}
