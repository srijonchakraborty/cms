import type { Env } from '../../config/env.js';
import type { FcRiskLevel } from '../../db/types.js';
import { AppError } from '../../middleware/error-handler.js';
import { normalizeBdPhone } from './bd-normalizer.service.js';
import { decryptSecret, resolveFcVaultKey } from './crypto.service.js';
import type { FcCustomerRecord, FcFraudScoreCacheRecord, FcommerceRepository } from './fcommerce.repository.js';
import { SteadfastClient, SteadfastHttpError } from './steadfast.client.js';

export interface RiskEvaluationResult {
  phoneNormalized: string;
  riskLevel: FcRiskLevel;
  score: number | null;
  deliveryRatio: number | null;
  returnRatio: number | null;
  ownTotalOrders: number;
  ownDelivered: number;
  ownReturned: number;
  fromCache: boolean;
  degraded: boolean;
  reasons: string[];
  message: string;
}

function buildRiskReasons(params: {
  score: number | null;
  deliveryRatio: number | null;
  returnRatio: number | null;
  ownTotalOrders: number;
  ownDelivered: number;
  ownReturned: number;
  degraded: boolean;
  note?: string;
}): string[] {
  const reasons: string[] = [];
  if (params.score !== null) {
    reasons.push(`Steadfast score: ${params.score}`);
  }
  if (params.deliveryRatio !== null) {
    reasons.push(`Delivery ratio: ${params.deliveryRatio}%`);
  }
  if (params.returnRatio !== null && params.returnRatio > 0) {
    reasons.push(`Return ratio: ${params.returnRatio}%`);
  }
  if (params.ownTotalOrders > 0) {
    reasons.push(
      `Own shop history: ${params.ownDelivered} delivered / ${params.ownReturned} returned (${params.ownTotalOrders} total)`,
    );
  } else {
    reasons.push('No prior orders in this shop');
  }
  if (params.degraded && params.note) {
    reasons.push(params.note);
  }
  return reasons;
}

const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const AUTH_STRIKE_LIMIT = 3;

export function classifyRiskLevel(params: {
  score: number | null;
  deliveryRatio: number | null;
  returnRatio: number | null;
  ownDelivered: number;
  ownReturned: number;
}): FcRiskLevel {
  if (params.ownReturned >= 3 && params.ownDelivered === 0) {
    return 'red';
  }
  if (params.deliveryRatio !== null || params.returnRatio !== null || params.score !== null) {
    const del = params.deliveryRatio ?? 0;
    const ret = params.returnRatio ?? 0;
    const sc = params.score ?? del;
    if (del >= 85 && ret <= 15 && sc >= 70) {
      return params.ownReturned >= 2 ? 'yellow' : 'green';
    }
    if (del < 60 || ret >= 35 || sc < 45) {
      return 'red';
    }
    return 'yellow';
  }
  if (params.ownReturned >= 2) {
    return 'yellow';
  }
  if (params.ownDelivered >= 2 && params.ownReturned === 0) {
    return 'green';
  }
  return 'unknown';
}

/** Evaluates customer COD fraud risk combining 14-day Steadfast cache and shop history. */
export class RiskEngineService {
  constructor(
    private readonly repository: FcommerceRepository,
    private readonly steadfastClient: SteadfastClient,
    private readonly env: Pick<Env, 'NODE_ENV' | 'JWT_SECRET' | 'FC_KEYS_ENCRYPTION_KEY'>,
  ) {}

