import type { SiteTheme } from '../models/cms.models';

export interface ThemePreset {
  id: string;
  name: string;
  tagline: string;
  description: string;
  bestFor: string;
  theme: Required<Pick<SiteTheme, 'primaryColor' | 'secondaryColor' | 'backgroundColor' | 'textColor' | 'fontFamily'>>;
}

export const DEFAULT_THEMES: readonly ThemePreset[] = [
  {
    id: 'modern-studio',
    name: 'Modern Studio',
    tagline: 'Crisp geometric clarity',
    description:
      'Clean slate surfaces, royal blue accents, and balanced sans-serif typography built for universal pages.',
    bestFor: 'Business, SaaS, Agencies',
    theme: {
      primaryColor: '#1d4ed8',
      secondaryColor: '#0f172a',
      backgroundColor: '#f8fafc',
      textColor: '#0f172a',
      fontFamily: 'Inter, system-ui, sans-serif',
    },
  },
  {
    id: 'warm-artisan',
    name: 'Warm Artisan',
    tagline: 'Inviting boutique storefront',
    description:
      'Soft vanilla cream canvas paired with rich berry-rose highlights and warm espresso ink.',
    bestFor: 'Bakeries, Cafes, Boutiques',
    theme: {
      primaryColor: '#9d174d',
      secondaryColor: '#3f1d2b',
      backgroundColor: '#fffaf7',
      textColor: '#27121b',
      fontFamily: 'Inter, system-ui, sans-serif',
    },
  },
  {
    id: 'editorial-serif',
    name: 'Editorial Serif',
    tagline: 'Classic publishing elegance',
    description:
      'Warm paper tones with refined serif headings and amber accents for readable long-form pages.',
    bestFor: 'Blogs, Portfolios, Consulting',
    theme: {
      primaryColor: '#b45309',
      secondaryColor: '#292524',
      backgroundColor: '#faf7f2',
      textColor: '#1c1917',
      fontFamily: 'Georgia, Cambria, serif',
    },
  },
  {
    id: 'midnight-pro',
    name: 'Midnight Pro',
    tagline: 'High-contrast dark studio',
    description:
      'Deep midnight canvas with crisp slate cards and electric indigo actions for bold modern brands.',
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
    tagline: 'Calm organic balance',
    description:
      'Soft mint-tinted canvas with emerald accents and clean contrast suited to community and lifestyle sites.',
    bestFor: 'Wellness, Education, Local Shops',
    theme: {
      primaryColor: '#15803d',
      secondaryColor: '#14532d',
      backgroundColor: '#f6fbf7',
      textColor: '#14291b',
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
