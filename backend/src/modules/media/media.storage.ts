import crypto from 'node:crypto';
import type { AllowedMediaMimeType } from '../../utils/file-validation.js';

export interface UploadMediaPayload {
  buffer: Buffer;
  mimeType: AllowedMediaMimeType;
  publicId: string;
}

export interface UploadedMediaResult {
  url: string;
  publicId: string;
}

export interface MediaStorageProvider {
  upload(payload: UploadMediaPayload): Promise<UploadedMediaResult>;
  delete(publicId: string): Promise<void>;
}

export function buildResizedImageUrl(url: string, width: number, height?: number): string {
  const marker = '/upload/';
  const idx = url.indexOf(marker);
  if (idx === -1) {
    return url;
  }
  const transforms = height
    ? `w_${width},h_${height},c_fill,f_auto,q_auto`
    : `w_${width},c_limit,f_auto,q_auto`;
  return `${url.slice(0, idx + marker.length)}${transforms}/${url.slice(idx + marker.length)}`;
}

interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

function parseCloudinaryUrl(rawUrl: string): CloudinaryConfig | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'cloudinary:' || !parsed.hostname) {
      return null;
    }
    return {
      cloudName: parsed.hostname,
      apiKey: decodeURIComponent(parsed.username),
      apiSecret: decodeURIComponent(parsed.password),
    };
  } catch {
    return null;
  }
}

export class CloudinaryMediaStorage implements MediaStorageProvider {
  private readonly config: CloudinaryConfig | null;

  constructor(cloudinaryUrl?: string) {
    this.config = cloudinaryUrl ? parseCloudinaryUrl(cloudinaryUrl) : null;
  }

  async upload(payload: UploadMediaPayload): Promise<UploadedMediaResult> {
    if (!this.config || this.config.cloudName.startsWith('fake_')) {
      throw new Error('CLOUDINARY_NOT_CONFIGURED');
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `public_id=${payload.publicId}&timestamp=${timestamp}${this.config.apiSecret}`;
    const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

    const form = new FormData();
    const blob = new Blob([new Uint8Array(payload.buffer)], { type: payload.mimeType });
    form.append('file', blob, 'upload');
    form.append('public_id', payload.publicId);
    form.append('timestamp', String(timestamp));
    form.append('api_key', this.config.apiKey);
    form.append('signature', signature);

    const resourceType = payload.mimeType === 'application/pdf' ? 'raw' : 'image';
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.config.cloudName)}/${resourceType}/upload`,
      {
        method: 'POST',
        body: form,
      },
    );

    if (!response.ok) {
      throw new Error(`Cloudinary upload failed with status ${response.status}`);
    }

    const json = (await response.json()) as { secure_url?: string; public_id?: string };
    if (!json.secure_url || !json.public_id) {
      throw new Error('Invalid Cloudinary upload response');
    }

    return {
      url: json.secure_url,
      publicId: json.public_id,
    };
  }

  async delete(publicId: string): Promise<void> {
    if (!this.config || this.config.cloudName.startsWith('fake_')) {
      return;
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${this.config.apiSecret}`;
    const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

    const form = new FormData();
    form.append('public_id', publicId);
    form.append('timestamp', String(timestamp));
    form.append('api_key', this.config.apiKey);
    form.append('signature', signature);

    await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.config.cloudName)}/image/destroy`,
      {
        method: 'POST',
        body: form,
      },
    );
  }
}
