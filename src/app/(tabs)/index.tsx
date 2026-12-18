import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { Redirect, useNavigation, useRouter, useFocusEffect } from 'expo-router';
import { DockhandClient } from '../../api/client';
import { EnvironmentCard } from '../../components/EnvironmentCard';
import { Text } from '../../components/Text';
import { EmptyState, ErrorBanner, IconButton } from '../../components/ui';
import { useSettings } from '../../state/SettingsContext';
import type { DockhandEnvironment, EnvironmentOverview } from '../../types';
import { radius } from '../../theme';
import type { Palette } from '../../theme/palettes';
import { useTheme, useThemedStyles } from '../../theme/styles';

export default function EnvironmentsDashboardScreen() {
  const {
    settings,
    status,
    environments,
    selectEnvironment,
    t,
    refreshEnvironments,
  } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const navigation = useNavigation();

  const [overviews, setOverviews] = useState<Record<string, EnvironmentOverview>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  /**
   * Henter status (containere + oppdateringer) for et spesifikt miljø.
   */
  const fetchEnvOverview = useCallback(
    async (env: DockhandEnvironment, currentSettings: typeof settings): Promise<EnvironmentOverview> => {
      if (!currentSettings) {
        return {
          environment: env,
          totalContainers: 0,
          runningContainers: 0,
          stoppedContainers: 0,
          updatesAvailable: 0,
          loading: false,
          error: 'Not connected',
        };
      }

      try {
        const client = new DockhandClient({
          baseUrl: currentSettings.baseUrl,
          token: currentSettings.token,
          envId: env.id,
          timeoutMs: 12000,
        });

        const [list, pending] = await Promise.all([
          client.getContainers(),
          client.getPendingUpdates().catch(() => []),
        ]);

        const pendingIds = new Set(pending.map((c) => c.id));
        for (const c of list) {
          if (c.updateAvailable) pendingIds.add(c.id);
        }

        const totalContainers = list.length;
        const runningContainers = list.filter((c) => c.state === 'running').length;
        const stoppedContainers = list.filter((c) => c.state !== 'running').length;
        const updatesAvailable = list.filter((c) => pendingIds.has(c.id)).length;

        return {
          environment: env,
          totalContainers,
          runningContainers,
          stoppedContainers,
          updatesAvailable,
          loading: false,
          error: null,
        };
      } catch (e) {
        return {
          environment: env,
          totalContainers: 0,
          runningContainers: 0,
          stoppedContainers: 0,
          updatesAvailable: 0,
          loading: false,
          error: e instanceof Error ? e.message : String(e),
        };
      }
    },
    [],
  );

  const inFlightRef = useRef(false);
  const environmentsRef = useRef(environments);
  const settingsRef = useRef(settings);
  useEffect(() => {
    environmentsRef.current = environments;
  }, [environments]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  /**
   * Laster overviews for alle kjente miljøer.
   */
  const loadAll = useCallback(
    async (showRefreshIndicator = false, envs?: DockhandEnvironment[]) => {
      const currentEnvs = envs && envs.length > 0 ? envs : environmentsRef.current;
      const currentSettings = settingsRef.current;
      if (!currentSettings || currentEnvs.length === 0) return;
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      if (showRefreshIndicator) setRefreshing(true);

      try {
        const results = await Promise.all(
          currentEnvs.map((env: DockhandEnvironment) => fetchEnvOverview(env, currentSettings)),
        );

        const newMap: Record<string, EnvironmentOverview> = {};
        for (const res of results) {
          newMap[res.environment.id] = res;
        }
        setOverviews(newMap);
        setGlobalError(null);
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : String(err));
      } finally {
        inFlightRef.current = false;
        setRefreshing(false);
      }
    },
    [fetchEnvOverview],
  );

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const fresh = await refreshEnvironments();
        await loadAll(false, fresh);
      })();
    }, [refreshEnvironments, loadAll]),
  );

  // Periodisk auto-refresh hvert 30. sekund, kun mens skjermen er synlig
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(() => {
        void loadAll(false);
      }, 30000);
      return () => clearInterval(timer);
    }, [loadAll]),
  );

  // Beregn totale summerte tall på tvers av alle miljøer
  const totals = useMemo(() => {
    let totalStopped = 0;
    let totalRunning = 0;
    let totalUpdates = 0;
    let totalContainers = 0;

    for (const ov of Object.values(overviews)) {
      if (!ov.error) {
        totalStopped += ov.stoppedContainers;
        totalRunning += ov.runningContainers;
        totalUpdates += ov.updatesAvailable;
        totalContainers += ov.totalContainers;
      }
    }

    return { totalStopped, totalRunning, totalUpdates, totalContainers };
  }, [overviews]);

  const handleSelectEnv = async (env: DockhandEnvironment) => {
    await selectEnvironment(env);
    router.navigate('/containers');
  };

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <IconButton
          icon="clock"
          size={16}
          accessibilityLabel={t('nav_activity')}
          onPress={() => router.push('/activity')}
          variant="ghost"
          testID="open-activity"
        />
      ),
    });
  }, [navigation, router, t]);

  if (status === 'disconnected') {
    return <Redirect href="/connect" />;
  }

  const items = environments.map((env) => {
    return (
      overviews[env.id] ?? {
        environment: env,
        totalContainers: 0,
        runningContainers: 0,
        stoppedContainers: 0,
        updatesAvailable: 0,
        loading: true,
        error: null,
      }
    );
  });

  return (
    <View style={styles.flex}>
      {/* Kompakt oppsummering av alle miljøer */}
      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <Text style={[styles.metricNumber, { color: colors.green }]}>{totals.totalRunning}</Text>
          <Text style={styles.metricLabel} numberOfLines={1}>
            {t('overview_runningTotal')}
          </Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metric}>
          <Text
            style={[
              styles.metricNumber,
              { color: totals.totalStopped > 0 ? colors.red : colors.textDim },
            ]}
          >
            {totals.totalStopped}
          </Text>
          <Text style={styles.metricLabel} numberOfLines={1}>
            {t('overview_stoppedTotal')}
          </Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metric}>
          <Text
            style={[
              styles.metricNumber,
              { color: totals.totalUpdates > 0 ? colors.amber : colors.textDim },
            ]}
          >
            {totals.totalUpdates}
          </Text>
          <Text style={styles.metricLabel} numberOfLines={1}>
            {t('overview_updatesTotal')}
          </Text>
        </View>
      </View>

      {/* Miljøtelling */}
      <Text style={styles.listMeta}>
        {environments.length === 1
          ? t('overview_envCount_one')
          : t('overview_envCount_other', { n: environments.length })}
      </Text>

      {globalError ? (
        <ErrorBanner message={globalError} onRetry={() => void loadAll(true)} />
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.environment.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void refreshEnvironments().then(() => {
                void loadAll(true);
              });
            }}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title={t('env_empty')}
            hint={t('empty_containersHint')}
          />
        }
        renderItem={({ item }) => (
          <EnvironmentCard
            overview={item}
            isActive={settings?.envId === item.environment.id}
            onPress={() => void handleSelectEnv(item.environment)}
          />
        )}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginTop: 10,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  metric: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1 },
  metricDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.border },
  metricNumber: {
    fontSize: 18,
    fontWeight: '800',
  },
  metricLabel: {
    fontSize: 10.5,
    color: colors.textDim,
    fontWeight: '600',
  },
  listMeta: {
    color: colors.textMuted,
    fontSize: 10.5,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 4,
  },
  list: {
    paddingHorizontal: 12,
    paddingBottom: 16,
  },
});
