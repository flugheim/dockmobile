import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
  Linking,
} from 'react-native';
import { Redirect, useNavigation, useRouter, useFocusEffect } from 'expo-router';

import { ContainerCard } from '../../components/ContainerCard';
import { ConfirmDeleteModal } from '../../components/ConfirmDeleteModal';
import { useDialog } from '../../components/Dialog';
import { EnvironmentPicker } from '../../components/EnvironmentPicker';
import { EnvironmentSwitcher } from '../../components/EnvironmentSwitcher';
import { SearchInput } from '../../components/SearchInput';
import { HostInfoModal } from '../../components/HostInfoModal';
import { Button, EmptyState, ErrorBanner, IconButton } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { Text } from '../../components/Text';
import { useSettings } from '../../state/SettingsContext';
import { useContainerStats } from '../../state/useLiveStats';
import type { TransKey } from '../../i18n/translations';
import type { Container, DockhandEnvironment } from '../../types';
import { alpha, radius } from '../../theme';
import type { Palette } from '../../theme/palettes';
import { useTheme, useThemedStyles } from '../../theme/styles';
import { releaseNotesUrl } from '../../utils/releaseNotes';

type Filter = 'all' | 'running' | 'stopped' | 'updates';

const FILTERS: { key: Filter; labelKey: TransKey }[] = [
  { key: 'all', labelKey: 'filter_all' },
  { key: 'running', labelKey: 'filter_running' },
  { key: 'stopped', labelKey: 'filter_stopped' },
  { key: 'updates', labelKey: 'filter_updates' },
];

