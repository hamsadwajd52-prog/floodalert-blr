import { Pressable, StyleSheet, View } from 'react-native';

import { NoDataBadge, RiskBadge } from '@/components/risk-badge';
import { SavePlaceButton } from '@/components/save-place-button';
import { ShareButton } from '@/components/share-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DEPTH_STYLE } from '@/constants/report-style';
import { Spacing } from '@/constants/theme';
import { formatDistance, type Coordinates } from '@/lib/geo';
import { reportsNear, timeAgo, worstDepth, type Report } from '@/lib/reports';
import { nearest } from '@/lib/search';
import { placeShareMessage } from '@/lib/share';
import type { SpotStatus } from '@/state/flood-context';

export type Place = Coordinates & { name: string };

const SPOT_RADIUS_KM = 3;
const REPORT_RADIUS_KM = 2;

type Props = {
  place: Place;
  statuses: SpotStatus[];
  reports: Report[];
  onSelectSpot: (id: string) => void;
  onReport: () => void;
  onClose: () => void;
};

/** What a searched place looks like right now: nearest spots and reports. */
export function PlaceCard({ place, statuses, reports, onSelectSpot, onReport, onClose }: Props) {
  const nearbySpots = nearest(
    place,
    statuses.map((s) => ({ ...s.spot, status: s })),
    SPOT_RADIUS_KM,
  );
  const nearbyReports = reportsNear(reports, place, REPORT_RADIUS_KM);
  const worst = worstDepth(nearbyReports);

  const shareText = () =>
    placeShareMessage({
      name: place.name,
      coords: place,
      nearbySpots: nearbySpots.map((n) => ({
        name: n.item.name,
        level: n.item.status.risk?.level ?? null,
        distanceKm: n.distanceKm,
      })),
      reports: nearbyReports,
    });

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold" style={styles.title}>
        Around {place.name}
      </ThemedText>

      {nearbySpots.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          No known flood-prone spots within {SPOT_RADIUS_KM} km.
        </ThemedText>
      ) : (
        <View style={styles.list}>
          {nearbySpots.map(({ item, distanceKm }) => (
            <Pressable
              key={item.id}
              onPress={() => onSelectSpot(item.id)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
              <View style={styles.rowText}>
                <ThemedText type="small">{item.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {formatDistance(distanceKm)} away
                </ThemedText>
              </View>
              {item.status.risk ? <RiskBadge level={item.status.risk.level} size="small" /> : <NoDataBadge />}
            </Pressable>
          ))}
        </View>
      )}

      <ThemedText type="small" themeColor={worst ? 'text' : 'textSecondary'}>
        {worst
          ? `${nearbyReports.length === 1 ? '1 report' : `${nearbyReports.length} reports`} within ${REPORT_RADIUS_KM} km · worst ${DEPTH_STYLE[worst].label.toLowerCase()} · latest ${timeAgo(nearbyReports[0].createdAt)}`
          : `No water reported within ${REPORT_RADIUS_KM} km in the last 4 hours.`}
      </ThemedText>

      <View style={styles.actions}>
        <Pressable onPress={onReport} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
          <ThemedText type="smallBold">Report water here</ThemedText>
        </Pressable>
        <SavePlaceButton target={place} />
        <ShareButton message={shareText} />
        <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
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
  title: {
    fontSize: 17,
    lineHeight: 22,
  },
  list: {
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  rowText: {
    flex: 1,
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
