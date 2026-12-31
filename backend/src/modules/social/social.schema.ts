import { z } from 'zod';
import { safeHttpUrlSchema } from '../../utils/sanitize.js';
import { safeFacebookUrlSchema } from '../pages/blocks.schema.js';

export const socialSiteIdParamSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
});

export const facebookPreviewSchema = z
  .object({
    postUrl: safeFacebookUrlSchema,
  })
  .strict();

export const publishFacebookPostSchema = z
  .object({
    pageId: z.string().uuid('Invalid page ID'),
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
    position: z.enum(['top', 'after_hero', 'bottom']).default('after_hero'),
    publishNow: z.boolean().default(true),
  })
  .strict();

export type FacebookPreviewInput = z.infer<typeof facebookPreviewSchema>;
export type PublishFacebookPostInput = z.infer<typeof publishFacebookPostSchema>;
