import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { RISK_STYLE } from '@/constants/risk-style';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { BURST_MM_PER_HOUR, LEVEL_THRESHOLDS, RISK_LEVELS, VULNERABILITY_FACTOR } from '@/lib/risk';
import { useFlood, type Mode, type Scenario } from '@/state/flood-context';

const PRESETS: { name: string; description: string; scenario: Scenario }[] = [
  { name: 'Light shower', description: '5 mm/h for 1 hour', scenario: { mmPerHour: 5, hours: 1 } },
  { name: 'Steady rain', description: '10 mm/h for 2 hours', scenario: { mmPerHour: 10, hours: 2 } },
  { name: 'Heavy evening storm', description: '25 mm/h for 2 hours', scenario: { mmPerHour: 25, hours: 2 } },
  { name: 'Extreme cloudburst', description: '50 mm/h for 2 hours', scenario: { mmPerHour: 50, hours: 2 } },
];

const MAX_MM_PER_HOUR = 100;
const MM_STEP = 5;
const MAX_HOURS = 3;

export default function SimulateScreen() {
  const { mode, setMode, scenario, setScenario, counts } = useFlood();

  function applyPreset(next: Scenario) {
    setScenario(next);
    setMode('simulate');
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">What if it rains?</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Try a storm and see which spots would flood. It’s handy when the sky is clear and you want to see how
            the app behaves in a real downpour.
          </ThemedText>

          <ModeSwitch mode={mode} onChange={setMode} />

          <Section title="Presets">
            {PRESETS.map((preset) => {
              const active =
                mode === 'simulate' &&
                preset.scenario.mmPerHour === scenario.mmPerHour &&
                preset.scenario.hours === scenario.hours;
              return (
                <Pressable
                  key={preset.name}
                  onPress={() => applyPreset(preset.scenario)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}>
                  <ThemedView
                    type={active ? 'backgroundSelected' : 'backgroundElement'}
                    style={styles.preset}>
                    <ThemedText type="smallBold">{preset.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {preset.description}
                    </ThemedText>
                  </ThemedView>
                </Pressable>
              );
            })}
          </Section>

          <Section title="Custom storm">
            <Stepper
              label="Intensity"
              value={`${scenario.mmPerHour} mm/h`}
              onDecrease={() => applyPreset({ ...scenario, mmPerHour: Math.max(0, scenario.mmPerHour - MM_STEP) })}
              onIncrease={() =>
                applyPreset({ ...scenario, mmPerHour: Math.min(MAX_MM_PER_HOUR, scenario.mmPerHour + MM_STEP) })
              }
            />
            <Stepper
              label="Duration"
              value={`${scenario.hours} h`}
              onDecrease={() => applyPreset({ ...scenario, hours: Math.max(1, scenario.hours - 1) })}
              onIncrease={() => applyPreset({ ...scenario, hours: Math.min(MAX_HOURS, scenario.hours + 1) })}
            />
          </Section>

          {mode === 'simulate' && (
            <ThemedView type="backgroundElement" style={styles.result}>
              <ThemedText type="smallBold">Result</ThemedText>
              <View style={styles.resultRow}>
                {RISK_LEVELS.map((level) => (
                  <View key={level} style={styles.resultItem}>
                    <ThemedText type="subtitle" style={{ color: RISK_STYLE[level].color }}>
                      {counts[level]}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {RISK_STYLE[level].label}
                    </ThemedText>
                  </View>
                ))}
              </View>
              <Pressable onPress={() => router.navigate('/')} accessibilityRole="button">
                <ThemedText type="linkPrimary">See it on the map →</ThemedText>
              </Pressable>
            </ThemedView>
          )}

          <Section title="How risk is worked out">
            <ThemedText type="small" themeColor="textSecondary">
              Each spot gets a score: rain in the last 3 hours plus rain forecast for the next 3 hours, multiplied by
              how flood-prone the spot is (×{VULNERABILITY_FACTOR[1]}, ×{VULNERABILITY_FACTOR[2]} or ×
              {VULNERABILITY_FACTOR[3]}).
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Moderate from {LEVEL_THRESHOLDS.moderate} mm, High from {LEVEL_THRESHOLDS.high} mm, Severe from{' '}
              {LEVEL_THRESHOLDS.severe} mm. A burst of {BURST_MM_PER_HOUR} mm or more in one hour raises the level one
              step, because drains can’t keep up with short, intense rain.
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              This is a simple rule of thumb, not an official forecast. Always follow advice from the authorities.
            </ThemedText>
          </Section>

          <Pressable onPress={() => Linking.openURL('https://open-meteo.com/')} accessibilityRole="link">
            <ThemedText type="small" themeColor="textSecondary" style={styles.attribution}>
              Live rainfall data by Open-Meteo.com (CC BY 4.0)
            </ThemedText>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  const options: { value: Mode; label: string }[] = [
    { value: 'live', label: 'Live rainfall' },
    { value: 'simulate', label: 'Simulation' },
  ];
  return (
    <ThemedView type="backgroundElement" style={styles.switch} accessibilityRole="radiogroup">
      {options.map((option) => {
        const active = option.value === mode;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            style={styles.switchOption}>
            <ThemedView type={active ? 'backgroundSelected' : 'backgroundElement'} style={styles.switchInner}>
              <ThemedText type={active ? 'smallBold' : 'small'}>{option.label}</ThemedText>
            </ThemedView>
          </Pressable>
        );
      })}
    </ThemedView>
  );
}

function Stepper({
  label,
  value,
  onDecrease,
  onIncrease,
}: {
  label: string;
  value: string;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  const theme = useTheme();
  return (
    <ThemedView type="backgroundElement" style={styles.stepper}>
      <ThemedText type="small" style={styles.stepperLabel}>
        {label}
      </ThemedText>
      <StepButton symbol="−" accessibilityLabel={`Decrease ${label}`} onPress={onDecrease} color={theme.text} />
      <ThemedText type="smallBold" style={styles.stepperValue} accessibilityLiveRegion="polite">
        {value}
      </ThemedText>
      <StepButton symbol="+" accessibilityLabel={`Increase ${label}`} onPress={onIncrease} color={theme.text} />
    </ThemedView>
  );
}

function StepButton({
  symbol,
  accessibilityLabel,
  onPress,
  color,
}: {
  symbol: string;
  accessibilityLabel: string;
  onPress: () => void;
  color: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={({ pressed }) => [styles.stepButton, { borderColor: color }, pressed && { opacity: 0.5 }]}>
      <ThemedText type="smallBold">{symbol}</ThemedText>
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
        {title.toUpperCase()}
      </ThemedText>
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
  section: {
    gap: Spacing.two,
  },
  sectionTitle: {
    letterSpacing: 0.5,
  },
  switch: {
    flexDirection: 'row',
    borderRadius: Spacing.three,
    padding: Spacing.one,
  },
  switchOption: {
    flex: 1,
  },
  switchInner: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  preset: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: Spacing.three,
    gap: Spacing.three,
  },
  stepperLabel: {
    flex: 1,
  },
  stepperValue: {
    minWidth: 64,
    textAlign: 'center',
  },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  result: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
    gap: Spacing.two,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  resultItem: {
    alignItems: 'center',
  },
  attribution: {
    textAlign: 'center',
  },
});
