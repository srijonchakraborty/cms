import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type {
  ApiResponse,
  AuditLogItem,
  FormSubmission,
  ImportLanguagePackResult,
  LocalizationEntry,
  LocalizationScope,
  MediaItem,
  MenuItem,
  Page,
  PageBlock,
  PageRevision,
  PageTranslation,
  PublicCategory,
  PublicPagePayload,
  Site,
  SiteCategory,
  SiteLanguagePack,
  SiteLocaleDefinition,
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
  fcMenuEnabled?: boolean | null;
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

  listTenants(page = 1, limit = 50): Observable<{ items: TenantInfo[]; total: number }> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http
      .get<ApiResponse<{ items: TenantInfo[]; total: number }>>(`${this.baseUrl}/tenants`, {
        params,
      })
      .pipe(map((r) => r.data));
  }

  createTenant(payload: {
    name: string;
    slug: string;
    ownerEmail: string;
    ownerPassword?: string;
    fcMenuEnabled?: boolean;
    maxSites?: number;
    maxPagesPerSite?: number;
    maxUsers?: number;
  }): Observable<{
    tenant: TenantInfo;
    owner?: { id: string; email: string; role: 'owner' };
    invite?: { id: string; email: string; role: 'owner'; expiresAt: string; inviteToken?: string };
  }> {
    return this.http
      .post<
        ApiResponse<{
          tenant: TenantInfo;
          owner?: { id: string; email: string; role: 'owner' };
          invite?: {
            id: string;
            email: string;
            role: 'owner';
            expiresAt: string;
            inviteToken?: string;
          };
        }>
      >(`${this.baseUrl}/tenants`, payload)
      .pipe(map((r) => r.data));
  }

  updateTenant(
    tenantId: string,
    patch: {
      name?: string;
      fcMenuEnabled?: boolean;
      maxSites?: number;
      maxPagesPerSite?: number;
      maxUsers?: number;
    },
  ): Observable<TenantInfo> {
    return this.http
      .patch<ApiResponse<{ tenant: TenantInfo }>>(`${this.baseUrl}/tenants/${tenantId}`, patch)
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
  listSites(
    page = 1,
    limit = 50,
    allTenants = false,
  ): Observable<{ items: Site[]; total: number }> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (allTenants) {
      params = params.set('allTenants', 'true');
    }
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

  assignSiteToTenant(
    siteId: string,
    targetTenantId: string,
  ): Observable<{ site: Site; previousTenantId: string; transferred: boolean }> {
    return this.http
      .post<ApiResponse<{ site: Site; previousTenantId: string; transferred: boolean }>>(
        `${this.baseUrl}/sites/${siteId}/assign`,
        { targetTenantId },
      )
      .pipe(map((r) => r.data));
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

  listPageTranslations(pageId: string): Observable<PageTranslation[]> {
    return this.http
      .get<ApiResponse<{ translations: PageTranslation[] }>>(
        `${this.baseUrl}/pages/${pageId}/translations`,
      )
      .pipe(map((r) => r.data.translations));
  }

  upsertPageTranslation(
    pageId: string,
    locale: string,
    payload: {
      title: string;
      seoTitle?: string | null;
      seoDescription?: string | null;
      blocks: PageBlock[];
      publish?: boolean;
    },
  ): Observable<PageTranslation> {
    return this.http
      .put<ApiResponse<{ translation: PageTranslation }>>(
        `${this.baseUrl}/pages/${pageId}/translations/${encodeURIComponent(locale)}`,
        payload,
      )
      .pipe(map((r) => r.data.translation));
  }

  deletePageTranslation(pageId: string, locale: string): Observable<void> {
    return this.http
      .delete<ApiResponse<{ success: boolean }>>(
        `${this.baseUrl}/pages/${pageId}/translations/${encodeURIComponent(locale)}`,
      )
      .pipe(map(() => undefined));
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

  // Categories
  listCategories(siteId: string): Observable<SiteCategory[]> {
    return this.http
      .get<ApiResponse<{ categories: SiteCategory[] }>>(
        `${this.baseUrl}/sites/${siteId}/categories`,
      )
      .pipe(map((r) => r.data.categories));
  }

  createCategory(
    siteId: string,
    payload: {
      name: string;
      slug: string;
      description?: string;
      translations?: Record<string, { name?: string; description?: string }>;
      sortOrder?: number;
    },
  ): Observable<SiteCategory> {
    return this.http
      .post<ApiResponse<{ category: SiteCategory }>>(
        `${this.baseUrl}/sites/${siteId}/categories`,
        payload,
      )
      .pipe(map((r) => r.data.category));
  }

  updateCategory(
    categoryId: string,
    patch: {
      name?: string;
      slug?: string;
      description?: string;
      translations?: Record<string, { name?: string; description?: string }>;
      sortOrder?: number;
    },
  ): Observable<SiteCategory> {
    return this.http
      .patch<ApiResponse<{ category: SiteCategory }>>(
        `${this.baseUrl}/categories/${categoryId}`,
        patch,
      )
      .pipe(map((r) => r.data.category));
  }

  deleteCategory(categoryId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/categories/${categoryId}`)
      .pipe(map(() => undefined));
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

  // Localization Portal
  listLocalizationEntries(filters?: {
    scope?: LocalizationScope;
    siteId?: string;
    search?: string;
  }): Observable<LocalizationEntry[]> {
    let params = new HttpParams();
    if (filters?.scope) params = params.set('scope', filters.scope);
    if (filters?.siteId) params = params.set('siteId', filters.siteId);
    if (filters?.search) params = params.set('search', filters.search);
    return this.http
      .get<ApiResponse<{ entries: LocalizationEntry[] }>>(`${this.baseUrl}/localization`, {
        params,
      })
      .pipe(map((r) => r.data.entries));
  }

  getPublishedCmsLocalizationBundle(): Observable<Record<string, Record<string, string>>> {
    return this.http
      .get<ApiResponse<{ bundles: Record<string, Record<string, string>> }>>(
        `${this.baseUrl}/localization/cms-bundle`,
      )
      .pipe(map((r) => r.data.bundles));
  }

  upsertLocalizationEntry(payload: {
    scope: LocalizationScope;
    siteId?: string | null;
    key: string;
    description?: string;
    values: Record<string, string>;
    publish?: boolean;
  }): Observable<LocalizationEntry> {
    return this.http
      .put<ApiResponse<{ entry: LocalizationEntry }>>(`${this.baseUrl}/localization`, payload)
      .pipe(map((r) => r.data.entry));
  }

  importLocalizationEntries(payload: {
    scope: LocalizationScope;
    siteId?: string | null;
    entries: Array<{ key: string; description?: string; values: Record<string, string> }>;
    publish?: boolean;
    overwriteExisting?: boolean;
  }): Observable<{ createdCount: number; updatedCount: number }> {
    return this.http
      .post<ApiResponse<{ createdCount: number; updatedCount: number }>>(
        `${this.baseUrl}/localization/import`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  publishLocalizationEntries(payload: {
    scope?: LocalizationScope;
    siteId?: string;
    ids?: string[];
  }): Observable<{ publishedCount: number }> {
    return this.http
      .post<ApiResponse<{ publishedCount: number }>>(`${this.baseUrl}/localization/publish`, payload)
      .pipe(map((r) => r.data));
  }

  deleteLocalizationEntry(entryId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<{ success: boolean }>>(`${this.baseUrl}/localization/${entryId}`)
      .pipe(map(() => undefined));
  }

  // Site Language Pack Export / Import
  exportSiteLanguages(siteId: string, locale?: string): Observable<SiteLanguagePack> {
    let params = new HttpParams();
    if (locale) params = params.set('locale', locale);
    return this.http
      .get<ApiResponse<{ pack: SiteLanguagePack }>>(
        `${this.baseUrl}/sites/${siteId}/languages/export`,
        { params },
      )
      .pipe(map((r) => r.data.pack));
  }

  importSiteLanguages(
    siteId: string,
    pack: Partial<SiteLanguagePack> & { publish?: boolean },
  ): Observable<ImportLanguagePackResult> {
    return this.http
      .post<ApiResponse<ImportLanguagePackResult>>(
        `${this.baseUrl}/sites/${siteId}/languages/import`,
        pack,
      )
      .pipe(map((r) => r.data));
  }

  // Form submissions
  listSubmissions(siteId: string): Observable<{ items: FormSubmission[]; total: number }> {
    return this.http
      .get<ApiResponse<{ items: FormSubmission[]; total: number }>>(
        `${this.baseUrl}/sites/${siteId}/forms/submissions`,
      )
      .pipe(map((r) => r.data));
  }

  // Facebook Post Publisher
  previewFacebookPost(
    siteId: string,
    postUrl: string,
  ): Observable<{
    fetched: boolean;
    postUrl: string;
    authorName?: string;
    caption?: string;
    imageUrl?: string;
    message?: string;
  }> {
    return this.http
      .post<
        ApiResponse<{
          preview: {
            fetched: boolean;
            postUrl: string;
            authorName?: string;
            caption?: string;
            imageUrl?: string;
            message?: string;
          };
        }>
      >(`${this.baseUrl}/sites/${siteId}/facebook/preview`, { postUrl })
      .pipe(map((r) => r.data.preview));
  }

  publishFacebookPost(
    siteId: string,
    payload: {
      pageId: string;
      heading?: string;
      authorName: string;
      authorAvatarUrl?: string;
      postUrl: string;
      publishedDate?: string;
      caption: string;
      imageUrl?: string;
      imageAlt?: string;
      ctaLabel?: string;
      displayStyle?: 'card' | 'featured';
      position?: 'top' | 'after_hero' | 'bottom';
      publishNow?: boolean;
    },
  ): Observable<{ page: Page; block: PageBlock }> {
    return this.http
      .post<ApiResponse<{ page: Page; block: PageBlock }>>(
        `${this.baseUrl}/sites/${siteId}/facebook/publish`,
        payload,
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

  createUser(payload: {
    email: string;
    password: string;
    role: UserRole;
    isActive?: boolean;
    fcMenuEnabled?: boolean | null;
  }): Observable<TenantUserItem> {
    return this.http
      .post<ApiResponse<{ user: TenantUserItem }>>(`${this.baseUrl}/users`, payload)
      .pipe(map((r) => r.data.user));
  }

  updateUser(
    userId: string,
    patch: {
      email?: string;
      role?: UserRole;
      isActive?: boolean;
      fcMenuEnabled?: boolean | null;
      password?: string;
    },
  ): Observable<TenantUserItem> {
    return this.http
      .patch<ApiResponse<{ user: TenantUserItem }>>(`${this.baseUrl}/users/${userId}`, patch)
      .pipe(map((r) => r.data.user));
  }

  inviteUser(payload: { email: string; role: 'owner' | 'editor' | 'viewer' }): Observable<{
    invite: { id: string; email: string; role: string; expiresAt: string; inviteToken?: string };
  }> {
    return this.http
      .post<
        ApiResponse<{
          invite: {
            id: string;
            email: string;
            role: string;
            expiresAt: string;
            inviteToken?: string;
          };
        }>
      >(`${this.baseUrl}/users/invites`, payload)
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
  getPublicSite(slug: string, lang?: string): Observable<{
    slug: string;
    title: string;
    theme: SiteTheme;
    settings: SiteSettings;
    locale?: string;
    defaultLocale?: string;
    supportedLocales?: SiteLocaleDefinition[];
    pages: Array<{ slug: string; title: string; sortOrder: number }>;
    menus: Array<{ name: string; items: MenuItem[] }>;
    categories?: PublicCategory[];
  }> {
    let params = new HttpParams();
    if (lang) params = params.set('lang', lang);
    return this.http
      .get<
        ApiResponse<{
          site: {
            slug: string;
            title: string;
            theme: SiteTheme;
            settings: SiteSettings;
            locale?: string;
            defaultLocale?: string;
            supportedLocales?: SiteLocaleDefinition[];
            pages: Array<{ slug: string; title: string; sortOrder: number }>;
            menus: Array<{ name: string; items: MenuItem[] }>;
            categories?: PublicCategory[];
          };
        }>
      >(`${this.baseUrl}/public/sites/${slug}`, { params })
      .pipe(map((r) => r.data.site));
  }

  getPublicPage(siteSlug: string, pageSlug: string, lang?: string): Observable<PublicPagePayload> {
    let params = new HttpParams();
    if (lang) params = params.set('lang', lang);
    return this.http
      .get<ApiResponse<PublicPagePayload>>(
        `${this.baseUrl}/public/sites/${siteSlug}/pages/${pageSlug}`,
        { params },
      )
      .pipe(map((r) => r.data));
  }

  getPreviewByToken(token: string, lang?: string): Observable<PublicPagePayload> {
    let params = new HttpParams().set('token', token);
    if (lang) params = params.set('lang', lang);
    return this.http
      .get<ApiResponse<PublicPagePayload>>(`${this.baseUrl}/public/preview`, { params })
      .pipe(map((r) => r.data));
  }
}
