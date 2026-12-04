import { useEffect, useMemo, useState } from "react";
import { matchNewRows, normalizeTitle, type BankDraft } from "../lib/banks/csv";
import { parseNubankCsv } from "../lib/banks/nubank";
import { useFinance } from "../lib/finance";
import { formatDate, formatMoney } from "../lib/money";
import { KIND_LABEL } from "../lib/types";

type Props = {
  open: boolean;
  onClose: () => void;
  onDone: (message: string, focusDate: string | null) => void;
};

export function NubankImport({ open, onClose, onDone }: Props) {
  const finance = useFinance();
  const [drafts, setDrafts] = useState<BankDraft[]>([]);
  const [kept, setKept] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  const [pickKey, setPickKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    setDrafts([]);
    setKept(0);
    setTotal(0);
    setError(null);
    setFileName("");
    setBusy(false);
    setPickKey((current) => current + 1);
  }, [open]);

  const categories = useMemo(
    () => finance.categories.filter((category) => !category.archived),
    [finance.categories],
  );
  const selfId = finance.people.find((person) => person.is_self)?.id ?? "";

  if (!open) return null;

  async function readFile(file: File) {
    setError(null);
    setFileName(file.name);
    let parsed;
    try {
      parsed = parseNubankCsv(await file.text());
    } catch (caught) {
      setDrafts([]);
      setKept(0);
      setTotal(0);
      setError(caught instanceof Error ? caught.message : "Não foi possível ler o arquivo.");
      return;
    }
    const existing = finance.transactions.flatMap((tx) => (tx.external_key ? [tx.external_key] : []));
    const result = matchNewRows(parsed, existing);
    setKept(result.kept);
    setTotal(parsed.length);
    setDrafts(result.fresh.map((row) => {
      const previous = finance.transactions.find((tx) =>
        normalizeTitle(tx.description) === normalizeTitle(row.description) && tx.category_id);
      return {
        ...row,
        categoryId: previous?.category_id ?? "",
        personId: previous?.person_id ?? selfId,
      };
    }));
  }

  function updateDraft(index: number, patch: Partial<Pick<BankDraft, "categoryId" | "personId">>) {
    setDrafts((current) => current.map((draft, item) => (item === index ? { ...draft, ...patch } : draft)));
  }

  async function save() {
    setBusy(true);
    setError(null);
    const message = await finance.importBankDrafts(drafts);
    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    const focusDate = drafts[0]?.occurredOn ?? null;
    const missing = drafts.filter((draft) => draft.kind === "expense" && !draft.categoryId).length;
    const summary = drafts.length === 0
      ? `Nada novo. ${kept} linhas já existiam e continuam como você categorizou.`
      : `${drafts.length} linhas novas. ${kept} já existiam e não foram alteradas.${missing ? ` ${missing} ainda sem categoria.` : ""}`;
    onDone(summary, drafts.length ? focusDate : null);
  }

  return (
    <div className="dialog-back" onMouseDown={onClose}>
      <section className="dialog import-dialog" onMouseDown={(event) => event.stopPropagation()}>
        <header className="dialog-head">
          <h2>Importar Nubank</h2>
          <button type="button" className="ghost" onClick={onClose}>Fechar</button>
        </header>
        <p className="logic-note">
          A chave de cada linha é nome + data + valor. Se o mesmo lançamento já entrou, a categoria fica como está.
          Duas compras iguais no mesmo dia continuam sendo duas linhas.
        </p>
        <label className="file-pick">
          Escolher CSV
          <input
            key={pickKey}
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void readFile(file);
            }}
          />
        </label>
        {fileName && <p className="hint">{fileName} · {total} linhas · {drafts.length} novas · {kept} já importadas</p>}
        {error && <p className="error">{error}</p>}
        {drafts.length > 0 && (
          <div className="import-table">
            {drafts.map((draft, index) => (
              <div key={draft.externalKey} className="import-row">
                <time>{formatDate(draft.occurredOn)}</time>
                <div>
                  <strong>{draft.description}</strong>
                  <span className="tx-meta">{KIND_LABEL[draft.kind]} · {formatMoney(draft.amount)}</span>
                </div>
                <select value={draft.categoryId} onChange={(event) => updateDraft(index, { categoryId: event.target.value })} aria-label={`Categoria de ${draft.description}`}>
                  <option value="">Sem categoria</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.group_name} · {category.name}</option>
                  ))}
                </select>
                <select value={draft.personId} onChange={(event) => updateDraft(index, { personId: event.target.value })} aria-label={`Responsável de ${draft.description}`}>
                  {finance.people.map((person) => (
                    <option key={person.id} value={person.id}>{person.name}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
        <footer className="dialog-foot">
          <span />
          <button
            type="button"
            className="primary"
            disabled={busy || total === 0}
            onClick={() => {
              if (drafts.length === 0) {
                onDone(`Nada novo. ${kept} linhas já existiam e continuam como você categorizou.`, null);
                return;
              }
              void save();
            }}
          >
            {busy ? "Importando…" : drafts.length ? `Importar ${drafts.length} novas` : "Nada novo"}
          </button>
        </footer>
      </section>
    </div>
  );
}
