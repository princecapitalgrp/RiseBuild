import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { AuthGateScreen } from '@/screens/onboarding/AuthGateScreen';
import { profileRepository } from '@/repositories/ProfileRepository';
import { resolveAuthRoute } from '@/navigation/authRouting';

export default function AuthIndex() {
  const router = useRouter();
  const [authError, setAuthError] = useState<string | undefined>();
  const onboardingProfile = profileRepository.getOnboardingProfile();
  const route = resolveAuthRoute(onboardingProfile);

  useEffect(() => {
    if (route === '/onboarding') {
      router.replace('/onboarding' as never);
    }
  }, [route, router]);

  if (route === '/onboarding' || !onboardingProfile) return null;

  return (
    <AuthGateScreen
      context={onboardingProfile}
      authError={authError}
      onAuthComplete={() => router.replace('/(app)/(tabs)/today' as never)}
      onAuthFailed={setAuthError}
    />
  );
}
