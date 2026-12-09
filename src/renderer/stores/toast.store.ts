import { create } from 'zustand';

export type ToastVariant = 'default' | 'success' | 'error' | 'warning';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastState {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, 'id'>) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },
  dismiss: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export const toast = {
  success: (title: string, description?: string): void =>
    useToastStore.getState().push({ title, description, variant: 'success' }),
  error: (title: string, description?: string): void =>
    useToastStore.getState().push({ title, description, variant: 'error' }),
  warning: (title: string, description?: string): void =>
    useToastStore.getState().push({ title, description, variant: 'warning' }),
  info: (title: string, description?: string): void =>
    useToastStore.getState().push({ title, description, variant: 'default' }),
};
