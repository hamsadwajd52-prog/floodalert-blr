import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DEPTH_STYLE } from '@/constants/report-style';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Coordinates } from '@/lib/geo';
import { DEPTHS, MAX_NOTE_LENGTH, validateNewReport, type Depth, type Report } from '@/lib/reports';
import type { Photo } from '@/lib/report-store';
import { useFlood } from '@/state/flood-context';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Called with the saved report just before the sheet closes. */
  onSubmitted?: (report: Report) => void;
  /** Where the report is placed when the user's own location is unavailable. */
  fallback?: (Coordinates & { label: string }) | null;
};

type Where =
  | { status: 'locating' }
  | { status: 'ready'; coords: Coordinates; label: string }
  | { status: 'unavailable' };

export function ReportSheet({ visible, onClose, onSubmitted, fallback }: Props) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {/* Mounted fresh each time the sheet opens, so the form always starts empty. */}
      <ReportForm onClose={onClose} onSubmitted={onSubmitted} fallback={fallback} />
    </Modal>
  );
}

function ReportForm({ onClose, onSubmitted, fallback }: Omit<Props, 'visible'>) {
  const theme = useTheme();
  const { requestLocation, addReport, reportStoreKind } = useFlood();
  const [where, setWhere] = useState<Where>({ status: 'locating' });
  const [depth, setDepth] = useState<Depth | null>(null);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const placeAtFallback = () =>
      fallback ? setWhere({ status: 'ready', coords: fallback, label: fallback.label }) : setWhere({ status: 'unavailable' });

    requestLocation()
      .then((coords) => {
        if (cancelled) return;
        if (coords) setWhere({ status: 'ready', coords, label: 'Your current location' });
        else placeAtFallback();
      })
      .catch(() => {
        if (!cancelled) placeAtFallback();
      });

    return () => {
      cancelled = true;
    };
  }, [requestLocation, fallback]);

  async function pickPhoto(source: 'camera' | 'library') {
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Camera access needed', 'Allow camera access to take a photo, or choose one from your library.');
          return;
        }
      }
      const launch = source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      const result = await launch({ mediaTypes: ['images'], quality: 0.6, allowsEditing: false });
      if (!result.canceled) {
        const asset = result.assets[0];
        setPhoto({ uri: asset.uri, mimeType: asset.mimeType });
      }
    } catch {
      Alert.alert('Could not open photos', 'Try again, or submit the report without a photo.');
    }
  }

  async function submit() {
    if (where.status !== 'ready' || !depth) return;
    const input = { ...where.coords, depth, note };
    const problem = validateNewReport(input);
    if (problem) {
      Alert.alert('Check your report', problem);
      return;
    }
    setSubmitting(true);
    try {
      const report = await addReport(input, photo);
      onSubmitted?.(report);
      onClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      Alert.alert('Could not send report', message);
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit = where.status === 'ready' && depth !== null && !submitting;

  return (
    <ThemedView style={styles.container}>
        <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safeArea}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <View style={styles.header}>
                <ThemedText type="subtitle" style={styles.title}>
                  Report waterlogging
                </ThemedText>
                <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}>
                  <ThemedText type="smallBold">Cancel</ThemedText>
                </Pressable>
              </View>

              <ThemedView type="backgroundElement" style={styles.locationCard}>
                <ThemedText type="small" themeColor="textSecondary">
                  Location
                </ThemedText>
                {where.status === 'locating' && (
                  <View style={styles.inline}>
                    <ActivityIndicator color={theme.text} />
                    <ThemedText type="small">Finding where you are…</ThemedText>
                  </View>
                )}
                {where.status === 'ready' && <ThemedText type="smallBold">{where.label}</ThemedText>}
                {where.status === 'unavailable' && (
                  <ThemedText type="small">
                    Location is off. Turn it on in Settings, or tap a flood-prone spot on the map first and report from
                    there.
                  </ThemedText>
                )}
              </ThemedView>

              <Section title="How deep is the water?">
                {DEPTHS.map((option) => {
                  const style = DEPTH_STYLE[option];
                  const selected = depth === option;
                  return (
                    <Pressable
                      key={option}
                      onPress={() => setDepth(option)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}>
                      <ThemedView
                        type={selected ? 'backgroundSelected' : 'backgroundElement'}
                        style={[styles.depthOption, selected && { borderColor: style.color }]}>
                        <View style={[styles.depthSwatch, { backgroundColor: style.color }]} />
                        <View style={styles.depthText}>
                          <ThemedText type="smallBold">{style.label}</ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {style.description}
                          </ThemedText>
                        </View>
                      </ThemedView>
                    </Pressable>
                  );
                })}
              </Section>

              <Section title="Note (optional)">
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  maxLength={MAX_NOTE_LENGTH}
                  placeholder="e.g. Water up to the footpath near the bus stop"
                  placeholderTextColor={theme.textSecondary}
                  multiline
                  style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
                  accessibilityLabel="Note"
                />
                <ThemedText type="small" themeColor="textSecondary" style={styles.counter}>
                  {note.length}/{MAX_NOTE_LENGTH}
                </ThemedText>
              </Section>

              <Section title="Photo (optional)">
                {photo ? (
                  <View style={styles.photoRow}>
                    <Image source={{ uri: photo.uri }} style={styles.thumbnail} accessibilityLabel="Selected photo" />
                    <Pressable onPress={() => setPhoto(null)} accessibilityRole="button">
                      <ThemedText type="smallBold">Remove</ThemedText>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.photoRow}>
                    <OutlineButton label="Take photo" onPress={() => pickPhoto('camera')} />
                    <OutlineButton label="Choose photo" onPress={() => pickPhoto('library')} />
                  </View>
                )}
              </Section>

              <Pressable
                onPress={submit}
                disabled={!canSubmit}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.submit,
                  { backgroundColor: theme.text },
                  (!canSubmit || pressed) && { opacity: 0.5 },
                ]}>
                {submitting ? (
                  <ActivityIndicator color={theme.background} />
                ) : (
                  <ThemedText type="smallBold" style={{ color: theme.background }}>
                    Send report
                  </ThemedText>
                )}
              </Pressable>

              <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
                {reportStoreKind === 'shared'
                  ? 'Reports are public, anonymous and disappear after 4 hours.'
                  : 'Reports are saved on this device only and disappear after 4 hours.'}
              </ThemedText>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
    </ThemedView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">{title}</ThemedText>
      {children}
    </View>
  );
}

function OutlineButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.outline, { borderColor: theme.text }, pressed && { opacity: 0.5 }]}>
      <ThemedText type="smallBold">{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
  },
  locationCard: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
    gap: Spacing.one,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  section: {
    gap: Spacing.two,
  },
  depthOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  depthSwatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  depthText: {
    flex: 1,
    gap: Spacing.half,
  },
  input: {
    minHeight: 72,
    padding: Spacing.three,
    borderRadius: Spacing.three,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  counter: {
    textAlign: 'right',
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  thumbnail: {
    width: 96,
    height: 96,
    borderRadius: Spacing.two,
  },
  outline: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  submit: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: Spacing.three,
  },
  footnote: {
    textAlign: 'center',
  },
});
