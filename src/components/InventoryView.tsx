import React, { useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Edit3, Minus, Plus, Search, Trash2, X } from 'lucide-react';
import { Product } from '../types';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  formatDateBn,
  formatFullDateBn,
  formatNumberBn,
  formatTaka,
  getDaysUntilDate,
  getTodayISO,
} from '../utils/format';

interface InventoryViewProps {
  products: Product[];
  onAddProduct: (product: Omit<Product, 'id' | 'updatedAt'>) => void;
  onUpdateProduct: (id: string, patch: Partial<Product>) => void;
  onDeleteProduct: (id: string) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [onlyExpiringSoon, setOnlyExpiringSoon] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState(PRODUCT_UNITS[0]);
  const [buyPrice, setBuyPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [stock, setStock] = useState('');
  const [minStock, setMinStock] = useState('10');
  const [expiryDate, setExpiryDate] = useState('');

  const today = getTodayISO();

  const stats = useMemo(() => {
    let stockBuyValue = 0;
    let stockSellValue = 0;
    let lowCount = 0;
    let expiringCount = 0;
    for (const p of products) {
      stockBuyValue += p.buyPrice * p.stock;
      stockSellValue += p.sellPrice * p.stock;
      if (p.stock <= p.minStock) lowCount += 1;
      if (p.expiryDate) {
        const daysLeft = getDaysUntilDate(p.expiryDate, today);
        if (daysLeft !== null && daysLeft <= 30) {
          expiringCount += 1;
        }
      }
    }
    return {
      totalItems: products.length,
      stockBuyValue,
      stockSellValue,
      lowCount,
      expiringCount,
    };
  }, [products, today]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (onlyLowStock && p.stock > p.minStock) return false;
      if (onlyExpiringSoon) {
        if (!p.expiryDate) return false;
        const daysLeft = getDaysUntilDate(p.expiryDate, today);
        if (daysLeft === null || daysLeft > 30) return false;
      }
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [products, search, categoryFilter, onlyLowStock, onlyExpiringSoon, today]);

  const availableCategories = useMemo(() => {
    const merged = new Set<string>(PRODUCT_CATEGORIES);
    for (const p of products) {
      const cat = p.category?.trim();
      if (cat) merged.add(cat);
    }
    return Array.from(merged);
  }, [products]);

  const openAddModal = () => {
    setEditingProduct(null);
    setName('');
    setCategory('');
    setUnit(PRODUCT_UNITS[0]);
    setBuyPrice('');
    setSellPrice('');
    setStock('');
    setMinStock('10');
    setExpiryDate('');
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setCategory(p.category);
    setUnit(p.unit);
    setBuyPrice(String(p.buyPrice));
    setSellPrice(String(p.sellPrice));
    setStock(String(p.stock));
    setMinStock(String(p.minStock));
    setExpiryDate(p.expiryDate ?? '');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const cleanExpiry = expiryDate.trim() ? expiryDate.trim() : undefined;
    const payload = {
      name: name.trim(),
      category: category.trim() || 'অন্যান্য',
      unit,
      buyPrice: Math.max(0, Number(buyPrice) || 0),
      sellPrice: Math.max(0, Number(sellPrice) || 0),
      stock: Math.max(0, Number(stock) || 0),
      minStock: Math.max(0, Number(minStock) || 0),
      expiryDate: cleanExpiry,
    };
    if (editingProduct) {
      onUpdateProduct(editingProduct.id, payload);
    } else {
      onAddProduct(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">মোট পণ্যের ধরন</span>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatNumberBn(stats.totalItems)} টি
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">মজুদ মালের ক্রয়মূল্য</span>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatTaka(stats.stockBuyValue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">সম্ভাব্য বিক্রয়মূল্য</span>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {formatTaka(stats.stockSellValue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-500">কম স্টকের সতর্কতা</span>
            <p className="mt-1.5 text-2xl font-bold text-amber-700 font-mono tabular-nums">
              {formatNumberBn(stats.lowCount)} টি
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            নতুন পণ্য
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="পণ্যের নাম দিয়ে খুঁজুন..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-teal-600"
          >
            <option value="all">সব ক্যাটাগরি</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyLowStock((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              onlyLowStock
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            শুধু কম স্টক ({formatNumberBn(stats.lowCount)})
          </button>

          <button
            type="button"
            onClick={() => setOnlyExpiringSoon((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              onlyExpiringSoon
                ? 'bg-rose-50 border-rose-300 text-[#C42525]'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-[#C42525]" />
            মেয়াদ সতর্কতা ({formatNumberBn(stats.expiringCount)})
          </button>
        </div>
      </div>

      {/* Product Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-slate-600">কোনো পণ্য পাওয়া যায়নি।</p>
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800"
            >
              + প্রথম পণ্য যোগ করুন
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">পণ্যের নাম ও ক্যাটাগরি</th>
                  <th className="py-3 px-4 text-right">কেনা দাম</th>
                  <th className="py-3 px-4 text-right">বেচা দাম</th>
                  <th className="py-3 px-4 text-right">লাভ/একক</th>
                  <th className="py-3 px-4 text-center">বর্তমান স্টক</th>
                  <th className="py-3 px-6 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((prod) => {
                  const isLow = prod.stock <= prod.minStock;
                  const unitProfit = prod.sellPrice - prod.buyPrice;
                  const daysLeft = prod.expiryDate
                    ? getDaysUntilDate(prod.expiryDate, today)
                    : null;
                  return (
                    <tr key={prod.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900">{prod.name}</div>
                        <div className="text-xs text-slate-500">
                          <span>{prod.category}</span>
                          {isLow && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-amber-700 font-medium">স্টক কম</span>
                            </>
                          )}
                          {prod.expiryDate && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span
                                className={`tabular-nums ${
                                  daysLeft !== null && daysLeft <= 0
                                    ? 'text-[#C42525] font-semibold'
                                    : daysLeft !== null && daysLeft <= 30
                                      ? 'text-amber-700 font-medium'
                                      : 'text-slate-600'
                                }`}
                              >
                                মেয়াদ: {formatDateBn(prod.expiryDate)}
                                {daysLeft !== null && daysLeft < 0
                                  ? ' (মেয়াদ শেষ)'
                                  : daysLeft === 0
                                    ? ' (আজ শেষ)'
                                    : daysLeft !== null && daysLeft <= 30
                                      ? ` (${formatNumberBn(daysLeft)} দিন)`
                                      : ''}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-700 whitespace-nowrap tabular-nums">
                        {formatTaka(prod.buyPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {formatTaka(prod.sellPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
                        +{formatTaka(unitProfit)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProduct(prod.id, {
                                stock: Math.max(0, prod.stock - 1),
                              })
                            }
                            className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded border border-slate-200"
                            aria-label="স্টক কমান"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span
                            className={`min-w-[4.5rem] text-center font-mono text-xs font-semibold tabular-nums ${
                              isLow ? 'text-amber-700' : 'text-slate-900'
                            }`}
                          >
                            {formatNumberBn(prod.stock)} {prod.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProduct(prod.id, { stock: prod.stock + 1 })
                            }
                            className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded border border-slate-200"
                            aria-label="স্টক বাড়ান"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(prod)}
                            className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-slate-100 rounded-md"
                            title="তথ্য পরিবর্তন"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {confirmDeleteId === prod.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProduct(prod.id);
                                setConfirmDeleteId(null);
                              }}
                              onMouseLeave={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs font-semibold text-white bg-rose-600 rounded hover:bg-rose-700"
                            >
                              নিশ্চিত?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(prod.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md"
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
        )}
      </div>

      {/* Add/Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {editingProduct ? 'পণ্যের তথ্য পরিবর্তন' : 'নতুন পণ্য যোগ করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  পণ্যের নাম <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="যেমন: নাজিরশাইল চাল"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="product-category-input" className="block text-sm font-medium text-slate-700 mb-1">
                    ক্যাটাগরি
                  </label>
                  <input
                    id="product-category-input"
                    type="text"
                    list="product-category-suggestions"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="যেমন: ট্যাবলেট, সিরাপ, মুদি"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-600"
                  />
                  <datalist id="product-category-suggestions">
                    {availableCategories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">একক</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-600"
                  >
                    {PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    কেনা দাম (৳) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={buyPrice}
                    onChange={(e) => setBuyPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    বেচা দাম (৳) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    বর্তমান স্টক
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    সতর্কতা সীমা (কম স্টক)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="product-expiry-date"
                    className="block text-sm font-medium text-slate-700"
                  >
                    এক্সপায়ারি ডেট (মেয়াদ শেষের তারিখ — ঐচ্ছিক)
                  </label>
                  {expiryDate && (
                    <button
                      type="button"
                      onClick={() => setExpiryDate('')}
                      className="text-xs font-medium text-slate-500 hover:text-rose-600"
                    >
                      মুছুন
                    </button>
                  )}
                </div>
                <input
                  id="product-expiry-date"
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
                {expiryDate && (
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    মেয়াদ শেষ: {formatFullDateBn(expiryDate)}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800"
                >
                  {editingProduct ? 'আপডেট করুন' : 'পণ্য যোগ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
