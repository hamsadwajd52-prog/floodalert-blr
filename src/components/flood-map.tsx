import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map as MapLibreMap,
  Marker,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';
import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DEPTH_STYLE } from '@/constants/report-style';
import { RISK_STYLE } from '@/constants/risk-style';
import { BENGALURU_REGION } from '@/data/flood-spots';
import type { Coordinates } from '@/lib/geo';
import { boundsOf, circlePolygon, toLngLat, zoomForLatSpan } from '@/lib/map-geometry';
import type { Report, ReportCluster } from '@/lib/reports';
import type { RiskLevel } from '@/lib/risk';
import type { RouteCheck, SpotStatus } from '@/state/flood-context';

/** Free vector tiles, no key or account needed. */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

const UNKNOWN_COLOR = '#868E96';
const PLACE_COLOR = '#212529';
const ROUTE_COLOR = '#1C7ED6';
const UNKNOWN_FILL = 'rgba(134, 142, 150, 0.2)';
const CITY_CENTER = toLngLat(BENGALURU_REGION);
const CITY_ZOOM = zoomForLatSpan(BENGALURU_REGION.latitudeDelta);
const FOCUS_ZOOM = zoomForLatSpan(0.04);
const PAN_MS = 500;

export type FloodMapProps = {
  statuses: SpotStatus[];
  reports: Report[];
  /** Reports grouped for display; one marker per cluster. */
  clusters: ReportCluster[];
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

type SpotProps = { id: string; color: string; fill: string; selected: boolean };

export function FloodMap({
  statuses,
  reports,
  clusters,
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
  const cameraRef = useRef<CameraRef>(null);

  function panTo(point: Coordinates) {
    cameraRef.current?.easeTo({ center: toLngLat(point), zoom: FOCUS_ZOOM, duration: PAN_MS });
  }

  useEffect(() => {
    if (focus) panTo(focus);
  }, [focus]);

  useEffect(() => {
    if (!route) return;
    cameraRef.current?.fitBounds(boundsOf(route.geometry.coords), {
      padding: { top: 160, right: 40, bottom: bottomPadding + 120, left: 40 },
      duration: PAN_MS,
    });
    // Only refit when a new route is checked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  useEffect(() => {
    const selected = statuses.find((s) => s.spot.id === selectedSpotId);
    if (selected) panTo(selected.spot);
    // Only pan when the selection changes, not on every data refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSpotId]);

  useEffect(() => {
    const selected = reports.find((r) => r.id === selectedReportId);
    if (selected) panTo(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedReportId]);

  // Vector layers take GeoJSON; rebuild only when the inputs change.
  const spotAreas = useMemo<FeatureCollection<Polygon, SpotProps>>(
    () => ({
      type: 'FeatureCollection',
      features: statuses.map(({ spot, risk }) => ({
        type: 'Feature',
        id: spot.id,
        properties: spotProps(spot.id, risk?.level ?? null, false),
        geometry: { type: 'Polygon', coordinates: [circlePolygon(spot, 350 + spot.vulnerability * 100)] },
      })),
    }),
    [statuses],
  );

  const spotPins = useMemo<FeatureCollection<Point, SpotProps>>(
    () => ({
      type: 'FeatureCollection',
      features: statuses.map(({ spot, risk }) => ({
        type: 'Feature',
        id: spot.id,
        properties: spotProps(spot.id, risk?.level ?? null, spot.id === selectedSpotId),
        geometry: { type: 'Point', coordinates: toLngLat(spot) },
      })),
    }),
    [statuses, selectedSpotId],
  );

  const routeLine = useMemo<Feature<LineString> | null>(
    () =>
      route
        ? {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: route.geometry.coords.map(toLngLat) },
          }
        : null,
    [route],
  );

  const routeEnds = useMemo<FeatureCollection<Point> | null>(
    () =>
      route
        ? {
            type: 'FeatureCollection',
            features: [route.from, route.to].map((end) => ({
              type: 'Feature',
              properties: { name: end.name },
              geometry: { type: 'Point', coordinates: toLngLat(end) },
            })),
          }
        : null,
    [route],
  );

  return (
    <MapLibreMap
      style={StyleSheet.absoluteFill}
      mapStyle={MAP_STYLE_URL}
      contentInset={{ bottom: bottomPadding }}
      compass={false}
      attributionPosition={{ bottom: bottomPadding + 8, left: 8 }}
      logoPosition={{ bottom: bottomPadding + 8, right: 8 }}
      onPress={(event) => {
        // A tap that a source already handled arrives here with its features.
        if ('features' in event.nativeEvent && event.nativeEvent.features.length > 0) return;
        onSelectSpot(null);
        onSelectReport(null);
      }}>
      <Camera ref={cameraRef} initialViewState={{ center: CITY_CENTER, zoom: CITY_ZOOM }} />

      {showsUserLocation && <UserLocation accuracy />}

      <GeoJSONSource id="spot-areas" data={spotAreas}>
        <Layer id="spot-area-fill" type="fill" paint={{ 'fill-color': ['get', 'fill'], 'fill-antialias': true }} />
        <Layer id="spot-area-line" type="line" paint={{ 'line-color': ['get', 'color'], 'line-width': 1 }} />
      </GeoJSONSource>

      {routeLine && routeEnds && (
        <>
          <GeoJSONSource id="route-line" data={routeLine}>
            <Layer
              id="route-line-layer"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': routeLevel ? RISK_STYLE[routeLevel].color : ROUTE_COLOR,
                'line-width': 5,
              }}
            />
          </GeoJSONSource>
          <GeoJSONSource id="route-ends" data={routeEnds}>
            <Layer
              id="route-ends-layer"
              type="circle"
              paint={{
                'circle-radius': 7,
                'circle-color': ROUTE_COLOR,
                'circle-stroke-color': '#FFFFFF',
                'circle-stroke-width': 2,
              }}
            />
          </GeoJSONSource>
        </>
      )}

      <GeoJSONSource
        id="spot-pins"
        data={spotPins}
        hitbox={{ top: 12, right: 12, bottom: 12, left: 12 }}
        onPress={(event) => {
          const id = event.nativeEvent.features[0]?.properties?.id;
          if (typeof id === 'string') {
            event.stopPropagation();
            onSelectSpot(id);
          }
        }}>
        <Layer
          id="spot-pins-layer"
          type="circle"
          paint={{
            'circle-radius': ['case', ['boolean', ['get', 'selected'], false], 12, 8],
            'circle-color': ['get', 'color'],
            'circle-stroke-color': '#FFFFFF',
            'circle-stroke-width': ['case', ['boolean', ['get', 'selected'], false], 3, 2],
          }}
        />
      </GeoJSONSource>

      {place && (
        <Marker
          key={`place-${place.latitude}-${place.longitude}`}
          id="searched-place"
          lngLat={toLngLat(place)}
          anchor="bottom"
          onPress={onSelectPlace}>
          <View accessibilityLabel={`${place.name}, searched place`} style={styles.pin}>
            <View style={styles.pinHead} />
            <View style={styles.pinTail} />
          </View>
        </Marker>
      )}

      {clusters.map((cluster) => {
        const style = DEPTH_STYLE[cluster.worst];
        const selected = cluster.reports.some((r) => r.id === selectedReportId);
        const label = cluster.people > 1 ? String(cluster.people) : null;
        return (
          <Marker
            key={`cluster-${cluster.id}`}
            id={`cluster-${cluster.id}`}
            lngLat={toLngLat(cluster)}
            anchor="center"
            onPress={() => onSelectReport(cluster.lead.id)}>
            <View
              style={[
                styles.reportDot,
                { backgroundColor: style.color },
                label !== null && styles.reportDotLarge,
                selected && styles.reportDotSelected,
                cluster.urgent && styles.reportDotUrgent,
              ]}
              accessibilityLabel={`${style.label} water reported here${label ? `, ${label} people` : ''}${cluster.urgent ? ', urgent' : ''}`}>
              {label !== null && <Text style={styles.reportCount}>{label}</Text>}
            </View>
          </Marker>
        );
      })}
    </MapLibreMap>
  );
}

function spotProps(id: string, level: RiskLevel | null, selected: boolean): SpotProps {
  const style = level ? RISK_STYLE[level] : null;
  return { id, color: style ? style.color : UNKNOWN_COLOR, fill: style ? style.fill : UNKNOWN_FILL, selected };
}

const styles = StyleSheet.create({
  pin: {
    alignItems: 'center',
  },
  pinHead: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: PLACE_COLOR,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    elevation: 3,
  },
  pinTail: {
    width: 0,
    height: 0,
    marginTop: -2,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: PLACE_COLOR,
  },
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
  reportDotLarge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportDotSelected: {
    transform: [{ scale: 1.25 }],
  },
  reportDotUrgent: {
    borderColor: '#C92A2A',
  },
  reportCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
