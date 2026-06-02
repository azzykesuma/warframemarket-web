import { Search, Trash2 } from "lucide-react";
import type { FormEvent } from "react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { groupInventoryItems, inventoryCategories, slugify, titleFromSlug } from "@/lib/inventory";
import type { InventoryCategory, InventoryItem } from "@/lib/market-types";
import { cn } from "@/lib/utils";

export function InventoryControls({
  itemSlug,
  newItemName,
  newItemSlug,
  isAddingItem,
  isInventoryLoading,
  analyzingTargetSlug,
  listingTargetSlug,
  onItemSlugChange,
  onNewItemNameChange,
  onNewItemSlugChange,
  onAddInventory,
  onAnalyze,
  onFetchListings,
}: {
  itemSlug: string;
  newItemName: string;
  newItemSlug: string;
  isAddingItem: boolean;
  isInventoryLoading: boolean;
  analyzingTargetSlug: string | null;
  listingTargetSlug: string | null;
  onItemSlugChange: (value: string) => void;
  onNewItemNameChange: (value: string) => void;
  onNewItemSlugChange: (value: string) => void;
  onAddInventory: (event: FormEvent<HTMLFormElement>) => void;
  onAnalyze: (targetSlug?: string) => void;
  onFetchListings: (targetSlug?: string) => void;
}) {
  const normalizedTargetSlug = slugify(itemSlug);

  return (
    <aside className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Add Owned Part</CardTitle>
          <CardDescription>The slug is the market/API identifier. It auto-fills from the display name, but you can override it.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onAddInventory} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-item-name">Display name</Label>
              <Input id="new-item-name" value={newItemName} onChange={(event) => onNewItemNameChange(event.target.value)} placeholder="Gaara Prime Set" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-item-slug">Market slug</Label>
              <Input id="new-item-slug" value={newItemSlug} onChange={(event) => onNewItemSlugChange(event.target.value)} placeholder="gaara_prime_set" />
            </div>
            <Button className="w-full" type="submit" disabled={isAddingItem || isInventoryLoading}>{isAddingItem ? "Adding item..." : "Add inventory item"}</Button>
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
            <Input id="target-slug" value={itemSlug} onChange={(event) => onItemSlugChange(event.target.value)} placeholder="acceltra_prime_set" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Button type="button" onClick={() => onAnalyze()} className="bg-amber-300 hover:bg-amber-200" disabled={!normalizedTargetSlug || analyzingTargetSlug === normalizedTargetSlug}>
              <Search className="h-4 w-4" /> {analyzingTargetSlug === normalizedTargetSlug ? "Analyzing..." : "Analyze"}
            </Button>
            <Button type="button" onClick={() => onFetchListings()} className="bg-emerald-300 hover:bg-emerald-200" disabled={!normalizedTargetSlug || listingTargetSlug === normalizedTargetSlug}>{listingTargetSlug === normalizedTargetSlug ? "Fetching..." : "Fetch listings"}</Button>
          </div>
        </CardContent>
      </Card>
    </aside>
  );
}

