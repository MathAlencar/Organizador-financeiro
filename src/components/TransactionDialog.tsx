import { useEffect, useMemo, useState, type FormEvent } from "react";
import { parseMoney } from "../lib/money";
import type { Category, Kind, Method, Person, Status, Tx, TxInput } from "../lib/types";
import { KIND_LABEL } from "../lib/types";

type Props = {
  open: boolean;
  tx: Tx | null;
  defaultDate: string;
  people: Person[];
  categories: Category[];
  methods: Method[];
  onClose: () => void;
  onSave: (input: TxInput, id?: string) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
};

const empty = (date: string, people: Person[], categories: Category[], methods: Method[]) => ({
  occurred_on: date,
  description: "",
  amount: "",
  kind: "expense" as Kind,
  category_id: categories.find((category) => !category.archived)?.id ?? "",
  person_id: people.find((person) => person.is_self)?.id ?? people[0]?.id ?? "",
  payment_method_id: methods.find((method) => method.name === "Crédito")?.id ?? methods[0]?.id ?? "",
  status: "pending" as Status,
  reimbursed: false,
  notes: "",
});

export function TransactionDialog({ open, tx, defaultDate, people, categories, methods, onClose, onSave, onDelete }: Props) {
  const [form, setForm] = useState(() => empty(defaultDate, people, categories, methods));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (tx) {
      setForm({
        occurred_on: tx.occurred_on,
        description: tx.description,
        amount: tx.amount.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        kind: tx.kind,
        category_id: tx.category_id ?? "",
        person_id: tx.person_id ?? "",
        payment_method_id: tx.payment_method_id ?? "",
        status: tx.status,
        reimbursed: tx.reimbursed,
        notes: tx.notes,
      });
    } else {
      setForm(empty(defaultDate, people, categories, methods));
    }
    setError(null);
  }, [open, tx, defaultDate, people, categories, methods]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const visibleCategories = useMemo(
    () => categories.filter((category) => !category.archived || category.id === form.category_id),
    [categories, form.category_id],
  );
  const groups = useMemo(() => {
    const map = new Map<string, Category[]>();
    for (const category of visibleCategories) {
      const list = map.get(category.group_name) ?? [];
      list.push(category);
      map.set(category.group_name, list);
    }
    return [...map.entries()];
  }, [visibleCategories]);

  const person = people.find((item) => item.id === form.person_id);
  const showCategory = form.kind !== "settlement";
  const showPerson = form.kind === "expense" || form.kind === "refund" || form.kind === "income";
  const showReimbursed = (form.kind === "expense" || form.kind === "refund") && person && !person.is_self;
  const statusName = form.kind === "income" ? ["Previsto", "Recebido"] : ["A pagar", "Pago"];

  if (!open) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amount = parseMoney(form.amount);
    if (!form.occurred_on) {
      setError("Informe a data.");
      return;
    }
    if (!form.description.trim()) {
      setError("Informe uma descrição.");
      return;
    }
    if (amount == null) {
      setError("Informe um valor maior que zero.");
      return;
    }
    if (showCategory && !form.category_id) {
      setError("Escolha uma categoria.");
      return;
    }
    setBusy(true);
    const selfId = people.find((item) => item.is_self)?.id ?? null;
    const message = await onSave(
      {
        occurred_on: form.occurred_on,
        description: form.description.trim(),
        amount,
        kind: form.kind,
        category_id: showCategory ? form.category_id || null : null,
        person_id: showPerson ? form.person_id || selfId : selfId,
        payment_method_id: form.payment_method_id || null,
        status: form.status,
        reimbursed: showReimbursed ? form.reimbursed : false,
        notes: form.notes.trim(),
        recurring_id: tx?.recurring_id ?? null,
        source: tx?.source ?? "manual",
        external_key: tx?.external_key ?? null,
      },
      tx?.id,
    );
    setBusy(false);
    if (message) setError(message);
    else onClose();
  }

  async function remove() {
    if (!tx) return;
    setBusy(true);
    const message = await onDelete(tx.id);
    setBusy(false);
    if (message) setError(message);
    else onClose();
  }

  return (
    <div className="dialog-back" onMouseDown={onClose}>
      <form className="dialog" onMouseDown={(event) => event.stopPropagation()} onSubmit={submit}>
        <header className="dialog-head">
          <h2>{tx ? "Editar lançamento" : "Novo lançamento"}</h2>
          <button type="button" className="ghost" onClick={onClose}>Fechar</button>
        </header>
        <div className="dialog-grid">
          <label className="field">
            Data
            <input type="date" value={form.occurred_on} onChange={(event) => setForm({ ...form, occurred_on: event.target.value })} required />
          </label>
          <label className="field">
            Valor
            <input inputMode="decimal" value={form.amount} placeholder="0,00" onChange={(event) => setForm({ ...form, amount: event.target.value })} required />
          </label>
          <label className="field span-2">
            Descrição
            <input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Ex.: mercado da semana" required />
          </label>
          <label className="field">
            Tipo
            <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as Kind })}>
              {(Object.keys(KIND_LABEL) as Kind[]).map((kind) => (
                <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Situação
            <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as Status })}>
              <option value="pending">{statusName[0]}</option>
              <option value="paid">{statusName[1]}</option>
            </select>
          </label>
          {showCategory && (
            <label className="field">
              Categoria
              <select value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })}>
                <option value="">Escolher</option>
                {groups.map(([group, items]) => (
                  <optgroup key={group} label={group}>
                    {items.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          )}
          {showPerson && (
            <label className="field">
              {form.kind === "income" ? "Origem" : "Responsável"}
              <select value={form.person_id} onChange={(event) => setForm({ ...form, person_id: event.target.value })}>
                {people.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            Forma
            <select value={form.payment_method_id} onChange={(event) => setForm({ ...form, payment_method_id: event.target.value })}>
              {methods.map((method) => (
                <option key={method.id} value={method.id}>{method.name}</option>
              ))}
            </select>
          </label>
          {showReimbursed && (
            <label className="check span-2">
              <input type="checkbox" checked={form.reimbursed} onChange={(event) => setForm({ ...form, reimbursed: event.target.checked })} />
              {person?.name} já reembolsou este valor
            </label>
          )}
          <label className="field span-2">
            Observação
            <input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Opcional" />
          </label>
        </div>
        {form.kind === "settlement" && (
          <p className="logic-note">Pagamento de fatura abate o que está em aberto. Não lance isso e também marque cada compra como paga.</p>
        )}
        {error && <p className="error">{error}</p>}
        <footer className="dialog-foot">
          {tx ? <button type="button" className="danger" disabled={busy} onClick={() => void remove()}>Excluir</button> : <span />}
          <button type="submit" className="primary" disabled={busy}>{busy ? "Salvando…" : "Salvar"}</button>
        </footer>
      </form>
    </div>
  );
}
