import React, { useMemo, useState } from 'react';
import { Check, Copy, Edit3, Phone, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { Party, PartyRole, PaymentMethod, ShopProfile, Transaction } from '../types';
import {
  PAYMENT_METHOD_LABEL,
  TRANSACTION_TYPE_LABEL,
  formatDateBn,
  formatNumberBn,
  formatTaka,
  getTodayISO,
} from '../utils/format';

interface DueLedgerViewProps {
  parties: Party[];
  transactions: Transaction[];
  profile: ShopProfile;
  onAddParty: (party: Omit<Party, 'id' | 'updatedAt'>) => Party;
  onUpdateParty: (id: string, patch: Partial<Party>) => void;
  onDeleteParty: (id: string) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
}

export const DueLedgerView: React.FC<DueLedgerViewProps> = ({
  parties,
  transactions,
  profile,
  onAddParty,
  onUpdateParty,
  onDeleteParty,
  onAddTransaction,
}) => {
  const [roleFilter, setRoleFilter] = useState<'all' | PartyRole>('all');
  const [search, setSearch] = useState('');
  const [selectedPartyId, setSelectedPartyId] = useState<string>(parties[0]?.id ?? '');
  const [showPartyModal, setShowPartyModal] = useState(false);
  const [editingParty, setEditingParty] = useState<Party | null>(null);
  const [ledgerActionMode, setLedgerActionMode] = useState<'collect' | 'add_due' | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmListDeleteId, setConfirmListDeleteId] = useState<string | null>(null);
  const [confirmDeletePartyId, setConfirmDeletePartyId] = useState<string | null>(null);

  // Party modal form state
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newRole, setNewRole] = useState<PartyRole>('customer');
  const [newOpeningBalance, setNewOpeningBalance] = useState('');

  // Quick Due / Payment form state
  const [actionAmount, setActionAmount] = useState('');
  const [actionDate, setActionDate] = useState(getTodayISO());
  const [actionMethod, setActionMethod] = useState<PaymentMethod>('cash');
  const [actionNote, setActionNote] = useState('');

  const totals = useMemo(() => {
    let receivable = 0;
    let payable = 0;
    for (const p of parties) {
      if (p.role === 'customer') receivable += p.balance;
      else payable += p.balance;
    }
    return { receivable, payable };
  }, [parties]);

  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parties
      .filter((p) => {
        if (roleFilter !== 'all' && p.role !== roleFilter) return false;
        if (q) {
          const hay = `${p.name} ${p.phone} ${p.address ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.balance - a.balance);
  }, [parties, roleFilter, search]);

  const activeParty =
    parties.find((p) => p.id === selectedPartyId) ?? filteredParties[0] ?? null;

  const partyTransactions = useMemo(() => {
    if (!activeParty) return [];
    return transactions.filter((t) => t.partyId === activeParty.id);
  }, [transactions, activeParty]);

  const openNewPartyModal = () => {
    setEditingParty(null);
    setNewName('');
    setNewPhone('');
    setNewAddress('');
    setNewRole('customer');
    setNewOpeningBalance('');
    setShowPartyModal(true);
  };

  const openEditPartyModal = (party: Party) => {
    setEditingParty(party);
    setNewName(party.name);
    setNewPhone(party.phone ?? '');
    setNewAddress(party.address ?? '');
    setNewRole(party.role);
    setNewOpeningBalance(String(party.balance));
    setShowPartyModal(true);
  };

  const handleSaveParty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const balanceValue = Math.max(0, Number(newOpeningBalance) || 0);
    if (editingParty) {
      onUpdateParty(editingParty.id, {
        name: newName.trim(),
        phone: newPhone.trim(),
        address: newAddress.trim() || undefined,
        role: newRole,
        balance: balanceValue,
      });
    } else {
      const created = onAddParty({
        name: newName.trim(),
        phone: newPhone.trim(),
        address: newAddress.trim() || undefined,
        role: newRole,
        balance: balanceValue,
      });
      setSelectedPartyId(created.id);
    }
    setEditingParty(null);
    setNewName('');
    setNewPhone('');
    setNewAddress('');
    setNewOpeningBalance('');
    setShowPartyModal(false);
  };

  const handleSubmitLedgerAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeParty || !ledgerActionMode) return;
    const amt = Math.max(0, Number(actionAmount) || 0);
    if (amt <= 0) return;

    if (ledgerActionMode === 'collect') {
      const isCustomer = activeParty.role === 'customer';
      onAddTransaction({
        date: actionDate,
        type: isCustomer ? 'due_collection' : 'due_payment',
        title: isCustomer
          ? `বাকি আদায় — ${activeParty.name}`
          : `মহাজন পরিশোধ — ${activeParty.name}`,
        category: isCustomer ? 'বাকি আদায়' : 'মহাজন পরিশোধ',
        paymentMethod: actionMethod === 'due' ? 'cash' : actionMethod,
        totalAmount: amt,
        paidAmount: amt,
        dueAmount: 0,
        partyId: activeParty.id,
        partyName: activeParty.name,
        note: actionNote.trim() || undefined,
      });
    } else {
      const isCustomer = activeParty.role === 'customer';
      onAddTransaction({
        date: actionDate,
        type: isCustomer ? 'sale' : 'purchase',
        title: actionNote.trim() || (isCustomer ? `বাকি বিক্রি — ${activeParty.name}` : `বাকি ক্রয় — ${activeParty.name}`),
        category: isCustomer ? 'বাকি বিক্রি' : 'মালামাল ক্রয়',
        paymentMethod: 'due',
        totalAmount: amt,
        paidAmount: 0,
        dueAmount: amt,
        partyId: activeParty.id,
        partyName: activeParty.name,
      });
    }

    setActionAmount('');
    setActionNote('');
    setLedgerActionMode(null);
  };

  const handleCopyReminder = async (party: Party) => {
    const text = `আসসালামু আলাইকুম ${party.name}, ${profile.shopName} থেকে বলছি। আপনার বর্তমান বাকি হিসাব ${formatTaka(
      party.balance
    )}। সুবিধামতো পরিশোধ করার অনুরোধ রইলো। ধন্যবাদ।`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(party.id);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Header Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">ক্রেতাদের কাছে মোট পাওনা</span>
          <p className="mt-1.5 text-2xl font-bold text-amber-700 font-mono tabular-nums">
            {formatTaka(totals.receivable)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {formatNumberBn(parties.filter((p) => p.role === 'customer' && p.balance > 0).length)}{' '}
            জন ক্রেতার বাকি
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">মহাজনদের দেবো (দেনা)</span>
          <p className="mt-1.5 text-2xl font-bold text-rose-700 font-mono tabular-nums">
            {formatTaka(totals.payable)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {formatNumberBn(parties.filter((p) => p.role === 'supplier' && p.balance > 0).length)}{' '}
            জন মহাজনের পাওনা
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-slate-500">মোট তালিকাভুক্ত খাতা</span>
            <p className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {formatNumberBn(parties.length)} জন
            </p>
          </div>
          <button
            type="button"
            onClick={openNewPartyModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            নতুন খাতা
          </button>
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম বা মোবাইল নম্বর খুঁজুন..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'সবাই' },
                  { id: 'customer', label: 'ক্রেতা (পাবো)' },
                  { id: 'supplier', label: 'মহাজন (দেবো)' },
                ] as { id: 'all' | PartyRole; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    roleFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredParties.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-500">কোনো ক্রেতা বা মহাজন পাওয়া যায়নি।</p>
              <button
                type="button"
                onClick={openNewPartyModal}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800"
              >
                + নতুন খাতা খুলুন
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {filteredParties.map((party) => {
                const isSelected = activeParty?.id === party.id;
                return (
                  <li
                    key={party.id}
                    className={`flex items-center gap-2 px-3 py-2.5 transition-colors ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPartyId(party.id);
                        setLedgerActionMode(null);
                      }}
                      className="flex-1 min-w-0 text-left py-1 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {party.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {party.role === 'customer' ? 'ক্রেতা' : 'মহাজন'}
                          {party.phone ? ` · ${party.phone}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`text-sm font-mono font-semibold tabular-nums ${
                            party.balance === 0
                              ? 'text-emerald-700'
                              : party.role === 'customer'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {party.balance === 0 ? 'পরিশোধিত' : formatTaka(party.balance)}
                        </p>
                        {party.balance > 0 && (
                          <span className="text-[11px] text-slate-400">
                            {party.role === 'customer' ? 'পাবো' : 'দেবো'}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditPartyModal(party)}
                        className="p-2 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition-colors"
                        title="নাম ও তথ্য এডিট করুন"
                        aria-label={`${party.name} এডিট করুন`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      {confirmListDeleteId === party.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteParty(party.id);
                            setConfirmListDeleteId(null);
                            if (selectedPartyId === party.id) {
                              setSelectedPartyId('');
                            }
                          }}
                          onMouseLeave={() => setConfirmListDeleteId(null)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 whitespace-nowrap"
                        >
                          নিশ্চিত?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmListDeleteId(party.id)}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          title="তালিকা থেকে মুছে ফেলুন"
                          aria-label={`${party.name} ডিলিট করুন`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {!activeParty ? (
            <div className="p-12 text-center text-sm text-slate-500">
              বাম পাশের তালিকা থেকে যেকোনো একজন ক্রেতা বা মহাজন নির্বাচন করুন।
            </div>
          ) : (
            <div>
              <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-slate-900">{activeParty.name}</h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                    <span>{activeParty.role === 'customer' ? 'ক্রেতা খাতা' : 'মহাজন খাতা'}</span>
                    {activeParty.phone && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="w-3 h-3" />
                          {activeParty.phone}
                        </span>
                      </>
                    )}
                    {activeParty.address && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{activeParty.address}</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="sm:text-right">
                  <span className="text-xs text-slate-500">
                    {activeParty.role === 'customer' ? 'মোট পাবো (বাকি)' : 'মোট দেবো (দেনা)'}
                  </span>
                  <p
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      activeParty.balance === 0
                        ? 'text-emerald-700'
                        : activeParty.role === 'customer'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {formatTaka(activeParty.balance)}
                  </p>
                </div>
              </div>

              {/* Action Bar */}
              <div className="px-6 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerActionMode('collect');
                      setActionDate(getTodayISO());
                      setActionAmount('');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
                  >
                    {activeParty.role === 'customer' ? 'বাকি আদায় / জমা নিন' : 'মহাজনকে পরিশোধ করুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerActionMode('add_due');
                      setActionDate(getTodayISO());
                      setActionAmount('');
                    }}
                    className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    নতুন বাকি লিখুন
                  </button>
                  {activeParty.role === 'customer' && activeParty.balance > 0 && (
                    <button
                      type="button"
                      onClick={() => handleCopyReminder(activeParty)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      {copiedId === activeParty.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          কপি হয়েছে
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          তাগাদা মেসেজ কপি
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditPartyModal(activeParty)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
                    title="নাম ও তথ্য এডিট করুন"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>এডিট</span>
                  </button>

                  {confirmDeletePartyId === activeParty.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteParty(activeParty.id);
                        setConfirmDeletePartyId(null);
                      }}
                      onMouseLeave={() => setConfirmDeletePartyId(null)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700"
                    >
                      খাতা মুছতে নিশ্চিত?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePartyId(activeParty.id)}
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      title="খাতা মুছে ফেলুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Ledger Entry Form */}
              {ledgerActionMode && (
                <form
                  onSubmit={handleSubmitLedgerAction}
                  className="p-5 bg-teal-50/40 border-b border-slate-200 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {ledgerActionMode === 'collect'
                        ? activeParty.role === 'customer'
                          ? 'বাকি টাকা জমা নিন'
                          : 'মহাজনকে টাকা পরিশোধ'
                        : 'নতুন বাকি যোগ করুন'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setLedgerActionMode(null)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      বন্ধ করুন
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        টাকার পরিমাণ (৳)
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={actionAmount}
                        onChange={(e) => setActionAmount(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">তারিখ</label>
                      <input
                        type="date"
                        value={actionDate}
                        onChange={(e) => setActionDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
                        required
                      />
                    </div>
                    {ledgerActionMode === 'collect' ? (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          মাধ্যম
                        </label>
                        <select
                          value={actionMethod}
                          onChange={(e) => setActionMethod(e.target.value as PaymentMethod)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                        >
                          <option value="cash">নগদ ক্যাশ</option>
                          <option value="bkash">বিকাশ</option>
                          <option value="nagad">নগদ (অ্যাপ)</option>
                          <option value="bank">ব্যাংক</option>
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          পণ্যের বিবরণ
                        </label>
                        <input
                          type="text"
                          value={actionNote}
                          onChange={(e) => setActionNote(e.target.value)}
                          placeholder="যেমন: চাল ও তেল বাকি"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setLedgerActionMode(null)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                    >
                      বাতিল
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800"
                    >
                      সংরক্ষণ করুন
                    </button>
                  </div>
                </form>
              )}

              {/* Chronological History */}
              <div className="p-6">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">লেনদেনের ইতিহাস</h3>
                {partyTransactions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    এই খাতায় এখনো কোনো লেনদেনের রেকর্ড নেই। পূর্বের জের থাকলে উপরের বাটন থেকে আদায় বা বাকি যোগ করুন।
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {partyTransactions.map((tx) => {
                      const isPayment =
                        tx.type === 'due_collection' || tx.type === 'due_payment';
                      return (
                        <li
                          key={tx.id}
                          className="py-3 flex items-center justify-between gap-4 text-sm"
                        >
                          <div>
                            <p className="font-medium text-slate-900">{tx.title}</p>
                            <p className="text-xs text-slate-500">
                              {formatDateBn(tx.date)} · {TRANSACTION_TYPE_LABEL[tx.type]} ·{' '}
                              {PAYMENT_METHOD_LABEL[tx.paymentMethod]}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            {isPayment ? (
                              <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                                জমা {formatTaka(tx.paidAmount)}
                              </span>
                            ) : (
                              <div>
                                <span className="font-mono font-semibold text-amber-700 tabular-nums">
                                  বাকি +{formatTaka(tx.dueAmount)}
                                </span>
                                {tx.paidAmount > 0 && (
                                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                                    নগদ {formatTaka(tx.paidAmount)}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Party Modal */}
      {showPartyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {editingParty ? 'ক্রেতা বা মহাজনের তথ্য এডিট' : 'নতুন ক্রেতা বা মহাজন যোগ'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowPartyModal(false);
                  setEditingParty(null);
                }}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveParty} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setNewRole('customer')}
                  className={`py-2 text-xs font-medium rounded-md ${
                    newRole === 'customer'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  ক্রেতা (যার কাছে পাবো)
                </button>
                <button
                  type="button"
                  onClick={() => setNewRole('supplier')}
                  className={`py-2 text-xs font-medium rounded-md ${
                    newRole === 'supplier'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  মহাজন (যাকে দেবো)
                </button>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  নাম <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="যেমন: আব্দুল করিম"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">মোবাইল</label>
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {editingParty ? 'বর্তমান বাকি (৳)' : 'পূর্বের বাকি (৳)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={newOpeningBalance}
                    onChange={(e) => setNewOpeningBalance(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  ঠিকানা / এলাকা (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="গ্রাম বা মহল্লার নাম"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowPartyModal(false);
                    setEditingParty(null);
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800"
                >
                  {editingParty ? 'আপডেট করুন' : 'যোগ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
