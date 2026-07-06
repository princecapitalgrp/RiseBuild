import { Stack } from 'expo-router';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { PaletteB } from '@/design/tokens';
import { useAuth } from '@/context/AuthContext';
import { useStorageBoot } from '@/context/StorageBootContext';

export default function AppLayout() {
  const router = useRouter();
  const boot = useStorageBoot();
  const { uid, isLoading } = useAuth();

  useEffect(() => {
    if (boot.status === 'ready' && !isLoading && !uid) {
      router.replace('/onboarding' as never);
    }
  }, [boot.status, isLoading, router, uid]);

  if (boot.status !== 'ready' || isLoading || !uid) return null;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: PaletteB.warmCream },
        animation: 'slide_from_right',
      }}
    />
  );
}
