import { Image, Pressable, StyleSheet, View } from 'react-native';

import { ShareButton } from '@/components/share-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DEPTH_STYLE } from '@/constants/report-style';
import { Spacing } from '@/constants/theme';
import { timeAgo, type Report } from '@/lib/reports';
import { reportShareMessage } from '@/lib/share';

export function ReportDetails({ report, onClose }: { report: Report; onClose: () => void }) {
  const style = DEPTH_STYLE[report.depth];
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.swatch, { backgroundColor: style.color }]} />
        <View style={styles.titleBlock}>
          <ThemedText type="smallBold" style={styles.title}>
            {style.label} water reported
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {timeAgo(report.createdAt)} · by someone nearby
          </ThemedText>
        </View>
      </View>

      {report.note && <ThemedText type="small">“{report.note}”</ThemedText>}

      {report.photoUrl && (
        <Image source={{ uri: report.photoUrl }} style={styles.photo} accessibilityLabel="Photo from the report" />
      )}

      <ThemedText type="small" themeColor="textSecondary">
        {style.description}
      </ThemedText>

      <View style={styles.actions}>
        <ShareButton message={() => reportShareMessage(report)} />
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]}>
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
  close: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
});
