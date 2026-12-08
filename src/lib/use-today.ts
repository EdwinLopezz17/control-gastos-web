"use client";

import { useSyncExternalStore } from "react";
import { localToday } from "./dates";

function subscribeToMinutes(onChange: () => void) {
  const id = setInterval(onChange, 60_000);
  return () => clearInterval(id);
}

const serverSnapshot = () => null;

export function useToday() {
  return useSyncExternalStore(subscribeToMinutes, localToday, serverSnapshot);
}

function currentGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

export function useGreeting() {
  return useSyncExternalStore(subscribeToMinutes, currentGreeting, serverSnapshot);
}
