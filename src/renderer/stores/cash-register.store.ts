import { create } from 'zustand';
import { CashLiveSummary } from '@shared/contracts';
import { CashRegister } from '@shared/schemas';
import { callApi, getApi } from '@renderer/lib/api';

interface CashRegisterState {
  session: CashRegister | null;
  liveSummary: CashLiveSummary | null;
  isLoading: boolean;
  refresh: () => Promise<void>;
}

export const useCashRegisterStore = create<CashRegisterState>((set) => ({
  session: null,
  liveSummary: null,
  isLoading: false,
  refresh: async () => {
    set({ isLoading: true });
    const data = await callApi(() => getApi().cash.getCurrent(), { silentError: true });
    if (data) {
      set({ session: data.session, liveSummary: data.liveSummary, isLoading: false });
    } else {
      set({ isLoading: false });
    }
  },
}));
