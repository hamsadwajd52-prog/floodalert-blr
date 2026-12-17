import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NoDataBadge, RiskBadge } from '@/components/risk-badge';
import { SavedPlaces } from '@/components/saved-places';
import { StatusHeader } from '@/components/status-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { DEPTH_STYLE } from '@/constants/report-style';
import { formatDistance } from '@/lib/geo';
import { worstDepth } from '@/lib/reports';
import { useFlood, type SpotStatus } from '@/state/flood-context';

export default function AlertsScreen() {
  const { statuses, hasData, mode, live, refreshing, refresh, selectSpot, location, requestLocation, reportsError } =
    useFlood();

  function openOnMap(id: string) {
    selectSpot(id);
    router.navigate('/');
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            mode === 'live' ? (
              <RefreshControl refreshing={refreshing} onRefresh={refresh} />
            ) : undefined
          }>
          <StatusHeader />

          <SavedPlaces onOpenSpot={openOnMap} />

          <ThemedText type="smallBold" style={styles.heading}>
            All flood-prone spots
          </ThemedText>

          {mode === 'live' && live.status === 'error' && (
            <ThemedText type="small" themeColor="textSecondary">
              Couldn’t load rainfall data ({live.message}). Pull down to retry.
            </ThemedText>
          )}

          {location.status !== 'ready' && (
            <Pressable onPress={() => requestLocation().catch(() => {})} accessibilityRole="button">
              <ThemedText type="linkPrimary">
                {location.status === 'denied'
                  ? 'Location access is off. Enable it in Settings to see distances.'
                  : 'Show distances from my location'}
              </ThemedText>
            </Pressable>
          )}

          {statuses.map((status) => (
            <SpotRow key={status.spot.id} status={status} hasData={hasData} onPress={() => openOnMap(status.spot.id)} />
          ))}

          {reportsError && (
            <ThemedText type="small" themeColor="textSecondary">
              Couldn’t load community reports ({reportsError}).
            </ThemedText>
          )}

          <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
            Sorted by risk, then by rainfall. Community reports expire after 4 hours. Spot locations are approximate.
          </ThemedText>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function SpotRow({ status, hasData, onPress }: { status: SpotStatus; hasData: boolean; onPress: () => void }) {
  const { spot, rain, risk, distanceKm, reports } = status;
  const worst = worstDepth(reports);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && { opacity: 0.7 }}>
      <ThemedView type="backgroundElement" style={styles.row}>
        <View style={styles.rowText}>
          <ThemedText type="smallBold">{spot.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {spot.area}
            {distanceKm !== undefined ? ` · ${formatDistance(distanceKm)}` : ''}
          </ThemedText>
          {hasData && (
            <ThemedText type="small" themeColor="textSecondary">
              Last 3 h {rain.past} mm · Next 3 h {rain.next} mm
            </ThemedText>
          )}
          {worst && (
            <ThemedText type="small" style={{ color: DEPTH_STYLE[worst].color }}>
              {reports.length === 1 ? '1 report' : `${reports.length} reports`} · {DEPTH_STYLE[worst].label.toLowerCase()}{' '}
              water
            </ThemedText>
          )}
        </View>
        {risk ? <RiskBadge level={risk.level} size="small" /> : <NoDataBadge />}
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  content: {
    padding: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  rowText: {
    flex: 1,
    gap: Spacing.half,
  },
  heading: {
    fontSize: 17,
  },
  footnote: {
    textAlign: 'center',
    marginTop: Spacing.two,
  },
});
