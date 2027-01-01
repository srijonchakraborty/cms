export type FcShopPlan = 'trial' | 'starter' | 'growth';
export type FcOrderMode = 'assisted' | 'auto_green';
export type FcOrderPlacedVia = 'manual' | 'ai_assisted' | 'ai_auto';
export type FcEffectiveRole = 'owner' | 'moderator' | 'viewer';
export type FcMemberRole = 'owner' | 'moderator';
export type FcChannelPlatform = 'messenger' | 'instagram';
export type FcConversationStatus = 'open' | 'order_ready' | 'ordered' | 'resolved';
export type FcBuyerIntent =
  | 'inquiry'
  | 'providing_info'
  | 'confirming_order'
  | 'cancelling'
  | 'other';

export interface FcShop {
  id: string;
  tenantId: string;
  siteId: string | null;
  ownerCmsUserId: string;
  name: string;
  dhakaFeeBdt: number;
  outsideFeeBdt: number;
  dupWindowHours: number;
  orderMode?: FcOrderMode;
  autoFraudCheck?: boolean;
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
  orderMode?: FcOrderMode;
  autoFraudCheck?: boolean;
}

export interface UpdateFcShopPayload {
  name?: string;
  siteId?: string | null;
  dhakaFeeBdt?: number;
  outsideFeeBdt?: number;
  dupWindowHours?: number;
  orderMode?: FcOrderMode;
  autoFraudCheck?: boolean;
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
  productId?: string;
  name: string;
  variant?: string;
  qty: number;
  unitPriceBdt: number;
  cogsBdt?: number;
}

export interface ParsedOrderSuggestion {
  recipientName: string;
  recipientPhone: string;
  phoneValid: boolean;
  recipientEmail?: string | null;
  district: string | null;
  recipientAddress: string;
  deliveryZone: FcDeliveryZone;
  deliveryChargeBdt: number;
  items: FcOrderItem[];
  subtotalBdt: number;
  advancePaidBdt: number;
  codAmountBdt: number;
  note?: string | null;
  buyerIntent?: FcBuyerIntent;
  isOrderData?: boolean;
  confidence?: number;
  missingFields: string[];
  parserSource: 'gemini' | 'openai' | 'heuristic';
  modelUsed?: string;
  matchedFromCatalog?: boolean;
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
  conversationId?: string | null;
  aiExtractionId?: string | null;
  invoiceCode: string;
  customerId: string;
  placedVia?: FcOrderPlacedVia;
  recipientName: string;
  recipientPhone: string;
  recipientEmail?: string | null;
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
  aiConfidence?: number | null;
  fraudScoreSnapshot?: number | null;
  riskLevelSnapshot: FcRiskLevel | null;
  riskReasonsJson?: string[] | null;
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
  returnedAt?: string | null;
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
  recipientEmail?: string | null;
  conversationId?: string | null;
  aiExtractionId?: string | null;
  placedVia?: FcOrderPlacedVia;
  aiConfidence?: number | null;
  fraudScoreSnapshot?: number | null;
  riskLevelSnapshot?: FcRiskLevel | null;
  riskReasonsJson?: string[] | null;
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
  reasons?: string[];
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

export interface FcChannelConnection {
  id: string;
  tenantId: string;
  shopId: string;
  platform: FcChannelPlatform;
  pageId: string;
  pageName: string;
  igAccountId: string | null;
  igUsername: string | null;
  webhookSubscribed: boolean;
  tokenStatus: string;
  lastWebhookAt: string | null;
  lastError: string | null;
  connectedAt: string;
  updatedAt: string;
}

export interface FcMetaWebhookInfo {
  webhookPath: string;
  dataDeletionPath: string;
  hasAppId: boolean;
  hasAppSecret: boolean;
  hasVerifyToken: boolean;
  signatureHeader: string;
  subscribedFields: string[];
}

export interface ConnectManualChannelPayload {
  platform: FcChannelPlatform;
  pageId: string;
  pageName?: string;
  pageToken: string;
  igAccountId?: string | null;
  igUsername?: string | null;
  subscribeWebhook?: boolean;
  verifyWithMeta?: boolean;
}

export interface FcConversation {
  id: string;
  tenantId: string;
  shopId: string;
  channelId: string;
  platform: FcChannelPlatform;
  senderPsid: string;
  customerName: string | null;
  lastMessagePreview: string | null;
  lastMessageAt: string;
  lastCustomerMsgAt: string | null;
  windowExpiresAt: string | null;
  unreadCount: number;
  assignedUserId: string | null;
  latestExtractionId: string | null;
  status: FcConversationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FcMessage {
  id: string;
  tenantId: string;
  shopId: string;
  conversationId: string;
  metaMid: string;
  direction: 'inbound' | 'outbound';
  senderType: 'customer' | 'agent' | 'ai' | 'system';
  sentByUserId: string | null;
  messageType: 'text' | 'image' | 'audio' | 'template';
  body: string | null;
  createdAt: string;
}

export interface FcAiExtraction {
  id: string;
  tenantId: string;
  shopId: string;
  conversationId: string | null;
  sourceText: string;
  extractedName: string | null;
  extractedPhone: string | null;
  extractedEmail: string | null;
  extractedDistrict: string | null;
  extractedAddress: string | null;
  extractedItems: FcOrderItem[] | null;
  extractedNote: string | null;
  buyerIntent: FcBuyerIntent | null;
  missingFields: string[] | null;
  aiConfidence: number | null;
  modelUsed: string | null;
  createdAt: string;
}

export interface FcConversationDetail {
  conversation: FcConversation;
  messages: FcMessage[];
  extractions: FcAiExtraction[];
}

export interface FcAiExtractionResponse {
  extraction: FcAiExtraction;
  suggestion: ParsedOrderSuggestion;
  risk: FcRiskEvaluation | null;
  autoOrder: FcOrder | null;
}

export interface FcQuickReply {
  id: string;
  tenantId: string;
  shopId: string;
  shortcut: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface FcProduct {
  id: string;
  tenantId: string;
  shopId: string;
  sku: string | null;
  name: string;
  variant: string | null;
  unitPriceBdt: number;
  cogsBdt: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFcProductPayload {
  sku?: string | null;
  name: string;
  variant?: string | null;
  unitPriceBdt: number;
  cogsBdt?: number;
  isActive?: boolean;
}
