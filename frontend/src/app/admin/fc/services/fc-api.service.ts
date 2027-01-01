import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { ApiResponse } from '../../../core/models/cms.models';
import type {
  ConnectManualChannelPayload,
  CreateFcOrderPayload,
  CreateFcProductPayload,
  CreateFcShopPayload,
  FcAiExtraction,
  FcAiExtractionResponse,
  FcBookOrderResponse,
  FcChannelConnection,
  FcChannelPlatform,
  FcConversation,
  FcConversationDetail,
  FcConversationStatus,
  FcCourierStatus,
  FcCreateOrderResponse,
  FcFinanceSummary,
  FcMessage,
  FcMetaWebhookInfo,
  FcModeratorStats,
  FcOrder,
  FcPayout,
  FcProduct,
  FcQuickReply,
  FcRiskEvaluation,
  FcShop,
  FcShopMember,
  FcShopOverview,
  FcSubscription,
  FcWebsiteOrder,
  ParsedOrderSuggestion,
  UpdateFcShopPayload,
  UpdateOrderAdvancePayload,
  UpdateSteadfastPayload,
  UpsertFcTeamMemberPayload,
  WebhookTokenResponse,
} from '../fc.models';

/** Injectable HTTP client for all F-Commerce control panel API calls. */
@Injectable({ providedIn: 'root' })
export class FcApiService {
  private readonly http = inject(HttpClient);
  private readonly fcBaseUrl = `${environment.apiBaseUrl}/fc`;

  getMyShop(): Observable<FcShopOverview> {
    return this.http
      .get<ApiResponse<FcShopOverview>>(`${this.fcBaseUrl}/shops/me`)
      .pipe(map((r) => r.data));
  }

