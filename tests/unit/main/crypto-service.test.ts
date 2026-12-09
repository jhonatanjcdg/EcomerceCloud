import { describe, expect, it } from 'vitest';
import { CryptoService } from '@main/services/crypto.service';

describe('CryptoService', () => {
  const crypto = new CryptoService();

  it('hashes and verifies passwords and PINs with unique salts', async () => {
    const hash1 = await crypto.hashSecret('claveSegura123');
    const hash2 = await crypto.hashSecret('claveSegura123');

    expect(hash1).toMatch(/^scrypt:[a-f0-9]+:[a-f0-9]+$/);
    expect(hash1).not.toBe(hash2);
    expect(await crypto.verifySecret('claveSegura123', hash1)).toBe(true);
    expect(await crypto.verifySecret('otraClave', hash1)).toBe(false);

    const pinHash = await crypto.hashSecret('4829');
    expect(await crypto.verifySecret('4829', pinHash)).toBe(true);
    expect(await crypto.verifySecret('0000', pinHash)).toBe(false);
  });

  it('rejects malformed stored hashes safely', async () => {
    expect(await crypto.verifySecret('1234', 'invalid-hash')).toBe(false);
    expect(await crypto.verifySecret('1234', 'scrypt:onlytwo')).toBe(false);
  });
});
