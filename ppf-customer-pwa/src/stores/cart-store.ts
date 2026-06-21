"use client";

import { create } from "zustand";

export type CartItem = {
  productId: string;
  name: string;
  unit: string;
  priceInPaise: number;
  quantity: number;
};

type CartState = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  totalItems: () => number;
};

export const useCartStore = create<CartState>((set, get) => ({
  items: [],

  addItem(item, quantity = 1) {
    const existing = get().items.find((i) => i.productId === item.productId);
    if (existing) {
      set({
        items: get().items.map((i) =>
          i.productId === item.productId ? { ...i, quantity: i.quantity + quantity } : i,
        ),
      });
      return;
    }
    set({ items: [...get().items, { ...item, quantity }] });
  },

  updateQuantity(productId, quantity) {
    if (quantity <= 0) {
      get().removeItem(productId);
      return;
    }
    set({
      items: get().items.map((i) => (i.productId === productId ? { ...i, quantity } : i)),
    });
  },

  removeItem(productId) {
    set({ items: get().items.filter((i) => i.productId !== productId) });
  },

  clearCart() {
    set({ items: [] });
  },

  totalItems() {
    return get().items.reduce((sum, i) => sum + i.quantity, 0);
  },
}));
