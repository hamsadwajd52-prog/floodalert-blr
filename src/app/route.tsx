import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NoDataBadge, RiskBadge } from '@/components/risk-badge';
import { ShareButton } from '@/components/share-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DEPTH_STYLE } from '@/constants/report-style';
import { RISK_STYLE } from '@/constants/risk-style';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDistance } from '@/lib/geo';
import { resolvePlace, type ResolvedPlace } from '@/lib/geocode';
import { worstDepth } from '@/lib/reports';
import { fetchRoute, routeVerdict } from '@/lib/route';
import { routeShareMessage } from '@/lib/share';
import { useFlood, useRouteAnalysis } from '@/state/flood-context';

const MY_LOCATION = 'My location';

export default function RouteScreen() {
  const theme = useTheme();
  const { route, setRoute, requestLocation, selectSpot } = useFlood();
  const analysis = useRouteAnalysis();
  const [from, setFrom] = useState(MY_LOCATION);
  const [to, setTo] = useState('');
  const [checking, setChecking] = useState(false);

  async function resolveEndpoint(text: string, label: 'start' | 'destination'): Promise<ResolvedPlace | null> {
    if (text.trim().toLowerCase() === MY_LOCATION.toLowerCase()) {
      const coords = await requestLocation();
      if (!coords) {
        Alert.alert('Location off', 'Allow location access, or type a starting point instead.');
        return null;
      }
      return { ...coords, name: MY_LOCATION };
    }
    const place = await resolvePlace(text);
    if (!place) Alert.alert('Not found', `Couldn’t find the ${label} “${text.trim()}” in Bengaluru.`);
    return place;
  }

  async function check() {
    if (!to.trim() || !from.trim() || checking) return;
    setChecking(true);
    try {
      // Android needs location permission before geocoding.
      await requestLocation().catch(() => null);
      const start = await resolveEndpoint(from, 'start');
      if (!start) return;
      const end = await resolveEndpoint(to, 'destination');
      if (!end) return;
      const geometry = await fetchRoute(start, end, AbortSignal.timeout(20000));
      setRoute({ from: start, to: end, geometry, checkedAt: new Date() });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      Alert.alert('Could not check the route', message);
    } finally {
      setChecking(false);
    }
  }

  function openOnMap(spotId?: string) {
    if (spotId) selectSpot(spotId);
    router.navigate('/');
  }

  const worstReport = analysis ? worstDepth(analysis.reportsOnRoute.map((n) => n.item)) : null;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="subtitle">Check a route</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            See which flood-prone spots and reported water lie along your way before you leave.
          </ThemedText>

          <Field label="From">
            <TextInput
              value={from}
              onChangeText={setFrom}
              placeholder={MY_LOCATION}
              placeholderTextColor={theme.textSecondary}
              autoCorrect={false}
              returnKeyType="next"
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
              accessibilityLabel="Starting point"
            />
            {from.trim().toLowerCase() !== MY_LOCATION.toLowerCase() && (
              <Pressable onPress={() => setFrom(MY_LOCATION)} accessibilityRole="button">
                <ThemedText type="linkPrimary">Use my location</ThemedText>
              </Pressable>
            )}
          </Field>

          <Field label="To">
            <TextInput
              value={to}
              onChangeText={setTo}
              onSubmitEditing={check}
              placeholder="e.g. Bellandur, Manyata Tech Park, Silk Board"
              placeholderTextColor={theme.textSecondary}
              autoCorrect={false}
              returnKeyType="search"
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
              accessibilityLabel="Destination"
            />
          </Field>

          <Pressable
            onPress={check}
            disabled={checking || !to.trim()}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: theme.text },
              (pressed || checking || !to.trim()) && { opacity: 0.5 },
            ]}>
            {checking ? (
              <ActivityIndicator color={theme.background} />
            ) : (
              <ThemedText type="smallBold" style={{ color: theme.background }}>
                Check route
              </ThemedText>
            )}
          </Pressable>

          {route && analysis && (
            <ThemedView type="backgroundElement" style={styles.result}>
              <ThemedText type="smallBold" style={styles.resultTitle}>
                {route.from.name} → {route.to.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {route.geometry.distanceKm} km · about {route.geometry.durationMin} min by road
              </ThemedText>

              <View style={styles.verdictRow}>
                {analysis.worstLevel ? <RiskBadge level={analysis.worstLevel} /> : <NoDataBadge />}
                <ThemedText type="small" style={styles.verdictText}>
                  {routeVerdict(analysis.worstLevel, analysis.spotsOnRoute.length, analysis.reportsOnRoute.length)}
                </ThemedText>
              </View>

              {analysis.spotsOnRoute.length > 0 && (
                <View style={styles.list}>
                  <ThemedText type="smallBold" themeColor="textSecondary">
                    FLOOD-PRONE SPOTS ON THE WAY
                  </ThemedText>
                  {analysis.spotsOnRoute.map(({ item, distanceKm }) => (
                    <Pressable
                      key={item.id}
                      onPress={() => openOnMap(item.id)}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
                      <View style={styles.rowText}>
                        <ThemedText type="small">{item.name}</ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {distanceKm < 0.05 ? 'on the route' : `${formatDistance(distanceKm)} off the route`}
                        </ThemedText>
                      </View>
                      {item.status.risk ? <RiskBadge level={item.status.risk.level} size="small" /> : <NoDataBadge />}
                    </Pressable>
                  ))}
                </View>
              )}

              <ThemedText type="small" themeColor={worstReport ? 'text' : 'textSecondary'}>
                {worstReport
                  ? `${analysis.reportsOnRoute.length === 1 ? '1 report' : `${analysis.reportsOnRoute.length} reports`} of water on the way · worst ${DEPTH_STYLE[worstReport].label.toLowerCase()}`
                  : 'No water reported along the route in the last 4 hours.'}
              </ThemedText>

              {analysis.worstLevel && (
                <ThemedText type="small" themeColor="textSecondary">
                  {RISK_STYLE[analysis.worstLevel].advice}
                </ThemedText>
              )}

              <View style={styles.actions}>
                <Pressable onPress={() => openOnMap()} accessibilityRole="button" style={styles.action}>
                  <ThemedText type="smallBold">Show on map</ThemedText>
                </Pressable>
                <ShareButton
                  message={() =>
                    routeShareMessage({
                      fromName: route.from.name,
                      toName: route.to.name,
                      distanceKm: route.geometry.distanceKm,
                      durationMin: route.geometry.durationMin,
                      spots: analysis.spotsOnRoute.map((n) => ({ name: n.item.name, level: n.item.status.risk?.level ?? null })),
                      reports: analysis.reportsOnRoute.map((n) => n.item),
                      worstLevel: analysis.worstLevel,
                    })
                  }
                />
                <Pressable onPress={() => setRoute(null)} accessibilityRole="button" style={styles.action}>
                  <ThemedText type="smallBold">Clear</ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          )}

          <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
            Routing by OSRM on OpenStreetMap data. Checks a 300 m band either side of the road; other streets may
            also be affected.
          </ThemedText>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      {children}
    </View>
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
    gap: Spacing.three,
  },
  field: {
    gap: Spacing.one,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
    fontSize: 16,
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: Spacing.three,
  },
  result: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
    gap: Spacing.two,
  },
  resultTitle: {
    fontSize: 17,
    lineHeight: 22,
  },
  verdictRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  verdictText: {
    flex: 1,
  },
  list: {
    gap: Spacing.one,
    paddingTop: Spacing.one,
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
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.two,
  },
  action: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  footnote: {
    textAlign: 'center',
  },
});
