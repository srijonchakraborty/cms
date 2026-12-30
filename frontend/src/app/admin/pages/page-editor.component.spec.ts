import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { Page } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { PageEditorComponent } from './page-editor.component';

const samplePage: Page = {
  id: 'page-1',
  tenantId: 'tenant-1',
  siteId: 'site-1',
  slug: 'home',
  title: 'Home',
  seoTitle: null,
  seoDescription: null,
  seoImageUrl: null,
  canonicalUrl: null,
  status: 'draft',
  sortOrder: 0,
  blocks: [{ id: 'hero_1', type: 'hero', props: { heading: 'Initial Hero' } }],
  publishedBlocks: [],
  publishAt: null,
  publishedAt: null,
  createdAt: '2026-12-28T00:00:00.000Z',
  updatedAt: '2026-12-28T00:00:00.000Z',
};

describe('PageEditorComponent', () => {
  function setup() {
    const apiMock = {
      getPage: vi.fn(() => of(samplePage)),
      getSite: vi.fn(() =>
        of({
          id: 'site-1',
          tenantId: 'tenant-1',
          slug: 'demo-site',
          title: 'Demo Site',
          theme: {
            primaryColor: '#be185d',
            secondaryColor: '#4c1d3d',
            backgroundColor: '#fdf8f9',
            textColor: '#2b1720',
            fontFamily: 'Georgia, Cambria, serif',
          },
          settings: {},
          isPublished: true,
          createdAt: '2026-12-28T00:00:00.000Z',
          updatedAt: '2026-12-28T00:00:00.000Z',
        }),
      ),
      updateSite: vi.fn((_id: string, patch: Record<string, unknown>) =>
        of({
          id: 'site-1',
          tenantId: 'tenant-1',
          slug: 'demo-site',
          title: 'Demo Site',
          theme: (patch['theme'] as Record<string, unknown>) ?? {},
          settings: {},
          isPublished: true,
          createdAt: '2026-12-28T00:00:00.000Z',
          updatedAt: '2026-12-28T00:00:00.000Z',
        }),
      ),
      updatePage: vi.fn((_id: string, patch: Partial<Page>) =>
        of({ ...samplePage, ...patch }),
      ),
      publishPage: vi.fn(() => of({ ...samplePage, status: 'published' as const })),
      listRevisions: vi.fn(() => of([])),
      listMedia: vi.fn(() => of({ items: [], total: 0 })),
    };

    TestBed.configureTestingModule({
      imports: [PageEditorComponent],
      providers: [
        provideRouter([]),
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'page-1' } } },
        },
      ],
    });

    const fixture = TestBed.createComponent(PageEditorComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, apiMock };
  }

  it('adds blocks, reorders them, supports undo/redo, and tracks unsaved dirty state', () => {
    const { component, apiMock } = setup();

    expect(component.blocks()).toHaveLength(1);
    expect(component.hasUnsavedChanges()).toBe(false);

    // Add a text block
    component.addBlock('text');
    expect(component.blocks()).toHaveLength(2);
    expect(component.blocks()[1]?.type).toBe('text');
    expect(component.hasUnsavedChanges()).toBe(true);

    // Reorder text block above hero
    component.moveBlock(1, -1);
    expect(component.blocks()[0]?.type).toBe('text');
    expect(component.blocks()[1]?.type).toBe('hero');

    // Undo reorder -> hero back on top, then redo -> text back on top
    component.undo();
    expect(component.blocks()[0]?.type).toBe('hero');
    expect(component.blocks()[1]?.type).toBe('text');

    component.redo();
    expect(component.blocks()[0]?.type).toBe('text');
    expect(component.blocks()[1]?.type).toBe('hero');

    // Save draft clears dirty flag
    component.saveDraft();
    expect(apiMock.updatePage).toHaveBeenCalledTimes(1);
    expect(component.hasUnsavedChanges()).toBe(false);

    // Remove second block
    component.removeBlock(1);
    expect(component.blocks()).toHaveLength(1);
  });

  it('duplicates blocks, inserts at a specific index, filters palette, and switches viewport', () => {
    const { component } = setup();

    component.duplicateBlock(0);
    expect(component.blocks()).toHaveLength(2);
    expect(component.blocks()[1]?.type).toBe('hero');
    expect(component.blocks()[1]?.id).not.toBe(component.blocks()[0]?.id);

    component.insertBlockAt('button', 1);
    expect(component.blocks()).toHaveLength(3);
    expect(component.blocks()[1]?.type).toBe('button');

    component.blockSearch.set('contact');
    expect(component.filteredDefinitions().map((d) => d.type)).toEqual(['contact_form']);

    component.deviceMode.set('mobile');
    expect(component.deviceMode()).toBe('mobile');
  });

  it('saves dirty changes before publishing', () => {
    const { component, apiMock } = setup();

    component.addBlock('button');
    expect(component.dirty()).toBe(true);

    component.publish();
    expect(apiMock.updatePage).toHaveBeenCalledTimes(1);
    expect(apiMock.publishPage).toHaveBeenCalledWith('page-1');
    expect(component.dirty()).toBe(false);
    expect(component.page()?.status).toBe('published');
  });

  it('applies active site theme tokens to the studio canvas and switches themes live', () => {
    const { component, apiMock } = setup();

    expect(component.activeThemeId()).toBe('patisserie-blush');
    expect(component.themeTokens().primaryColor).toBe('#be185d');
    expect(component.themeTokens().isDark).toBe(false);

    component.applyStudioThemeById('midnight-atelier');
    expect(apiMock.updateSite).toHaveBeenCalledTimes(1);
    expect(component.activeThemeId()).toBe('midnight-atelier');
    expect(component.themeTokens().isDark).toBe(true);
    expect(component.themeTokens().backgroundColor).toBe('#0b1120');
  });
});
