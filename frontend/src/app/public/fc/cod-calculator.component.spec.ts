import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { BN_MESSAGES } from '../../core/i18n/locales/bn';
import { EN_MESSAGES } from '../../core/i18n/locales/en';
import { CodCalculatorComponent } from './cod-calculator.component';

describe('CodCalculatorComponent & F-Commerce i18n parity', () => {
  it('calculates COD return losses and net profit dynamically and supports Bangla switching', () => {
    TestBed.configureTestingModule({
      imports: [CodCalculatorComponent],
      providers: [provideRouter([])],
    });

    const fixture = TestBed.createComponent(CodCalculatorComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    cmp.monthlyOrders.set(100);
    cmp.avgOrderValueBdt.set(1000);
    cmp.avgCogsBdt.set(500);
    cmp.returnRatePct.set(20);
    cmp.avgCourierFeeBdt.set(100);

    // Returned = 20; Delivered = 80; Wasted courier = 20 * 100 * 1.5 = 3000
    // Delivered profit = 80 * (1000 - 500 - 100) = 32000 -> Net = 29000
    expect(cmp.stats().returnedParcels).toBe(20);
    expect(cmp.stats().wastedCourierLossBdt).toBe(3000);
    expect(cmp.stats().netProfitBdt).toBe(29000);

    cmp.i18n.setLocale('bn');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('সিওডি রিটার্ন-লস');

    // Reset shared locale state so sibling test specs stay isolated
    cmp.i18n.setLocale('en');
    localStorage.removeItem('cms_locale');
  });

  it('maintains 1:1 EN and BN translation key parity across all F-Commerce keys', () => {
    const enKeys = Object.keys(EN_MESSAGES).sort();
    const bnKeys = Object.keys(BN_MESSAGES).sort();
    expect(enKeys).toEqual(bnKeys);
  });
});
