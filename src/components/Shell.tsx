import { NavLink, Outlet, useSearchParams } from "react-router-dom";
import { useFinance } from "../lib/finance";

export function Shell() {
  const { email, signOut } = useFinance();
  const [params] = useSearchParams();
  const month = params.get("m");
  const href = (path: string) => (month ? `${path}?m=${month}` : path);
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to={href("/")} className="brand">Contas</NavLink>
        <nav>
          <NavLink to={href("/")} end>Mês</NavLink>
          <NavLink to={href("/validador")}>Validador</NavLink>
          <NavLink to={href("/cofres")}>Cofres</NavLink>
          <NavLink to={href("/ano")}>Ano</NavLink>
          <NavLink to={href("/recorrentes")}>Contas fixas</NavLink>
          <NavLink to={href("/cadastros")}>Cadastros</NavLink>
        </nav>
        <div className="top-user">
          <span>{email}</span>
          <button type="button" className="ghost" onClick={() => void signOut()}>Sair</button>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