  createShop(payload: CreateFcShopPayload): Observable<{ shop: FcShop; courier: FcCourierStatus }> {
    return this.http
      .post<ApiResponse<{ shop: FcShop; courier: FcCourierStatus }>>(
        `${this.fcBaseUrl}/shops`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  updateShop(payload: UpdateFcShopPayload): Observable<FcShop> {
    return this.http
      .patch<ApiResponse<FcShop>>(`${this.fcBaseUrl}/shops/me`, payload)
      .pipe(map((r) => r.data));
  }

  saveSteadfastCredentials(payload: UpdateSteadfastPayload): Observable<FcCourierStatus> {
    return this.http
      .put<ApiResponse<FcCourierStatus>>(`${this.fcBaseUrl}/settings/steadfast`, payload)
      .pipe(map((r) => r.data));
  }

  generateWebhookToken(): Observable<WebhookTokenResponse> {
    return this.http
      .post<ApiResponse<WebhookTokenResponse>>(`${this.fcBaseUrl}/settings/webhook-token`, {})
      .pipe(map((r) => r.data));
  }

  listTeamMembers(): Observable<FcShopMember[]> {
    return this.http
      .get<ApiResponse<FcShopMember[]>>(`${this.fcBaseUrl}/team/members`)
      .pipe(map((r) => r.data));
  }

  upsertTeamMember(payload: UpsertFcTeamMemberPayload): Observable<FcShopMember> {
    return this.http
      .post<ApiResponse<FcShopMember>>(`${this.fcBaseUrl}/team/members`, payload)
      .pipe(map((r) => r.data));
  }

  parseOrderText(rawText: string): Observable<ParsedOrderSuggestion> {
    return this.http
      .post<ApiResponse<ParsedOrderSuggestion>>(`${this.fcBaseUrl}/orders/parse`, { rawText })
      .pipe(map((r) => r.data));
  }

  listWebsiteOrders(): Observable<FcWebsiteOrder[]> {
    return this.http
      .get<ApiResponse<FcWebsiteOrder[]>>(`${this.fcBaseUrl}/website-orders`)
      .pipe(map((r) => r.data));
  }

  createOrder(payload: CreateFcOrderPayload): Observable<FcCreateOrderResponse> {
    return this.http
      .post<ApiResponse<FcCreateOrderResponse>>(`${this.fcBaseUrl}/orders`, payload)
      .pipe(map((r) => r.data));
  }

  listOrders(filter?: { status?: string; q?: string }): Observable<FcOrder[]> {
    let params = new HttpParams();
    if (filter?.status && filter.status !== 'all') {
      params = params.set('status', filter.status);
    }
    if (filter?.q?.trim()) {
      params = params.set('q', filter.q.trim());
    }
    return this.http
      .get<ApiResponse<FcOrder[]>>(`${this.fcBaseUrl}/orders`, { params })
      .pipe(map((r) => r.data));
  }

  getOrder(orderId: string): Observable<FcOrder> {
    return this.http
      .get<ApiResponse<FcOrder>>(`${this.fcBaseUrl}/orders/${orderId}`)
      .pipe(map((r) => r.data));
  }

  updateOrderAdvance(orderId: string, payload: UpdateOrderAdvancePayload): Observable<FcOrder> {
    return this.http
      .patch<ApiResponse<FcOrder>>(`${this.fcBaseUrl}/orders/${orderId}/advance`, payload)
      .pipe(map((r) => r.data));
  }

  evaluateRisk(phone: string): Observable<FcRiskEvaluation> {
    return this.http
      .get<ApiResponse<FcRiskEvaluation>>(
        `${this.fcBaseUrl}/risk/${encodeURIComponent(phone.trim())}`,
      )
      .pipe(map((r) => r.data));
  }

  bookOrder(orderId: string, riskOverrideNote?: string): Observable<FcBookOrderResponse> {
    return this.http
      .post<ApiResponse<FcBookOrderResponse>>(
        `${this.fcBaseUrl}/orders/${orderId}/book`,
        riskOverrideNote ? { riskOverrideNote } : {},
      )
      .pipe(map((r) => r.data));
  }

  syncOrderStatus(orderId: string): Observable<FcOrder> {
    return this.http
      .post<ApiResponse<FcOrder>>(`${this.fcBaseUrl}/orders/${orderId}/sync-status`, {})
      .pipe(map((r) => r.data));
  }

  // --- Stage 1: Meta Channels ---

  getMetaWebhookInfo(): Observable<FcMetaWebhookInfo> {
    return this.http
      .get<ApiResponse<FcMetaWebhookInfo>>(`${this.fcBaseUrl}/channels/webhook-info`)
      .pipe(map((r) => r.data));
  }

  listChannels(): Observable<FcChannelConnection[]> {
    return this.http
      .get<ApiResponse<FcChannelConnection[]>>(`${this.fcBaseUrl}/channels`)
      .pipe(map((r) => r.data));
  }

  getMetaOauthUrl(): Observable<{ url: string; state: string }> {
    return this.http
      .get<ApiResponse<{ url: string; state: string }>>(`${this.fcBaseUrl}/channels/meta/oauth-url`)
      .pipe(map((r) => r.data));
  }

  completeMetaOauth(payload: {
    code: string;
    pageId?: string;
    subscribeWebhook?: boolean;
  }): Observable<FcChannelConnection[]> {
    return this.http
      .post<ApiResponse<FcChannelConnection[]>>(`${this.fcBaseUrl}/channels/meta/callback`, payload)
      .pipe(map((r) => r.data));
  }

  connectManualChannel(payload: ConnectManualChannelPayload): Observable<FcChannelConnection> {
    return this.http
      .post<ApiResponse<FcChannelConnection>>(`${this.fcBaseUrl}/channels/manual`, payload)
      .pipe(map((r) => r.data));
  }

  checkChannelHealth(channelId: string): Observable<FcChannelConnection> {
    return this.http
      .post<ApiResponse<FcChannelConnection>>(`${this.fcBaseUrl}/channels/${channelId}/health`, {})
      .pipe(map((r) => r.data));
  }

  syncChannelMessages(channelId: string): Observable<{
    fetchedConversations: number;
    importedMessages: number;
    plannedOrders: number;
  }> {
    return this.http
      .post<
        ApiResponse<{
          fetchedConversations: number;
          importedMessages: number;
          plannedOrders: number;
        }>
      >(`${this.fcBaseUrl}/channels/${channelId}/sync`, {})
      .pipe(map((r) => r.data));
  }

  syncInboxAllChannels(): Observable<{
    channelsSynced: number;
    fetchedConversations: number;
    importedMessages: number;
    plannedOrders: number;
  }> {
    return this.http
      .post<
        ApiResponse<{
          channelsSynced: number;
          fetchedConversations: number;
          importedMessages: number;
          plannedOrders: number;
        }>
      >(`${this.fcBaseUrl}/inbox/sync`, {})
      .pipe(map((r) => r.data));
  }

  // --- Stage 2 & 3: Unified Inbox & AI Extractions ---

  listConversations(filter?: {
    status?: FcConversationStatus;
    platform?: FcChannelPlatform;
    q?: string;
  }): Observable<FcConversation[]> {
    let params = new HttpParams();
    if (filter?.status) params = params.set('status', filter.status);
    if (filter?.platform) params = params.set('platform', filter.platform);
    if (filter?.q?.trim()) params = params.set('q', filter.q.trim());
    return this.http
      .get<ApiResponse<FcConversation[]>>(`${this.fcBaseUrl}/inbox/conversations`, { params })
      .pipe(map((r) => r.data));
  }

  getConversationDetail(conversationId: string): Observable<FcConversationDetail> {
    return this.http
      .get<ApiResponse<FcConversationDetail>>(
        `${this.fcBaseUrl}/inbox/conversations/${conversationId}`,
      )
      .pipe(map((r) => r.data));
  }

  replyConversation(
    conversationId: string,
    payload: { text: string; useHumanAgentTag?: boolean },
  ): Observable<FcMessage> {
    return this.http
      .post<ApiResponse<FcMessage>>(
        `${this.fcBaseUrl}/inbox/conversations/${conversationId}/reply`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  updateConversationStatus(
    conversationId: string,
    payload: { status: FcConversationStatus; assignedUserId?: string | null },
  ): Observable<FcConversation> {
    return this.http
      .patch<ApiResponse<FcConversation>>(
        `${this.fcBaseUrl}/inbox/conversations/${conversationId}/status`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  runAiExtract(payload: {
    conversationId?: string;
    rawText?: string;
  }): Observable<FcAiExtractionResponse> {
    return this.http
      .post<ApiResponse<FcAiExtractionResponse>>(`${this.fcBaseUrl}/ai/extract`, payload)
      .pipe(map((r) => r.data));
  }

  listExtractions(conversationId: string): Observable<FcAiExtraction[]> {
    return this.http
      .get<ApiResponse<FcAiExtraction[]>>(`${this.fcBaseUrl}/ai/extractions/${conversationId}`)
      .pipe(map((r) => r.data));
  }

  // --- Quick Replies & Catalog Products ---

  listQuickReplies(): Observable<FcQuickReply[]> {
    return this.http
      .get<ApiResponse<FcQuickReply[]>>(`${this.fcBaseUrl}/quick-replies`)
      .pipe(map((r) => r.data));
  }

  upsertQuickReply(payload: {
    shortcut: string;
    title: string;
    body: string;
  }): Observable<FcQuickReply> {
    return this.http
      .post<ApiResponse<FcQuickReply>>(`${this.fcBaseUrl}/quick-replies`, payload)
      .pipe(map((r) => r.data));
  }

  deleteQuickReply(id: string): Observable<{ deleted: boolean }> {
    return this.http
      .delete<ApiResponse<{ deleted: boolean }>>(`${this.fcBaseUrl}/quick-replies/${id}`)
      .pipe(map((r) => r.data));
  }

  listProducts(): Observable<FcProduct[]> {
    return this.http
      .get<ApiResponse<FcProduct[]>>(`${this.fcBaseUrl}/products`)
      .pipe(map((r) => r.data));
  }

  createProduct(payload: CreateFcProductPayload): Observable<FcProduct> {
    return this.http
      .post<ApiResponse<FcProduct>>(`${this.fcBaseUrl}/products`, payload)
      .pipe(map((r) => r.data));
  }

  deleteProduct(id: string): Observable<{ deleted: boolean }> {
    return this.http
      .delete<ApiResponse<{ deleted: boolean }>>(`${this.fcBaseUrl}/products/${id}`)
      .pipe(map((r) => r.data));
  }

  getFinanceSummary(): Observable<FcFinanceSummary> {
    return this.http
      .get<ApiResponse<FcFinanceSummary>>(`${this.fcBaseUrl}/finance/summary`)
      .pipe(map((r) => r.data));
  }

  listPayouts(): Observable<FcPayout[]> {
    return this.http
      .get<ApiResponse<FcPayout[]>>(`${this.fcBaseUrl}/finance/payouts`)
      .pipe(map((r) => r.data));
  }

  syncPayouts(): Observable<FcPayout[]> {
    return this.http
      .post<ApiResponse<FcPayout[]>>(`${this.fcBaseUrl}/finance/sync`, {})
      .pipe(map((r) => r.data));
  }

  downloadLedgerCsv(): Observable<Blob> {
    return this.http.get(`${this.fcBaseUrl}/finance/export.csv`, {
      responseType: 'blob',
    });
  }

  getTeamStats(): Observable<FcModeratorStats[]> {
    return this.http
      .get<ApiResponse<FcModeratorStats[]>>(`${this.fcBaseUrl}/team/stats`)
      .pipe(map((r) => r.data));
  }

  requestSubscription(payload: {
    plan: 'starter' | 'growth';
    amountBdt: number;
    method: 'bkash' | 'nagad';
    trxId: string;
  }): Observable<FcSubscription> {
    return this.http
      .post<ApiResponse<FcSubscription>>(`${this.fcBaseUrl}/subscriptions/request`, payload)
      .pipe(map((r) => r.data));
  }

  listMySubscriptions(): Observable<FcSubscription[]> {
    return this.http
      .get<ApiResponse<FcSubscription[]>>(`${this.fcBaseUrl}/subscriptions`)
      .pipe(map((r) => r.data));
  }

  listAllSubscriptionsAdmin(): Observable<FcSubscription[]> {
    return this.http
      .get<ApiResponse<FcSubscription[]>>(`${this.fcBaseUrl}/subscriptions/admin/all`)
      .pipe(map((r) => r.data));
  }

  reviewSubscription(
    subscriptionId: string,
    payload: { status: 'active' | 'rejected'; periodDays: number },
  ): Observable<FcSubscription> {
    return this.http
      .patch<ApiResponse<FcSubscription>>(
        `${this.fcBaseUrl}/subscriptions/${subscriptionId}/review`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  trackPublicParcel(
    invoice: string,
    phoneLast4: string,
  ): Observable<{
    invoiceCode: string;
    status: string;
    courierStatus: string | null;
    trackingCode: string | null;
    deliveryZone: string;
    updatedAt: string;
  }> {
    const params = new HttpParams()
      .set('invoice', invoice.trim())
      .set('phoneLast4', phoneLast4.trim());
    return this.http
      .get<
        ApiResponse<{
          invoiceCode: string;
          status: string;
          courierStatus: string | null;
          trackingCode: string | null;
          deliveryZone: string;
          updatedAt: string;
        }>
      >(`${environment.apiBaseUrl}/public/fc/track`, { params })
      .pipe(map((r) => r.data));
  }
}
