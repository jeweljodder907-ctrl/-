import React from 'react';
import { Printer, X } from 'lucide-react';
import { ShopProfile, Transaction } from '../types';
import {
  PAYMENT_METHOD_LABEL,
  TRANSACTION_TYPE_LABEL,
  formatDateBn,
  formatTaka,
} from '../utils/format';

interface ReceiptModalProps {
  transaction: Transaction | null;
  profile: ShopProfile;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ transaction, profile, onClose }) => {
  if (!transaction) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden print:shadow-none print:border-0 print:max-w-none">
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">ক্যাশ মেমো প্রিভিউ</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              প্রিন্ট করুন
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 text-slate-900 space-y-5 print:p-2">
          <div className="text-center border-b border-dashed border-slate-300 pb-4 space-y-1">
            <h4 className="text-xl font-bold text-slate-900">{profile.shopName}</h4>
            {profile.address && <p className="text-xs text-slate-600">{profile.address}</p>}
            {profile.phone && (
              <p className="text-xs text-slate-600 tabular-nums">মোবাইল: {profile.phone}</p>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>তারিখ: {formatDateBn(transaction.date)}</span>
            <span className="font-mono tabular-nums">
              মেমো #{transaction.id.slice(-6).toUpperCase()}
            </span>
          </div>

          {transaction.partyName && (
            <div className="text-sm text-slate-800 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
              ক্রেতা / পক্ষ: <strong>{transaction.partyName}</strong>
            </div>
          )}

          <div className="border-t border-b border-slate-200 py-3 space-y-2">
            <div className="flex items-start justify-between gap-4 text-sm">
              <div>
                <p className="font-medium text-slate-900">{transaction.title}</p>
                <p className="text-xs text-slate-500">
                  {TRANSACTION_TYPE_LABEL[transaction.type]} ·{' '}
                  {PAYMENT_METHOD_LABEL[transaction.paymentMethod]}
                </p>
              </div>
              <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                {formatTaka(transaction.totalAmount)}
              </span>
            </div>
            {transaction.note && (
              <p className="text-xs text-slate-500 pt-1">নোট: {transaction.note}</p>
            )}
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>মোট বিল</span>
              <span className="font-mono tabular-nums">{formatTaka(transaction.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>জমা / পরিশোধিত</span>
              <span className="font-mono tabular-nums">{formatTaka(transaction.paidAmount)}</span>
            </div>
            {transaction.dueAmount > 0 && (
              <div className="flex justify-between text-rose-700 font-semibold pt-1 border-t border-slate-100">
                <span>বাকি থাকলো</span>
                <span className="font-mono tabular-nums">{formatTaka(transaction.dueAmount)}</span>
              </div>
            )}
          </div>

          <div className="text-center pt-4 border-t border-dashed border-slate-300 text-xs text-slate-500">
            আমাদের দোকান থেকে কেনাকাটার জন্য ধন্যবাদ!
          </div>
        </div>
      </div>
    </div>
  );
};
