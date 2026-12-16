import { useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import type { FloodSpot } from '@/data/flood-spots';
import { useTheme } from '@/hooks/use-theme';
import { matchSpots } from '@/lib/search';

type Props = {
  spots: readonly FloodSpot[];
  onSelectSpot: (id: string) => void;
  /** Free-text search for a place that is not a known spot. */
  onSearchPlace: (query: string) => Promise<void>;
};

export function SearchBar({ spots, onSelectSpot, onSearchPlace }: Props) {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [searching, setSearching] = useState(false);

  const matches = matchSpots(query, spots);
  const trimmed = query.trim();
  const showResults = focused && trimmed.length > 0;

  function pickSpot(id: string) {
    Keyboard.dismiss();
    setQuery('');
    onSelectSpot(id);
  }

  async function searchPlace() {
    if (!trimmed || searching) return;
    Keyboard.dismiss();
    setSearching(true);
    try {
      await onSearchPlace(trimmed);
      setQuery('');
    } finally {
      setSearching(false);
    }
  }

  return (
    <View>
      <ThemedView type="backgroundElement" style={styles.bar}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={searchPlace}
          placeholder="Search an area, road or junction"
          placeholderTextColor={theme.textSecondary}
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.input, { color: theme.text }]}
          accessibilityLabel="Search for a place"
        />
        {searching ? (
          <ActivityIndicator color={theme.text} />
        ) : query.length > 0 ? (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              ✕
            </ThemedText>
          </Pressable>
        ) : null}
      </ThemedView>

      {showResults && (
        <ThemedView type="backgroundElement" style={styles.results}>
          {matches.map((spot) => (
            <Pressable
              key={spot.id}
              onPress={() => pickSpot(spot.id)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
              <ThemedText type="smallBold">{spot.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {spot.area} · flood-prone spot
              </ThemedText>
            </Pressable>
          ))}
          <Pressable
            onPress={searchPlace}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
            <ThemedText type="smallBold">Search the map for “{trimmed}”</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Any area, road or landmark in Bengaluru
            </ThemedText>
          </Pressable>
        </ThemedView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    minHeight: 44,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: Spacing.two,
  },
  results: {
    marginTop: Spacing.two,
    borderRadius: Spacing.three,
    paddingVertical: Spacing.one,
  },
  row: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.half,
  },
});
