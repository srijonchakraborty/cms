import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CmsApiService } from '../../../core/services/cms-api.service';
import { FcApiService } from '../services/fc-api.service';
import { FcSettingsComponent } from './fc-settings.component';

describe('FcSettingsComponent', () => {
  it('loads shop overview, saves Steadfast credentials, and rotates webhook token', () => {
    const getMyShop = vi.fn(() =>
      of({
        shop: {
          id: 'shop-1',
          tenantId: 't-1',
          siteId: null,
          ownerCmsUserId: 'u-1',
          name: 'Maria Bakery',
          dhakaFeeBdt: 70,
          outsideFeeBdt: 130,
          dupWindowHours: 48,
          plan: 'trial' as const,
          trialEndsAt: '2027-01-14T00:00:00.000Z',
          subscriptionEnds: null,
          createdAt: '2026-12-31T00:00:00.000Z',
          updatedAt: '2026-12-31T00:00:00.000Z',
        },
        role: 'owner' as const,
        courier: {
          provider: 'steadfast',
          isConfigured: false,
          isValid: false,
          hasWebhookToken: false,
          authErrorCount: 0,
          lastAuthErrorAt: null,
          updatedAt: null,
        },
      }),
    );
    const saveSteadfastCredentials = vi.fn(() =>
      of({
        provider: 'steadfast',
        isConfigured: true,
        isValid: true,
        hasWebhookToken: false,
        authErrorCount: 0,
        lastAuthErrorAt: null,
        updatedAt: '2026-12-31T00:00:00.000Z',
      }),
    );
    const generateWebhookToken = vi.fn(() =>
      of({
        webhookPath: '/api/v1/fc/webhooks/steadfast/shop-1',
        bearerToken: 'fcwh_secret_token_once',
        courier: {
          provider: 'steadfast',
          isConfigured: true,
          isValid: true,
          hasWebhookToken: true,
          authErrorCount: 0,
          lastAuthErrorAt: null,
          updatedAt: '2026-12-31T00:00:00.000Z',
        },
      }),
    );

    TestBed.configureTestingModule({
      imports: [FcSettingsComponent],
      providers: [
        provideRouter([]),
        {
          provide: FcApiService,
          useValue: {
            getMyShop,
            updateShop: vi.fn(),
            saveSteadfastCredentials,
            generateWebhookToken,
            listTeamMembers: () => of([]),
            upsertTeamMember: vi.fn(),
          },
        },
        {
          provide: CmsApiService,
          useValue: {
            listSites: () => of({ items: [], total: 0 }),
            listUsers: () => of({ items: [], total: 0 }),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FcSettingsComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.shop()?.name).toBe('Maria Bakery');
    component.courierForm.setValue({ apiKey: 'sf_api_9999', secretKey: 'sf_sec_9999' });
    component.saveCourier();
    expect(saveSteadfastCredentials).toHaveBeenCalledWith({
      apiKey: 'sf_api_9999',
      secretKey: 'sf_sec_9999',
    });

    component.rotateWebhook();
    expect(generateWebhookToken).toHaveBeenCalled();
    expect(component.generatedWebhook()?.bearerToken).toBe('fcwh_secret_token_once');
    expect(component.buildFullWebhookUrl('/api/v1/fc/webhooks/steadfast/shop-1')).toContain(
      '/api/v1/fc/webhooks/steadfast/shop-1',
    );
    component.copyText('fcwh_secret_token_once');
    expect(component.notice()).toBe('Copied to clipboard.');
  });
});
