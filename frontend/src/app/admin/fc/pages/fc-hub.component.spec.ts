import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { FcApiService } from '../services/fc-api.service';
import { FcHubComponent } from './fc-hub.component';

describe('FcHubComponent', () => {
  it('shows 0/4 checklist completion when shop is not yet onboarded', () => {
    TestBed.configureTestingModule({
      imports: [FcHubComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 'u-1', role: 'owner' }),
          },
        },
        {
          provide: FcApiService,
          useValue: {
            getMyShop: () => throwError(() => ({ status: 404 })),
            listOrders: () => of([]),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FcHubComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.notConfigured()).toBe(true);
    expect(component.completedCount()).toBe(0);
  });

  it('computes 4/4 setup checklist completion when shop, keys, webhook, and orders exist', () => {
    TestBed.configureTestingModule({
      imports: [FcHubComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 'u-1', role: 'owner' }),
          },
        },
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
                  name: 'Maria Cake Studio',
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
                  isConfigured: true,
                  isValid: true,
                  hasWebhookToken: true,
                  authErrorCount: 0,
                  lastAuthErrorAt: null,
                  updatedAt: '2026-12-31T00:00:00.000Z',
                },
              }),
            listOrders: () => of([{ id: 'ord-1' }]),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FcHubComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.step1Done()).toBe(true);
    expect(component.step2Done()).toBe(true);
    expect(component.step3Done()).toBe(true);
    expect(component.step4Done()).toBe(true);
    expect(component.completedCount()).toBe(4);
  });
});
