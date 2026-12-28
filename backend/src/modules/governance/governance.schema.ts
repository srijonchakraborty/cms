import { z } from 'zod';

export const revisionParamsSchema = z.object({
  id: z.string().uuid('Invalid page ID'),
  revisionId: z.string().uuid('Invalid revision ID'),
});

export const listAuditLogsQuerySchema = z.object({
  entity: z.string().trim().min(1).max(60).optional(),
  action: z.string().trim().min(1).max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
