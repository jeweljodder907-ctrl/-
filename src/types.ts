export type TransactionType =
  | 'sale'
  | 'purchase'
  | 'expense'
  | 'due_collection'
  | 'due_payment'
  | 'balance_add';

export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'bank' | 'due';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  type: TransactionType;
  title: string;
  category: string;
  paymentMethod: PaymentMethod;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  costAmount?: number; // কেনা খরচ (ঐচ্ছিক)
  profitAmount?: number; // নিজে লেখা লাভের পরিমাণ
  partyId?: string;
  partyName?: string;
  productId?: string;
  quantity?: number;
  unit?: string;
  note?: string;
}

export type PartyRole = 'customer' | 'supplier';

export interface Party {
  id: string;
  name: string;
  phone: string;
  address?: string;
  role: PartyRole;
  balance: number; // Positive means outstanding due
  updatedAt: string;
  notes?: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  unit: string;
  buyPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  expiryDate?: string; // YYYY-MM-DD
  updatedAt: string;
}

export interface ShopProfile {
  shopName: string;
  ownerName: string;
  phone: string;
  address: string;
}

export interface ShopState {
  profile: ShopProfile;
  transactions: Transaction[];
  parties: Party[];
  products: Product[];
}

export type NavTab = 'dashboard' | 'cashbook' | 'due' | 'inventory' | 'reports' | 'more';
