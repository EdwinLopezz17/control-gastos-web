"use client";

import { createContext, use, useCallback, useRef, useState, type ReactNode } from "react";

type Toast = { id: number; message: string; actionLabel?: string; onAction?: () => void };

const ToastContext = createContext<((toast: Omit<Toast, "id">) => void) | null>(null);

const TOAST_MS = 5000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback((next: Omit<Toast, "id">) => {
    clearTimeout(timer.current);
    const id = Date.now();
    setToast({ ...next, id });
    timer.current = setTimeout(() => setToast((current) => (current?.id === id ? null : current)), TOAST_MS);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-8">
        {toast && (
          <div className="pointer-events-auto flex items-center gap-4 rounded-2xl bg-[#0e1726] px-5 py-3 text-sm text-[#f7f4ee] shadow-xl">
            <span>{toast.message}</span>
            {toast.actionLabel && (
              <button
                className="font-semibold text-[#d9bc8c]"
                onClick={() => {
                  toast.onAction?.();
                  setToast(null);
                }}
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  );
}

export function useToast() {
  const show = use(ToastContext);
  if (!show) throw new Error("useToast debe usarse dentro de ToastProvider");
  return show;
}
