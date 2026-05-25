import type { Tokens } from "@/lib/market-types";

const TOKEN_STORAGE_KEY = "wfm_tokens";
const TOKEN_CHANGE_EVENT = "wfm_tokens_changed";

let tokenSnapshotRaw: string | null | undefined;
let tokenSnapshotValue: Tokens | null = null;

export function getStoredTokens() {
  const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (raw === tokenSnapshotRaw) return tokenSnapshotValue;
  tokenSnapshotRaw = raw;
  tokenSnapshotValue = raw ? (JSON.parse(raw) as Tokens) : null;
  return tokenSnapshotValue;
}

export function getServerTokens() {
  return null;
}

export function subscribeToStoredTokens(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(TOKEN_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(TOKEN_CHANGE_EVENT, callback);
  };
}

export function setStoredTokens(tokens: Tokens | null) {
  tokenSnapshotRaw = undefined;
  if (tokens) {
    localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  window.dispatchEvent(new Event(TOKEN_CHANGE_EVENT));
}
