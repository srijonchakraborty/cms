import crypto from 'node:crypto';
import type { Env } from '../../config/env.js';
import type { FcOrderStatus, UserRole } from '../../db/types.js';
import { AppError } from '../../middleware/error-handler.js';
import {
  AiOrderParserService,
  type FetchLike,
  type ParsedOrderSuggestion,
} from './ai-parser.service.js';
import {
  calculateCodAmountBdt,
  normalizeBdPhone,
  normalizeDistrictAndZone,
} from './bd-normalizer.service.js';
import {
  decryptSecret,
  encryptSecret,
  hashWebhookToken,
  resolveFcVaultKey,
  verifyWebhookToken,
} from './crypto.service.js';
import type { FcEffectiveRole, RequestFcShopContext } from './fc-shop-context.js';
import type {
  FcCourierAccountRecord,
  FcOrderRecord,
  FcPayoutRecord,
  FcShopMemberRecord,
  FcShopRecord,
  FcSubscriptionRecord,
  FcWebsiteSubmissionItem,
  FcommerceRepository,
} from './fcommerce.repository.js';
import type {
  BookOrderInput,
  CreateFcOrderInput,
  CreateFcShopInput,
  ReviewSubscriptionInput,
  SubscriptionRequestInput,
  UpdateFcShopInput,
  UpdateOrderAdvanceInput,
  UpdateSteadfastSettingsInput,
  UpsertTeamMemberInput,
} from './fcommerce.schema.js';
import {
  buildOrdersCsv,
  computeModeratorStats,
  summarizeCodFinance,
  type FcFinanceSummary,
  type FcModeratorStatsItem,
} from './finance.service.js';
import { RiskEngineService, type RiskEvaluationResult } from './risk-engine.service.js';
import {
  SteadfastClient,
  SteadfastHttpError,
  type CourierFetchLike,
} from './steadfast.client.js';

export interface CourierStatusView {
  provider: string;
  isConfigured: boolean;
  isValid: boolean;
  hasWebhookToken: boolean;
  authErrorCount: number;
  lastAuthErrorAt: Date | null;
  updatedAt: Date | null;
}

const TRIAL_DAYS = 14;
const STEADFAST_PROVIDER = 'steadfast';

function toCourierStatusView(account: FcCourierAccountRecord | null): CourierStatusView {
  if (!account) {
    return {
      provider: STEADFAST_PROVIDER,
      isConfigured: false,
      isValid: false,
      hasWebhookToken: false,
      authErrorCount: 0,
      lastAuthErrorAt: null,
      updatedAt: null,
    };
  }
  return {
    provider: account.provider,
    isConfigured: true,
    isValid: account.isValid,
    hasWebhookToken: Boolean(account.webhookTokenHash),
    authErrorCount: account.authErrorCount,
    lastAuthErrorAt: account.lastAuthErrorAt,
    updatedAt: account.updatedAt,
  };
}

const STEADFAST_STATUS_MAP = new Map<string, FcOrderStatus>([
  ['in_review', 'booked'],
  ['pending', 'booked'],
  ['pickup_pending', 'booked'],
  ['hold', 'in_transit'],
  ['in_transit', 'in_transit'],
  ['delivered', 'delivered'],
  ['delivered_approval_pending', 'delivered'],
  ['partial_delivered', 'partial_delivered'],
  ['partial_delivered_approval_pending', 'partial_delivered'],
  ['cancelled', 'cancelled'],
  ['cancelled_approval_pending', 'cancelled'],
  ['returned', 'returned'],
  ['unknown', 'in_transit'],
]);

/** Coordinates F-Commerce shop onboarding, encrypted courier credentials, and team roles. */
export class FcommerceService {
  private readonly aiParser: AiOrderParserService;
  private readonly steadfastClient: SteadfastClient;
  private readonly riskEngine: RiskEngineService;

  constructor(
    private readonly repository: FcommerceRepository,
    private readonly env: Pick<
      Env,
      'NODE_ENV' | 'JWT_SECRET' | 'FC_KEYS_ENCRYPTION_KEY' | 'GEMINI_API_KEY' | 'OPENAI_API_KEY'
    >,
    fetchImpl?: FetchLike,
    steadfastFetchImpl?: CourierFetchLike,
  ) {
    this.aiParser = new AiOrderParserService(env, fetchImpl);
    this.steadfastClient = new SteadfastClient(steadfastFetchImpl);
    this.riskEngine = new RiskEngineService(repository, this.steadfastClient, env);
  }

