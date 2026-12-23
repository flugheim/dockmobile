import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Redirect, useFocusEffect, useNavigation } from 'expo-router';

import { ConfirmDeleteModal } from '../../components/ConfirmDeleteModal';
import { useDialog } from '../../components/Dialog';
import { EnvironmentPicker } from '../../components/EnvironmentPicker';
import { EnvironmentSwitcher } from '../../components/EnvironmentSwitcher';
import { SearchInput } from '../../components/SearchInput';
import { Button, EmptyState, ErrorBanner, IconButton } from '../../components/ui';
import { Text } from '../../components/Text';
import { useSettings } from '../../state/SettingsContext';
import type { DockerImage, DockerNetwork, DockerVolume, DockhandEnvironment } from '../../types';
import type { TransKey } from '../../i18n/translations';
import { radius } from '../../theme';
import type { Palette } from '../../theme/palettes';
import { useTheme, useThemedStyles } from '../../theme/styles';
import { formatBytes, formatShortDate } from '../../utils/format';

type Kind = 'images' | 'volumes' | 'networks';

const KINDS: { key: Kind; labelKey: TransKey }[] = [
  { key: 'images', labelKey: 'res_images' },
  { key: 'volumes', labelKey: 'res_volumes' },
  { key: 'networks', labelKey: 'res_networks' },
];

const TITLE_KEYS: Record<Kind, TransKey> = {
  images: 'res_pruneImagesTitle',
  volumes: 'res_pruneVolumesTitle',
  networks: 'res_pruneNetworksTitle',
};

const MESSAGE_KEYS: Record<Kind, TransKey> = {
  images: 'res_pruneImagesMessage',
  volumes: 'res_pruneVolumesMessage',
  networks: 'res_pruneNetworksMessage',
};

const PRUNE_LABEL_KEYS: Record<Kind, TransKey> = {
  images: 'res_pruneImages',
  volumes: 'res_pruneVolumes',
  networks: 'res_pruneNetworks',
};

const DELETE_TITLE_KEYS: Record<Kind, TransKey> = {
  images: 'res_deleteImageTitle',
  volumes: 'res_deleteVolumeTitle',
  networks: 'res_deleteNetworkTitle',
};

const DELETE_MESSAGE_KEYS: Record<Kind, TransKey> = {
  images: 'res_deleteImageMessage',
  volumes: 'res_deleteVolumeMessage',
  networks: 'res_deleteNetworkMessage',
};

const EMPTY_KEYS: Record<Kind, TransKey> = {
  images: 'res_imagesEmpty',
  volumes: 'res_volumesEmpty',
  networks: 'res_networksEmpty',
};

interface RowModel {
  key: string;
  title: string;
  subtitle: string;
  deleteKind: Kind;
  /** Id/navn som sendes til delete-endepunktet. */
  deleteId: string;
  /** Navnet brukeren må skrive for å bekrefte sletting. */
  confirmName: string;
}

