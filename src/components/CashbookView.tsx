import React, { useMemo, useState } from 'react';
import { Edit3, Printer, Search, Trash2 } from 'lucide-react';
import { Transaction, TransactionType } from '../types';
import {
  PAYMENT_METHOD_LABEL,
  TRANSACTION_TYPE_LABEL,
  formatDateBn,
  formatNumberBn,
  formatTaka,
  getDaysAgoISO,
  getTodayISO,
} from '../utils/format';

interface CashbookViewProps {
  transactions: Transaction[];
  onAddNew: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onPrintReceipt: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

type DateFilter = 'today' | '7d' | 'month' | 'all';
type TypeFilter = 'all' | TransactionType;

export const CashbookView: React.FC<CashbookViewProps> = ({
  transactions,
  onAddNew,
  onEditTransaction,
  onPrintReceipt,
  onDeleteTransaction,
}) => {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const today = getTodayISO();
  const sevenDaysAgo = getDaysAgoISO(6);
  const currentMonthPrefix = today.slice(0, 7);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (dateFilter === 'today' && tx.date !== today) return false;
      if (dateFilter === '7d' && tx.date < sevenDaysAgo) return false;
      if (dateFilter === 'month' && !tx.date.startsWith(currentMonthPrefix)) return false;

      if (q) {
        const hay = `${tx.title} ${tx.category} ${tx.partyName ?? ''} ${tx.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, typeFilter, dateFilter, search, today, sevenDaysAgo, currentMonthPrefix]);

  const summary = useMemo(() => {
    let totalSales = 0;
    let totalProfit = 0;
    let totalBuyingCost = 0;
    let totalShopExpense = 0;
    let totalCashIn = 0;
    let totalDuePayment = 0;

    for (const tx of filtered) {
      if (tx.type === 'sale') {
        totalSales += tx.totalAmount;
        totalProfit += tx.profitAmount ?? 0;
        totalBuyingCost += tx.costAmount ?? 0;
        totalCashIn += tx.paidAmount;
      } else if (tx.type === 'due_collection' || tx.type === 'balance_add') {
        totalCashIn += tx.paidAmount;
      } else if (tx.type === 'purchase') {
        totalBuyingCost += tx.paidAmount;
      } else if (tx.type === 'expense') {
        totalShopExpense += tx.paidAmount;
      } else if (tx.type === 'due_payment') {
        totalDuePayment += tx.paidAmount;
      }
    }
    return {
      totalSales,
      totalProfit,
      totalBuyingCost,
      totalShopExpense,
      cashBalance: totalCashIn - totalBuyingCost - totalShopExpense - totalDuePayment,
    };
  }, [filtered]);

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="পণ্য, ক্রেতা বা বিবরণ দিয়ে খুঁজুন..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'today', label: 'আজ' },
                  { id: '7d', label: '৭ দিন' },
                  { id: 'month', label: 'এই মাস' },
                  { id: 'all', label: 'সব সময়' },
                ] as { id: DateFilter; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDateFilter(item.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    dateFilter === item.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-teal-600"
            >
              <option value="all">সব ধরনের লেনদেন</option>
              <option value="sale">শুধু বিক্রি</option>
              <option value="purchase">মালামাল ক্রয়</option>
              <option value="expense">দোকান খরচ</option>
              <option value="due_collection">বাকি আদায়</option>
              <option value="due_payment">মহাজন পরিশোধ</option>
              <option value="balance_add">ব্যালেন্স যোগ</option>
            </select>
          </div>
        </div>

        {/* Summary strip */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs">
          <span className="text-slate-500">
            মোট এন্ট্রি:{' '}
            <strong className="text-slate-900 tabular-nums">{formatNumberBn(filtered.length)}</strong>{' '}
            টি
          </span>
          <div className="flex flex-wrap items-center gap-5">
            <span className="text-slate-600">
              বিক্রি:{' '}
              <strong className="font-mono text-emerald-700 tabular-nums">
                {formatTaka(summary.totalSales)}
              </strong>
            </span>
            <span className="text-slate-600">
              কেনা খরচ:{' '}
              <strong className="font-mono text-rose-700 tabular-nums">
                {formatTaka(summary.totalBuyingCost)}
              </strong>
            </span>
            <span className="text-slate-600">
              লিখিত লাভ:{' '}
              <strong className="font-mono text-emerald-700 tabular-nums">
                {formatTaka(summary.totalProfit)}
              </strong>
            </span>
            <span className="text-slate-600">
              ক্যাশ ব্যালেন্স (কেনা খরচ বাদে):{' '}
              <strong
                className={`font-mono tabular-nums ${
                  summary.cashBalance >= 0 ? 'text-teal-700' : 'text-rose-700'
                }`}
              >
                {formatTaka(summary.cashBalance)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-slate-600">এই ফিল্টারে কোনো লেনদেন পাওয়া যায়নি।</p>
            <button
              type="button"
              onClick={onAddNew}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
            >
              + নতুন লেনদেন যোগ করুন
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((tx) => {
                const isInflow =
                  tx.type === 'sale' || tx.type === 'due_collection' || tx.type === 'balance_add';
                return (
                  <div key={tx.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{tx.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="tabular-nums">{formatDateBn(tx.date)}</span>
                          <span aria-hidden="true"> · </span>
                          <span className={isInflow ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
                            {TRANSACTION_TYPE_LABEL[tx.type]}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{PAYMENT_METHOD_LABEL[tx.paymentMethod]}</span>
                          {tx.partyName && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-slate-700">{tx.partyName}</span>
                            </>
                          )}
                        </div>
                        {tx.note && <div className="text-[11px] text-slate-400 mt-0.5">{tx.note}</div>}
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-sm font-mono font-bold tabular-nums ${
                            isInflow ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isInflow ? '+' : '-'}
                          {formatTaka(tx.totalAmount)}
                        </div>
                        {tx.type === 'sale' && tx.costAmount !== undefined && (
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                            কেনা {formatTaka(tx.costAmount)}
                          </div>
                        )}
                        {tx.type === 'sale' && tx.profitAmount !== undefined && (
                          <div className="text-[11px] font-mono text-teal-700 tabular-nums">
                            লাভ {formatTaka(tx.profitAmount)}
                          </div>
                        )}
                        {tx.dueAmount > 0 && (
                          <div className="text-[11px] font-mono text-amber-700 tabular-nums">
                            বাকি {formatTaka(tx.dueAmount)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>এডিট</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintReceipt(tx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>মেমো</span>
                      </button>
                      {confirmId === tx.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTransaction(tx.id);
                            setConfirmId(null);
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-md hover:bg-rose-700"
                        >
                          মুছুন
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmId(tx.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                          aria-label="মুছে ফেলুন"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">তারিখ</th>
                    <th className="py-3 px-4">বিবরণ ও খাত</th>
                    <th className="py-3 px-4">মাধ্যম</th>
                    <th className="py-3 px-4 text-right">মোট বিল</th>
                    <th className="py-3 px-4 text-right">কেনা খরচ</th>
                    <th className="py-3 px-4 text-right">লাভ</th>
                    <th className="py-3 px-4 text-right">বাকি</th>
                    <th className="py-3 px-6 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((tx) => {
                    const isInflow =
                      tx.type === 'sale' || tx.type === 'due_collection' || tx.type === 'balance_add';
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-6 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDateBn(tx.date)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{tx.title}</div>
                          <div className="text-xs text-slate-500">
                            <span className={isInflow ? 'text-emerald-700' : 'text-rose-700'}>
                              {TRANSACTION_TYPE_LABEL[tx.type]}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{tx.category}</span>
                            {tx.partyName && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="text-slate-700">{tx.partyName}</span>
                              </>
                            )}
                          </div>
                          {tx.note && <div className="text-xs text-slate-400 mt-0.5">{tx.note}</div>}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {PAYMENT_METHOD_LABEL[tx.paymentMethod]}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-semibold whitespace-nowrap tabular-nums ${
                            isInflow ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isInflow ? '+' : '-'}
                          {formatTaka(tx.totalAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {tx.type === 'sale' && tx.costAmount !== undefined ? (
                            formatTaka(tx.costAmount)
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs whitespace-nowrap tabular-nums">
                          {tx.type === 'sale' && tx.profitAmount !== undefined ? (
                            <span className="text-teal-700 font-semibold">
                              {formatTaka(tx.profitAmount)}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs whitespace-nowrap tabular-nums">
                          {tx.dueAmount > 0 ? (
                            <span className="text-amber-700 font-semibold">
                              {formatTaka(tx.dueAmount)}
                            </span>
                          ) : (
                            <span className="text-slate-400">পরিশোধিত</span>
                          )}
                        </td>
                        <td className="py-3 px-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditTransaction(tx)}
                              className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-colors"
                              title="হিসাব সম্পাদনা"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintReceipt(tx)}
                              className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-colors"
                              title="মেমো প্রিন্ট"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {confirmId === tx.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteTransaction(tx.id);
                                  setConfirmId(null);
                                }}
                                onMouseLeave={() => setConfirmId(null)}
                                className="px-2 py-1 text-xs font-semibold text-white bg-rose-600 rounded hover:bg-rose-700"
                              >
                                মুছুন
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmId(tx.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                                title="মুছে ফেলুন"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
