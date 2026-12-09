"use client";

import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { api, ApiClientError, refreshAll } from "@/lib/api-client";
import { localToday, monthOf } from "@/lib/dates";
import { money, monthShort, monthTitle } from "@/lib/format";
import { parseWorkbook, type ImportIssue, type ParsedWorkbook } from "@/lib/spreadsheet-import";
import type { Card, ImportResult } from "@/lib/types";
import { IMPORT_MAX_ROWS } from "@/lib/validation";
import { Button, cx, Panel, PanelTitle } from "./ui";

const TEMPLATE_URL = "/plantilla-control-gastos.xlsx";
const VISIBLE_ERRORS = 100;

type Preview = { fileName: string; parsed: ParsedWorkbook; check: ImportResult };
type State =
  | { step: "idle"; error?: string }
  | { step: "reading"; fileName: string }
  | { step: "preview"; preview: Preview; importing: boolean; error?: string }
  | { step: "done"; result: ImportResult; months: number };

type MonthRow = { month: string; expenses: number; spent: number; incomes: number; earned: number };

function payload(parsed: ParsedWorkbook, dryRun: boolean) {
  return {
    dryRun,
    expenses: parsed.expenses.map((row) => row.value),
    incomes: parsed.incomes.map((row) => row.value),
  };
}

function monthsToImport({ parsed, check }: Preview) {
  const skippedExpenses = new Set(check.expenses.duplicates);
  const skippedIncomes = new Set(check.incomes.duplicates);
  const months = new Map<string, MonthRow>();
  const row = (date: string) => {
    const month = monthOf(date);
    const existing = months.get(month) ?? { month, expenses: 0, spent: 0, incomes: 0, earned: 0 };
    months.set(month, existing);
    return existing;
  };
  parsed.expenses.forEach(({ value }, index) => {
    if (skippedExpenses.has(index)) return;
    const target = row(value.date);
    target.expenses++;
    target.spent += value.amount;
  });
  parsed.incomes.forEach(({ value }, index) => {
    if (skippedIncomes.has(index)) return;
    const target = row(value.date);
    target.incomes++;
    target.earned += value.amount;
  });
  return [...months.values()].sort((a, b) => b.month.localeCompare(a.month));
}

const monthWithYear = (month: string) => `${monthShort(month)} ${month.slice(0, 4)}`;

function plural(count: number, singular: string, pluralForm = `${singular}s`) {
  return `${count.toLocaleString("es-PE")} ${count === 1 ? singular : pluralForm}`;
}

function describeTotals(expenses: number, incomes: number) {
  const parts = [expenses > 0 && plural(expenses, "gasto"), incomes > 0 && plural(incomes, "ingreso")].filter(Boolean);
  return parts.join(" y ");
}

async function readWorkbook(file: File) {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  return readXlsxFile(file);
}

