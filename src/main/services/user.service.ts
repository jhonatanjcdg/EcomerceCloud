import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '@shared/constants/error-codes';
import {
  CreateUserDto,
  UpdateUserDto,
  UsersListQueryDto,
} from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { PublicUser, SyncState, User } from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';
import { CryptoService } from './crypto.service';
import { toPublicUser } from './session.service';

export class UserService {
  constructor(
    private readonly userRepo: IDataRepository<User>,
    private readonly syncStateRepo: ISingletonRepository<SyncState>,
    private readonly cryptoService: CryptoService
  ) {}

  async list(dto: UsersListQueryDto): Promise<PublicUser[]> {
    const users = await this.userRepo.findAll();
    const filtered = dto.includeInactive ? users : users.filter((u) => u.isActive);
    return filtered.map(toPublicUser);
  }

  async create(dto: CreateUserDto): Promise<PublicUser> {
    const normalizedUsername = dto.username.trim().toLowerCase();
    const existing = await this.userRepo.query(
      (u) => u.username.toLowerCase() === normalizedUsername
    );
    if (existing.length > 0) {
      throw new AppDomainError(
        ERROR_CODES.DUPLICATE_ENTRY,
        `El usuario '${normalizedUsername}' ya existe.`
      );
    }

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();
    const passwordHash = await this.cryptoService.hashSecret(dto.password);
    const pinHash = dto.pin ? await this.cryptoService.hashSecret(dto.pin) : null;
    const pinEnabled = dto.pinEnabled ?? pinHash !== null;

    if (pinEnabled && pinHash === null) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'Debe definir un PIN de 4 a 6 dígitos para habilitar el acceso por PIN.'
      );
    }

    const user: User = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      username: normalizedUsername,
      fullName: dto.fullName.trim(),
      role: dto.role,
      passwordHash,
      pinHash,
      pinEnabled,
      isActive: true,
      lastLoginAt: null,
    };

    const saved = await this.userRepo.upsert(user);
    return toPublicUser(saved);
  }

  async update(dto: UpdateUserDto): Promise<PublicUser> {
    const existing = await this.userRepo.findById(dto.id);
    if (!existing) {
      throw new AppDomainError(ERROR_CODES.NOT_FOUND, 'Usuario no encontrado.');
    }

    const allActiveAdmins = await this.userRepo.query(
      (u) => u.isActive && u.role === 'admin' && u.id !== existing.id
    );

    const nextRole = dto.role ?? existing.role;
    const nextIsActive = dto.isActive ?? existing.isActive;

    if (existing.role === 'admin' && (nextRole !== 'admin' || !nextIsActive)) {
      if (allActiveAdmins.length === 0) {
        throw new AppDomainError(
          ERROR_CODES.FORBIDDEN,
          'No se puede desactivar ni degradar al único administrador activo.'
        );
      }
    }

    const passwordHash = dto.newPassword
      ? await this.cryptoService.hashSecret(dto.newPassword)
      : existing.passwordHash;

    let pinHash = existing.pinHash;
    if (dto.newPin === null) {
      pinHash = null;
    } else if (dto.newPin !== undefined) {
      pinHash = await this.cryptoService.hashSecret(dto.newPin);
    }

    const nextPinEnabled =
      dto.pinEnabled !== undefined
        ? dto.pinEnabled
        : dto.newPin === null
          ? false
          : existing.pinEnabled;

    if (nextPinEnabled && pinHash === null) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'Debe asignar un PIN antes de habilitar el acceso rápido.'
      );
    }

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();

    const updated: User = {
      ...existing,
      fullName: dto.fullName !== undefined ? dto.fullName.trim() : existing.fullName,
      role: nextRole,
      isActive: nextIsActive,
      passwordHash,
      pinHash,
      pinEnabled: nextPinEnabled,
      updatedAt: now,
      syncStatus: 'pending',
      deviceId: syncState.deviceId,
      version: existing.version + 1,
    };

    const saved = await this.userRepo.upsert(updated);
    return toPublicUser(saved);
  }
}
