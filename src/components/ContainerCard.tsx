import { Pressable, StyleSheet, View } from 'react-native';
import type { Container, ContainerStats } from '../types';
import { Button } from './ui';
import { Icon } from './Icon';
import { Text } from './Text';
import { alpha, radius, stateColor } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';
import { containerStateLabel } from '../i18n/translations';
import { useSettings } from '../state/SettingsContext';
import { formatBytes, formatCpu } from '../utils/format';

interface Props {
  container: Container;
  busy: boolean;
  onPress: () => void;
  onStart: () => void;
  onStop: () => void;
  onRestart: () => void;
  onUpdate: () => void;
  onReleaseNotes?: () => void;
  onDelete: () => void;
  /** Live CPU/minne fra Dockhand; bare satt for kjørende containere. */
  stats?: ContainerStats;
}

export function ContainerCard({
  container: c,
  busy,
  onPress,
  onStart,
  onStop,
  onRestart,
  onUpdate,
  onReleaseNotes,
  onDelete,
  stats,
}: Props) {
  const { t, lang } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const running = c.state === 'running';
  const status = stateColor(colors, c.state);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { borderColor: colors.accent }]}
    >
      <View style={styles.header}>
        <Icon name="cube" size={16} color={status} style={styles.leadingIcon} />
        <Text style={styles.name} numberOfLines={1}>
          {c.name}
        </Text>
        <View style={[styles.pill, { borderColor: status }]}>
          <Text style={[styles.pillText, { color: status }]}>
            {containerStateLabel(c.state, lang)}
          </Text>
        </View>
      </View>

      <View style={styles.imageRow}>
        <Text style={styles.image} numberOfLines={1}>
          {c.image}
        </Text>
        {stats ? (
          <View style={styles.stats}>
            <Icon name="cpu" size={11} color={colors.textDim} />
            <Text style={styles.statText}>{formatCpu(stats.cpuPercent)}</Text>
            <Icon name="memory" size={11} color={colors.textDim} />
            <Text style={styles.statText}>{formatBytes(stats.memoryUsage)}</Text>
          </View>
        ) : null}
      </View>
      {c.statusText && !/^(up|exited)/i.test(c.statusText) ? (
        <Text style={styles.statusText} numberOfLines={1}>
          {c.statusText}
        </Text>
      ) : null}

      {c.updateAvailable ? (
        <View style={styles.updatePanel}>
          <Icon name="download" size={13} color={colors.amber} />
          <Text style={styles.updateBadge} numberOfLines={1}>
            {t('card_updateAvailable')}
          </Text>
          <Button
            label={t('card_update')}
            icon="download"
            onPress={onUpdate}
            loading={busy}
            small
            testID={`update-${c.id}`}
          />
          {onReleaseNotes ? (
            <Button
              label={t('card_releaseNotes')}
              icon="link"
              variant="secondary"
              onPress={onReleaseNotes}
              small
              testID={`release-notes-${c.id}`}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.actions}>
        {running ? (
          <Button
            label={t('card_stop')}
            icon="stop"
            variant="secondary"
            small
            onPress={onStop}
            disabled={busy}
          />
        ) : (
          <Button
            label={t('card_start')}
            icon="play"
            variant="secondary"
            small
            onPress={onStart}
            disabled={busy}
          />
        )}
        <Button
          label={t('card_restart')}
          icon="restart"
          variant="secondary"
          small
          onPress={onRestart}
          disabled={busy}
        />
        <Button
          label={t('card_delete')}
          icon="trash"
          variant="danger"
          small
          onPress={onDelete}
          disabled={busy}
        />
      </View>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 8,
    marginBottom: 7,
    gap: 4,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  leadingIcon: { marginTop: 1 },
  name: { color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  pillText: { fontSize: 10, fontWeight: '700' },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  image: { flex: 1, color: colors.textDim, fontSize: 11 },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  statText: { color: colors.textDim, fontSize: 10, fontVariant: ['tabular-nums'] },
  statusText: { color: colors.textMuted, fontSize: 10 },
  updatePanel: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    backgroundColor: alpha(colors.amber, 0.1),
    borderColor: alpha(colors.amber, 0.5),
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 7,
    paddingVertical: 4,
    gap: 6,
  },
  updateBadge: { color: colors.amber, fontSize: 10.5, fontWeight: '600', flexGrow: 1, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 5, flexWrap: 'wrap' },
});