export default function ContainersScreen() {
  const { client, settings, status, environments, selectEnvironment, t, lang, refreshEnvironments } =
    useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const navigation = useNavigation();
  const dialog = useDialog();

  const containerStats = useContainerStats();

  const [containers, setContainers] = useState<Container[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updatingAll, setUpdatingAll] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [environmentsLoading, setEnvironmentsLoading] = useState(false);

  /** Åpner miljøvelgeren og henter fersk miljøliste mens den vises. */
  const openEnvironmentPicker = useCallback(() => {
    setPickerOpen(true);
    setEnvironmentsLoading(true);
    void refreshEnvironments().finally(() => setEnvironmentsLoading(false));
  }, [refreshEnvironments]);
  const [infoOpen, setInfoOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Container | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const currentEnv = environments.find((e) => e.id === settings?.envId) ?? environments[0] ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const bySearch = q
      ? containers.filter(
          (c) => c.name.toLowerCase().includes(q) || c.image.toLowerCase().includes(q),
        )
      : containers;
    switch (filter) {
      case 'running':
        return bySearch.filter((c) => c.state === 'running');
      case 'stopped':
        return bySearch.filter((c) => c.state !== 'running');
      case 'updates':
        return bySearch.filter((c) => c.updateAvailable);
      default:
        return bySearch;
    }
  }, [containers, filter, query]);

  const withUpdates = useMemo(() => containers.filter((c) => c.updateAvailable), [containers]);

  const load = useCallback(
    async (mode: 'init' | 'refresh' = 'init') => {
      if (!client) return;
      if (mode === 'init') setLoading(true);
      try {
        const [list, pending] = await Promise.all([
          client.getContainers(),
          client.getPendingUpdates().catch(() => []),
        ]);
        const pendingIds = new Set(pending.map((c) => c.id));
        for (const c of list) {
          if (c.updateAvailable) pendingIds.add(c.id);
        }
        setContainers(
          list.map((c) => ({
            ...c,
            updateAvailable: c.updateAvailable || pendingIds.has(c.id),
          })),
        );
        setError(null);
        setLastUpdated(new Date());
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [client],
  );

  useFocusEffect(
    useCallback(() => {
      void load('init');
    }, [load]),
  );

  const checkForUpdates = useCallback(async () => {
    if (!client) return;
    setCheckingUpdates(true);
    try {
      const pending = await client.getPendingUpdates();
      const pendingIds = new Set(pending.map((c) => c.id));
      for (const c of containers) {
        if (c.updateAvailable) pendingIds.add(c.id);
      }
      setContainers((prev) =>
        prev.map((c) => ({
          ...c,
          updateAvailable: pendingIds.has(c.id),
        })),
      );
    } catch (e) {
      dialog.alert({ title: t('actionFailed'), message: e instanceof Error ? e.message : String(e), tone: 'error' });
    } finally {
      setCheckingUpdates(false);
    }
  }, [client, containers, t, dialog]);

  async function updateContainers(ids: string[]) {
    if (!client) return;
    setUpdatingAll(true);
    try {
      await client.updateContainers(ids);
      void load('refresh');
    } catch (e) {
      dialog.alert({ title: t('actionFailed'), message: e instanceof Error ? e.message : String(e), tone: 'error' });
    } finally {
      setUpdatingAll(false);
    }
  }

  function confirmUpdateAll() {
    dialog.confirm({
      title: t('confirmUpdateAllTitle'),
      message:
        withUpdates.length === 1
          ? t('confirmUpdateAll_one')
          : t('confirmUpdateAll_other', { n: withUpdates.length }),
      confirmLabel: t('updateAll'),
      destructive: true,
      onConfirm: () => void updateContainers(withUpdates.map((c) => c.id)),
    });
  }

  async function onSelectEnvironment(env: DockhandEnvironment) {
    setPickerOpen(false);
    setContainers([]);
    setQuery('');
    setLoading(true);
    await selectEnvironment(env);
  }

  async function handleDeleteContainer() {
    if (!client || !deleteTarget) return;
    setDeleteBusy(true);
    try {
      await client.deleteContainer(deleteTarget.id);
      setDeleteTarget(null);
      void load('refresh');
    } catch (e) {
      dialog.alert({ title: t('actionFailed'), message: e instanceof Error ? e.message : String(e), tone: 'error' });
    } finally {
      setDeleteBusy(false);
    }
  }

  function runAction(id: string, action: () => Promise<void>) {
    setBusyId(id);
    action()
      .then(() => {
        setTimeout(() => void load('refresh'), 1200);
      })
      .catch((e) => {
        dialog.alert({ title: t('actionFailed'), message: e instanceof Error ? e.message : String(e), tone: 'error' });
      })
      .finally(() => {
        setBusyId(null);
      });
  }

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <EnvironmentSwitcher
          name={settings?.envName ?? t('list_envFallback')}
          onPress={openEnvironmentPicker}
        />
      ),
      headerRight: () => (
        <View style={styles.headerActions}>
          <IconButton
            icon="info"
            size={16}
            accessibilityLabel={t('hostInfo_title')}
            onPress={() => setInfoOpen(true)}
            variant="ghost"
            testID="info-button"
          />
          {checkingUpdates ? (
            <ActivityIndicator size="small" color={colors.text} style={styles.headerSpinner} />
          ) : (
            <IconButton
              icon="refresh"
              size={16}
              accessibilityLabel={t('list_check')}
              onPress={() => void checkForUpdates()}
              variant="ghost"
              testID="check-updates"
            />
          )}
        </View>
      ),
    });
  }, [
    navigation,
    settings?.envName,
    openEnvironmentPicker,
    checkingUpdates,
    checkForUpdates,
    colors.text,
    styles,
    t,
  ]);


  if (status === 'disconnected') {
    return <Redirect href="/connect" />;
  }

  if (loading && containers.length === 0) {
    return (
      <View style={[styles.flex, styles.center]}>
        <Text style={styles.muted}>{t('list_loading')}</Text>
      </View>
    );
  }

  const timeLocale = lang === 'nb' ? 'nb-NO' : 'en-GB';

  return (
    <View style={styles.flex}>
      <EnvironmentPicker
        visible={pickerOpen}
        environments={environments}
        currentEnvId={settings?.envId ?? null}
        loading={environmentsLoading}
        onSelect={(env) => void onSelectEnvironment(env)}
        onClose={() => setPickerOpen(false)}
      />

      <HostInfoModal visible={infoOpen} environment={currentEnv} onClose={() => setInfoOpen(false)} />

      <SearchInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('search_containers')}
        testID="search-containers"
      />

      {lastUpdated ? (
        <Text style={styles.updated}>
          {t('list_updatedAt', {
            time: lastUpdated.toLocaleTimeString(timeLocale, { hour: '2-digit', minute: '2-digit' }),
          })}
        </Text>
      ) : null}

      {withUpdates.length > 0 ? (
        <View style={styles.updateBanner}>
          <Icon name="download" size={16} color={colors.amber} />
          <Text style={styles.updateBannerText} numberOfLines={1}>
            {withUpdates.length === 1
              ? t('bannerShort_one')
              : t('bannerShort_other', { n: withUpdates.length })}
          </Text>
          <Button
            label={t('updateAll')}
            icon="download"
            small
            loading={updatingAll}
            onPress={confirmUpdateAll}
            testID="update-all"
          />
        </View>
      ) : null}

      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Button
            key={f.key}
            label={t(f.labelKey)}
            variant={filter === f.key ? 'primary' : 'secondary'}
            small
            onPress={() => setFilter(f.key)}
          />
        ))}
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => void load('refresh')} /> : null}

      <FlatList
        data={filtered}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load('refresh')}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          query.trim() ? (
            <EmptyState title={t('search_noResults')} icon="search" />
          ) : (
            <EmptyState
              title={filter === 'updates' ? t('empty_updates') : t('empty_containers')}
              hint={
                filter === 'updates' ? t('empty_updatesHint') : t('empty_containersHint')
              }
              icon={filter === 'updates' ? 'download' : 'cube'}
            />
          )
        }
        renderItem={({ item }) => {
          const notesUrl = releaseNotesUrl(item.image);
          return (
            <ContainerCard
            container={item}
            stats={containerStats[item.id]}
            busy={busyId === item.id}
            onPress={() => router.push(`/container/${item.id}`)}
            onStart={() => void runAction(item.id, () => client!.startContainer(item.id))}
            onStop={() => {
              dialog.confirm({
                title: t('confirmStopTitle', { name: item.name }),
                message: t('confirmStopMessage'),
                confirmLabel: t('common_stop'),
                destructive: true,
                onConfirm: () => void runAction(item.id, () => client!.stopContainer(item.id)),
              });
            }}
            onRestart={() => void runAction(item.id, () => client!.restartContainer(item.id))}
            onUpdate={() => void updateContainers([item.id])}
            onReleaseNotes={
              notesUrl
                ? () => void Linking.openURL(notesUrl).catch(() => dialog.alert({ title: t('actionFailed'), tone: 'error' }))
                : undefined
            }
            onDelete={() => setDeleteTarget(item)}
          />
          );
        }}
      />

      <ConfirmDeleteModal
        visible={!!deleteTarget}
        expectedName={deleteTarget?.name ?? ''}
        title={t('delete_containerTitle')}
        message={t('delete_containerMessage')}
        busy={deleteBusy}
        onConfirm={() => void handleDeleteContainer()}
        onCancel={() => setDeleteTarget(null)}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  muted: { color: colors.textDim },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerSpinner: { paddingHorizontal: 8 },
  updated: { color: colors.textMuted, fontSize: 11, paddingHorizontal: 12, paddingBottom: 4 },
  updateBanner: {
    marginHorizontal: 12,
    marginTop: 3,
    padding: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: alpha(colors.amber, 0.5),
    backgroundColor: alpha(colors.amber, 0.1),
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  updateBannerText: { color: colors.text, flex: 1, fontSize: 11, fontWeight: '600' },
  filters: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexWrap: 'wrap',
  },
  list: { paddingHorizontal: 12, paddingBottom: 16 },
});
