import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type {
  ApiResponse,
  AuditLogItem,
  FormSubmission,
  MediaItem,
  MenuItem,
  Page,
  PageBlock,
  PageRevision,
  PublicPagePayload,
  Site,
  SiteMenu,
  SiteSettings,
  SiteTemplate,
  SiteTheme,
  TenantInfo,
  UserRole,
} from '../models/cms.models';

export interface TenantUserItem {
  id: string;
  tenantId: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  totpEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class CmsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  // Tenants & Export
  getMyTenant(): Observable<TenantInfo> {
    return this.http
      .get<ApiResponse<{ tenant: TenantInfo }>>(`${this.baseUrl}/tenants/me`)
      .pipe(map((r) => r.data.tenant));
  }

  exportTenantData(): Observable<Record<string, unknown>> {
    return this.http
      .get<ApiResponse<Record<string, unknown>>>(`${this.baseUrl}/tenants/me/export`)
      .pipe(map((r) => r.data));
  }

  // Templates
  listTemplates(): Observable<SiteTemplate[]> {
    return this.http
      .get<ApiResponse<{ templates: SiteTemplate[] }>>(`${this.baseUrl}/templates`)
      .pipe(map((r) => r.data.templates));
  }

  createSiteFromTemplate(payload: {
    templateId: string;
    title: string;
    slug: string;
  }): Observable<{ site: Site; createdPagesCount: number }> {
    return this.http
      .post<ApiResponse<{ site: Site; createdPagesCount: number }>>(
        `${this.baseUrl}/sites/from-template`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  // Sites
  listSites(page = 1, limit = 50): Observable<{ items: Site[]; total: number }> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http
      .get<ApiResponse<{ items: Site[]; total: number }>>(`${this.baseUrl}/sites`, { params })
      .pipe(map((r) => r.data));
  }

  getSite(siteId: string): Observable<Site> {
    return this.http
      .get<ApiResponse<{ site: Site }>>(`${this.baseUrl}/sites/${siteId}`)
      .pipe(map((r) => r.data.site));
  }

  createSite(payload: { title: string; slug: string }): Observable<Site> {
    return this.http
      .post<ApiResponse<{ site: Site }>>(`${this.baseUrl}/sites`, payload)
      .pipe(map((r) => r.data.site));
  }

  updateSite(
    siteId: string,
    patch: {
      title?: string;
      slug?: string;
      theme?: SiteTheme;
      settings?: SiteSettings;
      isPublished?: boolean;
    },
  ): Observable<Site> {
    return this.http
      .patch<ApiResponse<{ site: Site }>>(`${this.baseUrl}/sites/${siteId}`, patch)
      .pipe(map((r) => r.data.site));
  }

  deleteSite(siteId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/sites/${siteId}`)
      .pipe(map(() => undefined));
  }

  // Pages & Publishing & Revisions
  listPages(siteId: string): Observable<{ items: Page[]; total: number }> {
    return this.http
      .get<ApiResponse<{ items: Page[]; total: number }>>(`${this.baseUrl}/sites/${siteId}/pages`)
      .pipe(map((r) => r.data));
  }

  getPage(pageId: string): Observable<Page> {
    return this.http
      .get<ApiResponse<{ page: Page }>>(`${this.baseUrl}/pages/${pageId}`)
      .pipe(map((r) => r.data.page));
  }

  createPage(
    siteId: string,
    payload: { title: string; slug: string; blocks?: PageBlock[] },
  ): Observable<Page> {
    return this.http
      .post<ApiResponse<{ page: Page }>>(`${this.baseUrl}/sites/${siteId}/pages`, payload)
      .pipe(map((r) => r.data.page));
  }

  updatePage(
    pageId: string,
    patch: {
      title?: string;
      slug?: string;
      seoTitle?: string | null;
      seoDescription?: string | null;
      seoImageUrl?: string | null;
      canonicalUrl?: string | null;
      sortOrder?: number;
      blocks?: PageBlock[];
    },
  ): Observable<Page> {
    return this.http
      .patch<ApiResponse<{ page: Page }>>(`${this.baseUrl}/pages/${pageId}`, patch)
      .pipe(map((r) => r.data.page));
  }

  deletePage(pageId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/pages/${pageId}`)
      .pipe(map(() => undefined));
  }

