import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';
import {
  decryptSecret,
  encryptSecret,
  hashWebhookToken,
  resolveFcVaultKey,
  verifyWebhookToken,
} from '../src/modules/fcommerce/crypto.service.js';

const BASE_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  PORT: '3000',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'a'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

describe('F-Commerce env & AES-256-GCM crypto vault', () => {
  it('validates valid 64-hex FC_KEYS_ENCRYPTION_KEY and rejects malformed keys', () => {
    const validKey = 'ab'.repeat(32);
    const parsed = parseEnv({ ...BASE_ENV, FC_KEYS_ENCRYPTION_KEY: validKey });
    expect(parsed.FC_KEYS_ENCRYPTION_KEY).toBe(validKey);

    expect(() => parseEnv({ ...BASE_ENV, FC_KEYS_ENCRYPTION_KEY: 'too-short' })).toThrow(
      /FC_KEYS_ENCRYPTION_KEY/,
    );
  });

  it('requires explicit FC_KEYS_ENCRYPTION_KEY in production but derives dev fallback in test', () => {
    const devEnv = parseEnv(BASE_ENV);
    const devKey = resolveFcVaultKey(devEnv);
    expect(devKey.length).toBe(32);

    const prodEnv = parseEnv({ ...BASE_ENV, NODE_ENV: 'production' });
    expect(() => resolveFcVaultKey(prodEnv)).toThrow(/FC_KEYS_ENCRYPTION_KEY/);
  });

  it('round-trips secrets via AES-256-GCM with unique IVs and rejects tampered ciphertexts', () => {
    const key = resolveFcVaultKey(
      parseEnv({ ...BASE_ENV, FC_KEYS_ENCRYPTION_KEY: '0123456789abcdef'.repeat(4) }),
    );
    const plaintext = 'steadfast_live_secret_99182';

    const enc1 = encryptSecret(plaintext, key);
    const enc2 = encryptSecret(plaintext, key);

    expect(enc1).not.toBe(enc2);
    expect(enc1).not.toContain(plaintext);
    expect(decryptSecret(enc1, key)).toBe(plaintext);
    expect(decryptSecret(enc2, key)).toBe(plaintext);

    const tampered = `${enc1.slice(0, -2)}00`;
    expect(() => decryptSecret(tampered, key)).toThrow(/Failed to decrypt/);
    expect(() => decryptSecret('invalid-payload', key)).toThrow(/format is invalid/);
  });

  it('hashes and verifies webhook Bearer tokens using constant-time comparison', () => {
    const token = 'whsec_test_bearer_token_12345';
    const hash = hashWebhookToken(token);

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyWebhookToken(token, hash)).toBe(true);
    expect(verifyWebhookToken('whsec_wrong_token', hash)).toBe(false);
    expect(verifyWebhookToken(token, 'not-a-hash')).toBe(false);
  });
});
