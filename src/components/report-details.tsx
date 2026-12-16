import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, View } from 'react-native';

import { ShareButton } from '@/components/share-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DEPTH_STYLE } from '@/constants/report-style';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeAnswers } from '@/lib/questions';
import { confidenceLabel, isUrgent, timeAgo, type Report, type ReportCluster } from '@/lib/reports';
import { reportShareMessage } from '@/lib/share';
import { useFlood } from '@/state/flood-context';

type Props = {
  report: Report;
  /** The marker group this report belongs to, when there are neighbours. */
  cluster?: ReportCluster | null;
  onClose: () => void;
};

export function ReportDetails({ report, cluster, onClose }: Props) {
  const theme = useTheme();
  const { confirmReport, myReportIds, confirmedIds } = useFlood();
  const [confirming, setConfirming] = useState(false);
  const style = DEPTH_STYLE[report.depth];
  const urgent = isUrgent(report);
  const facts = describeAnswers(report.answers);
  const mine = myReportIds.has(report.id);
  const confirmed = confirmedIds.has(report.id);
  const neighbours = cluster ? cluster.reports.length - 1 : 0;

  async function confirm() {
    setConfirming(true);
    try {
      await confirmReport(report.id);
    } catch (error) {
      Alert.alert('Could not confirm', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setConfirming(false);
    }
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.swatch, { backgroundColor: style.color }]} />
        <View style={styles.titleBlock}>
          <ThemedText type="smallBold" style={styles.title}>
            {style.label} water reported
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {timeAgo(report.createdAt)} · {confidenceLabel(report)}
          </ThemedText>
        </View>
        {urgent && (
          <View style={styles.urgent} accessibilityLabel="Needs attention">
            <ThemedText type="smallBold" style={styles.urgentText}>
              Urgent
            </ThemedText>
          </View>
        )}
      </View>

      {facts.length > 0 && <ThemedText type="small">{facts.join(' · ')}</ThemedText>}

      {report.note && <ThemedText type="small">“{report.note}”</ThemedText>}

      {report.photoUrl && (
        <Image source={{ uri: report.photoUrl }} style={styles.photo} accessibilityLabel="Photo from the report" />
      )}

      {neighbours > 0 && cluster && (
        <ThemedText type="small" themeColor="textSecondary">
          {neighbours === 1 ? '1 more report' : `${neighbours} more reports`} within 150 m · {cluster.people} people in all
          {cluster.worst !== report.depth ? ` · worst ${DEPTH_STYLE[cluster.worst].label.toLowerCase()}` : ''}
        </ThemedText>
      )}

      <ThemedText type="small" themeColor="textSecondary">
        {style.description}
      </ThemedText>

      <View style={styles.actions}>
        {mine ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.status}>
            Your report
          </ThemedText>
        ) : confirmed ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.status}>
            You confirmed this
          </ThemedText>
        ) : (
          <Pressable
            onPress={confirm}
            disabled={confirming}
            accessibilityRole="button"
            style={({ pressed }) => [styles.confirm, { borderColor: theme.text }, (pressed || confirming) && { opacity: 0.5 }]}>
            {confirming ? (
              <ActivityIndicator color={theme.text} />
            ) : (
              <ThemedText type="smallBold">I see this too</ThemedText>
            )}
          </Pressable>
        )}
        <ShareButton message={() => reportShareMessage(report)} />
        <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]}>
          <ThemedText type="smallBold">Close</ThemedText>
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  titleBlock: {
    flex: 1,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
  },
  urgent: {
    backgroundColor: '#C92A2A',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  urgentText: {
    color: '#FFFFFF',
    fontSize: 12,
  },
  photo: {
    width: '100%',
    height: 160,
    borderRadius: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.two,
  },
  status: {
    marginRight: 'auto',
  },
  confirm: {
    marginRight: 'auto',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minWidth: 120,
    alignItems: 'center',
  },
  close: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
});
