import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { authenticate } from "./auth";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "Recurso") => new ApiError(404, `${what} no encontrado`);

export function json<T>(data: T, init?: number | ResponseInit) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

function toErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return json({ error: error.message, details: error.details }, error.status);
  }
  if (error instanceof ZodError) {
    return json(
      {
        error: "Datos inválidos",
        details: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      },
      400,
    );
  }
  if (error instanceof SyntaxError) {
    return json({ error: "JSON inválido" }, 400);
  }
  console.error(error);
  return json({ error: "Error interno del servidor" }, 500);
}

type RouteParams = { params: Promise<Record<string, string>> };

export function route<C extends RouteParams>(handler: (request: NextRequest, context: C) => Promise<Response>) {
  return async (request: NextRequest, context: C) => {
    try {
      return await handler(request, context);
    } catch (error) {
      unstable_rethrow(error);
      return toErrorResponse(error);
    }
  };
}

export type AuthedContext = { userId: string; params: Record<string, string> };

export function authedRoute(handler: (request: NextRequest, context: AuthedContext) => Promise<Response>) {
  return route(async (request: NextRequest, context: RouteParams) => {
    const userId = await authenticate(request);
    if (!userId) throw new ApiError(401, "No autenticado");
    const params = context?.params ? await context.params : {};
    return handler(request, { userId, params });
  });
}

export async function readJson(request: NextRequest) {
  const text = await request.text();
  return text ? JSON.parse(text) : {};
}
