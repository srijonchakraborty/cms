import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FcApiService } from '../services/fc-api.service';
import { FcInboxComponent } from './fc-inbox.component';

describe('FcInboxComponent', () => {
  it('loads conversation, runs AI check with fraud score, and places & books order', () => {
    const createOrder = vi.fn(() =>
      of({
        order: {
          id: 'ord-1',
          invoiceCode: 'FC-20270101-AAA111',
        },
        duplicateWarning: null,
      }),
    );
    const bookOrder = vi.fn(() =>
      of({
        order: {
          id: 'ord-1',
          invoiceCode: 'FC-20270101-AAA111',
          trackingCode: 'TRK-999',
        },
      }),
    );

    TestBed.configureTestingModule({
      imports: [FcInboxComponent],
      providers: [
        provideRouter([]),
        {
          provide: FcApiService,
          useValue: {
            listQuickReplies: () => of([]),
            listConversations: () =>
              of([
                {
                  id: 'convo-1',
                  tenantId: 't-1',
                  shopId: 'shop-1',
                  channelId: 'ch-1',
                  platform: 'messenger',
                  senderPsid: 'psid-1',
                  customerName: 'Rahim Ahmed',
                  lastMessagePreview: 'Mirpur 10 Dhaka',
                  lastMessageAt: '2027-01-01T00:00:00.000Z',
                  lastCustomerMsgAt: '2027-01-01T00:00:00.000Z',
                  windowExpiresAt: '2027-01-02T00:00:00.000Z',
                  unreadCount: 1,
                  assignedUserId: null,
                  latestExtractionId: null,
                  status: 'open',
                  createdAt: '2027-01-01T00:00:00.000Z',
                  updatedAt: '2027-01-01T00:00:00.000Z',
                },
              ]),
            getConversationDetail: () =>
              of({
                conversation: {
                  id: 'convo-1',
                  tenantId: 't-1',
                  shopId: 'shop-1',
                  channelId: 'ch-1',
                  platform: 'messenger',
                  senderPsid: 'psid-1',
                  customerName: 'Rahim Ahmed',
                  lastMessagePreview: 'Mirpur 10 Dhaka',
                  lastMessageAt: '2027-01-01T00:00:00.000Z',
                  lastCustomerMsgAt: '2027-01-01T00:00:00.000Z',
                  windowExpiresAt: '2027-01-02T00:00:00.000Z',
                  unreadCount: 1,
                  assignedUserId: null,
                  latestExtractionId: null,
                  status: 'open',
                  createdAt: '2027-01-01T00:00:00.000Z',
                  updatedAt: '2027-01-01T00:00:00.000Z',
                },
                messages: [
                  {
                    id: 'm-1',
                    tenantId: 't-1',
                    shopId: 'shop-1',
                    conversationId: 'convo-1',
                    metaMid: 'mid-1',
                    direction: 'inbound',
                    senderType: 'customer',
                    sentByUserId: null,
                    messageType: 'text',
                    body: 'Rahim 01711000111 Mirpur 10 Dhaka Red Saree 1850',
                    createdAt: '2027-01-01T00:00:00.000Z',
                  },
                ],
                extractions: [],
              }),
            runAiExtract: () =>
              of({
                extraction: {
                  id: 'ext-1',
                  tenantId: 't-1',
                  shopId: 'shop-1',
                  conversationId: 'convo-1',
                  sourceText: '...',
                  extractedName: 'Rahim Ahmed',
                  extractedPhone: '01711000111',
                  extractedEmail: 'rahim@example.com',
                  extractedDistrict: 'Dhaka',
                  extractedAddress: 'Mirpur 10, Dhaka',
                  extractedItems: [{ name: 'Red Silk Saree', qty: 1, unitPriceBdt: 1850 }],
                  extractedNote: null,
                  buyerIntent: 'confirming_order',
                  missingFields: [],
                  aiConfidence: 0.94,
                  modelUsed: 'heuristic-bd-v2',
                  createdAt: '2027-01-01T00:00:00.000Z',
                },
                suggestion: {},
                risk: {
                  phoneNormalized: '01711000111',
                  riskLevel: 'green',
                  score: 91,
                  deliveryRatio: 93,
                  returnRatio: 7,
                  ownTotalOrders: 0,
                  ownDelivered: 0,
                  ownReturned: 0,
                  fromCache: false,
                  degraded: false,
                  reasons: ['Steadfast score: 91'],
                  message: 'Ok',
                },
                autoOrder: null,
              }),
            updateConversationStatus: () =>
              of({
                id: 'convo-1',
                status: 'ordered',
              }),
            createOrder,
            bookOrder,
            syncInboxAllChannels: () =>
              of({
                channelsSynced: 1,
                fetchedConversations: 2,
                importedMessages: 2,
                plannedOrders: 1,
              }),
            replyConversation: vi.fn(),
            evaluateRisk: vi.fn(),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FcInboxComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.selectConversation('convo-1');
    component.runAiCheck();
    expect(component.orderName()).toBe('Rahim Ahmed');
    expect(component.orderPhone()).toBe('01711000111');
    expect(component.orderEmail()).toBe('rahim@example.com');
    expect(component.riskResult()?.riskLevel).toBe('green');

    component.placeAndBookOrder();
    expect(createOrder).toHaveBeenCalled();
    expect(bookOrder).toHaveBeenCalledWith('ord-1');

    component.syncFromMeta();
    expect(component.notice()).toContain('planned 1 order(s)');
  });
});
