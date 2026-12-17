import { useCallback, useEffect, useState } from 'react';
import { createSeedData } from '../data/seedData';
import { Party, Product, ShopProfile, ShopState, Transaction } from '../types';

const STORAGE_KEY = 'khatapotro_shop_state_v1';
const INIT_FLAG_KEY = 'khatapotro_initialized_v1';

const EMPTY_STATE: ShopState = {
  profile: {
    shopName: 'আমার দোকান',
    ownerName: 'মালিকের নাম',
    phone: '',
    address: '',
  },
  transactions: [],
  parties: [],
  products: [],
};

function loadInitialState(): ShopState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ShopState>;
      return {
        profile: parsed.profile ?? EMPTY_STATE.profile,
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        parties: Array.isArray(parsed.parties) ? parsed.parties : [],
        products: Array.isArray(parsed.products) ? parsed.products : [],
      };
    }
    const alreadyInitialized = localStorage.getItem(INIT_FLAG_KEY);
    if (!alreadyInitialized) {
      const seed = createSeedData();
      localStorage.setItem(INIT_FLAG_KEY, '1');
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
  } catch {
    // Fallback cleanly if storage is unavailable or corrupted
  }
  return EMPTY_STATE;
}

export function useShopStore() {
  const [state, setState] = useState<ShopState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      localStorage.setItem(INIT_FLAG_KEY, '1');
    } catch {
      // Ignore storage quota errors silently
    }
  }, [state]);

  const addTransaction = useCallback(
    (input: Omit<Transaction, 'id' | 'createdAt'>) => {
      const id = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const createdAt = new Date().toISOString();
      const newTx: Transaction = { ...input, id, createdAt };

      setState((prev) => {
        let nextProducts = prev.products;
        let nextParties = prev.parties;

        // Sync inventory stock if productId & quantity provided
        if (input.productId && input.quantity && input.quantity > 0) {
          nextProducts = prev.products.map((p) => {
            if (p.id !== input.productId) return p;
            if (input.type === 'sale') {
              return {
                ...p,
                stock: Math.max(0, Number((p.stock - input.quantity!).toFixed(2))),
                updatedAt: input.date,
              };
            }
            if (input.type === 'purchase') {
              return {
                ...p,
                stock: Number((p.stock + input.quantity!).toFixed(2)),
                updatedAt: input.date,
              };
            }
            return p;
          });
        }

        // Sync due ledger balance if partyId provided
        if (input.partyId) {
          nextParties = prev.parties.map((party) => {
            if (party.id !== input.partyId) return party;
            let delta = 0;
            if (input.type === 'sale' || input.type === 'purchase') {
              delta = input.dueAmount;
            } else if (input.type === 'due_collection' || input.type === 'due_payment') {
              delta = -input.paidAmount;
            }
            return {
              ...party,
              balance: Math.max(0, Math.round((party.balance + delta) * 100) / 100),
              updatedAt: input.date,
            };
          });
        }

        return {
          ...prev,
          transactions: [newTx, ...prev.transactions],
          products: nextProducts,
          parties: nextParties,
        };
      });

      return newTx;
    },
    []
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      setState((prev) => {
        const oldTx = prev.transactions.find((t) => t.id === id);
        if (!oldTx) return prev;
        const nextTx: Transaction = { ...oldTx, ...patch };

        let nextProducts = prev.products.map((p) => {
          let stock = p.stock;
          if (oldTx.productId === p.id && oldTx.quantity && oldTx.quantity > 0) {
            if (oldTx.type === 'sale') stock += oldTx.quantity;
            else if (oldTx.type === 'purchase') stock = Math.max(0, stock - oldTx.quantity);
          }
          if (nextTx.productId === p.id && nextTx.quantity && nextTx.quantity > 0) {
            if (nextTx.type === 'sale') stock = Math.max(0, stock - nextTx.quantity);
            else if (nextTx.type === 'purchase') stock += nextTx.quantity;
          }
          const rounded = Number(stock.toFixed(2));
          return rounded !== p.stock ? { ...p, stock: rounded, updatedAt: nextTx.date } : p;
        });

        const nextParties = prev.parties.map((party) => {
          let balance = party.balance;
          if (oldTx.partyId === party.id) {
            if (oldTx.type === 'sale' || oldTx.type === 'purchase') {
              balance -= oldTx.dueAmount;
            } else if (oldTx.type === 'due_collection' || oldTx.type === 'due_payment') {
              balance += oldTx.paidAmount;
            }
          }
          if (nextTx.partyId === party.id) {
            if (nextTx.type === 'sale' || nextTx.type === 'purchase') {
              balance += nextTx.dueAmount;
            } else if (nextTx.type === 'due_collection' || nextTx.type === 'due_payment') {
              balance -= nextTx.paidAmount;
            }
          }
          const rounded = Math.max(0, Math.round(balance * 100) / 100);
          return rounded !== party.balance
            ? { ...party, balance: rounded, updatedAt: nextTx.date }
            : party;
        });

        return {
          ...prev,
          transactions: prev.transactions.map((t) => (t.id === id ? nextTx : t)),
          products: nextProducts,
          parties: nextParties,
        };
      });
    },
    []
  );

  const deleteTransaction = useCallback((id: string) => {
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === id);
      if (!target) return prev;

      let nextProducts = prev.products;
      let nextParties = prev.parties;

      // Reverse stock change if linked
      if (target.productId && target.quantity && target.quantity > 0) {
        nextProducts = prev.products.map((p) => {
          if (p.id !== target.productId) return p;
          if (target.type === 'sale') {
            return { ...p, stock: Number((p.stock + target.quantity!).toFixed(2)) };
          }
          if (target.type === 'purchase') {
            return { ...p, stock: Math.max(0, Number((p.stock - target.quantity!).toFixed(2))) };
          }
          return p;
        });
      }

      // Reverse due balance if linked
      if (target.partyId) {
        nextParties = prev.parties.map((party) => {
          if (party.id !== target.partyId) return party;
          let reverseDelta = 0;
          if (target.type === 'sale' || target.type === 'purchase') {
            reverseDelta = -target.dueAmount;
          } else if (target.type === 'due_collection' || target.type === 'due_payment') {
            reverseDelta = target.paidAmount;
          }
          return {
            ...party,
            balance: Math.max(0, Math.round((party.balance + reverseDelta) * 100) / 100),
          };
        });
      }

      return {
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
        products: nextProducts,
        parties: nextParties,
      };
    });
  }, []);

  const addParty = useCallback((input: Omit<Party, 'id' | 'updatedAt'>) => {
    const id = `party-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const updatedAt = new Date().toISOString().slice(0, 10);
    const newParty: Party = { ...input, id, updatedAt };
    setState((prev) => ({
      ...prev,
      parties: [newParty, ...prev.parties],
    }));
    return newParty;
  }, []);

  const updateParty = useCallback((id: string, patch: Partial<Party>) => {
    const nextUpdatedAt = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      parties: prev.parties.map((p) =>
        p.id === id ? { ...p, ...patch, updatedAt: nextUpdatedAt } : p
      ),
      transactions:
        patch.name !== undefined
          ? prev.transactions.map((t) =>
              t.partyId === id ? { ...t, partyName: patch.name } : t
            )
          : prev.transactions,
    }));
  }, []);

  const deleteParty = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      parties: prev.parties.filter((p) => p.id !== id),
    }));
  }, []);

  const addProduct = useCallback((input: Omit<Product, 'id' | 'updatedAt'>) => {
    const id = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const updatedAt = new Date().toISOString().slice(0, 10);
    const newProd: Product = { ...input, id, updatedAt };
    setState((prev) => ({
      ...prev,
      products: [newProd, ...prev.products],
    }));
    return newProd;
  }, []);

  const updateProduct = useCallback((id: string, patch: Partial<Product>) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString().slice(0, 10) } : p
      ),
    }));
  }, []);

  const deleteProduct = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
  }, []);

  const updateProfile = useCallback((profile: ShopProfile) => {
    setState((prev) => ({ ...prev, profile }));
  }, []);

  const replaceAllData = useCallback((next: ShopState) => {
    setState(next);
  }, []);

  const loadSampleData = useCallback(() => {
    setState(createSeedData());
  }, []);

  const clearAllData = useCallback(() => {
    setState((prev) => ({
      profile: prev.profile,
      transactions: [],
      parties: [],
      products: [],
    }));
  }, []);

  return {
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
  };
}
