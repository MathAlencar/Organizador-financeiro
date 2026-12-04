import { useState, type FormEvent } from "react";
import { useFinance } from "../lib/finance";

export function CatalogPage() {
  const finance = useFinance();
  const [personName, setPersonName] = useState("");
  const [personColor, setPersonColor] = useState("#3d6b8a");
  const [categoryName, setCategoryName] = useState("");
  const [groupName, setGroupName] = useState("Outros");
  const [categoryColor, setCategoryColor] = useState("#2458a6");
  const [methodName, setMethodName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function addPerson(event: FormEvent) {
    event.preventDefault();
    const message = await finance.savePerson({ name: personName, color: personColor });
    setError(message);
    if (!message) setPersonName("");
  }

  async function addCategory(event: FormEvent) {
    event.preventDefault();
    const message = await finance.saveCategory({ name: categoryName, group_name: groupName, color: categoryColor });
    setError(message);
    if (!message) setCategoryName("");
  }

  async function addMethod(event: FormEvent) {
    event.preventDefault();
    const message = await finance.saveMethod({ name: methodName });
    setError(message);
    if (!message) setMethodName("");
  }

  return (
    <section className="page">
      <header className="month-bar"><h1>Cadastros</h1></header>
      <p className="logic-note">Responsável e categoria são coisas diferentes. Mãe, irmã e amigos ficam como pessoas. Uber, mercado e Spotify ficam como categorias.</p>
      {error && <p className="error">{error}</p>}
      <div className="catalog">
        <section className="panel">
          <h2>Pessoas</h2>
          <form className="inline-form" onSubmit={(event) => void addPerson(event)}>
            <input value={personName} onChange={(event) => setPersonName(event.target.value)} placeholder="Nome" required />
            <input type="color" value={personColor} onChange={(event) => setPersonColor(event.target.value)} aria-label="Cor" />
            <button type="submit" className="primary">Adicionar</button>
          </form>
          {finance.people.map((person) => (
            <div key={person.id} className="person-row">
              <span><i style={{ background: person.color }} />{person.name}{person.is_self ? " · você" : ""}</span>
              {!person.is_self && (
                <button type="button" className="ghost" onClick={() => void finance.deletePerson(person.id)}>Excluir</button>
              )}
            </div>
          ))}
        </section>
        <section className="panel">
          <h2>Categorias</h2>
          <form className="inline-form" onSubmit={(event) => void addCategory(event)}>
            <input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Categoria" required />
            <input value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="Grupo" />
            <input type="color" value={categoryColor} onChange={(event) => setCategoryColor(event.target.value)} aria-label="Cor" />
            <button type="submit" className="primary">Adicionar</button>
          </form>
          {finance.categories.map((category) => (
            <div key={category.id} className={`person-row ${category.archived ? "muted" : ""}`}>
              <span><i style={{ background: category.color }} />{category.name}<em>{category.group_name}</em></span>
              <button type="button" className="ghost" onClick={() => void finance.setCategoryArchived(category.id, !category.archived)}>
                {category.archived ? "Reativar" : "Arquivar"}
              </button>
            </div>
          ))}
        </section>
        <section className="panel">
          <h2>Formas de pagamento</h2>
          <form className="inline-form" onSubmit={(event) => void addMethod(event)}>
            <input value={methodName} onChange={(event) => setMethodName(event.target.value)} placeholder="Ex.: débito" required />
            <button type="submit" className="primary">Adicionar</button>
          </form>
          {finance.methods.map((method) => (
            <div key={method.id} className="person-row">
              <span>{method.name}</span>
              <button type="button" className="ghost" onClick={() => void finance.deleteMethod(method.id)}>Excluir</button>
            </div>
          ))}
        </section>
      </div>
    </section>
  );
}
