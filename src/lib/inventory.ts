import type { InventoryCategory, InventoryGroup, InventoryItem, Order } from "@/lib/market-types";

export const inventoryCategories: { key: InventoryCategory; label: string }[] = [
  { key: "warframe", label: "Warframe" },
  { key: "weapon", label: "Weapon" },
  { key: "misc", label: "Misc" },
];

const warframeComponentSuffixes = ["_chassis_blueprint", "_neuroptics_blueprint", "_systems_blueprint"];
const weaponComponentSuffixes = ["_barrel_blueprint", "_receiver_blueprint", "_stock_blueprint", "_string_blueprint", "_grip_blueprint", "_blade_blueprint", "_handle_blueprint", "_lower_limb_blueprint", "_upper_limb_blueprint", "_disc_blueprint", "_link_blueprint", "_pouch_blueprint", "_stars_blueprint"];
const miscComponentSuffixes = ["_gauntlet_blueprint", "_ornament_blueprint"];

export function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function titleFromSlug(slug: string) {
  return slug
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function whisperText(slug: string, order: Order) {
  const name = order.user?.ingame_name ?? "Unknown";
  return `/w ${name} Hi! I want to buy: "${titleFromSlug(slug)}" for ${order.price} platinum. (warframe.market)`;
}

function targetSlugFromInventoryItem(item: InventoryItem) {
  const componentSuffixes = [
    ...warframeComponentSuffixes,
    ...weaponComponentSuffixes,
    ...miscComponentSuffixes,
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

function componentKind(item: InventoryItem) {
  const suffixes = [...warframeComponentSuffixes, ...weaponComponentSuffixes, ...miscComponentSuffixes, "_blueprint"];
  return suffixes.find((suffix) => item.item_slug.endsWith(suffix)) ?? item.item_slug;
}

function categoryFromItems(items: InventoryItem[]): InventoryCategory {
  if (items.some((item) => warframeComponentSuffixes.some((suffix) => item.item_slug.endsWith(suffix)))) return "warframe";
  if (items.some((item) => weaponComponentSuffixes.some((suffix) => item.item_slug.endsWith(suffix)))) return "weapon";
  return "misc";
}

function expectedComponentsForCategory(category: InventoryCategory) {
  if (category === "warframe") return 4;
  if (category === "weapon") return 3;
  return 1;
}

export function groupInventoryItems(items: InventoryItem[]) {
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
      groups.set(targetSlug, { targetSlug, items: [item], quantity: item.quantity, category: "misc", expectedComponents: 1, trackedComponents: 1, missingComponents: 0 });
    }
  }

  return Array.from(groups.values())
    .map((group) => {
      const category = categoryFromItems(group.items);
      const trackedComponents = new Set(group.items.map(componentKind)).size;
      const expectedComponents = Math.max(expectedComponentsForCategory(category), trackedComponents);
      return {
        ...group,
        category,
        expectedComponents,
        trackedComponents,
        missingComponents: Math.max(expectedComponents - trackedComponents, 0),
      };
    })
    .sort((first, second) => first.missingComponents - second.missingComponents || first.targetSlug.localeCompare(second.targetSlug));
}
