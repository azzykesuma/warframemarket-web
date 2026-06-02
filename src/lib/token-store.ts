import { isTokens, type Tokens } from "@/lib/market-types";

const TOKEN_STORAGE_KEY = "wfm_tokens";
const TOKEN_CHANGE_EVENT = "wfm_tokens_changed";

let tokenSnapshotRaw: string | null | undefined;
let tokenSnapshotValue: Tokens | null = null;
let memoryTokens: Tokens | null = null;
let useMemoryTokens = false;

function readTokenStorage() {
  if (useMemoryTokens || typeof window === "undefined") return { available: false, raw: null };
  try {
    return { available: true, raw: window.localStorage.getItem(TOKEN_STORAGE_KEY) };
  } catch {
    useMemoryTokens = true;
    return { available: false, raw: null };
  }
}

export function getStoredTokens() {
  const { available, raw } = readTokenStorage();
  if (!available) return memoryTokens;
  if (raw === tokenSnapshotRaw) return tokenSnapshotValue;
  tokenSnapshotRaw = raw;
  if (!raw) {
    tokenSnapshotValue = null;
    return tokenSnapshotValue;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    tokenSnapshotValue = isTokens(parsed) ? parsed : null;
  } catch {
    tokenSnapshotValue = null;
  }

  if (!tokenSnapshotValue && typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      tokenSnapshotRaw = null;
    } catch {
      useMemoryTokens = true;
      tokenSnapshotRaw = undefined;
    }
  }

  return tokenSnapshotValue;
}

export function getServerTokens() {
  return null;
}

export function subscribeToStoredTokens(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(TOKEN_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(TOKEN_CHANGE_EVENT, callback);
  };
}

export function setStoredTokens(tokens: Tokens | null) {
  memoryTokens = tokens;
  tokenSnapshotRaw = undefined;
  if (typeof window === "undefined") return;
  try {
    if (tokens) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    useMemoryTokens = false;
  } catch {
    useMemoryTokens = true;
    tokenSnapshotValue = tokens;
  }
  window.dispatchEvent(new Event(TOKEN_CHANGE_EVENT));
}
