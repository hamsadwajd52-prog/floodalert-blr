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
import { QUESTIONS, type Answers, type QuestionKey } from '@/lib/questions';
import {
  confidenceLabel,
  DEPTHS,
  findDuplicate,
  MAX_NOTE_LENGTH,
  timeAgo,
  validateNewReport,
  type Depth,
  type Report,
} from '@/lib/reports';
import type { Photo } from '@/lib/report-store';
import { useFlood } from '@/state/flood-context';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Called with the saved (or confirmed) report just before the sheet closes. */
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
  const { requestLocation, addReport, confirmReport, reportStoreKind, reports, myReportIds, confirmedIds } =
    useFlood();
  const [where, setWhere] = useState<Where>({ status: 'locating' });
  const [depth, setDepth] = useState<Depth | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState<'none' | 'submit' | 'confirm'>('none');
  /** After seeing a matching report, the user may still insist on a new one. */
  const [reportAnyway, setReportAnyway] = useState(false);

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

  const duplicate = where.status === 'ready' && !reportAnyway ? findDuplicate(reports, where.coords) : null;
  const duplicateIsMine = duplicate ? myReportIds.has(duplicate.id) : false;
  const duplicateConfirmed = duplicate ? confirmedIds.has(duplicate.id) : false;

  function toggleAnswer(key: QuestionKey, value: string) {
    setAnswers((prev) => {
      const next = { ...prev } as Record<string, string | undefined>;
      next[key] = next[key] === value ? undefined : value;
      return next as Answers;
    });
  }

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

  async function confirmExisting() {
    if (!duplicate || busy !== 'none') return;
    setBusy('confirm');
    try {
      await confirmReport(duplicate.id);
      onSubmitted?.(duplicate);
      onClose();
    } catch (error) {
      Alert.alert('Could not confirm', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy('none');
    }
  }

  async function submit() {
    if (where.status !== 'ready' || !depth || busy !== 'none') return;
    const input = { ...where.coords, depth, note, answers };
    const problem = validateNewReport(input);
    if (problem) {
      Alert.alert('Check your report', problem);
      return;
    }
    setBusy('submit');
    try {
      const report = await addReport(input, photo);
      onSubmitted?.(report);
      onClose();
    } catch (error) {
      Alert.alert('Could not send report', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy('none');
    }
  }

  const canSubmit = where.status === 'ready' && depth !== null && busy === 'none';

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

            <ThemedView type="backgroundElement" style={styles.card}>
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

            {duplicate && (
              <ThemedView type="backgroundSelected" style={[styles.card, { borderColor: DEPTH_STYLE[duplicate.depth].color }]}>
                <ThemedText type="smallBold">Someone already reported water here</ThemedText>
                <ThemedText type="small">
                  {DEPTH_STYLE[duplicate.depth].label} water, {timeAgo(duplicate.createdAt)} · {confidenceLabel(duplicate)}
                </ThemedText>
                {duplicate.note && (
                  <ThemedText type="small" themeColor="textSecondary">
                    “{duplicate.note}”
                  </ThemedText>
                )}
                <View style={styles.duplicateActions}>
                  {duplicateIsMine ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      This is your report.
                    </ThemedText>
                  ) : duplicateConfirmed ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      You already confirmed it.
                    </ThemedText>
                  ) : (
                    <Pressable
                      onPress={confirmExisting}
                      disabled={busy !== 'none'}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.primary,
                        { backgroundColor: theme.text },
                        (pressed || busy !== 'none') && { opacity: 0.5 },
                      ]}>
                      {busy === 'confirm' ? (
                        <ActivityIndicator color={theme.background} />
                      ) : (
                        <ThemedText type="smallBold" style={{ color: theme.background }}>
                          Yes, I see this too
                        </ThemedText>
                      )}
                    </Pressable>
                  )}
                  <Pressable onPress={() => setReportAnyway(true)} accessibilityRole="button" style={styles.secondary}>
                    <ThemedText type="smallBold">Report something different</ThemedText>
                  </Pressable>
                </View>
              </ThemedView>
            )}

            {!duplicate && (
              <>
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

                <Section title="Quick questions (optional)">
                  {QUESTIONS.map((q) => (
                    <View key={q.key} style={styles.question}>
                      <ThemedText type="small">{q.question}</ThemedText>
                      <View style={styles.chips}>
                        {q.options.map((option) => {
                          const selected = answers[q.key] === option.value;
                          return (
                            <Pressable
                              key={option.value}
                              onPress={() => toggleAnswer(q.key, option.value)}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: selected }}>
                              <ThemedView
                                type={selected ? 'backgroundSelected' : 'backgroundElement'}
                                style={[styles.chip, selected && { borderColor: theme.text }]}>
                                <ThemedText type={selected ? 'smallBold' : 'small'}>{option.label}</ThemedText>
                              </ThemedView>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ))}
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
                    styles.primary,
                    styles.submit,
                    { backgroundColor: theme.text },
                    (!canSubmit || pressed) && { opacity: 0.5 },
                  ]}>
                  {busy === 'submit' ? (
                    <ActivityIndicator color={theme.background} />
                  ) : (
                    <ThemedText type="smallBold" style={{ color: theme.background }}>
                      Send report
                    </ThemedText>
                  )}
                </Pressable>
              </>
            )}

            <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
              {reportStoreKind === 'shared'
                ? 'Reports are public, anonymous and disappear after 4 hours. One report per 10 minutes.'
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
  card: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
    gap: Spacing.one,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  duplicateActions: {
    gap: Spacing.two,
    paddingTop: Spacing.two,
  },
  primary: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: Spacing.three,
  },
  secondary: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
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
  question: {
    gap: Spacing.one,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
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
    minHeight: 52,
  },
  footnote: {
    textAlign: 'center',
  },
});
