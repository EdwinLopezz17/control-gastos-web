"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiClientError } from "@/lib/api-client";
import { Button, Field, TextInput } from "./ui";

function safeNext() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const isRegister = mode === "register";

  async function submit() {
    setLoading(true);
    setErrors({});
    try {
      await api(isRegister ? "/api/v1/auth/register" : "/api/v1/auth/login", {
        method: "POST",
        body: isRegister ? { email, password, name } : { email, password },
      });
      router.replace(safeNext());
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) setErrors({ form: error.message, ...error.fieldErrors() });
      setLoading(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {isRegister && (
        <Field label="Nombre" error={errors.name}>
          <TextInput autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="¿Cómo te llamas?" maxLength={100} />
        </Field>
      )}
      <Field label="Correo" error={errors.email}>
        <TextInput type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" />
      </Field>
      <Field label="Contraseña" error={errors.password} hint={isRegister ? "Mínimo 8 caracteres" : undefined}>
        <TextInput
          type="password"
          autoComplete={isRegister ? "new-password" : "current-password"}
          required
          minLength={isRegister ? 8 : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      {errors.form && <p className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{errors.form}</p>}
      <Button type="submit" loading={loading} className="mt-2 h-12">
        {isRegister ? "Crear cuenta" : "Ingresar"}
      </Button>
      <p className="text-center text-sm text-ink-soft">
        {isRegister ? "¿Ya tienes cuenta? " : "¿Aún no tienes cuenta? "}
        <Link href={isRegister ? "/login" : "/registro"} className="font-semibold text-ink underline decoration-accent underline-offset-4">
          {isRegister ? "Ingresa" : "Regístrate"}
        </Link>
      </p>
    </form>
  );
}
