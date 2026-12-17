import { useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  Bell,
  BookOpen,
  Cloud,
  Edit3,
  Home,
  LayoutGrid,
  Package,
  Search,
  Users,
  X,
} from 'lucide-react';
import { BackupModal } from './components/BackupModal';
import { CashbookView } from './components/CashbookView';
import { DashboardView } from './components/DashboardView';
import { DueLedgerView } from './components/DueLedgerView';
import { InventoryView } from './components/InventoryView';
import { MoreMenuView } from './components/MoreMenuView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptModal } from './components/ReceiptModal';
import { ReportsView } from './components/ReportsView';
import { ShopProfileModal } from './components/ShopProfileModal';
import { ShopSetupScreen } from './components/ShopSetupScreen';
import { ModalEntryType, TransactionModal } from './components/TransactionModal';
import { useAutoBackup } from './hooks/useAutoBackup';
import { useShopStore } from './hooks/useShopStore';
import { NavTab, PaymentMethod, ShopProfile, ShopState, Transaction } from './types';
import {
  TRANSACTION_TYPE_LABEL,
  formatDateBn,
  formatNumberBn,
  formatTaka,
  getGreetingBn,
  getTodayISO,
} from './utils/format';

const SETUP_COMPLETED_KEY = 'khatapotro_setup_completed_v1';

const DESKTOP_NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: typeof Home;
}[] = [
  { id: 'dashboard', label: 'হোম (ড্যাশবোর্ড)', icon: Home },
  { id: 'cashbook', label: 'খাতা ও ক্যাশবই', icon: BookOpen },
  { id: 'due', label: 'বাকি খাতা', icon: Users },
  { id: 'inventory', label: 'মালপত্র ও স্টক', icon: Package },
  { id: 'reports', label: 'রিপোর্ট ও ব্যাকআপ', icon: BarChart3 },
];

