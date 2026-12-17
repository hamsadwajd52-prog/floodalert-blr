import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Switch, View } from 'react-native';

import { NoDataBadge, RiskBadge } from '@/components/risk-badge';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { RISK_STYLE } from '@/constants/risk-style';
import { floodWatchUnavailableReason } from '@/lib/flood-watch';
import { formatTime, useFlood } from '@/state/flood-context';
import { MAX_SAVED_PLACES, placeSummary, type PlaceRisk } from '@/lib/watch';
import { useSavedPlaces } from '@/state/saved-places-context';

type Props = {
  /** Open the place's worst nearby spot on the map. */
  onOpenSpot: (spotId: string) => void;
};

/** Saved places with their current risk, and the alert switch. */
export function SavedPlaces({ onOpenSpot }: Props) {
  const { hasData, requestLocation } = useFlood();
  const { places, risks, save, remove, alerts, setAlerts, lastCheck, checkNow, sendTestAlert } = useSavedPlaces();
  const [busy, setBusy] = useState<'switch' | 'locate' | 'check' | 'test' | null>(null);

  async function run(kind: NonNullable<typeof busy>, task: () => Promise<void>) {
    setBusy(kind);
    try {
      await task();
    } finally {
      setBusy(null);
    }
  }

  const toggleAlerts = (on: boolean) =>
    run('switch', async () => {
      const error = await setAlerts(on);
      if (error) Alert.alert('Alerts not turned on', error);
    });

  const addCurrentLocation = () =>
    run('locate', async () => {
      const coords = await requestLocation().catch(() => null);
      if (!coords) {
        Alert.alert('Location unavailable', 'Allow location access, or save a place from the map instead.');
        return;
      }
      const error = await save({ ...coords, name: `My location (${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })})` });
      if (error) Alert.alert('Not saved', error);
    });

  const check = () =>
    run('check', async () => {
      try {
        const { sent, risks: checked } = await checkNow();
        const lines = checked.map((r) => `${r.place.name}: ${r.level ? RISK_STYLE[r.level].label : 'no known spots nearby'}`);
        Alert.alert(
          sent > 0 ? `${sent} alert${sent === 1 ? '' : 's'} sent` : 'No alerts needed',
          [...lines, '', 'Checked with live rainfall, not the simulator.'].join('\n'),
        );
      } catch {
        Alert.alert('Check failed', 'Could not load rainfall data. Check your connection and try again.');
      }
    });

  const test = () =>
    run('test', async () => {
      const error = await sendTestAlert();
      if (error) Alert.alert('No test alert', error);
    });

  const confirmRemove = (risk: PlaceRisk) =>
    Alert.alert('Remove saved place?', `Stop watching “${risk.place.name}”?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove(risk.place.id) },
    ]);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <ThemedText type="smallBold" style={styles.heading}>
          Saved places
        </ThemedText>
        {alerts !== 'unsupported' && (
          <View style={styles.switchRow}>
            <ThemedText type="small" themeColor="textSecondary">
              Alerts
            </ThemedText>
            {alerts === 'loading' || busy === 'switch' ? (
              <ActivityIndicator />
            ) : (
              <Switch
                value={alerts === 'on'}
                onValueChange={toggleAlerts}
                accessibilityLabel="Notify me when a saved place reaches High risk"
              />
            )}
          </View>
        )}
      </View>

      <ThemedText type="small" themeColor="textSecondary">
        {alerts === 'on'
          ? `You’ll get a notification when a saved place reaches High risk. The phone checks about every 30 minutes, even with the app closed.${
              lastCheck ? ` Last check ${formatTime(new Date(lastCheck.at))}${lastCheck.ok ? '' : ' (failed)'}.` : ''
            }`
          : alerts === 'unsupported'
            ? floodWatchUnavailableReason
            : 'Turn on alerts to get a notification when a saved place reaches High risk.'}
      </ThemedText>

      {risks.length === 0 ? (
        <ThemedView type="backgroundElement" style={styles.row}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.rowText}>
            Save home, office or your commute’s worst junction: open a spot or search a place on the map, then tap Save.
          </ThemedText>
        </ThemedView>
      ) : (
        risks.map((risk) => (
          <Pressable
            key={risk.place.id}
            onPress={() => risk.worstSpot && onOpenSpot(risk.worstSpot.id)}
            onLongPress={() => confirmRemove(risk)}
            accessibilityRole="button"
            accessibilityHint="Opens the riskiest nearby spot on the map. Long-press to remove."
            style={({ pressed }) => pressed && { opacity: 0.7 }}>
            <ThemedView type="backgroundElement" style={styles.row}>
              <View style={styles.rowText}>
                <ThemedText type="smallBold">{risk.place.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {placeSummary(risk)}
                </ThemedText>
              </View>
              {risk.level ? (
                <RiskBadge level={risk.level} size="small" />
              ) : (
                <NoDataBadge label={hasData ? 'Watching' : 'No data'} />
              )}
              <Pressable
                onPress={() => confirmRemove(risk)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${risk.place.name}`}
                hitSlop={8}
                style={({ pressed }) => [styles.remove, pressed && { opacity: 0.5 }]}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  ✕
                </ThemedText>
              </Pressable>
            </ThemedView>
          </Pressable>
        ))
      )}

      <View style={styles.actions}>
        {places.length < MAX_SAVED_PLACES && (
          <Action label={busy === 'locate' ? 'Locating…' : 'Add my location'} onPress={addCurrentLocation} disabled={busy !== null} />
        )}
        {places.length > 0 && alerts !== 'unsupported' && (
          <>
            <Action label={busy === 'check' ? 'Checking…' : 'Check now'} onPress={check} disabled={busy !== null} />
            <Action label="Test alert" onPress={test} disabled={busy !== null} />
          </>
        )}
      </View>
    </View>
  );
}

function Action({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, (pressed || disabled) && { opacity: 0.5 }]}>
      <ThemedText type="linkPrimary">{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
  },
  heading: {
    fontSize: 17,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  remove: {
    paddingHorizontal: Spacing.one,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  action: {
    paddingVertical: Spacing.one,
  },
});
