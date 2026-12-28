import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

const validEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  PORT: '3000',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_test',
  JWT_SECRET: 'a'.repeat(48),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  FRONTEND_URL: 'http://localhost:4200',
};

describe('parseEnv', () => {
  it('parses a valid environment configuration', () => {
    const parsed = parseEnv(validEnv);
    expect(parsed.NODE_ENV).toBe('test');
    expect(parsed.PORT).toBe(3000);
    expect(parsed.FRONTEND_URL).toBe('http://localhost:4200');
  });

  it('rejects missing DATABASE_URL', () => {
    const { DATABASE_URL: _removed, ...rest } = validEnv;
    expect(() => parseEnv(rest)).toThrow(/DATABASE_URL/);
  });

  it('rejects short JWT_SECRET', () => {
    expect(() => parseEnv({ ...validEnv, JWT_SECRET: 'too-short' })).toThrow(/JWT_SECRET/);
  });

  it('rejects invalid FRONTEND_URL', () => {
    expect(() => parseEnv({ ...validEnv, FRONTEND_URL: 'not-a-url' })).toThrow(/FRONTEND_URL/);
  });
});
