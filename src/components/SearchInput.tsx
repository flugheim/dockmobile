import React from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon } from './Icon';
import { useSettings } from '../state/SettingsContext';
import { font, radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

interface Props {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  testID?: string;
}

/** Kompakt søkefelt med ikon og tømmeknapp, delt av lister og aktivitetsloggen. */
export function SearchInput({ value, onChangeText, placeholder, testID }: Props) {
  const { t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.wrap}>
      <Icon name="search" size={13} color={colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={placeholder}
        testID={testID}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('common_clear')}
          testID={testID ? `${testID}-clear` : undefined}
          style={styles.clear}
        >
          <Icon name="close" size={13} color={colors.textDim} />
        </Pressable>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.sm,
      paddingHorizontal: 8,
      height: 32,
      marginHorizontal: 12,
      marginTop: 6,
    },
    input: {
      flex: 1,
      color: colors.text,
      fontSize: 12,
      fontFamily: font.regular,
      paddingVertical: 0,
      paddingHorizontal: 0,
    },
    clear: { padding: 2 },
  });
