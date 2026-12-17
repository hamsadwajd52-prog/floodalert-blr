import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { RISK_STYLE } from '@/constants/risk-style';
import { Spacing } from '@/constants/theme';
import { outlookMessage, rainOutlook } from '@/lib/outlook';
import { RISK_LEVELS } from '@/lib/risk';
import { modeSummary, useFlood } from '@/state/flood-context';

/** App title, current mode, a rain outlook and a count of spots at each risk level. */
export function StatusHeader() {
  const { mode, scenario, live, counts, hasData, reports } = useFlood();
  const showCounts = hasData || reports.length > 0;

  // Live mode only: on a dry day this tells users the green map is a real
  // all-clear, not missing data. Computed as of the last fetch (data refreshes
  // every 15 minutes), which keeps rendering pure.
  const outlook = useMemo(() => {
    if (mode !== 'live' || live.status !== 'ready') return null;
    const now = live.fetchedAt;
    const result = rainOutlook(live.series, now);
    return result ? outlookMessage(result, now) : null;
  }, [mode, live]);

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.row}>
        <ThemedText type="smallBold" style={styles.title}>
          FloodAlert BLR
        </ThemedText>
        <View style={[styles.modeDot, { backgroundColor: mode === 'live' ? '#2F9E44' : '#7048E8' }]} />
        <ThemedText type="small" themeColor="textSecondary" style={styles.mode} numberOfLines={1}>
          {modeSummary(mode, scenario, live)}
        </ThemedText>
      </View>

      {outlook && (
        <ThemedText type="small" themeColor="textSecondary">
          {outlook}
        </ThemedText>
      )}

      {showCounts && (
        <View style={styles.row}>
          {RISK_LEVELS.map((level) => (
            <View key={level} style={styles.count} accessibilityLabel={`${counts[level]} spots at ${RISK_STYLE[level].label} risk`}>
              <View style={[styles.swatch, { backgroundColor: RISK_STYLE[level].color }]} />
              <ThemedText type="small">
                {counts[level]} {RISK_STYLE[level].label}
              </ThemedText>
            </View>
          ))}
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: Spacing.three,
    rowGap: Spacing.one,
  },
  title: {
    fontSize: 17,
  },
  modeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: -Spacing.two,
  },
  mode: {
    flexShrink: 1,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});
