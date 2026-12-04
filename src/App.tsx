import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { Shell } from "./components/Shell";
import { FinanceProvider } from "./lib/finance";
import { supabase } from "./lib/supabase";
import { AuthPage } from "./pages/AuthPage";
import { CatalogPage } from "./pages/CatalogPage";
import { MonthPage } from "./pages/MonthPage";
import { RecurringPage } from "./pages/RecurringPage";
import { ValidatorPage } from "./pages/ValidatorPage";
import { VaultsPage } from "./pages/VaultsPage";
import { YearPage } from "./pages/YearPage";

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!ready) return <div className="boot">Abrindo suas contas…</div>;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/entrar" element={session ? <Navigate to="/" replace /> : <AuthPage />} />
        <Route
          element={session ? <FinanceProvider session={session}><Shell /></FinanceProvider> : <Navigate to="/entrar" replace />}
        >
          <Route path="/" element={<MonthPage />} />
          <Route path="/validador" element={<ValidatorPage />} />
          <Route path="/cofres" element={<VaultsPage />} />
          <Route path="/ano" element={<YearPage />} />
          <Route path="/recorrentes" element={<RecurringPage />} />
          <Route path="/cadastros" element={<CatalogPage />} />
        </Route>
        <Route path="*" element={<Navigate to={session ? "/" : "/entrar"} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