  publishPage(pageId: string): Observable<Page> {
    return this.http
      .post<ApiResponse<{ page: Page }>>(`${this.baseUrl}/pages/${pageId}/publish`, {})
      .pipe(map((r) => r.data.page));
  }

  schedulePage(pageId: string, publishAt: string | null): Observable<Page> {
    return this.http
      .post<ApiResponse<{ page: Page }>>(`${this.baseUrl}/pages/${pageId}/schedule`, { publishAt })
      .pipe(map((r) => r.data.page));
  }

  createPreviewToken(pageId: string): Observable<{ previewToken: string; expiresInSeconds: number }> {
    return this.http
      .post<ApiResponse<{ previewToken: string; expiresInSeconds: number }>>(
        `${this.baseUrl}/pages/${pageId}/preview-token`,
        {},
      )
      .pipe(map((r) => r.data));
  }

  listRevisions(pageId: string): Observable<PageRevision[]> {
    return this.http
      .get<ApiResponse<{ revisions: PageRevision[] }>>(`${this.baseUrl}/pages/${pageId}/revisions`)
      .pipe(map((r) => r.data.revisions));
  }

  restoreRevision(pageId: string, revisionId: string): Observable<{ pageId: string; blocks: PageBlock[] }> {
    return this.http
      .post<ApiResponse<{ pageId: string; blocks: PageBlock[] }>>(
        `${this.baseUrl}/pages/${pageId}/revisions/${revisionId}/restore`,
        {},
      )
      .pipe(map((r) => r.data));
  }

  // Menus
  listMenus(siteId: string): Observable<SiteMenu[]> {
    return this.http
      .get<ApiResponse<{ menus: SiteMenu[] }>>(`${this.baseUrl}/sites/${siteId}/menus`)
      .pipe(map((r) => r.data.menus));
  }

  upsertMenu(siteId: string, payload: { name: string; items: MenuItem[] }): Observable<SiteMenu> {
    return this.http
      .put<ApiResponse<{ menu: SiteMenu }>>(`${this.baseUrl}/sites/${siteId}/menus`, payload)
      .pipe(map((r) => r.data.menu));
  }

  // Media
  listMedia(siteId: string, folder?: string): Observable<{ items: MediaItem[]; total: number }> {
    let params = new HttpParams();
    if (folder) params = params.set('folder', folder);
    return this.http
      .get<ApiResponse<{ items: MediaItem[]; total: number }>>(
        `${this.baseUrl}/sites/${siteId}/media`,
        { params },
      )
      .pipe(map((r) => r.data));
  }

