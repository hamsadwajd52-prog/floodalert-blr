import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { FloodProvider } from '@/state/flood-context';
import { SavedPlacesProvider } from '@/state/saved-places-context';

SplashScreen.preventAutoHideAsync();

/** Tapping a flood alert opens the screen named in its data (the Alerts tab). */
function useNotificationNavigation() {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    function open(notification: Notifications.Notification) {
      const url = notification.request.content.data?.url;
      if (url === '/alerts') {
        router.navigate('/alerts');
        Notifications.clearLastNotificationResponse();
      }
    }

    const last = Notifications.getLastNotificationResponse();
    if (last?.notification) open(last.notification);
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => open(response.notification));
    return () => subscription.remove();
  }, []);
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  useNotificationNavigation();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <FloodProvider>
        <SavedPlacesProvider>
          <AnimatedSplashOverlay />
          <AppTabs />
        </SavedPlacesProvider>
      </FloodProvider>
    </ThemeProvider>
  );
}
