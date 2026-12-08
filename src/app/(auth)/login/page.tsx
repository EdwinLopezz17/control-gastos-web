import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Ingresar" };

export default function LoginPage() {
  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Bienvenido de vuelta</p>
      <h1 className="mb-8 font-display text-4xl">Ingresa a tu cuenta</h1>
      <AuthForm mode="login" />
    </>
  );
}
