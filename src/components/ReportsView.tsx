import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, FileSpreadsheet, RotateCcw, Share2, Trash2, Upload } from 'lucide-react';
import { ShopProfile, ShopState, Transaction } from '../types';
import { parseBackupFile } from '../utils/backupPdf';
import {
  TRANSACTION_TYPE_LABEL,
  formatDateBn,
  formatNumberBn,
  formatTaka,
  getTodayISO,
} from '../utils/format';
import { BackupShareSheet } from './BackupShareSheet';

interface ReportsViewProps {
  state: ShopState;
  onUpdateProfile: (profile: ShopProfile) => void;
  onRestoreData: (next: ShopState) => void;
  onLoadSample: () => void;
  onClearAll: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  state,
  onUpdateProfile,
  onRestoreData,
  onLoadSample,
  onClearAll,
}) => {
  const { profile, transactions } = state;

  const [shopName, setShopName] = useState(profile.shopName);
  const [ownerName, setOwnerName] = useState(profile.ownerName);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setShopName(profile.shopName);
    setOwnerName(profile.ownerName);
    setPhone(profile.phone);
    setAddress(profile.address);
  }, [profile]);

  const [selectedMonth, setSelectedMonth] = useState(getTodayISO().slice(0, 7));
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [showShareSheet, setShowShareSheet] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const monthStats = useMemo(() => {
    let sales = 0;
    let recordedProfit = 0;
    let buyingCost = 0;
    let shopExpense = 0;
    let dueCollected = 0;
    let cashIn = 0;
    let duePaid = 0;
    const expenseByCat: Record<string, number> = {};

    for (const tx of transactions) {
      if (!tx.date.startsWith(selectedMonth)) continue;
      if (tx.type === 'sale') {
        sales += tx.totalAmount;
        recordedProfit += tx.profitAmount ?? 0;
        buyingCost += tx.costAmount ?? 0;
        cashIn += tx.paidAmount;
      } else if (tx.type === 'due_collection') {
        dueCollected += tx.paidAmount;
        cashIn += tx.paidAmount;
      } else if (tx.type === 'balance_add') {
        cashIn += tx.paidAmount;
      } else if (tx.type === 'purchase') {
        buyingCost += tx.paidAmount;
      } else if (tx.type === 'expense') {
        shopExpense += tx.paidAmount;
        expenseByCat[tx.category] = (expenseByCat[tx.category] ?? 0) + tx.paidAmount;
      } else if (tx.type === 'due_payment') {
        duePaid += tx.paidAmount;
      }
    }

    const cashBalance = cashIn - buyingCost - shopExpense - duePaid;
    const netProfitAfterExpense = recordedProfit - shopExpense;

    const categoryRows = Object.entries(expenseByCat)
      .map(([cat, amount]) => ({ cat, amount }))
      .sort((a, b) => b.amount - a.amount);

    return {
      sales,
      recordedProfit,
      buyingCost,
      shopExpense,
      dueCollected,
      cashBalance,
      netProfitAfterExpense,
      categoryRows,
    };
  }, [transactions, selectedMonth]);

  // Daily Cash Balance Sheet (excluding buying costs)
  const dailyLedger = useMemo(() => {
    const map = new Map<
      string,
      {
        date: string;
        sales: number;
        cashIn: number;
        buyingCost: number;
        shopExpense: number;
        profit: number;
        duePaid: number;
      }
    >();

    for (const tx of transactions) {
      if (!tx.date.startsWith(selectedMonth)) continue;
      const existing = map.get(tx.date) ?? {
        date: tx.date,
        sales: 0,
        cashIn: 0,
        buyingCost: 0,
        shopExpense: 0,
        profit: 0,
        duePaid: 0,
      };
      if (tx.type === 'sale') {
        existing.sales += tx.totalAmount;
        existing.cashIn += tx.paidAmount;
        existing.buyingCost += tx.costAmount ?? 0;
        existing.profit += tx.profitAmount ?? 0;
      } else if (tx.type === 'due_collection' || tx.type === 'balance_add') {
        existing.cashIn += tx.paidAmount;
      } else if (tx.type === 'purchase') {
        existing.buyingCost += tx.paidAmount;
      } else if (tx.type === 'expense') {
        existing.shopExpense += tx.paidAmount;
      } else if (tx.type === 'due_payment') {
        existing.duePaid += tx.paidAmount;
      }
      map.set(tx.date, existing);
    }

    return Array.from(map.values())
      .map((row) => ({
        ...row,
        cashBalance: row.cashIn - row.buyingCost - row.shopExpense - row.duePaid,
      }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [transactions, selectedMonth]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      shopName: shopName.trim() || 'আমার দোকান',
      ownerName: ownerName.trim(),
      phone: phone.trim(),
      address: address.trim(),
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khatapotro-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('ব্যাকআপ ফাইল ডাউনলোড হয়েছে।');
    setTimeout(() => setStatusMessage(''), 3000);
  };

  const handleShareBackup = () => {
    setShowShareSheet(true);
  };

  const handleExportCSV = () => {
    const header = [
      'Date',
      'Type',
      'Category',
      'Title',
      'Party',
      'PaymentMethod',
      'TotalAmount',
      'PaidAmount',
      'BuyingCost',
      'Profit',
      'DueAmount',
      'Note',
    ];
    const rows = transactions.map((t: Transaction) => [
      t.date,
      TRANSACTION_TYPE_LABEL[t.type],
      t.category,
      `"${(t.title || '').replace(/"/g, '""')}"`,
      `"${(t.partyName || '').replace(/"/g, '""')}"`,
      t.paymentMethod,
      t.totalAmount,
      t.paidAmount,
      t.costAmount ?? '',
      t.profitAmount ?? '',
      t.dueAmount,
      `"${(t.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dokan-hisab-${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('CSV এক্সপোর্ট সম্পন্ন হয়েছে।');
    setTimeout(() => setStatusMessage(''), 3000);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseBackupFile(file);
      onRestoreData(parsed);
      setShopName(parsed.profile.shopName);
      setOwnerName(parsed.profile.ownerName);
      setPhone(parsed.profile.phone);
      setAddress(parsed.profile.address);
      setStatusMessage('ব্যাকআপ থেকে ডাটা সফলভাবে রিস্টোর হয়েছে।');
    } catch {
      setStatusMessage('সঠিক ব্যাকআপ (পিডিএফ বা JSON) ফাইল নির্বাচন করুন।');
    }
    setTimeout(() => setStatusMessage(''), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Month Selector & Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              মাসিক আয়-ব্যয়, লাভ ও ক্যাশ ব্যালেন্স রিপোর্ট
            </h2>
            <p className="text-xs text-slate-500">
              মাস অনুযায়ী বিক্রি, কেনা খরচ বাদ দিয়ে ক্যাশ ব্যালেন্স এবং নিট লাভ দেখুন
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="report-month" className="text-xs font-medium text-slate-600">
              মাস বাছাই:
            </label>
            <input
              id="report-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-xs text-slate-500">মোট বিক্রি</span>
            <p className="mt-1 text-xl font-bold text-slate-900 font-mono tabular-nums">
              {formatTaka(monthStats.sales)}
            </p>
            <span className="text-[11px] text-slate-500">
              লিখিত লাভ: {formatTaka(monthStats.recordedProfit)}
            </span>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-xs text-slate-500">মোট কেনা খরচ</span>
            <p className="mt-1 text-xl font-bold text-rose-700 font-mono tabular-nums">
              {formatTaka(monthStats.buyingCost)}
            </p>
            <span className="text-[11px] text-slate-500">ক্রয় ও বিক্রির আসল খরচ</span>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-xs text-slate-500">দোকান খরচ</span>
            <p className="mt-1 text-xl font-bold text-slate-900 font-mono tabular-nums">
              {formatTaka(monthStats.shopExpense)}
            </p>
            <span className="text-[11px] text-slate-500">
              ভাড়া, বিল ও অন্যান্য · বাকি আদায় {formatTaka(monthStats.dueCollected)}
            </span>
          </div>
          <div className="p-4 bg-teal-50/70 border border-teal-200 rounded-lg">
            <span className="text-xs font-medium text-teal-900">
              মাসিক ক্যাশ ব্যালেন্স (কেনা খরচ বাদে)
            </span>
            <p
              className={`mt-1 text-xl font-bold font-mono tabular-nums ${
                monthStats.cashBalance >= 0 ? 'text-teal-800' : 'text-rose-700'
              }`}
            >
              {formatTaka(monthStats.cashBalance)}
            </p>
            <span className="text-[11px] text-teal-800">
              খরচ বাদে নিট লাভ: {formatTaka(monthStats.netProfitAfterExpense)}
            </span>
          </div>
        </div>

        {/* Daily Cash Balance Table */}
        <div className="pt-2">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            প্রতিদিনের ক্যাশ ব্যালেন্স খাতা (কেনা খরচ বাদ দিয়ে)
          </h3>
          {dailyLedger.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">এই মাসে কোনো লেনদেন রেকর্ড করা হয়নি।</p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">তারিখ</th>
                    <th className="py-2.5 px-4 text-right">মোট বিক্রি</th>
                    <th className="py-2.5 px-4 text-right">নগদ জমা ও আদায়</th>
                    <th className="py-2.5 px-4 text-right">কেনা খরচ</th>
                    <th className="py-2.5 px-4 text-right">দোকান খরচ</th>
                    <th className="py-2.5 px-4 text-right">লিখিত লাভ</th>
                    <th className="py-2.5 px-4 text-right">ক্যাশ ব্যালেন্স</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {dailyLedger.map((row) => (
                    <tr key={row.date} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap tabular-nums">
                        {formatDateBn(row.date)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-900 whitespace-nowrap tabular-nums">
                        {formatTaka(row.sales)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
                        {formatTaka(row.cashIn)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-rose-700 whitespace-nowrap tabular-nums">
                        {formatTaka(row.buyingCost)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-600 whitespace-nowrap tabular-nums">
                        {formatTaka(row.shopExpense + row.duePaid)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-teal-700 whitespace-nowrap tabular-nums">
                        {formatTaka(row.profit)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-bold whitespace-nowrap tabular-nums ${
                          row.cashBalance >= 0 ? 'text-teal-800' : 'text-rose-700'
                        }`}
                      >
                        {formatTaka(row.cashBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Category Expense Breakdown */}
        {monthStats.categoryRows.length > 0 && (
          <div className="pt-2">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">খরচের খাতওয়ারি হিসাব</h3>
            <div className="space-y-3">
              {monthStats.categoryRows.map((row) => {
                const pct =
                  monthStats.shopExpense > 0
                    ? Math.round((row.amount / monthStats.shopExpense) * 100)
                    : 0;
                return (
                  <div key={row.cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{row.cat}</span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {formatTaka(row.amount)} ({formatNumberBn(pct)}%)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom 2-Column Split: Shop Profile + Data Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">দোকানের তথ্য</h3>
              <p className="text-xs text-slate-500">ক্যাশ মেমো প্রিন্ট ও হেডারে ব্যবহৃত হবে</p>
            </div>
            {profileSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="w-3.5 h-3.5" />
                সংরক্ষিত
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">দোকানের নাম</label>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">মালিকের নাম</label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">মোবাইল নম্বর</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">দোকানের ঠিকানা</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
            >
              তথ্য সংরক্ষণ করুন
            </button>
          </div>
        </form>

        {/* Backup & Data Controls */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">ডাটা ব্যাকআপ ও এক্সপোর্ট</h3>
              <p className="text-xs text-slate-500">
                ফোনে <strong>ড্রাইভ / শেয়ার ব্যাকআপ</strong> চাপলে Android-এর শেয়ার মেনু থেকে আপনার
                ইচ্ছামতো যেকোনো Google Drive অ্যাকাউন্টে ব্যাকআপ রাখতে পারবেন, এবং রিস্টোরের সময়ও
                Drive থেকে ফাইল বাছাই করতে পারবেন।
              </p>
            </div>

            {statusMessage && (
              <p className="text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 px-3 py-2 rounded-lg">
                {statusMessage}
              </p>
            )}

            <button
              type="button"
              onClick={handleShareBackup}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              যেকোনো Google Drive / শেয়ারে ব্যাকআপ রাখুন
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleExportCSV}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                এক্সেল (CSV) ডাউনলোড
              </button>
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <Download className="w-4 h-4 text-teal-700" />
                ব্যাকআপ (JSON) সেভ
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <Upload className="w-4 h-4 text-slate-600" />
                ব্যাকআপ রিস্টোর করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  onLoadSample();
                  setStatusMessage('নমুনা দোকানের হিসাব লোড করা হয়েছে।');
                  setTimeout(() => setStatusMessage(''), 3000);
                }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <RotateCcw className="w-4 h-4 text-slate-600" />
                নমুনা ডাটা লোড করুন
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.json,.txt,application/pdf,application/json,text/plain"
              onChange={(e) => void handleRestoreFile(e)}
              className="hidden"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500">সব হিসাব মুছে নতুন করে শুরু করতে চান?</span>
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                    setStatusMessage('সব হিসাব মুছে ফেলা হয়েছে।');
                    setTimeout(() => setStatusMessage(''), 3000);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700"
                >
                  হ্যাঁ, সব মুছুন
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 bg-rose-50 rounded-lg hover:bg-rose-100 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                সব ডাটা মুছুন
              </button>
            )}
          </div>
        </div>
      </div>

      <BackupShareSheet
        isOpen={showShareSheet}
        shopState={state}
        onClose={() => setShowShareSheet(false)}
        onBackupSuccess={(msg) => {
          setStatusMessage(msg);
          setTimeout(() => setStatusMessage(''), 4000);
        }}
      />
    </div>
  );
};
