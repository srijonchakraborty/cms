import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FcApiService } from '../services/fc-api.service';
import { FcMoneyTrackerComponent } from './fc-money-tracker.component';

describe('FcMoneyTrackerComponent', () => {
  it('renders COD KPIs and payout rows from finance API', () => {
    const syncPayouts = vi.fn(() => of([]));

    TestBed.configureTestingModule({
      imports: [FcMoneyTrackerComponent],
      providers: [
        {
          provide: FcApiService,
          useValue: {
            getFinanceSummary: () =>
              of({
                totalOrders: 5,
                deliveredOrders: 3,
                returnedOrders: 1,
                inTransitOrBookedOrders: 1,
                grossDeliveredSalesBdt: 3600,
                pendingCodBdt: 1200,
                courierFeesBdt: 210,
                twoWayReturnLossBdt: 130,
                cogsTotalBdt: 1800,
                estimatedNetProfitBdt: 1460,
                totalExpectedPayoutBdt: 2400,
                totalReceivedPayoutBdt: 2300,
                totalDiscrepancyBdt: -100,
                discrepancyCount: 1,
              }),
            listPayouts: () =>
              of([
                {
                  id: 'pay-1',
                  provider: 'steadfast',
                  externalPaymentId: 'SF-PAY-1',
                  payoutDate: '2026-12-30',
                  expectedBdt: 2400,
                  receivedBdt: 2300,
                  discrepancyBdt: -100,
                  status: 'discrepancy',
                  syncedAt: '2026-12-31T00:00:00.000Z',
                },
              ]),
            syncPayouts,
            downloadLedgerCsv: () => of(new Blob(['a,b'], { type: 'text/csv' })),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FcMoneyTrackerComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('৳1200');
    expect(el.textContent).toContain('৳130');
    expect(el.textContent).toContain('৳1460');
    expect(el.textContent).toContain('SF-PAY-1');

    fixture.componentInstance.sync();
    expect(syncPayouts).toHaveBeenCalled();
  });
});
