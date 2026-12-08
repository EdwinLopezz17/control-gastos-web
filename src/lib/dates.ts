const DAY_MS = 86_400_000;

function pad(value: number, length = 2) {
  return String(value).padStart(length, "0");
}

export function toIsoDate(year: number, month: number, day: number) {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

export function parseIsoDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

export function parseMonth(month: string) {
  const [year, value] = month.split("-").map(Number);
  return { year, month: value };
}

export function toMonthKey(year: number, month: number) {
  return `${pad(year, 4)}-${pad(month)}`;
}

export function monthOf(date: string) {
  return date.slice(0, 7);
}

export function daysInMonth(month: string) {
  const { year, month: value } = parseMonth(month);
  return new Date(Date.UTC(year, value, 0)).getUTCDate();
}

export function addMonths(month: string, delta: number) {
  const { year, month: value } = parseMonth(month);
  const index = year * 12 + (value - 1) + delta;
  return toMonthKey(Math.floor(index / 12), (index % 12) + 1);
}

export function firstDayOf(month: string) {
  return `${month}-01`;
}

export function lastDayOf(month: string) {
  return `${month}-${pad(daysInMonth(month))}`;
}

export function dateInMonth(month: string, dayOfMonth: number) {
  const clamped = Math.min(Math.max(dayOfMonth, 1), daysInMonth(month));
  return `${month}-${pad(clamped)}`;
}

function toUtcMs(date: string) {
  const { year, month, day } = parseIsoDate(date);
  return Date.UTC(year, month - 1, day);
}

export function daysBetween(from: string, to: string) {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

export function addDays(date: string, delta: number) {
  const shifted = new Date(toUtcMs(date) + delta * DAY_MS);
  return toIsoDate(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

export function weekdayIndex(date: string) {
  return (new Date(toUtcMs(date)).getUTCDay() + 6) % 7;
}

export function todayIn(timeZone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function localToday() {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function compareMonths(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}
