import { Alert, Pressable, Share, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type Props = {
  /** Builds the text at tap time so it reflects the latest data. */
  message: () => string;
  label?: string;
};

/** Opens the phone's share sheet (WhatsApp, SMS, email...) with a plain-text message. */
export function ShareButton({ message, label = 'Share' }: Props) {
  async function share() {
    try {
      await Share.share({ message: message() });
    } catch {
      Alert.alert('Could not share', 'Please try again.');
    }
  }

  return (
    <Pressable
      onPress={share}
      accessibilityRole="button"
      accessibilityLabel="Share this information"
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.6 }]}>
      <ThemedText type="smallBold">{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
});
