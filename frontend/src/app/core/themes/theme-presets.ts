import type { SiteTheme } from '../models/cms.models';

export interface ThemePreset {
  id: string;
  name: string;
  category: 'Real Estate' | 'Retail & Bakery' | 'Corporate & Editorial' | 'Studio & Tech';
  tagline: string;
  description: string;
  bestFor: string;
  theme: Required<
    Pick<SiteTheme, 'primaryColor' | 'secondaryColor' | 'backgroundColor' | 'textColor' | 'fontFamily'>
  >;
}

export const DEFAULT_THEMES: readonly ThemePreset[] = [
  {
    id: 'marketplace-trust',
    name: 'Marketplace Trust',
    category: 'Retail & Bakery',
    tagline: 'Crisp showcase & high-contrast clarity',
    description:
      'Pure white canvas with deep trust blue headers and vibrant sky accents that make photography pop.',
    bestFor: 'Food Portals, Stores, Catalogues',
    theme: {
      primaryColor: '#1e4494',
      secondaryColor: '#0088cc',
      backgroundColor: '#ffffff',
      textColor: '#1f2937',
      fontFamily: 'Inter, system-ui, sans-serif',
    },
  },
  {
    id: 'patisserie-blush',
    name: 'Patisserie Blush',
    category: 'Retail & Bakery',
    tagline: 'Soft pastel & modern-retro elegance',
    description:
      'Delicate blush-tinted canvas with rich rose accents and refined serif typography for crafted brands.',
    bestFor: 'Patisseries, Boutiques, Weddings',
    theme: {
      primaryColor: '#be185d',
      secondaryColor: '#4c1d3d',
      backgroundColor: '#fdf8f9',
      textColor: '#2b1720',
      fontFamily: 'Georgia, Cambria, serif',
    },
  },
  {
    id: 'artisan-cocoa',
    name: 'Artisan Cocoa',
    category: 'Retail & Bakery',
    tagline: 'Warm appetizing bakery & cafe palette',
    description:
      'Warm vanilla cream surfaces paired with deep crimson highlights and dark chocolate ink.',
    bestFor: 'Bakeries, Cafes, Restaurants',
    theme: {
      primaryColor: '#991b1b',
      secondaryColor: '#3e2723',
      backgroundColor: '#fffaf5',
      textColor: '#241410',
      fontFamily: 'Inter, system-ui, sans-serif',
    },
  },
  {
    id: 'midnight-atelier',
    name: 'Midnight Atelier',
    category: 'Studio & Tech',
    tagline: 'High-contrast dark studio',
    description:
      'Deep midnight canvas with slate cards and electric indigo actions for bold modern brands.',
    bestFor: 'Tech, Creative, Luxury',
    theme: {
      primaryColor: '#6366f1',
      secondaryColor: '#1e293b',
      backgroundColor: '#0b1120',
      textColor: '#f1f5f9',
      fontFamily: 'Inter, system-ui, sans-serif',
    },
  },
  {
    id: 'fresh-botanical',
    name: 'Fresh Botanical',
    category: 'Corporate & Editorial',
    tagline: 'Calm organic balance',
    description:
      'Soft mint-tinted canvas with forest emerald accents suited to wellness, lifestyle, and local shops.',
    bestFor: 'Wellness, Organic, Education',
    theme: {
      primaryColor: '#15803d',
      secondaryColor: '#14532d',
      backgroundColor: '#f6fbf7',
      textColor: '#14291b',
      fontFamily: 'Inter, system-ui, sans-serif',
    },
  },
  {
    id: 'agency-gold-slate',
    name: 'Property Agency Gold & Slate',
    category: 'Real Estate',
    tagline: 'Iconic brokerage warm gold, ecru & charcoal',
    description:
      'Warm ecru canvas with rich brokerage gold highlights and deep architectural charcoal slate for property listings, auctions, and agencies.',
    bestFor: 'Real Estate Agencies, Residential Sales & Auctions (Ray White style)',
    theme: {
      primaryColor: '#b45309',
      secondaryColor: '#262626',
      backgroundColor: '#faf9f2',
      textColor: '#1f2937',
      fontFamily: 'Inter, system-ui, sans-serif',
    },
  },
  {
    id: 'estate-cerulean-campus',
    name: 'Commercial Estate & Architecture',
    category: 'Real Estate',
    tagline: 'Architectural cerulean blue, deep navy & crisp slate',
    description:
      'Clean architectural gallery canvas paired with cerulean blue and deep corporate navy for commercial campuses, mixed-use developments, and REITs.',
    bestFor: 'Commercial Real Estate, Developments & Property Portfolios (British Land style)',
    theme: {
      primaryColor: '#007faa',
      secondaryColor: '#233265',
      backgroundColor: '#f8fafc',
      textColor: '#1e293b',
      fontFamily: 'Inter, system-ui, sans-serif',
    },
  },
];

export function detectActiveThemeId(theme: SiteTheme | undefined): string | null {
  if (!theme) return null;
  const primary = theme.primaryColor?.toLowerCase();
  const bg = theme.backgroundColor?.toLowerCase();
  if (!primary || !bg) return null;

  const match = DEFAULT_THEMES.find(
    (preset) =>
      preset.theme.primaryColor.toLowerCase() === primary &&
      preset.theme.backgroundColor.toLowerCase() === bg,
  );
  return match?.id ?? null;
}

export function isHexColorDark(hex: string | undefined): boolean {
  if (!hex) return false;
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

export interface ResolvedSiteThemeTokens {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
  fontFamily: string;
  isDark: boolean;
  surfaceColor: string;
  borderColor: string;
  mutedColor: string;
  headerBgColor: string;
}

export function resolveSiteThemeTokens(theme?: SiteTheme): ResolvedSiteThemeTokens {
  const backgroundColor = theme?.backgroundColor ?? '#ffffff';
  const isDark = isHexColorDark(backgroundColor);
  return {
    primaryColor: theme?.primaryColor ?? '#1d4ed8',
    secondaryColor: theme?.secondaryColor ?? '#0f172a',
    backgroundColor,
    textColor: theme?.textColor ?? (isDark ? '#f1f5f9' : '#18181b'),
    fontFamily: theme?.fontFamily ?? 'Inter, system-ui, sans-serif',
    isDark,
    surfaceColor: isDark ? '#131c31' : '#ffffff',
    borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.08)',
    mutedColor: isDark ? '#cbd5e1' : '#52525b',
    headerBgColor: isDark ? 'rgba(11, 17, 32, 0.9)' : 'rgba(255, 255, 255, 0.94)',
  };
}
