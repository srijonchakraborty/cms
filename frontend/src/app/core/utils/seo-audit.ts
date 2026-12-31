import type { PageBlock, SiteSettings } from '../models/cms.models';

export type SeoCheckStatus = 'pass' | 'warn' | 'fail';

export interface SeoCheckItem {
  id: string;
  label: string;
  status: SeoCheckStatus;
  detail: string;
  actionTip?: string;
}

export interface SeoAuditResult {
  score: number;
  level: 'good' | 'fair' | 'poor';
  checks: SeoCheckItem[];
  actionItems: string[];
  effectiveTitle: string;
  effectiveDescription: string;
  effectiveImageUrl: string | null;
}

export interface SeoAuditInput {
  pageTitle: string;
  pageSlug: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoImageUrl?: string | null;
  canonicalUrl?: string | null;
  blocks: PageBlock[];
  siteTitle?: string;
  siteSettings?: SiteSettings;
}

function stripHtml(raw: string): string {
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function auditPageSeo(input: SeoAuditInput): SeoAuditResult {
  const checks: SeoCheckItem[] = [];
  let earnedPoints = 0;

  const customTitle = (input.seoTitle ?? '').trim();
  const siteFallbackTitle =
    input.pageSlug === 'home' && input.siteSettings?.defaultSeoTitle?.trim()
      ? input.siteSettings.defaultSeoTitle.trim()
      : `${input.pageTitle || 'Page'} — ${input.siteTitle || 'Website'}`;
  const effectiveTitle = customTitle || siteFallbackTitle;

  if (!customTitle) {
    checks.push({
      id: 'seo_title',
      label: 'Custom SEO title',
      status: 'warn',
      detail: 'Using fallback title. Add a targeted 30–60 char SEO title.',
      actionTip:
        'Add a unique SEO Title (20–65 chars) with your brand and main cake keywords, or click Auto-fill.',
    });
    earnedPoints += 10;
  } else if (customTitle.length >= 20 && customTitle.length <= 65) {
    checks.push({
      id: 'seo_title',
      label: 'SEO title length',
      status: 'pass',
      detail: `Optimal length (${customTitle.length} chars).`,
    });
    earnedPoints += 25;
  } else {
    checks.push({
      id: 'seo_title',
      label: 'SEO title length',
      status: 'warn',
      detail: `${customTitle.length} chars (recommended 20–65 chars).`,
      actionTip:
        customTitle.length < 20
          ? 'Expand your SEO Title to 20–65 characters so Google shows a descriptive headline.'
          : 'Shorten your SEO Title to 65 characters or fewer so it does not get cut off in search results.',
    });
    earnedPoints += 15;
  }

  const customDesc = (input.seoDescription ?? '').trim();
  const defaultDesc = (input.siteSettings?.defaultSeoDescription ?? '').trim();
  const effectiveDescription = customDesc || defaultDesc;

  if (!effectiveDescription) {
    checks.push({
      id: 'seo_desc',
      label: 'Meta description',
      status: 'fail',
      detail: 'Missing meta description for search snippets.',
      actionTip:
        'Write a 70–165 character Meta Description summarizing what visitors can order on this page (or click Auto-fill).',
    });
  } else if (effectiveDescription.length >= 70 && effectiveDescription.length <= 165) {
    checks.push({
      id: 'seo_desc',
      label: 'Meta description',
      status: customDesc ? 'pass' : 'warn',
      detail: customDesc
        ? `Optimal length (${effectiveDescription.length} chars).`
        : `Using site default (${effectiveDescription.length} chars).`,
      ...(customDesc
        ? {}
        : {
            actionTip:
              'Write a page-specific Meta Description (70–165 chars) instead of relying on the site-wide default.',
          }),
    });
    earnedPoints += customDesc ? 25 : 18;
  } else {
    checks.push({
      id: 'seo_desc',
      label: 'Meta description',
      status: 'warn',
      detail: `${effectiveDescription.length} chars (recommended 70–165 chars).`,
      actionTip:
        effectiveDescription.length < 70
          ? 'Expand the Meta Description to 70–165 characters with occasion/location details.'
          : 'Trim the Meta Description to 165 characters or fewer so search snippets stay complete.',
    });
    earnedPoints += 15;
  }

  const pageImg = (input.seoImageUrl ?? '').trim();
  const defaultImg = (input.siteSettings?.defaultSeoImageUrl ?? '').trim();
  const effectiveImageUrl = pageImg || defaultImg || null;

  if (effectiveImageUrl) {
    checks.push({
      id: 'og_image',
      label: 'Social share image (OG)',
      status: pageImg ? 'pass' : 'warn',
      detail: pageImg ? 'Page social image set.' : 'Using site default social image.',
      ...(pageImg
        ? {}
        : {
            actionTip:
              'Pick a dedicated Social Share Image via the Media button for better Facebook/WhatsApp link previews.',
          }),
    });
    earnedPoints += pageImg ? 20 : 15;
  } else {
    checks.push({
      id: 'og_image',
      label: 'Social share image (OG)',
      status: 'fail',
      detail: 'Add an og:image for rich link previews.',
      actionTip:
        'Click Media next to Social Share Image to select a photo (or set a site-wide default OG image).',
    });
  }

  const hasHeroOrHeading = input.blocks.some(
    (b) =>
      (b.type === 'hero' && typeof b.props['heading'] === 'string' && b.props['heading'].trim().length > 0) ||
      (b.type === 'text' && typeof b.props['heading'] === 'string' && b.props['heading'].trim().length > 0),
  );
  if (hasHeroOrHeading) {
    checks.push({
      id: 'heading',
      label: 'Page heading structure',
      status: 'pass',
      detail: 'Has a primary hero or section heading.',
    });
    earnedPoints += 15;
  } else {
    checks.push({
      id: 'heading',
      label: 'Page heading structure',
      status: 'warn',
      detail: 'Add a Top Banner or Text heading to clarify page topic.',
      actionTip:
        'Open this page in the Page Editor and add a Top Banner (Hero) or Text section heading.',
    });
  }

  let totalImages = 0;
  let missingAlt = 0;
  for (const b of input.blocks) {
    if (b.type === 'image') {
      totalImages += 1;
      if (typeof b.props['alt'] !== 'string' || !b.props['alt'].trim()) missingAlt += 1;
    } else if (b.type === 'gallery' && Array.isArray(b.props['images'])) {
      for (const item of b.props['images']) {
        if (!item || typeof item !== 'object') continue;
        totalImages += 1;
        const alt = (item as Record<string, unknown>)['alt'];
        if (typeof alt !== 'string' || !alt.trim()) missingAlt += 1;
      }
    }
  }

  if (totalImages === 0 || missingAlt === 0) {
    checks.push({
      id: 'alt_text',
      label: 'Image alt text',
      status: 'pass',
      detail: totalImages === 0 ? 'No images needing alt text.' : `All ${totalImages} image(s) have alt text.`,
    });
    earnedPoints += 15;
  } else {
    checks.push({
      id: 'alt_text',
      label: 'Image alt text',
      status: 'warn',
      detail: `${missingAlt} of ${totalImages} image(s) missing alt text.`,
      actionTip: `Open the Page Editor and add descriptive Alt text to the ${missingAlt} image(s) missing it.`,
    });
    earnedPoints += 5;
  }

  const score = Math.min(100, Math.max(0, earnedPoints));
  const level = score >= 80 ? 'good' : score >= 50 ? 'fair' : 'poor';
  const actionItems = checks
    .filter((c) => c.status !== 'pass' && typeof c.actionTip === 'string')
    .map((c) => c.actionTip as string);

  return {
    score,
    level,
    checks,
    actionItems,
    effectiveTitle,
    effectiveDescription,
    effectiveImageUrl,
  };
}

export function suggestSeoFromPage(input: {
  pageTitle: string;
  siteTitle?: string;
  blocks: PageBlock[];
}): { seoTitle: string; seoDescription: string; seoImageUrl: string } {
  const hero = input.blocks.find((b) => b.type === 'hero');
  const heroHeading =
    hero && typeof hero.props['heading'] === 'string' ? hero.props['heading'].trim() : '';
  const heroSub =
    hero && typeof hero.props['subheading'] === 'string' ? hero.props['subheading'].trim() : '';
  const heroBg =
    hero && typeof hero.props['backgroundImageUrl'] === 'string'
      ? hero.props['backgroundImageUrl'].trim()
      : '';

  const textBlock = input.blocks.find(
    (b) => b.type === 'text' && typeof b.props['body'] === 'string' && b.props['body'].trim().length > 0,
  );
  const textSnippet = textBlock ? stripHtml(String(textBlock.props['body'] ?? '')) : '';

  let firstGalleryImg = '';
  for (const b of input.blocks) {
    if (b.type === 'image' && typeof b.props['url'] === 'string') {
      firstGalleryImg = b.props['url'].trim();
      break;
    }
    if (b.type === 'gallery' && Array.isArray(b.props['images'])) {
      const first = b.props['images'][0];
      if (first && typeof first === 'object' && typeof (first as Record<string, unknown>)['url'] === 'string') {
        firstGalleryImg = String((first as Record<string, unknown>)['url']).trim();
        break;
      }
    }
  }

  const baseTitle = heroHeading || input.pageTitle;
  const seoTitle = (
    input.siteTitle && !baseTitle.toLowerCase().includes(input.siteTitle.toLowerCase())
      ? `${baseTitle} | ${input.siteTitle}`
      : baseTitle
  ).slice(0, 60);

  const seoDescription = (heroSub || textSnippet || `${input.pageTitle} — ${input.siteTitle ?? ''}`.trim()).slice(
    0,
    158,
  );

  return {
    seoTitle,
    seoDescription,
    seoImageUrl: heroBg || firstGalleryImg,
  };
}