export function ImportPanel() {
  const [state, setState] = useState<State>({ step: "idle" });
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setState({ step: "idle", error: "Solo se aceptan archivos .xlsx. Si tienes un .xls o .csv, ábrelo en Excel y usa «Guardar como» → Libro de Excel (.xlsx)." });
      return;
    }
    setState({ step: "reading", fileName: file.name });
    try {
      const [sheets, cards, categories] = await Promise.all([
        readWorkbook(file),
        api<{ cards: Card[] }>("/api/v1/cards"),
        api<{ custom: string[] }>("/api/v1/categories"),
      ]);
      const parsed = parseWorkbook(sheets, { today: localToday(), customCategories: categories.custom, cards: cards.cards });
      if (parsed.expenses.length > IMPORT_MAX_ROWS || parsed.incomes.length > IMPORT_MAX_ROWS) {
        setState({ step: "idle", error: `El archivo tiene más de ${IMPORT_MAX_ROWS.toLocaleString("es-PE")} filas por tipo. Divídelo en varios archivos.` });
        return;
      }
      const check = await api<ImportResult>("/api/v1/import", { method: "POST", body: payload(parsed, true) });
      setState({ step: "preview", preview: { fileName: file.name, parsed, check }, importing: false });
    } catch (error) {
      const message = error instanceof ApiClientError ? error.message : "No se pudo leer el archivo. Verifica que sea un Excel (.xlsx) válido.";
      setState({ step: "idle", error: message });
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function confirmImport(preview: Preview) {
    setState({ step: "preview", preview, importing: true });
    try {
      const result = await api<ImportResult>("/api/v1/import", { method: "POST", body: payload(preview.parsed, false) });
      await refreshAll();
      setState({ step: "done", result, months: monthsToImport({ ...preview, check: result }).length });
    } catch (error) {
      setState({ step: "preview", preview, importing: false, error: error instanceof ApiClientError ? error.message : "No se pudo importar" });
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    handleFile(event.dataTransfer.files[0]);
  }

  const reset = () => setState({ step: "idle" });

  return (
    <Panel>
      <PanelTitle
        title="Importar desde Excel"
        subtitle="Sube tus registros pasados en un archivo .xlsx para completar meses anteriores."
        action={
          <a href={TEMPLATE_URL} download className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-outline px-3 py-1.5 text-xs font-semibold hover:bg-surface-high">
            <Download className="size-3.5" /> Plantilla
          </a>
        }
      />

      {(state.step === "idle" || state.step === "reading") && (
        <>
          <label
            htmlFor={inputId}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cx(
              "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition",
              dragging ? "border-accent bg-accent-soft" : "border-outline bg-surface-low hover:bg-surface-high",
              state.step === "reading" && "pointer-events-none opacity-60",
            )}
          >
            <FileSpreadsheet className="size-8 text-accent" />
            <span className="text-sm font-semibold">
              {state.step === "reading" ? `Leyendo ${state.fileName}…` : "Elige o arrastra tu archivo .xlsx"}
            </span>
            <span className="text-xs text-ink-soft">Revisarás un resumen antes de guardar nada.</span>
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              disabled={state.step === "reading"}
              onChange={(event) => handleFile(event.target.files?.[0])}
            />
          </label>
          {state.step === "idle" && state.error && <p className="mt-3 text-sm text-bad">{state.error}</p>}
          <FormatHelp />
        </>
      )}

      {state.step === "preview" && (
        <PreviewView
          preview={state.preview}
          importing={state.importing}
          error={state.error}
          onCancel={reset}
          onConfirm={() => confirmImport(state.preview)}
        />
      )}

      {state.step === "done" && <DoneView result={state.result} months={state.months} onAgain={reset} />}
    </Panel>
  );
}

function FormatHelp() {
  return (
    <details className="mt-4 rounded-2xl bg-surface-low px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold">¿Qué formato debe tener el archivo?</summary>
      <div className="mt-3 flex flex-col gap-2 text-ink-soft">
        <p>
          Una sola tabla, con una fila por gasto o ingreso. Usa la <strong className="text-ink">plantilla</strong> o tu propio Excel: necesitamos una fila de
          encabezados con al menos <strong className="text-ink">Fecha</strong> y <strong className="text-ink">Monto</strong>. Columnas opcionales:
        </p>
        <ul className="list-disc pl-5">
          <li><strong className="text-ink">Tipo</strong>: Necesidad, Gusto u Otro. Escribe <strong className="text-ink">Ingreso</strong> para registrar un ingreso.</li>
          <li><strong className="text-ink">Categoría</strong> y <strong className="text-ink">Subcategoría</strong>: si la categoría no existe, se crea. Sin categoría va a «Otros». En los ingresos, la categoría es la fuente (Sueldo, Bono…).</li>
          <li><strong className="text-ink">Descripción</strong> (o Concepto, Detalle).</li>
          <li><strong className="text-ink">Medio de pago</strong>: el alias de una de tus tarjetas o sus últimos 4 dígitos. Vacío o «Efectivo» = efectivo / débito.</li>
        </ul>
        <p>Fechas como 15/03/2025 o 2025-03-15; montos como 1,250.50 o 1250,50. Las hojas «Ejemplo» y «Ayuda» se ignoran.</p>
        <p>Si subes el mismo archivo dos veces, las filas que ya existen se omiten.</p>
      </div>
    </details>
  );
}

