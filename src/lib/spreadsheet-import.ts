import type { CellValue } from "read-excel-file/browser";
import { CATALOG_CATEGORIES, EXPENSE_CATALOG, INCOME_SOURCES } from "./catalog";
import { toIsoDate } from "./dates";
import { normalizeKey } from "./text";
import type { Card, ExpenseKind } from "./types";
import type { ImportExpense, ImportIncome } from "./validation";

type Cell = CellValue | null | undefined;
type Row = Cell[];
export type WorkbookSheet = { sheet: string; data: Row[] };

export type RowRef = { sheet: string; row: number };
export type ImportIssue = RowRef & { message: string };
export type SheetReport = { name: string; kind: "expenses" | "incomes" | "ignored"; rows: number; reason?: string };

export type ParsedWorkbook = {
  expenses: (RowRef & { value: ImportExpense })[];
  incomes: (RowRef & { value: ImportIncome })[];
  errors: ImportIssue[];
  unknownCards: { name: string; rows: number }[];
  newCategories: string[];
  sheets: SheetReport[];
};

export type ImportContext = { today: string; customCategories: string[]; cards: Card[] };

const HEADER_SCAN_ROWS = 15;
const MIN_YEAR = 2000;
const CUSTOM_CATEGORY_MAX = 30;
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;
const FALLBACK_CATEGORY = "Otros";
const FALLBACK_SOURCE = "Otro";
const LAST_SERIAL_DATE_YEAR = 1909;
const FIRST_REAL_SERIAL = 61;

const EXPENSE_COLUMNS = {
  date: ["fecha", "dia", "date"],
  amount: ["monto", "importe", "total", "valor", "precio", "amount", "gasto", "soles"],
  subcategory: ["subcategoria", "sub categoria", "subcategory"],
  category: ["categoria", "category", "rubro"],
  description: ["descripcion", "concepto", "detalle", "nota", "notas", "comentario", "glosa", "description"],
  kind: ["tipo", "clase", "kind"],
  payment: ["medio de pago", "metodo de pago", "forma de pago", "tarjeta", "banco", "pago", "cuenta", "card"],
};

const INCOME_COLUMNS = {
  date: EXPENSE_COLUMNS.date,
  amount: EXPENSE_COLUMNS.amount,
  source: ["fuente", "origen", "concepto", "descripcion", "detalle", "source", "tipo"],
};

const HELP_SHEET = /^(ejemplo|ayuda|instruccion|leeme|lista|catalogo)/;
const CASH_WORDS = /^(efectivo|debito|cash|contado|yape|plin|transferencia)/;

const MONTH_NAMES: Record<string, number> = {
  ene: 1, enero: 1, jan: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, apr: 4, may: 5, mayo: 5,
  jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, aug: 8, set: 9, sep: 9, sept: 9, septiembre: 9, setiembre: 9,
  oct: 10, octubre: 10, nov: 11, noviembre: 11, dic: 12, diciembre: 12, dec: 12,
};

type Columns = Record<string, string[]>;
type ColumnMap = Partial<Record<string, number>>;

function matchColumns(row: Row, columns: Columns) {
  const map: ColumnMap = {};
  row.forEach((cell, index) => {
    if (typeof cell !== "string") return;
    const header = normalizeKey(cell);
    if (!header) return;
    const field = Object.keys(columns).find(
      (candidate) => map[candidate] === undefined && columns[candidate].some((alias) => header === alias || header.startsWith(`${alias} `)),
    );
    if (field) map[field] = index;
  });
  return map;
}

function findHeader(data: Row[], columns: Columns) {
  for (let index = 0; index < Math.min(HEADER_SCAN_ROWS, data.length); index++) {
    const map = matchColumns(data[index], columns);
    if (map.date !== undefined && map.amount !== undefined) return { index, map };
  }
  return null;
}

function isEmpty(cell: Cell) {
  return cell === null || cell === undefined || (typeof cell === "string" && cell.trim() === "");
}

function cellText(cell: Cell) {
  if (cell instanceof Date) return toIsoDate(cell.getUTCFullYear(), cell.getUTCMonth() + 1, cell.getUTCDate());
  if (typeof cell === "number") return String(cell);
  if (typeof cell === "string") return cell.replace(/\s+/g, " ").trim();
  return "";
}

function validDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return toIsoDate(year, month, day);
}

const fullYear = (year: number) => (year < 100 ? 2000 + year : year);

function parseDateText(text: string) {
  const iso = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numeric = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/);
  if (numeric) {
    const [first, second, year] = [Number(numeric[1]), Number(numeric[2]), fullYear(Number(numeric[3]))];
    const isMonthFirst = first <= 12 && second > 12;
    return isMonthFirst ? validDate(year, first, second) : validDate(year, second, first);
  }

  const named = normalizeKey(text).match(/^(\d{1,2}) (?:de )?([a-z]+) (?:de |del )?(\d{2}|\d{4})\b/);
  if (named && MONTH_NAMES[named[2]]) return validDate(fullYear(Number(named[3])), MONTH_NAMES[named[2]], Number(named[1]));
  return null;
}

