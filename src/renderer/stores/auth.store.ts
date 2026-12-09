import { create } from 'zustand';
import {
  InitialSetupDto,
  LoginPasswordDto,
  LoginPinDto,
  PinUserSummary,
} from '@shared/contracts';
import { PublicUser } from '@shared/schemas';
import { callApi, getApi } from '@renderer/lib/api';
import { toast } from './toast.store';
import { useConfigStore } from './config.store';

interface AuthState {
  isLoading: boolean;
  isSubmitting: boolean;
  needsInitialSetup: boolean;
  user: PublicUser | null;
  pinUsers: PinUserSummary[];
  bootstrap: () => Promise<void>;
  completeInitialSetup: (dto: InitialSetupDto) => Promise<boolean>;
  loginWithPassword: (dto: LoginPasswordDto) => Promise<boolean>;
  loginWithPin: (dto: LoginPinDto) => Promise<boolean>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  isLoading: true,
  isSubmitting: false,
  needsInitialSetup: false,
  user: null,
  pinUsers: [],

  bootstrap: async () => {
    set({ isLoading: true });
    const data = await callApi(() => getApi().auth.getBootstrapStatus(), {
      errorTitle: 'Error al iniciar',
    });
    if (data) {
      set({
        needsInitialSetup: data.needsInitialSetup,
        user: data.activeUser,
        pinUsers: data.pinUsers,
        isLoading: false,
      });
      if (data.activeUser) {
        await useConfigStore.getState().loadConfig();
      }
    } else {
      set({ isLoading: false });
    }
  },

  completeInitialSetup: async (dto) => {
    set({ isSubmitting: true });
    const res = await callApi(() => getApi().auth.initialSetup(dto), {
      errorTitle: 'No se pudo completar la configuración',
    });
    set({ isSubmitting: false });
    if (!res) {
      return false;
    }
    useConfigStore.getState().setConfig(res.config);
    set({
      needsInitialSetup: false,
      user: res.user,
    });
    await get().bootstrap();
    toast.success('¡Tienda configurada!', `Bienvenido a ${res.config.storeName}.`);
    return true;
  },

  loginWithPassword: async (dto) => {
    set({ isSubmitting: true });
    const res = await callApi(() => getApi().auth.loginPassword(dto), {
      errorTitle: 'Acceso denegado',
    });
    set({ isSubmitting: false });
    if (!res) {
      return false;
    }
    set({ user: res.user });
    await useConfigStore.getState().loadConfig();
    toast.success(`Sesión iniciada`, `Hola, ${res.user.fullName}`);
    return true;
  },

  loginWithPin: async (dto) => {
    set({ isSubmitting: true });
    const res = await callApi(() => getApi().auth.loginPin(dto), {
      errorTitle: 'PIN incorrecto',
    });
    set({ isSubmitting: false });
    if (!res) {
      return false;
    }
    set({ user: res.user });
    await useConfigStore.getState().loadConfig();
    toast.success(`Sesión iniciada`, `Hola, ${res.user.fullName}`);
    return true;
  },

  logout: async () => {
    await callApi(() => getApi().auth.logout(), { silentError: true });
    set({ user: null });
    await get().bootstrap();
  },
}));
