import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Calculator,
  Calendar,
  ChevronRight,
  Edit3,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { NavTab, Party, PaymentMethod, Product, Transaction } from '../types';
import {
  PAYMENT_METHOD_LABEL,
  TRANSACTION_TYPE_LABEL,
  formatDateBn,
  formatFullDateBn,
  formatNumberBn,
  formatShortDateBn,
  formatTaka,
  getDaysAgoISO,
  getDaysUntilDate,
  getTodayISO,
} from '../utils/format';
import { ModalEntryType } from './TransactionModal';

interface DashboardViewProps {
  transactions: Transaction[];
  parties: Party[];
  products: Product[];
  onQuickAdd: (type: ModalEntryType, method?: PaymentMethod) => void;
  onEditTransaction: (tx: Transaction) => void;
  onNavigate: (tab: NavTab) => void;
  onPrintReceipt: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  transactions,
  parties,
  products,
  onQuickAdd,
  onEditTransaction,
  onNavigate,
  onPrintReceipt,
  onDeleteTransaction,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [showAllExpiry, setShowAllExpiry] = useState(false);
  const [summaryModalType, setSummaryModalType] = useState<'expense' | 'purchase' | null>(null);
  const [cashSheetMode, setCashSheetMode] = useState<'in' | 'out' | null>(null);

  const today = getTodayISO();

  const metrics = useMemo(() => {
    let todaySales = 0;
    let todayCashSale = 0;
    let todayProfit = 0;
    let todayCashIn = 0;
    let todayDueCollected = 0;
    let todayDue = 0;
    let todayPurchasePaid = 0;
    let todayShopExpense = 0;
    let todayDuePayment = 0;
    let totalCashInAll = 0;
    let totalOutflowAll = 0;

    for (const tx of transactions) {
      if (tx.type === 'sale') {
        totalCashInAll += tx.paidAmount;
      } else if (tx.type === 'due_collection' || tx.type === 'balance_add') {
        totalCashInAll += tx.paidAmount;
      } else if (tx.type === 'purchase' || tx.type === 'expense' || tx.type === 'due_payment') {
        totalOutflowAll += tx.paidAmount;
      }

      if (tx.date === today) {
        if (tx.type === 'sale') {
          todaySales += tx.totalAmount;
          todayCashSale += tx.paidAmount;
          todayProfit += tx.profitAmount ?? 0;
          todayCashIn += tx.paidAmount;
          todayDue += tx.dueAmount;
        } else if (tx.type === 'due_collection') {
          todayCashIn += tx.paidAmount;
          todayDueCollected += tx.paidAmount;
        } else if (tx.type === 'purchase') {
          todayPurchasePaid += tx.paidAmount;
        } else if (tx.type === 'expense') {
          todayShopExpense += tx.paidAmount;
        } else if (tx.type === 'due_payment') {
          todayDuePayment += tx.paidAmount;
        }
      }
    }

    const todayBuyingCost = todayPurchasePaid;
    const todayTotalOutflow = todayBuyingCost + todayShopExpense + todayDuePayment;
    const todayCashBalance = todayCashIn - todayTotalOutflow;
    const totalCashBalance = totalCashInAll - totalOutflowAll;

    const customersWithDue = parties.filter((p) => p.role === 'customer' && p.balance > 0);
    const totalReceivable = customersWithDue.reduce((sum, p) => sum + p.balance, 0);
    const suppliersWithDue = parties.filter((p) => p.role === 'supplier' && p.balance > 0);
    const totalPayable = suppliersWithDue.reduce((sum, p) => sum + p.balance, 0);

    return {
      todaySales,
      todayCashSale,
      todayProfit,
      todayCashIn,
      todayDueCollected,
      todayDue,
      todayBuyingCost,
      todayPurchasePaid,
      todayShopExpense,
      todayCashBalance,
      totalCashBalance,
      totalReceivable,
      totalPayable,
      dueCustomerCount: customersWithDue.length,
    };
  }, [transactions, parties, today]);

