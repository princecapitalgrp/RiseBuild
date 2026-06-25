import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthGateScreen } from '@/screens/onboarding/AuthGateScreen';
import { profileRepository } from '@/repositories/ProfileRepository';
import { PaletteC } from '@/design/tokens';

export default function AuthIndex() {
  const router = useRouter();
  const [authError, setAuthError] = useState<string | undefined>();
  const onboardingProfile = profileRepository.getOnboardingProfile();

  if (!onboardingProfile) {
    return (
      <View style={styles.container}>
        <Text style={styles.label}>Onboarding profile missing</Text>
      </View>
    );
  }

  return (
    <AuthGateScreen
      context={onboardingProfile}
      authError={authError}
      onAuthComplete={() => router.replace('/(app)/(tabs)/today' as never)}
      onAuthFailed={setAuthError}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: PaletteC.deepCharcoal,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  label: {
    color: PaletteC.softCream,
    fontSize: 16,
    textAlign: 'center',
  },
});
