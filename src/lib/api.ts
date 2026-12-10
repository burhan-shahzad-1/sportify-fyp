const TOKEN_KEY = "sportify_token";

function resolveApiUrl() {
  const configured =
    import.meta.env.VITE_API_URL?.replace(/\/$/, "") || "http://localhost:3001";
  if (typeof window === "undefined") return configured;
  // The same-origin shortcut relies on the Vite dev proxy (phone on the LAN or
  // a tunnel). Deployed builds have no proxy, so they always use VITE_API_URL.
  if (!import.meta.env.DEV) return configured;
  try {
    const url = new URL(configured);
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return window.location.origin;
    }
    return url.toString().replace(/\/$/, "");
  } catch {
    return configured;
  }
}

export const API_URL = resolveApiUrl();

function readTabToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getToken(): string | null {
  const own = readTabToken();
  if (own) return own;
  try {
    const shared = localStorage.getItem(TOKEN_KEY);
    if (!shared) return null;
    sessionStorage.setItem(TOKEN_KEY, shared);
    localStorage.removeItem(TOKEN_KEY);
    return shared;
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode can block storage */
  }
}

export function isApiConfigured(): boolean {
  return Boolean(API_URL);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const msg =
      (data as { error?: string })?.error ||
      (typeof data === "string" ? data : null) ||
      res.statusText ||
      "Request failed";
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export function mediaUrl(pathOrUrl: string | undefined | null): string {
  if (!pathOrUrl) return "";
  if (/^(https?:\/\/|data:|blob:)/i.test(pathOrUrl)) return pathOrUrl;
  return `${API_URL}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}
