import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;

export class CryptoService {
  async hashSecret(plain: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derived = (await scryptAsync(plain, salt, KEY_LENGTH)) as Buffer;
    return `scrypt:${salt}:${derived.toString('hex')}`;
  }

  async verifySecret(plain: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false;
    }
    const salt = parts[1];
    const hashHex = parts[2];
    if (!salt || !hashHex) {
      return false;
    }

    const expected = Buffer.from(hashHex, 'hex');
    const derived = (await scryptAsync(plain, salt, expected.length)) as Buffer;
    if (derived.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(derived, expected);
  }

  async encryptApiKey(plainKey: string): Promise<string> {
    try {
      const { safeStorage } = await import('electron');
      if (safeStorage.isEncryptionAvailable()) {
        const encrypted = safeStorage.encryptString(plainKey);
        return `safe:${encrypted.toString('base64')}`;
      }
    } catch {
      // Fallback when running outside Electron GUI (e.g. unit tests)
    }
    return `plain:${Buffer.from(plainKey, 'utf8').toString('base64')}`;
  }

  async decryptApiKey(storedValue: string): Promise<string> {
    if (storedValue.startsWith('safe:')) {
      const payload = storedValue.slice('safe:'.length);
      const { safeStorage } = await import('electron');
      return safeStorage.decryptString(Buffer.from(payload, 'base64'));
    }
    if (storedValue.startsWith('plain:')) {
      const payload = storedValue.slice('plain:'.length);
      return Buffer.from(payload, 'base64').toString('utf8');
    }
    return storedValue;
  }
}
