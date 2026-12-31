import { AppError } from '../../middleware/error-handler.js';
import type { CategoriesRepository, CategoryRecord } from './categories.repository.js';
import type { CreateCategoryInput, UpdateCategoryInput } from './categories.schema.js';

export class CategoriesService {
  constructor(private readonly repo: CategoriesRepository) {}

  async listSiteCategories(tenantId: string, siteId: string): Promise<CategoryRecord[]> {
    const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
    if (!exists) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }
    return this.repo.listBySite(tenantId, siteId);
  }

  async createCategory(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    input: CreateCategoryInput,
  ): Promise<CategoryRecord> {
    const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
    if (!exists) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }

    const existingSlug = await this.repo.findBySiteAndSlug(tenantId, siteId, input.slug);
    if (existingSlug) {
      throw new AppError(409, 'CATEGORY_SLUG_TAKEN', 'Category slug already exists for this site');
    }

    return this.repo.create({
      tenantId,
      siteId,
      actorUserId,
      name: input.name,
      slug: input.slug,
      description: input.description ?? '',
      translations: input.translations ?? {},
      sortOrder: input.sortOrder ?? 0,
    });
  }

  async updateCategory(
    tenantId: string,
    categoryId: string,
    actorUserId: string,
    input: UpdateCategoryInput,
  ): Promise<CategoryRecord> {
    const current = await this.repo.findById(tenantId, categoryId);
    if (!current) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }

    if (input.slug && input.slug !== current.slug) {
      const conflict = await this.repo.findBySiteAndSlug(
        tenantId,
        current.siteId,
        input.slug,
        current.id,
      );
      if (conflict) {
        throw new AppError(409, 'CATEGORY_SLUG_TAKEN', 'Category slug already exists for this site');
      }
    }

    const updated = await this.repo.update(tenantId, categoryId, actorUserId, input);
    if (!updated) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
    return updated;
  }

  async deleteCategory(tenantId: string, categoryId: string, actorUserId: string): Promise<void> {
    const deleted = await this.repo.delete(tenantId, categoryId, actorUserId);
    if (!deleted) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
  }
}
