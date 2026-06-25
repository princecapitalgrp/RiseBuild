import '../global.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { LogBox } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Colors } from '@/design/tokens';
import { AuthProvider } from '@/context/AuthContext';
import { initializeStorage } from '@/storage/mmkv';
import { StorageBootProvider, type StorageBootState } from '@/context/StorageBootContext';
import { notificationService } from '@/services/NotificationService';
import {
  getNotificationResponseKey,
  getNotificationTapRoute,
} from '@/services/NotificationTapRouter';
import { profileRepository } from '@/repositories/ProfileRepository';
import { checkInRepository } from '@/repositories/CheckInRepository';

SplashScreen.preventAutoHideAsync();

if (__DEV__) {
  LogBox.ignoreAllLogs(true);
}

export default function RootLayout() {
  // Expo Router requires the root layout to mount its navigator immediately.
  // The index route waits for this boot state before reading MMKV or redirecting.
  const [boot, setBoot] = useState<StorageBootState>({ status: 'pending' });
  const router = useRouter();
  const handledNotificationResponses = useRef<Set<string>>(new Set());

  const routeNotificationResponse = useCallback((response: Notifications.NotificationResponse | null | undefined) => {
    if (!response) return;

    const route = getNotificationTapRoute(response, checkInRepository.hasCheckedInToday());
    if (!route) return;

    const responseKey = getNotificationResponseKey(response);
    if (handledNotificationResponses.current.has(responseKey)) return;
    handledNotificationResponses.current.add(responseKey);

    notificationService.recordNotificationTap(response);
    void Notifications.clearLastNotificationResponseAsync?.();

    setTimeout(() => {
      router.replace(route as never);
    }, 0);
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    initializeStorage()
      .then(async () => {
        notificationService.configureNotificationHandler();

        const userProfile = profileRepository.getUserProfile();
        const onboardingProfile = profileRepository.getOnboardingProfile();
        if (userProfile && onboardingProfile) {
          try {
            await notificationService.reconcile(userProfile, onboardingProfile);
          } catch (err) {
            if (__DEV__) {
              console.warn('[Rise] Notification reconciliation failed on boot:', err);
            }
          }
        }

        if (!cancelled) setBoot({ status: 'ready' });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setBoot({
            status: 'error',
            message:
              err instanceof Error ? err.message : 'Secure storage failed to initialise.',
          });
        }
      })
      .finally(() => {
        // Hide the splash only once storage state is known — avoids a flash of
        // the navigator before MMKV is ready.
        SplashScreen.hideAsync();
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (boot.status !== 'ready') return;

    let cancelled = false;

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!cancelled) routeNotificationResponse(response);
      })
      .catch((err: unknown) => {
        if (__DEV__) {
          console.warn('[Rise] Initial notification response routing failed:', err);
        }
      });

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      routeNotificationResponse(response);
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [boot.status, routeNotificationResponse]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.background }}>
      <SafeAreaProvider>
        <StorageBootProvider value={boot}>
          <AuthProvider>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: Colors.background },
                animation: 'fade',
              }}
            />
          </AuthProvider>
        </StorageBootProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
