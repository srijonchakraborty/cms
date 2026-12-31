import { z } from 'zod';
import type { PageBlock } from '../../db/types.js';
import { safeHrefSchema, safeHttpUrlSchema, sanitizeRichText } from '../../utils/sanitize.js';

const blockIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Block ID must be alphanumeric with dashes/underscores');

const heroBlockSchema = z
  .object({
    id: blockIdSchema,
    type: z.literal('hero'),
    props: z
      .object({
        heading: z.string().trim().min(1).max(200),
        subheading: z.string().trim().max(500).optional(),
        ctaLabel: z.string().trim().max(80).optional(),
        ctaHref: safeHrefSchema.optional(),
        backgroundImageUrl: safeHttpUrlSchema.optional(),
        align: z.enum(['left', 'center']).optional(),
      })
      .strict(),
  })
  .strict();

const textBlockSchema = z
  .object({
    id: blockIdSchema,
    type: z.literal('text'),
    props: z
      .object({
        heading: z.string().trim().max(200).optional(),
        body: z
          .string()
          .max(50_000)
          .transform((val) => sanitizeRichText(val)),
      })
      .strict(),
  })
  .strict();

const imageBlockSchema = z
  .object({
    id: blockIdSchema,
    type: z.literal('image'),
    props: z
      .object({
        url: safeHttpUrlSchema,
        alt: z.string().trim().max(300),
        caption: z.string().trim().max(300).optional(),
        width: z.number().int().min(16).max(4000).optional(),
        height: z.number().int().min(16).max(4000).optional(),
      })
      .strict(),
  })
  .strict();

const galleryBlockSchema = z
  .object({
    id: blockIdSchema,
    type: z.literal('gallery'),
    props: z
      .object({
        heading: z.string().trim().max(200).optional(),
        showCategoryFilter: z.boolean().optional(),
        categories: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
        images: z
          .array(
            z
              .object({
                url: safeHttpUrlSchema,
                alt: z.string().trim().max(300),
                caption: z.string().trim().max(300).optional(),
                category: z.string().trim().max(80).optional(),
              })
              .strict(),
          )
          .max(24),
      })
      .strict(),
  })
  .strict();

const buttonBlockSchema = z
  .object({
    id: blockIdSchema,
    type: z.literal('button'),
    props: z
      .object({
        label: z.string().trim().min(1).max(120),
        subtitle: z.string().trim().max(240).optional(),
        href: safeHrefSchema,
        variant: z.enum(['primary', 'secondary', 'outline']).optional(),
        size: z.enum(['standard', 'large']).optional(),
        openInNewTab: z.boolean().optional(),
      })
      .strict(),
  })
  .strict();

const contactFormBlockSchema = z
  .object({
    id: blockIdSchema,
    type: z.literal('contact_form'),
    props: z
      .object({
        formKey: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .regex(/^[a-z0-9_-]+$/, 'formKey must be lowercase alphanumeric with dashes/underscores'),
        heading: z.string().trim().max(200).optional(),
        submitLabel: z.string().trim().max(60).optional(),
        referenceLabel: z.string().trim().max(160).optional(),
        referenceUrl: safeHrefSchema.optional(),
        referenceDescription: z.string().trim().max(300).optional(),
        referenceOpenInNewTab: z.boolean().optional(),
        fields: z
          .array(
            z
              .object({
                name: z
                  .string()
                  .trim()
                  .min(1)
                  .max(40)
                  .regex(/^[a-z0-9_]+$/),
                label: z.string().trim().min(1).max(80),
                type: z.enum(['text', 'email', 'textarea', 'url']),
                required: z.boolean().optional(),
              })
              .strict(),
          )
          .min(1)
          .max(15),
      })
      .strict(),
  })
  .strict();

const footerBlockSchema = z
  .object({
    id: blockIdSchema,
    type: z.literal('footer'),
    props: z
      .object({
        copyrightText: z.string().trim().min(1).max(200),
        links: z
          .array(
            z
              .object({
                label: z.string().trim().min(1).max(60),
                href: safeHrefSchema,
              })
              .strict(),
          )
          .max(12),
      })
      .strict(),
  })
  .strict();

const FACEBOOK_HOSTNAMES = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'mbasic.facebook.com',
  'fb.com',
  'www.fb.com',
  'fb.watch',
]);

export const safeFacebookUrlSchema = z
  .string()
  .trim()
  .max(2048, 'URL too long')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        FACEBOOK_HOSTNAMES.has(parsed.hostname.toLowerCase())
      );
    } catch {
      return false;
    }
  }, 'Must be a valid Facebook post or page URL (facebook.com / fb.com / fb.watch)');

const facebookPostBlockSchema = z
  .object({
    id: blockIdSchema,
    type: z.literal('facebook_post'),
    props: z
      .object({
        heading: z.string().trim().max(200).optional(),
        authorName: z.string().trim().min(1).max(120),
        authorAvatarUrl: safeHttpUrlSchema.optional(),
        postUrl: safeFacebookUrlSchema,
        publishedDate: z.string().trim().max(60).optional(),
        caption: z.string().trim().min(1).max(4000),
        imageUrl: safeHttpUrlSchema.optional(),
        imageAlt: z.string().trim().max(300).optional(),
        ctaLabel: z.string().trim().max(60).optional(),
        displayStyle: z.enum(['card', 'featured']).optional(),
      })
      .strict(),
  })
  .strict();

export const pageBlockSchema = z.discriminatedUnion('type', [
  heroBlockSchema,
  textBlockSchema,
  imageBlockSchema,
  galleryBlockSchema,
  buttonBlockSchema,
  contactFormBlockSchema,
  footerBlockSchema,
  facebookPostBlockSchema,
]);

export const pageBlocksArraySchema = z
  .array(pageBlockSchema)
  .max(100, 'A page cannot contain more than 100 blocks')
  .refine(
    (blocks) => {
      const ids = new Set(blocks.map((b) => b.id));
      return ids.size === blocks.length;
    },
    'Block IDs on a page must be unique',
  )
  .transform((blocks): PageBlock[] => blocks as unknown as PageBlock[]);
