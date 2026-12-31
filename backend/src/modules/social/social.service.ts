import crypto from 'node:crypto';
import type { PageBlock } from '../../db/types.js';
import { AppError } from '../../middleware/error-handler.js';
import { safeHttpUrlSchema } from '../../utils/sanitize.js';
import type { GovernanceRepository } from '../governance/governance.repository.js';
import { pageBlocksArraySchema } from '../pages/blocks.schema.js';
import type { PageRecord, PagesRepository } from '../pages/pages.repository.js';
import type { SitesRepository } from '../sites/sites.repository.js';
import type { FacebookPreviewInput, PublishFacebookPostInput } from './social.schema.js';

const FACEBOOK_ALLOWED_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'mbasic.facebook.com',
  'fb.com',
  'www.fb.com',
  'fb.watch',
]);

const MAX_HTML_BYTES = 512 * 1024;
const PREVIEW_TIMEOUT_MS = 4000;

export interface FacebookPreviewResult {
  fetched: boolean;
  postUrl: string;
  authorName?: string;
  caption?: string;
  imageUrl?: string;
  message?: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function isAllowedFacebookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      FACEBOOK_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

function extractMetaContent(html: string, key: string): string | undefined {
  const lowerKey = key.toLowerCase();
  const metaTagRegex = /<meta\b[^>]*>/gi;
  const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;

  while ((match = metaTagRegex.exec(html)) !== null) {
    const tag = match[0];
    let propName = '';
    let contentVal = '';
    let attrMatch: RegExpExecArray | null;
    attrRegex.lastIndex = 0;

    while ((attrMatch = attrRegex.exec(tag)) !== null) {
      const attrName = (attrMatch[1] ?? '').toLowerCase();
      const attrVal = attrMatch[2] ?? attrMatch[3] ?? '';
      if (attrName === 'property' || attrName === 'name') {
        propName = attrVal.trim().toLowerCase();
      } else if (attrName === 'content') {
        contentVal = attrVal;
      }
    }

    if (propName === lowerKey && contentVal) {
      const decoded = decodeHtmlEntities(contentVal).trim();
      if (decoded.length > 0) {
        return decoded;
      }
    }
  }
  return undefined;
}

function isLoginOrChallengeTitle(title: string | undefined): boolean {
  if (!title) return false;
  const lower = title.toLowerCase();
  return (
    lower.includes('log in') ||
    lower.includes('log into facebook') ||
    lower.includes('security check') ||
    lower.includes('you must log in')
  );
}

export class SocialService {
  constructor(
    private readonly sitesRepo: SitesRepository,
    private readonly pagesRepo: PagesRepository,
    private readonly governanceRepo: GovernanceRepository,
    private readonly fetchFn: FetchLike = (url, init) => fetch(url, init),
  ) {}

  async previewFacebookPost(
    tenantId: string,
    siteId: string,
    input: FacebookPreviewInput,
  ): Promise<FacebookPreviewResult> {
    const site = await this.sitesRepo.findById(tenantId, siteId);
    if (!site) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }

    if (!isAllowedFacebookUrl(input.postUrl)) {
      throw new AppError(400, 'INVALID_URL', 'Only Facebook URLs are supported');
    }

    const fallbackMsg =
      'Facebook did not return public preview details. Paste your post caption and pick a photo below to publish.';

    try {
      let currentUrl = input.postUrl;
      let response: Response | undefined;

      for (let hop = 0; hop <= 2; hop += 1) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), PREVIEW_TIMEOUT_MS);
        try {
          response = await this.fetchFn(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; CMSPreview/1.0)',
              Accept: 'text/html,application/xhtml+xml',
            },
          });
        } finally {
          clearTimeout(timer);
        }

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          if (!location) break;
          const nextUrl = new URL(location, currentUrl).toString();
          if (!isAllowedFacebookUrl(nextUrl)) {
            return { fetched: false, postUrl: input.postUrl, message: fallbackMsg };
          }
          currentUrl = nextUrl;
          continue;
        }
        break;
      }

      if (!response || !response.ok) {
        return { fetched: false, postUrl: input.postUrl, message: fallbackMsg };
      }

      const rawText = (await response.text()).slice(0, MAX_HTML_BYTES);
      const ogTitle = extractMetaContent(rawText, 'og:title');
      const ogDesc =
        extractMetaContent(rawText, 'og:description') ?? extractMetaContent(rawText, 'description');
      const ogImage = extractMetaContent(rawText, 'og:image');

      if (isLoginOrChallengeTitle(ogTitle) || (!ogDesc && !ogImage)) {
        return { fetched: false, postUrl: input.postUrl, message: fallbackMsg };
      }

      const validImg = ogImage && safeHttpUrlSchema.safeParse(ogImage).success ? ogImage : undefined;
      return {
        fetched: true,
        postUrl: input.postUrl,
        ...(ogTitle ? { authorName: ogTitle.slice(0, 120) } : {}),
        ...(ogDesc ? { caption: ogDesc.slice(0, 4000) } : {}),
        ...(validImg ? { imageUrl: validImg } : {}),
      };
    } catch {
      return { fetched: false, postUrl: input.postUrl, message: fallbackMsg };
    }
  }

  async publishFacebookPostToPage(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    input: PublishFacebookPostInput,
  ): Promise<{ page: PageRecord; block: PageBlock }> {
    const site = await this.sitesRepo.findById(tenantId, siteId);
    if (!site) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }

    const existingPage = await this.pagesRepo.findById(tenantId, input.pageId);
    if (!existingPage || existingPage.siteId !== siteId) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }

    const blockProps: Record<string, unknown> = {
      authorName: input.authorName,
      postUrl: input.postUrl,
      caption: input.caption,
      ...(input.heading ? { heading: input.heading } : {}),
      ...(input.authorAvatarUrl ? { authorAvatarUrl: input.authorAvatarUrl } : {}),
      ...(input.publishedDate ? { publishedDate: input.publishedDate } : {}),
      ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      ...(input.imageAlt ? { imageAlt: input.imageAlt } : {}),
      ...(input.ctaLabel ? { ctaLabel: input.ctaLabel } : {}),
      ...(input.displayStyle ? { displayStyle: input.displayStyle } : {}),
    };

    const newBlock: PageBlock = {
      id: `facebook_post_${crypto.randomUUID().slice(0, 8)}`,
      type: 'facebook_post',
      props: blockProps,
    };

    const currentBlocks = [...existingPage.blocks];
    if (input.position === 'top') {
      currentBlocks.unshift(newBlock);
    } else if (input.position === 'after_hero') {
      const insertAt = currentBlocks[0]?.type === 'hero' ? 1 : 0;
      currentBlocks.splice(insertAt, 0, newBlock);
    } else {
      const last = currentBlocks.at(-1);
      if (last?.type === 'footer') {
        currentBlocks.splice(currentBlocks.length - 1, 0, newBlock);
      } else {
        currentBlocks.push(newBlock);
      }
    }

    const validatedBlocks = pageBlocksArraySchema.parse(currentBlocks);
    await this.governanceRepo.recordPageRevision({
      tenantId,
      pageId: existingPage.id,
      blocks: existingPage.blocks,
      createdBy: actorUserId,
    });

    const updated = await this.pagesRepo.update(tenantId, existingPage.id, actorUserId, {
      blocks: validatedBlocks,
    });
    if (!updated) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }

    let finalPage = updated;
    if (input.publishNow) {
      const published = await this.pagesRepo.publishPage(tenantId, existingPage.id, actorUserId);
      if (published) {
        finalPage = published;
      }
    }

    return {
      page: finalPage,
      block: newBlock,
    };
  }
}