export default function ResourcesScreen() {
  const { client, settings, status, environments, selectEnvironment, t, lang, refreshEnvironments } =
    useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const navigation = useNavigation();
  const dialog = useDialog();

  const [kind, setKind] = useState<Kind>('images');
  const [query, setQuery] = useState('');
  const [images, setImages] = useState<DockerImage[]>([]);
  const [volumes, setVolumes] = useState<DockerVolume[]>([]);
  const [networks, setNetworks] = useState<DockerNetwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pruning, setPruning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [environmentsLoading, setEnvironmentsLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RowModel | null>(null);

  /** Åpner miljøvelgeren og henter fersk miljøliste mens den vises. */
  const openEnvironmentPicker = useCallback(() => {
    setPickerOpen(true);
    setEnvironmentsLoading(true);
    void refreshEnvironments().finally(() => setEnvironmentsLoading(false));
  }, [refreshEnvironments]);

  const load = useCallback(
    async (mode: 'init' | 'refresh' = 'init') => {
      if (!client) return;
      if (mode === 'init') setLoading(true);
      const [img, vol, net] = await Promise.allSettled([
        client.getImages(),
        client.getVolumes(),
        client.getNetworks(),
      ]);
      if (img.status === 'fulfilled') setImages(img.value);
      if (vol.status === 'fulfilled') setVolumes(vol.value);
      if (net.status === 'fulfilled') setNetworks(net.value);
      const failed = [img, vol, net].find((r): r is PromiseRejectedResult => r.status === 'rejected');
      setError(
        failed
          ? failed.reason instanceof Error
            ? failed.reason.message
            : String(failed.reason)
          : null,
      );
      setLoading(false);
      setRefreshing(false);
    },
    [client],
  );

  useFocusEffect(
    useCallback(() => {
      void load('init');
    }, [load]),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <EnvironmentSwitcher
          name={settings?.envName ?? t('list_envFallback')}
          onPress={openEnvironmentPicker}
        />
      ),
      headerRight: () => (
        <IconButton
          icon="refresh"
          size={16}
          accessibilityLabel={t('logs_reload')}
          onPress={() => void load('refresh')}
          variant="ghost"
          testID="resources-refresh"
        />
      ),
    });
  }, [navigation, settings?.envName, openEnvironmentPicker, load, t]);

  const rows = useMemo<RowModel[]>(() => {
    let all: RowModel[];
    if (kind === 'images') {
      all = images.map((img) => {
        const shortId = img.id.replace(/^sha256:/, '').slice(0, 12);
        return {
          key: img.id,
          title: img.repoTags.length > 0 ? img.repoTags.join(', ') : '<none>',
          subtitle: `${formatBytes(img.size)} · ${formatShortDate(img.created, lang)}`,
          deleteKind: 'images',
          deleteId: img.id,
          confirmName: img.repoTags[0] ?? shortId,
        };
      });
    } else if (kind === 'volumes') {
      all = volumes.map((v) => ({
        key: v.name,
        title: v.name,
        subtitle: [v.driver, formatShortDate(v.createdAt, lang)]
          .filter((x) => x && x !== '—')
          .join(' · '),
        deleteKind: 'volumes',
        deleteId: v.name,
        confirmName: v.name,
      }));
    } else {
      all = networks.map((n) => ({
        key: n.id,
        title: n.name,
        subtitle: [n.driver, n.scope, n.internal ? t('res_internal') : ''].filter(Boolean).join(' · '),
        deleteKind: 'networks',
        deleteId: n.id,
        confirmName: n.name,
      }));
    }
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (r) => r.title.toLowerCase().includes(q) || r.confirmName.toLowerCase().includes(q),
    );
  }, [kind, images, volumes, networks, lang, t, query]);

  const counts: Record<Kind, number> = {
    images: images.length,
    volumes: volumes.length,
    networks: networks.length,
  };
  const imageTotal = useMemo(() => images.reduce((sum, img) => sum + img.size, 0), [images]);
  const summary = kind === 'images' ? `${counts.images} · ${formatBytes(imageTotal)}` : String(counts[kind]);

  function confirmPrune() {
    const k = kind;
    dialog.confirm({
      title: t(TITLE_KEYS[k]),
      message: t(MESSAGE_KEYS[k]),
      confirmLabel: t('common_delete'),
      destructive: true,
      onConfirm: () => void runPrune(k),
    });
  }

  async function runPrune(k: Kind) {
    if (!client) return;
    setPruning(true);
    try {
      const res =
        k === 'images'
          ? await client.pruneImages(false)
          : k === 'volumes'
            ? await client.pruneVolumes()
            : await client.pruneNetworks();
      dialog.alert({
        title: t('res_pruneDoneTitle'),
        message:
          res.removed === 1
            ? t('res_pruneDone_one', { n: 1 })
            : t('res_pruneDone_other', { n: res.removed }),
        tone: 'success',
      });
      void load('refresh');
    } catch (e) {
      dialog.alert({ title: t('actionFailed'), message: e instanceof Error ? e.message : String(e), tone: 'error' });
    } finally {
      setPruning(false);
    }
  }

  async function handleDelete() {
    if (!client || !deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.deleteKind === 'images') await client.deleteImage(deleteTarget.deleteId);
      else if (deleteTarget.deleteKind === 'volumes') await client.deleteVolume(deleteTarget.deleteId);
      else await client.deleteNetwork(deleteTarget.deleteId);
      setDeleteTarget(null);
      void load('refresh');
    } catch (e) {
      dialog.alert({ title: t('actionFailed'), message: e instanceof Error ? e.message : String(e), tone: 'error' });
    } finally {
      setDeleting(false);
    }
  }

  async function onSelectEnvironment(env: DockhandEnvironment) {
    setPickerOpen(false);
    setImages([]);
    setVolumes([]);
    setNetworks([]);
    setQuery('');
    await selectEnvironment(env);
  }

  if (status === 'disconnected') {
    return <Redirect href="/connect" />;
  }

  if (loading && rows.length === 0) {
    return (
      <View style={[styles.flex, styles.center]}>
        <Text style={styles.muted}>{t('detail_loading')}</Text>
      </View>
    );
  }

  const emptyIcon = kind === 'images' ? 'image' : kind === 'volumes' ? 'database' : 'network';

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

      <SearchInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('search_resources')}
        testID="search-resources"
      />

      <View style={styles.kindRow}>
        {KINDS.map((k) => (
          <Button
            key={k.key}
            label={`${t(k.labelKey)} ${counts[k.key]}`}
            variant={kind === k.key ? 'primary' : 'secondary'}
            small
            onPress={() => setKind(k.key)}
            testID={`res-tab-${k.key}`}
          />
        ))}
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => void load('refresh')} /> : null}

      <View style={styles.toolbar}>
        <Text style={styles.summary}>{summary}</Text>
        <Button
          label={t(PRUNE_LABEL_KEYS[kind])}
          icon="trash"
          variant="danger"
          small
          loading={pruning}
          disabled={pruning || counts[kind] === 0}
          onPress={confirmPrune}
          testID={`prune-${kind}`}
        />
      </View>

      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load('refresh');
            }}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          query.trim() ? (
            <EmptyState title={t('search_noResults')} icon="search" />
          ) : (
            <EmptyState title={t(EMPTY_KEYS[kind])} icon={emptyIcon} />
          )
        }
        renderItem={({ item }) => (
          <View style={styles.rowCard}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.rowSubtitle} numberOfLines={1}>
                {item.subtitle}
              </Text>
            </View>
            <IconButton
              icon="trash"
              size={15}
              variant="danger"
              accessibilityLabel={t('common_delete')}
              onPress={() => setDeleteTarget(item)}
              testID={`delete-${item.deleteKind}-${item.title}`}
            />
          </View>
        )}
      />

      <ConfirmDeleteModal
        visible={!!deleteTarget}
        expectedName={deleteTarget?.confirmName ?? ''}
        title={t(DELETE_TITLE_KEYS[deleteTarget?.deleteKind ?? 'images'])}
        message={t(DELETE_MESSAGE_KEYS[deleteTarget?.deleteKind ?? 'images'])}
        busy={deleting}
        onConfirm={() => void handleDelete()}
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
    kindRow: {
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 4,
      flexWrap: 'wrap',
    },
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    summary: { color: colors.textDim, fontSize: 11, flex: 1 },
    list: { paddingHorizontal: 12, paddingBottom: 16 },
    rowCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: 10,
      paddingVertical: 8,
      marginBottom: 6,
    },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
    rowSubtitle: { color: colors.textDim, fontSize: 10.5 },
  });
