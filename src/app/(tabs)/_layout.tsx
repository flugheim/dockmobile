import React from 'react';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { Icon, type IconName } from '../../components/Icon';
import { useSettings } from '../../state/SettingsContext';
import { font } from '../../theme';
import { useTheme } from '../../theme/styles';

/** Ikon for en fane, med samme Nerd Font-glyfer som resten av appen. */
const tabIcon = (name: IconName) => {
  function TabBarIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon name={name} size={size ?? 20} color={String(color)} />;
  }
  return TabBarIcon;
};

export default function TabsLayout() {
  const { t } = useSettings();
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: font.bold, fontSize: 15 },
        headerRightContainerStyle: { paddingRight: 12 },
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: font.regular, fontSize: 11 },
        tabBarItemStyle: { paddingVertical: 4 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('nav_environments'),
          headerTitle: t('overview_title'),
          tabBarIcon: tabIcon('server'),
        }}
      />
      <Tabs.Screen
        name="containers"
        options={{ title: t('nav_containers'), tabBarIcon: tabIcon('docker') }}
      />
      <Tabs.Screen
        name="stacks"
        options={{ title: t('nav_stacks'), tabBarIcon: tabIcon('layers') }}
      />
      <Tabs.Screen
        name="resources"
        options={{ title: t('nav_resources'), tabBarIcon: tabIcon('database') }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: t('nav_settings'), tabBarIcon: tabIcon('cog') }}
      />
    </Tabs>
  );
}