  uploadMedia(siteId: string, file: File, folder = '/', altText = ''): Observable<MediaItem> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);
    formData.append('altText', altText);
    return this.http
      .post<ApiResponse<{ media: MediaItem }>>(`${this.baseUrl}/sites/${siteId}/media`, formData)
      .pipe(map((r) => r.data.media));
  }

  updateMedia(mediaId: string, patch: { folder?: string; altText?: string }): Observable<MediaItem> {
    return this.http
      .patch<ApiResponse<{ media: MediaItem }>>(`${this.baseUrl}/media/${mediaId}`, patch)
      .pipe(map((r) => r.data.media));
  }

  deleteMedia(mediaId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/media/${mediaId}`)
      .pipe(map(() => undefined));
  }

  // Form submissions
  listSubmissions(siteId: string): Observable<{ items: FormSubmission[]; total: number }> {
    return this.http
      .get<ApiResponse<{ items: FormSubmission[]; total: number }>>(
        `${this.baseUrl}/sites/${siteId}/forms/submissions`,
      )
      .pipe(map((r) => r.data));
  }

  // Trash & Audit
  listTrash(): Observable<{
    sites: Array<{ id: string; slug: string; title: string; deletedAt: string }>;
    pages: Array<{ id: string; siteId: string; slug: string; title: string; deletedAt: string }>;
  }> {
    return this.http
      .get<
        ApiResponse<{
          sites: Array<{ id: string; slug: string; title: string; deletedAt: string }>;
          pages: Array<{ id: string; siteId: string; slug: string; title: string; deletedAt: string }>;
        }>
      >(`${this.baseUrl}/trash`)
      .pipe(map((r) => r.data));
  }

  restoreSite(siteId: string): Observable<void> {
    return this.http
      .post<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/sites/${siteId}/restore`, {})
      .pipe(map(() => undefined));
  }

  restorePage(pageId: string): Observable<void> {
    return this.http
      .post<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/pages/${pageId}/restore`, {})
      .pipe(map(() => undefined));
  }

  listAuditLogs(): Observable<{ items: AuditLogItem[]; total: number }> {
    return this.http
      .get<ApiResponse<{ items: AuditLogItem[]; total: number }>>(`${this.baseUrl}/audit-logs`)
      .pipe(map((r) => r.data));
  }

  // Users & Security
  listUsers(): Observable<{ items: TenantUserItem[]; total: number }> {
    return this.http
      .get<ApiResponse<{ items: TenantUserItem[]; total: number }>>(`${this.baseUrl}/users`)
      .pipe(map((r) => r.data));
  }

  inviteUser(payload: { email: string; role: 'owner' | 'editor' | 'viewer' }): Observable<unknown> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.baseUrl}/users/invites`, payload)
      .pipe(map((r) => r.data));
  }

  updateUserStatus(userId: string, isActive: boolean): Observable<TenantUserItem> {
    return this.http
      .patch<ApiResponse<{ user: TenantUserItem }>>(`${this.baseUrl}/users/${userId}/status`, {
        isActive,
      })
      .pipe(map((r) => r.data.user));
  }

  deleteUser(userId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/users/${userId}`)
      .pipe(map(() => undefined));
  }

  changePassword(payload: { currentPassword: string; newPassword: string }): Observable<void> {
    return this.http
      .post<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/auth/change-password`, payload)
      .pipe(map(() => undefined));
  }

  setupTotp(): Observable<{ secret: string; otpauthUri: string }> {
    return this.http
      .post<ApiResponse<{ secret: string; otpauthUri: string }>>(`${this.baseUrl}/auth/2fa/setup`, {})
      .pipe(map((r) => r.data));
  }

  enableTotp(code: string): Observable<{ totpEnabled: boolean }> {
    return this.http
      .post<ApiResponse<{ totpEnabled: boolean }>>(`${this.baseUrl}/auth/2fa/enable`, { code })
      .pipe(map((r) => r.data));
  }

  disableTotp(payload: { password: string; code: string }): Observable<{ totpEnabled: boolean }> {
    return this.http
      .post<ApiResponse<{ totpEnabled: boolean }>>(`${this.baseUrl}/auth/2fa/disable`, payload)
      .pipe(map((r) => r.data));
  }

  // Public SSR endpoints
  getPublicSite(slug: string): Observable<{
    slug: string;
    title: string;
    theme: SiteTheme;
    settings: SiteSettings;
    pages: Array<{ slug: string; title: string; sortOrder: number }>;
    menus: Array<{ name: string; items: MenuItem[] }>;
  }> {
    return this.http
      .get<
        ApiResponse<{
          site: {
            slug: string;
            title: string;
            theme: SiteTheme;
            settings: SiteSettings;
            pages: Array<{ slug: string; title: string; sortOrder: number }>;
            menus: Array<{ name: string; items: MenuItem[] }>;
          };
        }>
      >(`${this.baseUrl}/public/sites/${slug}`)
      .pipe(map((r) => r.data.site));
  }

  getPublicPage(siteSlug: string, pageSlug: string): Observable<PublicPagePayload> {
    return this.http
      .get<ApiResponse<PublicPagePayload>>(
        `${this.baseUrl}/public/sites/${siteSlug}/pages/${pageSlug}`,
      )
      .pipe(map((r) => r.data));
  }

  getPreviewByToken(token: string): Observable<PublicPagePayload> {
    const params = new HttpParams().set('token', token);
    return this.http
      .get<ApiResponse<PublicPagePayload>>(`${this.baseUrl}/public/preview`, { params })
      .pipe(map((r) => r.data));
  }
}
