import { useSearchParams } from "react-router-dom";
import { monthParam } from "./money";

export function usePeriod() {
  const [params, setParams] = useSearchParams();
  const now = new Date();
  const fallbackYear = now.getFullYear();
  const fallbackMonth = now.getMonth() + 1;
  const raw = params.get("m") ?? "";
  const match = /^(\d{4})-(\d{2})$/.exec(raw);
  let year = fallbackYear;
  let month = fallbackMonth;
  if (match) {
    const parsedYear = Number(match[1]);
    const parsedMonth = Number(match[2]);
    if (parsedYear >= 2000 && parsedYear <= 2100 && parsedMonth >= 1 && parsedMonth <= 12) {
      year = parsedYear;
      month = parsedMonth;
    }
  }

  function setPeriod(nextYear: number, nextMonth: number) {
    const next = new URLSearchParams(params);
    next.set("m", monthParam(nextYear, nextMonth));
    setParams(next);
  }

  return { year, month, setPeriod };
}
