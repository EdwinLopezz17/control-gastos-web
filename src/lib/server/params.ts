import "server-only";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { monthOf, todayIn } from "@/lib/dates";
import { EXPENSE_KINDS } from "@/lib/types";
import { monthKey } from "@/lib/validation";
import { env } from "./env";

const isoDate = z.iso.date();

export function requestToday(request: NextRequest) {
  const value = request.nextUrl.searchParams.get("today");
  return value ? isoDate.parse(value) : todayIn(env.timeZone);
}

export function requestMonth(request: NextRequest, today = requestToday(request)) {
  const value = request.nextUrl.searchParams.get("month");
  return value ? monthKey.parse(value) : monthOf(today);
}

export function optionalDate(request: NextRequest, name: string) {
  const value = request.nextUrl.searchParams.get(name);
  return value ? isoDate.parse(value) : undefined;
}

export function optionalKind(request: NextRequest) {
  const value = request.nextUrl.searchParams.get("kind");
  return value ? z.enum(EXPENSE_KINDS).parse(value) : undefined;
}

export function uuidParam(value: string | undefined) {
  return z.uuid({ message: "Id inválido" }).parse(value);
}