  async resolveShopContext(params: {
    tenantId: string;
    userId: string;
    cmsRole: UserRole;
  }): Promise<RequestFcShopContext | null> {
    if (params.cmsRole !== 'platform_admin' && this.repository.isFcMenuEnabledForUser) {
      const allowed = await this.repository.isFcMenuEnabledForUser(
        params.tenantId,
        params.userId,
      );
      if (!allowed) {
        throw new AppError(
          403,
          'FC_MENU_PERMISSION_DENIED',
          'F-Commerce menu permission is not enabled for this workspace or account',
        );
      }
    }

    const shop = await this.repository.findShopByTenant(params.tenantId);
    if (!shop) {
      return null;
    }

    let fcRole: FcEffectiveRole = 'viewer';
    if (
      params.cmsRole === 'platform_admin' ||
      params.cmsRole === 'owner' ||
      shop.ownerCmsUserId === params.userId
    ) {
      fcRole = 'owner';
    } else {
      const member = await this.repository.findShopMember(params.tenantId, shop.id, params.userId);
      if (member && member.isActive) {
        fcRole = member.role;
      } else if (params.cmsRole === 'editor') {
        fcRole = 'moderator';
      }
    }

    return { shop, fcRole };
  }

  async createShop(
    tenantId: string,
    ownerUserId: string,
    input: CreateFcShopInput,
    cmsRole: UserRole = 'owner',
  ): Promise<{ shop: FcShopRecord; courier: CourierStatusView }> {
    if (cmsRole !== 'platform_admin' && this.repository.isFcMenuEnabledForUser) {
      const allowed = await this.repository.isFcMenuEnabledForUser(tenantId, ownerUserId);
      if (!allowed) {
        throw new AppError(
          403,
          'FC_MENU_PERMISSION_DENIED',
          'F-Commerce menu permission is not enabled for this workspace or account',
        );
      }
    }

    const existing = await this.repository.findShopByTenant(tenantId);
    if (existing) {
      throw new AppError(409, 'FC_SHOP_EXISTS', 'An F-Commerce shop already exists for this workspace');
    }

    const siteId = input.siteId ?? null;
    if (siteId) {
      const siteOk = await this.repository.siteExistsForTenant(tenantId, siteId);
      if (!siteOk) {
        throw new AppError(404, 'SITE_NOT_FOUND', 'Target site was not found in this workspace');
      }
    }

    const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
    const shop = await this.repository.createShop({
      tenantId,
      siteId,
      ownerCmsUserId: ownerUserId,
      name: input.name,
      dhakaFeeBdt: input.dhakaFeeBdt,
      outsideFeeBdt: input.outsideFeeBdt,
      dupWindowHours: input.dupWindowHours,
      orderMode: input.orderMode,
      autoFraudCheck: input.autoFraudCheck,
      trialEndsAt,
    });

    return { shop, courier: toCourierStatusView(null) };
  }

  async getMyShopOverview(
    tenantId: string,
    context: RequestFcShopContext,
  ): Promise<{
    shop: FcShopRecord;
    role: FcEffectiveRole;
    courier: CourierStatusView;
  }> {
    const courierAccount = await this.repository.findCourierAccount(
      tenantId,
      context.shop.id,
      STEADFAST_PROVIDER,
    );
    return {
      shop: context.shop,
      role: context.fcRole,
      courier: toCourierStatusView(courierAccount),
    };
  }

  async updateShop(
    tenantId: string,
    shopId: string,
    actorUserId: string,
    input: UpdateFcShopInput,
  ): Promise<FcShopRecord> {
    if (input.siteId) {
      const siteOk = await this.repository.siteExistsForTenant(tenantId, input.siteId);
      if (!siteOk) {
        throw new AppError(404, 'SITE_NOT_FOUND', 'Target site was not found in this workspace');
      }
    }

    const updated = await this.repository.updateShop(tenantId, shopId, actorUserId, input);
    if (!updated) {
      throw new AppError(404, 'FC_SHOP_NOT_FOUND', 'F-Commerce shop not found');
    }
    return updated;
  }

