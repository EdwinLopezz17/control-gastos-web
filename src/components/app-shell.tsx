"use client";

import { ChartPie, CreditCard, House, LogOut, PiggyBank, Plus, ReceiptText, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, Suspense, use, useState, type ReactNode } from "react";
import { SWRConfig } from "swr";
import { api, useApi } from "@/lib/api-client";
import type { Card, User } from "@/lib/types";
import { CardFormModal } from "./card-form";
import { ExpenseFormModal, type ExpenseDraft } from "./expense-form";
import { ToastProvider } from "./toast";
import { cx } from "./ui";

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Inicio", icon: House },
  { href: "/tarjetas", label: "Tarjetas", icon: CreditCard },
  { href: "/gastos", label: "Gastos", icon: ReceiptText },
  { href: "/analisis", label: "Análisis", icon: ChartPie },
  { href: "/resumen", label: "Resumen", icon: PiggyBank },
];

type Forms = {
  openExpense: (draft?: ExpenseDraft) => void;
  openCard: (card?: Card, onSaved?: (card: Card) => void) => void;
};

const FormsContext = createContext<Forms | null>(null);

export function useForms() {
  const forms = use(FormsContext);
  if (!forms) throw new Error("useForms debe usarse dentro de AppShell");
  return forms;
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function UserMenu({ compact }: { compact?: boolean }) {
  const { data } = useApi<{ user: User }>("/api/v1/auth/me");
  const router = useRouter();
  const user = data?.user;

  async function logout() {
    await api("/api/v1/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const initial = (user?.name || user?.email || "?").charAt(0).toUpperCase();
  return (
    <div className={cx("flex items-center gap-1", compact ? "" : "rounded-2xl border border-outline bg-surface p-1.5")}>
      <Link
        href="/perfil"
        aria-label="Mi perfil"
        title="Mi perfil"
        className={cx("flex min-w-0 flex-1 items-center gap-3 rounded-xl transition hover:bg-surface-high", compact ? "p-0.5" : "p-1.5")}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-on-primary">{initial}</span>
        {!compact && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user?.name || "Mi cuenta"}</p>
            <p className="truncate text-xs text-ink-soft">{user?.email ?? "…"}</p>
          </div>
        )}
      </Link>
      <button onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión" className="rounded-full p-2 text-ink-soft hover:bg-surface-high hover:text-ink">
        <LogOut className="size-4" />
      </button>
    </div>
  );
}

function NavItems({ variant, pathname }: { variant: "sidebar" | "bottom"; pathname: string | null }) {
  return NAV.map(({ href, label, icon: Icon }) => {
    const active = pathname !== null && isActive(pathname, href);
    if (variant === "bottom") {
      return (
        <Link key={href} href={href} className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium">
          <span className={cx("flex h-7 w-14 items-center justify-center rounded-full transition", active ? "bg-accent-soft text-ink" : "text-ink-soft")}>
            <Icon className="size-5" />
          </span>
          <span className={active ? "text-ink" : "text-ink-soft"}>{label}</span>
        </Link>
      );
    }
    return (
      <Link
        key={href}
        href={href}
        className={cx(
          "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition",
          active ? "bg-accent-soft text-ink" : "text-ink-soft hover:bg-surface-high hover:text-ink",
        )}
      >
        <Icon className={cx("size-5", active && "text-accent")} />
        {label}
      </Link>
    );
  });
}

function ActiveNavItems({ variant }: { variant: "sidebar" | "bottom" }) {
  return <NavItems variant={variant} pathname={usePathname()} />;
}

function Nav({ variant }: { variant: "sidebar" | "bottom" }) {
  return (
    <Suspense fallback={<NavItems variant={variant} pathname={null} />}>
      <ActiveNavItems variant={variant} />
    </Suspense>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [expenseDraft, setExpenseDraft] = useState<ExpenseDraft | null>(null);
  const [cardForm, setCardForm] = useState<{ card?: Card; onSaved?: (card: Card) => void } | null>(null);

  const forms: Forms = {
    openExpense: (draft = {}) => setExpenseDraft(draft),
    openCard: (card, onSaved) => setCardForm({ card, onSaved }),
  };

  return (
    <SWRConfig value={{ revalidateOnFocus: true, dedupingInterval: 2000 }}>
      <ToastProvider>
        <FormsContext value={forms}>
          <div className="min-h-dvh md:flex">
            <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-outline bg-surface-low px-4 py-6 md:flex">
              <Link href="/" className="mb-8 px-3">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Control de</span>
                <span className="font-display text-3xl">Gastos</span>
              </Link>
              <button
                onClick={() => forms.openExpense()}
                className="mb-6 flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary text-sm font-semibold text-on-primary shadow-sm hover:opacity-90"
              >
                <Plus className="size-4" /> Registrar gasto
              </button>
              <nav className="flex flex-1 flex-col gap-1">
                <Nav variant="sidebar" />
              </nav>
              <UserMenu />
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
              <header className="sticky top-0 z-30 flex items-center justify-between border-b border-outline bg-bg/90 px-5 py-3 backdrop-blur md:hidden">
                <Link href="/" className="font-display text-2xl">
                  Gastos
                </Link>
                <UserMenu compact />
              </header>
              <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-32 pt-6 md:px-10 md:pb-12 md:pt-10">{children}</main>
            </div>
          </div>

          <button
            onClick={() => forms.openExpense()}
            aria-label="Registrar gasto"
            className="fixed bottom-20 right-5 z-40 flex size-14 items-center justify-center rounded-2xl bg-primary text-on-primary shadow-lg md:hidden"
          >
            <Plus className="size-6" />
          </button>

          <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-outline bg-surface-low/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
            <Nav variant="bottom" />
          </nav>

          <ExpenseFormModal draft={expenseDraft} onClose={() => setExpenseDraft(null)} />
          <CardFormModal
            open={cardForm !== null}
            card={cardForm?.card}
            onSaved={cardForm?.onSaved}
            onClose={() => setCardForm(null)}
          />
        </FormsContext>
      </ToastProvider>
    </SWRConfig>
  );
}
