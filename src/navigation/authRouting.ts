import type { OnboardingProfile } from '../../domain/types';

export type AuthRoute = 'auth_gate' | '/onboarding';

export function resolveAuthRoute(
  onboardingProfile: OnboardingProfile | Pick<OnboardingProfile, 'uid'> | null,
): AuthRoute {
  return onboardingProfile ? 'auth_gate' : '/onboarding';
}
