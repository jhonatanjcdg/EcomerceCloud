import { create } from 'zustand';
import { PublicStoreConfig } from '@shared/schemas';
import { callApi, getApi } from '@renderer/lib/api';

interface ConfigState {
  config: PublicStoreConfig | null;
  setConfig: (config: PublicStoreConfig) => void;
  loadConfig: () => Promise<void>;
}

export const useConfigStore = create<ConfigState>((set) => ({
  config: null,
  setConfig: (config) => set({ config }),
  loadConfig: async () => {
    const data = await callApi(() => getApi().system.getConfig(), {
      silentError: true,
    });
    if (data) {
      set({ config: data });
    }
  },
}));