function Stat({ label, value, caption, tone }: { label: string; value: string; caption?: string; tone?: "bad" }) {
  return (
    <div className="min-w-0 rounded-2xl bg-surface-low p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{label}</p>
      <p className={cx("mt-1 truncate font-display text-2xl", tone === "bad" && "text-bad")}>{value}</p>
      {caption && <p className="mt-0.5 text-xs text-ink-soft">{caption}</p>}
    </div>
  );
}

function IssueList({ issues }: { issues: ImportIssue[] }) {
  return (
    <ul className="mt-2 flex max-h-64 flex-col gap-1 overflow-y-auto text-xs">
      {issues.slice(0, VISIBLE_ERRORS).map((issue) => (
        <li key={`${issue.sheet}-${issue.row}`} className="flex gap-2">
          <span className="shrink-0 font-mono text-ink-soft">
            {issue.sheet} · fila {issue.row}
          </span>
          <span>{issue.message}</span>
        </li>
      ))}
      {issues.length > VISIBLE_ERRORS && <li className="text-ink-soft">…y {issues.length - VISIBLE_ERRORS} más.</li>}
    </ul>
  );
}

function PreviewView({
  preview,
  importing,
  error,
  onCancel,
  onConfirm,
}: {
  preview: Preview;
  importing: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { parsed, check } = preview;
  const months = monthsToImport(preview);
  const toCreate = check.expenses.created + check.incomes.created;
  const duplicates = check.expenses.duplicates.length + check.incomes.duplicates.length;
  const totalSpent = months.reduce((sum, month) => sum + month.spent, 0);
  const totalEarned = months.reduce((sum, month) => sum + month.earned, 0);
  const ignoredSheets = parsed.sheets.filter((sheet) => sheet.kind === "ignored");
  const range = months.length > 0 ? `${monthWithYear(months[months.length - 1].month)} – ${monthWithYear(months[0].month)}` : undefined;

  return (
    <div className="flex flex-col gap-4">
      <p className="flex min-w-0 items-center gap-2 text-sm">
        <FileSpreadsheet className="size-4 shrink-0 text-accent" />
        <span className="truncate font-semibold">{preview.fileName}</span>
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Gastos" value={check.expenses.created.toLocaleString("es-PE")} caption={money(totalSpent)} />
        <Stat label="Ingresos" value={check.incomes.created.toLocaleString("es-PE")} caption={money(totalEarned)} />
        <Stat label="Meses" value={String(months.length)} caption={range} />
        <Stat label="Omitidas" value={String(duplicates + parsed.errors.length)} caption="duplicadas o con error" tone={parsed.errors.length > 0 ? "bad" : undefined} />
      </div>

      <div className="flex flex-col gap-2 text-sm">
        {duplicates > 0 && (
          <Notice>
            {plural(duplicates, "fila ya estaba registrada", "filas ya estaban registradas")} (misma fecha, monto, categoría y descripción). No se
            duplicarán.
          </Notice>
        )}
        {check.newCategories.length > 0 && (
          <Notice>
            Se {check.newCategories.length === 1 ? "creará la categoría" : "crearán las categorías"}: {check.newCategories.join(", ")}.
          </Notice>
        )}
        {parsed.unknownCards.map((card) => (
          <Notice key={card.name} warn>
            No tienes una tarjeta «{card.name}» ({plural(card.rows, "fila")}): se guardarán como efectivo / débito. Si quieres asociarlas, crea la tarjeta
            antes de importar.
          </Notice>
        ))}
        {ignoredSheets.map((sheet) => (
          <Notice key={sheet.name}>
            Hoja «{sheet.name}» ignorada: {sheet.reason}.
          </Notice>
        ))}
      </div>

      {parsed.errors.length > 0 && (
        <details className="rounded-2xl border border-bad/30 bg-bad-soft px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-bad">
            {plural(parsed.errors.length, "fila tiene errores y no se importará", "filas tienen errores y no se importarán")}
          </summary>
          <IssueList issues={parsed.errors} />
        </details>
      )}

      {months.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-outline">
          <table className="w-full text-sm">
            <thead className="bg-surface-low text-left text-[11px] uppercase tracking-[0.12em] text-ink-soft">
              <tr>
                <th className="px-3 py-2 font-semibold sm:px-4">Mes</th>
                <th className="hidden px-4 py-2 text-right font-semibold sm:table-cell">Gastos</th>
                <th className="px-3 py-2 text-right sm:px-4 font-semibold">Gastado</th>
                <th className="px-3 py-2 text-right sm:px-4 font-semibold">Ingresos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {months.map((month) => (
                <tr key={month.month}>
                  <td className="px-3 py-2 font-medium sm:px-4">
                    <span className="sm:hidden">{monthWithYear(month.month)}</span>
                    <span className="hidden sm:inline">{monthTitle(month.month)}</span>
                    <span className="block text-xs font-normal text-ink-soft sm:hidden">{plural(month.expenses, "gasto")}</span>
                  </td>
                  <td className="hidden px-4 py-2 text-right tabular-nums sm:table-cell">{month.expenses}</td>
                  <td className="px-3 py-2 text-right sm:px-4 tabular-nums">{money(month.spent)}</td>
                  <td className="px-3 py-2 text-right sm:px-4 tabular-nums">{month.incomes > 0 ? money(month.earned) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {toCreate === 0 && (
        <p className="text-sm text-ink-soft">
          No hay filas nuevas para importar.
          {parsed.expenses.length + parsed.incomes.length === 0 && " Revisa que el archivo tenga encabezados «Fecha» y «Monto»."}
        </p>
      )}
      {error && <p className="text-sm text-bad">{error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={importing}>
          {toCreate === 0 ? "Elegir otro archivo" : "Cancelar"}
        </Button>
        {toCreate > 0 && (
          <Button onClick={onConfirm} loading={importing}>
            <Upload className="size-4" /> Importar {describeTotals(check.expenses.created, check.incomes.created)}
          </Button>
        )}
      </div>
    </div>
  );
}

function Notice({ children, warn }: { children: ReactNode; warn?: boolean }) {
  return (
    <p className={cx("flex gap-2 rounded-2xl px-3 py-2", warn ? "bg-bad-soft text-ink" : "bg-surface-low text-ink-soft")}>
      {warn && <AlertTriangle className="mt-0.5 size-4 shrink-0 text-bad" />}
      <span>{children}</span>
    </p>
  );
}

function DoneView({ result, months, onAgain }: { result: ImportResult; months: number; onAgain: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center">
      <CheckCircle2 className="size-10 text-good" />
      <p className="font-display text-2xl">Importación completa</p>
      <p className="max-w-md text-sm text-ink-soft">
        Se registraron {describeTotals(result.expenses.created, result.incomes.created) || "0 registros"} en {plural(months, "mes", "meses")}.
        {result.newCategories.length > 0 && ` Categorías nuevas: ${result.newCategories.join(", ")}.`} La app móvil los recibirá en su próxima
        sincronización.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Link href="/resumen" className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary hover:opacity-90">
          Ver resumen por mes
        </Link>
        <Button variant="secondary" onClick={onAgain}>
          Importar otro archivo
        </Button>
      </div>
    </div>
  );
}
