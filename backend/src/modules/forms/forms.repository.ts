import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { withDbRetry, type Database } from '../../db/client.js';
import { formSubmissions, pages, sites } from '../../db/schema.js';
import { withTenantFilter, withTenantTransaction } from '../../db/tenant-scope.js';

export interface FormSubmissionRecord {
  id: string;
  tenantId: string;
  siteId: string;
  formKey: string;
  data: Record<string, unknown>;
  ipHash: string;
  createdAt: Date;
}

export interface PublishedFormTarget {
  tenantId: string;
  siteId: string;
  contactEmail?: string;
}

export interface FormsRepository {
  findPublishedFormTarget(siteSlug: string, formKey: string): Promise<PublishedFormTarget | null>;
  createSubmission(params: {
    tenantId: string;
    siteId: string;
    formKey: string;
    data: Record<string, string>;
    ipHash: string;
  }): Promise<FormSubmissionRecord>;
  siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean>;
  listSubmissions(
    tenantId: string,
    siteId: string,
    filters: { formKey?: string; limit: number; offset: number },
  ): Promise<{ items: FormSubmissionRecord[]; total: number }>;
}

export class DrizzleFormsRepository implements FormsRepository {
  constructor(private readonly db: Database) {}

  async findPublishedFormTarget(
    siteSlug: string,
    formKey: string,
  ): Promise<PublishedFormTarget | null> {
    return withDbRetry(async () => {
      const siteRows = await this.db
        .select({
          id: sites.id,
          tenantId: sites.tenantId,
          settings: sites.settings,
        })
        .from(sites)
        .where(and(eq(sites.slug, siteSlug), eq(sites.isPublished, true), isNull(sites.deletedAt)))
        .limit(1);

      const site = siteRows[0];
      if (!site) {
        return null;
      }

      const publishedPages = await this.db
        .select({ publishedBlocks: pages.publishedBlocks })
        .from(pages)
        .where(
          and(
            eq(pages.siteId, site.id),
            eq(pages.status, 'published'),
            isNull(pages.deletedAt),
          ),
        );

      const hasMatchingForm = publishedPages.some((p) =>
        p.publishedBlocks.some(
          (b) => b.type === 'contact_form' && b.props['formKey'] === formKey,
        ),
      );

      if (!hasMatchingForm) {
        return null;
      }

      return {
        tenantId: site.tenantId,
        siteId: site.id,
        contactEmail: site.settings.contactEmail,
      };
    });
  }

  async createSubmission(params: {
    tenantId: string;
    siteId: string;
    formKey: string;
    data: Record<string, string>;
    ipHash: string;
  }): Promise<FormSubmissionRecord> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, params.tenantId, async (tx) => {
        const inserted = await tx
          .insert(formSubmissions)
          .values({
            tenantId: params.tenantId,
            siteId: params.siteId,
            formKey: params.formKey,
            data: params.data,
            ipHash: params.ipHash,
          })
          .returning();

        const created = inserted[0];
        if (!created) {
          throw new Error('Failed to store form submission');
        }
        return created;
      }),
    );
  }

  async siteExistsForTenant(tenantId: string, siteId: string): Promise<boolean> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const rows = await tx
          .select({ id: sites.id })
          .from(sites)
          .where(withTenantFilter(sites, tenantId, and(eq(sites.id, siteId), isNull(sites.deletedAt))))
          .limit(1);
        return rows.length > 0;
      }),
    );
  }

  async listSubmissions(
    tenantId: string,
    siteId: string,
    filters: { formKey?: string; limit: number; offset: number },
  ): Promise<{ items: FormSubmissionRecord[]; total: number }> {
    return withDbRetry(() =>
      withTenantTransaction(this.db, tenantId, async (tx) => {
        const extra = filters.formKey
          ? and(eq(formSubmissions.siteId, siteId), eq(formSubmissions.formKey, filters.formKey))
          : eq(formSubmissions.siteId, siteId);
        const whereClause = withTenantFilter(formSubmissions, tenantId, extra);

        const [items, totalRows] = await Promise.all([
          tx
            .select()
            .from(formSubmissions)
            .where(whereClause)
            .orderBy(desc(formSubmissions.createdAt))
            .limit(filters.limit)
            .offset(filters.offset),
          tx.select({ total: count() }).from(formSubmissions).where(whereClause),
        ]);
        return { items, total: totalRows[0]?.total ?? 0 };
      }),
    );
  }
}
