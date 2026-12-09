import { useState } from "react";
import { NavLink, Outlet, useSearchParams } from "react-router-dom";
import { useFinance } from "../lib/finance";

const LINKS = [
  { to: "/", label: "Mês", end: true },
  { to: "/validador", label: "Validador", end: false },
  { to: "/cofres", label: "Cofres", end: false },
  { to: "/ano", label: "Ano", end: false },
  { to: "/recorrentes", label: "Contas fixas", end: false },
  { to: "/cadastros", label: "Cadastros", end: false },
];

export function Shell() {
  const { email, signOut } = useFinance();
  const [params] = useSearchParams();
  const [menuOpen, setMenuOpen] = useState(false);
  const month = params.get("m");
  const href = (path: string) => (month ? `${path}?m=${month}` : path);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <div className={menuOpen ? "app menu-open" : "app"}>
      <header className="topbar">
        <button
          type="button"
          className="menu-button"
          aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>
        <NavLink to={href("/")} className="brand" onClick={closeMenu}>Contas</NavLink>
        <nav className="top-nav">
          {LINKS.map((link) => (
            <NavLink key={link.to} to={href(link.to)} end={link.end}>{link.label}</NavLink>
          ))}
        </nav>
        <div className="top-user">
          <span>{email}</span>
          <button type="button" className="ghost" onClick={() => void signOut()}>Sair</button>
        </div>
      </header>
      <button type="button" className="drawer-back" aria-label="Fechar menu" tabIndex={menuOpen ? 0 : -1} onClick={closeMenu} />
      <aside className="drawer" aria-hidden={!menuOpen}>
        <p className="eyebrow">Menu</p>
        <nav>
          {LINKS.map((link) => (
            <NavLink key={link.to} to={href(link.to)} end={link.end} onClick={closeMenu}>{link.label}</NavLink>
          ))}
        </nav>
        <p className="drawer-mail">{email}</p>
      </aside>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
