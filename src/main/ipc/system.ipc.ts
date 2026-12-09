import { dialog } from 'electron';
import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import { ERROR_CODES } from '@shared/constants/error-codes';
import {
  RestoreBackupDtoSchema,
  TestPrintDtoSchema,
  UpdateStoreConfigDtoSchema,
} from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { AppContainer } from '@main/container';
import { toPublicStoreConfig } from '@main/services/config.mapper';
import { registerIpcHandler } from './register-handlers';

export function registerSystemIpc(container: AppContainer): void {
  const {
    configRepo,
    cryptoService,
    printService,
    backupService,
    migrationService,
    cloudSyncService,
    updaterService,
    sessionService,
  } = container;

  const reloadAllRepos = async (): Promise<void> => {
    await Promise.all([
      container.configRepo.reload(),
      container.syncStateRepo.reload(),
      container.userRepo.reload(),
      container.categoryRepo.reload(),
      container.productRepo.reload(),
      container.inventoryMovementRepo.reload(),
      container.saleRepo.reload(),
      container.cashRegisterRepo.reload(),
      container.cashMovementRepo.reload(),
      container.customerRepo.reload(),
      container.customerPaymentRepo.reload(),
    ]);
  };

  registerIpcHandler(
    IPC_CHANNELS.CONFIG_GET,
    null,
    'authenticated',
    sessionService,
    async () => toPublicStoreConfig(await configRepo.get())
  );

  registerIpcHandler(
    IPC_CHANNELS.CONFIG_UPDATE,
    UpdateStoreConfigDtoSchema,
    'config:manage',
    sessionService,
    async (dto) => {
      const current = await configRepo.get();
      let encryptedApiKey = current.cloudSync.encryptedApiKey;
      if (dto.cloudSync?.plainApiKey !== undefined) {
        encryptedApiKey = dto.cloudSync.plainApiKey
          ? await cryptoService.encryptApiKey(dto.cloudSync.plainApiKey)
          : null;
      }

      const { plainApiKey: _ignored, ...cloudPatch } = dto.cloudSync ?? {};
      const updated = await configRepo.save({
        ...current,
        storeName: dto.storeName ?? current.storeName,
        taxId: dto.taxId ?? current.taxId,
        address: dto.address ?? current.address,
        phone: dto.phone ?? current.phone,
        receiptFooter: dto.receiptFooter ?? current.receiptFooter,
        currency: dto.currency ?? current.currency,
        tax: dto.tax ?? current.tax,
        printer: dto.printer ?? current.printer,
        backup: dto.backup ? { ...current.backup, ...dto.backup } : current.backup,
        cloudSync: {
          ...current.cloudSync,
          ...cloudPatch,
          encryptedApiKey,
        },
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending',
      });
      return toPublicStoreConfig(updated);
    }
  );

  registerIpcHandler(
    IPC_CHANNELS.PRINTER_LIST_DEVICES,
    null,
    'config:manage',
    sessionService,
    () => printService.listPrinters()
  );

  registerIpcHandler(
    IPC_CHANNELS.PRINTER_TEST_TICKET,
    TestPrintDtoSchema,
    'config:manage',
    sessionService,
    async (dto) => {
      const config = await configRepo.get();
      const printed = await printService.printTestTicket(
        config.storeName,
        dto.deviceName ?? config.printer.deviceName,
        dto.paperWidthMm
      );
      return { printed };
    }
  );

  registerIpcHandler(
    IPC_CHANNELS.BACKUP_LIST,
    null,
    'backup:manage',
    sessionService,
    () => backupService.listBackups()
  );

  registerIpcHandler(
    IPC_CHANNELS.BACKUP_CREATE_MANUAL,
    null,
    'backup:manage',
    sessionService,
    () => backupService.createBackup('manual')
  );

  registerIpcHandler(
    IPC_CHANNELS.BACKUP_EXPORT_FILE,
    null,
    'backup:manage',
    sessionService,
    async () => {
      const res = await dialog.showSaveDialog({
        title: 'Exportar Copia de Seguridad',
        defaultPath: `EcomerceCloud-Backup-${new Date().toISOString().slice(0, 10)}.ecbackup.json`,
        filters: [{ name: 'Respaldo EcomerceCloud', extensions: ['json'] }],
      });
      if (res.canceled || !res.filePath) {
        throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'Exportación cancelada.');
      }
      const exported = await backupService.exportBackupBundle(res.filePath);
      return { exportedPath: exported.exportedPath };
    }
  );

  registerIpcHandler(
    IPC_CHANNELS.BACKUP_RESTORE_FILE,
    RestoreBackupDtoSchema,
    'backup:manage',
    sessionService,
    async () => {
      const res = await dialog.showOpenDialog({
        title: 'Restaurar Copia de Seguridad',
        filters: [{ name: 'Respaldo EcomerceCloud', extensions: ['json'] }],
        properties: ['openFile'],
      });
      if (res.canceled || !res.filePaths[0]) {
        throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'Restauración cancelada.');
      }
      return backupService.restoreFromBundle(res.filePaths[0], migrationService, reloadAllRepos);
    }
  );

  registerIpcHandler(
    IPC_CHANNELS.SYNC_GET_STATUS,
    null,
    'authenticated',
    sessionService,
    () => cloudSyncService.getStatus()
  );

  registerIpcHandler(
    IPC_CHANNELS.SYNC_TRIGGER_NOW,
    null,
    'sync:manage',
    sessionService,
    () => cloudSyncService.triggerSync()
  );

  registerIpcHandler(
    IPC_CHANNELS.UPDATER_CHECK,
    null,
    'updater:manage',
    sessionService,
    () => updaterService.checkForUpdates()
  );

  registerIpcHandler(
    IPC_CHANNELS.UPDATER_INSTALL_AND_RESTART,
    null,
    'updater:manage',
    sessionService,
    () => updaterService.installAndRestart()
  );
}
