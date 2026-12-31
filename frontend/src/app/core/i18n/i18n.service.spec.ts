import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { I18nService } from './i18n.service';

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
  });
});