function parseDate(cell: Cell, today: string): { date: string } | { error: string } {
  if (isEmpty(cell)) return { error: "Falta la fecha" };
  let date: string | null = null;
  if (cell instanceof Date) date = cellText(cell);
  else if (typeof cell === "number" && cell > 0 && cell < 2_958_466) {
    const value = new Date(EXCEL_EPOCH_MS + Math.floor(cell) * DAY_MS);
    date = toIsoDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  } else if (typeof cell === "string") date = parseDateText(cell.trim());

  if (!date) return { error: `Fecha no reconocida: «${cellText(cell)}». Usa el formato DD/MM/AAAA` };
  if (Number(date.slice(0, 4)) < MIN_YEAR) return { error: `La fecha ${date} es anterior al año ${MIN_YEAR}` };
  if (date > today) return { error: `La fecha ${date} es futura` };
  return { date };
}

function parseAmountText(text: string) {
  let value = text.toLowerCase().replace(/s\/\.?|pen|soles|usd|\$|\s/g, "");
  if (/^\(.*\)$/.test(value)) value = value.slice(1, -1);
  value = value.replace(/^[-+]|-$/g, "");
  if (!/^\d[\d.,]*$/.test(value)) return null;

  const lastComma = value.lastIndexOf(",");
  const lastDot = value.lastIndexOf(".");
  let decimal: "," | "." | null = ".";
  if (lastComma >= 0 && lastDot >= 0) decimal = lastComma > lastDot ? "," : ".";
  else if (lastComma >= 0) decimal = /^\d{1,3}(,\d{3})+$/.test(value) ? null : ",";

  const thousands = decimal === "," ? /\./g : /,/g;
  const normalized = value.replace(thousands, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

// A number that accidentally got a date format (58 shown as 27/02/1900) is read back as a 1900 date.
// Excel counts a fictitious 29/02/1900, so serials below 61 sit one day off the 1899-12-30 epoch.
function serialFromDate(date: Date) {
  if (date.getUTCFullYear() > LAST_SERIAL_DATE_YEAR) return null;
  const days = (date.getTime() - EXCEL_EPOCH_MS) / DAY_MS;
  return days < FIRST_REAL_SERIAL ? days - 1 : days;
}

function parseAmount(cell: Cell): { amount: number } | { error: string } {
  if (isEmpty(cell)) return { error: "Falta el monto" };
  const raw =
    typeof cell === "number" ? cell : typeof cell === "string" ? parseAmountText(cell) : cell instanceof Date ? serialFromDate(cell) : null;
  if (raw === null || !Number.isFinite(raw)) return { error: `Monto no reconocido: «${cellText(cell)}»` };
  // Bank statements usually export charges as negative numbers; the sign carries no meaning for an expense list.
  const amount = Math.round(Math.abs(raw) * 100) / 100;
  if (amount === 0) return { error: "El monto es 0" };
  if (amount > 9_999_999_999) return { error: "El monto es demasiado grande" };
  return { amount };
}

const isIncomeKind = (cell: Cell) => normalizeKey(cellText(cell)).startsWith("ingreso");

function resolveSource(raw: string) {
  const source = raw.slice(0, 100);
  return INCOME_SOURCES.find((option) => normalizeKey(option) === normalizeKey(source)) ?? (source || FALLBACK_SOURCE);
}

function parseKind(cell: Cell): ExpenseKind {
  const key = normalizeKey(cellText(cell));
  if (key.startsWith("nec")) return "NECESIDAD";
  if (key.startsWith("gus") || key.startsWith("des")) return "GUSTO";
  return "OTRO";
}

function createCategoryResolver(customCategories: string[]) {
  const categories = new Map([...CATALOG_CATEGORIES, ...customCategories].map((name) => [normalizeKey(name), name]));
  const subcategories = new Map<string, { category: string; subcategory: string }>();
  for (const [category, list] of Object.entries(EXPENSE_CATALOG)) {
    for (const subcategory of list) {
      const key = normalizeKey(subcategory);
      if (!subcategories.has(key)) subcategories.set(key, { category, subcategory });
    }
  }
  const created: string[] = [];

  function resolve(rawCategory: string, rawSubcategory: string): { category: string; subcategory: string } | { error: string } {
    const subcategoryKey = normalizeKey(rawSubcategory);
    let category: string;
    if (!rawCategory) {
      category = subcategories.get(subcategoryKey)?.category ?? FALLBACK_CATEGORY;
    } else {
      const key = normalizeKey(rawCategory);
      const known = categories.get(key);
      if (known) category = known;
      else if (rawCategory.length > CUSTOM_CATEGORY_MAX) {
        return { error: `La categoría «${rawCategory}» supera los ${CUSTOM_CATEGORY_MAX} caracteres` };
      } else {
        category = rawCategory;
        categories.set(key, category);
        created.push(category);
      }
    }
    const catalogSubcategory = EXPENSE_CATALOG[category]?.find((candidate) => normalizeKey(candidate) === subcategoryKey);
    return { category, subcategory: catalogSubcategory ?? rawSubcategory.slice(0, 60) };
  }

  return { resolve, created };
}

function createCardResolver(cards: Card[]) {
  const byName = new Map<string, Card>();
  for (const card of cards) {
    byName.set(normalizeKey(card.alias), card);
    if (card.bank) byName.set(normalizeKey(`${card.bank} ${card.alias}`), card);
  }
  const banks = new Map<string, Card[]>();
  for (const card of cards.filter((candidate) => candidate.bank)) {
    const key = normalizeKey(card.bank);
    banks.set(key, [...(banks.get(key) ?? []), card]);
  }
  const unknown = new Map<string, number>();

  function resolve(raw: string): string | null {
    const key = normalizeKey(raw);
    if (!key || CASH_WORDS.test(key)) return null;
    const exact = byName.get(key);
    if (exact) return exact.id;
    const digits = raw.match(/\d{4}/)?.[0];
    const byDigits = digits ? cards.find((card) => card.lastDigits === digits) : undefined;
    if (byDigits) return byDigits.id;
    const onlyCardOfBank = banks.get(key);
    if (onlyCardOfBank?.length === 1) return onlyCardOfBank[0].id;
    const contained = cards.find((card) => normalizeKey(card.alias).length >= 3 && key.includes(normalizeKey(card.alias)));
    if (contained) return contained.id;
    unknown.set(raw, (unknown.get(raw) ?? 0) + 1);
    return null;
  }

  return { resolve, unknown };
}

function classifySheet(name: string): SheetReport["kind"] {
  const key = normalizeKey(name);
  if (HELP_SHEET.test(key)) return "ignored";
  return key.includes("ingreso") ? "incomes" : "expenses";
}

export function parseWorkbook(sheets: WorkbookSheet[], context: ImportContext): ParsedWorkbook {
  const result: ParsedWorkbook = { expenses: [], incomes: [], errors: [], unknownCards: [], newCategories: [], sheets: [] };
  const categories = createCategoryResolver(context.customCategories);
  const cards = createCardResolver(context.cards);
  const fail = (sheet: string, row: number, message: string) => result.errors.push({ sheet, row, message });

  for (const { sheet, data } of sheets) {
    const kind = classifySheet(sheet);
    if (kind === "ignored") {
      result.sheets.push({ name: sheet, kind, rows: 0, reason: "es una hoja de ayuda o ejemplo" });
      continue;
    }
    const header = findHeader(data, kind === "incomes" ? INCOME_COLUMNS : EXPENSE_COLUMNS);
    if (!header) {
      result.sheets.push({ name: sheet, kind: "ignored", rows: 0, reason: "no tiene columnas «Fecha» y «Monto»" });
      continue;
    }

    let rows = 0;
    data.slice(header.index + 1).forEach((cells, offset) => {
      const rowNumber = header.index + offset + 2;
      if (cells.every(isEmpty)) return;
      const cell = (column: number | undefined) => (column === undefined ? null : cells[column]);
      rows++;

      const date = parseDate(cell(header.map.date), context.today);
      if ("error" in date) return fail(sheet, rowNumber, date.error);
      const amount = parseAmount(cell(header.map.amount));
      if ("error" in amount) return fail(sheet, rowNumber, amount.error);

      if (kind === "incomes") {
        const source = resolveSource(cellText(cell(header.map.source)));
        result.incomes.push({ sheet, row: rowNumber, value: { amount: amount.amount, date: date.date, source } });
        return;
      }

      if (isIncomeKind(cell(header.map.kind))) {
        const rawSource = [header.map.category, header.map.subcategory, header.map.description].map((column) => cellText(cell(column))).find(Boolean);
        result.incomes.push({ sheet, row: rowNumber, value: { amount: amount.amount, date: date.date, source: resolveSource(rawSource ?? "") } });
        return;
      }

      const category = categories.resolve(cellText(cell(header.map.category)), cellText(cell(header.map.subcategory)));
      if ("error" in category) return fail(sheet, rowNumber, category.error);
      result.expenses.push({
        sheet,
        row: rowNumber,
        value: {
          amount: amount.amount,
          date: date.date,
          kind: parseKind(cell(header.map.kind)),
          category: category.category,
          subcategory: category.subcategory,
          description: cellText(cell(header.map.description)).slice(0, 255),
          cardId: cards.resolve(cellText(cell(header.map.payment))),
        },
      });
    });
    result.sheets.push({ name: sheet, kind, rows });
  }

  result.unknownCards = [...cards.unknown].map(([name, rows]) => ({ name, rows }));
  result.newCategories = categories.created;
  return result;
}
