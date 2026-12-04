import { useMemo, useState, type FormEvent } from "react";
import { useFinance } from "../lib/finance";
import { formatMoney, monthTitle, parseMoney, shiftMonth } from "../lib/money";
import { usePeriod } from "../lib/period";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function monthsUntil(fromYear: number, fromMonth: number, dueYear: number, dueMonth: number) {
  return (dueYear - fromYear) * 12 + (dueMonth - fromMonth) + 1;
}

export function VaultsPage() {
  const finance = useFinance();
  const { year, month, setPeriod } = usePeriod();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [dueMonth, setDueMonth] = useState(2);
  const [dueYear, setDueYear] = useState(year);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const savedByVault = useMemo(() => {
    const totals = new Map<string, number>();
    for (const deposit of finance.vaultDeposits) {
      totals.set(deposit.vault_id, (totals.get(deposit.vault_id) ?? 0) + deposit.amount);
    }
    return totals;
  }, [finance.vaultDeposits]);

  const draftKey = `${year}-${month}-${finance.vaultDeposits.map((deposit) => `${deposit.id}:${deposit.amount}`).join("|")}`;
  const savedDrafts = useMemo(() => {
    const next: Record<string, string> = {};
    for (const vault of finance.vaults) {
      const deposit = finance.vaultDeposits.find((item) => item.vault_id === vault.id && item.year === year && item.month === month);
      next[vault.id] = deposit ? deposit.amount.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
    }
    return next;
  }, [finance.vaultDeposits, finance.vaults, year, month]);
  const [amounts, setAmounts] = useState<Record<string, string>>(savedDrafts);
  const [seenDraft, setSeenDraft] = useState(draftKey);
  if (seenDraft !== draftKey) {
    setSeenDraft(draftKey);
    setAmounts(savedDrafts);
  }

  const monthTotal = finance.vaults.reduce((total, vault) => {
    const deposit = finance.vaultDeposits.find((item) => item.vault_id === vault.id && item.year === year && item.month === month);
    return total + (deposit?.amount ?? 0);
  }, 0);

  function move(delta: number) {
    const next = shiftMonth(year, month, delta);
    setPeriod(next.year, next.month);
  }

  async function createVault(event: FormEvent) {
    event.preventDefault();
    const amount = parseMoney(target);
    if (!name.trim()) {
      setFormError("Dê um nome ao cofre.");
      return;
    }
    if (amount == null) {
      setFormError("Informe a meta.");
      return;
    }
    setBusy(true);
    setFormError(null);
    const message = await finance.saveVault({ name, target_amount: amount, due_year: dueYear, due_month: dueMonth });
    setBusy(false);
    if (message) setFormError(message);
    else {
      setName("");
      setTarget("");
    }
  }

  async function saveMonth(vaultId: string) {
    const raw = amounts[vaultId] ?? "";
    const amount = raw.trim() ? parseMoney(raw) : null;
    if (raw.trim() && amount == null) {
      setFormError("Use um valor como 300,00.");
      return;
    }
    setFormError(null);
    const message = await finance.saveVaultDeposit(vaultId, year, month, amount);
    if (message) setFormError(message);
  }

  return (
    <section className="page">
      <header className="month-bar">
        <div className="month-nav">
          <button type="button" className="ghost" onClick={() => move(-1)} aria-label="Mês anterior">←</button>
          <div>
            <h1>Cofres</h1>
            <p className="cycle-note">{monthTitle(year, month)}</p>
          </div>
          <button type="button" className="ghost" onClick={() => move(1)} aria-label="Próximo mês">→</button>
        </div>
        <article className="stat">
          <span className="label">Separado neste mês</span>
          <strong className="value">{formatMoney(monthTotal)}</strong>
        </article>
      </header>

      <p className="logic-note">
        Cada cofre é uma meta. No mês que você está vendo, separe o valor que vai para ele. Isso não vira gasto: é o dinheiro que você guarda até a data.
      </p>

      <form className="vault-form" onSubmit={(event) => void createVault(event)}>
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Formatura" aria-label="Nome do cofre" required />
        <input value={target} onChange={(event) => setTarget(event.target.value)} placeholder="Meta, ex.: 3800,00" aria-label="Valor da meta" inputMode="decimal" required />
        <select aria-label="Mês da meta" value={dueMonth} onChange={(event) => setDueMonth(Number(event.target.value))}>
          {MONTHS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
        </select>
        <input aria-label="Ano da meta" type="number" min={2000} max={2100} value={dueYear} onChange={(event) => setDueYear(Number(event.target.value))} />
        <button type="submit" className="primary" disabled={busy}>{busy ? "Criando…" : "Criar cofre"}</button>
      </form>
      {formError && <p className="error">{formError}</p>}

      {finance.loading && <p className="empty">Carregando cofres…</p>}
      {!finance.loading && finance.vaults.length === 0 && <p className="empty">Nenhum cofre ainda. Crie o primeiro, por exemplo a formatura de fevereiro.</p>}

      <div className="vault-list">
        {finance.vaults.map((vault) => {
          const saved = savedByVault.get(vault.id) ?? 0;
          const width = Math.min(100, (saved / vault.target_amount) * 100);
          const left = Math.max(0, vault.target_amount - saved);
          const span = monthsUntil(year, month, vault.due_year, vault.due_month);
          const suggestion = span > 0 && left > 0 ? left / span : 0;
          return (
            <article key={vault.id} className="panel vault-card">
              <header className="bar-row">
                <span><i style={{ background: vault.color }} />{vault.name}</span>
                <button type="button" className="ghost" onClick={() => void finance.deleteVault(vault.id)}>Excluir</button>
              </header>
              <p className="hint">Meta em {MONTHS[vault.due_month - 1]} de {vault.due_year}</p>
              <div className="bar-row">
                <strong>{formatMoney(saved)}</strong>
                <span>de {formatMoney(vault.target_amount)}</span>
              </div>
              <div className="meter" aria-hidden="true"><span style={{ width: `${width}%`, background: vault.color }} /></div>
              <p className="hint">{left > 0 ? `Falta ${formatMoney(left)}` : "Meta alcançada"}{suggestion > 0 ? ` · cerca de ${formatMoney(suggestion)} por mês até lá` : ""}</p>
              <label className="vault-month">
                Separar em {monthTitle(year, month)}
                <span>
                  <input
                    inputMode="decimal"
                    placeholder="0,00"
                    aria-label={`Valor de ${vault.name} em ${monthTitle(year, month)}`}
                    value={amounts[vault.id] ?? ""}
                    onChange={(event) => setAmounts((current) => ({ ...current, [vault.id]: event.target.value }))}
                  />
                  <button type="button" className="primary" onClick={() => void saveMonth(vault.id)}>Guardar</button>
                </span>
              </label>
            </article>
          );
        })}
      </div>
    </section>
  );
}
