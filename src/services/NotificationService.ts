/**
 * src/services/NotificationService.ts
 *
 * Morning wake and adaptive reset notifications via Expo Notifications.
 *
 * MANUAL INSTALL REQUIRED before this service is functional:
 *   npx expo install expo-notifications
 *   Then add to app.json plugins:
 *   { "plugins": ["expo-notifications"] }
 *
 * Until the package is installed, all methods return safe defaults and
 * log warnings in __DEV__. The runtime check (_getNotifications) prevents crashes.
 *
 * Privacy:
 *   - Morning notification body is intentionally empty — no personal content
 *     visible on lock screen. Only the title "Your morning is ready." is shown.
 *     This is a deliberate privacy choice: the lock screen is a shared surface.
 *   - intentionText passed to scheduleAdaptiveReset is NEVER used in notification
 *     content. It is accepted only to maintain API symmetry; it is discarded.
 *
 * Notification identifiers:
 *   'solis.morning.wake'   — daily repeating, cancelled and rescheduled on wake time change
 *   'solis.morning.day2'   — one-time day-2 open-loop reminder
 *   'solis.adaptive.reset' — one-time, cancelled by cancelAdaptiveReset()
 */

import { encryptedStorage } from '../storage/mmkv';
import { NOTIFICATION_ATTRIBUTION, NOTIFICATION_PERMISSION } from '../storage/keys';
import { sessionRepository } from '../repositories/SessionRepository';
import { executionRepository } from '../repositories/ExecutionRepository';
import type { OnboardingProfile, UserProfile } from '../../domain/types';

// ─── Minimal types mirroring expo-notifications API ───────────────────────────
// Allows TypeScript to compile cleanly before the package is installed.
// Remove these and import from 'expo-notifications' once installed.

interface NotificationPermissionResponse {
  granted: boolean;
}

interface ScheduledNotificationTrigger {
  hour?: number;
  minute?: number;
  repeats?: boolean;
  seconds?: number;
  type?: string;
}

type NotificationTriggerInput = ScheduledNotificationTrigger | Date | null;

interface NotificationAttributionRecord {
  notificationId: string;
  firedAt: string;
  tappedAt: string;
}

interface ScheduledNotificationAttribution {
  notificationId: string;
  scheduledAt: string;
  expectedFireAt: string;
}

interface NotificationAttributionLog {
  scheduled: ScheduledNotificationAttribution[];
  taps: NotificationAttributionRecord[];
}

interface NotificationResponse {
  notification: {
    date?: number | string | Date;
    request?: {
      identifier?: string;
      content?: {
        data?: Record<string, unknown>;
      };
    };
  };
}

// ─── Runtime package loader ───────────────────────────────────────────────────

function _getNotifications(): {
  requestPermissionsAsync: () => Promise<NotificationPermissionResponse>;
  scheduleNotificationAsync: (opts: {
    identifier?: string;
    content: { title: string; body: string; sound?: boolean; data?: Record<string, unknown> };
    trigger: NotificationTriggerInput;
  }) => Promise<string>;
  cancelScheduledNotificationAsync: (id: string) => Promise<void>;
  cancelAllScheduledNotificationsAsync: () => Promise<void>;
  getAllScheduledNotificationsAsync?: () => Promise<Array<{
    identifier: string;
    content: unknown;
    trigger: unknown;
  }>>;
  AndroidImportance?: Record<string, number>;
  setNotificationChannelAsync?: (id: string, opts: unknown) => Promise<void>;
  setNotificationHandler?: (handler: {
    handleNotification: () => Promise<{
      shouldShowAlert: boolean;
      shouldPlaySound: boolean;
      shouldSetBadge: boolean;
    }>;
  }) => void;
} | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-notifications');
  } catch {
    return null;
  }
}

// ─── Service ──────────────────────────────────────────────────────────────────

