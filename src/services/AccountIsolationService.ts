/**
 * src/services/AccountIsolationService.ts
 *
 * Enforces per-account data isolation on a shared device.
 *
 * Personal data is stored under the active Firebase uid namespace. This service is
 * the explicit cleanup boundary for sign-out/account deletion. It never clears the
 * whole MMKV database; device-level keys and other namespaces stay untouched.
 *
 * Privacy: this is isolation between accounts on one device. Data never leaves the
 * device; this only governs which on-device data a given authenticated user may see.
 */

import {
  clearAccountNamespace,
  getActiveAccountUid,
  setActiveAccountUid,
} from '../storage/mmkv';
import { notificationService } from './NotificationService';

class AccountIsolationService {
  storedUid(): string | null {
    return getActiveAccountUid();
  }

  /**
   * Wipes only one account namespace. Used on sign-out/account deletion.
   */
  clearLocalUserData(uid = getActiveAccountUid()): void {
    if (!uid) return;
    try {
      clearAccountNamespace(uid);
    } catch (err) {
      if (__DEV__) {
        console.warn('[Rise] AccountIsolation: namespace clear failed:', err);
      }
    }
    void notificationService.cancelAll().catch(() => {});
  }

  /**
   * Sets the active namespace for compatibility with existing call sites.
   */
  enforceForUid(nextUid: string | null): boolean {
    setActiveAccountUid(nextUid);
    return false;
  }
}

export const accountIsolationService = new AccountIsolationService();
