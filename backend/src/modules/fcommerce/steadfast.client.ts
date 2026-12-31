import { sanitizeCourierField } from './bd-normalizer.service.js';

export type CourierFetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface SteadfastCredentials {
  apiKey: string;
  secretKey: string;
}

export interface SteadfastFraudResult {
  score: number | null;
  deliveryRatio: number | null;
  returnRatio: number | null;
  cancellationRatio: number | null;
  volumeBand: string | null;
  rawResponse: Record<string, unknown>;
}

export interface SteadfastOrderInput {
  invoice: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  codAmount: number;
  note?: string;
}

export interface SteadfastConsignmentResult {
  consignmentId: string;
  trackingCode: string;
  status: string;
  rawResponse: Record<string, unknown>;
}

export interface SteadfastPaymentSummary {
  externalPaymentId: string;
  payoutDate: string | null;
  amountBdt: number;
  status: string;
  rawPayload: Record<string, unknown>;
}

export class SteadfastHttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const DEFAULT_BASE_URL = 'https://portal.packzy.com/api/v1';

function toOptionalNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** HTTP client for Steadfast (`portal.packzy.com/api/v1`) with timeout guards and idempotent retries. */
export class SteadfastClient {
  constructor(
    private readonly fetchImpl: CourierFetchLike = fetch,
    private readonly baseUrl: string = DEFAULT_BASE_URL,
  ) {}

  async checkFraudScore(
    phoneNormalized: string,
    creds: SteadfastCredentials,
  ): Promise<SteadfastFraudResult> {
    const raw = await this.requestJson(
      'GET',
      `/fraud_check/score/${encodeURIComponent(phoneNormalized)}`,
      creds,
    );
    const data = (raw['data'] && typeof raw['data'] === 'object'
      ? (raw['data'] as Record<string, unknown>)
      : raw);

    return {
      score: toOptionalNumber(data['score']),
      deliveryRatio: toOptionalNumber(data['delivery_ratio'] ?? data['success_ratio']),
      returnRatio: toOptionalNumber(data['return_ratio']),
      cancellationRatio: toOptionalNumber(data['cancellation_ratio']),
      volumeBand: typeof data['volume_band'] === 'string' ? data['volume_band'] : null,
      rawResponse: raw,
    };
  }

  async getStatusByInvoice(
    invoiceCode: string,
    creds: SteadfastCredentials,
  ): Promise<SteadfastConsignmentResult | null> {
    try {
      const raw = await this.requestJson(
        'GET',
        `/status_by_invoice/${encodeURIComponent(invoiceCode)}`,
        creds,
      );
      const consignment =
        (raw['consignment'] as Record<string, unknown> | undefined) ?? raw;
      const cid = consignment['consignment_id'];
      const tracking = consignment['tracking_code'];
      const status =
        typeof consignment['delivery_status'] === 'string'
          ? consignment['delivery_status']
          : typeof raw['delivery_status'] === 'string'
            ? raw['delivery_status']
            : 'in_review';
      if (!cid && !tracking) {
        return null;
      }
      return {
        consignmentId: String(cid ?? ''),
        trackingCode: String(tracking ?? ''),
        status,
        rawResponse: raw,
      };
    } catch (err) {
      if (err instanceof SteadfastHttpError && err.statusCode === 404) {
        return null;
      }
      throw err;
    }
  }

  async createOrder(
    input: SteadfastOrderInput,
    creds: SteadfastCredentials,
  ): Promise<SteadfastConsignmentResult> {
    const safePayload = {
      invoice: sanitizeCourierField(input.invoice, 100),
      recipient_name: sanitizeCourierField(input.recipientName, 100),
      recipient_phone: input.recipientPhone,
      recipient_address: sanitizeCourierField(input.recipientAddress, 490),
      cod_amount: Math.max(0, Math.round(input.codAmount)),
      note: sanitizeCourierField(input.note ?? '', 480),
    };

    try {
      const raw = await this.requestJson('POST', '/create_order', creds, safePayload);
      return this.parseConsignment(raw);
    } catch (err) {
      // Never double-book blindly after network/5xx/timeout errors; check invoice status first.
      const isTransient =
        !(err instanceof SteadfastHttpError) || err.statusCode >= 500 || err.statusCode === 408;
      if (!isTransient) {
        throw err;
      }
      const existing = await this.getStatusByInvoice(safePayload.invoice, creds);
      if (existing) {
        return existing;
      }
      const retryRaw = await this.requestJson('POST', '/create_order', creds, safePayload);
      return this.parseConsignment(retryRaw);
    }
  }

  async listPayments(creds: SteadfastCredentials): Promise<SteadfastPaymentSummary[]> {
    const raw = await this.requestJson('GET', '/payments', creds);
    const list = Array.isArray(raw['payments'])
      ? raw['payments']
      : Array.isArray(raw['data'])
        ? raw['data']
        : [];
    return list
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .map((item) => ({
        externalPaymentId: String(item['id'] ?? item['payment_id'] ?? ''),
        payoutDate:
          typeof item['created_at'] === 'string'
            ? item['created_at'].slice(0, 10)
            : typeof item['payout_date'] === 'string'
              ? item['payout_date'].slice(0, 10)
              : null,
        amountBdt: Math.round(toOptionalNumber(item['amount'] ?? item['paid_amount']) ?? 0),
        status: typeof item['status'] === 'string' ? item['status'] : 'settled',
        rawPayload: item,
      }))
      .filter((p) => p.externalPaymentId.length > 0);
  }

  private parseConsignment(raw: Record<string, unknown>): SteadfastConsignmentResult {
    const consignment = (raw['consignment'] as Record<string, unknown> | undefined) ?? raw;
    return {
      consignmentId: String(consignment['consignment_id'] ?? ''),
      trackingCode: String(consignment['tracking_code'] ?? ''),
      status:
        typeof consignment['status'] === 'string'
          ? consignment['status']
          : 'in_review',
      rawResponse: raw,
    };
  }

  private async requestJson(
    method: 'GET' | 'POST',
    endpoint: string,
    creds: SteadfastCredentials,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await this.fetchImpl(`${this.baseUrl}${endpoint}`, {
        method,
        headers: {
          'Api-Key': creds.apiKey,
          'Secret-Key': creds.secretKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;

      if (res.status === 401 || res.status === 403) {
        throw new SteadfastHttpError(401, 'COURIER_AUTH_FAILED', 'Steadfast API credentials rejected');
      }
      if (res.status === 429) {
        throw new SteadfastHttpError(429, 'COURIER_RATE_LIMITED', 'Steadfast rate limit reached');
      }
      if (!res.ok) {
        throw new SteadfastHttpError(
          res.status,
          'COURIER_API_ERROR',
          typeof payload['message'] === 'string'
            ? payload['message']
            : `Steadfast responded with HTTP ${res.status}`,
        );
      }
      return payload;
    } catch (err) {
      if (err instanceof SteadfastHttpError) {
        throw err;
      }
      throw new SteadfastHttpError(502, 'COURIER_NETWORK_ERROR', 'Steadfast API request failed');
    } finally {
      clearTimeout(timer);
    }
  }
}
