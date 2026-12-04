import { useState, type FormEvent } from "react";
import { useFinance } from "../lib/finance";
import { formatMoney, parseMoney } from "../lib/money";
import type { Recurring } from "../lib/types";

export function RecurringPage() {
  const finance = useFinance();
  const [editing, setEditing] = useState<Recurring | null>(null);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(5);
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [categoryId, setCategoryId] = useState("");
  const [personId, setPersonId] = useState("");
  const [methodId, setMethodId] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load(item: Recurring) {
    setEditing(item);
    setDescription(item.description);
    setAmount(item.amount.toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
    setDay(item.day_of_month);
    setKind(item.kind);
    setCategoryId(item.category_id ?? "");
    setPersonId(item.person_id ?? "");
    setMethodId(item.payment_method_id ?? "");
    setError(null);
  }

  function reset() {
    setEditing(null);
    setDescription("");
    setAmount("");
    setDay(5);
    setKind("expense");
    setCategoryId("");
    setPersonId(finance.people.find((person) => person.is_self)?.id ?? "");
    setMethodId(finance.methods[0]?.id ?? "");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseMoney(amount);
    if (!description.trim() || parsed == null) {
      setError("Informe nome e valor.");
      return;
    }
    const message = await finance.saveRecurring({
      id: editing?.id,
      description,
      amount: parsed,
      kind,
      category_id: categoryId || null,
      person_id: personId || finance.people.find((person) => person.is_self)?.id || null,
      payment_method_id: methodId || null,
      day_of_month: day,
      active: editing?.active ?? true,
    });
    if (message) setError(message);
    else reset();
  }

  return (
    <section className="page">
      <header className="month-bar">
        <h1>Contas fixas</h1>
      </header>
      <p className="logic-note">Estas contas entram no mês quando você usa “Lançar contas fixas”. Lançar de novo no mesmo mês não duplica.</p>
      <div className="split">
        <form className="panel form" onSubmit={(event) => void submit(event)}>
          <h2>{editing ? "Editar conta fixa" : "Nova conta fixa"}</h2>
          <label className="field">Nome<input value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          <label className="field">Valor<input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" /></label>
          <label className="field">Dia do mês
            <input type="number" min={1} max={28} value={day} onChange={(event) => setDay(Number(event.target.value))} />
          </label>
          <label className="field">Tipo
            <select value={kind} onChange={(event) => setKind(event.target.value as "expense" | "income")}>
              <option value="expense">Despesa</option>
              <option value="income">Entrada</option>
            </select>
          </label>
          <label className="field">Categoria
            <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">Sem categoria</option>
              {finance.categories.filter((category) => !category.archived).map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          <label className="field">Responsável
            <select value={personId} onChange={(event) => setPersonId(event.target.value)}>
              {finance.people.map((person) => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </select>
          </label>
          <label className="field">Forma
            <select value={methodId} onChange={(event) => setMethodId(event.target.value)}>
              {finance.methods.map((method) => (
                <option key={method.id} value={method.id}>{method.name}</option>
              ))}
            </select>
          </label>
          {error && <p className="error">{error}</p>}
          <div className="dialog-foot">
            {editing && <button type="button" className="ghost" onClick={reset}>Cancelar</button>}
            <button type="submit" className="primary">Salvar</button>
          </div>
        </form>
        <div className="panel">
          {finance.recurring.length === 0 && <p className="empty">Nenhuma conta fixa.</p>}
          {finance.recurring.map((item) => (
            <article key={item.id} className="tx">
              <button type="button" className="tx-open" onClick={() => load(item)}>
                <time>dia {item.day_of_month}</time>
                <span className="tx-title">{item.description}</span>
                <span className="tx-meta">{item.kind === "income" ? "Entrada" : "Despesa"}{item.active ? "" : " · pausada"}</span>
              </button>
              <div className="tx-side">
                <strong>{formatMoney(item.amount)}</strong>
                <button type="button" className={item.active ? "tag paid" : "tag pending"} onClick={() => void finance.saveRecurring({ ...item, active: !item.active })}>
                  {item.active ? "Ativa" : "Pausada"}
                </button>
                <button type="button" className="ghost" onClick={() => void finance.deleteRecurring(item.id)}>Excluir</button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
