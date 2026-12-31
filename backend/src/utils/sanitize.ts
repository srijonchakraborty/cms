import sanitizeHtml from 'sanitize-html';
import { z } from 'zod';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'a',
];

export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesAppliedToAttributes: ['href'],
    transformTags: {
      a: (_tagName, attribs) => {
        const nextAttribs: Record<string, string> = {};
        if (attribs['href']) {
          nextAttribs['href'] = attribs['href'];
        }
        if (attribs['target'] === '_blank') {
          nextAttribs['target'] = '_blank';
          nextAttribs['rel'] = 'noopener noreferrer';
        }
        return { tagName: 'a', attribs: nextAttribs };
      },
    },
  }).trim();
}

export function isSafeHref(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return false;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  if (trimmed.startsWith('#')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const safeHrefSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(isSafeHref, 'URL must be a relative path or http(s)/mailto link');

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(isSafeHttpUrl, 'URL must use http or https protocol');

export const safeHexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code like #2563eb');

export const localeCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z]{2,3}$|^[a-z]{2,3}-[a-z0-9]{2,4}$/, 'Locale code must look like en, bn, or en-us');
