export type NotificationTapRoute = '/(app)/checkin' | '/(app)/(tabs)/today';

interface NotificationTapResponse {
  notification?: {
    date?: number | string | Date;
    request?: {
      identifier?: string;
      content?: {
        data?: Record<string, unknown>;
      };
    };
  };
}

const MORNING_NOTIFICATION_TYPE = 'morning_wake';
const MORNING_NOTIFICATION_IDS = new Set([
  'solis.morning.wake',
  'solis.morning.day2',
]);

export function getNotificationTapRoute(
  response: NotificationTapResponse,
  hasCheckedInToday: boolean,
): NotificationTapRoute | null {
  if (!isMorningWakeNotification(response)) return null;
  return hasCheckedInToday ? '/(app)/(tabs)/today' : '/(app)/checkin';
}

export function getNotificationResponseKey(response: NotificationTapResponse): string {
  const identifier = response.notification?.request?.identifier ?? 'unknown';
  const date = response.notification?.date;
  const dateKey = date instanceof Date ? date.toISOString() : String(date ?? 'no-date');
  return `${identifier}:${dateKey}`;
}

function isMorningWakeNotification(response: NotificationTapResponse): boolean {
  const request = response.notification?.request;
  const type = request?.content?.data?.type;

  if (type === MORNING_NOTIFICATION_TYPE) return true;
  return Boolean(request?.identifier && MORNING_NOTIFICATION_IDS.has(request.identifier));
}
