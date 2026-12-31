import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { ApiResponse } from '../../../core/models/cms.models';
import type {
  CreateFcShopPayload,
  FcCourierStatus,
  FcShop,
  FcShopMember,
  FcShopOverview,
  UpdateFcShopPayload,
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
}
