import { PaymentMethod, TransactionType } from '../types';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

export function formatTaka(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(Math.abs(Math.round(safe * 100) / 100));
  const prefix = safe < 0 ? '-৳' : '৳';
  return `${prefix}${toBnDigits(formatted)}`;
}

export function formatNumberBn(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
  }).format(safe);
  return toBnDigits(formatted);
}

const BN_MONTHS = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

const BN_FULL_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export function formatDateBn(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthName = BN_MONTHS[monthIdx] ?? parts[1];
  return `${toBnDigits(day)} ${monthName} ${toBnDigits(year)}`;
}

export function formatFullDateBn(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthName = BN_FULL_MONTHS[monthIdx] ?? parts[1];
  return `${toBnDigits(day)} ${monthName} ${toBnDigits(year)}`;
}

export function getGreetingBn(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'শুভ সকাল 👋';
  if (hour >= 12 && hour < 15) return 'শুভ দুপুর 👋';
  if (hour >= 15 && hour < 18) return 'শুভ বিকেল 👋';
  if (hour >= 18 && hour < 20) return 'শুভ সন্ধ্যা 👋';
  return 'শুভ রাত্রি 👋';
}

export function getCurrentTime24(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function formatTimeBn(time24: string): string {
  const parts = time24.split(':');
  if (parts.length < 2) return toBnDigits(time24);
  const hour24 = Number(parts[0]);
  const min = Number(parts[1]);
  if (!Number.isFinite(hour24) || !Number.isFinite(min)) return toBnDigits(time24);

  let period = 'রাত';
  if (hour24 >= 5 && hour24 < 12) period = 'সকাল';
  else if (hour24 >= 12 && hour24 < 15) period = 'দুপুর';
  else if (hour24 >= 15 && hour24 < 18) period = 'বিকেল';
  else if (hour24 >= 18 && hour24 < 20) period = 'সন্ধ্যা';

  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minStr = String(min).padStart(2, '0');
  return `${period} ${toBnDigits(hour12)}:${toBnDigits(minStr)}`;
}

export function formatShortDateBn(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthName = BN_MONTHS[monthIdx] ?? parts[1];
  return `${toBnDigits(day)} ${monthName}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysAgoISO(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDaysUntilDate(targetISO: string, baseISO: string = getTodayISO()): number | null {
  const targetParts = targetISO.split('-').map(Number);
  const baseParts = baseISO.split('-').map(Number);
  if (
    targetParts.length !== 3 ||
    baseParts.length !== 3 ||
    targetParts.some((n) => !Number.isFinite(n)) ||
    baseParts.some((n) => !Number.isFinite(n))
  ) {
    return null;
  }
  const targetUtc = Date.UTC(targetParts[0], targetParts[1] - 1, targetParts[2]);
  const baseUtc = Date.UTC(baseParts[0], baseParts[1] - 1, baseParts[2]);
  return Math.round((targetUtc - baseUtc) / 86_400_000);
}

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  sale: 'বিক্রি',
  purchase: 'মালামাল ক্রয়',
  expense: 'দোকান খরচ',
  due_collection: 'বাকি আদায়',
  due_payment: 'মহাজন পরিশোধ',
  balance_add: 'ব্যালেন্স যোগ',
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'নগদ ক্যাশ',
  bkash: 'বিকাশ',
  nagad: 'নগদ (অ্যাপ)',
  bank: 'ব্যাংক',
  due: 'সম্পূর্ণ বাকি',
};

export const EXPENSE_CATEGORIES = [
  'দোকান ভাড়া',
  'বিদ্যুৎ ও ইন্টারনেট বিল',
  'কর্মচারী বেতন',
  'পরিবহন ও যাতায়াত',
  'আপ্যায়ন ও চা-নাস্তা',
  'মেরামত ও রক্ষণাবেক্ষণ',
  'অন্যান্য খরচ',
];

export const PRODUCT_CATEGORIES = [
  'চাল ও ডাল',
  'তেল ও মসলা',
  'বিস্কুট ও স্ন্যাকস',
  'পানীয় ও দুগ্ধজাত',
  'সাবান ও প্রসাধনী',
  'স্টেশনারি',
  'অন্যান্য',
];

export const PRODUCT_UNITS = ['পিস', 'কেজি', 'লিটার', 'প্যাকেট', 'বস্তা', 'বোতল', 'ডজন'];
