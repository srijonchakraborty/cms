import type { FcOrderItem } from '../../db/types.js';

export interface CatalogItemHint {
  id: string;
  sku: string | null;
  name: string;
  variant: string | null;
  unitPriceBdt: number;
  cogsBdt: number;
  source: 'fc_product' | 'cms_category';
}

/** Formats active catalog items into a compact prompt string for LLM extraction. */
export function buildCatalogPromptHints(items: CatalogItemHint[]): string {
  if (items.length === 0) {
    return '';
  }
  return items
    .slice(0, 40)
    .map((item) => {
      const variantPart = item.variant ? ` (${item.variant})` : '';
      const skuPart = item.sku ? ` [SKU:${item.sku}]` : '';
      const pricePart = item.unitPriceBdt > 0 ? ` - ${item.unitPriceBdt} BDT` : '';
      return `- ${item.name}${variantPart}${skuPart}${pricePart}`;
    })
    .join('\n');
}

/** Matches extracted or chat-mentioned items against the shop's catalog to enrich verified prices/COGS. */
export function matchCatalogItems(
  rawText: string,
  extractedItems: FcOrderItem[],
  catalog: CatalogItemHint[],
): { items: FcOrderItem[]; matchedFromCatalog: boolean } {
  const activeProducts = catalog.filter(
    (entry) => entry.source === 'fc_product' && entry.unitPriceBdt > 0,
  );
  if (activeProducts.length === 0) {
    return { items: extractedItems, matchedFromCatalog: false };
  }

  let matchedAny = false;
  const enriched = extractedItems.map((item) => {
    const itemLower = `${item.name} ${item.variant ?? ''}`.toLowerCase();
    const matched = activeProducts.find((prod) => {
      if (prod.sku && itemLower.includes(prod.sku.toLowerCase())) {
        return true;
      }
      const nameLower = prod.name.toLowerCase();
      if (itemLower.includes(nameLower)) {
        if (!prod.variant) return true;
        return itemLower.includes(prod.variant.toLowerCase()) || !item.variant;
      }
      return false;
    });

    if (!matched) {
      return item;
    }

    matchedAny = true;
    return {
      productId: matched.id,
      name: matched.name,
      variant: item.variant ?? matched.variant ?? undefined,
      qty: item.qty,
      unitPriceBdt: item.unitPriceBdt > 0 ? item.unitPriceBdt : matched.unitPriceBdt,
      cogsBdt: item.cogsBdt ?? matched.cogsBdt,
    };
  });

  if (matchedAny) {
    return { items: enriched, matchedFromCatalog: true };
  }

  // Fallback: scan raw message directly for SKU or product name mentions when AI produced generic item
  const textLower = rawText.toLowerCase();
  const isGenericOnly =
    enriched.length === 1 &&
    (enriched[0]?.name === 'Order Item' || (enriched[0]?.unitPriceBdt ?? 0) === 0);
  if (!isGenericOnly) {
    return { items: enriched, matchedFromCatalog: false };
  }

  const directMatches = activeProducts.filter((prod) => {
    if (prod.sku && textLower.includes(prod.sku.toLowerCase())) {
      return true;
    }
    return textLower.includes(prod.name.toLowerCase());
  });

  if (directMatches.length === 0) {
    return { items: enriched, matchedFromCatalog: false };
  }

  const firstMatch = directMatches[0];
  if (!firstMatch) {
    return { items: enriched, matchedFromCatalog: false };
  }

  return {
    matchedFromCatalog: true,
    items: [
      {
        productId: firstMatch.id,
        name: firstMatch.name,
        variant: firstMatch.variant ?? undefined,
        qty: enriched[0]?.qty ?? 1,
        unitPriceBdt: firstMatch.unitPriceBdt,
        cogsBdt: firstMatch.cogsBdt,
      },
    ],
  };
}
