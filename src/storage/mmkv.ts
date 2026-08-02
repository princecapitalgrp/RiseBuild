/**
 * src/storage/mmkv.ts
 *
 * Encrypted MMKV singleton. The only file in the codebase that instantiates MMKV.
 *
 * KEY MANAGEMENT:
 *   First launch  → generate random MMKV key → store in iOS Keychain
 *   Every launch  → retrieve key from Keychain → open MMKV with that key
 *   Key failure   → throw StorageInitError (never fall back to unencrypted)
 *   MMKV mismatch → rotate to a fresh encrypted local store
 *
 * USAGE:
 *   Call `initializeStorage()` once in app/_layout.tsx before any renders.
 *   Await it. Then access `encryptedStorage` freely from repositories.
 *   Never import MMKV from any other file.
 *
 * PRIVACY:
 *   The encryption key is never logged, never included in error payloads,
 *   never passed to any function except the MMKV constructor.
 */

import * as SecureStore from 'expo-secure-store';
import { MMKV } from 'react-native-mmkv';
import {
  COHORT_SOURCE,
  CONSENT_TIMESTAMP,
  NOTIFICATION_ATTRIBUTION,
  NOTIFICATION_PERMISSION,
  ONBOARDING_DRAFT_SAVED_AT,
  ONBOARDING_DRAFT_SESSION,
  ONBOARDING_DRAFT_STEP_INDEX,
  ONBOARDING_DRAFT_THE_WEIGHT,
} from './keys';

// ─── Constants ───────────────────────────────────────────────────────────────

const KEYCHAIN_KEY_ID = 'solis.mmkv.encryption.key';
const KEYCHAIN_STORAGE_ID = 'solis.mmkv.storage.id';
const MMKV_INSTANCE_ID = 'solis-encrypted-storage';

// ─── Error type ──────────────────────────────────────────────────────────────

export type StorageInitErrorCode =
  | 'KEYCHAIN_READ_FAILED'
  | 'KEYCHAIN_WRITE_FAILED'
  | 'MMKV_INIT_FAILED';

export class StorageInitError extends Error {
  readonly code: StorageInitErrorCode;

  constructor(code: StorageInitErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'StorageInitError';
    // Maintain correct prototype chain in transpiled ES5
    Object.setPrototypeOf(this, StorageInitError.prototype);
  }
}

// ─── Singleton state ─────────────────────────────────────────────────────────

// Definite assignment: valid only after initializeStorage() resolves.
// Any access before that resolves is a programming error.
let rawEncryptedStorage!: MMKV;
let activeAccountUid: string | null = null;

type StorageValue = string | number | boolean | ArrayBuffer;

const GLOBAL_KEYS = new Set<string>([
  COHORT_SOURCE,
  CONSENT_TIMESTAMP,
  NOTIFICATION_ATTRIBUTION,
  NOTIFICATION_PERMISSION,
  ONBOARDING_DRAFT_SAVED_AT,
  ONBOARDING_DRAFT_SESSION,
  ONBOARDING_DRAFT_STEP_INDEX,
  ONBOARDING_DRAFT_THE_WEIGHT,
]);

function isGlobalKey(key: string): boolean {
  return GLOBAL_KEYS.has(key);
}

function namespacePrefix(uid: string): string {
  return `solis.user.${uid}.`;
}

function scopedKey(key: string): string {
  if (isGlobalKey(key)) return key;
  return `${namespacePrefix(activeAccountUid ?? '__signed_out__')}${key}`;
}

export const encryptedStorage = {
  getString(key: string): string | undefined {
    return rawEncryptedStorage.getString(scopedKey(key));
  },

  getBoolean(key: string): boolean | undefined {
    return rawEncryptedStorage.getBoolean(scopedKey(key));
  },

  getNumber(key: string): number | undefined {
    return rawEncryptedStorage.getNumber(scopedKey(key));
  },

  set(key: string, value: StorageValue): void {
    rawEncryptedStorage.set(scopedKey(key), value);
  },

  delete(key: string): void {
    rawEncryptedStorage.delete(scopedKey(key));
  },

  contains(key: string): boolean {
    return rawEncryptedStorage.contains(scopedKey(key));
  },

  getAllKeys(): string[] {
    return rawEncryptedStorage.getAllKeys();
  },

  clearAll(): void {
    rawEncryptedStorage.clearAll();
  },
};

export function setActiveAccountUid(uid: string | null): void {
  activeAccountUid = uid;
}

export function getActiveAccountUid(): string | null {
  return activeAccountUid;
}

export function clearAccountNamespace(uid: string): void {
  const prefix = namespacePrefix(uid);
  rawEncryptedStorage
    .getAllKeys()
    .filter(key => key.startsWith(prefix))
    .forEach(key => rawEncryptedStorage.delete(key));
}

/**
 * Debug-only raw read, bypassing the active-uid scoping wrapper.
 *
 * encryptedStorage.getAllKeys() returns fully-scoped keys exactly as stored
 * (e.g. "solis.user.<uid>.solis.profile.onboarding") — passing one of those
 * back into encryptedStorage.getString() would scope it a second time and
 * silently miss. This reads a raw key exactly as returned by getAllKeys(),
 * for on-device storage verification. Never call with a logical/unscoped key.
 */
export function debugGetRawValue(rawKey: string): string | undefined {
  return rawEncryptedStorage.getString(rawKey);
}

/**
 * Returns true once initializeStorage() has resolved successfully.
 * Repositories may check this during bootstrap; outside of that, rely on
 * the architectural guarantee that initializeStorage() completes before
 * any navigation renders.
 */
