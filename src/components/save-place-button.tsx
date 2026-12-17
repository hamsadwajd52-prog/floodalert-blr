import { Alert, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useSavedPlaces, type SaveInput } from '@/state/saved-places-context';

/** "Save" / "Saved ✓" toggle for a spot or searched place. */
export function SavePlaceButton({ target }: { target: SaveInput }) {
  const { findSaved, save, remove, alerts } = useSavedPlaces();
  const saved = findSaved(target);

  async function onPress() {
    if (saved) {
      Alert.alert('Remove saved place?', `Stop watching “${saved.name}”?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => remove(saved.id) },
      ]);
      return;
    }
    const error = await save(target);
    if (error) {
      Alert.alert('Not saved', error);
    } else if (alerts === 'off') {
      Alert.alert('Saved', `Turn on alerts in the Alerts tab to be notified when “${target.name}” reaches High risk.`);
    }
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={saved ? `Saved. Tap to stop watching ${saved.name}` : `Save ${target.name} for alerts`}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.6 }]}>
      <ThemedText type="smallBold">{saved ? 'Saved ✓' : 'Save'}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
});
