export type UserRole = 'platform_admin' | 'owner' | 'editor' | 'viewer';
export type PageStatus = 'draft' | 'published';

export interface PageBlock {
  id: string;
  type:
    | 'hero'
    | 'text'
    | 'image'
    | 'gallery'
    | 'button'
    | 'contact_form'
    | 'footer'
    | 'facebook_post';
  props: Record<string, unknown>;
}

export interface SiteLocaleDefinition {
  code: string;
  name: string;
  nativeName: string;
  dir?: 'ltr' | 'rtl';
}

export interface LocalizedSiteStrings {
  title?: string;
  footerText?: string;
  defaultSeoTitle?: string;
  defaultSeoDescription?: string;
}

export interface CategoryTranslation {
  name?: string;
  description?: string;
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
  defaultSeoTitle?: string;
  defaultSeoDescription?: string;
  defaultSeoImageUrl?: string;
  robotsAllowIndexing?: boolean;
  defaultLocale?: string;
  showLanguageSwitcher?: boolean;
  supportedLocales?: SiteLocaleDefinition[];
  localizedSettings?: Record<string, LocalizedSiteStrings>;
}

export interface MenuItem {
  id: string;
  label: string;
  labelTranslations?: Record<string, string>;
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
