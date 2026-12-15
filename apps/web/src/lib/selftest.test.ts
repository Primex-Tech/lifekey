// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  decryptWallet,
  encryptWallet,
  generateRecoveryCode,
  normalizeRecoveryCode,
} from './backup';
import { formatAmount, shorten } from './format';
import { generateWallet, isValidAddress, isValidSecret, walletFromSecret } from './stellar';

describe('recovery code and backup encryption', () => {
  it('generates formatted recovery codes', () => {
    const code = generateRecoveryCode();
    expect(code).toMatch(/^LIFE(-[A-Z2-9]{4}){5}$/);
    expect(generateRecoveryCode()).not.toBe(code);
  });

  it('normalizes user-entered recovery codes', () => {
    expect(normalizeRecoveryCode('life-abcd-efgh')).toBe('LIFEABCDEFGH');
    expect(normalizeRecoveryCode('ABCD EFGH')).toBe('LIFEABCDEFGH');
  });

  it('encrypts and decrypts the wallet with the recovery code', async () => {
    const wallet = generateWallet();
    const code = generateRecoveryCode();
    const payload = {
      address: wallet.address,
      secret: wallet.secret,
      createdAt: new Date().toISOString(),
    };

    const blob = await encryptWallet(payload, code);
    expect(blob.kdf).toBe('PBKDF2-SHA256');
    expect(blob.ciphertext).not.toContain(wallet.secret);
    expect(blob.address).toBe(wallet.address);

    const restored = await decryptWallet(blob, code);
    expect(restored).toEqual(payload);
  });

  it('rejects the wrong recovery code', async () => {
    const wallet = generateWallet();
    const blob = await encryptWallet(
      { address: wallet.address, secret: wallet.secret, createdAt: new Date().toISOString() },
      generateRecoveryCode(),
    );
    await expect(decryptWallet(blob, generateRecoveryCode())).rejects.toThrow(/Could not decrypt/);
  });
});

describe('stellar key helpers', () => {
  it('generates and validates testnet key pairs', () => {
    const wallet = generateWallet();
    expect(wallet.address).toMatch(/^G[A-Z2-7]{55}$/);
    expect(wallet.secret).toMatch(/^S[A-Z2-7]{55}$/);
    expect(isValidAddress(wallet.address)).toBe(true);
    expect(isValidAddress('GNOTANADDRESS')).toBe(false);
    expect(isValidSecret(wallet.secret)).toBe(true);
    expect(walletFromSecret(wallet.secret).address).toBe(wallet.address);
  });
});

describe('formatting helpers', () => {
  it('shortens long values', () => {
    expect(shorten('GABCDEFGHIJKLMNOPQRSTUVWXYZ', 4, 4)).toBe('GABC…WXYZ');
    expect(shorten('short')).toBe('short');
  });

  it('formats amounts without trailing noise', () => {
    expect(formatAmount('12.5000000')).toBe('12.5');
    expect(formatAmount('0')).toBe('0');
    expect(formatAmount(undefined)).toBe('0');
  });
});
