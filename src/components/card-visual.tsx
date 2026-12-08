"use client";

import { AlertCircle, Bell, CalendarClock, Check, Clock, PhoneCall } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { daysBetween } from "@/lib/dates";
import { dayMonth, money, relativeDays } from "@/lib/format";
import type { CardAlert, CardOverview, CardTone } from "@/lib/types";
import { cx } from "./ui";

const TONE_GRADIENTS: Record<CardTone, string> = {
  URGENT: "linear-gradient(135deg, #7a0f1e, #e5383b)",
  PENDING: "linear-gradient(135deg, #4a0e18, #a62633)",
  CONSUMED: "linear-gradient(135deg, #0a3a2b, #1f7d5b)",
  NEUTRAL: "linear-gradient(135deg, #0e1726, #22324f)",
};

export function CreditCardVisual({
  alias,
  bank,
  lastDigits,
  tone,
  badge,
  footer,
  className,
}: {
  alias: string;
  bank: string;
  lastDigits: string;
  tone: CardTone;
  badge?: ReactNode;
  footer: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx("relative flex aspect-[1.75] min-h-44 flex-col justify-between overflow-hidden rounded-[22px] p-5 text-[#f7f4ee]", className)}
      style={{ background: TONE_GRADIENTS[tone] }}
    >
      <div aria-hidden className="absolute -right-16 -top-20 size-56 rounded-full bg-white/[0.06]" />
      <div aria-hidden className="absolute -bottom-24 -left-10 size-56 rounded-full bg-black/10" />
      <div className="relative min-w-0">
        <div className="flex min-h-7 items-center justify-between gap-3">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d9bc8c]">{bank || "Tarjeta"}</p>
          {badge}
        </div>
        <p className="truncate font-display text-2xl">{alias}</p>
      </div>
      <p className="relative font-mono text-[15px] tracking-[0.25em] text-white/85">•••• •••• •••• {lastDigits || "••••"}</p>
      <div className="relative">{footer}</div>
    </div>
  );
}

export function GlassBadge({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
      {icon}
      {children}
    </span>
  );
}

export function FooterValue({ label, value, end }: { label: string; value: string; end?: boolean }) {
  return (
    <div className={end ? "text-right" : undefined}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">{label}</p>
      <p className="text-sm font-semibold">{value}</p>
    </div>
  );
}

function toneBadge(overview: CardOverview) {
  const when = relativeDays(overview.daysToStatement);
  switch (overview.tone) {
    case "URGENT":
      return <GlassBadge icon={<AlertCircle className="size-3.5" />}>Corta {when}</GlassBadge>;
    case "PENDING":
      return <GlassBadge icon={<Clock className="size-3.5" />}>Corta {when}</GlassBadge>;
    case "CONSUMED":
      return <GlassBadge icon={<Check className="size-3.5" />}>Consumida</GlassBadge>;
    default:
      return <GlassBadge>Opcional</GlassBadge>;
  }
}

function StatusToggle({
  checked,
  checkedLabel,
  uncheckedLabel,
  attention,
  onClick,
}: {
  checked: boolean;
  checkedLabel: string;
  uncheckedLabel: string;
  attention?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={onClick}
      className={cx(
        "flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border text-xs font-semibold transition",
        checked && "border-transparent bg-good-soft text-good",
        !checked && attention && "border-warn/40 bg-warn-soft text-warn",
        !checked && !attention && "border-outline text-ink hover:bg-surface-high",
      )}
    >
      {checked && <Check className="size-3.5" />}
      {checked ? checkedLabel : uncheckedLabel}
    </button>
  );
}

export function CardTile({
  overview,
  today,
  onToggleUsed,
  onTogglePaid,
}: {
  overview: CardOverview;
  today: string;
  onToggleUsed: () => void;
  onTogglePaid: () => void;
}) {
  const { card, status, tone } = overview;
  const paymentSoon = !status.paid && overview.daysToPayment <= card.reminderDaysBefore;
  const membershipDays = overview.nextMembershipDate ? daysBetween(today, overview.nextMembershipDate) : null;
  const showMembership = membershipDays !== null && membershipDays <= card.membershipReminderDays;

  return (
    <article
      className={cx(
        "flex flex-col gap-2.5 rounded-[28px] border border-outline bg-surface p-1.5 shadow-sm",
        tone === "URGENT" && "aura-urgent",
        tone === "PENDING" && "ring-1 ring-bad/30",
      )}
    >
      <Link href={`/tarjetas/${card.id}`} className="rounded-[22px] focus-visible:outline-2 focus-visible:outline-accent">
        <CreditCardVisual
          alias={card.alias}
          bank={card.bank}
          lastDigits={card.lastDigits}
          tone={tone}
          badge={toneBadge(overview)}
          footer={
            <div className="flex items-end gap-5">
              <FooterValue label="Corte" value={dayMonth(overview.nextStatementDate)} />
              <FooterValue label="Pago" value={dayMonth(overview.nextPaymentDate)} />
              <div className="flex-1" />
              <FooterValue label="Consumo" value={money(overview.spentThisMonth)} end />
            </div>
          }
        />
      </Link>
      <div className="flex gap-2 px-1.5 pb-1.5">
        <StatusToggle checked={status.markedAsUsed} checkedLabel="Consumida" uncheckedLabel="Marcar consumida" onClick={onToggleUsed} />
        <StatusToggle
          checked={status.paid}
          checkedLabel="Pagada"
          uncheckedLabel={paymentSoon ? `Pagar ${relativeDays(overview.daysToPayment)}` : "Marcar pagada"}
          attention={paymentSoon}
          onClick={onTogglePaid}
        />
      </div>
      {showMembership && overview.nextMembershipDate && (
        <div className="mx-1.5 mb-1.5 flex items-center gap-3 rounded-2xl bg-warn-soft px-4 py-2.5">
          <PhoneCall className="size-4 shrink-0 text-warn" />
          <div className="text-sm">
            <p className="font-semibold">
              Membresía se cobra {relativeDays(membershipDays)} ({dayMonth(overview.nextMembershipDate)})
            </p>
            <p className="text-xs text-ink-soft">Llama a {card.bank || "tu banco"} para confirmar o pedir la exoneración</p>
          </div>
        </div>
      )}
    </article>
  );
}

const ALERT_COPY: Record<CardAlert["type"], { icon: ReactNode; text: (alert: CardAlert) => string }> = {
  PENDING_USAGE: {
    icon: <Clock className="size-4" />,
    text: (a) => `Usa ${a.cardAlias}: corta ${relativeDays(a.daysLeft)} (${dayMonth(a.date)})`,
  },
  PAYMENT_DUE: {
    icon: <CalendarClock className="size-4" />,
    text: (a) => `Paga ${a.cardAlias} ${relativeDays(a.daysLeft)} (${dayMonth(a.date)})`,
  },
  MEMBERSHIP_FEE: {
    icon: <Bell className="size-4" />,
    text: (a) => `Membresía de ${a.cardAlias} se cobra ${relativeDays(a.daysLeft)} (${dayMonth(a.date)})`,
  },
};

export function AlertsList({ alerts }: { alerts: CardAlert[] }) {
  if (alerts.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {alerts.map((alert) => (
        <li key={`${alert.type}-${alert.cardId}`}>
          <Link
            href={`/tarjetas/${alert.cardId}`}
            className={cx(
              "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition hover:opacity-90",
              alert.daysLeft <= 1 ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn",
            )}
          >
            {ALERT_COPY[alert.type].icon}
            <span className="text-ink">{ALERT_COPY[alert.type].text(alert)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