class NotificationService {
  /**
   * Ensures notifications are still shown if they fire while the app is foregrounded.
   * Safe to call on every app boot.
   */
  configureNotificationHandler(): void {
    const Notifications = _getNotifications();
    if (!Notifications) return;

    Notifications.setNotificationHandler?.({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  }

  /**
   * Request notification permissions from the OS.
   * Stores the granted/denied state in MMKV (NOTIFICATION_PERMISSION key).
   * Returns true if granted.
   */
  async requestPermissions(): Promise<boolean> {
    const Notifications = _getNotifications();
    if (!Notifications) {
      if (__DEV__) console.warn('[Rise] NotificationService: expo-notifications not installed');
      return false;
    }

    try {
      const { granted } = await Notifications.requestPermissionsAsync();
      encryptedStorage.set(NOTIFICATION_PERMISSION, granted);
      return granted;
    } catch (err) {
      if (__DEV__) console.warn('[Rise] NotificationService: requestPermissions failed:', err);
      return false;
    }
  }

  /**
   * Returns the stored notification permission state, or false if unknown.
   * Synchronous — safe to call in render context.
   */
  getStoredPermissionState(): boolean {
    return encryptedStorage.getBoolean(NOTIFICATION_PERMISSION) ?? false;
  }

  /**
   * Idempotent. Safe to call on every boot.
   * Verifies day-2 notification exists. Schedules it if missing.
   * Verifies daily repeating wake notification exists. Reschedules if missing.
   */
  async reconcile(profile: UserProfile, onboardingProfile: OnboardingProfile): Promise<void> {
    if (!profile.onboardingCompleted) return;
    if (!this.getStoredPermissionState()) return;
    if (!onboardingProfile.wakeTarget) return;

    const granted = await this.requestPermissions();
    if (!granted) return;

    const scheduledIds = await this.getScheduledNotificationIdsForDebug();
    const canInspectScheduledNotifications = await this._canInspectScheduledNotifications();

    if (!canInspectScheduledNotifications || !scheduledIds.includes('solis.morning.wake')) {
      await this.scheduleMorningNotification(onboardingProfile.wakeTarget);
    }

    if (!canInspectScheduledNotifications || !scheduledIds.includes('solis.morning.day2')) {
      const firstSessionDate = sessionRepository.getFirstSessionDate();
      if (!firstSessionDate) return;

      const firstSessionTimestamp = new Date(`${firstSessionDate}T00:00:00`).getTime();
      await this.scheduleDay2Notification(firstSessionTimestamp, onboardingProfile.wakeTarget);
    }

    if (__DEV__) {
      const ids = await this.getScheduledNotificationIdsForDebug();
      console.log('[Rise] Notification reconciliation scheduled ids:', ids);
    }
  }

  /**
   * Schedules a daily repeating morning wake notification.
   * Cancels any previously scheduled morning notification before scheduling the new one.
   *
   * Title: "Your morning is ready."
   * Body: "" (empty — no personal content visible on lock screen)
   *
   * @param wakeTarget — HH:MM string from OnboardingProfile.wakeTarget
   */
  async scheduleMorningNotification(wakeTarget: string): Promise<boolean> {
    const Notifications = _getNotifications();
    if (!Notifications) return false;

    const parsed = this._parseWakeTarget(wakeTarget);
    if (!parsed) return false;

    // Cancel existing morning notification before rescheduling
    await this._cancelIdentifier('solis.morning.wake');

    try {
      await Notifications.scheduleNotificationAsync({
        identifier: 'solis.morning.wake',
        content: {
          title: 'Your morning is ready.',
          body:  '',  // intentionally empty — no content on lock screen
          sound: false,
          data: { type: 'morning_wake' },
        },
        trigger: {
          hour: parsed.hour,
          minute: parsed.minute,
          repeats: true,
        },
      });
      this._recordScheduledNotification('solis.morning.wake', this._nextWakeFireAt(parsed.hour, parsed.minute));
      encryptedStorage.set(NOTIFICATION_PERMISSION, true);
      return true;
    } catch (err) {
      if (__DEV__) console.warn('[Rise] NotificationService: scheduleMorningNotification failed:', err);
      return false;
    }
  }

  /**
   * Schedules a one-time notification for firstSessionDate + 1 at wakeTarget.
   * Identifier: solis.morning.day2
   * Only scheduled if day 2 has not passed.
   */
  async scheduleDay2Notification(
    firstSessionTimestamp: number,
    wakeTarget: string,
  ): Promise<void> {
    const Notifications = _getNotifications();
    if (!Notifications) return;

    const parsed = this._parseWakeTarget(wakeTarget);
    if (!parsed) return;

    const day2 = new Date(firstSessionTimestamp);
    day2.setDate(day2.getDate() + 1);
    day2.setHours(parsed.hour, parsed.minute, 0, 0);

    if (day2.getTime() <= Date.now()) return;

    await this._cancelIdentifier('solis.morning.day2');

    try {
      await Notifications.scheduleNotificationAsync({
        identifier: 'solis.morning.day2',
        content: {
          title: 'Your first protocol is waiting.',
          body: '',
          sound: false,
          data: { type: 'morning_wake' },
        },
        trigger: day2,
      });
      this._recordScheduledNotification('solis.morning.day2', day2.toISOString());
    } catch (err) {
      if (__DEV__) console.warn('[Rise] NotificationService: scheduleDay2Notification failed:', err);
    }
  }

  /**
   * Schedules a one-time adaptive reset notification.
   *
   * Title: "Life happened."
   * Body: "We've adjusted. Start with 5 minutes of ease."
   *
   * intentionText is accepted for API symmetry but is NEVER used in notification content.
   *
   * @param minutesFromNow — delay before notification fires
   * @param intentionText  — discarded; never referenced in notification body
   */
  async scheduleAdaptiveReset(minutesFromNow: number, intentionText: string | null): Promise<void> {
    void intentionText; // explicitly discarded — never used in notification content

    const Notifications = _getNotifications();
    if (!Notifications) return;

    try {
      await Notifications.scheduleNotificationAsync({
        identifier: 'solis.adaptive.reset',
        content: {
          title: 'Life happened.',
          body:  "We've adjusted. Start with 5 minutes of ease.",
          sound: false,
        },
        trigger: {
          seconds: minutesFromNow * 60,
          type: 'timeInterval',
        },
      });
      this._recordScheduledNotification(
        'solis.adaptive.reset',
        new Date(Date.now() + minutesFromNow * 60 * 1000).toISOString(),
      );
    } catch (err) {
      if (__DEV__) console.warn('[Rise] NotificationService: scheduleAdaptiveReset failed:', err);
    }
  }

  /**
   * Cancels the adaptive reset notification if scheduled.
   */
  async cancelAdaptiveReset(): Promise<void> {
    await this._cancelIdentifier('solis.adaptive.reset');
  }

  /**
   * Cancels all scheduled notifications.
   * Called by ErasureService on account deletion.
   */
  async cancelAll(): Promise<void> {
    const Notifications = _getNotifications();
    if (!Notifications) {
      encryptedStorage.set(NOTIFICATION_PERMISSION, false);
      return;
    }

    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      encryptedStorage.set(NOTIFICATION_PERMISSION, false);
    } catch (err) {
      if (__DEV__) console.warn('[Rise] NotificationService: cancelAll failed:', err);
    }
  }

  async getScheduledNotificationIdsForDebug(): Promise<string[]> {
    const Notifications = _getNotifications();
    if (!Notifications?.getAllScheduledNotificationsAsync) return [];

    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      return scheduled.map(item => item.identifier);
    } catch (err) {
      if (__DEV__) console.warn('[Rise] NotificationService: get scheduled notifications failed:', err);
      return [];
    }
  }

