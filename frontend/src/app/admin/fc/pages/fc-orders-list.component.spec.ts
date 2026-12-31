import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import type { FcOrder } from '../fc.models';
import { FcApiService } from '../services/fc-api.service';
import { FcOrdersListComponent } from './fc-orders-list.component';

const sampleOrder: FcOrder = {
  id: 'ord-1',
  tenantId: 't-1',
  shopId: 'shop-1',
  sourceSubmissionId: null,
  invoiceCode: 'FC-20261231-RED1',
  customerId: 'cust-1',
  recipientName: 'Risk Buyer',
  recipientPhone: '01999999999',
  district: 'Dhaka',
  recipientAddress: 'Mirpur, Dhaka',
  deliveryZone: 'dhaka',
  itemsJson: [{ name: 'Cake', qty: 1, unitPriceBdt: 1000 }],
  subtotalBdt: 1000,
  deliveryChargeBdt: 70,
  advancePaidBdt: 0,
  advanceTrxId: null,
  advanceVerified: false,
  codAmountBdt: 1070,
  cogsBdt: 0,
  riskLevelSnapshot: 'red',
  riskOverrideNote: null,
  status: 'draft',
  consignmentId: null,
  trackingCode: null,
  courierStatus: null,
  courierFeeBdt: 0,
  returnFeeBdt: 0,
  codFeeBdt: 0,
  bookedAt: null,
  deliveredAt: null,
  createdAt: '2026-12-31T00:00:00.000Z',
  updatedAt: '2026-12-31T00:00:00.000Z',
};

describe('FcOrdersListComponent', () => {
  it('opens AdvancePaymentModal when high-risk booking requires advance TrxID', () => {
    const bookOrder = vi.fn(() =>
      throwError(() => ({
        status: 422,
        error: { error: { code: 'RISK_GATE_ADVANCE_REQUIRED', message: 'Advance required' } },
      })),
    );
    const updateOrderAdvance = vi.fn(() =>
      of({ ...sampleOrder, advancePaidBdt: 200, advanceVerified: true, codAmountBdt: 870 }),
    );

    TestBed.configureTestingModule({
      imports: [FcOrdersListComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { user: () => ({ role: 'editor' }) },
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
                  name: 'Maria Cakes',
                  dhakaFeeBdt: 70,
                  outsideFeeBdt: 130,
                  dupWindowHours: 48,
                  plan: 'trial' as const,
                  trialEndsAt: '2027-01-14T00:00:00.000Z',
                  subscriptionEnds: null,
                  createdAt: '2026-12-31T00:00:00.000Z',
                  updatedAt: '2026-12-31T00:00:00.000Z',
                },
                role: 'moderator' as const,
                courier: {
                  provider: 'steadfast',
                  isConfigured: true,
                  isValid: true,
                  hasWebhookToken: false,
                  authErrorCount: 0,
                  lastAuthErrorAt: null,
                  updatedAt: null,
                },
              }),
            listOrders: () => of([sampleOrder]),
            bookOrder,
            updateOrderAdvance,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FcOrdersListComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.bookParcel(sampleOrder);
    expect(component.advanceModalOrder()?.id).toBe('ord-1');

    component.handleSaveAdvance({
      orderId: 'ord-1',
      advancePaidBdt: 200,
      advanceTrxId: 'BKASH7788',
    });
    expect(updateOrderAdvance).toHaveBeenCalledWith('ord-1', {
      advancePaidBdt: 200,
      advanceTrxId: 'BKASH7788',
      advanceVerified: true,
    });
    expect(component.advanceModalOrder()).toBeNull();
  });
});
