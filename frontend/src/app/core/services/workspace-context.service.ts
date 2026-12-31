import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import type { TenantInfo } from '../models/cms.models';

const ACTIVE_TENANT_STORAGE_KEY = 'cms_active_tenant_id';

@Injectable({ providedIn: 'root' })
export class WorkspaceContextService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly activeTenantIdSignal = signal<string | null>(this.readInitialTenantId());
  private readonly tenantsSignal = signal<TenantInfo[]>([]);

  readonly activeTenantId = this.activeTenantIdSignal.asReadonly();
  readonly tenants = this.tenantsSignal.asReadonly();

  setTenants(items: TenantInfo[]): void {
    this.tenantsSignal.set(items);
  }

  setActiveTenantId(tenantId: string | null): void {
    const normalized = tenantId?.trim() || null;
    this.activeTenantIdSignal.set(normalized);
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      if (normalized) {
        sessionStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, normalized);
      } else {
        sessionStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }

  clear(): void {
    this.setActiveTenantId(null);
  }

  private readInitialTenantId(): string | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    try {
      const value = sessionStorage.getItem(ACTIVE_TENANT_STORAGE_KEY);
      return value && value.trim().length > 0 ? value.trim() : null;
    } catch {
      return null;
    }
  }
}
