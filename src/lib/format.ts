import { parseIsoDate, parseMonth } from "./dates";

const LOCALE = "es-PE";

const moneyFormat = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "PEN", minimumFractionDigits: 2 });
const compactMoneyFormat = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "PEN", notation: "compact", maximumFractionDigits: 1 });

export const money = (value: number) => moneyFormat.format(value);
export const compactMoney = (value: number) => compactMoneyFormat.format(value);

export function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function utcDate(date: string) {
  const { year, month, day } = parseIsoDate(date);
  return new Date(Date.UTC(year, month - 1, day));
}

function format(date: Date, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", ...options }).format(date).replace(".", "");
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const shortDate = (date: string) => format(utcDate(date), { day: "2-digit", month: "short", year: "numeric" });
export const dayMonth = (date: string) => format(utcDate(date), { day: "numeric", month: "short" });
export const weekdayLabel = (date: string) => capitalize(format(utcDate(date), { weekday: "long", day: "numeric", month: "long" }));

export function monthTitle(month: string) {
  const { year, month: value } = parseMonth(month);
  return capitalize(format(new Date(Date.UTC(year, value - 1, 1)), { month: "long", year: "numeric" }));
}

export function monthShort(month: string) {
  const { year, month: value } = parseMonth(month);
  return capitalize(format(new Date(Date.UTC(year, value - 1, 1)), { month: "short" }));
}

export function relativeDays(days: number) {
  if (days === 0) return "hoy";
  if (days === 1) return "mañana";
  if (days < 0) return `hace ${-days} días`;
  return `en ${days} días`;
}

export function dayLabel(date: string, today: string, yesterday: string) {
  if (date === today) return "Hoy";
  if (date === yesterday) return "Ayer";
  return weekdayLabel(date);
}

export const WEEKDAYS_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
