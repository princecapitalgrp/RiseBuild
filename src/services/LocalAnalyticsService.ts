import { profileRepository } from '../repositories/ProfileRepository';
import { encryptedStorage } from '../storage/mmkv';
import { LOCAL_ANALYTICS_EVENTS } from '../storage/keys';

type LocalAnalyticsEventName =
  | 'auth_completed'
  | 'checkin_completed'
  | 'plan_generated'
  | 'session_completed'
  | 'reflection_saved'
  | 'feedback_saved';

type LocalAnalyticsEvent = {
  name: LocalAnalyticsEventName;
  createdAt: string;
  properties?: Record<string, string | number | boolean | null>;
};

class LocalAnalyticsService {
  record(
    name: LocalAnalyticsEventName,
    properties?: LocalAnalyticsEvent['properties'],
  ): void {
    const profile = profileRepository.getOnboardingProfile();
    if (!profile?.consentTimestamp) return;

    const current = this.list();
    const next = current.concat({
      name,
      properties,
      createdAt: new Date().toISOString(),
    }).slice(-250);

    encryptedStorage.set(LOCAL_ANALYTICS_EVENTS, JSON.stringify(next));
  }

  list(): LocalAnalyticsEvent[] {
    const raw = encryptedStorage.getString(LOCAL_ANALYTICS_EVENTS);
    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}

export const localAnalyticsService = new LocalAnalyticsService();
