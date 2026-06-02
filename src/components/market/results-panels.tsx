import { Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { titleFromSlug, whisperText } from "@/lib/inventory";
import type { ItemAnalysis, MissingListings, Order } from "@/lib/market-types";
import { cn } from "@/lib/utils";

export function ResultsPanels({ analysis, listings, onCopyWhisper }: { analysis: ItemAnalysis | null; listings: MissingListings | null; onCopyWhisper: (slug: string, order: Order) => void }) {
  return (
    <>
      {analysis && (
        <Card id="results" className="scroll-mt-6 bg-white/8">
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
        <Card id={analysis ? undefined : "results"} className="scroll-mt-6 bg-white/8">
          <CardHeader>
            <CardTitle className="text-2xl">Market Listings</CardTitle>
            <CardDescription>Top returned sell orders for missing components.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 lg:grid-cols-2">
            {Object.entries(listings.listings).map(([slug, orders]) => (
              <article key={slug} className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <h3 className="font-bold text-cyan-200">{titleFromSlug(slug)}</h3>
                <p className="mt-1 break-all text-xs text-slate-500">{slug}</p>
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
                      <div className="mt-3 break-words rounded-lg border border-white/10 bg-black/20 p-2 font-mono text-xs text-slate-300">{whisperText(slug, order)}</div>
                      <Button type="button" variant="outline" size="sm" className="mt-3 w-full" onClick={() => onCopyWhisper(slug, order)} disabled={!order.user?.ingame_name}>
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
    </>
  );
}

function PartList({ title, parts, tone }: { title: string; parts: string[]; tone: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
      <h3 className={cn("font-bold", tone)}>{title}</h3>
      <ul className="mt-3 space-y-2 text-sm text-slate-300">
        {parts.length === 0 && <li>None</li>}
        {parts.map((part, index) => (
          <li key={`${part}-${index}`} className="rounded-xl bg-white/10 px-3 py-2">{part}</li>
        ))}
      </ul>
    </div>
  );
}
