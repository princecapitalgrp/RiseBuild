const { getNotificationTapRoute } = require('./NotificationTapRouter');

function notificationResponse(data, identifier = 'solis.morning.day2') {
  return {
    notification: {
      date: new Date('2026-06-23T06:55:00.000Z').getTime(),
      request: {
        identifier,
        content: { data },
      },
    },
  };
}

describe('NotificationTapRouter', () => {
  it('routes morning wake notification taps to check-in before today has a check-in', () => {
    expect(getNotificationTapRoute(notificationResponse({ type: 'morning_wake' }), false)).toBe('/(app)/checkin');
  });

  it('routes morning wake notification taps to today after today has a check-in', () => {
    expect(getNotificationTapRoute(notificationResponse({ type: 'morning_wake' }), true)).toBe('/(app)/(tabs)/today');
  });

  it('routes legacy scheduled morning identifiers even when old payloads have no data', () => {
    expect(getNotificationTapRoute(notificationResponse({}, 'solis.morning.day2'), false)).toBe('/(app)/checkin');
    expect(getNotificationTapRoute(notificationResponse({}, 'solis.morning.wake'), true)).toBe('/(app)/(tabs)/today');
  });

  it('ignores unrelated notification responses', () => {
    expect(getNotificationTapRoute(notificationResponse({ type: 'adaptive_reset' }, 'solis.adaptive.reset'), false)).toBeNull();
  });
});