  async saveSteadfastCredentials(
    tenantId: string,
    shopId: string,
    actorUserId: string,
    input: UpdateSteadfastSettingsInput,
  ): Promise<CourierStatusView> {
    const masterKey = resolveFcVaultKey(this.env);
    const apiKeyEnc = encryptSecret(input.apiKey, masterKey);
    const secretKeyEnc = encryptSecret(input.secretKey, masterKey);

    const saved = await this.repository.upsertCourierKeys({
      tenantId,
      shopId,
      actorUserId,
      provider: STEADFAST_PROVIDER,
      apiKeyEnc,
      secretKeyEnc,
    });

    return toCourierStatusView(saved);
  }

  async generateWebhookToken(
    tenantId: string,
    shopId: string,
    actorUserId: string,
  ): Promise<{ webhookPath: string; bearerToken: string; courier: CourierStatusView }> {
    const rawToken = `fcwh_${crypto.randomBytes(24).toString('hex')}`;
    const tokenHash = hashWebhookToken(rawToken);

    const updated = await this.repository.updateWebhookTokenHash({
      tenantId,
      shopId,
      actorUserId,
      provider: STEADFAST_PROVIDER,
      webhookTokenHash: tokenHash,
    });

    if (!updated) {
      throw new AppError(
        400,
        'COURIER_NOT_CONFIGURED',
        'Save Steadfast API credentials before generating a webhook token',
      );
    }

    return {
      webhookPath: `/api/v1/fc/webhooks/steadfast/${shopId}`,
      bearerToken: rawToken,
      courier: toCourierStatusView(updated),
    };
  }

  async listTeamMembers(tenantId: string, shopId: string): Promise<FcShopMemberRecord[]> {
    return this.repository.listShopMembers(tenantId, shopId);
  }

  async upsertTeamMember(
    tenantId: string,
    shop: FcShopRecord,
    actorUserId: string,
    input: UpsertTeamMemberInput,
  ): Promise<FcShopMemberRecord> {
    if (
      input.cmsUserId === shop.ownerCmsUserId &&
      (!input.isActive || input.role !== 'owner')
    ) {
      throw new AppError(
        400,
        'INVALID_MEMBER_UPDATE',
        'Primary shop owner cannot be deactivated or demoted',
      );
    }

    const user = await this.repository.findTenantUserById(tenantId, input.cmsUserId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Workspace user not found');
    }

    const displayName = input.displayName ?? user.email.split('@')[0] ?? 'Team Member';
    return this.repository.upsertShopMember({
      tenantId,
      shopId: shop.id,
      actorUserId,
      cmsUserId: input.cmsUserId,
      displayName,
      role: input.role,
      isActive: input.isActive,
    });
  }

  async parseChatOrder(shop: FcShopRecord, rawText: string): Promise<ParsedOrderSuggestion> {
    return this.aiParser.parseOrderText(rawText, {
      dhakaFeeBdt: shop.dhakaFeeBdt,
      outsideFeeBdt: shop.outsideFeeBdt,
    });
  }

  async listWebsiteOrders(
    tenantId: string,
    shop: FcShopRecord,
  ): Promise<FcWebsiteSubmissionItem[]> {
    return this.repository.listWebsiteOrderSubmissions(tenantId, shop.id, shop.siteId);
  }

