import { describe, expect, it } from 'vitest';
import {
  banglaToAsciiDigits,
  calculateCodAmountBdt,
  normalizeBdPhone,
  normalizeDistrictAndZone,
  sanitizeCourierField,
} from '../src/modules/fcommerce/bd-normalizer.service.js';

describe('Task 15: Bangladesh Phone, District & COD Normalizer', () => {
  it('converts Bangla numerals and normalizes +880/880/short phones to 01XXXXXXXXX', () => {
    expect(banglaToAsciiDigits('০১৭১১-২২৩৩৪৪')).toBe('01711-223344');

    expect(normalizeBdPhone('+880 1711-223344')).toEqual({
      normalized: '01711223344',
      isValid: true,
    });
    expect(normalizeBdPhone('৮৮০১৮১২৩৪৫৬৭৮')).toEqual({
      normalized: '01812345678',
      isValid: true,
    });
    expect(normalizeBdPhone('1912345678')).toEqual({
      normalized: '01912345678',
      isValid: true,
    });

    // Invalid prefixes (010, 011, 012, short)
    expect(normalizeBdPhone('01212345678').isValid).toBe(false);
    expect(normalizeBdPhone('0171234').isValid).toBe(false);
  });

  it('infers Dhaka metro vs outside districts in English and Bangla', () => {
    expect(normalizeDistrictAndZone('House 12, Road 4, Mirpur 10, Dhaka')).toEqual({
      district: 'Dhaka',
      deliveryZone: 'dhaka',
    });
    expect(normalizeDistrictAndZone('নাসিরাবাদ হাউজিং সোসাইটি, চট্টগ্রাম')).toEqual({
      district: 'Chattogram',
      deliveryZone: 'outside',
    });
    expect(normalizeDistrictAndZone('Zindabazar, Sylhet')).toEqual({
      district: 'Sylhet',
      deliveryZone: 'outside',
    });
  });

  it('computes non-negative COD totals and strips unsafe Steadfast characters', () => {
    expect(
      calculateCodAmountBdt({
        subtotalBdt: 1500,
        deliveryChargeBdt: 130,
        advancePaidBdt: 300,
      }),
    ).toBe(1330);

    expect(
      calculateCodAmountBdt({
        subtotalBdt: 500,
        deliveryChargeBdt: 70,
        advancePaidBdt: 1000,
      }),
    ).toBe(0);

    expect(sanitizeCourierField('House {12}; <script>$alert</script>', 24)).toBe(
      'House 12 script alert /s',
    );
  });
});
