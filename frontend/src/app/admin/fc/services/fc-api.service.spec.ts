import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { FcApiService } from './fc-api.service';

describe('FcApiService', () => {
  let service: FcApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FcApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches /fc/shops/me and saves encrypted Steadfast keys', () => {
    let shopName = '';
    service.getMyShop().subscribe((res) => {
      shopName = res.shop.name;
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/fc/shops/me`);
    expect(req.request.method).toBe('GET');
    req.flush({
      data: {
        shop: {
          id: 'shop-1',
          tenantId: 't-1',
          siteId: null,
          ownerCmsUserId: 'u-1',
          name: 'Dhaka Mart',
          dhakaFeeBdt: 70,
          outsideFeeBdt: 130,
          dupWindowHours: 48,
          plan: 'trial',
          trialEndsAt: '2027-01-14T00:00:00.000Z',
          subscriptionEnds: null,
          createdAt: '2026-12-31T00:00:00.000Z',
          updatedAt: '2026-12-31T00:00:00.000Z',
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
      },
    });
    expect(shopName).toBe('Dhaka Mart');

    let isConfigured = false;
    service
      .saveSteadfastCredentials({ apiKey: 'key_1234', secretKey: 'sec_5678' })
      .subscribe((res) => {
        isConfigured = res.isConfigured;
      });

    const putReq = httpMock.expectOne(`${environment.apiBaseUrl}/fc/settings/steadfast`);
    expect(putReq.request.method).toBe('PUT');
    putReq.flush({
      data: {
        provider: 'steadfast',
        isConfigured: true,
        isValid: true,
        hasWebhookToken: false,
        authErrorCount: 0,
        lastAuthErrorAt: null,
        updatedAt: '2026-12-31T00:00:00.000Z',
      },
    });
    expect(isConfigured).toBe(true);
  });
});
