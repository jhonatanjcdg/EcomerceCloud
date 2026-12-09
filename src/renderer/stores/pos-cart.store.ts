import { create } from 'zustand';
import { roundQuantity3 } from '@shared/domain';
import { Product } from '@shared/schemas';

export interface PosCartItem {
  product: Product;
  quantity: number;
  discountCents: number;
}

interface PosCartState {
  items: PosCartItem[];
  cartDiscountCents: number;
  customerId: string | null;
  notes: string;
  addProduct: (product: Product, qty?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  updateItemDiscount: (productId: string, discountCents: number) => void;
  removeProduct: (productId: string) => void;
  setCartDiscount: (discountCents: number) => void;
  setCustomerId: (customerId: string | null) => void;
  setNotes: (notes: string) => void;
  clearCart: () => void;
}

export const usePosCartStore = create<PosCartState>((set) => ({
  items: [],
  cartDiscountCents: 0,
  customerId: null,
  notes: '',

  addProduct: (product, qty = 1) =>
    set((state) => {
      const existing = state.items.find((i) => i.product.id === product.id);
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.product.id === product.id
              ? { ...i, quantity: roundQuantity3(i.quantity + qty) }
              : i
          ),
        };
      }
      return {
        items: [
          ...state.items,
          { product, quantity: roundQuantity3(qty), discountCents: 0 },
        ],
      };
    }),

  updateQuantity: (productId, quantity) =>
    set((state) => {
      const rounded = roundQuantity3(quantity);
      if (rounded <= 0) {
        return { items: state.items.filter((i) => i.product.id !== productId) };
      }
      return {
        items: state.items.map((i) =>
          i.product.id === productId ? { ...i, quantity: rounded } : i
        ),
      };
    }),

  updateItemDiscount: (productId, discountCents) =>
    set((state) => ({
      items: state.items.map((i) =>
        i.product.id === productId
          ? { ...i, discountCents: Math.max(0, discountCents) }
          : i
      ),
    })),

  removeProduct: (productId) =>
    set((state) => ({
      items: state.items.filter((i) => i.product.id !== productId),
    })),

  setCartDiscount: (discountCents) =>
    set({ cartDiscountCents: Math.max(0, discountCents) }),

  setCustomerId: (customerId) => set({ customerId }),
  setNotes: (notes) => set({ notes }),
  clearCart: () =>
    set({ items: [], cartDiscountCents: 0, customerId: null, notes: '' }),
}));
