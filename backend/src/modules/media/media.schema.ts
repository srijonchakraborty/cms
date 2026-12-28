import { z } from 'zod';

export const mediaFolderSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^\/[a-zA-Z0-9/_-]*$/, 'Folder must start with / and contain safe path characters')
  .refine((v) => !v.includes('..') && !v.includes('//'), 'Invalid folder path');

export const mediaSiteParamSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
});

export const mediaIdParamSchema = z.object({
  id: z.string().uuid('Invalid media ID'),
});

export const listMediaQuerySchema = z.object({
  folder: mediaFolderSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const uploadMediaBodySchema = z
  .object({
    folder: mediaFolderSchema.default('/'),
    altText: z.string().trim().max(300).default(''),
  })
  .strict();

export const updateMediaSchema = z
  .object({
    folder: mediaFolderSchema.optional(),
    altText: z.string().trim().max(300).optional(),
  })
  .strict();

export type ListMediaQuery = z.infer<typeof listMediaQuerySchema>;
export type UploadMediaBody = z.infer<typeof uploadMediaBodySchema>;
export type UpdateMediaInput = z.infer<typeof updateMediaSchema>;