  wasSessionPromptedByNotification(date: string): boolean {
    const execution = executionRepository.getExecution(date);
    const sessionStartedAt = execution?.events.find(event => event.eventType === 'session_started')?.timestamp;
    if (!sessionStartedAt) return false;

    const sessionStartMs = new Date(sessionStartedAt).getTime();
    if (Number.isNaN(sessionStartMs)) return false;

    const promptWindowMs = 2 * 60 * 60 * 1000;
    return this._readAttributionLog().taps.some((tap) => {
      const tappedAtMs = new Date(tap.tappedAt).getTime();
      if (Number.isNaN(tappedAtMs)) return false;
      const delta = sessionStartMs - tappedAtMs;
      return delta >= 0 && delta <= promptWindowMs;
    });
  }

  recordNotificationTap(response: NotificationResponse): void {
    this._recordNotificationTap(response);
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private async _cancelIdentifier(id: string): Promise<void> {
    const Notifications = _getNotifications();
    if (!Notifications) return;

    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // Safe to ignore — notification may not have been scheduled
    }
  }

  private _recordScheduledNotification(notificationId: string, expectedFireAt: string): void {
    const log = this._readAttributionLog();
    log.scheduled = [
      ...log.scheduled,
      {
        notificationId,
        scheduledAt: new Date().toISOString(),
        expectedFireAt,
      },
    ].slice(-100);
    this._writeAttributionLog(log);
  }

