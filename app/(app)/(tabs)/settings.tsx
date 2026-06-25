import { useRouter } from 'expo-router';
import { SettingsScreen } from '@/screens/settings/SettingsScreen';
import { useAuth } from '@/context/AuthContext';

export default function SettingsTab() {
  const router = useRouter();
  const { signOut } = useAuth();

  return (
    <SettingsScreen
      onSignOut={async () => {
        await signOut();
        router.replace('/(auth)' as never);
      }}
      onDeleteAccount={async () => {
        await signOut();
        router.replace('/onboarding' as never);
      }}
      onFeedback={() => router.push('/(app)/feedback' as never)}
    />
  );
}
