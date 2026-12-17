import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  Calendar,
  ChevronDown,
  ChevronUp,
  ReceiptText,
  ShoppingBasket,
} from 'lucide-react';
import { Party, PaymentMethod, Product, Transaction, TransactionType } from '../types';
import {
  PAYMENT_METHOD_LABEL,
  TRANSACTION_TYPE_LABEL,
  formatFullDateBn,
  formatNumberBn,
  formatTaka,
  formatTimeBn,
  getCurrentTime24,
  getTodayISO,
} from '../utils/format';

export type ModalEntryType =
  | 'sale'
  | 'purchase'
  | 'expense'
  | 'due_collection'
  | 'due_payment'
  | 'balance_add';

interface TransactionModalProps {
  isOpen: boolean;
  initialType?: ModalEntryType;
  initialMethod?: PaymentMethod;
  editingTransaction?: Transaction | null;
  products: Product[];
  parties: Party[];
  onClose: () => void;
  onAddParty: (party: Omit<Party, 'id' | 'updatedAt'>) => Party;
  onSave: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  onUpdate?: (id: string, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  initialType = 'sale',
  initialMethod = 'cash',
  editingTransaction = null,
  products,
  parties,
  onClose,
  onAddParty,
  onSave,
  onUpdate,
}) => {
  const [entryType, setEntryType] = useState<ModalEntryType>(initialType);
  const [date, setDate] = useState(getTodayISO());
  const [time24, setTime24] = useState(getCurrentTime24());
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [title, setTitle] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [costAmount, setCostAmount] = useState('');
  const [profitAmount, setProfitAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initialMethod);
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [isNewParty, setIsNewParty] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');
  const [note, setNote] = useState('');
  const [showCostField, setShowCostField] = useState(false);
  const [showPaymentOptions, setShowPaymentOptions] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isEditingDuePayment = editingTransaction?.type === 'due_payment';
  const isCollectionMode = entryType === 'due_collection';
  const isDuePaymentMode = entryType === 'due_payment';
  const isBalanceAddMode = entryType === 'balance_add';
  const isExpense = entryType === 'expense';
  const isOutflowTone = isExpense || isDuePaymentMode;

  useEffect(() => {
    if (!isOpen) return;
    if (editingTransaction) {
      const mappedType: ModalEntryType =
        editingTransaction.type === 'purchase'
          ? 'purchase'
          : editingTransaction.type === 'expense'
            ? 'expense'
            : editingTransaction.type === 'due_collection'
              ? 'due_collection'
              : editingTransaction.type === 'due_payment'
                ? 'due_payment'
                : editingTransaction.type === 'balance_add'
                  ? 'balance_add'
                  : 'sale';
      setEntryType(mappedType);
      setDate(editingTransaction.date);
      try {
        const d = new Date(editingTransaction.createdAt);
        if (!Number.isNaN(d.getTime())) {
          setTime24(
            `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
          );
        } else {
          setTime24(getCurrentTime24());
        }
      } catch {
        setTime24(getCurrentTime24());
      }
      setSelectedProductId(editingTransaction.productId ?? '');
      setQuantity(String(editingTransaction.quantity ?? 1));
      setTitle(editingTransaction.title);
      setExpenseCategory(editingTransaction.category ?? '');
      setTotalAmount(String(editingTransaction.totalAmount));
      setPaidAmount(String(editingTransaction.paidAmount));
      setCostAmount(
        editingTransaction.costAmount !== undefined ? String(editingTransaction.costAmount) : ''
      );
      setProfitAmount(
        editingTransaction.profitAmount !== undefined ? String(editingTransaction.profitAmount) : ''
      );
      setPaymentMethod(editingTransaction.paymentMethod);
      setSelectedPartyId(editingTransaction.partyId ?? '');
      setIsNewParty(false);
      setNewPartyName('');
      setNewPartyPhone('');
      setNote(editingTransaction.note ?? '');
      setShowCostField(editingTransaction.costAmount !== undefined);
      setShowPaymentOptions(
        editingTransaction.dueAmount > 0 || editingTransaction.paymentMethod !== 'cash'
      );
      setErrorMsg('');
    } else {
      setEntryType(initialType);
      setDate(getTodayISO());
      setTime24(getCurrentTime24());
      setSelectedProductId('');
      setQuantity('1');
      setTitle('');
      setExpenseCategory('');
      setTotalAmount('');
      setPaidAmount(initialMethod === 'due' ? '0' : '');
      setCostAmount('');
      setProfitAmount('');
      setPaymentMethod(
        (initialType === 'due_collection' ||
          initialType === 'due_payment' ||
          initialType === 'balance_add') &&
          initialMethod === 'due'
          ? 'cash'
          : initialMethod
      );
      setSelectedPartyId('');
      setIsNewParty(false);
      setNewPartyName('');
      setNewPartyPhone('');
      setNote('');
      setShowCostField(false);
      setShowPaymentOptions(initialMethod === 'due');
      setErrorMsg('');
    }
  }, [isOpen, initialType, initialMethod, editingTransaction]);

  if (!isOpen) return null;

  const relevantParties = parties.filter((p) =>
    entryType === 'sale' || entryType === 'due_collection'
      ? p.role === 'customer'
      : p.role === 'supplier'
  );

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  const handleProductChange = (prodId: string) => {
    setSelectedProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (!prod) {
      return;
    }
    const qty = Math.max(1, Number(quantity) || 1);
    const unitPrice = entryType === 'sale' ? prod.sellPrice : prod.buyPrice;
    const calcTotal = Math.round(unitPrice * qty);
    const calcCost = Math.round(prod.buyPrice * qty);
    setTitle(`${prod.name} × ${qty} ${prod.unit}`);
    setTotalAmount(String(calcTotal));
    setPaidAmount(paymentMethod === 'due' ? '0' : String(calcTotal));
    if (entryType === 'sale') {
      setCostAmount(String(calcCost));
      setProfitAmount(String(Math.max(0, calcTotal - calcCost)));
    }
  };

  const handleQuantityChange = (val: string) => {
    setQuantity(val);
    if (selectedProduct) {
      const qty = Math.max(0, Number(val) || 0);
      const unitPrice = entryType === 'sale' ? selectedProduct.sellPrice : selectedProduct.buyPrice;
      const calcTotal = Math.round(unitPrice * qty);
      const calcCost = Math.round(selectedProduct.buyPrice * qty);
      setTitle(`${selectedProduct.name} × ${qty} ${selectedProduct.unit}`);
      setTotalAmount(String(calcTotal));
      if (paymentMethod !== 'due') {
        setPaidAmount(String(calcTotal));
      }
      if (entryType === 'sale') {
        setCostAmount(String(calcCost));
        setProfitAmount(String(Math.max(0, calcTotal - calcCost)));
      }
    }
  };

  const handleTotalChange = (val: string) => {
    setTotalAmount(val);
    if (paymentMethod === 'due' && entryType !== 'due_collection') {
      setPaidAmount('0');
    } else {
      setPaidAmount(val);
    }
    if (entryType === 'sale' && costAmount !== '') {
      const t = Number(val) || 0;
      const c = Number(costAmount) || 0;
      setProfitAmount(String(Math.round((t - c) * 100) / 100));
    }
  };

  const handleCostChange = (val: string) => {
    setCostAmount(val);
    if (val === '') return;
    const t = Number(totalAmount) || 0;
    const c = Number(val) || 0;
    setProfitAmount(String(Math.round((t - c) * 100) / 100));
  };

  const handleProfitChange = (val: string) => {
    setProfitAmount(val);
    if (val !== '' && totalAmount !== '') {
      const t = Number(totalAmount) || 0;
      const p = Number(val) || 0;
      if (t >= p) {
        setCostAmount(String(Math.round((t - p) * 100) / 100));
      }
    }
  };

  const handleMethodChange = (method: PaymentMethod) => {
    setPaymentMethod(method);
    if (method === 'due') {
      setPaidAmount('0');
      setShowPaymentOptions(true);
    } else if (totalAmount && (paidAmount === '0' || paidAmount === '')) {
      setPaidAmount(totalAmount);
    }
  };

  const numericTotal = Math.max(0, Number(totalAmount) || 0);
  const numericPaid =
    entryType === 'expense' ||
    isCollectionMode ||
    isDuePaymentMode ||
    isBalanceAddMode ||
    isEditingDuePayment
      ? numericTotal
      : Math.min(numericTotal, Math.max(0, Number(paidAmount) || 0));
  const numericDue =
    isCollectionMode ||
    isDuePaymentMode ||
    isBalanceAddMode ||
    isEditingDuePayment ||
    entryType === 'expense'
      ? 0
      : Math.max(0, Math.round((numericTotal - numericPaid) * 100) / 100);
  const numericCost = costAmount !== '' ? Math.max(0, Number(costAmount) || 0) : undefined;
  const numericProfit = profitAmount !== '' ? Number(profitAmount) || 0 : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (numericTotal <= 0) {
      setErrorMsg('টাকার পরিমাণ শূন্যের চেয়ে বেশি লিখুন।');
      return;
    }

    const selectedParty = parties.find((p) => p.id === selectedPartyId);
    const resolvedExpenseCategory =
      expenseCategory.trim() || title.trim() || 'সাধারণ খরচ';
    const cleanTitle =
      title.trim() ||
      (entryType === 'expense'
        ? resolvedExpenseCategory
        : isBalanceAddMode
          ? 'হাতে ব্যালেন্স যোগ'
          : isCollectionMode
            ? selectedParty
              ? `বাকি আদায় — ${selectedParty.name}`
              : 'নগদ টাকা পেলাম'
            : isDuePaymentMode
              ? selectedParty
                ? `পাওনা পরিশোধ — ${selectedParty.name}`
                : 'সরবরাহকারীকে পাওনা পরিশোধ'
              : entryType === 'purchase'
                ? 'মালামাল ক্রয়'
                : numericDue > 0
                  ? 'বাকি বিক্রি'
                  : 'নগদ বিক্রি');

    if (editingTransaction && onUpdate && isEditingDuePayment) {
      onUpdate(editingTransaction.id, {
        date,
        title: cleanTitle,
        category: selectedParty ? 'মহাজন পরিশোধ' : 'পাওনা পরিশোধ',
        paymentMethod: paymentMethod === 'due' ? 'cash' : paymentMethod,
        totalAmount: numericTotal,
        paidAmount: numericTotal,
        dueAmount: 0,
        partyId: selectedParty?.id,
        partyName: selectedParty?.name,
        note: note.trim() || undefined,
      });
      onClose();
      return;
    }

    if (isBalanceAddMode) {
      const payload: Omit<Transaction, 'id' | 'createdAt'> = {
        date,
        type: 'balance_add',
        title: cleanTitle,
        category: 'ব্যালেন্স যোগ',
        paymentMethod: paymentMethod === 'due' ? 'cash' : paymentMethod,
        totalAmount: numericTotal,
        paidAmount: numericTotal,
        dueAmount: 0,
        note: note.trim() || undefined,
      };
      if (editingTransaction && onUpdate) {
        onUpdate(editingTransaction.id, payload);
      } else {
        onSave(payload);
      }
      onClose();
      return;
    }

    if (isCollectionMode) {
      const payload: Omit<Transaction, 'id' | 'createdAt'> = {
        date,
        type: 'due_collection',
        title: cleanTitle,
        category: 'বাকি আদায়',
        paymentMethod: paymentMethod === 'due' ? 'cash' : paymentMethod,
        totalAmount: numericTotal,
        paidAmount: numericTotal,
        dueAmount: 0,
        partyId: selectedParty?.id,
        partyName: selectedParty?.name,
        note: note.trim() || undefined,
      };
      if (editingTransaction && onUpdate) {
        onUpdate(editingTransaction.id, payload);
      } else {
        onSave(payload);
      }
      onClose();
      return;
    }

    if (isDuePaymentMode) {
      const payload: Omit<Transaction, 'id' | 'createdAt'> = {
        date,
        type: 'due_payment',
        title: cleanTitle,
        category: selectedParty ? 'মহাজন পরিশোধ' : 'পাওনা পরিশোধ',
        paymentMethod: paymentMethod === 'due' ? 'cash' : paymentMethod,
        totalAmount: numericTotal,
        paidAmount: numericTotal,
        dueAmount: 0,
        partyId: selectedParty?.id,
        partyName: selectedParty?.name,
        note: note.trim() || undefined,
      };
      if (editingTransaction && onUpdate) {
        onUpdate(editingTransaction.id, payload);
      } else {
        onSave(payload);
      }
      onClose();
      return;
    }

    let finalPartyId = selectedPartyId || undefined;
    let finalPartyName = parties.find((p) => p.id === selectedPartyId)?.name;

    if (entryType !== 'expense' && numericDue > 0) {
      if (isNewParty) {
        if (!newPartyName.trim()) {
          setErrorMsg('বাকি রাখতে হলে ক্রেতা বা মহাজনের নাম লিখুন।');
          return;
        }
        const created = onAddParty({
          name: newPartyName.trim(),
          phone: newPartyPhone.trim(),
          role: entryType === 'sale' ? 'customer' : 'supplier',
          balance: 0,
        });
        finalPartyId = created.id;
        finalPartyName = created.name;
      } else if (!finalPartyId) {
        setErrorMsg('বাকি হিসাবের জন্য ক্রেতা বা মহাজন নির্বাচন করুন অথবা নতুন যোগ করুন।');
        return;
      }
    } else if (entryType === 'expense') {
      finalPartyId = undefined;
      finalPartyName = undefined;
    }

    const txType: TransactionType = entryType;
    const category =
      entryType === 'sale'
        ? numericDue > 0
          ? 'বাকি বিক্রি'
          : 'নগদ বিক্রি'
        : entryType === 'purchase'
          ? 'মালামাল ক্রয়'
          : resolvedExpenseCategory;

    const payload: Omit<Transaction, 'id' | 'createdAt'> = {
      date,
      type: txType,
      title: cleanTitle,
      category,
      paymentMethod: entryType !== 'expense' && numericPaid === 0 ? 'due' : paymentMethod,
      totalAmount: numericTotal,
      paidAmount: numericPaid,
      dueAmount: entryType === 'expense' ? 0 : numericDue,
      costAmount: entryType === 'sale' ? numericCost : undefined,
      profitAmount: entryType === 'sale' ? numericProfit : undefined,
      partyId: finalPartyId,
      partyName: finalPartyName,
      productId: entryType !== 'expense' && selectedProductId ? selectedProductId : undefined,
      quantity:
        entryType !== 'expense' && selectedProductId
          ? Math.max(0, Number(quantity) || 0)
          : undefined,
      unit: entryType !== 'expense' && selectedProductId ? selectedProduct?.unit : undefined,
      note: note.trim() || undefined,
    };

    if (editingTransaction && onUpdate) {
      onUpdate(editingTransaction.id, payload);
      onClose();
      return;
    }

    onSave(payload);
    onClose();
  };

  const headerTitle = editingTransaction
    ? 'হিসাব এডিট'
    : entryType === 'sale'
      ? paymentMethod === 'due'
        ? 'বাকি বিক্রি'
        : 'বিক্রি'
      : entryType === 'due_collection'
        ? 'টাকা পেলাম'
        : entryType === 'due_payment'
          ? 'পাওনা দিয়েছি'
          : entryType === 'balance_add'
            ? 'ব্যালেন্স যোগ'
            : entryType === 'purchase'
              ? 'মাল ক্রয়'
              : 'খরচ';

  const submitLabel = editingTransaction
    ? 'আপডেট সেভ করুন'
    : entryType === 'sale'
      ? 'বিক্রি যোগ করুন'
      : entryType === 'due_collection'
        ? 'টাকা পেলাম যোগ করুন'
        : entryType === 'due_payment'
          ? 'পাওনা পরিশোধ যোগ করুন'
          : entryType === 'balance_add'
            ? 'ব্যালেন্সে যোগ করুন'
            : entryType === 'purchase'
              ? 'মাল ক্রয় যোগ করুন'
              : 'খরচ যোগ করুন';

  const iconTone = isOutflowTone ? 'text-[#C42525]' : 'text-[#0B7D2B]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-[#F7F9F7] sm:bg-slate-900/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg bg-[#F7F9F7] sm:bg-white sm:border sm:border-slate-200 sm:rounded-2xl sm:shadow-xl overflow-hidden h-full sm:h-auto sm:max-h-[92vh] flex flex-col">
        {/* Clean Back-Arrow Top Bar matching screenshot */}
        <div className="flex items-center justify-between px-3 sm:px-5 py-3 bg-[#F7F9F7] sm:bg-white sm:border-b sm:border-slate-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-slate-900 hover:bg-slate-200/60 transition-colors shrink-0"
              aria-label="পিছনে যান"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2
                id="tx-modal-title"
                className="text-lg font-bold text-slate-900 truncate"
              >
                {headerTitle}
              </h2>
              {isEditingDuePayment && editingTransaction && (
                <p className="text-xs text-slate-500">
                  {TRANSACTION_TYPE_LABEL[editingTransaction.type]}
                  {editingTransaction.partyName ? ` · ${editingTransaction.partyName}` : ''}
                </p>
              )}
            </div>
          </div>

          {/* Subtle Cash Out / Type Switch only when relevant (e.g. switching between খরচ & মাল ক্রয় or editing) */}
          {!isEditingDuePayment && (entryType === 'expense' || entryType === 'purchase') && (
            <div className="flex items-center gap-1 p-1 bg-[#EBEEEC] rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEntryType('expense');
                  setSelectedProductId('');
                  setSelectedPartyId('');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  entryType === 'expense'
                    ? 'bg-white text-[#C42525] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                খরচ
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryType('purchase');
                  setSelectedPartyId('');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  entryType === 'purchase'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                মাল ক্রয়
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 sm:px-6 pb-8 pt-2 space-y-5">
          {/* Product Selection Section (Matching Screenshot: "কোন মাল বিক্রি হলো? (ইচ্ছা হলে)") */}
          {!isEditingDuePayment &&
            !isCollectionMode &&
            !isDuePaymentMode &&
            !isBalanceAddMode &&
            !isExpense && (
            <div className="space-y-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {entryType === 'sale'
                    ? 'কোন মাল বিক্রি হলো? (ইচ্ছা হলে)'
                    : 'কোন মাল কেনা হলো? (ইচ্ছা হলে)'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {entryType === 'sale'
                    ? 'বেছে নিলে মালপত্র থেকে পরিমাণ কমে যাবে'
                    : 'বেছে নিলে মালপত্রের স্টকে পরিমাণ যোগ হবে'}
                </p>
              </div>

              {products.length === 0 ? (
                <p className="text-xs text-slate-600 pt-0.5">
                  মালপত্রে এখনো কোনো মাল যোগ করা হয়নি
                </p>
              ) : (
                <div className="space-y-2.5">
                  <select
                    value={selectedProductId}
                    onChange={(e) => handleProductChange(e.target.value)}
                    className="w-full px-4 py-3 text-sm text-slate-900 bg-[#EBEEEC] rounded-2xl border-0 focus:outline-none focus:ring-2 focus:ring-[#0B7D2B]/30"
                  >
                    <option value="">পণ্য বাছাই করুন (ঐচ্ছিক)</option>
                    {products.map((prod) => (
                      <option key={prod.id} value={prod.id}>
                        {prod.name} (স্টক: {formatNumberBn(prod.stock)} {prod.unit})
                      </option>
                    ))}
                  </select>

                  {selectedProduct && (
                    <div className="grid grid-cols-2 gap-3 p-3 bg-white border border-slate-200 rounded-2xl">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          পরিমাণ ({selectedProduct.unit})
                        </label>
                        <input
                          type="number"
                          min="0.1"
                          step="any"
                          value={quantity}
                          onChange={(e) => handleQuantityChange(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm bg-[#EBEEEC] rounded-xl tabular-nums focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col justify-center text-right">
                        <span className="text-xs text-slate-500">
                          {entryType === 'sale' ? 'বিক্রয় দর' : 'ক্রয় দর'}
                        </span>
                        <span className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatTaka(
                            entryType === 'sale'
                              ? selectedProduct.sellPrice
                              : selectedProduct.buyPrice
                          )}{' '}
                          / {selectedProduct.unit}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Expense Category (Freehand text input) or Collection Customer */}
          {!isEditingDuePayment && isExpense && (
            <div className="space-y-2">
              <label htmlFor="tx-expense-category-input" className="block text-sm font-bold text-slate-900">
                খরচের খাত
              </label>
              <div className="bg-[#EBEEEC] rounded-2xl px-4 py-3.5 flex items-center gap-3 focus-within:ring-2 focus-within:ring-[#C42525]/30">
                <ReceiptText className="w-5 h-5 shrink-0 text-[#C42525]" />
                <input
                  id="tx-expense-category-input"
                  type="text"
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  placeholder="যেমন: দোকান ভাড়া, বিদ্যুৎ বিল, চা-নাস্তা"
                  className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          {!isEditingDuePayment && isCollectionMode && (
            <div className="space-y-2">
              <label className="block text-sm font-bold text-slate-900">
                কোন ক্রেতা থেকে পেলেন? (ইচ্ছা হলে)
              </label>
              <select
                value={selectedPartyId}
                onChange={(e) => setSelectedPartyId(e.target.value)}
                className="w-full px-4 py-3.5 text-sm text-slate-900 bg-[#EBEEEC] rounded-2xl border-0 focus:outline-none focus:ring-2 focus:ring-[#0B7D2B]/30"
              >
                <option value="">সাধারণ নগদ প্রাপ্তি (ক্রেতা ছাড়া)</option>
                {relevantParties.map((party) => (
                  <option key={party.id} value={party.id}>
                    {party.name} (বাকি: {formatTaka(party.balance)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {isDuePaymentMode && (
            <div className="space-y-2">
              <label className="block text-sm font-bold text-slate-900">
                কোন সরবরাহকারীকে দিলেন? (ইচ্ছা হলে)
              </label>
              <select
                value={selectedPartyId}
                onChange={(e) => setSelectedPartyId(e.target.value)}
                className="w-full px-4 py-3.5 text-sm text-slate-900 bg-[#EBEEEC] rounded-2xl border-0 focus:outline-none focus:ring-2 focus:ring-[#C42525]/30"
              >
                <option value="">সাধারণ পাওনা পরিশোধ (সরবরাহকারী ছাড়া)</option>
                {relevantParties.map((party) => (
                  <option key={party.id} value={party.id}>
                    {party.name} (দেনা: {formatTaka(party.balance)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Amount Input (Matching Screenshot: "বিক্রির পরিমাণ" + soft rounded box with Banknote icon) */}
          <div className="space-y-2">
            <label htmlFor="tx-total-input" className="block text-sm font-bold text-slate-900">
              {isBalanceAddMode
                ? 'ব্যালেন্সে যোগ করার পরিমাণ'
                : isCollectionMode || isDuePaymentMode
                  ? 'টাকার পরিমাণ'
                  : entryType === 'sale'
                    ? 'বিক্রির পরিমাণ'
                    : entryType === 'purchase'
                      ? 'মাল কেনার পরিমাণ'
                      : 'খরচের পরিমাণ'}
            </label>
            <div className="bg-[#EBEEEC] rounded-2xl px-4 py-3.5 flex items-center gap-3 focus-within:ring-2 focus-within:ring-[#0B7D2B]/30">
              <Banknote className={`w-5 h-5 shrink-0 ${iconTone}`} />
              <input
                id="tx-total-input"
                type="number"
                min="1"
                step="any"
                inputMode="decimal"
                value={totalAmount}
                onChange={(e) => handleTotalChange(e.target.value)}
                placeholder="০"
                className="w-full bg-transparent text-base font-semibold text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none"
                required
              />
            </div>
          </div>

          {/* Profit Input for Sales (Matching Screenshot: "লাভ (ইচ্ছা হলে)") */}
          {!isEditingDuePayment && entryType === 'sale' && (
            <div className="space-y-1.5">
              <label htmlFor="tx-profit-input" className="block text-sm font-bold text-slate-900">
                লাভ (ইচ্ছা হলে)
              </label>
              <div className="bg-[#EBEEEC] rounded-2xl px-4 py-3.5 flex items-center gap-3 focus-within:ring-2 focus-within:ring-[#0B7D2B]/30">
                <Banknote className="w-5 h-5 shrink-0 text-[#0B7D2B]" />
                <input
                  id="tx-profit-input"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={profitAmount}
                  onChange={(e) => handleProfitChange(e.target.value)}
                  placeholder="০"
                  className="w-full bg-transparent text-base font-semibold text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3">
                <p className="text-xs text-slate-500">এই বিক্রিতে আনুমানিক কত লাভ হয়েছে</p>
                <button
                  type="button"
                  onClick={() => setShowCostField((v) => !v)}
                  className="text-xs font-semibold text-[#0B7D2B] hover:underline"
                >
                  {showCostField ? 'কেনা দাম লুকান' : '+ কেনা দাম লিখুন'}
                </button>
              </div>

              {showCostField && (
                <div className="pt-1">
                  <div className="bg-[#EBEEEC] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-slate-600 shrink-0">
                      কেনা দাম (৳):
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={costAmount}
                      onChange={(e) => handleCostChange(e.target.value)}
                      placeholder="কেনা দাম লিখলে লাভ নিজে বের হবে"
                      className="w-full bg-transparent text-sm font-semibold text-right text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Description Input (Matching Screenshot: "বিবরণ (ইচ্ছা হলে)" + ShoppingBasket icon) */}
          <div className="space-y-2">
            <label htmlFor="tx-title-input" className="block text-sm font-bold text-slate-900">
              বিবরণ (ইচ্ছা হলে)
            </label>
            <div className="bg-[#EBEEEC] rounded-2xl px-4 py-3.5 flex items-center gap-3 focus-within:ring-2 focus-within:ring-[#0B7D2B]/30">
              <ShoppingBasket className={`w-5 h-5 shrink-0 ${iconTone}`} />
              <input
                id="tx-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isBalanceAddMode
                    ? 'যেমন: হাতে নগদ জমা / প্রারম্ভিক ব্যালেন্স'
                    : isCollectionMode
                      ? 'যেমন: বাকি টাকা আদায়'
                      : isDuePaymentMode
                        ? 'যেমন: সরবরাহকারীর পাওনা পরিশোধ'
                        : entryType === 'sale'
                          ? 'যেমন: খুচরা বিক্রি / ক্রেতার বিবরণ'
                          : entryType === 'purchase'
                            ? 'যেমন: পাইকারি মাল ক্রয়'
                            : 'যেমন: দোকান ভাড়া / বিদ্যুৎ বিল'
                }
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </div>

          {/* 2-Column Date & Time Row (Matching Screenshot: তারিখ | সময়) */}
          <div className="grid grid-cols-5 gap-3">
            <div className="col-span-3 space-y-2">
              <label className="block text-sm font-bold text-slate-900">তারিখ</label>
              <div className="relative bg-[#EBEEEC] rounded-2xl px-3.5 py-3.5 flex items-center gap-2.5">
                <Calendar className={`w-5 h-5 shrink-0 ${iconTone}`} />
                <span className="text-sm font-medium text-slate-900 truncate tabular-nums">
                  {formatFullDateBn(date)}
                </span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  aria-label="তারিখ বাছাই করুন"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  required
                />
              </div>
            </div>

            <div className="col-span-2 space-y-2">
              <label className="block text-sm font-bold text-slate-900">সময়</label>
              <div className="relative bg-[#EBEEEC] rounded-2xl px-3 py-3.5 flex items-center justify-center">
                <span className="text-sm font-medium text-slate-900 whitespace-nowrap tabular-nums">
                  {formatTimeBn(time24)}
                </span>
                <input
                  type="time"
                  value={time24}
                  onChange={(e) => setTime24(e.target.value)}
                  aria-label="সময় বাছাই করুন"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Payment Method & Due Party Controls (Expanded when Due/Edit, collapsible on quick Cash Sale) */}
          {!isEditingDuePayment &&
            !isCollectionMode &&
            !isDuePaymentMode &&
            !isBalanceAddMode &&
            !isExpense && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setShowPaymentOptions((v) => !v)}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>
                  মাধ্যম: <strong className="text-slate-900">{PAYMENT_METHOD_LABEL[paymentMethod]}</strong>
                  {numericDue > 0 ? ` · বাকি ${formatTaka(numericDue)}` : ''}
                </span>
                {showPaymentOptions ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>

              {showPaymentOptions && (
                <div className="p-4 bg-white border border-slate-200 rounded-2xl space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        নগদ {entryType === 'sale' ? 'জমা' : 'পরিশোধ'} (৳)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={numericTotal || undefined}
                        step="any"
                        value={paidAmount}
                        onChange={(e) => setPaidAmount(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 text-sm bg-[#EBEEEC] rounded-xl tabular-nums focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        লেনদেনের মাধ্যম
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => handleMethodChange(e.target.value as PaymentMethod)}
                        className="w-full px-3 py-2 text-sm bg-[#EBEEEC] rounded-xl focus:outline-none"
                      >
                        {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((method) => (
                          <option key={method} value={method}>
                            {PAYMENT_METHOD_LABEL[method]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {numericDue > 0 && (
                    <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-amber-900">
                          বাকি থাকছে:{' '}
                          <span className="font-mono tabular-nums">{formatTaka(numericDue)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsNewParty((v) => !v)}
                          className="font-semibold text-[#0B7D2B] hover:underline"
                        >
                          {isNewParty ? 'তালিকা থেকে বাছাই' : '+ নতুন ক্রেতা/মহাজন'}
                        </button>
                      </div>

                      {isNewParty ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={newPartyName}
                            onChange={(e) => setNewPartyName(e.target.value)}
                            placeholder={
                              entryType === 'sale' ? 'ক্রেতার নাম *' : 'মহাজনের নাম *'
                            }
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none"
                          />
                          <input
                            type="tel"
                            value={newPartyPhone}
                            onChange={(e) => setNewPartyPhone(e.target.value)}
                            placeholder="মোবাইল নম্বর (ঐচ্ছিক)"
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl tabular-nums focus:outline-none"
                          />
                        </div>
                      ) : (
                        <select
                          value={selectedPartyId}
                          onChange={(e) => setSelectedPartyId(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none"
                        >
                          <option value="">
                            -- {entryType === 'sale' ? 'ক্রেতা' : 'মহাজন'} নির্বাচন করুন --
                          </option>
                          {relevantParties.map((party) => (
                            <option key={party.id} value={party.id}>
                              {party.name} {party.phone ? `(${party.phone})` : ''} — বাকি:{' '}
                              {formatTaka(party.balance)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      অতিরিক্ত নোট (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="রশিদ নম্বর বা বিশেষ তথ্য"
                      className="w-full px-3 py-2 text-sm bg-[#EBEEEC] rounded-xl focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <p className="text-xs font-medium text-[#C42525] bg-[#FDECEC] border border-rose-200 px-3.5 py-2.5 rounded-xl">
              {errorMsg}
            </p>
          )}

          {/* Full-width Rounded-2xl CTA matching screenshot ("বিক্রি যোগ করুন") */}
          <div className="pt-1">
            <button
              type="submit"
              className={`w-full py-3.5 px-5 text-base font-semibold text-white rounded-2xl shadow-sm active:scale-[0.99] transition-all ${
                isOutflowTone
                  ? 'bg-[#C42525] hover:bg-[#a91f1f]'
                  : 'bg-[#0B7D2B] hover:bg-[#096723]'
              }`}
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
