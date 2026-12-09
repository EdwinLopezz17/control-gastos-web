"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { ImportPanel } from "@/components/import-panel";
import { Button, PageHeader, Panel, Skeleton } from "@/components/ui";
import { api, useApi } from "@/lib/api-client";
import type { User } from "@/lib/types";

function AccountPanel() {
  const { data } = useApi<{ user: User }>("/api/v1/auth/me");
  const router = useRouter();
  const user = data?.user;

  async function logout() {
    await api("/api/v1/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <Panel className="flex flex-wrap items-center gap-4">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary font-display text-2xl text-on-primary">
        {(user?.name || user?.email || "?").charAt(0).toUpperCase()}
      </span>
      <div className="min-w-[12rem] flex-1">
        {user ? (
          <>
            <p className="truncate font-display text-2xl">{user.name || "Mi cuenta"}</p>
            <p className="truncate text-sm text-ink-soft">{user.email}</p>
          </>
        ) : (
          <>
            <Skeleton className="h-7 w-40" />
            <Skeleton className="mt-2 h-4 w-56" />
          </>
        )}
      </div>
      <Button variant="secondary" onClick={logout} className="w-full sm:w-auto">
        <LogOut className="size-4" /> Cerrar sesión
      </Button>
    </Panel>
  );
}

export default function ProfilePage() {
  return (
    <>
      <PageHeader overline="Tu cuenta" title="Perfil" />
      <div className="flex flex-col gap-5">
        <AccountPanel />
        <ImportPanel />
      </div>
    </>
  );
}
