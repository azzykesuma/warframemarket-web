"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { LogOut } from "lucide-react";
import type { FormEvent } from "react";
import { useState, useSyncExternalStore } from "react";

import { AuthPanel } from "@/components/market/auth-panel";
import { FeatureCard, Metric } from "@/components/market/cards";
import { InventoryControls, InventoryDashboard } from "@/components/market/inventory-dashboard";
import { ResultsPanels } from "@/components/market/results-panels";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { addInventoryItem, analyzeItem, deleteInventoryItem, fetchInventory, fetchMissingListings, logout, submitAuth } from "@/lib/market-api";
import { slugify } from "@/lib/inventory";
import type { AuthMode, InventoryCategory, InventoryItem, ItemAnalysis, MissingListings, Order } from "@/lib/market-types";
import { getServerTokens, getStoredTokens, setStoredTokens, subscribeToStoredTokens } from "@/lib/token-store";

export function DashboardClient() {
  const queryClient = useQueryClient();
  const tokens = useSyncExternalStore(subscribeToStoredTokens, getStoredTokens, getServerTokens);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [itemSlug, setItemSlug] = useState("acceltra_prime_set");
  const [newItemName, setNewItemName] = useState("Acceltra Prime Blueprint");
  const [newItemSlug, setNewItemSlug] = useState("acceltra_prime_blueprint");
  const [slugEdited, setSlugEdited] = useState(false);
  const [analysis, setAnalysis] = useState<ItemAnalysis | null>(null);
  const [listings, setListings] = useState<MissingListings | null>(null);
  const [message, setMessage] = useState("Ready");
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [activeInventoryCategory, setActiveInventoryCategory] = useState<InventoryCategory>("warframe");
  const [analyzingTargetSlug, setAnalyzingTargetSlug] = useState<string | null>(null);
  const [listingTargetSlug, setListingTargetSlug] = useState<string | null>(null);

  const inventoryQuery = useQuery({
    queryKey: ["inventory", tokens?.access_token],
    queryFn: () => fetchInventory(tokens, setStoredTokens),
    enabled: Boolean(tokens),
  });
  const items = inventoryQuery.data?.items ?? [];

  const authMutation = useMutation({
    mutationFn: ({ mode, email, password }: { mode: AuthMode; email: string; password: string }) => submitAuth(mode, email, password),
    onSuccess: (newTokens, variables) => {
      setStoredTokens(newTokens);
      setMessage(`${variables.mode === "register" ? "Registered" : "Logged in"} as ${variables.email}`);
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "auth failed"),
  });

  const addMutation = useMutation({
    mutationFn: (item: { item_name: string; item_slug: string; quantity: number }) => addInventoryItem(tokens, setStoredTokens, item),
    onSuccess: async (_item, variables) => {
      setMessage(`Added ${variables.item_name}`);
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "failed to add item"),
  });

  const deleteMutation = useMutation({
    mutationFn: (item: InventoryItem) => deleteInventoryItem(tokens, setStoredTokens, item.id),
    onMutate: (item) => setDeletingItemId(item.id),
    onSuccess: async (_result, item) => {
      setMessage(`Removed ${item.item_name}`);
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "failed to delete item"),
    onSettled: () => setDeletingItemId(null),
  });

  const analysisMutation = useMutation({
    mutationFn: (targetSlug: string) => analyzeItem(tokens, setStoredTokens, targetSlug),
    onMutate: (targetSlug) => {
      setFocusedTarget(targetSlug);
      setAnalyzingTargetSlug(targetSlug);
    },
    onSuccess: (payload) => {
      setAnalysis(payload);
      setListings(null);
      setMessage(`Found ${payload.missing_count} missing components`);
      scrollToResults();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "analysis failed"),
    onSettled: () => setAnalyzingTargetSlug(null),
  });

  const listingsMutation = useMutation({
    mutationFn: (targetSlug: string) => fetchMissingListings(tokens, setStoredTokens, targetSlug),
    onMutate: (targetSlug) => {
      setFocusedTarget(targetSlug);
      setListingTargetSlug(targetSlug);
    },
    onSuccess: (payload) => {
      setListings(payload);
      setAnalysis(payload.analysis);
      setMessage("Loaded top market listings");
      scrollToResults();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "listing lookup failed"),
    onSettled: () => setListingTargetSlug(null),
  });

  const logoutMutation = useMutation({
    mutationFn: () => logout(tokens, setStoredTokens).catch(() => null),
    onSettled: () => {
      setStoredTokens(null);
      queryClient.removeQueries({ queryKey: ["inventory"] });
      setAnalysis(null);
      setListings(null);
      setMessage("Logged out");
    },
  });

  function setFocusedTarget(slug: string) {
    setItemSlug(slug);
    window.history.pushState(null, "", `?target=${encodeURIComponent(slug)}#results`);
  }

  function scrollToResults() {
    window.requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function updateNewItemName(value: string) {
    setNewItemName(value);
    if (!slugEdited) setNewItemSlug(slugify(value));
  }

  function updateNewItemSlug(value: string) {
    setSlugEdited(true);
    setNewItemSlug(value);
  }

  function submitAuthForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setMessage("Enter email and password");
      return;
    }
    setEmail(trimmedEmail);
    authMutation.mutate({ mode: authMode, email: trimmedEmail, password });
  }

  function addInventory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const itemName = newItemName.trim();
    const itemSlugValue = slugify(newItemSlug.trim() ? newItemSlug : itemName);
    if (!itemName || !itemSlugValue) {
      setMessage("Add an item name first");
      return;
    }
    addMutation.mutate({ item_name: itemName, item_slug: itemSlugValue, quantity: 1 });
  }

  function analyzeTarget(targetSlug = itemSlug) {
    const normalizedTargetSlug = slugify(targetSlug);
    if (!normalizedTargetSlug) {
      setMessage("Enter a target item slug");
      return;
    }
    analysisMutation.mutate(normalizedTargetSlug);
  }

  function fetchListingsForTarget(targetSlug = itemSlug) {
    const normalizedTargetSlug = slugify(targetSlug);
    if (!normalizedTargetSlug) {
      setMessage("Enter a target item slug");
      return;
    }
    listingsMutation.mutate(normalizedTargetSlug);
  }

  async function copyWhisper(slug: string, order: Order) {
    const { whisperText } = await import("@/lib/inventory");
    const text = whisperText(slug, order);
    try {
      await navigator.clipboard.writeText(text);
      setMessage(`Copied whisper for ${order.user?.ingame_name ?? "seller"}`);
    } catch {
      setMessage("Unable to copy whisper to clipboard");
    }
  }

  const inventoryLoading = inventoryQuery.isPending || inventoryQuery.isFetching;

  return (
    <main className="min-h-screen overflow-x-hidden bg-[radial-gradient(circle_at_12%_0%,#22d3ee33,transparent_28%),radial-gradient(circle_at_82%_18%,#8b5cf633,transparent_24%),linear-gradient(135deg,#07111f,#0d1325_48%,#1b1230)] px-4 py-6 text-slate-100 sm:px-8">
      <section className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="rounded-4xl border border-white/10 bg-white/8 p-6 shadow-2xl shadow-black/30 backdrop-blur xl:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.35em] text-cyan-200">Warframe Market Companion</p>
              <h1 className="mt-4 max-w-4xl text-4xl font-black tracking-tight sm:text-6xl">No more confusion on what parts to buy</h1>
              <p className="mt-4 max-w-2xl text-slate-300">Track owned parts, analyze missing components, and compare top listings from your backend in one focused dashboard.</p>
            </div>
            {tokens && (
              <Button variant="outline" onClick={() => logoutMutation.mutate()} disabled={logoutMutation.isPending}>
                <LogOut className="h-4 w-4" /> {logoutMutation.isPending ? "Logging out..." : "Logout"}
              </Button>
            )}
          </div>
        </header>

        {!tokens ? (
          <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="grid gap-6 lg:grid-cols-[minmax(320px,430px)_1fr]">
            <AuthPanel authMode={authMode} email={email} password={password} isSubmitting={authMutation.isPending} onAuthModeChange={setAuthMode} onEmailChange={setEmail} onPasswordChange={setPassword} onSubmit={submitAuthForm} />
            <Card className="bg-white/8 p-8">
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
            <InventoryControls itemSlug={itemSlug} newItemName={newItemName} newItemSlug={newItemSlug} isAddingItem={addMutation.isPending} isInventoryLoading={inventoryLoading} analyzingTargetSlug={analyzingTargetSlug} listingTargetSlug={listingTargetSlug} onItemSlugChange={setItemSlug} onNewItemNameChange={updateNewItemName} onNewItemSlugChange={updateNewItemSlug} onAddInventory={addInventory} onAnalyze={analyzeTarget} onFetchListings={fetchListingsForTarget} />
            <section className="min-w-0 space-y-6">
              <div className="grid gap-4 md:grid-cols-3">
                <Metric label="Owned items" value={items.length.toString()} />
                <Metric label="Missing parts" value={(analysis?.missing_count ?? 0).toString()} />
                <Metric label="Status" value={inventoryLoading ? "Loading" : "Authed"} />
              </div>
              <InventoryDashboard items={items} activeCategory={activeInventoryCategory} isInventoryLoading={inventoryLoading} deletingItemId={deletingItemId} analyzingTargetSlug={analyzingTargetSlug} listingTargetSlug={listingTargetSlug} onCategoryChange={setActiveInventoryCategory} onDeleteItem={(item) => deleteMutation.mutate(item)} onAnalyze={analyzeTarget} onFetchListings={fetchListingsForTarget} />
              <ResultsPanels analysis={analysis} listings={listings} onCopyWhisper={copyWhisper} />
            </section>
          </motion.section>
        )}

        <footer className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-slate-300">{inventoryQuery.error instanceof Error ? inventoryQuery.error.message : message}</footer>
      </section>
    </main>
  );
}
