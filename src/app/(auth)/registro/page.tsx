import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function RegisterPage() {
  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Empieza gratis</p>
      <h1 className="mb-8 font-display text-4xl">Crea tu cuenta</h1>
      <AuthForm mode="register" />
    </>
  );
}
