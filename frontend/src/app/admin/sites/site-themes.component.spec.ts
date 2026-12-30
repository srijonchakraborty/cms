import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { Site } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import {
  DEFAULT_THEMES,
  detectActiveThemeId,
  isHexColorDark,
} from '../../core/themes/theme-presets';
import { SiteThemesComponent } from './site-themes.component';

const sampleSite: Site = {
  id: 'site-1',
  tenantId: 'tenant-1',
  slug: 'maria-cake',
  title: 'Maria Cake',
  theme: {
    primaryColor: '#be185d',
    secondaryColor: '#4c1d3d',
    backgroundColor: '#fdf8f9',
    textColor: '#2b1720',
    fontFamily: 'Georgia, Cambria, serif',
    logoUrl: 'https://example.com/logo.png',
  },
  settings: {},
  isPublished: true,
  createdAt: '2026-12-30T00:00:00.000Z',
  updatedAt: '2026-12-30T00:00:00.000Z',
};

describe('Default themes & SiteThemesComponent', () => {
  it('defines 5 generic default themes with valid hex colors', () => {
    expect(DEFAULT_THEMES).toHaveLength(5);
    const hexRegex = /^#[0-9a-fA-F]{6}$/;
    for (const preset of DEFAULT_THEMES) {
      expect(preset.theme.primaryColor).toMatch(hexRegex);
      expect(preset.theme.secondaryColor).toMatch(hexRegex);
      expect(preset.theme.backgroundColor).toMatch(hexRegex);
      expect(preset.theme.textColor).toMatch(hexRegex);
      expect(preset.theme.fontFamily.length).toBeGreaterThan(0);
    }
    expect(detectActiveThemeId(sampleSite.theme)).toBe('patisserie-blush');
    expect(isHexColorDark('#0b1120')).toBe(true);
    expect(isHexColorDark('#fdf8f9')).toBe(false);
  });

  it('displays 5 themes, highlights the active theme, and activates a new theme preserving logoUrl', () => {
    const apiMock = {
      getSite: vi.fn(() => of(sampleSite)),
      listSites: vi.fn(() => of({ items: [sampleSite], total: 1 })),
      updateSite: vi.fn((_id: string, patch: Partial<Site>) =>
        of({ ...sampleSite, ...patch }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [SiteThemesComponent],
      providers: [
        provideRouter([]),
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: ActivatedRoute,
          useValue: {
            parent: { snapshot: { paramMap: convertToParamMap({ siteId: 'site-1' }) } },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(SiteThemesComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.themes).toHaveLength(5);
    expect(component.activeThemeId()).toBe('patisserie-blush');

    const midnight = DEFAULT_THEMES.find((t) => t.id === 'midnight-atelier');
    expect(midnight).toBeDefined();
    component.activateTheme(midnight!);

    expect(apiMock.updateSite).toHaveBeenCalledWith('site-1', {
      theme: {
        ...midnight!.theme,
        logoUrl: 'https://example.com/logo.png',
      },
    });
    expect(component.activeThemeId()).toBe('midnight-atelier');
  });
});