export default function App() {
  const {
    state,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addParty,
    updateParty,
    deleteParty,
    addProduct,
    updateProduct,
    deleteProduct,
    updateProfile,
    replaceAllData,
    loadSampleData,
    clearAllData,
  } = useShopStore();

  const [setupCompleted, setSetupCompleted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SETUP_COMPLETED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const {
    config: autoBackupConfig,
    snapshots: autoSnapshots,
    isAutoSyncingDrive,
    updateConfig: updateAutoBackupConfig,
    syncToDriveNow: syncAutoDriveNow,
    createManualAutoSnapshot,
  } = useAutoBackup(state, setupCompleted);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txInitialType, setTxInitialType] = useState<ModalEntryType>('sale');
  const [txInitialMethod, setTxInitialMethod] = useState<PaymentMethod>('cash');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [alertsModalOpen, setAlertsModalOpen] = useState(false);

  const isDefaultProfile =
    state.profile.shopName === 'আদর্শ জেনারেল স্টোর' ||
    state.profile.shopName === 'আমার দোকান';

  const handleCompleteSetup = (profile: ShopProfile, openingBalance: number) => {
    if (isDefaultProfile) {
      const today = getTodayISO();
      const openingTransactions: Transaction[] =
        openingBalance > 0
          ? [
              {
                id: `tx-open-${Date.now()}`,
                date: today,
                createdAt: new Date().toISOString(),
                type: 'balance_add',
                title: 'শুরুর ক্যাশ ব্যালেন্স',
                category: 'ব্যালেন্স যোগ',
                paymentMethod: 'cash',
                totalAmount: openingBalance,
                paidAmount: openingBalance,
                dueAmount: 0,
              },
            ]
          : [];
      replaceAllData({
        profile,
        transactions: openingTransactions,
        parties: [],
        products: [],
      });
    } else {
      updateProfile(profile);
      if (openingBalance > 0) {
        addTransaction({
          date: getTodayISO(),
          type: 'balance_add',
          title: 'শুরুর ক্যাশ ব্যালেন্স',
          category: 'ব্যালেন্স যোগ',
          paymentMethod: 'cash',
          totalAmount: openingBalance,
          paidAmount: openingBalance,
          dueAmount: 0,
        });
      }
    }

    try {
      localStorage.setItem(SETUP_COMPLETED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setSetupCompleted(true);
  };

  const handleRestoreFromSetup = (restoredState: ShopState) => {
    replaceAllData(restoredState);
    try {
      localStorage.setItem(SETUP_COMPLETED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setSetupCompleted(true);
  };

  const openQuickTx = (type: ModalEntryType, method: PaymentMethod = 'cash') => {
    setEditingTx(null);
    setTxInitialType(type);
    setTxInitialMethod(method);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalOpen(true);
  };

  const lowStockItems = useMemo(
    () => state.products.filter((p) => p.stock <= p.minStock),
    [state.products]
  );

  const dueCustomers = useMemo(
    () => state.parties.filter((p) => p.role === 'customer' && p.balance > 0),
    [state.parties]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        transactions: state.transactions.slice(0, 5),
        parties: state.parties.slice(0, 4),
        products: state.products.slice(0, 4),
      };
    }
    return {
      transactions: state.transactions
        .filter((t) =>
          `${t.title} ${t.category} ${t.partyName ?? ''} ${t.note ?? ''}`.toLowerCase().includes(q)
        )
        .slice(0, 8),
      parties: state.parties
        .filter((p) => `${p.name} ${p.phone}`.toLowerCase().includes(q))
        .slice(0, 6),
      products: state.products
        .filter((p) => `${p.name} ${p.category}`.toLowerCase().includes(q))
        .slice(0, 6),
    };
  }, [searchQuery, state.transactions, state.parties, state.products]);

  const greeting = getGreetingBn();

  const mobileTabActive = (tab: 'dashboard' | 'khata' | 'inventory' | 'more') => {
    if (tab === 'dashboard') return activeTab === 'dashboard';
    if (tab === 'khata') return activeTab === 'cashbook' || activeTab === 'due';
    if (tab === 'inventory') return activeTab === 'inventory';
    return activeTab === 'reports' || activeTab === 'more';
  };

  if (!setupCompleted) {
    return (
      <>
        <ShopSetupScreen
          initialProfile={state.profile}
          isDefaultProfile={isDefaultProfile}
          onComplete={handleCompleteSetup}
          onRestoreBackup={handleRestoreFromSetup}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F9F7] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-xl font-bold tracking-tight text-[#0B7D2B] whitespace-nowrap">
            খাতা-পত্তর
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#E6F4EA] text-[#0B7D2B] font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#0B7D2B]' : 'text-slate-400'}`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="px-2 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {state.profile.shopName}
              </p>
              {state.profile.ownerName && (
                <p className="text-xs text-slate-500 truncate">{state.profile.ownerName}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="p-1.5 text-slate-500 hover:text-[#0B7D2B] hover:bg-slate-100 rounded-md shrink-0"
              title="দোকানের নাম ও তথ্য পরিবর্তন"
              aria-label="দোকানের নাম পরিবর্তন"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="px-2 space-y-2">
            <button
              type="button"
              onClick={() => setDriveModalOpen(true)}
              className="w-full inline-flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-[#0B7D2B] bg-[#E6F4EA] border border-emerald-200 rounded-lg hover:bg-[#d7eedd] transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">ব্যাকআপ ও রিস্টোর</span>
              </span>
            </button>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <PWAInstallButton />
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Greeting + Bold Shop Name + Search & Alerts) */}
        <header className="no-print sticky top-0 z-30 bg-[#F7F9F7]/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-2.5 lg:py-3 flex items-center justify-between gap-3 border-b border-slate-200/60 lg:border-slate-200">
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="text-left min-w-0"
            title="দোকানের নাম পরিবর্তন করুন"
          >
            <p className="text-[13px] font-normal text-slate-600 leading-tight">{greeting}</p>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 truncate mt-0.5">
              {state.profile.shopName}
            </h1>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchModalOpen(true);
              }}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-700 hover:bg-white hover:shadow-xs transition-all"
              aria-label="খুঁজুন"
              title="হিসাব, ক্রেতা বা পণ্য খুঁজুন"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setAlertsModalOpen(true)}
              className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-700 hover:bg-white hover:shadow-xs transition-all"
              aria-label="সতর্কতা ও ব্যাকআপ"
              title="কম স্টক, বাকি ও ড্রাইভ ব্যাকআপ"
            >
              <Bell className="w-5 h-5" />
              {lowStockItems.length > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#C42525] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {formatNumberBn(lowStockItems.length)}
                </span>
              )}
            </button>

            <PWAInstallButton />
          </div>
        </header>

        <main className="no-print flex-1 px-4 sm:px-6 lg:px-8 py-3 sm:py-5 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {/* Mobile Khata Sub-switcher (ক্যাশবই | বাকি খাতা) */}
          {(activeTab === 'cashbook' || activeTab === 'due') && (
            <div className="lg:hidden mb-3 grid grid-cols-2 gap-1 p-1 bg-white border border-slate-200 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('cashbook')}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                  activeTab === 'cashbook'
                    ? 'bg-[#E6F4EA] text-[#0B7D2B]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ক্যাশবই ও বেচাকেনা
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('due')}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                  activeTab === 'due'
                    ? 'bg-[#FDECEC] text-[#C42525]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                বাকি খাতা ({formatNumberBn(dueCustomers.length)})
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              transactions={state.transactions}
              parties={state.parties}
              products={state.products}
              onQuickAdd={openQuickTx}
              onEditTransaction={openEditTx}
              onNavigate={setActiveTab}
              onPrintReceipt={setReceiptTx}
              onDeleteTransaction={deleteTransaction}
            />
          )}

          {activeTab === 'cashbook' && (
            <CashbookView
              transactions={state.transactions}
              onAddNew={() => openQuickTx('sale', 'cash')}
              onEditTransaction={openEditTx}
              onPrintReceipt={setReceiptTx}
              onDeleteTransaction={deleteTransaction}
            />
          )}

          {activeTab === 'due' && (
            <DueLedgerView
              parties={state.parties}
              transactions={state.transactions}
              profile={state.profile}
              onAddParty={addParty}
              onUpdateParty={updateParty}
              onDeleteParty={deleteParty}
              onAddTransaction={addTransaction}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryView
              products={state.products}
              onAddProduct={addProduct}
              onUpdateProduct={updateProduct}
              onDeleteProduct={deleteProduct}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              state={state}
              onUpdateProfile={updateProfile}
              onRestoreData={replaceAllData}
              onLoadSample={loadSampleData}
              onClearAll={clearAllData}
            />
          )}

          {activeTab === 'more' && (
            <MoreMenuView
              profile={state.profile}
              parties={state.parties}
              onNavigate={setActiveTab}
              onOpenProfile={() => setProfileModalOpen(true)}
              onOpenDrive={() => setDriveModalOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <TransactionModal
        isOpen={txModalOpen}
        initialType={txInitialType}
        initialMethod={txInitialMethod}
        editingTransaction={editingTx}
        products={state.products}
        parties={state.parties}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        onAddParty={addParty}
        onSave={addTransaction}
        onUpdate={updateTransaction}
      />

      <ReceiptModal
        transaction={receiptTx}
        profile={state.profile}
        onClose={() => setReceiptTx(null)}
      />

      <ShopProfileModal
        isOpen={profileModalOpen}
        profile={state.profile}
        onClose={() => setProfileModalOpen(false)}
        onSave={updateProfile}
      />

      <BackupModal
        isOpen={driveModalOpen}
        shopState={state}
        autoBackupConfig={autoBackupConfig}
        autoSnapshots={autoSnapshots}
        isAutoSyncingDrive={isAutoSyncingDrive}
        onUpdateAutoConfig={updateAutoBackupConfig}
        onSyncAutoDriveNow={syncAutoDriveNow}
        onCreateSnapshotNow={createManualAutoSnapshot}
        onClose={() => setDriveModalOpen(false)}
        onRestoreData={replaceAllData}
      />

      {/* Search Modal */}
      {searchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/50 p-3 sm:p-4 pt-12"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="p-3 border-b border-slate-200 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="লেনদেন, ক্রেতা বা পণ্যের নাম লিখুন..."
                className="flex-1 text-sm py-1.5 focus:outline-none"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setSearchModalOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {searchResults.transactions.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">লেনদেন</h3>
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {searchResults.transactions.map((tx) => (
                      <li key={tx.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchModalOpen(false);
                            openEditTx(tx);
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-slate-50"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="text-sm font-medium text-slate-900 truncate">{tx.title}</p>
                            <p className="text-[11px] text-slate-500">
                              {formatDateBn(tx.date)} · {TRANSACTION_TYPE_LABEL[tx.type]}
                            </p>
                          </div>
                          <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                            {formatTaka(tx.totalAmount)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {searchResults.parties.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">ক্রেতা ও মহাজন</h3>
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {searchResults.parties.map((party) => (
                      <li key={party.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchModalOpen(false);
                            setActiveTab('due');
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-slate-50"
                        >
                          <div>
                            <p className="text-sm font-medium text-slate-900">{party.name}</p>
                            {party.phone && (
                              <p className="text-[11px] text-slate-500 tabular-nums">{party.phone}</p>
                            )}
                          </div>
                          <span className="text-xs font-mono font-semibold text-[#C42525] tabular-nums">
                            {formatTaka(party.balance)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {searchResults.products.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">মালপত্র ও স্টক</h3>
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {searchResults.products.map((prod) => (
                      <li key={prod.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchModalOpen(false);
                            setActiveTab('inventory');
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-slate-50"
                        >
                          <p className="text-sm font-medium text-slate-900 truncate">{prod.name}</p>
                          <span className="text-xs font-mono text-[#0B7D2B] font-semibold tabular-nums">
                            {formatNumberBn(prod.stock)} {prod.unit}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {searchResults.transactions.length === 0 &&
                searchResults.parties.length === 0 &&
                searchResults.products.length === 0 && (
                  <p className="text-sm text-slate-500 text-center py-6">
                    কোনো তথ্য পাওয়া যায়নি।
                  </p>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Alerts & Quick Backup Modal */}
      {alertsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAlertsModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">সতর্কতা ও ব্যাকআপ</h3>
              <button
                type="button"
                onClick={() => setAlertsModalOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-800">
                    কম স্টকের পণ্য ({formatNumberBn(lowStockItems.length)} টি)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAlertsModalOpen(false);
                      setActiveTab('inventory');
                    }}
                    className="text-xs font-semibold text-[#0B7D2B]"
                  >
                    স্টক দেখুন →
                  </button>
                </div>
                {lowStockItems.length === 0 ? (
                  <p className="text-xs text-slate-500">সব পণ্যের স্টক ঠিক আছে।</p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {lowStockItems.map((p) => (
                      <li key={p.id} className="px-3 py-2 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 truncate">{p.name}</span>
                        <span className="font-mono font-semibold text-[#C42525] tabular-nums">
                          {formatNumberBn(p.stock)} {p.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800">ব্যাকআপ ও রিস্টোর</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      ড্রাইভ, হোয়াটসঅ্যাপ বা ইমেইলে ব্যাকআপ নিন
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAlertsModalOpen(false);
                      setDriveModalOpen(true);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B7D2B] rounded-lg shrink-0"
                  >
                    ব্যাকআপ খুলুন
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile 4-Tab Bottom Navigation Bar (হোম, খাতা, মালপত্র, আরও) */}
      <nav
        aria-label="মোবাইল ন্যাভিগেশন"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex flex-col items-center justify-center min-h-[44px]"
          >
            <span
              className={`px-4 py-1 rounded-full transition-colors ${
                mobileTabActive('dashboard')
                  ? 'bg-[#D7F0DF] text-[#0B7D2B]'
                  : 'text-slate-600'
              }`}
            >
              <Home className="w-5 h-5" />
            </span>
            <span
              className={`text-[11px] mt-0.5 whitespace-nowrap ${
                mobileTabActive('dashboard')
                  ? 'font-semibold text-[#0B7D2B]'
                  : 'font-medium text-slate-600'
              }`}
            >
              Home
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('cashbook')}
            className="flex flex-col items-center justify-center min-h-[44px]"
          >
            <span
              className={`px-4 py-1 rounded-full transition-colors ${
                mobileTabActive('khata')
                  ? 'bg-[#D7F0DF] text-[#0B7D2B]'
                  : 'text-slate-600'
              }`}
            >
              <BookOpen className="w-5 h-5" />
            </span>
            <span
              className={`text-[11px] mt-0.5 whitespace-nowrap ${
                mobileTabActive('khata')
                  ? 'font-semibold text-[#0B7D2B]'
                  : 'font-medium text-slate-600'
              }`}
            >
              খাতা
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className="flex flex-col items-center justify-center min-h-[44px]"
          >
            <span
              className={`px-4 py-1 rounded-full transition-colors ${
                mobileTabActive('inventory')
                  ? 'bg-[#D7F0DF] text-[#0B7D2B]'
                  : 'text-slate-600'
              }`}
            >
              <Archive className="w-5 h-5" />
            </span>
            <span
              className={`text-[11px] mt-0.5 whitespace-nowrap ${
                mobileTabActive('inventory')
                  ? 'font-semibold text-[#0B7D2B]'
                  : 'font-medium text-slate-600'
              }`}
            >
              মালপত্র
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('more')}
            className="flex flex-col items-center justify-center min-h-[44px]"
          >
            <span
              className={`px-4 py-1 rounded-full transition-colors ${
                mobileTabActive('more')
                  ? 'bg-[#D7F0DF] text-[#0B7D2B]'
                  : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-5 h-5" />
            </span>
            <span
              className={`text-[11px] mt-0.5 whitespace-nowrap ${
                mobileTabActive('more')
                  ? 'font-semibold text-[#0B7D2B]'
                  : 'font-medium text-slate-600'
              }`}
            >
              আরও
            </span>
          </button>
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
