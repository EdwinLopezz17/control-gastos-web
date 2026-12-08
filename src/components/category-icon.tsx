import { createElement } from "react";
import { Car, Drama, GraduationCap, HeartPulse, House, Plane, Receipt, ShoppingBag, Tag, Utensils, Wifi, type LucideIcon } from "lucide-react";
import { REST_CATEGORY, UNCATEGORIZED } from "@/lib/catalog";
import { cx } from "./ui";

const ICONS: Record<string, LucideIcon> = {
  Alimentación: Utensils,
  Transporte: Car,
  Vivienda: House,
  Salud: HeartPulse,
  Entretenimiento: Drama,
  Compras: ShoppingBag,
  Educación: GraduationCap,
  Servicios: Wifi,
  Viajes: Plane,
  Otros: Receipt,
  [UNCATEGORIZED]: Receipt,
  [REST_CATEGORY]: Receipt,
};

export function CategoryIcon({ category, className }: { category: string; className?: string }) {
  return createElement(ICONS[category] ?? Tag, { className, "aria-hidden": true });
}

export function CategoryAvatar({ category, className }: { category: string; className?: string }) {
  return (
    <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent", className)}>
      <CategoryIcon category={category} className="size-[48%]" />
    </span>
  );
}
