import type { Env } from '../../config/env.js';
import type { FcBuyerIntent, FcDeliveryZone, FcOrderItem } from '../../db/types.js';
import {
  banglaToAsciiDigits,
  calculateCodAmountBdt,
  normalizeBdPhone,
  normalizeDistrictAndZone,
  normalizeEmail,
} from './bd-normalizer.service.js';
import {
  buildCatalogPromptHints,
  matchCatalogItems,
  type CatalogItemHint,
} from './cms-catalog.adapter.js';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ParsedOrderSuggestion {
  recipientName: string;
  recipientPhone: string;
  phoneValid: boolean;
  recipientEmail: string | null;
  district: string | null;
  recipientAddress: string;
  deliveryZone: FcDeliveryZone;
  deliveryChargeBdt: number;
  items: FcOrderItem[];
  subtotalBdt: number;
  advancePaidBdt: number;
  codAmountBdt: number;
  note: string | null;
  buyerIntent: FcBuyerIntent;
  isOrderData: boolean;
  confidence: number;
  missingFields: string[];
  parserSource: 'gemini' | 'openai' | 'heuristic';
  modelUsed: string;
  matchedFromCatalog: boolean;
  rawLlmJson: Record<string, unknown> | null;
}

interface LlmExtractedPayload {
  recipientName?: unknown;
  recipientPhone?: unknown;
  recipientEmail?: unknown;
  district?: unknown;
  recipientAddress?: unknown;
  items?: unknown;
  subtotalBdt?: unknown;
  advancePaidBdt?: unknown;
  note?: unknown;
  buyerIntent?: unknown;
  confidence?: unknown;
}

const ADVANCE_REGEX = /(?:advance|adv|bkash|nagad|paid|অগ্রিম)[^0-9]{0,12}(\d+)/i;
const PRICE_CUE_REGEX = /(?:price|total|subtotal|cod|tk|taka|টাকা|৳)[^0-9]{0,8}(\d+)/i;
const TRAILING_PRICE_REGEX = /(\d+) ?(?:tk|taka|bdt)\b/i;
const COMPACT_BD_PHONE_REGEX = /1[3-9]\d{8}/;

function findPhoneCandidate(text: string): string {
  const compact = banglaToAsciiDigits(text).replace(/[\s()-]+/g, '');
  return COMPACT_BD_PHONE_REGEX.exec(compact)?.[0] ?? '';
}

function extractAmount(line: string, pattern: RegExp): number | null {
  const ascii = banglaToAsciiDigits(line);
  const match = pattern.exec(ascii);
  if (!match?.[1]) {
    return null;
  }
  const num = Number(match[1]);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : null;
}

function normalizeParsedItems(rawItems: unknown, fallbackSubtotal: number): FcOrderItem[] {
  if (Array.isArray(rawItems)) {
    const cleaned = rawItems
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .map((item) => {
        const name = typeof item['name'] === 'string' ? item['name'].trim() : '';
        const variant = typeof item['variant'] === 'string' ? item['variant'].trim() : undefined;
        const qtyRaw = Number(item['qty'] ?? 1);
        const unitRaw = Number(item['unitPriceBdt'] ?? item['unit_price'] ?? 0);
        return {
          name: name.slice(0, 140),
          ...(variant ? { variant: variant.slice(0, 80) } : {}),
          qty: Number.isFinite(qtyRaw) && qtyRaw >= 1 ? Math.round(qtyRaw) : 1,
          unitPriceBdt: Number.isFinite(unitRaw) && unitRaw >= 0 ? Math.round(unitRaw) : 0,
        };
      })
      .filter((item) => item.name.length > 0);
    if (cleaned.length > 0) {
      return cleaned;
    }
  }
  return [
    {
      name: 'Order Item',
      qty: 1,
      unitPriceBdt: Math.max(0, fallbackSubtotal),
    },
  ];
}