  private _recordNotificationTap(response: NotificationResponse): void {
    const notificationId = response.notification.request?.identifier;
    if (!notificationId) return;

    const log = this._readAttributionLog();
    const fallbackFireAt = [...log.scheduled]
      .reverse()
      .find(item => item.notificationId === notificationId)?.expectedFireAt;

    log.taps = [
      ...log.taps,
      {
        notificationId,
        firedAt: this._notificationDateToIso(response.notification.date) ?? fallbackFireAt ?? new Date().toISOString(),
        tappedAt: new Date().toISOString(),
      },
    ].slice(-100);

    this._writeAttributionLog(log);
  }

  private _readAttributionLog(): NotificationAttributionLog {
    const raw = encryptedStorage.getString(NOTIFICATION_ATTRIBUTION);
    if (raw === undefined) return { scheduled: [], taps: [] };

    try {
      const parsed = JSON.parse(raw) as Partial<NotificationAttributionLog>;
      return {
        scheduled: Array.isArray(parsed.scheduled) ? parsed.scheduled : [],
        taps: Array.isArray(parsed.taps) ? parsed.taps : [],
      };
    } catch {
      if (__DEV__) {
        console.warn(`[Rise] NotificationService: failed to JSON.parse key "${NOTIFICATION_ATTRIBUTION}"`);
      }
      return { scheduled: [], taps: [] };
    }
  }

  private _writeAttributionLog(log: NotificationAttributionLog): void {
    encryptedStorage.set(NOTIFICATION_ATTRIBUTION, JSON.stringify(log));
  }

  private _notificationDateToIso(value: NotificationResponse['notification']['date']): string | null {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'number') return new Date(value).toISOString();
    if (typeof value === 'string') {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }
    return null;
  }

  private _nextWakeFireAt(hour: number, minute: number): string {
    const next = new Date();
    next.setHours(hour, minute, 0, 0);
    if (next.getTime() <= Date.now()) {
      next.setDate(next.getDate() + 1);
    }
    return next.toISOString();
  }

  private _parseWakeTarget(wakeTarget: string): { hour: number; minute: number } | null {
    const [hourStr, minuteStr] = wakeTarget.split(':');
    const hour   = parseInt(hourStr,   10);
    const minute = parseInt(minuteStr, 10);

    if (
      Number.isNaN(hour) ||
      Number.isNaN(minute) ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59
    ) {
      if (__DEV__) console.warn('[Rise] NotificationService: invalid wakeTarget format:', wakeTarget);
      return null;
    }

    return { hour, minute };
  }

  private async _canInspectScheduledNotifications(): Promise<boolean> {
    const Notifications = _getNotifications();
    return Boolean(Notifications?.getAllScheduledNotificationsAsync);
  }
}

// ─── Singleton export ─────────────────────────────────────────────────────────

export const notificationService = new NotificationService();
