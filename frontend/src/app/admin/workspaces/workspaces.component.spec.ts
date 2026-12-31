import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { Site, TenantInfo } from '../../core/models/cms.models';
import { CmsApiService } from '../../core/services/cms-api.service';
import { WorkspacesComponent } from './workspaces.component';

const tenants: TenantInfo[] = [
  {
    id: 't-sys',
    name: 'Platform System',
    slug: 'platform-system',
    storageUsedBytes: 0,
    maxSites: 5,
    maxPagesPerSite: 50,
    maxUsers: 10,
    maxStorageBytes: 100 * 1024 * 1024,
    memberCount: 1,
    ownerEmails: ['admin@platform.local'],
    siteCount: 1,
  },
  {
    id: 't-client',
    name: 'Demo Agency',
    slug: 'demo-agency',
    storageUsedBytes: 0,
    maxSites: 3,
    maxPagesPerSite: 50,
    maxUsers: 10,
    maxStorageBytes: 100 * 1024 * 1024,
    memberCount: 1,
    ownerEmails: ['owner@demo.local'],
    siteCount: 0,
  },
];

const sites: Site[] = [
  {
    id: 'site-maria',
    tenantId: 't-sys',
    tenantName: 'Platform System',
    tenantSlug: 'platform-system',
    slug: 'maria-cake',
    title: "Maria's Cake Shop",
    theme: {},
    settings: {},
    isPublished: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

describe('WorkspacesComponent', () => {
  it('assigns a site exclusively to a selected client workspace', () => {
    const assignSiteToTenant = vi.fn(() =>
      of({
        site: {
          ...sites[0]!,
          tenantId: 't-client',
          tenantName: 'Demo Agency',
          tenantSlug: 'demo-agency',
        },
        previousTenantId: 't-sys',
        transferred: true,
      }),
    );

    TestBed.configureTestingModule({
      imports: [WorkspacesComponent],
      providers: [
        provideRouter([]),
        {
          provide: CmsApiService,
          useValue: {
            listTenants: () => of({ items: tenants, total: tenants.length }),
            listSites: () => of({ items: sites, total: sites.length }),
            assignSiteToTenant,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(WorkspacesComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    cmp.assignSiteId = 'site-maria';
    cmp.assignTenantId = 't-client';
    cmp.assignSiteToClient();

    expect(assignSiteToTenant).toHaveBeenCalledWith('site-maria', 't-client');
    expect(cmp.feedback()).toContain('assigned exclusively to "Demo Agency"');
    expect(cmp.allSites()[0]?.tenantId).toBe('t-client');
  });

  it('allows admin to give and hide F-Commerce menu permission for a workspace', () => {
    const updateTenant = vi.fn(() =>
      of({ ...tenants[1]!, fcMenuEnabled: true }),
    );

    TestBed.configureTestingModule({
      imports: [WorkspacesComponent],
      providers: [
        provideRouter([]),
        {
          provide: CmsApiService,
          useValue: {
            listTenants: () => of({ items: tenants, total: tenants.length }),
            listSites: () => of({ items: sites, total: sites.length }),
            updateTenant,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(WorkspacesComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    cmp.toggleFcMenuPermission(tenants[1]!);
    expect(updateTenant).toHaveBeenCalledWith('t-client', { fcMenuEnabled: true });
    expect(cmp.feedback()).toContain('Granted F-Commerce menu permission');
  });
});
