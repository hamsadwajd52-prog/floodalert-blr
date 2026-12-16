import { useEffect, useRef } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import MapView, { Circle, Marker, Polyline } from 'react-native-maps';

import { DEPTH_STYLE } from '@/constants/report-style';
import { RISK_STYLE } from '@/constants/risk-style';
import { BENGALURU_REGION } from '@/data/flood-spots';
import type { Coordinates } from '@/lib/geo';
import type { Report } from '@/lib/reports';
import type { RouteCheck, SpotStatus } from '@/state/flood-context';
import type { RiskLevel } from '@/lib/risk';

const UNKNOWN_COLOR = '#868E96';
const PLACE_COLOR = '#212529';
const ROUTE_COLOR = '#1C7ED6';
const UNKNOWN_FILL = 'rgba(134, 142, 150, 0.2)';
const FOCUS_DELTA = 0.04;

export type FloodMapProps = {
  statuses: SpotStatus[];
  reports: Report[];
  /** A place the user searched for, if any. */
  place: (Coordinates & { name: string }) | null;
  onSelectPlace: () => void;
  route: RouteCheck | null;
  /** Worst risk along the route, used to colour the line. */
  routeLevel: RiskLevel | null;
  selectedSpotId: string | null;
  selectedReportId: string | null;
  onSelectSpot: (id: string | null) => void;
  onSelectReport: (id: string | null) => void;
  showsUserLocation: boolean;
  /** Pan to this point whenever its `key` changes. */
  focus: (Coordinates & { key: number }) | null;
  bottomPadding: number;
};

export function FloodMap({
  statuses,
  reports,
  place,
  onSelectPlace,
  route,
  routeLevel,
  selectedSpotId,
  selectedReportId,
  onSelectSpot,
  onSelectReport,
  showsUserLocation,
  focus,
  bottomPadding,
}: FloodMapProps) {
  const mapRef = useRef<MapView>(null);
  const scheme = useColorScheme();

  useEffect(() => {
    if (!focus) return;
    mapRef.current?.animateToRegion(
      { latitude: focus.latitude, longitude: focus.longitude, latitudeDelta: FOCUS_DELTA, longitudeDelta: FOCUS_DELTA },
      500,
    );
  }, [focus]);

  useEffect(() => {
    if (!route) return;
    mapRef.current?.fitToCoordinates(route.geometry.coords, {
      edgePadding: { top: 160, right: 40, bottom: bottomPadding + 120, left: 40 },
      animated: true,
    });
    // Only refit when a new route is checked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  useEffect(() => {
    const selected = statuses.find((s) => s.spot.id === selectedSpotId);
    if (!selected) return;
    mapRef.current?.animateToRegion(
      {
        latitude: selected.spot.latitude,
        longitude: selected.spot.longitude,
        latitudeDelta: FOCUS_DELTA,
        longitudeDelta: FOCUS_DELTA,
      },
      500,
    );
    // Only pan when the selection changes, not on every data refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSpotId]);

  useEffect(() => {
    const selected = reports.find((r) => r.id === selectedReportId);
    if (!selected) return;
    mapRef.current?.animateToRegion(
      { latitude: selected.latitude, longitude: selected.longitude, latitudeDelta: FOCUS_DELTA, longitudeDelta: FOCUS_DELTA },
      500,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedReportId]);

  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      initialRegion={BENGALURU_REGION}
      showsUserLocation={showsUserLocation}
      showsMyLocationButton={false}
      toolbarEnabled={false}
      userInterfaceStyle={scheme === 'dark' ? 'dark' : 'light'}
      mapPadding={{ top: 0, right: 0, bottom: bottomPadding, left: 0 }}
      onPress={(event) => {
        // Taps on markers also reach the map on some platforms; ignore those.
        if (event.nativeEvent.action !== 'marker-press') {
          onSelectSpot(null);
          onSelectReport(null);
        }
      }}>
      {statuses.map(({ spot, risk }) => {
        const style = risk ? RISK_STYLE[risk.level] : null;
        return (
          <Circle
            key={`area-${spot.id}`}
            center={spot}
            radius={350 + spot.vulnerability * 100}
            fillColor={style ? style.fill : UNKNOWN_FILL}
            strokeColor={style ? style.color : UNKNOWN_COLOR}
            strokeWidth={1}
          />
        );
      })}

      {statuses.map(({ spot, risk }) => (
        <Marker
          // Re-mount when the colour changes: Android caches pin images.
          key={`pin-${spot.id}-${risk?.level ?? 'unknown'}`}
          identifier={spot.id}
          coordinate={spot}
          pinColor={risk ? RISK_STYLE[risk.level].color : UNKNOWN_COLOR}
          title={spot.name}
          description={risk ? `${RISK_STYLE[risk.level].label} risk` : 'Risk unknown'}
          tracksViewChanges={false}
          onPress={() => onSelectSpot(spot.id)}
        />
      ))}

      {route && (
        <>
          <Polyline
            coordinates={route.geometry.coords}
            strokeColor={routeLevel ? RISK_STYLE[routeLevel].color : ROUTE_COLOR}
            strokeWidth={5}
            zIndex={1}
          />
          <Marker coordinate={route.from} pinColor={ROUTE_COLOR} title={route.from.name} description="Start" tracksViewChanges={false} />
          <Marker coordinate={route.to} pinColor={ROUTE_COLOR} title={route.to.name} description="Destination" tracksViewChanges={false} />
        </>
      )}

      {place && (
        <Marker
          key={`place-${place.latitude}-${place.longitude}`}
          identifier="searched-place"
          coordinate={place}
          pinColor={PLACE_COLOR}
          title={place.name}
          description="Searched place"
          zIndex={3}
          tracksViewChanges={false}
          onPress={onSelectPlace}
        />
      )}

      {reports.map((report) => {
        const style = DEPTH_STYLE[report.depth];
        const selected = report.id === selectedReportId;
        return (
          <Marker
            key={`report-${report.id}`}
            identifier={`report-${report.id}`}
            coordinate={report}
            anchor={{ x: 0.5, y: 0.5 }}
            title={`${style.label} water`}
            description={report.note ?? 'Reported by someone nearby'}
            zIndex={2}
            onPress={() => onSelectReport(report.id)}>
            <View
              style={[
                styles.reportDot,
                { backgroundColor: style.color },
                selected && styles.reportDotSelected,
              ]}
              accessibilityLabel={`${style.label} water reported here`}
            />
          </Marker>
        );
      })}
    </MapView>
  );
}

const styles = StyleSheet.create({
  reportDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  reportDotSelected: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
});
