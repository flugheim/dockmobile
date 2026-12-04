import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsProvider, useSettings } from '../state/SettingsContext';
import { font } from '../theme';
import { useTheme } from '../theme/styles';

/** Fast splash-bakgrunn (brand-navy). Vises til innstillinger og fonter er klare. */
const SPLASH_BG = '#0b1d3a';

export default function RootLayout() {
  // JetBrainsMono Nerd Font brukes til både tekst og ikoner.
  const [fontsLoaded, fontError] = useFonts({
    [font.regular]: require('../../assets/fonts/JetBrainsMonoNerdFont-Regular.ttf'),
    [font.bold]: require('../../assets/fonts/JetBrainsMonoNerdFont-Bold.ttf'),
  });

  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <Root fontsLoaded={fontsLoaded} fontError={fontError} />
      </SettingsProvider>
    </SafeAreaProvider>
  );
}

function Root({ fontsLoaded, fontError }: { fontsLoaded: boolean; fontError: Error | null }) {
  const { ready } = useSettings();

  useEffect(() => {
    if (fontError) {
      // Ikonene er Nerd Font-glyfer, så uten fonten blir de uleselige. Logg
      // feilen så den er synlig i loggen, men la appen starte likevel.
      console.warn('[RootLayout] Fonter kunne ikke lastes:', fontError);
    }
  }, [fontError]);

  // Vent til lagrede innstillinger (inkl. tema) er lest, så vi slipper et
  // blink av feil tema. Fonter kan feile uten å blokkere oppstart.
  if (!ready || (!fontsLoaded && !fontError)) {
    return <View style={{ flex: 1, backgroundColor: SPLASH_BG }} />;
  }

  return <RootNavigator />;
}

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { t } = useSettings();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: font.bold, fontSize: 15 },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: t('nav_environments') }} />
        <Stack.Screen name="containers" options={{ title: t('nav_containers') }} />
        <Stack.Screen name="connect" options={{ headerShown: false }} />
        <Stack.Screen name="container/[id]" options={{ title: t('nav_container') }} />
        <Stack.Screen name="logs/[id]" options={{ title: t('nav_logs') }} />
        <Stack.Screen name="stacks" options={{ title: t('nav_stacks') }} />
        <Stack.Screen name="create-stack" options={{ title: t('nav_createStack') }} />
        <Stack.Screen name="settings" options={{ title: t('nav_settings') }} />
      </Stack>
    </>
  );
}
