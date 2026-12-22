// Client-side storage helper for the investor's temporary ZK witness/session.
//
// The witness (`secret` and `kycSession`) is only needed between credential
// issuance and on-chain `verify_and_register` confirmation (for example if an
// external wallet takes a moment to sign). Once on-chain registration succeeds,
// it must be cleared from `localStorage` so sensitive witness material does not
// linger in the browser (EDPB Guidelines 02/2025 para. 53).

import type { Credential } from "./zk";

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const credentialStorageKey = (publicKey: string) => `dvdnd.credential.${publicKey}`;

export function readStoredCredential(storage: KeyValueStorage | null | undefined, publicKey: string): Credential | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(credentialStorageKey(publicKey));
    return raw ? (JSON.parse(raw) as Credential) : null;
  } catch {
    return null;
  }
}

export function writeStoredCredential(
  storage: KeyValueStorage | null | undefined,
  publicKey: string,
  cred: Credential,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(credentialStorageKey(publicKey), JSON.stringify(cred));
    return true;
  } catch {
    return false;
  }
}

/** Removes the investor's locally stored witness/session immediately after registration or on manual clear. */
export function clearStoredCredential(storage: KeyValueStorage | null | undefined, publicKey: string): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(credentialStorageKey(publicKey));
    return true;
  } catch {
    return false;
  }
}
