import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CmsApiService } from '../../../core/services/cms-api.service';
import { FcApiService } from '../services/fc-api.service';
import { FcQuickOrderComponent } from './fc-quick-order.component';

describe('FcQuickOrderComponent', () => {
  it('parses chat text into normalized form fields and saves order with live COD total', () => {
    const parseOrderText = vi.fn(() =>
      of({
        recipientName: 'Sadia Islam',
        recipientPhone: '01711223344',
        phoneValid: true,
        district: 'Sylhet',
        recipientAddress: 'Zindabazar, Sylhet',
        deliveryZone: 'outside' as const,
        deliveryChargeBdt: 130,
        items: [{ name: 'Vanilla Cake 1lb', qty: 1, unitPriceBdt: 1000 }],
        subtotalBdt: 1000,
        advancePaidBdt: 200,
        codAmountBdt: 930,
        missingFields: [],
        parserSource: 'heuristic' as const,
      }),
    );
    const createOrder = vi.fn(() =>
      of({
        order: {
          id: 'ord-1',
          tenantId: 't-1',
          shopId: 'shop-1',
          sourceSubmissionId: null,
          invoiceCode: 'FC-20261231-ABC123',
          customerId: 'cust-1',
          recipientName: 'Sadia Islam',
          recipientPhone: '01711223344',
          district: 'Sylhet',
          recipientAddress: 'Zindabazar, Sylhet',
          deliveryZone: 'outside' as const,
          itemsJson: [{ name: 'Vanilla Cake 1lb', qty: 1, unitPriceBdt: 1000 }],
          subtotalBdt: 1000,
          deliveryChargeBdt: 130,
          advancePaidBdt: 200,
          advanceTrxId: null,
          advanceVerified: false,
          codAmountBdt: 930,
          cogsBdt: 0,
          riskLevelSnapshot: null,
          riskOverrideNote: null,
          status: 'draft' as const,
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
        },
        duplicateWarning: null,
      }),
    );

    TestBed.configureTestingModule({
      imports: [FcQuickOrderComponent],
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
            listWebsiteOrders: () => of([]),
            parseOrderText,
            createOrder,
          },
        },
        {
          provide: CmsApiService,
          useValue: { listCategories: () => of([]) },
        },
      ],
    });

    const fixture = TestBed.createComponent(FcQuickOrderComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.insertSampleChat();
    expect(component.rawChatText()).toContain('01711223344');

    component.rawChatText.set('Sadia 01711223344 Sylhet Cake 1000tk');
    component.parseChat();

    expect(parseOrderText).toHaveBeenCalled();
    expect(component.orderForm.getRawValue().recipientPhone).toBe('01711223344');
    expect(component.liveCodTotal()).toBe(930);

    component.saveOrder();
    expect(createOrder).toHaveBeenCalled();
    expect(component.savedInvoice()).toBe('FC-20261231-ABC123');
  });
});
