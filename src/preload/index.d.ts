import { PreloadApi } from '@shared/contracts';

declare global {
  interface Window {
    api: PreloadApi;
  }
}

export {};