  async evaluatePhone(
    tenantId: string,
    shopId: string,
    rawPhone: string,
  ): Promise<RiskEvaluationResult> {
    const phoneRes = normalizeBdPhone(rawPhone);
    if (!phoneRes.isValid || !phoneRes.normalized) {
      throw new AppError(400, 'INVALID_BD_PHONE', 'Valid Bangladeshi phone number required');
    }
    const phoneNormalized = phoneRes.normalized;

    const customer: FcCustomerRecord | null = await this.repository.findCustomerByPhone(
      tenantId,
      shopId,
      phoneNormalized,
    );
    const ownTotalOrders = customer?.ownTotalOrders ?? 0;
    const ownDelivered = customer?.ownDelivered ?? 0;
    const ownReturned = customer?.ownReturned ?? 0;

    const cached: FcFraudScoreCacheRecord | null = await this.repository.findFraudCache(
      tenantId,
      shopId,
      phoneNormalized,
    );
    const now = new Date();
    if (cached && cached.expiresAt > now) {
      return {
        phoneNormalized,
        riskLevel: cached.riskLevel,
        score: cached.score,
        deliveryRatio: cached.deliveryRatio,
        returnRatio: cached.returnRatio,
        ownTotalOrders,
        ownDelivered,
        ownReturned,
        fromCache: true,
        degraded: false,
        reasons: buildRiskReasons({
          score: cached.score,
          deliveryRatio: cached.deliveryRatio,
          returnRatio: cached.returnRatio,
          ownTotalOrders,
          ownDelivered,
          ownReturned,
          degraded: false,
        }),
        message: 'Loaded from 14-day fraud score cache',
      };
    }

    const account = await this.repository.findCourierAccount(tenantId, shopId, 'steadfast');
    if (!account) {
      const riskLevel = classifyRiskLevel({
        score: cached?.score ?? null,
        deliveryRatio: cached?.deliveryRatio ?? null,
        returnRatio: cached?.returnRatio ?? null,
        ownDelivered,
        ownReturned,
      });
      const msg = 'Steadfast credentials not configured; evaluated from shop history';
      return {
        phoneNormalized,
        riskLevel,
        score: cached?.score ?? null,
        deliveryRatio: cached?.deliveryRatio ?? null,
        returnRatio: cached?.returnRatio ?? null,
        ownTotalOrders,
        ownDelivered,
        ownReturned,
        fromCache: Boolean(cached),
        degraded: true,
        reasons: buildRiskReasons({
          score: cached?.score ?? null,
          deliveryRatio: cached?.deliveryRatio ?? null,
          returnRatio: cached?.returnRatio ?? null,
          ownTotalOrders,
          ownDelivered,
          ownReturned,
          degraded: true,
          note: msg,
        }),
        message: msg,
      };
    }

    if (!account.isValid || account.authErrorCount >= AUTH_STRIKE_LIMIT) {
      const fallbackLevel = classifyRiskLevel({
        score: cached?.score ?? null,
        deliveryRatio: cached?.deliveryRatio ?? null,
        returnRatio: cached?.returnRatio ?? null,
        ownDelivered,
        ownReturned,
      });
      const msg = 'Steadfast circuit breaker active after repeated auth failures';
      return {
        phoneNormalized,
        riskLevel: fallbackLevel,
        score: cached?.score ?? null,
        deliveryRatio: cached?.deliveryRatio ?? null,
        returnRatio: cached?.returnRatio ?? null,
        ownTotalOrders,
        ownDelivered,
        ownReturned,
        fromCache: Boolean(cached),
        degraded: true,
        reasons: buildRiskReasons({
          score: cached?.score ?? null,
          deliveryRatio: cached?.deliveryRatio ?? null,
          returnRatio: cached?.returnRatio ?? null,
          ownTotalOrders,
          ownDelivered,
          ownReturned,
          degraded: true,
          note: msg,
        }),
        message: msg,
      };
    }

    const masterKey = resolveFcVaultKey(this.env);
    const creds = {
      apiKey: decryptSecret(account.apiKeyEnc, masterKey),
      secretKey: decryptSecret(account.secretKeyEnc, masterKey),
    };

    try {
      const live = await this.steadfastClient.checkFraudScore(phoneNormalized, creds);
      if (account.authErrorCount > 0) {
        await this.repository.resetCourierAuthErrors(tenantId, account.id);
      }

      const riskLevel = classifyRiskLevel({
        score: live.score,
        deliveryRatio: live.deliveryRatio,
        returnRatio: live.returnRatio,
        ownDelivered,
        ownReturned,
      });

      const expiresAt = new Date(now.getTime() + CACHE_TTL_MS);
      await this.repository.upsertFraudCache({
        tenantId,
        shopId,
        phoneNormalized,
        score: live.score,
        riskLevel,
        deliveryRatio: live.deliveryRatio,
        returnRatio: live.returnRatio,
        cancellationRatio: live.cancellationRatio,
        volumeBand: live.volumeBand,
        rawResponse: live.rawResponse,
        checkedAt: now,
        expiresAt,
      });

      return {
        phoneNormalized,
        riskLevel,
        score: live.score,
        deliveryRatio: live.deliveryRatio,
        returnRatio: live.returnRatio,
        ownTotalOrders,
        ownDelivered,
        ownReturned,
        fromCache: false,
        degraded: false,
        reasons: buildRiskReasons({
          score: live.score,
          deliveryRatio: live.deliveryRatio,
          returnRatio: live.returnRatio,
          ownTotalOrders,
          ownDelivered,
          ownReturned,
          degraded: false,
        }),
        message: 'Live Steadfast fraud check completed',
      };
    } catch (err) {
      if (err instanceof SteadfastHttpError && err.statusCode === 401) {
        await this.repository.recordCourierAuthError(tenantId, account.id, AUTH_STRIKE_LIMIT);
      }

      const fallbackLevel = cached
        ? cached.riskLevel
        : classifyRiskLevel({
            score: null,
            deliveryRatio: null,
            returnRatio: null,
            ownDelivered,
            ownReturned,
          });
      const msg =
        err instanceof SteadfastHttpError && err.statusCode === 429
          ? 'Steadfast quota reached; using cached fraud telemetry'
          : 'Courier risk service degraded; using local/cached history';
      return {
        phoneNormalized,
        riskLevel: fallbackLevel,
        score: cached?.score ?? null,
        deliveryRatio: cached?.deliveryRatio ?? null,
        returnRatio: cached?.returnRatio ?? null,
        ownTotalOrders,
        ownDelivered,
        ownReturned,
        fromCache: Boolean(cached),
        degraded: true,
        reasons: buildRiskReasons({
          score: cached?.score ?? null,
          deliveryRatio: cached?.deliveryRatio ?? null,
          returnRatio: cached?.returnRatio ?? null,
          ownTotalOrders,
          ownDelivered,
          ownReturned,
          degraded: true,
          note: msg,
        }),
        message: msg,
      };
    }
  }
}
