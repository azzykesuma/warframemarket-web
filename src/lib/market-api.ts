import type { AuthMode, InventoryItem, ItemAnalysis, MissingListings, Tokens } from "@/lib/market-types";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

type RequestOptions = RequestInit & {
  tokens?: Tokens | null;
  onRefresh?: (tokens: Tokens | null) => void;
};

export async function refreshTokens(refreshToken: string) {
  const res = await fetch(`${API_BASE}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok) return null;
  const payload = (await res.json()) as { tokens: Tokens };
  return payload.tokens;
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

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(payload.error ?? "request failed");
  return payload as T;
}

export async function submitAuth(mode: AuthMode, email: string, password: string) {
  const res = await fetch(`${API_BASE}/api/${mode === "register" ? "register" : "login"}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const payload = await res.json();
  if (!res.ok) throw new Error(payload.error ?? "auth failed");
  return payload.tokens as Tokens;
}

export function fetchInventory(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void) {
  return apiFetch<{ items: InventoryItem[] }>("/api/inventory", { tokens, onRefresh });
}

export function addInventoryItem(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void, item: { item_name: string; item_slug: string; quantity: number }) {
  return apiFetch<InventoryItem>("/api/inventory", { method: "POST", body: JSON.stringify(item), tokens, onRefresh });
}

export function deleteInventoryItem(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void, itemId: string) {
  return apiFetch<void>(`/api/inventory/${itemId}`, { method: "DELETE", tokens, onRefresh });
}

export function analyzeItem(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void, targetSlug: string) {
  return apiFetch<ItemAnalysis>(`/api/items/${targetSlug}/analysis`, { tokens, onRefresh });
}

export function fetchMissingListings(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void, targetSlug: string) {
  return apiFetch<MissingListings>(`/api/items/${targetSlug}/missing-listings`, { tokens, onRefresh });
}

export function logout(tokens: Tokens | null, onRefresh: (tokens: Tokens | null) => void) {
  return apiFetch("/api/logout", { method: "POST", body: JSON.stringify({ refresh_token: tokens?.refresh_token }), tokens, onRefresh });
}
