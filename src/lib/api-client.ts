import useSWR, { mutate, type SWRConfiguration } from "swr";

export class ApiClientError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: { path: string; message: string }[],
  ) {
    super(message);
  }

  fieldErrors() {
    return Object.fromEntries((this.details ?? []).map((detail) => [detail.path, detail.message]));
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(path, {
    method: init.method ?? "GET",
    headers: init.body === undefined ? undefined : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: "same-origin",
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !path.startsWith("/api/v1/auth/")) {
    window.location.reload();
  }
  if (!response.ok) {
    throw new ApiClientError(response.status, data.error ?? "Algo salió mal", Array.isArray(data.details) ? data.details : undefined);
  }
  return data as T;
}

export function useApi<T>(path: string | null, config?: SWRConfiguration<T>) {
  return useSWR<T>(path, (key: string) => api<T>(key), { keepPreviousData: true, ...config });
}

export function refreshAll() {
  return mutate((key) => typeof key === "string" && key.startsWith("/api/v1/"));
}
