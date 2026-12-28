import { AppError } from '../../middleware/error-handler.js';
import type {
  AuditLogRecord,
  GovernanceRepository,
  PageRevisionRecord,
  TrashPageSummary,
  TrashSiteSummary,
} from './governance.repository.js';
import type { ListAuditLogsQuery } from './governance.schema.js';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export class GovernanceService {
  constructor(private readonly repo: GovernanceRepository) {}

  async listPageRevisions(tenantId: string, pageId: string): Promise<PageRevisionRecord[]> {
    const revisions = await this.repo.listPageRevisions(tenantId, pageId);
    if (!revisions) {
      throw new AppError(404, 'PAGE_NOT_FOUND', 'Page not found');
    }
    return revisions;
  }

  async restorePageRevision(
    tenantId: string,
    pageId: string,
    revisionId: string,
    actorUserId: string,
  ): Promise<{ pageId: string; blocks: unknown[] }> {
    const restored = await this.repo.restorePageRevision({
      tenantId,
      pageId,
      revisionId,
      actorUserId,
    });
    if (!restored) {
      throw new AppError(404, 'REVISION_NOT_FOUND', 'Page revision not found');
    }
    return restored;
  }

  async listTrash(
    tenantId: string,
  ): Promise<{ sites: TrashSiteSummary[]; pages: TrashPageSummary[] }> {
    return this.repo.listTrash(tenantId);
  }

  async restoreSite(tenantId: string, siteId: string, actorUserId: string): Promise<void> {
    try {
      const ok = await this.repo.restoreSite(tenantId, siteId, actorUserId);
      if (!ok) {
        throw new AppError(404, 'SITE_NOT_FOUND', 'Deleted site not found');
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'TENANT_SITE_LIMIT_REACHED') {
        throw new AppError(403, 'TENANT_LIMIT_REACHED', 'Tenant site limit reached');
      }
      throw err;
    }
  }

  async restorePage(tenantId: string, pageId: string, actorUserId: string): Promise<void> {
    try {
      const ok = await this.repo.restorePage(tenantId, pageId, actorUserId);
      if (!ok) {
        throw new AppError(404, 'PAGE_NOT_FOUND', 'Deleted page not found');
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'PARENT_SITE_DELETED') {
        throw new AppError(400, 'PARENT_SITE_DELETED', 'Restore the parent site before restoring this page');
      }
      throw err;
    }
  }

  async purgeExpiredTrash(now: Date = new Date()): Promise<{ deletedSites: number; deletedPages: number }> {
    const cutoff = new Date(now.getTime() - THIRTY_DAYS_MS);
    return this.repo.purgeExpiredTrash(cutoff);
  }

  async listAuditLogs(
    tenantId: string,
    query: ListAuditLogsQuery,
  ): Promise<{ items: AuditLogRecord[]; total: number; page: number; limit: number }> {
    const offset = (query.page - 1) * query.limit;
    const { items, total } = await this.repo.listAuditLogs(tenantId, {
      entity: query.entity,
      action: query.action,
      limit: query.limit,
      offset,
    });
    return { items, total, page: query.page, limit: query.limit };
  }
}
