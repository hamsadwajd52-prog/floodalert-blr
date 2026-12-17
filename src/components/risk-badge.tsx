import { StyleSheet, Text, View } from 'react-native';

import { RISK_STYLE } from '@/constants/risk-style';
import type { RiskLevel } from '@/lib/risk';

export function RiskBadge({ level, size = 'normal' }: { level: RiskLevel; size?: 'normal' | 'small' }) {
  const style = RISK_STYLE[level];
  return (
    <View
      style={[styles.badge, size === 'small' && styles.small, { backgroundColor: style.color }]}
      accessibilityLabel={`${style.label} risk`}>
      <Text style={[styles.text, size === 'small' && styles.smallText, { color: style.onColor }]}>
        {style.label}
      </Text>
    </View>
  );
}

export function NoDataBadge({ label = 'No data' }: { label?: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: '#868E96' }]} accessibilityLabel="Risk unknown">
      <Text style={[styles.text, { color: '#FFFFFF' }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  small: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
  },
  smallText: {
    fontSize: 12,
  },
});
