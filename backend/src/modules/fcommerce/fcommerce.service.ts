import crypto from 'node:crypto';
import type { Env } from '../../config/env.js';
import type { UserRole } from '../../db/types.js';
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
import { encryptSecret, hashWebhookToken, resolveFcVaultKey } from './crypto.service.js';
import type { FcEffectiveRole, RequestFcShopContext } from './fc-shop-context.js';
import type {
  FcCourierAccountRecord,
  FcOrderRecord,
  FcShopMemberRecord,
  FcShopRecord,
  FcWebsiteSubmissionItem,
  FcommerceRepository,
} from './fcommerce.repository.js';
import type {
  CreateFcOrderInput,
  CreateFcShopInput,
  UpdateFcShopInput,
  UpdateOrderAdvanceInput,
  UpdateSteadfastSettingsInput,
  UpsertTeamMemberInput,
} from './fcommerce.schema.js';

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

/** Coordinates F-Commerce shop onboarding, encrypted courier credentials, and team roles. */
export class FcommerceService {
  private readonly aiParser: AiOrderParserService;

  constructor(
    private readonly repository: FcommerceRepository,
    private readonly env: Pick<
      Env,
      'NODE_ENV' | 'JWT_SECRET' | 'FC_KEYS_ENCRYPTION_KEY' | 'GEMINI_API_KEY' | 'OPENAI_API_KEY'
    >,
    fetchImpl?: FetchLike,
  ) {
    this.aiParser = new AiOrderParserService(env, fetchImpl);
  }

  async resolveShopContext(params: {
    tenantId: string;
    userId: string;
    cmsRole: UserRole;
  }): Promise<RequestFcShopContext | null> {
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
  ): Promise<{ shop: FcShopRecord; courier: CourierStatusView }> {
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
      invoiceCode,
      customerId: customer.id,
      createdByUserId: actorUserId,
      rawMessage: input.rawMessage ?? null,
      recipientName: input.recipientName.trim(),
      recipientPhone: phoneRes.normalized,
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
}
