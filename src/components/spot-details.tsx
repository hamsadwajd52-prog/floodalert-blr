import { Pressable, StyleSheet, View } from 'react-native';

import { NoDataBadge, RiskBadge } from '@/components/risk-badge';
import { SavePlaceButton } from '@/components/save-place-button';
import { ShareButton } from '@/components/share-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DEPTH_STYLE } from '@/constants/report-style';
import { RISK_STYLE, SPOT_TYPE_LABEL } from '@/constants/risk-style';
import { Spacing } from '@/constants/theme';
import { formatDistance } from '@/lib/geo';
import { peopleCount, timeAgo, worstDepth } from '@/lib/reports';
import { spotShareMessage } from '@/lib/share';
import type { SpotStatus } from '@/state/flood-context';

type Props = {
  status: SpotStatus;
  /** True when rainfall figures are meaningful (live data loaded or simulating). */
  hasData: boolean;
  onClose?: () => void;
  onReport?: () => void;
};

export function SpotDetails({ status, hasData, onClose, onReport }: Props) {
  const { spot, rain, risk, distanceKm, reports } = status;
  const worst = worstDepth(reports);
  const people = reports.reduce((n, r) => n + peopleCount(r), 0);
  const shareText = () =>
    spotShareMessage({ spot, level: risk?.level ?? null, rain: hasData ? rain : null, reports });

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <ThemedText type="smallBold" style={styles.title}>
            {spot.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {spot.area} · {SPOT_TYPE_LABEL[spot.type]}
            {distanceKm !== undefined ? ` · ${formatDistance(distanceKm)} away` : ''}
          </ThemedText>
        </View>
        {risk ? <RiskBadge level={risk.level} /> : <NoDataBadge />}
      </View>

      {risk && <ThemedText type="small">{RISK_STYLE[risk.level].advice}</ThemedText>}

      {reports.length > 0 && worst && (
        <View style={styles.reportsRow}>
          <View style={[styles.swatch, { backgroundColor: DEPTH_STYLE[worst].color }]} />
          <ThemedText type="small" style={styles.reportsText}>
            {reports.length === 1 ? '1 report' : `${reports.length} reports`}
            {people > reports.length ? ` (${people} people)` : ''} nearby · worst{' '}
            {DEPTH_STYLE[worst].label.toLowerCase()} · latest {timeAgo(reports[0].createdAt)}
          </ThemedText>
        </View>
      )}

      {risk?.floor && (
        <ThemedText type="small" themeColor="textSecondary">
          Raised to {RISK_STYLE[risk.level].label} because of {DEPTH_STYLE[risk.floor].label.toLowerCase()} water
          reported here.
        </ThemedText>
      )}

      {hasData ? (
        <>
          <View style={styles.stats}>
            <Stat label="Last 3 h" value={`${rain.past} mm`} />
            <Stat label="Next 3 h" value={`${rain.next} mm`} />
            <Stat label="Peak hour" value={`${rain.peak} mm`} />
          </View>
          {risk?.burst && (
            <ThemedText type="small" themeColor="textSecondary">
              Raised one level: an intense single-hour burst overwhelms drains quickly.
            </ThemedText>
          )}
        </>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          Rainfall data isn’t available yet{risk ? '; this level comes from reports alone' : ''}.
        </ThemedText>
      )}

      <ThemedText type="small" themeColor="textSecondary">
        {spot.note}
      </ThemedText>

      <View style={styles.actions}>
        {onReport && (
          <Pressable
            onPress={onReport}
            accessibilityRole="button"
            style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
            <ThemedText type="smallBold">Report water here</ThemedText>
          </Pressable>
        )}
        <SavePlaceButton
          target={{ name: spot.name, latitude: spot.latitude, longitude: spot.longitude, spotId: spot.id }}
        />
        <ShareButton message={shareText} />
        {onClose && (
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
            <ThemedText type="smallBold">Close</ThemedText>
          </Pressable>
        )}
      </View>
    </ThemedView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <ThemedText type="smallBold">{value}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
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
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  titleBlock: {
    flex: 1,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
  },
  reportsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  reportsText: {
    flex: 1,
  },
  stats: {
    flexDirection: 'row',
    gap: Spacing.four,
    paddingVertical: Spacing.one,
  },
  stat: {
    gap: Spacing.half,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.two,
  },
  action: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
});