export function InventoryDashboard({
  items,
  activeCategory,
  isInventoryLoading,
  deletingItemId,
  analyzingTargetSlug,
  listingTargetSlug,
  onCategoryChange,
  onDeleteItem,
  onAnalyze,
  onFetchListings,
}: {
  items: InventoryItem[];
  activeCategory: InventoryCategory;
  isInventoryLoading: boolean;
  deletingItemId: string | null;
  analyzingTargetSlug: string | null;
  listingTargetSlug: string | null;
  onCategoryChange: (category: InventoryCategory) => void;
  onDeleteItem: (item: InventoryItem) => void;
  onAnalyze: (targetSlug: string) => void;
  onFetchListings: (targetSlug: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const inventoryGroups = groupInventoryItems(items);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const visibleInventoryGroups = inventoryGroups.filter((group) => {
    if (group.category !== activeCategory) return false;
    if (!normalizedSearchQuery) return true;

    const searchableText = [
      group.targetSlug,
      titleFromSlug(group.targetSlug),
      ...group.items.flatMap((item) => [item.item_name, item.item_slug]),
    ]
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedSearchQuery);
  });
  const categoryCounts = inventoryCategories.reduce(
    (counts, category) => ({ ...counts, [category.key]: inventoryGroups.filter((group) => group.category === category.key).length }),
    {} as Record<InventoryCategory, number>,
  );

  return (
    <Card className="bg-white/8">
      <CardHeader>
        <CardTitle className="text-2xl">Inventory Dashboard</CardTitle>
        <CardDescription>{isInventoryLoading ? "Loading your tracked parts..." : items.length === 0 ? "No owned parts yet." : `${items.length} tracked parts grouped into ${inventoryGroups.length} target sets.`}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-1">
          {inventoryCategories.map((category) => (
            <Button key={category.key} type="button" variant="ghost" onClick={() => onCategoryChange(category.key)} className={cn("capitalize", activeCategory === category.key && "bg-cyan-300 text-slate-950 hover:bg-cyan-200 hover:text-slate-950")}>
              {category.label} ({categoryCounts[category.key]})
            </Button>
          ))}
        </div>
        <div className="mb-4 space-y-2">
          <Label htmlFor="inventory-search">Search inventory</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input id="inventory-search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search all tabs by item or slug" className="pl-9" />
          </div>
        </div>
        {isInventoryLoading && <p className="rounded-2xl border border-white/10 bg-slate-950/50 p-4 text-sm text-slate-300">Fetching inventory...</p>}
        {!isInventoryLoading && visibleInventoryGroups.length === 0 && <p className="rounded-2xl border border-white/10 bg-slate-950/50 p-4 text-sm text-slate-300">{normalizedSearchQuery ? `No ${activeCategory} items match "${searchQuery}".` : `No ${activeCategory} items tracked yet.`}</p>}
        <div className="grid min-w-0 gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
          {visibleInventoryGroups.map((group) => (
            <article key={group.targetSlug} className="group min-w-0 rounded-2xl border border-white/10 bg-slate-950/50 p-4 transition hover:border-cyan-300/40 hover:bg-slate-900/80">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="wrap-break-word text-lg font-black text-white">{titleFromSlug(group.targetSlug)}</p>
                  <p className="mt-1 break-all text-xs text-cyan-200">{group.targetSlug}</p>
                  <p className="mt-2 text-xs text-slate-400">{group.trackedComponents}/{group.expectedComponents} components tracked</p>
                  <p className="mt-1 text-xs text-amber-200">{group.missingComponents} missing</p>
                </div>
              </div>
              <div className="mt-4 max-h-36 space-y-2 overflow-y-auto pr-1">
                {group.items.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl bg-white/8 px-3 py-2">
                    <div className="min-w-0">
                      <p className="wrap-break-word text-sm font-semibold text-slate-100">{item.item_name}</p>
                      <p className="mt-0.5 break-all text-xs text-slate-500">{item.item_slug}</p>
                    </div>
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => onDeleteItem(item)} disabled={deletingItemId === item.id} aria-label={`Delete ${item.item_name}`}>
                      <Trash2 className="h-4 w-4 text-rose-200" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <Button type="button" size="sm" className="min-w-0 bg-amber-300 hover:bg-amber-200" onClick={() => onAnalyze(group.targetSlug)} disabled={analyzingTargetSlug === group.targetSlug}>
                  {analyzingTargetSlug === group.targetSlug ? "Analyzing" : "Analyze"}
                </Button>
                <Button type="button" size="sm" className="min-w-0 bg-emerald-300 hover:bg-emerald-200" onClick={() => onFetchListings(group.targetSlug)} disabled={listingTargetSlug === group.targetSlug}>
                  {listingTargetSlug === group.targetSlug ? "Fetching" : "Listings"}
                </Button>
              </div>
              <p className="mt-3 text-sm font-semibold text-cyan-200">Total qty {group.quantity}</p>
            </article>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
