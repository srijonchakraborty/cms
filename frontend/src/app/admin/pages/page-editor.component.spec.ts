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
      updatePage: vi.fn((_id: string, patch: Partial<Page>) =>
        of({ ...samplePage, ...patch }),
      ),
      publishPage: vi.fn(() => of({ ...samplePage, status: 'published' as const })),
      listRevisions: vi.fn(() => of([])),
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

  it('adds blocks, reorders them, undoes changes, and tracks unsaved dirty state', () => {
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

    // Undo reorder -> hero back on top
    component.undo();
    expect(component.blocks()[0]?.type).toBe('hero');
    expect(component.blocks()[1]?.type).toBe('text');

    // Save draft clears dirty flag
    component.saveDraft();
    expect(apiMock.updatePage).toHaveBeenCalledTimes(1);
    expect(component.hasUnsavedChanges()).toBe(false);

    // Remove second block
    component.removeBlock(1);
    expect(component.blocks()).toHaveLength(1);
  });
});
