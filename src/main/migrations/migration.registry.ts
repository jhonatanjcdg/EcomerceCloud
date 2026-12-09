import { EntityName } from '@shared/constants/app.constants';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { EntityMigration } from './migration.types';

export class MigrationRegistry {
  private readonly migrations = new Map<EntityName, Map<number, EntityMigration>>();

  register(migration: EntityMigration): this {
    if (migration.toVersion !== migration.fromVersion + 1) {
      throw new AppDomainError(
        ERROR_CODES.MIGRATION_ERROR,
        `Las migraciones deben ser incrementales (+1): ${migration.entity} v${migration.fromVersion} -> v${migration.toVersion}.`
      );
    }
    let entityMap = this.migrations.get(migration.entity);
    if (!entityMap) {
      entityMap = new Map<number, EntityMigration>();
      this.migrations.set(migration.entity, entityMap);
    }
    if (entityMap.has(migration.fromVersion)) {
      throw new AppDomainError(
        ERROR_CODES.MIGRATION_ERROR,
        `Migración duplicada para ${migration.entity} desde v${migration.fromVersion}.`
      );
    }
    entityMap.set(migration.fromVersion, migration);
    return this;
  }

  getChain(entity: EntityName, fromVersion: number, toVersion: number): EntityMigration[] {
    if (fromVersion >= toVersion) {
      return [];
    }
    const entityMap = this.migrations.get(entity);
    const chain: EntityMigration[] = [];

    for (let v = fromVersion; v < toVersion; v += 1) {
      const step = entityMap?.get(v);
      if (!step) {
        throw new AppDomainError(
          ERROR_CODES.MIGRATION_ERROR,
          `Falta la migración de ${entity} v${v} -> v${v + 1}.`
        );
      }
      chain.push(step);
    }

    return chain;
  }
}

export const defaultMigrationRegistry = new MigrationRegistry();
