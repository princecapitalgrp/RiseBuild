import type { OnboardingProfile, UserProfile } from '../../domain/types';

export type RootRoute = '/(app)/(tabs)/today' | '/(auth)' | '/onboarding';

export function resolveRootRoute({
  uid,
  userProfile,
  onboardingProfile,
}: {
  uid: string | null;
  userProfile: UserProfile | null;
  onboardingProfile: OnboardingProfile | null;
}): RootRoute {
  if (userProfile?.onboardingCompleted === true && onboardingProfile) {
    return uid ? '/(app)/(tabs)/today' : '/(auth)';
  }

  return '/onboarding';
}
