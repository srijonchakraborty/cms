import crypto from 'node:crypto';
import type { Env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';
import type { FormSubmissionRecord, FormsRepository } from './forms.repository.js';
import type { ListSubmissionsQuery, SubmitFormInput } from './forms.schema.js';

export class FormsService {
  constructor(
    private readonly repo: FormsRepository,
    private readonly env: Pick<Env, 'JWT_SECRET'>,
  ) {}

  async submitPublicForm(
    siteSlug: string,
    formKey: string,
    clientIp: string,
    input: SubmitFormInput,
  ): Promise<{ submissionId: string; accepted: boolean }> {
    // Honeypot check: silently accept spam traps without persisting
    if (input._hp && input._hp.trim().length > 0) {
      return { submissionId: 'ignored', accepted: true };
    }

    const target = await this.repo.findPublishedFormTarget(siteSlug, formKey);
    if (!target) {
      throw new AppError(404, 'FORM_NOT_FOUND', 'Published form not found');
    }

    const ipHash = crypto
      .createHmac('sha256', this.env.JWT_SECRET)
      .update(clientIp)
      .digest('hex');

    const created = await this.repo.createSubmission({
      tenantId: target.tenantId,
      siteId: target.siteId,
      formKey,
      data: input.fields,
      ipHash,
    });

    return { submissionId: created.id, accepted: true };
  }

  async listSiteSubmissions(
    tenantId: string,
    siteId: string,
    query: ListSubmissionsQuery,
  ): Promise<{ items: FormSubmissionRecord[]; total: number; page: number; limit: number }> {
    const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
    if (!exists) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }

    const offset = (query.page - 1) * query.limit;
    const { items, total } = await this.repo.listSubmissions(tenantId, siteId, {
      formKey: query.formKey,
      limit: query.limit,
      offset,
    });

    return { items, total, page: query.page, limit: query.limit };
  }
}
