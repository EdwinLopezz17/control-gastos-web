import { addMonths, dateInMonth, monthOf, toMonthKey } from "@/lib/dates";

export function nextOccurrence(dayOfMonth: number, from: string) {
  const thisMonth = dateInMonth(monthOf(from), dayOfMonth);
  return thisMonth >= from ? thisMonth : dateInMonth(addMonths(monthOf(from), 1), dayOfMonth);
}

export function nextAnnualOccurrence(month: number, dayOfMonth: number, from: string) {
  const year = Number(from.slice(0, 4));
  const thisYear = dateInMonth(toMonthKey(year, month), dayOfMonth);
  return thisYear >= from ? thisYear : dateInMonth(toMonthKey(year + 1, month), dayOfMonth);
}
