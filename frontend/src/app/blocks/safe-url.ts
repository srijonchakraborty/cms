export function safeHref(value: unknown): string {
  if (typeof value !== 'string') {
    return '#';
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return '#';
  }
  if ((trimmed.startsWith('/') && !trimmed.startsWith('//')) || trimmed.startsWith('#')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    ) {
      return trimmed;
    }
  } catch {
    return '#';
  }
  return '#';
}

export function safeImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return value.trim();
    }
  } catch {
    return null;
  }
  return null;
}

const FACEBOOK_HOSTNAMES = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'mbasic.facebook.com',
  'fb.com',
  'www.fb.com',
  'fb.watch',
]);

export function safeFacebookHref(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  try {
    const parsed = new URL(value.trim());
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      FACEBOOK_HOSTNAMES.has(parsed.hostname.toLowerCase())
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}
