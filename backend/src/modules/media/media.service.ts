import crypto from 'node:crypto';
import { AppError } from '../../middleware/error-handler.js';
import { detectAllowedFileType, MAX_MEDIA_FILE_BYTES } from '../../utils/file-validation.js';
import type { MediaRecord, MediaRepository } from './media.repository.js';
import type { ListMediaQuery, UpdateMediaInput, UploadMediaBody } from './media.schema.js';
import { buildResizedImageUrl, type MediaStorageProvider } from './media.storage.js';

export interface MediaResponseDto extends MediaRecord {
  variants?: {
    thumbnailUrl: string;
    mediumUrl: string;
  };
}

function toMediaDto(record: MediaRecord): MediaResponseDto {
  const isImage = record.mimeType.startsWith('image/');
  return {
    ...record,
    ...(isImage
      ? {
          variants: {
            thumbnailUrl: buildResizedImageUrl(record.url, 320, 240),
            mediumUrl: buildResizedImageUrl(record.url, 960),
          },
        }
      : {}),
  };
}

export class MediaService {
  constructor(
    private readonly repo: MediaRepository,
    private readonly storage: MediaStorageProvider,
  ) {}

  async listSiteMedia(
    tenantId: string,
    siteId: string,
    query: ListMediaQuery,
  ): Promise<{ items: MediaResponseDto[]; total: number; page: number; limit: number }> {
    const exists = await this.repo.siteExistsForTenant(tenantId, siteId);
    if (!exists) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }

    const offset = (query.page - 1) * query.limit;
    const { items, total } = await this.repo.listBySite(tenantId, siteId, {
      folder: query.folder,
      limit: query.limit,
      offset,
    });
    return { items: items.map(toMediaDto), total, page: query.page, limit: query.limit };
  }

  async uploadMedia(
    tenantId: string,
    siteId: string,
    actorUserId: string,
    fileBuffer: Buffer | undefined,
    body: UploadMediaBody,
  ): Promise<MediaResponseDto> {
    if (!fileBuffer || fileBuffer.length === 0) {
      throw new AppError(400, 'FILE_REQUIRED', 'A valid file is required');
    }
    if (fileBuffer.length > MAX_MEDIA_FILE_BYTES) {
      throw new AppError(413, 'FILE_TOO_LARGE', 'Uploaded file exceeds the 5 MB limit');
    }

    const detected = detectAllowedFileType(fileBuffer);
    if (!detected) {
      throw new AppError(
        400,
        'UNSUPPORTED_FILE_TYPE',
        'Only JPEG, PNG, GIF, WebP images and PDF documents are allowed',
      );
    }

    const siteExists = await this.repo.siteExistsForTenant(tenantId, siteId);
    if (!siteExists) {
      throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
    }

    const quota = await this.repo.getTenantStorageQuota(tenantId);
    if (!quota) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Tenant not found');
    }
    if (quota.storageUsedBytes + fileBuffer.length > quota.maxStorageBytes) {
      throw new AppError(403, 'TENANT_STORAGE_LIMIT_REACHED', 'Tenant storage limit exceeded');
    }

    const generatedPublicId = `cms/${tenantId}/${siteId}/${crypto.randomUUID()}.${detected.extension}`;
    const uploaded = await this.storage.upload({
      buffer: fileBuffer,
      mimeType: detected.mimeType,
      publicId: generatedPublicId,
    });

    const record = await this.repo.create({
      tenantId,
      siteId,
      actorUserId,
      folder: body.folder,
      altText: body.altText,
      url: uploaded.url,
      publicId: uploaded.publicId,
      mimeType: detected.mimeType,
      sizeBytes: fileBuffer.length,
    });

    return toMediaDto(record);
  }

  async updateMedia(
    tenantId: string,
    mediaId: string,
    actorUserId: string,
    input: UpdateMediaInput,
  ): Promise<MediaResponseDto> {
    const updated = await this.repo.update(tenantId, mediaId, actorUserId, input);
    if (!updated) {
      throw new AppError(404, 'MEDIA_NOT_FOUND', 'Media item not found');
    }
    return toMediaDto(updated);
  }

  async deleteMedia(tenantId: string, mediaId: string, actorUserId: string): Promise<void> {
    const removed = await this.repo.delete(tenantId, mediaId, actorUserId);
    if (!removed) {
      throw new AppError(404, 'MEDIA_NOT_FOUND', 'Media item not found');
    }
    await this.storage.delete(removed.publicId);
  }
}
