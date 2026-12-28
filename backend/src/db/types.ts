export type UserRole = 'platform_admin' | 'owner' | 'editor' | 'viewer';
export type PageStatus = 'draft' | 'published';

export interface PageBlock {
  id: string;
  type: 'hero' | 'text' | 'image' | 'gallery' | 'button' | 'contact_form' | 'footer';
  props: Record<string, unknown>;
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

export interface MenuItem {
  id: string;
  label: string;
  pageSlug?: string;
  url?: string;
  openInNewTab?: boolean;
  children?: MenuItem[];
}

export interface TemplatePageDefinition {
  slug: string;
  title: string;
  sortOrder: number;
  blocks: PageBlock[];
}
