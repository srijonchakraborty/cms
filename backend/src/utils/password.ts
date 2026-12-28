import argon2 from 'argon2';
import crypto from 'node:crypto';

// Pre-computed dummy argon2id hash used to equalize timing when a login email does not exist
const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHR2YWx1ZTEyMw$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export async function hashPassword(plainText: string): Promise<string> {
  return argon2.hash(plainText, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, plainText: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainText);
  } catch {
    return false;
  }
}

export async function verifyDummyPassword(plainText: string): Promise<void> {
  await verifyPassword(DUMMY_ARGON2_HASH, plainText);
}

export function generateRandomToken(byteLength = 48): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