export function isStorageReady(): boolean {
  return rawEncryptedStorage !== undefined;
}

// ─── Key generation ──────────────────────────────────────────────────────────

/**
 * Generates a cryptographically random 16-byte ASCII key.
 *
 * Uses crypto.getRandomValues (available in Hermes / RN 0.73+).
 * The generated string is never assigned to a variable with a name
 * that could leak it into logs or error payloads.
 *
 * react-native-mmkv 3.x rejects encryption keys longer than 16 bytes in native
 * code, so this must stay at 16 single-byte characters.
 */
function generateEncryptionKey(): string {
  const bytes = new Uint8Array(16);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  // crypto.getRandomValues is available in React Native 0.73+ (Hermes)
  // and in all Expo 52 environments
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    // Fallback: should not occur in Expo 52 / RN 0.76 — included defensively
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  return Array.from(bytes)
    .map((b) => alphabet[b % alphabet.length])
    .join('');
}

/**
 * Generates a unique MMKV instance id for recovery from unreadable local data.
 *
 * This lets the app treat a key/database mismatch as "no local state" without
 * deleting files manually from the simulator/device. Existing readable installs
 * keep using MMKV_INSTANCE_ID.
 */
function generateStorageInstanceId(): string {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 4; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  const suffix = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return `${MMKV_INSTANCE_ID}.${Date.now().toString(36)}.${suffix}`;
}

async function persistStorageCredentials(key: string, storageId: string): Promise<void> {
  const options = {
    // Not migrated to a new device when restoring from backup.
    // Intentional: MMKV data is device-local; a restored MMKV without
    // the matching key would be unreadable. Users re-onboard on new devices.
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  };

  await SecureStore.setItemAsync(KEYCHAIN_KEY_ID, key, options);
  await SecureStore.setItemAsync(KEYCHAIN_STORAGE_ID, storageId, options);
}

function openEncryptedStorage(storageId: string, key: string): MMKV {
  return new MMKV({
    id: storageId,
    encryptionKey: key,
  });
}

// ─── Initializer ─────────────────────────────────────────────────────────────

/**
 * Must be called once at app bootstrap (app/_layout.tsx) and awaited
 * before any navigation or repository access.
 *
 * On first launch: generates and stores the encryption key in Keychain.
 * On subsequent launches: retrieves the key from Keychain.
 * If existing encrypted local data cannot be opened, rotates both the key and
 * instance id so the app starts with an empty encrypted local store.
 * On any unrecoverable failure: throws StorageInitError. Never opens unencrypted storage.
 */
export async function initializeStorage(): Promise<void> {
  // Idempotent: safe to call multiple times (e.g. during hot reload)
  if (isStorageReady()) return;

  // ── Step 1: retrieve existing key ────────────────────────────────────────
  let key: string | null = null;
  let storageId: string | null = null;

  try {
    key = await SecureStore.getItemAsync(KEYCHAIN_KEY_ID);
    storageId = await SecureStore.getItemAsync(KEYCHAIN_STORAGE_ID);
  } catch {
    throw new StorageInitError(
      'KEYCHAIN_READ_FAILED',
      'Failed to read the MMKV encryption key from Keychain. ' +
        'The device may not support SecureStore.'
    );
  }

  // ── Step 2: first launch — generate and persist key ───────────────────────
  if (key === null) {
    const freshKey = generateEncryptionKey();

    try {
      await persistStorageCredentials(freshKey, storageId ?? MMKV_INSTANCE_ID);
    } catch {
      throw new StorageInitError(
        'KEYCHAIN_WRITE_FAILED',
        'Failed to store the MMKV encryption key in Keychain. ' +
          'Ensure the app has Keychain entitlements.'
      );
    }

    key = freshKey;
  }

  if (storageId === null) {
    storageId = MMKV_INSTANCE_ID;

    try {
      await SecureStore.setItemAsync(KEYCHAIN_STORAGE_ID, storageId, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    } catch {
      throw new StorageInitError(
        'KEYCHAIN_WRITE_FAILED',
        'Failed to store the MMKV storage identifier in Keychain. ' +
          'Ensure the app has Keychain entitlements.'
      );
    }
  }

  // ── Step 3: open encrypted MMKV instance ──────────────────────────────────
  // key is captured in closure scope only — never exposed beyond this block
  try {
    rawEncryptedStorage = openEncryptedStorage(storageId, key);
  } catch (err) {
    console.error(
      '[Rise] STORAGE ROTATED — previous encrypted store was unreadable, all local data has been reset for this device. Original error:',
      err
    );
    if (__DEV__) {
      console.warn('[Rise] Existing encrypted local storage could not open:', err);
    }

    const recoveredKey = generateEncryptionKey();
    const recoveredStorageId = generateStorageInstanceId();

    try {
      await persistStorageCredentials(recoveredKey, recoveredStorageId);
    } catch {
      throw new StorageInitError(
        'KEYCHAIN_WRITE_FAILED',
        'Failed to reset encrypted local storage credentials after MMKV could not open.'
      );
    }

    try {
      rawEncryptedStorage = openEncryptedStorage(recoveredStorageId, recoveredKey);
      if (__DEV__) {
        console.warn('[Rise] Encrypted local storage was unreadable; started with a fresh local store.');
      }
    } catch (err) {
      if (__DEV__) {
        console.warn('[Rise] Fresh encrypted local storage could not open:', err);
      }

      throw new StorageInitError(
        'MMKV_INIT_FAILED',
        'Failed to initialise encrypted local storage after resetting unreadable local data.'
      );
    }
  }

  // key goes out of scope here — it is not stored in any module-level variable
}