function inferBuyerIntent(rawText: string, rawIntent?: unknown): FcBuyerIntent {
  if (
    rawIntent === 'inquiry' ||
    rawIntent === 'providing_info' ||
    rawIntent === 'confirming_order' ||
    rawIntent === 'cancelling' ||
    rawIntent === 'other'
  ) {
    return rawIntent;
  }
  const lower = rawText.toLowerCase();
  if (/\b(cancel|don't send|dont send|না লাগবে না|বাতিল)\b/i.test(lower)) {
    return 'cancelling';
  }
  if (
    /(confirm|book|send it|order korbo|order koren|nibo|নিবো|অর্ডার কনফার্ম|পাঠিয়ে দিন|পাঠান)/i.test(
      lower,
    )
  ) {
    return 'confirming_order';
  }
  if (findPhoneCandidate(rawText) || /(address|ঠিকানা|name|নাম)/i.test(lower)) {
    return 'providing_info';
  }
  if (/\?|price|dam|koto|দাম|কত/i.test(lower)) {
    return 'inquiry';
  }
  return 'other';
}

function heuristicExtract(rawText: string): LlmExtractedPayload {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const phoneRaw = findPhoneCandidate(rawText);
  const emailRaw = normalizeEmail(rawText);

  let recipientName = '';
  let recipientAddress = '';
  let note = '';
  const itemLines: string[] = [];
  let subtotalBdt = 0;
  let advancePaidBdt = 0;

  for (const line of lines) {
    const lower = line.toLowerCase();
    const advVal = extractAmount(line, ADVANCE_REGEX);
    if (advVal !== null && advVal > advancePaidBdt) {
      advancePaidBdt = advVal;
    }

    const priceVal =
      extractAmount(line, PRICE_CUE_REGEX) ?? extractAmount(line, TRAILING_PRICE_REGEX);
    if (priceVal !== null && priceVal > subtotalBdt && advVal !== priceVal) {
      subtotalBdt = priceVal;
    }

    if (/^(?:name|নাম)\s*[:=-]/i.test(lower)) {
      recipientName = line.replace(/^(?:name|নাম)\s*[:=-]\s*/i, '').trim();
      continue;
    }
    if (/^(?:email|e-mail|মেইল|ইমেইল)\s*[:=-]/i.test(lower)) {
      continue;
    }
    if (/^(?:note|delivery note|নোট)\s*[:=-]/i.test(lower)) {
      note = line.replace(/^(?:note|delivery note|নোট)\s*[:=-]\s*/i, '').trim();
      continue;
    }
    if (/^(?:address|addr|ঠিকানা|location)\s*[:=-]/i.test(lower)) {
      recipientAddress = line.replace(/^(?:address|addr|ঠিকানা|location)\s*[:=-]\s*/i, '').trim();
      continue;
    }
    if (/^(?:phone|mobile|cell|মোবাইল|ফোন|নম্বর)\s*[:=-]/i.test(lower)) {
      continue;
    }
    if (/^(?:item|product|cake|order|পণ্য)\s*[:=-]/i.test(lower)) {
      itemLines.push(line.replace(/^(?:item|product|cake|order|পণ্য)\s*[:=-]\s*/i, '').trim());
      continue;
    }
    if (emailRaw && line.toLowerCase().includes(emailRaw)) {
      continue;
    }

    // Fallback classification when lines lack labels
    const linePhone = findPhoneCandidate(line);
    if (linePhone) {
      const stripped = line.replace(/[০-৯0-9+\s()-]{8,}/g, '').trim();
      if (!recipientName && stripped.length >= 2 && stripped.length <= 45) {
        recipientName = stripped.replace(/[,:-]+$/, '').trim();
      }
      continue;
    }

    const { district } = normalizeDistrictAndZone(line);
    if (!recipientName && !district && line.length <= 40 && !/\d{3,}/.test(line)) {
      recipientName = line;
    } else if (!recipientAddress && (district !== null || line.includes(',') || line.length > 18)) {
      recipientAddress = line;
    } else {
      itemLines.push(line);
    }
  }

  const primaryItemName = itemLines[0]?.slice(0, 140) || 'Order Item';
  return {
    recipientName,
    recipientPhone: phoneRaw,
    recipientEmail: emailRaw,
    recipientAddress: recipientAddress || lines.slice(1).join(', '),
    items: [
      {
        name: primaryItemName,
        qty: 1,
        unitPriceBdt: subtotalBdt,
      },
    ],
    subtotalBdt,
    advancePaidBdt,
    note: note || null,
    buyerIntent: inferBuyerIntent(rawText),
  };
}

/** Extracts normalized Bangladesh COD order fields from messy chat text via LLM or offline heuristic fallback. */
export class AiOrderParserService {
  constructor(
    private readonly env: Pick<Env, 'GEMINI_API_KEY' | 'OPENAI_API_KEY'>,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async parseOrderText(
    rawText: string,
    shopFees: { dhakaFeeBdt: number; outsideFeeBdt: number },
    catalog: CatalogItemHint[] = [],
  ): Promise<ParsedOrderSuggestion> {
    let extracted: LlmExtractedPayload | null = null;
    let parserSource: ParsedOrderSuggestion['parserSource'] = 'heuristic';
    let modelUsed = 'heuristic-bd-v2';

    const catalogHints = buildCatalogPromptHints(catalog);

    if (this.env.GEMINI_API_KEY) {
      extracted = await this.tryGeminiExtract(rawText, catalogHints);
      if (extracted) {
        parserSource = 'gemini';
        modelUsed = 'gemini-2.5-flash';
      }
    } else if (this.env.OPENAI_API_KEY) {
      extracted = await this.tryOpenAiExtract(rawText, catalogHints);
      if (extracted) {
        parserSource = 'openai';
        modelUsed = 'gpt-4o-mini';
      }
    }

    const rawLlmJson = extracted ? (extracted as Record<string, unknown>) : null;
    if (!extracted) {
      extracted = heuristicExtract(rawText);
      parserSource = 'heuristic';
      modelUsed = 'heuristic-bd-v2';
    }

    const phoneRes = normalizeBdPhone(
      typeof extracted.recipientPhone === 'string' ? extracted.recipientPhone : '',
    );
    const recipientEmail =
      normalizeEmail(typeof extracted.recipientEmail === 'string' ? extracted.recipientEmail : null) ??
      normalizeEmail(rawText);
    const recipientAddress =
      typeof extracted.recipientAddress === 'string' ? extracted.recipientAddress.trim() : '';
    const districtSource = `${typeof extracted.district === 'string' ? extracted.district : ''} ${recipientAddress} ${rawText}`;
    const { district, deliveryZone } = normalizeDistrictAndZone(districtSource);
    const deliveryChargeBdt =
      deliveryZone === 'dhaka' ? shopFees.dhakaFeeBdt : shopFees.outsideFeeBdt;

    const rawSubtotal = Number(extracted.subtotalBdt ?? 0);
    const safeSubtotal = Number.isFinite(rawSubtotal) && rawSubtotal >= 0 ? Math.round(rawSubtotal) : 0;
    const baseItems = normalizeParsedItems(extracted.items, safeSubtotal);
    const { items, matchedFromCatalog } = matchCatalogItems(rawText, baseItems, catalog);
    const computedSubtotal =
      items.reduce((sum, item) => sum + item.qty * item.unitPriceBdt, 0) || safeSubtotal;

    const rawAdvance = Number(extracted.advancePaidBdt ?? 0);
    const advancePaidBdt =
      Number.isFinite(rawAdvance) && rawAdvance >= 0 ? Math.round(rawAdvance) : 0;
    const codAmountBdt = calculateCodAmountBdt({
      subtotalBdt: computedSubtotal,
      deliveryChargeBdt,
      advancePaidBdt,
    });

    const recipientName =
      typeof extracted.recipientName === 'string' ? extracted.recipientName.trim() : '';
    const note =
      typeof extracted.note === 'string' && extracted.note.trim().length > 0
        ? extracted.note.trim().slice(0, 480)
        : null;
    const buyerIntent = inferBuyerIntent(rawText, extracted.buyerIntent);

    const missingFields: string[] = [];
    if (!recipientName) missingFields.push('recipientName');
    if (!phoneRes.isValid) missingFields.push('recipientPhone');
    if (!recipientAddress) missingFields.push('recipientAddress');
    if (computedSubtotal <= 0) missingFields.push('subtotalBdt');

    const rawConf = Number(extracted.confidence);
    const baseConfidence =
      Number.isFinite(rawConf) && rawConf >= 0 && rawConf <= 1
        ? rawConf
        : (4 - missingFields.length) / 4 * (parserSource === 'heuristic' ? 0.85 : 0.96);
    const confidence = Number(Math.max(0, Math.min(1, baseConfidence)).toFixed(3));
    const isOrderData =
      buyerIntent !== 'cancelling' &&
      (buyerIntent === 'confirming_order' ||
        buyerIntent === 'providing_info' ||
        (phoneRes.isValid && (Boolean(recipientAddress) || computedSubtotal > 0)));

    return {
      recipientName,
      recipientPhone: phoneRes.normalized ?? '',
      phoneValid: phoneRes.isValid,
      recipientEmail,
      district,
      recipientAddress,
      deliveryZone,
      deliveryChargeBdt,
      items,
      subtotalBdt: computedSubtotal,
      advancePaidBdt,
      codAmountBdt,
      note,
      buyerIntent,
      isOrderData,
      confidence,
      missingFields,
      parserSource,
      modelUsed,
      matchedFromCatalog,
      rawLlmJson,
    };
  }

  private async tryGeminiExtract(
    rawText: string,
    catalogHints: string,
  ): Promise<LlmExtractedPayload | null> {
    if (!this.env.GEMINI_API_KEY) {
      return null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(this.env.GEMINI_API_KEY)}`;
      const catalogSection = catalogHints ? `\n\nShop Catalog:\n${catalogHints}` : '';
      const prompt = `Extract Bangladesh e-commerce COD order JSON with keys: recipientName, recipientPhone, recipientEmail (or null), district, recipientAddress, items ([{name, variant, qty, unitPriceBdt}]), subtotalBdt, advancePaidBdt, note (or null), buyerIntent (inquiry|providing_info|confirming_order|cancelling|other), confidence (0..1). Output JSON only.${catalogSection}\n\nMessage:\n${rawText}`;
      const res = await this.fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        return null;
      }
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        return null;
      }
      return JSON.parse(text) as LlmExtractedPayload;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async tryOpenAiExtract(
    rawText: string,
    catalogHints: string,
  ): Promise<LlmExtractedPayload | null> {
    if (!this.env.OPENAI_API_KEY) {
      return null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const catalogSection = catalogHints ? `\n\nShop Catalog:\n${catalogHints}` : '';
      const res = await this.fetchImpl('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: `Extract Bangladesh e-commerce COD order JSON with keys: recipientName, recipientPhone, recipientEmail (or null), district, recipientAddress, items ([{name, variant, qty, unitPriceBdt}]), subtotalBdt, advancePaidBdt, note (or null), buyerIntent (inquiry|providing_info|confirming_order|cancelling|other), confidence (0..1).${catalogSection}`,
            },
            { role: 'user', content: rawText },
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        return null;
      }
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json.choices?.[0]?.message?.content;
      if (!text) {
        return null;
      }
      return JSON.parse(text) as LlmExtractedPayload;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
