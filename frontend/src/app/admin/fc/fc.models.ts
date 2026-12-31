export type FcShopPlan = 'trial' | 'starter' | 'growth';
export type FcEffectiveRole = 'owner' | 'moderator' | 'viewer';
export type FcMemberRole = 'owner' | 'moderator';

export interface FcShop {
  id: string;
  tenantId: string;
  siteId: string | null;
  ownerCmsUserId: string;
  name: string;
  dhakaFeeBdt: number;
  outsideFeeBdt: number;
  dupWindowHours: number;
  plan: FcShopPlan;
  trialEndsAt: string;
  subscriptionEnds: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FcCourierStatus {
  provider: string;
  isConfigured: boolean;
  isValid: boolean;
  hasWebhookToken: boolean;
  authErrorCount: number;
  lastAuthErrorAt: string | null;
  updatedAt: string | null;
}

export interface FcShopOverview {
  shop: FcShop;
  role: FcEffectiveRole;
  courier: FcCourierStatus;
}

export interface FcShopMember {
  id: string;
  tenantId: string;
  shopId: string;
  cmsUserId: string;
  displayName: string;
  role: FcMemberRole;
  isActive: boolean;
  createdAt: string;
}

export interface CreateFcShopPayload {
  name: string;
  siteId?: string | null;
  dhakaFeeBdt: number;
  outsideFeeBdt: number;
  dupWindowHours?: number;
}

export interface UpdateFcShopPayload {
  name?: string;
  siteId?: string | null;
  dhakaFeeBdt?: number;
  outsideFeeBdt?: number;
  dupWindowHours?: number;
}

export interface UpdateSteadfastPayload {
  apiKey: string;
  secretKey: string;
}

export interface WebhookTokenResponse {
  webhookPath: string;
  bearerToken: string;
  courier: FcCourierStatus;
}

export interface UpsertFcTeamMemberPayload {
  cmsUserId: string;
  displayName?: string;
  role: FcMemberRole;
  isActive: boolean;
}

export type FcDeliveryZone = 'dhaka' | 'outside';
export type FcRiskLevel = 'green' | 'yellow' | 'red' | 'unknown';
export type FcOrderStatus =
  | 'draft'
  | 'hold_advance'
  | 'ready_to_book'
  | 'booked'
  | 'in_transit'
  | 'delivered'
  | 'partial_delivered'
  | 'returned'
  | 'cancelled';

export interface FcOrderItem {
  name: string;
  qty: number;
  unitPriceBdt: number;
  cogsBdt?: number;
}

export interface ParsedOrderSuggestion {
  recipientName: string;
  recipientPhone: string;
  phoneValid: boolean;
  district: string | null;
  recipientAddress: string;
  deliveryZone: FcDeliveryZone;
  deliveryChargeBdt: number;
  items: FcOrderItem[];
  subtotalBdt: number;
  advancePaidBdt: number;
  codAmountBdt: number;
  missingFields: string[];
  parserSource: 'gemini' | 'openai' | 'heuristic';
}

export interface FcWebsiteOrder {
  id: string;
  siteId: string;
  formKey: string;
  data: Record<string, unknown>;
  createdAt: string;
  alreadyImportedOrderId: string | null;
}

export interface FcOrder {
  id: string;
  tenantId: string;
  shopId: string;
  sourceSubmissionId: string | null;
  invoiceCode: string;
  customerId: string;
  recipientName: string;
  recipientPhone: string;
  district: string | null;
  recipientAddress: string;
  deliveryZone: FcDeliveryZone;
  itemsJson: FcOrderItem[];
  subtotalBdt: number;
  deliveryChargeBdt: number;
  advancePaidBdt: number;
  advanceTrxId: string | null;
  advanceVerified: boolean;
  codAmountBdt: number;
  cogsBdt: number;
  riskLevelSnapshot: FcRiskLevel | null;
  riskOverrideNote: string | null;
  status: FcOrderStatus;
  consignmentId: string | null;
  trackingCode: string | null;
  courierStatus: string | null;
  courierFeeBdt: number;
  returnFeeBdt: number;
  codFeeBdt: number;
  bookedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FcDuplicateWarning {
  isDuplicate: boolean;
  recentOrderId: string;
  recentInvoiceCode: string;
  createdAt: string;
}

export interface FcCreateOrderResponse {
  order: FcOrder;
  duplicateWarning: FcDuplicateWarning | null;
}

export interface CreateFcOrderPayload {
  recipientName: string;
  recipientPhone: string;
  district?: string | null;
  recipientAddress: string;
  deliveryZone: FcDeliveryZone;
  items: FcOrderItem[];
  deliveryChargeBdt?: number;
  advancePaidBdt?: number;
  advanceTrxId?: string | null;
  advanceVerified?: boolean;
  cogsBdt?: number;
  rawMessage?: string | null;
  sourceSubmissionId?: string | null;
}

export interface UpdateOrderAdvancePayload {
  advancePaidBdt: number;
  advanceTrxId: string;
  advanceVerified: boolean;
}

export interface FcRiskEvaluation {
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
  message: string;
}

export interface FcBookOrderResponse {
  order: FcOrder;
  risk: FcRiskEvaluation;
}

export interface FcFinanceSummary {
  totalOrders: number;
  deliveredOrders: number;
  returnedOrders: number;
  inTransitOrBookedOrders: number;
  grossDeliveredSalesBdt: number;
  pendingCodBdt: number;
  courierFeesBdt: number;
  twoWayReturnLossBdt: number;
  cogsTotalBdt: number;
  estimatedNetProfitBdt: number;
  totalExpectedPayoutBdt: number;
  totalReceivedPayoutBdt: number;
  totalDiscrepancyBdt: number;
  discrepancyCount: number;
}

export interface FcPayout {
  id: string;
  provider: string;
  externalPaymentId: string;
  payoutDate: string | null;
  expectedBdt: number;
  receivedBdt: number;
  discrepancyBdt: number;
  status: string;
  syncedAt: string;
}

export interface FcModeratorStats {
  userId: string;
  displayName: string;
  totalOrders: number;
  deliveredOrders: number;
  returnedOrders: number;
  deliveryRatePct: number;
  returnRatePct: number;
  redOverridesCount: number;
}

export type FcSubscriptionStatus = 'pending' | 'active' | 'rejected';

export interface FcSubscription {
  id: string;
  tenantId: string;
  shopId: string;
  plan: FcShopPlan;
  amountBdt: number;
  method: 'bkash' | 'nagad';
  trxId: string;
  status: FcSubscriptionStatus;
  reviewedByUserId: string | null;
  periodEnd: string | null;
  createdAt: string;
}
