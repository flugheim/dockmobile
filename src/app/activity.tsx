import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { Button, EmptyState, ErrorBanner } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { SearchInput } from '../components/SearchInput';
import { Text } from '../components/Text';
import { useSettings } from '../state/SettingsContext';
import type { TransKey } from '../i18n/translations';
import type { ActivityEvent } from '../types';
import { alpha, radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';
import { formatEventTime } from '../utils/format';

const PAGE = 50;

type ColorRole = 'green' | 'red' | 'amber' | 'accent' | 'textDim' | 'textMuted';

/** Ikon og farge per Docker-hendelse (ukjente handlinger får info-ikon). */
const ACTION_VISUALS: Record<string, { icon: IconName; role: ColorRole }> = {
  create: { icon: 'plus', role: 'textDim' },
  start: { icon: 'play', role: 'green' },
  stop: { icon: 'stop', role: 'red' },
  die: { icon: 'stop', role: 'textDim' },
  kill: { icon: 'close', role: 'red' },
  restart: { icon: 'restart', role: 'accent' },
  pause: { icon: 'pause', role: 'amber' },
  unpause: { icon: 'play', role: 'green' },
  update: { icon: 'download', role: 'accent' },
  oom: { icon: 'warning', role: 'red' },
  health_status: { icon: 'shield-check', role: 'green' },
  destroy: { icon: 'trash', role: 'red' },
  rename: { icon: 'tag', role: 'textDim' },
  exec_create: { icon: 'terminal', role: 'textDim' },
  exec_start: { icon: 'terminal', role: 'textDim' },
  exec_die: { icon: 'terminal', role: 'textDim' },
  attach: { icon: 'link', role: 'textDim' },
  detach: { icon: 'link', role: 'textDim' },
};

const ACTION_LABEL_KEYS: Record<string, TransKey> = {
  create: 'act_create',
  start: 'act_start',
  stop: 'act_stop',
  die: 'act_die',
  kill: 'act_kill',
  restart: 'act_restart',
  pause: 'act_pause',
  unpause: 'act_unpause',
  update: 'act_update',
  oom: 'act_oom',
  health_status: 'act_health',
  destroy: 'act_destroy',
  rename: 'act_rename',
};

export default function ActivityScreen() {
  const { client, settings, status, t, lang } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const params = useLocalSearchParams<{ containerName?: string }>();

  const initialQuery = typeof params.containerName === 'string' ? params.containerName : '';
  const envId = settings?.envId ?? null;

  const [query, setQuery] = useState(initialQuery);
  // Serveren filtrerer på containernavn, så vi venter litt etter siste tastetrykk.
  const [appliedQuery, setAppliedQuery] = useState(initialQuery.trim());
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setAppliedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const loadFirst = useCallback(
    async (mode: 'init' | 'refresh' = 'init') => {
      if (!client) return;
      if (mode === 'init') setLoading(true);
      try {
        const res = await client.getActivity({
          envId,
          containerName: appliedQuery || undefined,
          limit: PAGE,
        });
        setEvents(res.events);
        setTotal(res.total);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [client, envId, appliedQuery],
  );

  useFocusEffect(
    useCallback(() => {
      void loadFirst('init');
    }, [loadFirst]),
  );

  async function loadMore() {
    if (!client || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await client.getActivity({
        envId,
        containerName: appliedQuery || undefined,
        limit: PAGE,
        offset: events.length,
      });
      setEvents((prev) => {
        const seen = new Set(prev.map((e) => e.id));
        return [...prev, ...res.events.filter((e) => !seen.has(e.id))];
      });
      setTotal(res.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingMore(false);
    }
  }

  const actionLabel = useCallback(
    (action: string) => {
      const key = ACTION_LABEL_KEYS[action];
      return key ? t(key) : action.replace(/_/g, ' ');
    },
    [t],
  );

  const countText = useMemo(
    () => (total === 1 ? t('activity_count_one', { n: 1 }) : t('activity_count_other', { n: total })),
    [total, t],
  );

  if (status === 'disconnected') {
    return <Redirect href="/connect" />;
  }

  if (loading && events.length === 0) {
    return (
      <View style={[styles.flex, styles.center]}>
        <Text style={styles.muted}>{t('detail_loading')}</Text>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <SearchInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('search_containers')}
        testID="search-activity"
      />
      <Text style={styles.count}>{countText}</Text>

      {error ? <ErrorBanner message={error} onRetry={() => void loadFirst('init')} /> : null}

      <FlatList
        data={events}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadFirst('refresh');
            }}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          appliedQuery ? (
            <EmptyState title={t('search_noResults')} icon="search" />
          ) : (
            <EmptyState
              title={t('activity_empty')}
              hint={t('activity_emptyHint')}
              icon="clock"
            />
          )
        }
        ListFooterComponent={
          events.length < total ? (
            <Button
              label={t('activity_loadMore')}
              variant="secondary"
              small
              loading={loadingMore}
              onPress={() => void loadMore()}
              style={styles.more}
              testID="activity-load-more"
            />
          ) : null
        }
        renderItem={({ item }) => {
          const visual = ACTION_VISUALS[item.action] ?? { icon: 'info' as IconName, role: 'textDim' as ColorRole };
          const color = colors[visual.role];
          return (
            <View style={styles.row}>
              <View
                style={[
                  styles.iconWrap,
                  { backgroundColor: alpha(color, 0.14), borderColor: alpha(color, 0.5) },
                ]}
              >
                <Icon name={visual.icon} size={13} color={color} />
              </View>
              <View style={styles.rowText}>
                <Text style={styles.container} numberOfLines={1}>
                  {item.containerName || item.containerId}
                </Text>
                <Text style={[styles.action, { color }]} numberOfLines={1}>
                  {actionLabel(item.action)}
                </Text>
              </View>
              <Text style={styles.time}>{formatEventTime(item.timestamp, lang)}</Text>
            </View>
          );
        }}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.bg },
    center: { alignItems: 'center', justifyContent: 'center' },
    muted: { color: colors.textDim },
    count: {
      color: colors.textMuted,
      fontSize: 10.5,
      paddingHorizontal: 12,
      paddingTop: 6,
      paddingBottom: 2,
    },
    list: { paddingHorizontal: 12, paddingBottom: 24 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: 9,
      paddingVertical: 7,
      marginBottom: 5,
    },
    iconWrap: {
      width: 26,
      height: 26,
      borderRadius: radius.sm,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowText: { flex: 1, gap: 1 },
    container: { color: colors.text, fontSize: 12.5, fontWeight: '700' },
    action: { fontSize: 10.5, fontWeight: '600' },
    time: { color: colors.textMuted, fontSize: 10 },
    more: { alignSelf: 'center', marginTop: 6 },
  });
