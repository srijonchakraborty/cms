import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import type { LocaleMeta, RegisteredLocale, TranslationDictionary } from './i18n.types';
import { BN_MESSAGES } from './locales/bn';
import { EN_MESSAGES } from './locales/en';

const LOCALE_COOKIE = 'cms_ui_lang';

export const BUILTIN_LOCALES: readonly LocaleMeta[] = [
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'bn', name: 'Bangla', nativeName: 'বাংলা', dir: 'ltr' },
];

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly registry = signal<Map<string, RegisteredLocale>>(
    new Map([
      ['en', { meta: BUILTIN_LOCALES[0], messages: EN_MESSAGES }],
      ['bn', { meta: BUILTIN_LOCALES[1], messages: BN_MESSAGES }],
    ]),
  );

  readonly locale = signal<string>(this.readInitialLocale());

  readonly availableLocales = computed<LocaleMeta[]>(() =>
    [...this.registry().values()].map((entry) => entry.meta),
  );

  readonly activeMeta = computed<LocaleMeta>(() => {
    const code = this.locale();
    return this.registry().get(code)?.meta ?? BUILTIN_LOCALES[0];
  });

  /**
   * Registers a new language or extends an existing dictionary dynamically at runtime.
   */
  registerLocale(meta: LocaleMeta, messages: TranslationDictionary): void {
    const code = meta.code.trim().toLowerCase();
    if (!code) return;
    this.registry.update((prev) => {
      const next = new Map(prev);
      const existing = next.get(code);
      next.set(code, {
        meta: { ...meta, code },
        messages: existing ? { ...existing.messages, ...messages } : { ...messages },
      });
      return next;
    });
  }

  setLocale(rawCode: string, persist = true): void {
    const code = rawCode.trim().toLowerCase();
    if (!code) return;
    this.locale.set(code);
    const meta = this.registry().get(code)?.meta;
    if (this.document?.documentElement) {
      this.document.documentElement.lang = code;
      if (meta?.dir) {
        this.document.documentElement.dir = meta.dir;
      }
    }
    if (persist && isPlatformBrowser(this.platformId)) {
      this.document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(code)}; path=/; max-age=31536000; SameSite=Lax`;
    }
  }

  /**
   * Applies published CMS localization portal overrides for each locale at runtime.
   */
  applyRemoteCmsBundles(bundles: Record<string, Record<string, string>>): void {
    for (const [rawCode, messages] of Object.entries(bundles)) {
      const code = rawCode.trim().toLowerCase();
      if (!code || !messages) continue;
      const existingMeta = this.registry().get(code)?.meta;
      this.registerLocale(
        existingMeta ?? {
          code,
          name: code.toUpperCase(),
          nativeName: code.toUpperCase(),
          dir: 'ltr',
        },
        messages,
      );
    }
  }

  getBuiltInSeedEntries(scope: 'cms' | 'site'): Array<{
    key: string;
    description: string;
    values: Record<string, string>;
  }> {
    const enMap = new Map(Object.entries(EN_MESSAGES));
    const bnMap = new Map(Object.entries(BN_MESSAGES));
    const keys = [...enMap.keys()].filter((k) =>
      scope === 'site' ? k.startsWith('public.') : !k.startsWith('public.'),
    );
    return keys.map((key) => ({
      key,
      description: scope === 'site' ? 'Public website UI label' : 'CMS admin interface label',
      values: {
        en: enMap.get(key) ?? key,
        ...(bnMap.has(key) ? { bn: bnMap.get(key) ?? '' } : {}),
      },
    }));
  }

  t(key: string, localeOverride?: string): string {
    const code = (localeOverride ?? this.locale()).trim().toLowerCase();
    const reg = this.registry();
    const localizedDict = reg.get(code)?.messages;
    const localized = localizedDict ? new Map(Object.entries(localizedDict)).get(key) : undefined;
    if (localized !== undefined) return localized;
    const enDict = reg.get('en')?.messages;
    const fallback = enDict ? new Map(Object.entries(enDict)).get(key) : undefined;
    return fallback ?? key;
  }

  private readInitialLocale(): string {
    if (!isPlatformBrowser(this.platformId)) {
      return 'en';
    }
    const match = /(?:^|;\s*)cms_ui_lang=([^;]+)/.exec(this.document.cookie ?? '');
    if (!match?.[1]) return 'en';
    const decoded = decodeURIComponent(match[1]).trim().toLowerCase();
    return decoded || 'en';
  }
}
