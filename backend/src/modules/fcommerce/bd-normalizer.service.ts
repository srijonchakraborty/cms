import type { FcDeliveryZone } from '../../db/types.js';

const BANGLA_DIGIT_MAP = new Map<string, string>([
  ['০', '0'],
  ['১', '1'],
  ['২', '2'],
  ['৩', '3'],
  ['৪', '4'],
  ['৫', '5'],
  ['৬', '6'],
  ['৭', '7'],
  ['৮', '8'],
  ['৯', '9'],
]);

const DHAKA_CITY_ALIASES = [
  'dhaka',
  'dhk',
  'ঢাকা',
  'mirpur',
  'মিরপুর',
  'uttara',
  'উত্তরা',
  'dhanmondi',
  'ধানমন্ডি',
  'gulshan',
  'গুলশান',
  'banani',
  'বনানী',
  'mohammadpur',
  'মোহাম্মদপুর',
  'motijheel',
  'মতিঝিল',
  'badda',
  'বাড্ডা',
  'bashundhara',
  'বসুন্ধরা',
  'farmgate',
  'ফার্মগেট',
  'tejgaon',
  'তেজগাঁও',
  'jatrabari',
  'যাত্রাবাড়ী',
  'khilgaon',
  'খিলগাঁও',
  'rampura',
  'রামপুরা',
  'malibagh',
  'মালিবাগ',
  'moghbazar',
  'মগবাজার',
  'panthapath',
  'wari',
  'ওয়ারী',
  'lalbagh',
  'লালবাগ',
  'azimpur',
  'আজিমপুর',
  'shyamoli',
  'শ্যামলী',
  'adabor',
  'আদাবর',
  'baridhara',
  'বারিধারা',
  'niketon',
  'নিকুঞ্জ',
  'nikunja',
];

const OUTSIDE_DISTRICT_ALIASES: Array<[string, string[]]> = [
  ['Chattogram', ['chattogram', 'chittagong', 'ctg', 'চট্টগ্রাম']],
  ['Sylhet', ['sylhet', 'syl', 'সিলেট']],
  ['Rajshahi', ['rajshahi', 'raj', 'রাজশাহী']],
  ['Khulna', ['khulna', 'khl', 'খুলনা']],
  ['Barishal', ['barishal', 'barisal', 'বরিশাল']],
  ['Rangpur', ['rangpur', 'রংপুর']],
  ['Mymensingh', ['mymensingh', 'ময়মনসিংহ']],
  ['Cumilla', ['cumilla', 'comilla', 'কুমিল্লা']],
  ['Gazipur', ['gazipur', 'গাজীপুর', 'tongi', 'টঙ্গী']],
  ['Narayanganj', ['narayanganj', 'n.ganj', 'নারায়ণগঞ্জ']],
  ['Bogura', ['bogura', 'bogra', 'বগুড়া']],
  ['Coxs Bazar', ["cox's bazar", 'coxs bazar', 'coxbazar', 'কক্সবাজার']],
  ['Jashore', ['jashore', 'jessore', 'যশোর']],
  ['Narsingdi', ['narsingdi', 'নরসিংদী']],
  ['Tangail', ['tangail', 'টাঙ্গাইল']],
  ['Faridpur', ['faridpur', 'ফরিদপুর']],
  ['Dinajpur', ['dinajpur', 'দিনাজপুর']],
  ['Pabna', ['pabna', 'পাবনা']],
  ['Kushtia', ['kushtia', 'কুষ্টিয়া']],
  ['Noakhali', ['noakhali', 'নোয়াখালী']],
  ['Feni', ['feni', 'ফেনী']],
  ['Brahmanbaria', ['brahmanbaria', 'b.baria', 'ব্রাহ্মণবাড়িয়া']],
  ['Chandpur', ['chandpur', 'চাঁদপুর']],
  ['Satkhira', ['satkhira', 'সাতক্ষীরা']],
  ['Sirajganj', ['sirajganj', 'সিরাজগঞ্জ']],
  ['Jamalpur', ['jamalpur', 'জামালপুর']],
  ['Kishoreganj', ['kishoreganj', 'কিশোরগঞ্জ']],
  ['Manikganj', ['manikganj', 'মানিকগঞ্জ']],
  ['Munshiganj', ['munshiganj', 'মুন্সিগঞ্জ']],
  ['Savar', ['savar', 'সাভার', 'ashulia', 'আশুলিয়া']],
];

const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Extracts and normalizes a valid email address from raw text, or returns null. */
export function normalizeEmail(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim().toLowerCase();
  if (EMAIL_REGEX.test(trimmed)) {
    return trimmed.slice(0, 180);
  }
  const match = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.exec(raw);
  if (match?.[0]) {
    const candidate = match[0].toLowerCase();
    return EMAIL_REGEX.test(candidate) ? candidate.slice(0, 180) : null;
  }
  return null;
}

/** Converts Bangla numerals (`০-৯`) to ASCII digits (`0-9`). */
export function banglaToAsciiDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    out += BANGLA_DIGIT_MAP.get(ch) ?? ch;
  }
  return out;
}

/** Normalizes any Bangladeshi mobile string into `01XXXXXXXXX` and validates carrier prefixes. */
export function normalizeBdPhone(raw: string): { normalized: string | null; isValid: boolean } {
  const ascii = banglaToAsciiDigits(raw);
  const digits = ascii.replace(/\D/g, '');

  let candidate = digits;
  if (candidate.startsWith('880') && candidate.length >= 13) {
    candidate = `0${candidate.slice(3)}`;
  } else if (candidate.startsWith('88') && candidate.length === 13 && candidate.startsWith('8801')) {
    candidate = candidate.slice(2);
  } else if (!candidate.startsWith('0') && /^1[3-9]\d{8}$/.test(candidate)) {
    candidate = `0${candidate}`;
  }

  if (BD_PHONE_REGEX.test(candidate)) {
    return { normalized: candidate, isValid: true };
  }
  return { normalized: digits.length > 0 ? candidate : null, isValid: false };
}

/** Infers canonical Bangladesh district and delivery zone (`dhaka` vs `outside`). */
export function normalizeDistrictAndZone(text: string): {
  district: string | null;
  deliveryZone: FcDeliveryZone;
} {
  const lower = text.toLowerCase();

  for (const [canonical, aliases] of OUTSIDE_DISTRICT_ALIASES) {
    if (aliases.some((alias) => lower.includes(alias))) {
      return { district: canonical, deliveryZone: 'outside' };
    }
  }

  if (DHAKA_CITY_ALIASES.some((alias) => lower.includes(alias))) {
    return { district: 'Dhaka', deliveryZone: 'dhaka' };
  }

  return { district: null, deliveryZone: 'outside' };
}

/** Computes exact non-negative Cash-on-Delivery amount in whole BDT. */
export function calculateCodAmountBdt(params: {
  subtotalBdt: number;
  deliveryChargeBdt: number;
  advancePaidBdt: number;
}): number {
  const subtotal = Math.max(0, Math.round(params.subtotalBdt));
  const delivery = Math.max(0, Math.round(params.deliveryChargeBdt));
  const advance = Math.max(0, Math.round(params.advancePaidBdt));
  return Math.max(0, subtotal + delivery - advance);
}

/** Strips unsafe courier delimiter characters `{ } ; < > $` and caps text length. */
export function sanitizeCourierField(value: string, maxLength: number): string {
  return value
    .replace(/[{};<>$]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}
