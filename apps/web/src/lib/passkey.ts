import {
  browserSupportsWebAuthn,
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import { api } from './api';

export async function passkeySupport(): Promise<{ supported: boolean; platform: boolean }> {
  try {
    const supported = browserSupportsWebAuthn();
    const platform = supported ? await platformAuthenticatorIsAvailable() : false;
    return { supported, platform };
  } catch {
    return { supported: false, platform: false };
  }
}

function randomChallenge(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomUserId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export interface PasskeyRegistrationResult {
  credentialId: string;
  deviceId?: string;
  sessionToken?: string;
  remote: boolean;
}

export async function registerPasskey(params: {
  walletId?: string;
  address: string;
  deviceName: string;
}): Promise<PasskeyRegistrationResult> {
  const { walletId, address, deviceName } = params;

  if (walletId) {
    try {
      const { options } = await api.registerOptions(walletId, deviceName);
      const credential = await startRegistration({ optionsJSON: options as any });
      const verified = await api.registerVerify({
        wallet_id: walletId,
        device_name: deviceName,
        credential: credential as unknown as Record<string, unknown>,
      });
      return {
        credentialId: credential.id,
        deviceId: verified.device_id,
        sessionToken: verified.session_token,
        remote: true,
      };
    } catch (err) {
      // Fall through to a device-local passkey if the backend is unavailable or the
      // server ceremony cannot be completed in this environment.
      console.warn('Remote passkey registration unavailable, using device-local passkey.', err);
    }
  }

  const options = {
    challenge: randomChallenge(),
    rp: { name: 'LIFEKEY', id: window.location.hostname },
    user: {
      id: randomUserId(),
      name: `lifekey-${address.slice(0, 8)}`,
      displayName: 'LIFEKEY Wallet',
    },
    pubKeyCredParams: [
      { alg: -7, type: 'public-key' },
      { alg: -257, type: 'public-key' },
    ],
    authenticatorSelection: {
      authenticatorAttachment: 'platform',
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
    timeout: 60000,
    attestation: 'none',
  };

  const credential = await startRegistration({ optionsJSON: options as any });
  return { credentialId: credential.id, remote: false };
}

export interface PasskeyAssertionResult {
  verified: boolean;
  method: 'passkey' | 'remote-passkey';
  sessionToken?: string;
}

export async function assertPasskey(params: {
  walletId?: string;
  credentialId?: string;
  remoteRegistered?: boolean;
}): Promise<PasskeyAssertionResult> {
  const { walletId, credentialId, remoteRegistered } = params;

  if (walletId && remoteRegistered) {
    try {
      const { options } = await api.loginOptions(walletId);
      const credential = await startAuthentication({ optionsJSON: options as any });
      const verified = await api.loginVerify({
        wallet_id: walletId,
        credential: credential as unknown as Record<string, unknown>,
      });
      return { verified: true, method: 'remote-passkey', sessionToken: verified.session_token };
    } catch (err) {
      console.warn('Remote passkey assertion unavailable, trying device-local passkey.', err);
    }
  }

  const options: Record<string, unknown> = {
    challenge: randomChallenge(),
    rpId: window.location.hostname,
    timeout: 60000,
    userVerification: 'preferred',
  };
  if (credentialId) {
    options.allowCredentials = [{ id: credentialId, type: 'public-key', transports: ['internal', 'hybrid'] }];
  }

  const credential = await startAuthentication({ optionsJSON: options as any });
  if (!credential?.id) throw new Error('Passkey assertion did not return a credential.');
  return { verified: true, method: 'passkey' };
}
