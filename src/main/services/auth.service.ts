import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '@shared/constants/error-codes';
import {
  BootstrapStatusDto,
  InitialSetupDto,
  InitialSetupResponse,
  LoginPasswordDto,
  LoginPinDto,
} from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { PublicUser, StoreConfig, SyncState, User } from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';
import { toPublicStoreConfig } from './config.mapper';
import { CryptoService } from './crypto.service';
import { SessionService } from './session.service';

export class AuthService {
  constructor(
    private readonly userRepo: IDataRepository<User>,
    private readonly configRepo: ISingletonRepository<StoreConfig>,
    private readonly syncStateRepo: ISingletonRepository<SyncState>,
    private readonly cryptoService: CryptoService,
    private readonly sessionService: SessionService
  ) {}

  async getBootstrapStatus(): Promise<BootstrapStatusDto> {
    const users = await this.userRepo.findAll();
    const needsInitialSetup = users.length === 0;
    const pinUsers = users
      .filter((u) => u.isActive && u.pinEnabled && u.pinHash !== null)
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
      }));

    return {
      needsInitialSetup,
      activeUser: this.sessionService.getActiveUser(),
      pinUsers,
    };
  }

  async initialSetup(dto: InitialSetupDto): Promise<InitialSetupResponse> {
    const existingUsers = await this.userRepo.findAll({ includeDeleted: true });
    if (existingUsers.length > 0) {
      throw new AppDomainError(
        ERROR_CODES.FORBIDDEN,
        'La configuración inicial ya fue completada.'
      );
    }

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();
    const currentConfig = await this.configRepo.get();

    const updatedConfig: StoreConfig = {
      ...currentConfig,
      storeName: dto.storeName.trim(),
      currency: dto.currency,
      updatedAt: now,
      syncStatus: 'pending',
    };
    const savedConfig = await this.configRepo.save(updatedConfig);

    const passwordHash = await this.cryptoService.hashSecret(dto.admin.password);
    const pinHash = dto.admin.pin ? await this.cryptoService.hashSecret(dto.admin.pin) : null;

    const adminUser: User = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      username: dto.admin.username.trim().toLowerCase(),
      fullName: dto.admin.fullName.trim(),
      role: 'admin',
      passwordHash,
      pinHash,
      pinEnabled: pinHash !== null,
      isActive: true,
      lastLoginAt: now,
    };

    const savedUser = await this.userRepo.upsert(adminUser);
    const publicUser = this.sessionService.setActiveUser(savedUser);

    return {
      user: publicUser,
      config: toPublicStoreConfig(savedConfig),
    };
  }

  async loginPassword(dto: LoginPasswordDto): Promise<{ user: PublicUser }> {
    const normalizedUsername = dto.username.trim().toLowerCase();
    const matches = await this.userRepo.query(
      (u) => u.username.toLowerCase() === normalizedUsername
    );
    const user = matches[0];

    if (!user || !user.isActive) {
      throw new AppDomainError(
        ERROR_CODES.UNAUTHORIZED,
        'Usuario o contraseña incorrectos.'
      );
    }

    const valid = await this.cryptoService.verifySecret(dto.password, user.passwordHash);
    if (!valid) {
      throw new AppDomainError(
        ERROR_CODES.UNAUTHORIZED,
        'Usuario o contraseña incorrectos.'
      );
    }

    const now = new Date().toISOString();
    const updatedUser = await this.userRepo.upsert({
      ...user,
      lastLoginAt: now,
      updatedAt: now,
    });

    return { user: this.sessionService.setActiveUser(updatedUser) };
  }

  async loginPin(dto: LoginPinDto): Promise<{ user: PublicUser }> {
    const user = await this.userRepo.findById(dto.userId);
    if (!user || !user.isActive || !user.pinEnabled || !user.pinHash) {
      throw new AppDomainError(
        ERROR_CODES.UNAUTHORIZED,
        'PIN inválido o usuario no habilitado para acceso rápido.'
      );
    }

    const valid = await this.cryptoService.verifySecret(dto.pin, user.pinHash);
    if (!valid) {
      throw new AppDomainError(ERROR_CODES.UNAUTHORIZED, 'PIN incorrecto.');
    }

    const now = new Date().toISOString();
    const updatedUser = await this.userRepo.upsert({
      ...user,
      lastLoginAt: now,
      updatedAt: now,
    });

    return { user: this.sessionService.setActiveUser(updatedUser) };
  }

  logout(): { loggedOut: true } {
    this.sessionService.clearSession();
    return { loggedOut: true };
  }
}
