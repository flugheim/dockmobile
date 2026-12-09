import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Icon } from './Icon';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

interface Props {
  /** Navnet på gjeldende miljø. */
  name: string;
  onPress: () => void;
}

/**
 * Miljøvelgeren som sitter i navigasjonsheaderen på Containere og Stacker.
 * Trykk på navnet for å bytte miljø.
 */
export function EnvironmentSwitcher({ name, onPress }: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={10}
      onPress={onPress}
      style={styles.wrap}
      testID="env-switcher"
    >
      <View style={styles.inner}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Icon name="chevronDown" size={14} color={colors.accent} />
      </View>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    wrap: { maxWidth: 220 },
    inner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    name: { color: colors.text, fontSize: 15, fontWeight: '800' },
  });
