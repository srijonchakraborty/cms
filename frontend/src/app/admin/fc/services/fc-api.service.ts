import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { ApiResponse } from '../../../core/models/cms.models';
import type {
  CreateFcOrderPayload,
  CreateFcShopPayload,
  FcBookOrderResponse,
  FcCourierStatus,
  FcCreateOrderResponse,
  FcOrder,
  FcRiskEvaluation,
  FcShop,
  FcShopMember,
  FcShopOverview,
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
}