  const weeklySeries = useMemo(() => {
    const days: {
      date: string;
      label: string;
      sales: number;
      cashIn: number;
      buyingCost: number;
      cashBalance: number;
    }[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const dateStr = getDaysAgoISO(i);
      let sales = 0;
      let cashIn = 0;
      let buyingCost = 0;
      let expenses = 0;
      for (const tx of transactions) {
        if (tx.date !== dateStr) continue;
        if (tx.type === 'sale') {
          sales += tx.totalAmount;
          cashIn += tx.paidAmount;
        } else if (tx.type === 'due_collection' || tx.type === 'balance_add') {
          cashIn += tx.paidAmount;
        } else if (tx.type === 'purchase') {
          buyingCost += tx.paidAmount;
        } else if (tx.type === 'expense' || tx.type === 'due_payment') {
          expenses += tx.paidAmount;
        }
      }
      days.push({
        date: dateStr,
        label: i === 0 ? 'আজ' : formatShortDateBn(dateStr),
        sales,
        cashIn,
        buyingCost,
        cashBalance: cashIn - buyingCost - expenses,
      });
    }
    const maxVal = Math.max(1000, ...days.flatMap((d) => [d.sales, d.buyingCost]));
    return { days, maxVal };
  }, [transactions]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= p.minStock).slice(0, 5),
    [products]
  );

  const expiryProducts = useMemo(() => {
    return products
      .filter((p): p is Product & { expiryDate: string } => Boolean(p.expiryDate))
      .map((p) => ({
        product: p,
        daysLeft: getDaysUntilDate(p.expiryDate, today),
      }))
      .sort((a, b) => a.product.expiryDate.localeCompare(b.product.expiryDate));
  }, [products, today]);

  const visibleExpiryProducts = useMemo(
    () => (showAllExpiry ? expiryProducts : expiryProducts.slice(0, 6)),
    [expiryProducts, showAllExpiry]
  );

  const recentTransactions = useMemo(() => transactions.slice(0, 7), [transactions]);

  const todayExpenseSummary = useMemo(() => {
    const items = transactions.filter((tx) => tx.date === today && tx.type === 'expense');
    const byCat: Record<string, { amount: number; count: number }> = {};
    let total = 0;
    for (const tx of items) {
      total += tx.paidAmount;
      const cat = tx.category || 'সাধারণ খরচ';
      if (!byCat[cat]) byCat[cat] = { amount: 0, count: 0 };
      byCat[cat].amount += tx.paidAmount;
      byCat[cat].count += 1;
    }
    const categories = Object.entries(byCat)
      .map(([category, info]) => ({ category, ...info }))
      .sort((a, b) => b.amount - a.amount);
    return { items, total, categories };
  }, [transactions, today]);

  const todayPurchaseSummary = useMemo(() => {
    const items = transactions.filter((tx) => tx.date === today && tx.type === 'purchase');
    let totalAmount = 0;
    let paidAmount = 0;
    let dueAmount = 0;
    for (const tx of items) {
      totalAmount += tx.totalAmount;
      paidAmount += tx.paidAmount;
      dueAmount += tx.dueAmount;
    }
    return { items, totalAmount, paidAmount, dueAmount };
  }, [transactions, today]);

  const activeDayData =
    weeklySeries.days.find((d) => d.date === hoveredDay) ??
    weeklySeries.days[weeklySeries.days.length - 1];

  return (
    <div className="space-y-4">
      {/* 4 Circular Quick Action Shortcuts (বিক্রি, টাকা পেলাম, বাকি, খরচ) */}
      <div className="grid grid-cols-4 gap-2 sm:gap-4 pt-1">
        <button
          type="button"
          onClick={() => onQuickAdd('sale', 'cash')}
          className="flex flex-col items-center gap-1.5 group"
        >
          <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#E6F4EA] text-[#0B7D2B] flex items-center justify-center group-hover:bg-[#d5ecd9] group-active:scale-95 transition-all">
            <Calculator className="w-6 h-6" />
          </span>
          <span className="text-xs font-medium text-slate-800 whitespace-nowrap">বিক্রি</span>
        </button>

        <button
          type="button"
          onClick={() => onQuickAdd('due_collection', 'cash')}
          className="flex flex-col items-center gap-1.5 group"
        >
          <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#E6F4EA] text-[#0B7D2B] flex items-center justify-center group-hover:bg-[#d5ecd9] group-active:scale-95 transition-all">
            <Banknote className="w-6 h-6" />
          </span>
          <span className="text-xs font-medium text-slate-800 whitespace-nowrap">টাকা পেলাম</span>
        </button>

        <button
          type="button"
          onClick={() => onQuickAdd('sale', 'due')}
          className="flex flex-col items-center gap-1.5 group"
        >
          <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#FDECEC] text-[#C42525] flex items-center justify-center group-hover:bg-[#fbdcdc] group-active:scale-95 transition-all">
            <UserPlus className="w-6 h-6" />
          </span>
          <span className="text-xs font-medium text-slate-800 whitespace-nowrap">বাকি</span>
        </button>

        <button
          type="button"
          onClick={() => onQuickAdd('expense', 'cash')}
          className="flex flex-col items-center gap-1.5 group"
        >
          <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#FDECEC] text-[#C42525] flex items-center justify-center group-hover:bg-[#fbdcdc] group-active:scale-95 transition-all">
            <ReceiptText className="w-6 h-6" />
          </span>
          <span className="text-xs font-medium text-slate-800 whitespace-nowrap">খরচ</span>
        </button>
      </div>

      {/* Section Title: আজকের হিসাব + Full Bengali Date */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-base sm:text-lg font-bold text-slate-900">আজকের হিসাব</h2>
        <span className="text-xs sm:text-sm text-slate-500 tabular-nums">
          {formatFullDateBn(today)}
        </span>
      </div>

      {/* Hero Forest-Green Card */}
      <div className="rounded-2xl bg-[#0B7D2B] text-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-white/95">আজকের বিক্রি</span>
          <button
            type="button"
            onClick={() => onNavigate('cashbook')}
            className="inline-flex items-center gap-0.5 text-sm font-medium text-white/95 hover:text-white transition-colors whitespace-nowrap"
          >
            <span>বিস্তারিত</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-2 text-[32px] sm:text-4xl font-bold leading-tight tracking-tight tabular-nums">
          {formatTaka(metrics.todaySales, metrics.todaySales % 1 !== 0)}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] sm:text-sm font-normal not-italic text-white/90 tabular-nums">
          <span className="whitespace-nowrap">নগদ {formatTaka(metrics.todayCashSale)}</span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">বাকিতে {formatTaka(metrics.todayDue)}</span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onQuickAdd('balance_add', 'cash')}
            className="whitespace-nowrap hover:text-white transition-colors"
            title="হাতে লিখে ব্যালেন্স যোগ করুন"
          >
            ব্যালেন্স {formatTaka(metrics.totalCashBalance, metrics.totalCashBalance % 1 !== 0)}
          </button>
        </div>
      </div>

      {/* 2x2 Metric Grid */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('due')}
          className="text-left bg-white rounded-2xl border border-slate-200/70 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-4 hover:border-[#0B7D2B]/40 transition-colors"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <Banknote className="w-4 h-4 text-[#0B7D2B] shrink-0" />
            <span className="truncate">টাকা পেয়েছি</span>
          </div>
          <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#0B7D2B] tabular-nums">
            {formatTaka(metrics.todayDueCollected)}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">বাকি থেকে আদায়</p>
        </button>

        <button
          type="button"
          onClick={() => setSummaryModalType('expense')}
          className="text-left bg-white rounded-2xl border border-slate-200/70 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-4 hover:border-[#C42525]/40 transition-colors"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <ReceiptText className="w-4 h-4 text-[#C42525] shrink-0" />
            <span className="truncate">খরচ</span>
          </div>
          <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#C42525] tabular-nums">
            {formatTaka(metrics.todayShopExpense)}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">ভাড়া, বিল, বেতন...</p>
        </button>

        <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <TrendingUp className="w-4 h-4 text-[#0B7D2B] shrink-0" />
            <span className="truncate">আনুমানিক লাভ</span>
          </div>
          <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#0B7D2B] tabular-nums">
            {formatTaka(metrics.todayProfit, metrics.todayProfit % 1 !== 0)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSummaryModalType('purchase')}
          className="text-left bg-white rounded-2xl border border-slate-200/70 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-4 hover:border-[#0B7D2B]/40 transition-colors"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <Truck className="w-4 h-4 text-[#0B7D2B] shrink-0" />
            <span className="truncate">মাল কিনেছি</span>
          </div>
          <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#0B7D2B] tabular-nums">
            {formatTaka(metrics.todayBuyingCost)}
          </p>
        </button>
      </div>

      {/* 2 Side-by-Side Primary Action Buttons (ক্যাশ আউট | ক্যাশ ইন) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setCashSheetMode('out')}
          className="rounded-2xl bg-[#C42525] hover:bg-[#aa1f1f] active:scale-[0.99] text-white px-3.5 py-3.5 flex items-center gap-3 shadow-xs transition-all text-left"
        >
          <span className="w-9 h-9 rounded-full bg-white text-[#C42525] flex items-center justify-center shrink-0">
            <Minus className="w-5 h-5 stroke-[2.75]" />
          </span>
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold leading-tight whitespace-nowrap">
              ক্যাশ আউট
            </p>
            <p className="text-[11px] sm:text-xs text-rose-100 mt-0.5 truncate">খরচ · কেনা</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCashSheetMode('in')}
          className="rounded-2xl bg-[#0B7D2B] hover:bg-[#096823] active:scale-[0.99] text-white px-3.5 py-3.5 flex items-center gap-3 shadow-xs transition-all text-left"
        >
          <span className="w-9 h-9 rounded-full bg-white text-[#0B7D2B] flex items-center justify-center shrink-0">
            <Plus className="w-5 h-5 stroke-[2.75]" />
          </span>
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold leading-tight whitespace-nowrap">
              ক্যাশ ইন
            </p>
            <p className="text-[11px] sm:text-xs text-emerald-100 mt-0.5 truncate">
              বিক্রি · আদায়
            </p>
          </div>
        </button>
      </div>

      {/* বাকির হিসাব (পাবো & দিতে হবে) */}
      <div className="space-y-2.5 pt-1">
        <h2 className="text-base font-bold text-slate-900">বাকির হিসাব</h2>
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-slate-100 overflow-hidden">
          <button
            type="button"
            onClick={() => onNavigate('due')}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 active:bg-slate-100/70 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-full bg-[#E6F4EA] text-[#0B7D2B] flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                  পাবো
                </p>
                <p className="text-xs text-slate-500 truncate">ক্রেতাদের কাছে বাকি</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-base font-bold text-[#0B7D2B] tabular-nums">
                {formatTaka(metrics.totalReceivable)}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('due')}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 active:bg-slate-100/70 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-full bg-[#FDECEC] text-[#C42525] flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                  দিতে হবে
                </p>
                <p className="text-xs text-slate-500 truncate">সরবরাহকারীদের পাওনা</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-base font-bold text-[#C42525] tabular-nums">
                {formatTaka(metrics.totalPayable)}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>
        </div>
      </div>

      {/* Recent Transactions (Mobile Cards with Edit + Desktop Table) */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">সাম্প্রতিক লেনদেন</h2>
          <button
            type="button"
            onClick={() => onNavigate('cashbook')}
            className="text-xs font-semibold text-[#0B7D2B] hover:underline whitespace-nowrap"
          >
            পুরো খাতা দেখুন →
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">এখনো কোনো লেনদেন যুক্ত করা হয়নি।</p>
            <button
              type="button"
              onClick={() => onQuickAdd('sale', 'cash')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0B7D2B] rounded-xl hover:bg-[#096823] transition-colors"
            >
              প্রথম বিক্রি এন্ট্রি করুন
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {recentTransactions.map((tx) => {
                const isInflow =
                  tx.type === 'sale' || tx.type === 'due_collection' || tx.type === 'balance_add';
                return (
                  <div key={tx.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {tx.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="tabular-nums">{formatDateBn(tx.date)}</span>
                          <span aria-hidden="true"> · </span>
                          <span
                            className={
                              isInflow
                                ? 'text-[#0B7D2B] font-medium'
                                : 'text-[#C42525] font-medium'
                            }
                          >
                            {TRANSACTION_TYPE_LABEL[tx.type]}
                          </span>
                          {tx.partyName && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-slate-700">{tx.partyName}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-sm font-bold tabular-nums ${
                            isInflow ? 'text-[#0B7D2B]' : 'text-[#C42525]'
                          }`}
                        >
                          {isInflow ? '' : '-'}
                          {formatTaka(tx.totalAmount)}
                        </div>
                        {tx.type === 'sale' && tx.profitAmount !== undefined && (
                          <div className="text-[11px] text-emerald-700 tabular-nums">
                            লাভ {formatTaka(tx.profitAmount)}
                          </div>
                        )}
                        {tx.dueAmount > 0 && (
                          <div className="text-[11px] text-amber-700 tabular-nums">
                            বাকি {formatTaka(tx.dueAmount)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0B7D2B] bg-[#E6F4EA] rounded-lg hover:bg-[#d5ecd9]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>এডিট</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintReceipt(tx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>মেমো</span>
                      </button>
                      {confirmDeleteId === tx.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTransaction(tx.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#C42525] rounded-lg"
                        >
                          নিশ্চিত?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tx.id)}
                          className="p-1.5 text-slate-400 hover:text-[#C42525] hover:bg-rose-50 rounded-lg"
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
                    <th className="py-3 px-4">বিবরণ ও ধরন</th>
                    <th className="py-3 px-4 text-right">বিক্রি / খরচ</th>
                    <th className="py-3 px-4 text-right">টাকা পেলাম</th>
                    <th className="py-3 px-4 text-right">বাকি</th>
                    <th className="py-3 px-4 text-right">লাভ</th>
                    <th className="py-3 px-6 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentTransactions.map((tx) => {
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
                            <span className={isInflow ? 'text-[#0B7D2B]' : 'text-[#C42525]'}>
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
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-semibold whitespace-nowrap tabular-nums ${
                            isInflow ? 'text-slate-900' : 'text-[#C42525]'
                          }`}
                        >
                          {isInflow ? '' : '-'}
                          {formatTaka(tx.totalAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#0B7D2B] whitespace-nowrap tabular-nums">
                          {isInflow ? (
                            formatTaka(tx.paidAmount)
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
                            <span className="text-slate-400">নাই</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs whitespace-nowrap tabular-nums">
                          {tx.type === 'sale' && tx.profitAmount !== undefined ? (
                            <span className="text-[#0B7D2B] font-semibold">
                              {formatTaka(tx.profitAmount)}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-3 px-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditTransaction(tx)}
                              className="p-1.5 text-slate-500 hover:text-[#0B7D2B] hover:bg-slate-100 rounded-md transition-colors"
                              title="হিসাব সম্পাদনা"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintReceipt(tx)}
                              className="p-1.5 text-slate-500 hover:text-[#0B7D2B] hover:bg-slate-100 rounded-md transition-colors"
                              title="ক্যাশ মেমো প্রিন্ট"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {confirmDeleteId === tx.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteTransaction(tx.id);
                                  setConfirmDeleteId(null);
                                }}
                                onMouseLeave={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs font-semibold text-white bg-[#C42525] rounded hover:bg-[#aa1f1f]"
                              >
                                নিশ্চিত?
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(tx.id)}
                                className="p-1.5 text-slate-400 hover:text-[#C42525] hover:bg-rose-50 rounded-md transition-colors"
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

      {/* 7-Day Chart & Low Stock Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                গত ৭ দিনের বিক্রি, টাকা পেলাম ও ব্যালেন্স
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {activeDayData.label} — বিক্রি{' '}
                <span className="font-mono font-semibold text-[#0B7D2B] tabular-nums">
                  {formatTaka(activeDayData.sales)}
                </span>{' '}
                · কেনা খরচ{' '}
                <span className="font-mono font-semibold text-[#C42525] tabular-nums">
                  {formatTaka(activeDayData.buyingCost)}
                </span>{' '}
                · ব্যালেন্স{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatTaka(activeDayData.cashBalance)}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-[#0B7D2B] inline-block" />
                বিক্রি
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-[#C42525]/70 inline-block" />
                কেনা খরচ
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-32 pt-2 border-b border-slate-200 pb-1.5">
            {weeklySeries.days.map((day) => {
              const saleH = Math.max(4, Math.round((day.sales / weeklySeries.maxVal) * 100));
              const costH = Math.max(4, Math.round((day.buyingCost / weeklySeries.maxVal) * 100));
              const isSelected = activeDayData.date === day.date;
              return (
                <div
                  key={day.date}
                  onMouseEnter={() => setHoveredDay(day.date)}
                  onClick={() => setHoveredDay(day.date)}
                  className={`flex flex-col items-center gap-1.5 h-full justify-end cursor-pointer rounded-md px-1 py-0.5 transition-colors ${
                    isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <div className="w-full flex items-end justify-center gap-1 h-20">
                    <div
                      className="w-2.5 sm:w-3.5 bg-[#0B7D2B] rounded-t transition-all duration-200"
                      style={{ height: `${day.sales === 0 ? 2 : saleH}%` }}
                      title={`বিক্রি: ${formatTaka(day.sales)}`}
                    />
                    <div
                      className="w-2.5 sm:w-3.5 bg-[#C42525]/70 rounded-t transition-all duration-200"
                      style={{ height: `${day.buyingCost === 0 ? 2 : costH}%` }}
                      title={`কেনা খরচ: ${formatTaka(day.buyingCost)}`}
                    />
                  </div>
                  <span
                    className={`text-[11px] whitespace-nowrap ${
                      isSelected ? 'font-semibold text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              কম স্টকের মালপত্র
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-[11px] font-semibold text-[#0B7D2B] hover:underline whitespace-nowrap"
            >
              সব দেখুন
            </button>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">সব পণ্যের পর্যাপ্ত স্টক রয়েছে।</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lowStockProducts.map((prod) => (
                <li key={prod.id} className="py-2 flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium truncate pr-2">{prod.name}</span>
                  <span className="font-mono text-amber-700 font-semibold tabular-nums whitespace-nowrap">
                    {formatNumberBn(prod.stock)} {prod.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Expiry Date Product List at Bottom of Dashboard */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#C42525] shrink-0" />
            <span>এক্সপায়ারি ডেট তালিকা</span>
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="text-xs font-semibold text-[#0B7D2B] hover:underline whitespace-nowrap shrink-0"
          >
            মালপত্র দেখুন →
          </button>
        </div>

        {expiryProducts.length === 0 ? (
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              এখনো কোনো পণ্যে এক্সপায়ারি ডেট যোগ করা হয়নি।
            </p>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="self-start sm:self-auto px-3 py-1.5 text-xs font-semibold text-[#0B7D2B] bg-[#E6F4EA] rounded-lg hover:bg-[#d5ecd9] whitespace-nowrap"
            >
              + পণ্যে মেয়াদ যোগ করুন
            </button>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {visibleExpiryProducts.map(({ product, daysLeft }) => {
                const isExpired = daysLeft !== null && daysLeft < 0;
                const isToday = daysLeft === 0;
                const isSoon = daysLeft !== null && daysLeft > 0 && daysLeft <= 30;
                return (
                  <li
                    key={product.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{product.name}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        <span>
                          স্টক: {formatNumberBn(product.stock)} {product.unit}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>মেয়াদ: {formatFullDateBn(product.expiryDate)}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
                          isExpired || isToday
                            ? 'text-[#C42525]'
                            : isSoon
                              ? 'text-amber-700'
                              : 'text-[#0B7D2B]'
                        }`}
                      >
                        {isExpired
                          ? `মেয়াদ শেষ (${formatNumberBn(Math.abs(daysLeft!))} দিন আগে)`
                          : isToday
                            ? 'আজ মেয়াদ শেষ'
                            : daysLeft !== null
                              ? `আর ${formatNumberBn(daysLeft)} দিন`
                              : formatDateBn(product.expiryDate)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            {expiryProducts.length > 6 && (
              <div className="pt-2 border-t border-slate-100 mt-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllExpiry((v) => !v)}
                  className="text-xs font-semibold text-[#0B7D2B] hover:underline py-1"
                >
                  {showAllExpiry
                    ? 'সংক্ষিপ্ত তালিকা দেখুন'
                    : `আরও ${formatNumberBn(expiryProducts.length - 6)}টি পণ্য দেখুন`}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Today's Expense / Purchase Summary Modal */}
      {summaryModalType && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSummaryModalType(null);
          }}
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-h-[88vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {summaryModalType === 'expense' ? (
                  <ReceiptText className="w-5 h-5 text-[#C42525] shrink-0" />
                ) : (
                  <Truck className="w-5 h-5 text-[#0B7D2B] shrink-0" />
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    {summaryModalType === 'expense'
                      ? 'আজকের খরচের সারাংশ'
                      : 'আজকের মাল কেনার সারাংশ'}
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums">{formatFullDateBn(today)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSummaryModalType(null)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {summaryModalType === 'expense' ? (
                <>
                  <div className="rounded-2xl bg-[#FDECEC] p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#C42525]">আজকের মোট খরচ</p>
                      <p className="mt-1 text-2xl font-bold text-[#C42525] tabular-nums">
                        {formatTaka(todayExpenseSummary.total)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-600 tabular-nums">
                        মোট {formatNumberBn(todayExpenseSummary.items.length)}টি এন্ট্রি
                      </p>
                    </div>
                  </div>

                  {todayExpenseSummary.categories.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-600">খাত অনুযায়ী খরচ</h4>
                      <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                        {todayExpenseSummary.categories.map((cat) => (
                          <li
                            key={cat.category}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                          >
                            <span className="font-medium text-slate-800 truncate">
                              {cat.category}{' '}
                              <span className="text-slate-400 font-normal tabular-nums">
                                ({formatNumberBn(cat.count)}টি)
                              </span>
                            </span>
                            <span className="font-mono font-semibold text-[#C42525] tabular-nums shrink-0">
                              {formatTaka(cat.amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-600">আজকের খরচের তালিকা</h4>
                    {todayExpenseSummary.items.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                        আজ এখনো কোনো খরচ যোগ করা হয়নি।
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                        {todayExpenseSummary.items.map((tx) => (
                          <li
                            key={tx.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 truncate">
                                {tx.title}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {tx.category} · {PAYMENT_METHOD_LABEL[tx.paymentMethod]}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-sm font-mono font-semibold text-[#C42525] tabular-nums">
                                {formatTaka(tx.paidAmount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSummaryModalType(null);
                                  onEditTransaction(tx);
                                }}
                                className="p-1.5 text-slate-500 hover:text-[#0B7D2B] hover:bg-slate-100 rounded-lg"
                                title="এডিট"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-2xl bg-[#E6F4EA] p-4 grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-slate-600">নগদ পরিশোধ</p>
                      <p className="mt-1 text-base sm:text-lg font-bold text-[#0B7D2B] tabular-nums">
                        {formatTaka(todayPurchaseSummary.paidAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-slate-600">বাকি ক্রয়</p>
                      <p className="mt-1 text-base sm:text-lg font-bold text-amber-700 tabular-nums">
                        {formatTaka(todayPurchaseSummary.dueAmount)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-medium text-slate-600">মোট ক্রয়</p>
                      <p className="mt-1 text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                        {formatTaka(todayPurchaseSummary.totalAmount)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-600">
                      আজকের মাল কেনার তালিকা ({formatNumberBn(todayPurchaseSummary.items.length)}টি)
                    </h4>
                    {todayPurchaseSummary.items.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                        আজ এখনো কোনো মাল ক্রয় যোগ করা হয়নি।
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                        {todayPurchaseSummary.items.map((tx) => (
                          <li
                            key={tx.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 truncate">
                                {tx.title}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {PAYMENT_METHOD_LABEL[tx.paymentMethod]}
                                {tx.partyName ? ` · ${tx.partyName}` : ''}
                                {tx.dueAmount > 0 ? ` · বাকি ${formatTaka(tx.dueAmount)}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-sm font-mono font-semibold text-[#0B7D2B] tabular-nums">
                                {formatTaka(tx.paidAmount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSummaryModalType(null);
                                  onEditTransaction(tx);
                                }}
                                className="p-1.5 text-slate-500 hover:text-[#0B7D2B] hover:bg-slate-100 rounded-lg"
                                title="এডিট"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const targetType = summaryModalType;
                  setSummaryModalType(null);
                  onQuickAdd(targetType, 'cash');
                }}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-xl ${
                  summaryModalType === 'expense'
                    ? 'bg-[#C42525] hover:bg-[#a91f1f]'
                    : 'bg-[#0B7D2B] hover:bg-[#096723]'
                }`}
              >
                {summaryModalType === 'expense' ? '+ খরচ যোগ করুন' : '+ মাল ক্রয় যোগ করুন'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSummaryModalType(null);
                  onNavigate('cashbook');
                }}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100"
              >
                পুরো খাতা দেখুন →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cash In / Cash Out Bottom Sheet matching reference screenshots */}
      {cashSheetMode && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCashSheetMode(null);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden pb-6">
            <div className="w-10 h-1 bg-slate-400/70 rounded-full mx-auto my-3" />

            <div className="px-5 pt-1 pb-4">
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                {cashSheetMode === 'in' ? 'ক্যাশ ইন — কী হয়েছে?' : 'ক্যাশ আউট — কী হয়েছে?'}
              </h3>
            </div>

            {cashSheetMode === 'in' ? (
              <div className="px-4 space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setCashSheetMode(null);
                    onQuickAdd('sale', 'cash');
                  }}
                  className="w-full rounded-2xl bg-[#ECF7EF] hover:bg-[#dff1e4] active:scale-[0.99] px-4 py-4 flex items-center justify-between gap-3 text-left transition-all"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Calculator className="w-6 h-6 text-[#0B7D2B] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#0B7D2B] leading-snug">
                        বিক্রি করেছি
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">নগদ বিক্রি</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#0B7D2B] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCashSheetMode(null);
                    onQuickAdd('due_collection', 'cash');
                  }}
                  className="w-full rounded-2xl bg-[#ECF7EF] hover:bg-[#dff1e4] active:scale-[0.99] px-4 py-4 flex items-center justify-between gap-3 text-left transition-all"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Banknote className="w-6 h-6 text-[#0B7D2B] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#0B7D2B] leading-snug">
                        টাকা পেয়েছি
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">ক্রেতা বাকি শোধ করেছেন</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#0B7D2B] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCashSheetMode(null);
                    onQuickAdd('sale', 'due');
                  }}
                  className="w-full rounded-2xl bg-[#ECF7EF] hover:bg-[#dff1e4] active:scale-[0.99] px-4 py-4 flex items-center justify-between gap-3 text-left transition-all"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <UserPlus className="w-6 h-6 text-[#0B7D2B] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#0B7D2B] leading-snug">
                        বাকি দিয়েছি
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        বাকিতে বিক্রি, টাকা পরে পাবো
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#0B7D2B] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCashSheetMode(null);
                    onQuickAdd('balance_add', 'cash');
                  }}
                  className="w-full rounded-2xl bg-[#ECF7EF] hover:bg-[#dff1e4] active:scale-[0.99] px-4 py-4 flex items-center justify-between gap-3 text-left transition-all"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Plus className="w-6 h-6 text-[#0B7D2B] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#0B7D2B] leading-snug">
                        ব্যালেন্স যোগ করেছি
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        হাতে লিখে নগদ ব্যালেন্সে যোগ
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#0B7D2B] shrink-0" />
                </button>
              </div>
            ) : (
              <div className="px-4 space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setCashSheetMode(null);
                    onQuickAdd('expense', 'cash');
                  }}
                  className="w-full rounded-2xl bg-[#FDEFEF] hover:bg-[#fae4e4] active:scale-[0.99] px-4 py-4 flex items-center justify-between gap-3 text-left transition-all"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ReceiptText className="w-6 h-6 text-[#C42525] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#C42525] leading-snug">
                        খরচ করেছি
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">ভাড়া, বিল, বেতন...</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#C42525] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCashSheetMode(null);
                    onQuickAdd('purchase', 'cash');
                  }}
                  className="w-full rounded-2xl bg-[#FDEFEF] hover:bg-[#fae4e4] active:scale-[0.99] px-4 py-4 flex items-center justify-between gap-3 text-left transition-all"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Truck className="w-6 h-6 text-[#C42525] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#C42525] leading-snug">
                        মাল কিনেছি
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">দোকানের জন্য মাল</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#C42525] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCashSheetMode(null);
                    onQuickAdd('due_payment', 'cash');
                  }}
                  className="w-full rounded-2xl bg-[#FDEFEF] hover:bg-[#fae4e4] active:scale-[0.99] px-4 py-4 flex items-center justify-between gap-3 text-left transition-all"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Upload className="w-6 h-6 text-[#C42525] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#C42525] leading-snug">
                        পাওনা দিয়েছি
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">সরবরাহকারীকে টাকা</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#C42525] shrink-0" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
