import React, { useCallback, useLayoutEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Redirect, useFocusEffect, useNavigation } from 'expo-router';

import { useDialog } from '../components/Dialog';
import { EnvironmentPicker } from '../components/EnvironmentPicker';
import { EnvironmentSwitcher } from '../components/EnvironmentSwitcher';
import { Button, ErrorBanner, IconButton } from '../components/ui';
import { Icon } from '../components/Icon';
import { Text } from '../components/Text';
import { useSettings } from '../state/SettingsContext';
import {
  clearNotifySnapshot,
  ensureNotificationChannel,
  loadNotifyDiagnostics,
  loadNotifyRules,
  registerNotificationTask,
  requestNotificationPermission,
  resetSnapshotForTarget,
  runNotificationCheck,
  saveNotifyRules,
  sendTestNotification,
  unregisterNotificationTask,
  type NotifyDiagnostics,
} from '../state/notifications';
import type { ComposeStack, Container, DockhandEnvironment } from '../types';
import { defaultRules, ruleKey, type NotifyRules } from '../utils/notifyDiff';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

function formatChecked(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString(locale, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function toggleIn(list: string[], key: string): string[] {
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

export default function NotificationsScreen() {
  const { client, settings, status, environments, selectEnvironment, t, lang, refreshEnvironments } =
    useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const navigation = useNavigation();
  const dialog = useDialog();

  const envId = settings?.envId ?? null;

  const [rules, setRules] = useState<NotifyRules>(defaultRules());
  const [diag, setDiag] = useState<NotifyDiagnostics>({ lastChecked: null, lastAttempt: null, lastError: null });
  const [containers, setContainers] = useState<Container[]>([]);
  const [stacks, setStacks] = useState<ComposeStack[]>([]);
  const [loadingEnv, setLoadingEnv] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [environmentsLoading, setEnvironmentsLoading] = useState(false);

  /** Åpner miljøvelgeren og henter fersk miljøliste mens den vises. */
  const openEnvironmentPicker = useCallback(() => {
    setPickerOpen(true);
    setEnvironmentsLoading(true);
    void refreshEnvironments().finally(() => setEnvironmentsLoading(false));
  }, [refreshEnvironments]);

  const loadRules = useCallback(async () => {
    const [r, d] = await Promise.all([loadNotifyRules(), loadNotifyDiagnostics()]);
    setRules(r);
    setDiag(d);
  }, []);

  const loadEnv = useCallback(async () => {
    if (!client) return;
    setLoadingEnv(true);
    try {
      const [c, s] = await Promise.all([client.getContainers(), client.getStacks()]);
      setContainers([...c].sort((a, b) => a.name.localeCompare(b.name)));
      setStacks([...s].sort((a, b) => a.name.localeCompare(b.name)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingEnv(false);
    }
  }, [client]);

  useFocusEffect(
    useCallback(() => {
      void loadRules();
      void loadEnv();
    }, [loadRules, loadEnv]),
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
          onPress={() => {
            void loadRules();
            void loadEnv();
          }}
          variant="ghost"
          testID="notifications-refresh"
        />
      ),
    });
  }, [navigation, settings?.envName, openEnvironmentPicker, loadRules, loadEnv, t]);

  async function updateRules(next: NotifyRules) {
    setRules(next);
    await saveNotifyRules(next);
  }

  async function onToggleMaster(value: boolean) {
    if (!value) {
      await updateRules({ ...rules, enabled: false });
      await unregisterNotificationTask();
      return;
    }
    const granted = await requestNotificationPermission();
    if (!granted) {
      dialog.alert({
        title: t('notify_permTitle'),
        message: t('notify_permMessage'),
        tone: 'error',
      });
      return;
    }
    await ensureNotificationChannel();
    try {
      await registerNotificationTask();
    } catch (e) {
      dialog.alert({
        title: t('actionFailed'),
        message: e instanceof Error ? e.message : String(e),
        tone: 'error',
      });
      return;
    }
    // Nytt utgangspunkt: overvåkede mål som allerede er nede gir varsel på neste sjekk.
    await clearNotifySnapshot();
    await updateRules({ ...rules, enabled: true });
  }

  /** Slår av/på en regel. Når en regel slås på, glemmes forrige tilstand for målet. */
  function toggleRule(
    field: 'envOffline' | 'stacks' | 'containers',
    key: string,
    targetKind: 'env' | 'stack' | 'container',
    target?: string,
  ) {
    if (!envId) return;
    const nextList = toggleIn(rules[field], key);
    const added = nextList.includes(key);
    void (async () => {
      await updateRules({ ...rules, [field]: nextList });
      if (added) await resetSnapshotForTarget(envId, targetKind, target);
    })();
  }

  async function onCheckNow() {
    setChecking(true);
    try {
      const messages = await runNotificationCheck();
      setDiag(await loadNotifyDiagnostics());
      dialog.alert({
        title: t('notify_checkDoneTitle'),
        message:
          messages.length === 0
            ? t('notify_checkResult_none')
            : messages.length === 1
              ? t('notify_checkResult_one', { n: 1 })
              : t('notify_checkResult_other', { n: messages.length }),
        tone: messages.length > 0 ? 'success' : 'default',
      });
    } catch (e) {
      dialog.alert({
        title: t('actionFailed'),
        message: e instanceof Error ? e.message : String(e),
        tone: 'error',
      });
    } finally {
      setChecking(false);
    }
  }

  async function onTestNotification() {
    setTesting(true);
    try {
      const granted = await requestNotificationPermission();
      if (!granted) {
        dialog.alert({
          title: t('notify_permTitle'),
          message: t('notify_permMessage'),
          tone: 'error',
        });
        return;
      }
      await sendTestNotification(t('notify_testTitle'), t('notify_testBody'));
    } catch (e) {
      dialog.alert({
        title: t('actionFailed'),
        message: e instanceof Error ? e.message : String(e),
        tone: 'error',
      });
    } finally {
      setTesting(false);
    }
  }

  async function onSelectEnvironment(env: DockhandEnvironment) {
    setPickerOpen(false);
    setContainers([]);
    setStacks([]);
    setLoadingEnv(true);
    await selectEnvironment(env);
  }

  if (status === 'disconnected') {
    return <Redirect href="/connect" />;
  }

  const checkedText = diag.lastChecked ? formatChecked(diag.lastChecked, lang) : null;
  const attemptText =
    diag.lastAttempt && diag.lastAttempt !== diag.lastChecked
      ? formatChecked(diag.lastAttempt, lang)
      : null;
  const trackColor = { false: colors.border, true: colors.accent };

  return (
    <View style={styles.flex}>
      <EnvironmentPicker
        visible={pickerOpen}
        environments={environments}
        currentEnvId={envId}
        loading={environmentsLoading}
        onSelect={(env) => void onSelectEnvironment(env)}
        onClose={() => setPickerOpen(false)}
      />

      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        {/* Hovedbryter */}
        <View style={styles.card}>
          <View style={styles.masterRow}>
            <Icon name="bell" size={18} color={colors.accent} />
            <Text style={styles.masterTitle}>{t('notify_masterTitle')}</Text>
            <Switch
              value={rules.enabled}
              onValueChange={(v) => void onToggleMaster(v)}
              trackColor={trackColor}
              thumbColor={colors.text}
              testID="notify-master"
            />
          </View>
          <Text style={styles.note}>{t('notify_masterNote')}</Text>
          {checkedText ? (
            <Text style={styles.meta}>{t('notify_lastChecked', { time: checkedText })}</Text>
          ) : null}
          {attemptText ? (
            <Text style={styles.meta}>{t('notify_lastAttempt', { time: attemptText })}</Text>
          ) : null}
          {diag.lastError ? (
            <Text style={styles.errorText}>{t('notify_lastError', { message: diag.lastError })}</Text>
          ) : null}
          <View style={styles.buttonRow}>
            <Button
              label={t('notify_test')}
              icon="bell"
              variant="secondary"
              small
              loading={testing}
              onPress={() => void onTestNotification()}
              style={styles.buttonCol}
              testID="notify-test"
            />
            <Button
              label={t('notify_checkNow')}
              icon="refresh"
              variant="secondary"
              small
              loading={checking}
              disabled={!rules.enabled || checking}
              onPress={() => void onCheckNow()}
              style={styles.buttonCol}
              testID="notify-check-now"
            />
          </View>
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void loadEnv()} /> : null}

        {/* Miljø utilgjengelig */}
        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <Icon name="server" size={16} color={colors.textDim} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{t('notify_envOffline')}</Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {settings?.envName ?? t('list_envFallback')}
              </Text>
            </View>
            <Switch
              value={!!envId && rules.envOffline.includes(envId)}
              disabled={!envId}
              onValueChange={() => {
                if (envId) toggleRule('envOffline', envId, 'env');
              }}
              trackColor={trackColor}
              thumbColor={colors.text}
              testID="notify-env"
            />
          </View>
        </View>

        {loadingEnv && containers.length === 0 && stacks.length === 0 ? (
          <Text style={styles.muted}>{t('detail_loading')}</Text>
        ) : null}

        {/* Stacker */}
        {stacks.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('notify_stacksTitle')}</Text>
            <View style={styles.card}>
              {stacks.map((s, i) => {
                const key = envId ? ruleKey(envId, s.name) : '';
                return (
                  <View key={s.name} style={[styles.toggleRow, i > 0 && styles.rowBorder]}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {s.name}
                      </Text>
                    </View>
                    <Switch
                      value={!!key && rules.stacks.includes(key)}
                      disabled={!key}
                      onValueChange={() => {
                        if (key) toggleRule('stacks', key, 'stack', s.name);
                      }}
                      trackColor={trackColor}
                      thumbColor={colors.text}
                      testID={`notify-stack-${s.name}`}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Containere */}
        {containers.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('notify_containersTitle')}</Text>
            <View style={styles.card}>
              {containers.map((c, i) => {
                const key = envId ? ruleKey(envId, c.id) : '';
                return (
                  <View key={c.id} style={[styles.toggleRow, i > 0 && styles.rowBorder]}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={styles.rowSub} numberOfLines={1}>
                        {c.image}
                      </Text>
                    </View>
                    <Switch
                      value={!!key && rules.containers.includes(key)}
                      disabled={!key}
                      onValueChange={() => {
                        if (key) toggleRule('containers', key, 'container', c.id);
                      }}
                      trackColor={trackColor}
                      thumbColor={colors.text}
                      testID={`notify-container-${c.name}`}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 12, paddingBottom: 32, gap: 10 },
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      padding: 12,
      gap: 8,
    },
    masterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    masterTitle: { color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 },
    note: { color: colors.textDim, fontSize: 11, lineHeight: 16 },
    buttonRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    buttonCol: { flex: 1 },
    meta: { color: colors.textMuted, fontSize: 10.5 },
    errorText: { color: colors.red, fontSize: 10.5, lineHeight: 15 },
    muted: { color: colors.textDim, fontSize: 12, paddingHorizontal: 2 },
    section: { gap: 6 },
    sectionTitle: {
      color: colors.textDim,
      fontSize: 11,
      fontWeight: '800',
      textTransform: 'uppercase',
      paddingHorizontal: 2,
    },
    toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    rowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 8,
    },
    rowText: { flex: 1, gap: 1 },
    rowTitle: { color: colors.text, fontSize: 13, fontWeight: '600' },
    rowSub: { color: colors.textDim, fontSize: 10.5 },
  });
