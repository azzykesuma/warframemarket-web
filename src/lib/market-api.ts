import { isTokens, type AuthMode, type InventoryItem, type ItemAnalysis, type MissingListings, type Tokens } from "@/lib/market-types";

const configuredApiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
export const API_BASE = (configuredApiBase || "http://localhost:8080").replace(/\/+$/, "");
const AUTH_PASSWORD_PUBLIC_KEY = process.env.NEXT_PUBLIC_AUTH_PASSWORD_PUBLIC_KEY?.trim();
const PASSWORD_ENCRYPTION_ALGORITHM = "RSA-OAEP-SHA-256";
const PASSWORD_PUBLIC_KEY_ERROR = "Configure NEXT_PUBLIC_AUTH_PASSWORD_PUBLIC_KEY with a valid RSA SPKI public key";

type RequestOptions = RequestInit & {
  tokens?: Tokens | null;
  onRefresh?: (tokens: Tokens | null) => void;
};

type ApiPayload = {
  error?: unknown;
  message?: unknown;
};

async function readJson<T>(res: Response) {
  const text = await res.text().catch(() => "");
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function errorMessage(payload: ApiPayload | null, fallback: string) {
  if (typeof payload?.error === "string" && payload.error) return payload.error;
  if (typeof payload?.message === "string" && payload.message) return payload.message;
  return fallback;
}

function pathSegment(value: string) {
  return encodeURIComponent(value);
}

let passwordPublicKeyPromise: Promise<CryptoKey> | null = null;

function normalizePublicKey(publicKey: string) {
  return publicKey
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .replace(/\\n/g, "\n")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.includes("BEGIN") && !line.includes("END") && !line.includes("PUBLIC KEY"))
    .join("")
    .replace(/\s/g, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
}

function base64ToArrayBuffer(value: string) {
  if (!value || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new Error(PASSWORD_PUBLIC_KEY_ERROR);
  }

  const paddedValue = value.padEnd(value.length + ((4 - (value.length % 4)) % 4), "=");
  let binary: string;
  try {
    binary = globalThis.atob(paddedValue);
  } catch {
    throw new Error(PASSWORD_PUBLIC_KEY_ERROR);
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return globalThis.btoa(binary);
}

async function getPasswordPublicKey() {
  if (!AUTH_PASSWORD_PUBLIC_KEY) throw new Error(PASSWORD_PUBLIC_KEY_ERROR);
  if (!globalThis.crypto?.subtle) throw new Error("Password encryption is unavailable in this browser");

  passwordPublicKeyPromise ??= globalThis.crypto.subtle
    .importKey(
      "spki",
      base64ToArrayBuffer(normalizePublicKey(AUTH_PASSWORD_PUBLIC_KEY)),
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["encrypt"],
    )
    .catch((error: unknown) => {
      passwordPublicKeyPromise = null;
      if (error instanceof Error && error.message === PASSWORD_PUBLIC_KEY_ERROR) throw error;
      throw new Error(PASSWORD_PUBLIC_KEY_ERROR);
    });
  return passwordPublicKeyPromise;
}

async function encryptPassword(password: string) {
  const publicKey = await getPasswordPublicKey();
  const ciphertext = await globalThis.crypto.subtle.encrypt({ name: "RSA-OAEP" }, publicKey, new TextEncoder().encode(password));
  return arrayBufferToBase64(ciphertext);
}

export async function refreshTokens(refreshToken: string) {
  const res = await fetch(`${API_BASE}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok) return null;
  const payload = await readJson<{ tokens?: unknown }>(res);
  return isTokens(payload?.tokens) ? payload.tokens : null;
}

export async function apiFetch<T>(path: string, { tokens, onRefresh, ...init }: RequestOptions = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (tokens?.access_token) headers.set("Authorization", `Bearer ${tokens.access_token}`);

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (res.status === 401 && retry && tokens?.refresh_token) {
    const refreshed = await refreshTokens(tokens.refresh_token);
    onRefresh?.(refreshed);
    if (refreshed) return apiFetch<T>(path, { ...init, tokens: refreshed, onRefresh }, false);
  }

  const payload = await readJson<ApiPayload & T>(res);
  if (!res.ok) throw new Error(errorMessage(payload, "request failed"));
  return payload as T;
}

export async function submitAuth(mode: AuthMode, email: string, password: string) {
  const encryptedPassword = await encryptPassword(password);
  const res = await fetch(`${API_BASE}/api/${mode === "register" ? "register" : "login"}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: encryptedPassword, password_encryption: PASSWORD_ENCRYPTION_ALGORITHM }),
  });
  const payload = await readJson<ApiPayload & { tokens?: unknown }>(res);
  if (!res.ok) throw new Error(errorMessage(payload, "auth failed"));
  if (!isTokens(payload?.tokens)) throw new Error("auth response missing tokens");
  return payload.tokens;
}

export function fetchInventory(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void) {
  return apiFetch<{ items: InventoryItem[] }>("/api/inventory", { tokens, onRefresh });
}

export function addInventoryItem(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void, item: { item_name: string; item_slug: string; quantity: number }) {
  return apiFetch<InventoryItem>("/api/inventory", { method: "POST", body: JSON.stringify(item), tokens, onRefresh });
}

export function deleteInventoryItem(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void, itemId: string) {
  return apiFetch<void>(`/api/inventory/${pathSegment(itemId)}`, { method: "DELETE", tokens, onRefresh });
}

export function analyzeItem(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void, targetSlug: string) {
  return apiFetch<ItemAnalysis>(`/api/items/${pathSegment(targetSlug)}/analysis`, { tokens, onRefresh });
}

export function fetchMissingListings(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void, targetSlug: string) {
  return apiFetch<MissingListings>(`/api/items/${pathSegment(targetSlug)}/missing-listings`, { tokens, onRefresh });
}

export function logout(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void) {
  return apiFetch("/api/logout", { method: "POST", body: JSON.stringify({ refresh_token: tokens?.refresh_token }), tokens, onRefresh });
}
