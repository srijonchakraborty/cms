import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FcApiService } from '../services/fc-api.service';
import { FcChannelsComponent } from './fc-channels.component';

describe('FcChannelsComponent', () => {
  it('loads channels, connects manual channel, and updates auto_green mode', () => {
    const connectManualChannel = vi.fn(() =>
      of({
        id: 'ch-1',
        tenantId: 't-1',
        shopId: 'shop-1',
        platform: 'messenger' as const,
        pageId: 'page-123',
        pageName: 'Ronger Palki',
        igAccountId: null,
        igUsername: null,
        webhookSubscribed: false,
        tokenStatus: 'active',
        lastWebhookAt: null,
        lastError: null,
        connectedAt: '2027-01-01T00:00:00.000Z',
        updatedAt: '2027-01-01T00:00:00.000Z',
      }),
    );
    const updateShop = vi.fn(() =>
      of({
        id: 'shop-1',
        tenantId: 't-1',
        siteId: null,
        ownerCmsUserId: 'u-1',
        name: 'Ronger Palki',
        dhakaFeeBdt: 70,
        outsideFeeBdt: 130,
        dupWindowHours: 48,
        orderMode: 'auto_green' as const,
        autoFraudCheck: true,
        plan: 'trial' as const,
        trialEndsAt: '2027-01-14T00:00:00.000Z',
        subscriptionEnds: null,
        createdAt: '2027-01-01T00:00:00.000Z',
        updatedAt: '2027-01-01T00:00:00.000Z',
      }),
    );

    TestBed.configureTestingModule({
      imports: [FcChannelsComponent],
      providers: [
        provideRouter([]),
        {
          provide: FcApiService,
          useValue: {
            getMyShop: () =>
              of({
                shop: {
                  id: 'shop-1',
                  tenantId: 't-1',
                  siteId: null,
                  ownerCmsUserId: 'u-1',
                  name: 'Ronger Palki',
                  dhakaFeeBdt: 70,
                  outsideFeeBdt: 130,
                  dupWindowHours: 48,
                  orderMode: 'assisted',
                  autoFraudCheck: true,
                  plan: 'trial',
                  trialEndsAt: '2027-01-14T00:00:00.000Z',
                  subscriptionEnds: null,
                  createdAt: '2027-01-01T00:00:00.000Z',
                  updatedAt: '2027-01-01T00:00:00.000Z',
                },
                role: 'owner',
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
            listChannels: () => of([]),
            getMetaWebhookInfo: () =>
              of({
                webhookPath: '/api/v1/fc/webhooks/meta',
                dataDeletionPath: '/api/v1/fc/webhooks/meta/data-deletion',
                hasAppId: true,
                hasAppSecret: true,
                hasVerifyToken: true,
                signatureHeader: 'X-Hub-Signature-256',
                subscribedFields: ['messages', 'messaging_postbacks', 'message_reads'],
              }),
            connectManualChannel,
            updateShop,
            getMetaOauthUrl: vi.fn(),
            completeMetaOauth: vi.fn(),
            checkChannelHealth: vi.fn(),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FcChannelsComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.manualForm.patchValue({
      platform: 'messenger',
      pageId: 'page-123',
      pageName: 'Ronger Palki',
      pageToken: 'page-token-secret-1234',
    });
    component.connectManual();
    expect(connectManualChannel).toHaveBeenCalled();

    component.orderMode.set('auto_green');
    component.saveAutomationMode(component.shop()!);
    expect(updateShop).toHaveBeenCalledWith({ orderMode: 'auto_green', autoFraudCheck: true });
  });
});
