import { EntityName } from '@shared/constants/app.constants';

export interface EntityMigration {
  entity: EntityName;
  fromVersion: number;
  toVersion: number;
  description: string;
  migratePayload: (rawPayload: unknown) => unknown;
}

export interface MigratedEntityRecord {
  entity: EntityName;
  fromVersion: number;
  toVersion: number;
}

export interface MigrationRunReport {
  migratedEntities: MigratedEntityRecord[];
  preMigrationBackupPath: string | null;
}
