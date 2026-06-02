export type Tokens = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_at: string;
};

export function isTokens(value: unknown): value is Tokens {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Tokens>;
  return (
    typeof candidate.access_token === "string" &&
    typeof candidate.refresh_token === "string" &&
    typeof candidate.token_type === "string" &&
    typeof candidate.expires_at === "string"
  );
}

export type InventoryItem = {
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

export type MissingComponent = {
  name: string;
  slug: string;
};

export type ItemAnalysis = {
  item_slug: string;
  owned_components: InventoryItem[];
  missing_components: MissingComponent[];
  owned_count: number;
  missing_count: number;
};

export type Order = {
  id: string;
  price: number;
  quantity: number;
  order_type: string;
  subtype: string;
  user?: { ingame_name: string; status: string; reputation: number };
};

export type MissingListings = {
  analysis: ItemAnalysis;
  listings: Record<string, Order[]>;
};

export type AuthMode = "login" | "register";
export type InventoryCategory = "warframe" | "weapon" | "misc";

export type InventoryGroup = {
  targetSlug: string;
  items: InventoryItem[];
  quantity: number;
  category: InventoryCategory;
  expectedComponents: number;
  trackedComponents: number;
  missingComponents: number;
};
