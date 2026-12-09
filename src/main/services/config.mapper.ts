import {
  PublicStoreConfig,
  PublicStoreConfigSchema,
  StoreConfig,
} from '@shared/schemas';

export function toPublicStoreConfig(config: StoreConfig): PublicStoreConfig {
  const { encryptedApiKey, ...cloudRest } = config.cloudSync;
  return PublicStoreConfigSchema.parse({
    ...config,
    cloudSync: {
      ...cloudRest,
      hasApiKey: encryptedApiKey !== null && encryptedApiKey.length > 0,
    },
  });
}