  async createOrder(
    tenantId: string,
    shop: FcShopRecord,
    actorUserId: string,
    input: CreateFcOrderInput,
  ): Promise<{
    order: FcOrderRecord;
    duplicateWarning: {
      isDuplicate: boolean;
      recentOrderId: string;
      recentInvoiceCode: string;
      createdAt: Date;
    } | null;
  }> {
    const phoneRes = normalizeBdPhone(input.recipientPhone);
    if (!phoneRes.isValid || !phoneRes.normalized) {
      throw new AppError(
        400,
        'INVALID_BD_PHONE',
        'Recipient phone must be a valid Bangladeshi number (013–019, 11 digits)',
      );
    }

    const sinceDate = new Date(Date.now() - shop.dupWindowHours * 60 * 60 * 1000);
    const recentDup = await this.repository.findRecentOrderByPhone(
      tenantId,
      shop.id,
      phoneRes.normalized,
      sinceDate,
    );

    const inferredLocation = normalizeDistrictAndZone(
      `${input.district ?? ''} ${input.recipientAddress}`,
    );
    const resolvedDistrict = input.district?.trim() || inferredLocation.district;
    const subtotalBdt = input.items.reduce(
      (sum, item) => sum + item.qty * item.unitPriceBdt,
      0,
    );
    const defaultDelivery =
      input.deliveryZone === 'dhaka' ? shop.dhakaFeeBdt : shop.outsideFeeBdt;
    const deliveryChargeBdt = input.deliveryChargeBdt ?? defaultDelivery;
    const codAmountBdt = calculateCodAmountBdt({
      subtotalBdt,
      deliveryChargeBdt,
      advancePaidBdt: input.advancePaidBdt,
    });

    const computedCogs =
      input.cogsBdt > 0
        ? input.cogsBdt
        : input.items.reduce((sum, item) => sum + item.qty * (item.cogsBdt ?? 0), 0);

    const customer = await this.repository.upsertCustomerForOrder({
      tenantId,
      shopId: shop.id,
      phoneNormalized: phoneRes.normalized,
      name: input.recipientName.trim(),
      email: input.recipientEmail ?? null,
      district: resolvedDistrict,
      address: input.recipientAddress.trim(),
    });

    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randTag = crypto.randomBytes(3).toString('hex').toUpperCase();
    const invoiceCode = `FC-${dateTag}-${randTag}`;

    const order = await this.repository.createOrder({
      tenantId,
      shopId: shop.id,
      sourceSubmissionId: input.sourceSubmissionId ?? null,
      conversationId: input.conversationId ?? null,
      aiExtractionId: input.aiExtractionId ?? null,
      invoiceCode,
      customerId: customer.id,
      placedVia: input.placedVia,
      createdByUserId: actorUserId,
      rawMessage: input.rawMessage ?? null,
      recipientName: input.recipientName.trim(),
      recipientPhone: phoneRes.normalized,
      recipientEmail: input.recipientEmail ?? null,
      district: resolvedDistrict,
      recipientAddress: input.recipientAddress.trim(),
      deliveryZone: input.deliveryZone,
      itemsJson: input.items,
      subtotalBdt,
      deliveryChargeBdt,
      advancePaidBdt: input.advancePaidBdt,
      advanceTrxId: input.advanceTrxId ?? null,
      advanceVerified: input.advanceVerified,
      codAmountBdt,
      cogsBdt: computedCogs,
      aiConfidence: input.aiConfidence ?? null,
      fraudScoreSnapshot: input.fraudScoreSnapshot ?? null,
      riskLevelSnapshot: input.riskLevelSnapshot ?? null,
      riskReasonsJson: input.riskReasonsJson ?? null,
      status: input.status ?? 'draft',
    });

    return {
      order,
      duplicateWarning: recentDup
        ? {
            isDuplicate: true,
            recentOrderId: recentDup.id,
            recentInvoiceCode: recentDup.invoiceCode,
            createdAt: recentDup.createdAt,
          }
        : null,
    };
  }

  async listOrders(
    tenantId: string,
    shopId: string,
    filter: { status?: string; q?: string },
  ): Promise<FcOrderRecord[]> {
    return this.repository.listOrders(tenantId, shopId, filter);
  }

  async getOrder(tenantId: string, shopId: string, orderId: string): Promise<FcOrderRecord> {
    const order = await this.repository.findOrderById(tenantId, shopId, orderId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }
    return order;
  }

