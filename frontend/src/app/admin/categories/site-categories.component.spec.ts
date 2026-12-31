import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { SiteCategory } from '../../core/models/cms.models';
import { AuthService } from '../../core/services/auth.service';
import { CmsApiService } from '../../core/services/cms-api.service';
import { SiteCategoriesComponent } from './site-categories.component';

describe('SiteCategoriesComponent', () => {
  it('lists, creates, quick-adds cake presets, edits, and deletes categories', () => {
    const initial: SiteCategory[] = [
      {
        id: 'cat-1',
        tenantId: 'tenant-1',
        siteId: 'site-1',
        name: 'Birthday',
        slug: 'birthday',
        description: 'Birthday cakes',
        sortOrder: 0,
        createdAt: '2026-12-31T00:00:00.000Z',
        updatedAt: '2026-12-31T00:00:00.000Z',
      },
    ];

    const apiMock = {
      listCategories: vi.fn(() => of(initial)),
      createCategory: vi.fn((_siteId: string, payload: { name: string; slug: string; description?: string; sortOrder?: number }) =>
        of({
          id: `cat-${payload.slug}`,
          tenantId: 'tenant-1',
          siteId: 'site-1',
          name: payload.name,
          slug: payload.slug,
          description: payload.description ?? '',
          sortOrder: payload.sortOrder ?? 0,
          createdAt: '2026-12-31T00:00:00.000Z',
          updatedAt: '2026-12-31T00:00:00.000Z',
        }),
      ),
      updateCategory: vi.fn((id: string, patch: { name?: string; slug?: string; description?: string; sortOrder?: number }) =>
        of({
          ...initial[0],
          id,
          name: patch.name ?? initial[0].name,
          slug: patch.slug ?? initial[0].slug,
          description: patch.description ?? initial[0].description,
          sortOrder: patch.sortOrder ?? 0,
        }),
      ),
      deleteCategory: vi.fn(() => of(undefined)),
    };

    TestBed.configureTestingModule({
      imports: [SiteCategoriesComponent],
      providers: [
        { provide: CmsApiService, useValue: apiMock },
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 'u1', tenantId: 'tenant-1', email: 'o@demo.local', role: 'owner' }),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { parent: { snapshot: { paramMap: { get: () => 'site-1' } } } },
        },
      ],
    });

    const fixture = TestBed.createComponent(SiteCategoriesComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    expect(comp.categories()).toHaveLength(1);
    expect(comp.missingPresets().map((p) => p.name)).toContain('Halud');

    // Create custom category
    comp.createForm.setValue({
      name: 'Halud',
      slug: 'halud',
      description: 'Gaye Holud theme cakes',
      sortOrder: 1,
    });
    comp.createCategory();
    expect(apiMock.createCategory).toHaveBeenCalledWith('site-1', {
      name: 'Halud',
      slug: 'halud',
      description: 'Gaye Holud theme cakes',
      sortOrder: 1,
    });
    expect(comp.categories()).toHaveLength(2);

    // Quick add remaining presets (4 left: Office Event, Anniversary, Welcome, Marriage)
    comp.addMissingPresets();
    expect(comp.categories()).toHaveLength(6);

    // Edit category
    comp.startEdit(comp.categories()[0]);
    comp.editName = 'Kids Birthday';
    comp.saveEdit(comp.categories()[0].id);
    expect(apiMock.updateCategory).toHaveBeenCalled();

    // Delete category
    comp.deleteCategory(comp.categories()[1]);
    expect(apiMock.deleteCategory).toHaveBeenCalled();
    expect(comp.categories()).toHaveLength(5);
  });
});
