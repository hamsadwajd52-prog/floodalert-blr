import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { FloodMapProps } from './flood-map';

/** The native map (MapLibre) has no web build; point web visitors at the list instead. */
export function FloodMap(_props: FloodMapProps) {
  return (
    <View style={styles.container}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
        The map runs on Android and iOS. On the web, open the Alerts tab to see every spot.
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.five,
  },
  text: {
    textAlign: 'center',
  },
});
