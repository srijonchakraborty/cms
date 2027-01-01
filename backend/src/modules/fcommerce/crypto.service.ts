import crypto from 'node:crypto';
import type { Env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';

const CIPHER_PREFIX = 'v1';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const HEX_64_REGEX = /^[0-9a-fA-F]{64}$/;

/** Resolves the 32-byte master key for encrypting tenant courier API keys. */
export function resolveFcVaultKey(env: Pick<Env, 'NODE_ENV' | 'JWT_SECRET' | 'FC_KEYS_ENCRYPTION_KEY'>): Buffer {
  if (env.FC_KEYS_ENCRYPTION_KEY) {
    if (!HEX_64_REGEX.test(env.FC_KEYS_ENCRYPTION_KEY)) {
      throw new AppError(500, 'CONFIG_ERROR', 'FC_KEYS_ENCRYPTION_KEY must be a 64-char hex key');
    }
    return Buffer.from(env.FC_KEYS_ENCRYPTION_KEY, 'hex');
  }

  if (env.NODE_ENV === 'production') {
    throw new AppError(
      500,
      'CONFIG_ERROR',
      'FC_KEYS_ENCRYPTION_KEY must be configured in production',
    );
  }

  return crypto
    .createHash('sha256')
    .update(`fc-vault-dev-fallback:${env.JWT_SECRET}`, 'utf8')
    .digest();
}

/** Encrypts a sensitive courier credential using authenticated AES-256-GCM. */
export function encryptSecret(plaintext: string, masterKey: Buffer): string {
  if (!plaintext) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Secret value cannot be empty');
  }
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, masterKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${CIPHER_PREFIX}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/** Decrypts and authenticates an AES-256-GCM credential payload. */
export function decryptSecret(payload: string, masterKey: Buffer): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) {
    throw new AppError(500, 'CRYPTO_ERROR', 'Stored credential format is invalid');
  }

  const [, ivHex, tagHex, ciphertextHex] = parts;
  if (!ivHex || !tagHex || !ciphertextHex) {
    throw new AppError(500, 'CRYPTO_ERROR', 'Stored credential payload is incomplete');
  }

  try {
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(tagHex, 'hex');
    const ciphertext = Buffer.from(ciphertextHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, masterKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    throw new AppError(500, 'CRYPTO_ERROR', 'Failed to decrypt stored credential');
  }
}

/** Computes a SHA-256 digest for per-shop webhook Bearer tokens. */
export function hashWebhookToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

/** Compares an incoming raw webhook Bearer token with a stored SHA-256 hash in constant time. */
export function verifyWebhookToken(rawToken: string, storedHashHex: string): boolean {
  if (!rawToken || !storedHashHex || !HEX_64_REGEX.test(storedHashHex)) {
    return false;
  }
  const actualHash = crypto.createHash('sha256').update(rawToken, 'utf8').digest();
  const expectedHash = Buffer.from(storedHashHex, 'hex');
  if (actualHash.length !== expectedHash.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualHash, expectedHash);
}