  async updateOrderAdvance(
    tenantId: string,
    shopId: string,
    orderId: string,
    actorUserId: string,
    input: UpdateOrderAdvanceInput,
  ): Promise<FcOrderRecord> {
    const existing = await this.repository.findOrderById(tenantId, shopId, orderId);
    if (!existing) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    const codAmountBdt = calculateCodAmountBdt({
      subtotalBdt: existing.subtotalBdt,
      deliveryChargeBdt: existing.deliveryChargeBdt,
      advancePaidBdt: input.advancePaidBdt,
    });

    const updated = await this.repository.updateOrderAdvance({
      tenantId,
      shopId,
      orderId,
      actorUserId,
      advancePaidBdt: input.advancePaidBdt,
      advanceTrxId: input.advanceTrxId.trim(),
      advanceVerified: input.advanceVerified,
      codAmountBdt,
    });

    if (!updated) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }
    return updated;
  }

  async evaluatePhoneRisk(
    tenantId: string,
    shopId: string,
    rawPhone: string,
  ): Promise<RiskEvaluationResult> {
    return this.riskEngine.evaluatePhone(tenantId, shopId, rawPhone);
  }

  async bookOrderToSteadfast(
    tenantId: string,
    context: RequestFcShopContext,
    orderId: string,
    actorUserId: string | null,
    input: BookOrderInput,
  ): Promise<{ order: FcOrderRecord; risk: RiskEvaluationResult }> {
    const order = await this.repository.findOrderById(tenantId, context.shop.id, orderId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }
    if (order.consignmentId || order.status === 'booked' || order.status === 'delivered') {
      throw new AppError(409, 'ORDER_ALREADY_BOOKED', 'Order has already been booked with courier');
    }

    const account = await this.repository.findCourierAccount(
      tenantId,
      context.shop.id,
      STEADFAST_PROVIDER,
    );
    if (!account) {
      throw new AppError(
        400,
        'COURIER_NOT_CONFIGURED',
        'Configure Steadfast API credentials before booking orders',
      );
    }
    if (!account.isValid || account.authErrorCount >= 3) {
      throw new AppError(
        423,
        'COURIER_AUTH_LOCKED',
        'Steadfast API credentials locked after 3 authentication failures; update keys in Settings',
      );
    }

    const risk = await this.riskEngine.evaluatePhone(tenantId, context.shop.id, order.recipientPhone);

    if (risk.riskLevel === 'red' && !order.advanceVerified) {
      const hasOwnerOverride =
        context.fcRole === 'owner' && Boolean(input.riskOverrideNote?.trim());
      if (!hasOwnerOverride) {
        throw new AppError(
          422,
          'RISK_GATE_ADVANCE_REQUIRED',
          'High-risk order blocked: verify advance payment TrxID or provide an Owner override note',
        );
      }
    }

    const masterKey = resolveFcVaultKey(this.env);
    const creds = {
      apiKey: decryptSecret(account.apiKeyEnc, masterKey),
      secretKey: decryptSecret(account.secretKeyEnc, masterKey),
    };

    const noteSummary = order.itemsJson.map((i) => `${i.name} x${i.qty}`).join(', ');
    try {
      const booking = await this.steadfastClient.createOrder(
        {
          invoice: order.invoiceCode,
          recipientName: order.recipientName,
          recipientPhone: order.recipientPhone,
          recipientAddress: order.recipientAddress,
          codAmount: order.codAmountBdt,
          note: noteSummary,
        },
        creds,
      );

      if (account.authErrorCount > 0) {
        await this.repository.resetCourierAuthErrors(tenantId, account.id);
      }

      const bookedOrder = await this.repository.markOrderBooked({
        tenantId,
        shopId: context.shop.id,
        orderId: order.id,
        actorUserId,
        consignmentId: booking.consignmentId,
        trackingCode: booking.trackingCode,
        courierStatus: booking.status,
        fraudScoreSnapshot: risk.score,
        riskLevelSnapshot: risk.riskLevel,
        riskReasonsJson: risk.reasons,
        riskOverrideNote: input.riskOverrideNote?.trim() ?? null,
      });

      if (!bookedOrder) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
      }

      return { order: bookedOrder, risk };
    } catch (err) {
      if (err instanceof SteadfastHttpError && err.statusCode === 401) {
        await this.repository.recordCourierAuthError(tenantId, account.id, 3);
        throw new AppError(
          401,
          'COURIER_AUTH_FAILED',
          'Steadfast rejected merchant API credentials',
        );
      }
      if (err instanceof SteadfastHttpError) {
        throw new AppError(502, err.code, err.message);
      }
      throw err;
    }
  }

  async syncOrderStatusFromSteadfast(
    tenantId: string,
    shopId: string,
    orderId: string,
  ): Promise<FcOrderRecord> {
    const order = await this.repository.findOrderById(tenantId, shopId, orderId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }
    const account = await this.repository.findCourierAccount(tenantId, shopId, STEADFAST_PROVIDER);
    if (!account) {
      throw new AppError(
        400,
        'COURIER_NOT_CONFIGURED',
        'Configure Steadfast API credentials before syncing order status',
      );
    }

    const masterKey = resolveFcVaultKey(this.env);
    const creds = {
      apiKey: decryptSecret(account.apiKeyEnc, masterKey),
      secretKey: decryptSecret(account.secretKeyEnc, masterKey),
    };

    try {
      const remote = await this.steadfastClient.getStatusByInvoice(order.invoiceCode, creds);
      if (account.authErrorCount > 0) {
        await this.repository.resetCourierAuthErrors(tenantId, account.id);
      }
      if (!remote) {
        return order;
      }
      const normalizedStatus = remote.status.trim().toLowerCase();
      const mappedStatus = STEADFAST_STATUS_MAP.get(normalizedStatus) ?? null;

      if (!this.repository.syncOrderCourierStatus) {
        return order;
      }
      const updated = await this.repository.syncOrderCourierStatus({
        tenantId,
        shopId,
        orderId: order.id,
        consignmentId: remote.consignmentId || null,
        trackingCode: remote.trackingCode || null,
        courierStatus: normalizedStatus,
        mappedStatus,
      });
      return updated ?? order;
    } catch (err) {
      if (err instanceof SteadfastHttpError && err.statusCode === 401) {
        await this.repository.recordCourierAuthError(tenantId, account.id, 3);
        throw new AppError(
          401,
          'COURIER_AUTH_FAILED',
          'Steadfast rejected merchant API credentials',
        );
      }
      if (err instanceof SteadfastHttpError) {
        throw new AppError(502, err.code, err.message);
      }
      throw err;
    }
  }

  async processSteadfastWebhook(params: {
    shopId: string;
    authorizationHeader: string | undefined;
    payload: Record<string, unknown>;
  }): Promise<{ ok: true; duplicate: boolean; updatedOrderId: string | null }> {
    const rawHeader = params.authorizationHeader?.trim() ?? '';
    const bearerToken = rawHeader.toLowerCase().startsWith('bearer ')
      ? rawHeader.slice(7).trim()
      : '';
    if (!bearerToken) {
      throw new AppError(401, 'WEBHOOK_UNAUTHORIZED', 'Missing webhook Bearer token');
    }

    const account = await this.repository.findCourierAccountByShopForWebhook(
      params.shopId,
      STEADFAST_PROVIDER,
    );
    if (!account || !account.webhookTokenHash) {
      throw new AppError(401, 'WEBHOOK_UNAUTHORIZED', 'Invalid webhook configuration');
    }

    if (!verifyWebhookToken(bearerToken, account.webhookTokenHash)) {
      throw new AppError(401, 'WEBHOOK_UNAUTHORIZED', 'Invalid webhook Bearer token');
    }

    const rawStatus =
      typeof params.payload['status'] === 'string'
        ? params.payload['status']
        : typeof params.payload['delivery_status'] === 'string'
          ? params.payload['delivery_status']
          : 'unknown';
    const normalizedCourierStatus = rawStatus.trim().toLowerCase();
    const mappedStatus = STEADFAST_STATUS_MAP.get(normalizedCourierStatus) ?? null;

    const consignmentId =
      params.payload['consignment_id'] !== undefined && params.payload['consignment_id'] !== null
        ? String(params.payload['consignment_id'])
        : null;
    const invoiceCode =
      typeof params.payload['invoice'] === 'string' ? params.payload['invoice'].trim() : null;

    const canonicalKey = consignmentId
      ? `${params.shopId}:${consignmentId}:${normalizedCourierStatus}`
      : `${params.shopId}:${crypto
          .createHash('sha256')
          .update(JSON.stringify(params.payload))
          .digest('hex')}`;

    const toIntOrNull = (val: unknown): number | null => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
    };

    const result = await this.repository.recordAndApplyWebhookEvent({
      tenantId: account.tenantId,
      shopId: params.shopId,
      dedupeKey: canonicalKey,
      payload: params.payload,
      consignmentId,
      invoiceCode,
      mappedStatus,
      courierStatus: normalizedCourierStatus,
      courierFeeBdt: toIntOrNull(params.payload['delivery_charge']),
      returnFeeBdt: toIntOrNull(params.payload['return_charge']),
      codFeeBdt: toIntOrNull(params.payload['cod_charge']),
    });

    return { ok: true, ...result };
  }

  async getFinanceSummary(tenantId: string, shopId: string): Promise<FcFinanceSummary> {
    const [orders, payouts] = await Promise.all([
      this.repository.listOrders(tenantId, shopId, { limit: 1000 }),
      this.repository.listPayouts(tenantId, shopId),
    ]);
    return summarizeCodFinance(orders, payouts);
  }

  async listPayouts(tenantId: string, shopId: string): Promise<FcPayoutRecord[]> {
    return this.repository.listPayouts(tenantId, shopId);
  }

  async syncPayoutsFromSteadfast(tenantId: string, shopId: string): Promise<FcPayoutRecord[]> {
    const account = await this.repository.findCourierAccount(tenantId, shopId, STEADFAST_PROVIDER);
    if (!account) {
      throw new AppError(
        400,
        'COURIER_NOT_CONFIGURED',
        'Configure Steadfast credentials before syncing payouts',
      );
    }

    const masterKey = resolveFcVaultKey(this.env);
    const creds = {
      apiKey: decryptSecret(account.apiKeyEnc, masterKey),
      secretKey: decryptSecret(account.secretKeyEnc, masterKey),
    };

    try {
      const remotePayments = await this.steadfastClient.listPayments(creds);
      const saved: FcPayoutRecord[] = [];
      for (const p of remotePayments) {
        const expectedBdt = Math.round(
          Number(p.rawPayload['expected_amount'] ?? p.amountBdt) || p.amountBdt,
        );
        const discrepancyBdt = p.amountBdt - expectedBdt;
        const row = await this.repository.upsertPayout({
          tenantId,
          shopId,
          provider: STEADFAST_PROVIDER,
          externalPaymentId: p.externalPaymentId,
          payoutDate: p.payoutDate,
          expectedBdt,
          receivedBdt: p.amountBdt,
          discrepancyBdt,
          status: discrepancyBdt === 0 ? 'matched' : 'discrepancy',
          rawPayload: p.rawPayload,
        });
        saved.push(row);
      }
      return saved;
    } catch (err) {
      if (err instanceof SteadfastHttpError && err.statusCode === 401) {
        await this.repository.recordCourierAuthError(tenantId, account.id, 3);
      }
      throw new AppError(502, 'COURIER_SYNC_FAILED', 'Failed to sync payouts from Steadfast');
    }
  }

  async exportLedgerCsv(tenantId: string, shopId: string): Promise<string> {
    const orders = await this.repository.listOrders(tenantId, shopId, { limit: 2000 });
    return buildOrdersCsv(orders);
  }

  async getTeamStats(tenantId: string, shopId: string): Promise<FcModeratorStatsItem[]> {
    const [orders, members] = await Promise.all([
      this.repository.listOrders(tenantId, shopId, { limit: 2000 }),
      this.repository.listShopMembers(tenantId, shopId),
    ]);
    return computeModeratorStats(orders, members);
  }

  async requestSubscription(
    tenantId: string,
    shopId: string,
    actorUserId: string,
    input: SubscriptionRequestInput,
  ): Promise<FcSubscriptionRecord> {
    return this.repository.createSubscriptionRequest({
      tenantId,
      shopId,
      actorUserId,
      plan: input.plan,
      amountBdt: input.amountBdt,
      method: input.method,
      trxId: input.trxId.trim(),
    });
  }

  async listShopSubscriptions(tenantId: string, shopId: string): Promise<FcSubscriptionRecord[]> {
    return this.repository.listSubscriptionsByShop(tenantId, shopId);
  }

  async listAllSubscriptionsForAdmin(): Promise<FcSubscriptionRecord[]> {
    return this.repository.listAllSubscriptionsForAdmin();
  }

  async reviewSubscription(
    subscriptionId: string,
    adminUserId: string,
    input: ReviewSubscriptionInput,
  ): Promise<FcSubscriptionRecord> {
    const updated = await this.repository.reviewSubscriptionForAdmin({
      subscriptionId,
      adminUserId,
      status: input.status,
      periodDays: input.periodDays,
    });
    if (!updated) {
      throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'Subscription request not found');
    }
    return updated;
  }

  async trackParcelPublic(params: {
    invoice: string;
    phoneLast4: string;
  }): Promise<{
    invoiceCode: string;
    status: FcOrderStatus;
    courierStatus: string | null;
    trackingCode: string | null;
    deliveryZone: string;
    updatedAt: Date;
  }> {
    const row = await this.repository.findPublicOrderByInvoice(params.invoice);
    if (!row || !row.recipientPhone.endsWith(params.phoneLast4)) {
      throw new AppError(404, 'PARCEL_NOT_FOUND', 'No matching parcel found for invoice and phone');
    }
    // Never expose customer name, full phone, address, or financial totals publicly
    return {
      invoiceCode: row.invoiceCode,
      status: row.status,
      courierStatus: row.courierStatus,
      trackingCode: row.trackingCode,
      deliveryZone: row.deliveryZone,
      updatedAt: row.updatedAt,
    };
  }
}
