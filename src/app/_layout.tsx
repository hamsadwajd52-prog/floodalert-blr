import { DarkTheme, DefaultTheme, router, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { subscribeToAlertTaps } from '@/lib/flood-watch';
import { FloodProvider } from '@/state/flood-context';
import { SavedPlacesProvider } from '@/state/saved-places-context';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();

  // Tapping a flood alert opens the Alerts tab.
  useEffect(() => subscribeToAlertTaps((path) => path === '/alerts' && router.navigate('/alerts')), []);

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
