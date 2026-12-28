export type UserRole = 'platform_admin' | 'owner' | 'editor' | 'viewer';
export type PageStatus = 'draft' | 'published';

export type BlockType =
  | 'hero'
  | 'text'
  | 'image'
  | 'gallery'
  | 'button'
  | 'contact_form'
  | 'footer';

export interface PageBlock {
  id: string;
  type: BlockType;
  props: Record<string, unknown>;
}

export interface AuthUser {
  id: string;
  tenantId: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  totpEnabled: boolean;
  lastLoginAt: string | null;
}

export interface TenantInfo {
  id: string;
  name: string;
  slug: string;
  storageUsedBytes: number;
  maxSites: number;
  maxPagesPerSite: number;
  maxUsers: number;
  maxStorageBytes: number;
}

export interface SiteTheme {
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  textColor?: string;
  fontFamily?: string;
  logoUrl?: string;
}

export interface SiteSettings {
  faviconUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  socialLinks?: {
    twitter?: string;
    facebook?: string;
    instagram?: string;
    linkedin?: string;
  };
  footerText?: string;
}

export interface Site {
  id: string;
  tenantId: string;
  slug: string;
  title: string;
  theme: SiteTheme;
  settings: SiteSettings;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Page {
  id: string;
  tenantId: string;
  siteId: string;
  slug: string;
  title: string;
  seoTitle: string | null;
  seoDescription: string | null;
  seoImageUrl: string | null;
  canonicalUrl: string | null;
  status: PageStatus;
  sortOrder: number;
  blocks: PageBlock[];
  publishedBlocks: PageBlock[];
  publishAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PageRevision {
  id: string;
  pageId: string;
  blocks: PageBlock[];
  createdBy: string | null;
  createdAt: string;
}

export interface MenuItem {
  id: string;
  label: string;
  pageSlug?: string;
  url?: string;
  openInNewTab?: boolean;
  children?: MenuItem[];
}

export interface SiteMenu {
  id: string;
  siteId: string;
  name: string;
  items: MenuItem[];
}

export interface MediaItem {
  id: string;
  siteId: string;
  folder: string;
  altText: string;
  url: string;
  publicId: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  variants?: {
    thumbnailUrl: string;
    mediumUrl: string;
  };
}

export interface SiteTemplate {
  id: string;
  name: string;
  description: string;
  pages: Array<{
    slug: string;
    title: string;
    sortOrder: number;
    blocks: PageBlock[];
  }>;
}

export interface FormSubmission {
  id: string;
  siteId: string;
  formKey: string;
  data: Record<string, string>;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  userId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface PublicPagePayload {
  site: {
    slug: string;
    title: string;
    theme: SiteTheme;
    settings: SiteSettings;
  };
  page: {
    slug: string;
    title: string;
    seoTitle: string | null;
    seoDescription: string | null;
    seoImageUrl: string | null;
    canonicalUrl: string | null;
    publishedAt: string | null;
    blocks: PageBlock[];
  };
  menus: Array<{
    name: string;
    items: MenuItem[];
  }>;
  isPreview?: boolean;
}

export interface ApiResponse<T> {
  data: T;
}

export interface ApiErrorBody {
  error?: {
    code: string;
    message: string;
  };
}
