import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FloodMap } from '@/components/flood-map';
import { PlaceCard, type Place } from '@/components/place-card';
import { ReportDetails } from '@/components/report-details';
import { ReportSheet } from '@/components/report-sheet';
import { SearchBar } from '@/components/search-bar';
import { SpotDetails } from '@/components/spot-details';
import { StatusHeader } from '@/components/status-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { FLOOD_SPOTS } from '@/data/flood-spots';
import { useTheme } from '@/hooks/use-theme';
import type { Coordinates } from '@/lib/geo';
import { resolvePlace } from '@/lib/geocode';
import { activeReports, clusterReports } from '@/lib/reports';
import { useFlood, useRouteAnalysis } from '@/state/flood-context';

export default function MapScreen() {
  const theme = useTheme();
  const {
    statuses,
    hasData,
    selectedSpotId,
    selectSpot,
    reports,
    selectedReportId,
    selectReport,
    location,
    requestLocation,
    live,
    mode,
    refresh,
    route,
  } = useFlood();
  const routeAnalysis = useRouteAnalysis();
  const [focus, setFocus] = useState<(Coordinates & { key: number }) | null>(null);
  const [locating, setLocating] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);

  const clusters = useMemo(() => clusterReports(activeReports(reports)), [reports]);
  const selectedSpot = statuses.find((s) => s.spot.id === selectedSpotId);
  const selectedReport = reports.find((r) => r.id === selectedReportId);
  const selectedCluster = selectedReport
    ? clusters.find((c) => c.reports.some((r) => r.id === selectedReport.id)) ?? null
    : null;
  const showPlace = place !== null && !selectedSpot && !selectedReport;

  // With no GPS fix, a report is placed at the open spot or searched place.
  const reportFallback = useMemo(() => {
    if (selectedSpot) {
      return { latitude: selectedSpot.spot.latitude, longitude: selectedSpot.spot.longitude, label: selectedSpot.spot.name };
    }
    if (place) return { latitude: place.latitude, longitude: place.longitude, label: place.name };
    return null;
  }, [selectedSpot, place]);

  function panTo(coords: Coordinates) {
    setFocus({ ...coords, key: Date.now() });
  }

  function openSpot(id: string) {
    selectSpot(id);
  }

  async function searchPlace(query: string) {
    try {
      // Android needs location permission before geocoding; ignore a refusal
      // here and let the geocoder report its own error if it cannot run.
      await requestLocation().catch(() => null);
      const found = await resolvePlace(query);
      if (!found) {
        Alert.alert('Not found', `Couldn’t find “${query}” in Bengaluru. Try a nearby landmark or main road.`);
        return;
      }
      if (found.spotId) {
        selectSpot(found.spotId);
        return;
      }
      setPlace(found);
      selectSpot(null);
      selectReport(null);
      panTo(found);
    } catch {
      Alert.alert('Search unavailable', 'Could not look up that place. Check your connection and try again.');
    }
  }

  async function locateMe() {
    setLocating(true);
    try {
      const coords = await requestLocation();
      if (coords) panTo(coords);
      else Alert.alert('Location off', 'Allow location access to see flood-prone spots near you.');
    } catch {
      Alert.alert('Location unavailable', 'Could not get your current location. Try again outdoors.');
    } finally {
      setLocating(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <FloodMap
        statuses={statuses}
        reports={reports}
        clusters={clusters}
        place={place}
        route={route}
        routeLevel={routeAnalysis?.worstLevel ?? null}
        selectedSpotId={selectedSpotId}
        selectedReportId={selectedReportId}
        onSelectSpot={selectSpot}
        onSelectReport={selectReport}
        onSelectPlace={() => {
          selectSpot(null);
          selectReport(null);
        }}
        showsUserLocation={location.status === 'ready'}
        focus={focus}
        bottomPadding={BottomTabInset}
      />

      <SafeAreaView edges={['top']} style={styles.top} pointerEvents="box-none">
        <SearchBar spots={FLOOD_SPOTS} onSelectSpot={openSpot} onSearchPlace={searchPlace} />
        <StatusHeader />
        {mode === 'live' && live.status === 'error' && (
          <Pressable onPress={refresh} accessibilityRole="button">
            <ThemedView type="backgroundElement" style={styles.error}>
              <ThemedText type="small">Couldn’t load rainfall data. Tap to retry.</ThemedText>
            </ThemedView>
          </Pressable>
        )}
      </SafeAreaView>

      <View style={styles.bottom} pointerEvents="box-none">
        <View style={styles.buttons}>
          <Pressable
            onPress={() => setReporting(true)}
            accessibilityRole="button"
            accessibilityLabel="Report waterlogging"
            style={({ pressed }) => [pressed && { opacity: 0.6 }]}>
            <View style={[styles.pill, { backgroundColor: theme.text }]}>
              <ThemedText type="smallBold" style={{ color: theme.background }}>
                + Report water
              </ThemedText>
            </View>
          </Pressable>
          <Pressable
            onPress={locateMe}
            disabled={locating}
            accessibilityRole="button"
            accessibilityLabel="Show my location"
            style={({ pressed }) => [(pressed || locating) && { opacity: 0.6 }]}>
            <ThemedView type="backgroundElement" style={styles.pill}>
              <ThemedText type="smallBold">{locating ? 'Locating…' : 'Near me'}</ThemedText>
            </ThemedView>
          </Pressable>
        </View>

        {selectedSpot && (
          <SpotDetails
            status={selectedSpot}
            hasData={hasData}
            onClose={() => selectSpot(null)}
            onReport={() => setReporting(true)}
          />
        )}
        {selectedReport && (
          <ReportDetails report={selectedReport} cluster={selectedCluster} onClose={() => selectReport(null)} />
        )}
        {showPlace && (
          <PlaceCard
            place={place}
            statuses={statuses}
            reports={reports}
            onSelectSpot={openSpot}
            onReport={() => setReporting(true)}
            onClose={() => setPlace(null)}
          />
        )}
      </View>

      <ReportSheet
        visible={reporting}
        onClose={() => setReporting(false)}
        onSubmitted={(report) => {
          selectReport(report.id);
          panTo(report);
        }}
        fallback={reportFallback}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  top: {
    position: 'absolute',
    top: 0,
    left: Spacing.three,
    right: Spacing.three,
    gap: Spacing.two,
    paddingTop: Spacing.two,
  },
  error: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  bottom: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    bottom: BottomTabInset + Spacing.three,
    gap: Spacing.two,
  },
  buttons: {
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  pill: {
    width: 136,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.three,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
