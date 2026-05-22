"use client";

import { FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { Copy, LogOut, Search, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
const TOKEN_STORAGE_KEY = "wfm_tokens";
const TOKEN_CHANGE_EVENT = "wfm_tokens_changed";

type Tokens = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_at: string;
};

type InventoryItem = {
  id: string;
  item_id?: string;
  item_slug: string;
  item_name: string;
  quantity: number;
  rank: number;
  subtype?: string;
  notes?: string;
  acquired_at?: string;
};

type MissingComponent = {
  name: string;
  slug: string;
};

type ItemAnalysis = {
  item_slug: string;
  owned_components: InventoryItem[];
  missing_components: MissingComponent[];
  owned_count: number;
  missing_count: number;
};

type Order = {
  id: string;
  price: number;
  quantity: number;
  order_type: string;
  subtype: string;
  user?: { ingame_name: string; status: string; reputation: number };
};

type MissingListings = {
  analysis: ItemAnalysis;
  listings: Record<string, Order[]>;
};

type AuthMode = "login" | "register";

type InventoryGroup = {
  targetSlug: string;
  items: InventoryItem[];
  quantity: number;
};

let tokenSnapshotRaw: string | null | undefined;
let tokenSnapshotValue: Tokens | null = null;

function getStoredTokens() {
  const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (raw === tokenSnapshotRaw) return tokenSnapshotValue;
  tokenSnapshotRaw = raw;
  tokenSnapshotValue = raw ? (JSON.parse(raw) as Tokens) : null;
  return tokenSnapshotValue;
}

function getServerTokens() {
  return null;
}

function subscribeToStoredTokens(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(TOKEN_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(TOKEN_CHANGE_EVENT, callback);
  };
}

function setStoredTokens(tokens: Tokens | null) {
  tokenSnapshotRaw = undefined;
  if (tokens) {
    localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  window.dispatchEvent(new Event(TOKEN_CHANGE_EVENT));
}

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function titleFromSlug(slug: string) {
  return slug
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function whisperText(slug: string, order: Order) {
  const name = order.user?.ingame_name ?? "Unknown";
  return `/w ${name} Hi! I want to buy: "${titleFromSlug(slug)}" for ${order.price} platinum. (warframe.market)`;
}

function targetSlugFromInventoryItem(item: InventoryItem) {
  const componentSuffixes = [
    "_chassis_blueprint",
    "_neuroptics_blueprint",
    "_systems_blueprint",
    "_barrel_blueprint",
    "_receiver_blueprint",
    "_stock_blueprint",
    "_string_blueprint",
    "_grip_blueprint",
    "_blade_blueprint",
    "_handle_blueprint",
    "_lower_limb_blueprint",
    "_upper_limb_blueprint",
    "_disc_blueprint",
    "_link_blueprint",
    "_pouch_blueprint",
    "_stars_blueprint",
    "_gauntlet_blueprint",
    "_ornament_blueprint",
    "_blueprint",
    "_barrel",
    "_receiver",
    "_stock",
    "_string",
    "_grip",
    "_blade",
    "_handle",
    "_lower_limb",
    "_upper_limb",
    "_disc",
    "_link",
    "_pouch",
    "_stars",
    "_gauntlet",
    "_ornament",
  ];
  const suffix = componentSuffixes.find((currentSuffix) => item.item_slug.endsWith(currentSuffix));
  return suffix ? `${item.item_slug.slice(0, -suffix.length)}_set` : item.item_slug;
}

function targetBase(slug: string) {
  return slug.replace(/_set$/, "");
}

function isNearMatch(first: string, second: string) {
  if (first === second) return true;
  if (!first.includes("_prime") || !second.includes("_prime")) return false;
  if (Math.abs(first.length - second.length) > 1) return false;

  let edits = 0;
  let firstIndex = 0;
  let secondIndex = 0;

  while (firstIndex < first.length && secondIndex < second.length) {
    if (first[firstIndex] === second[secondIndex]) {
      firstIndex += 1;
      secondIndex += 1;
      continue;
    }

    edits += 1;
    if (edits > 1) return false;

    if (first.length > second.length) {
      firstIndex += 1;
    } else if (second.length > first.length) {
      secondIndex += 1;
    } else {
      firstIndex += 1;
      secondIndex += 1;
    }
  }

  return edits + (first.length - firstIndex) + (second.length - secondIndex) <= 1;
}

function groupInventoryItems(items: InventoryItem[]) {
  const groups = new Map<string, InventoryGroup>();
  for (const item of items) {
    const targetSlug = targetSlugFromInventoryItem(item);
    const matchingKey = Array.from(groups.keys()).find((groupTargetSlug) => isNearMatch(targetBase(groupTargetSlug), targetBase(targetSlug)));
    const existingGroup = matchingKey ? groups.get(matchingKey) : undefined;
    if (existingGroup) {
      if (targetSlug.length > existingGroup.targetSlug.length && matchingKey) {
        groups.delete(matchingKey);
        existingGroup.targetSlug = targetSlug;
        groups.set(targetSlug, existingGroup);
      }
      existingGroup.items.push(item);
      existingGroup.quantity += item.quantity;
    } else {
      groups.set(targetSlug, { targetSlug, items: [item], quantity: item.quantity });
    }
  }
  return Array.from(groups.values()).sort((first, second) => first.targetSlug.localeCompare(second.targetSlug));
}

export default function Home() {
  const tokens = useSyncExternalStore(subscribeToStoredTokens, getStoredTokens, getServerTokens);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [itemSlug, setItemSlug] = useState("acceltra_prime_set");
  const [newItemName, setNewItemName] = useState("Acceltra Prime Blueprint");
  const [newItemSlug, setNewItemSlug] = useState("acceltra_prime_blueprint");
  const [slugEdited, setSlugEdited] = useState(false);
  const [analysis, setAnalysis] = useState<ItemAnalysis | null>(null);
  const [listings, setListings] = useState<MissingListings | null>(null);
  const [message, setMessage] = useState("Ready");
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [activeItemAction, setActiveItemAction] = useState<string | null>(null);

  useEffect(() => {
    if (tokens) {
      void fetch(`${API_BASE}/api/inventory`, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("failed to load inventory"))))
        .then((payload: { items: InventoryItem[] }) => setItems(payload.items ?? []))
        .catch((error: Error) => setMessage(error.message));
    }
  }, [tokens]);

  async function apiFetch<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
    const current = tokens;
    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    if (current?.access_token) {
      headers.set("Authorization", `Bearer ${current.access_token}`);
    }
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
    if (res.status === 401 && retry && current?.refresh_token) {
      const refreshed = await refreshTokens(current.refresh_token);
      if (refreshed) {
        return apiFetch<T>(path, init, false);
      }
    }
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload.error ?? "request failed");
    }
    return payload as T;
  }

  async function refreshTokens(refreshToken: string) {
    const res = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) {
      setStoredTokens(null);
      return false;
    }
    const payload = (await res.json()) as { tokens: Tokens };
    setStoredTokens(payload.tokens);
    return true;
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/api/${authMode === "register" ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "auth failed");
      setStoredTokens(payload.tokens as Tokens);
      setMessage(`${authMode === "register" ? "Registered" : "Logged in"} as ${email}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "auth failed");
    }
  }

  async function loadInventory(authTokens = tokens) {
    if (!authTokens) return;
    try {
      const payload = await apiFetch<{ items: InventoryItem[] }>("/api/inventory");
      setItems(payload.items ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "failed to load inventory");
    }
  }

  async function addInventory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const itemName = newItemName.trim();
    const itemSlugValue = newItemSlug.trim() || slugify(itemName);
    if (!itemName || !itemSlugValue) {
      setMessage("Add an item name first");
      return;
    }
    try {
      await apiFetch<InventoryItem>("/api/inventory", {
        method: "POST",
        body: JSON.stringify({ item_name: itemName, item_slug: itemSlugValue, quantity: 1 }),
      });
      setMessage(`Added ${itemName}`);
      await loadInventory();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "failed to add item");
    }
  }

  async function deleteInventoryItem(item: InventoryItem) {
    setDeletingItemId(item.id);
    try {
      await apiFetch<void>(`/api/inventory/${item.id}`, { method: "DELETE" });
      setItems((currentItems) => currentItems.filter((currentItem) => currentItem.id !== item.id));
      setMessage(`Removed ${item.item_name}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "failed to delete item");
    } finally {
      setDeletingItemId(null);
    }
  }

  function setFocusedTarget(slug: string) {
    setItemSlug(slug);
    window.history.pushState(null, "", `?target=${encodeURIComponent(slug)}#results`);
  }

  function scrollToResults() {
    window.requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function runAnalysis(targetSlug = itemSlug) {
    try {
      setFocusedTarget(targetSlug);
      const payload = await apiFetch<ItemAnalysis>(`/api/items/${targetSlug}/analysis`);
      setAnalysis(payload);
      setListings(null);
      setMessage(`Found ${payload.missing_count} missing components`);
      scrollToResults();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "analysis failed");
    }
  }

  async function fetchListings(targetSlug = itemSlug) {
    try {
      setFocusedTarget(targetSlug);
      const payload = await apiFetch<MissingListings>(`/api/items/${targetSlug}/missing-listings`);
      setListings(payload);
      setAnalysis(payload.analysis);
      setMessage("Loaded top market listings");
      scrollToResults();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "listing lookup failed");
    }
  }

  async function fetchTargetListings(targetSlug: string) {
    setActiveItemAction(targetSlug);
    try {
      await fetchListings(targetSlug);
    } finally {
      setActiveItemAction(null);
    }
  }

  async function copyWhisper(slug: string, order: Order) {
    const text = whisperText(slug, order);
    await navigator.clipboard.writeText(text);
    setMessage(`Copied whisper for ${order.user?.ingame_name ?? "seller"}`);
  }

  async function logout() {
    if (tokens) {
      await apiFetch("/api/logout", { method: "POST", body: JSON.stringify({ refresh_token: tokens.refresh_token }) }).catch(() => null);
    }
    setStoredTokens(null);
    setItems([]);
    setAnalysis(null);
    setListings(null);
    setMessage("Logged out");
  }

  function updateNewItemName(value: string) {
    setNewItemName(value);
    if (!slugEdited) setNewItemSlug(slugify(value));
  }

  const inventoryGroups = groupInventoryItems(items);

  return (
    <main className="min-h-screen overflow-x-hidden bg-[radial-gradient(circle_at_12%_0%,#22d3ee33,transparent_28%),radial-gradient(circle_at_82%_18%,#8b5cf633,transparent_24%),linear-gradient(135deg,#07111f,#0d1325_48%,#1b1230)] px-4 py-6 text-slate-100 sm:px-8">
      <section className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="rounded-4xl border border-white/10 bg-white/8 p-6 shadow-2xl shadow-black/30 backdrop-blur xl:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.35em] text-cyan-200">Warframe Market Companion</p>
              <h1 className="mt-4 max-w-4xl text-4xl font-black tracking-tight sm:text-6xl">Build Prime sets without guessing trade chat prices.</h1>
              <p className="mt-4 max-w-2xl text-slate-300">Track owned parts, analyze missing components, and compare top listings from your backend in one focused dashboard.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-end">
              {tokens && (
                <Button variant="outline" onClick={logout}>
                  <LogOut className="h-4 w-4" /> Logout
                </Button>
              )}
            </div>
          </div>
        </header>

        {!tokens ? (
          <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="grid gap-6 lg:grid-cols-[minmax(320px,430px)_1fr]">
              <AuthPanel authMode={authMode} email={email} password={password} onAuthModeChange={setAuthMode} onEmailChange={setEmail} onPasswordChange={setPassword} onSubmit={submitAuth} />
              <Card className="bg-white/[0.08] p-8">
                <CardHeader>
                  <CardTitle className="text-3xl">Sign in to manage your inventory</CardTitle>
                  <CardDescription>Auth is now its own entry step instead of being mixed into the dashboard controls.</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-3">
                  <FeatureCard title="Inventory" description="Add Prime parts once and reuse them for set checks." />
                  <FeatureCard title="Analysis" description="See which components are still missing for a target item." />
                  <FeatureCard title="Market" description="Fetch current listing candidates when you are ready to buy." />
                </CardContent>
              </Card>
          </motion.section>
        ) : (
          <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="grid min-w-0 gap-6 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
              <aside className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Add Owned Part</CardTitle>
                    <CardDescription>The slug is the market/API identifier. It auto-fills from the display name, but you can override it.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={addInventory} className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="new-item-name">Display name</Label>
                        <Input id="new-item-name" value={newItemName} onChange={(event) => updateNewItemName(event.target.value)} placeholder="Gaara Prime Set" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="new-item-slug">Market slug</Label>
                        <Input
                          id="new-item-slug"
                          value={newItemSlug}
                          onChange={(event) => {
                            setSlugEdited(true);
                            setNewItemSlug(event.target.value);
                          }}
                          placeholder="gaara_prime_set"
                        />
                      </div>
                      <Button className="w-full" type="submit">Add inventory item</Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="bg-cyan-300/10">
                  <CardHeader>
                    <CardTitle className="text-cyan-100">Quick Target</CardTitle>
                    <CardDescription>Analyze a full item slug against your owned inventory.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <Label htmlFor="target-slug">Target item slug</Label>
                      <Input id="target-slug" value={itemSlug} onChange={(event) => setItemSlug(event.target.value)} placeholder="acceltra_prime_set" />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                      <Button type="button" onClick={() => runAnalysis()} className="bg-amber-300 hover:bg-amber-200">
                        <Search className="h-4 w-4" /> Analyze
                      </Button>
                      <Button type="button" onClick={() => fetchListings()} className="bg-emerald-300 hover:bg-emerald-200">Fetch listings</Button>
                    </div>
                  </CardContent>
                </Card>
              </aside>

              <section className="min-w-0 space-y-6">
                <div className="grid gap-4 md:grid-cols-3">
                  <Metric label="Owned items" value={items.length.toString()} />
                  <Metric label="Missing parts" value={(analysis?.missing_count ?? 0).toString()} />
                  <Metric label="Status" value="Authed" />
                </div>

                <Card className="bg-white/[0.08]">
                  <CardHeader>
                    <CardTitle className="text-2xl">Inventory Dashboard</CardTitle>
                    <CardDescription>{items.length === 0 ? "No owned parts yet." : `${items.length} tracked parts grouped into ${inventoryGroups.length} target sets.`}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
                      {inventoryGroups.map((group) => {
                        return (
                          <article key={group.targetSlug} className="group min-w-0 rounded-2xl border border-white/10 bg-slate-950/50 p-4 transition hover:border-cyan-300/40 hover:bg-slate-900/80">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="break-words text-lg font-black text-white">{titleFromSlug(group.targetSlug)}</p>
                                <p className="mt-1 break-all text-xs text-cyan-200">{group.targetSlug}</p>
                                <p className="mt-2 text-xs text-slate-400">{group.items.length} component{group.items.length === 1 ? "" : "s"} tracked</p>
                              </div>
                            </div>

                            <div className="mt-4 max-h-36 space-y-2 overflow-y-auto pr-1">
                              {group.items.map((item) => (
                                <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl bg-white/8 px-3 py-2">
                                  <div className="min-w-0">
                                    <p className="break-words text-sm font-semibold text-slate-100">{item.item_name}</p>
                                    <p className="mt-0.5 break-all text-xs text-slate-500">{item.item_slug}</p>
                                  </div>
                                  <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => deleteInventoryItem(item)} disabled={deletingItemId === item.id} aria-label={`Delete ${item.item_name}`}>
                                    <Trash2 className="h-4 w-4 text-rose-200" />
                                  </Button>
                                </div>
                              ))}
                            </div>

                            <div className="mt-4 grid gap-2 sm:grid-cols-2">
                              <Button type="button" size="sm" className="min-w-0 bg-amber-300 hover:bg-amber-200" onClick={() => runAnalysis(group.targetSlug)}>
                                Analyze
                              </Button>
                              <Button type="button" size="sm" className="min-w-0 bg-emerald-300 hover:bg-emerald-200" onClick={() => fetchTargetListings(group.targetSlug)} disabled={activeItemAction === group.targetSlug}>
                                {activeItemAction === group.targetSlug ? "Loading" : "Listings"}
                              </Button>
                            </div>
                            <p className="mt-3 text-sm font-semibold text-cyan-200">Total qty {group.quantity}</p>
                          </article>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                {analysis && (
                  <Card id="results" className="scroll-mt-6 bg-white/[0.08]">
                    <CardHeader>
                      <CardTitle className="text-2xl">Missing Parts</CardTitle>
                      <CardDescription>Analysis for {analysis.item_slug}</CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4 md:grid-cols-2">
                      <PartList title="Owned" parts={analysis.owned_components.map((item) => item.item_name)} tone="text-emerald-200" />
                      <PartList title="Missing" parts={analysis.missing_components.map((part) => part.name)} tone="text-rose-200" />
                    </CardContent>
                  </Card>
                )}

                {listings && (
                  <Card id={analysis ? undefined : "results"} className="scroll-mt-6 bg-white/[0.08]">
                    <CardHeader>
                      <CardTitle className="text-2xl">Market Listings</CardTitle>
                      <CardDescription>Top returned sell orders for missing components.</CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4 lg:grid-cols-2">
                      {Object.entries(listings.listings).map(([slug, orders]) => (
                        <article key={slug} className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                          <h3 className="font-bold text-cyan-200">{slug}</h3>
                          <div className="mt-3 space-y-2">
                            {orders.length === 0 && <p className="text-sm text-slate-400">No top sell orders returned.</p>}
                            {orders.map((order) => (
                              <div key={order.id} className="rounded-xl bg-white/10 p-3 text-sm">
                                <div className="flex items-center justify-between gap-3">
                                  <div>
                                    <p className="font-semibold text-white">{order.user?.ingame_name ?? "Unknown"}</p>
                                    <p className="text-xs text-slate-400">{order.user?.status ?? "status unknown"}</p>
                                  </div>
                                  <span className="font-bold text-amber-200">{order.price}p</span>
                                </div>
                                <div className="mt-3 rounded-lg border border-white/10 bg-black/20 p-2 font-mono text-xs text-slate-300">{whisperText(slug, order)}</div>
                                <Button type="button" variant="outline" size="sm" className="mt-3 w-full" onClick={() => copyWhisper(slug, order)} disabled={!order.user?.ingame_name}>
                                  <Copy className="h-4 w-4" /> Copy whisper
                                </Button>
                              </div>
                            ))}
                          </div>
                        </article>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </section>
          </motion.section>
        )}

        <footer className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-slate-300">{message}</footer>
      </section>
    </main>
  );
}

function AuthPanel({
  authMode,
  email,
  password,
  onAuthModeChange,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}: {
  authMode: AuthMode;
  email: string;
  password: string;
  onAuthModeChange: (mode: AuthMode) => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <Card className="bg-slate-950/80">
      <CardHeader>
        <CardTitle>{authMode === "register" ? "Create account" : "Welcome back"}</CardTitle>
        <CardDescription>Sign in before managing owned Prime parts.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/10 p-1">
          {(["login", "register"] as AuthMode[]).map((mode) => (
            <Button key={mode} type="button" variant="ghost" onClick={() => onAuthModeChange(mode)} className={cn("capitalize", authMode === mode && "bg-cyan-300 text-slate-950 hover:bg-cyan-200 hover:text-slate-950")}>
              {mode}
            </Button>
          ))}
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="auth-email">Email or username</Label>
            <Input id="auth-email" value={email} onChange={(event) => onEmailChange(event.target.value)} autoComplete="username" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="auth-password">Password</Label>
            <Input id="auth-password" value={password} onChange={(event) => onPasswordChange(event.target.value)} type="password" autoComplete={authMode === "register" ? "new-password" : "current-password"} />
          </div>
          <Button className="w-full" type="submit">{authMode === "register" ? "Create account" : "Login"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function FeatureCard({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
      <p className="font-bold text-white">{title}</p>
      <p className="mt-2 text-sm text-slate-300">{description}</p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-3xl font-black text-white">{value}</p>
    </Card>
  );
}

function PartList({ title, parts, tone }: { title: string; parts: string[]; tone: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
      <h3 className={cn("font-bold", tone)}>{title}</h3>
      <ul className="mt-3 space-y-2 text-sm text-slate-300">
        {parts.length === 0 && <li>None</li>}
        {parts.map((part) => (
          <li key={part} className="rounded-xl bg-white/10 px-3 py-2">{part}</li>
        ))}
      </ul>
    </div>
  );
}
