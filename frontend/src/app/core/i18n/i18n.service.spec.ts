import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { I18nService } from './i18n.service';
import { BN_MESSAGES } from './locales/bn';
import { EN_MESSAGES } from './locales/en';

describe('I18nService', () => {
  it('switches between English and Bangla and supports registering future languages', () => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(I18nService);
    const doc = TestBed.inject(DOCUMENT);

    expect(i18n.locale()).toBe('en');
    expect(i18n.t('nav.sites')).toBe('Sites');

    i18n.setLocale('bn', false);
    expect(i18n.locale()).toBe('bn');
    expect(i18n.t('nav.sites')).toBe('ওয়েবসাইটসমূহ');
    expect(doc.documentElement.lang).toBe('bn');

    // Dynamically register a future language (Arabic RTL)
    i18n.registerLocale(
      { code: 'ar', name: 'Arabic', nativeName: 'العربية', dir: 'rtl' },
      { 'nav.sites': 'المواقع' },
    );
    i18n.setLocale('ar', false);
    expect(i18n.t('nav.sites')).toBe('المواقع');
    expect(doc.documentElement.dir).toBe('rtl');
    // Falls back to English for untranslated keys
    expect(i18n.t('nav.themes')).toBe('Themes');

    i18n.setLocale('en', false);
  });

  it('maintains 1:1 EN/BN dictionary parity across CMS and F-Commerce UI keys', () => {
    const enMap = new Map(Object.entries(EN_MESSAGES));
    const bnMap = new Map(Object.entries(BN_MESSAGES));
    const enKeys = [...enMap.keys()].sort();
    const bnKeys = [...bnMap.keys()].sort();

    expect(bnKeys).toEqual(enKeys);
    for (const key of enKeys) {
      expect((enMap.get(key) ?? '').trim().length).toBeGreaterThan(0);
      expect((bnMap.get(key) ?? '').trim().length).toBeGreaterThan(0);
    }

    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(I18nService);
    i18n.setLocale('bn', false);

    const sampleKeys = [
      'login.heading',
      'ws.giveFcMenu',
      'seo.title',
      'fc.bookSteadfast',
      'fc.advModalTitle',
      'forms.sendQuickOrder',
    ];
    for (const key of sampleKeys) {
      expect(i18n.t(key)).toBe(bnMap.get(key));
      expect(i18n.t(key)).not.toBe(key);
    }

    i18n.setLocale('en', false);
  });
});
