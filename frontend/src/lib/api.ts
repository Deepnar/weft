import { clashText } from "./rules";

/**
 * Thin fetch client for the timetable API.
 *
 * Talks to the versioned endpoints under /api/v1 (per DD-019 the browser
 * calls the backend directly; no Next rewrite proxy). Auth endpoints live at
 * the root (/auth/login) — the one place this client uses a non-versioned
 * path. List calls read the X-Total-Count header for pagination.
 */

import { toast } from "sonner";

export const API_BASE: string =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const TOKEN_KEY = "timetable_token";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  const token = window.localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  // Security hygiene: don't treat an expired token as a valid session. Decode
  // the JWT payload (non-crypto) and clear it once `exp` has passed so the UI
  // redirects to login instead of flashing a broken "authenticated" state.
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      window.localStorage.removeItem(TOKEN_KEY);
      return null;
    }
  } catch {
    window.localStorage.removeItem(TOKEN_KEY);
    return null;
  }
  return token;
}

export function setToken(token: string): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(TOKEN_KEY, token);
  }
}

export function clearToken(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

/** A CSV file that was refused, with what to correct in each row. */
export class ImportError extends ApiError {
  rows: { row: number | null; error: string }[];

  constructor(status: number, message: string, rows: ImportError["rows"]) {
    super(status, message);
    this.rows = rows;
  }
}

export async function uploadCsv(path: string, file: File): Promise<{ inserted: number }> {
  const token = getToken();
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body,
  }).catch(() => { throw new ApiError(503, "The server is not answering. Check your connection and try again."); });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ImportError(res.status, errorText(res.status, data), data?.detail?.errors ?? []);
  if (!data.inserted) throw new ApiError(422, "The file has no rows below its first line.");
  return data;
}

export interface ListResult<T> {
  rows: T[];
  total: number;
}

export type ListParams = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: string;
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
}

/** What went wrong, in words a person can act on. */
function errorText(status: number, data: { detail?: unknown } | null): string {
  const detail = data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d: { loc?: unknown[]; msg?: string }) => {
        const field = String(d.loc?.at(-1) ?? "").replaceAll("_", " ");
        return `${field}: ${d.msg?.replace(/^Value error, /, "") ?? "is not valid"}`;
      })
      .join(". ");
  }
  const { message, violations } = (detail ?? {}) as { message?: unknown; violations?: string[] };
  if (violations?.length) return [...new Set(violations.map(clashText))].join(" ");
  if (typeof message === "string") return message;
  if (status === 403) return "Your account is not allowed to do this.";
  return `The server could not finish this (error ${status}).`;
}

async function send(path: string, options: RequestOptions): Promise<{ data: unknown; headers: Headers }> {
  const { method = "GET", body, params } = options;
  const url = new URL(`${API_BASE}${path}`);
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  const token = getToken();
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(503, "The server is not answering. Check your connection and try again.");
  }
  if (response.status === 401 && token) {
    // The session ended: start again from the sign-in page.
    clearToken();
    if (window.location.pathname !== "/login") window.location.assign("/login");
    throw new ApiError(401, "Your session has ended. Sign in again.");
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // An error page from a proxy, not from the API.
  }
  if (!response.ok) throw new ApiError(response.status, errorText(response.status, data as { detail?: unknown } | null));
  return { data, headers: response.headers };
}

export async function apiGet<T>(path: string, params?: RequestOptions["params"]): Promise<T> {
  return (await send(path, { params })).data as T;
}

/** Fetch a protected file and hand it to the browser as a download. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new ApiError(res.status, errorText(res.status, await res.json().catch(() => null)));
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return (await send(path, { method: "POST", body })).data as T;
}

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return (await send(path, { method: "PUT", body })).data as T;
}

export async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return (await send(path, { method: "PATCH", body })).data as T;
}

export async function apiDelete(path: string, body?: unknown): Promise<void> {
  await send(path, { method: "DELETE", body });
}

export async function apiList<T>(path: string, params?: RequestOptions["params"]): Promise<ListResult<T>> {
  const { data, headers } = await send(path, { params });
  const rows = (data ?? []) as T[];
  return { rows, total: Number(headers.get("X-Total-Count") ?? rows.length) };
}

/** Download a file, and say so if it fails. */
export async function saveFile(path: string, filename: string): Promise<void> {
  try {
    await downloadFile(path, filename);
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "The download failed.");
  }
}
