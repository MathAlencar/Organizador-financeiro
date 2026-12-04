import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";

export function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    if (mode === "signup") {
      const { data, error: signError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: name.trim() } },
      });
      setBusy(false);
      if (signError) {
        setError(signError.message);
        return;
      }
      if (!data.session) {
        setMessage("Conta criada. Confirme o e-mail e depois entre.");
      }
      return;
    }
    const { error: signError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (signError) setError(signError.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : signError.message);
  }

  return (
    <div className="auth">
      <form className="auth-card" onSubmit={(event) => void submit(event)}>
        <p className="eyebrow">Controle mensal</p>
        <h1>Contas</h1>
        <p className="lead">Gastos, entradas e o que cada pessoa deve, no mês certo.</p>
        {mode === "signup" && (
          <label className="field">Seu nome<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
        )}
        <label className="field">E-mail<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <label className="field">Senha<input type="password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
        {error && <p className="error">{error}</p>}
        {message && <p className="logic-note">{message}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Aguarde…" : mode === "signin" ? "Entrar" : "Criar conta"}
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); setMessage(null); }}
        >
          {mode === "signin" ? "Ainda não tenho conta" : "Já tenho conta"}
        </button>
      </form>
    </div>
  );
}
