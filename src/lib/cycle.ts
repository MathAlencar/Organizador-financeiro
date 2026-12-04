import { shiftMonth } from "./money";

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function isoDate(year: number, month: number, day: number) {
  const anchor = new Date(year, month - 1, 1);
  const y = anchor.getFullYear();
  const monthIndex = anchor.getMonth();
  const last = new Date(y, monthIndex + 1, 0).getDate();
  const d = Math.min(Math.max(day, 1), last);
  return `${y}-${String(monthIndex + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function addDays(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function cycleBounds(year: number, month: number, closingDay: number | null) {
  if (!closingDay) {
    const next = shiftMonth(year, month, 1);
    return { start: isoDate(year, month, 1), end: isoDate(next.year, next.month, 1) };
  }
  const previous = shiftMonth(year, month, -1);
  return {
    start: isoDate(previous.year, previous.month, closingDay),
    end: isoDate(year, month, closingDay),
  };
}

export function inCycle(iso: string, year: number, month: number, closingDay: number | null) {
  const day = iso.slice(0, 10);
  const { start, end } = cycleBounds(year, month, closingDay);
  return day >= start && day < end;
}

export function cycleContaining(iso: string, closingDay: number | null) {
  const day = iso.slice(0, 10);
  const [year, month] = day.split("-").map(Number);
  if (!closingDay) return { year, month };
  if (day >= isoDate(year, month, closingDay)) return shiftMonth(year, month, 1);
  return { year, month };
}

export function dateInCycle(dayOfMonth: number, start: string, end: string) {
  const [startYear, startMonth] = start.split("-").map(Number);
  const [endYear, endMonth] = addDays(end, -1).split("-").map(Number);
  const months = startYear === endYear && startMonth === endMonth
    ? [[startYear, startMonth]]
    : [[startYear, startMonth], [endYear, endMonth]];
  for (const [year, month] of months) {
    const iso = isoDate(year, month, dayOfMonth);
    if (iso >= start && iso < end) return iso;
  }
  return null;
}

function write(iso: string, short: boolean) {
  const [, month, day] = iso.split("-").map(Number);
  const name = short ? SHORT[month - 1] : MONTHS[month - 1];
  return short ? `${day} ${name}` : `${day} de ${name}`;
}

export function cycleLabel(start: string, end: string, closingDay: number | null) {
  const until = closingDay ? end : addDays(end, -1);
  return `${write(start, false)} até ${write(until, false)}`;
}

export function cycleSpan(start: string, end: string, closingDay: number | null) {
  const until = closingDay ? end : addDays(end, -1);
  return `${write(start, true)} – ${write(until, true)}`;
}
