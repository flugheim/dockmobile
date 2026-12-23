import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from './ui';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useSettings } from '../state/SettingsContext';
import { radius } from '../theme';
import type { Palette } from '../theme/palettes';
import { useTheme, useThemedStyles } from '../theme/styles';

/**
 * Tema-tilpassede dialoger som erstatter React Natives `Alert.alert`.
 * Native Alert bruker systemets farge/font; denne bruker appens palett, font og
 * knapper og oppfører seg likt i alle temaer.
 */

type DialogTone = 'default' | 'error' | 'success' | 'danger';

interface DialogButton {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: IconName;
}

export interface DialogConfig {
  title: string;
  message?: string;
  /** Lang, rullbar tekst som vises i stedet for message (f.eks. changelog). */
  body?: string;
  tone?: DialogTone;
  icon?: IconName;
  buttons: DialogButton[];
  /** Kalles når dialogen lukkes utenom knapp (bakgrunnstrykk / tilbake-knapp). */
  onDismiss?: () => void;
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  /** Rød advarselsikon + rød bekreftelsesknapp. */
  destructive?: boolean;
  onConfirm: () => void;
}

export interface AlertOptions {
  title: string;
  message?: string;
  tone?: 'default' | 'error' | 'success';
  /** Kalles når dialogen lukkes – enten med OK eller ved å trykke utenfor. */
  onClose?: () => void;
}

export interface DialogApi {
  show: (config: DialogConfig) => void;
  confirm: (opts: ConfirmOptions) => void;
  alert: (opts: AlertOptions) => void;
  /** Tittel + lang, rullbar tekst med én OK-knapp. */
  info: (opts: { title: string; body: string; onClose?: () => void }) => void;
}

const DialogContext = createContext<DialogApi | null>(null);

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const { t } = useSettings();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [config, setConfig] = useState<DialogConfig | null>(null);
  const configRef = useRef<DialogConfig | null>(null);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const show = useCallback((next: DialogConfig) => setConfig(next), []);

  const dismiss = useCallback(() => {
    const current = configRef.current;
    setConfig(null);
    current?.onDismiss?.();
  }, []);

  const confirm = useCallback(
    (opts: ConfirmOptions) => {
      setConfig({
        title: opts.title,
        message: opts.message,
        tone: opts.destructive ? 'danger' : 'default',
        buttons: [
          { label: t('common_cancel'), variant: 'secondary' },
          {
            label: opts.confirmLabel,
            variant: opts.destructive ? 'danger' : 'primary',
            onPress: opts.onConfirm,
          },
        ],
      });
    },
    [t],
  );

  const alert = useCallback(
    (opts: AlertOptions) => {
      setConfig({
        title: opts.title,
        message: opts.message,
        tone: opts.tone === 'error' ? 'error' : opts.tone === 'success' ? 'success' : 'default',
        buttons: [{ label: t('common_ok'), variant: 'primary', onPress: opts.onClose }],
        onDismiss: opts.onClose,
      });
    },
    [t],
  );

  const info = useCallback(
    (opts: { title: string; body: string; onClose?: () => void }) => {
      setConfig({
        title: opts.title,
        body: opts.body,
        icon: 'file',
        buttons: [{ label: t('common_ok'), variant: 'primary', onPress: opts.onClose }],
        onDismiss: opts.onClose,
      });
    },
    [t],
  );

  const api = useMemo<DialogApi>(
    () => ({ show, confirm, alert, info }),
    [show, confirm, alert, info],
  );

  const tone: DialogTone = config?.tone ?? 'default';
  const headerIcon: IconName | undefined =
    config?.icon ??
    (tone === 'error' || tone === 'danger' ? 'warning' : tone === 'success' ? 'check' : undefined);
  const iconColor =
    tone === 'error' || tone === 'danger'
      ? colors.red
      : tone === 'success'
        ? colors.green
        : colors.accent;

  return (
    <DialogContext.Provider value={api}>
      {children}
      <Modal
        visible={!!config}
        transparent
        animationType="fade"
        onRequestClose={dismiss}
        statusBarTranslucent
      >
        {/*
          Bakgrunnen er et eget absolutt-lag bak kortet – ikke et Pressable-omslag.
          Et Pressable rundt kortet tok over touch-hendelsene på Android, så
          ScrollView-en i lange dialoger (f.eks. endringsloggen) ikke lot seg rulle.
        */}
        <View style={styles.root}>
          <Pressable
            style={[StyleSheet.absoluteFill, styles.backdrop]}
            onPress={dismiss}
            accessibilityLabel="close"
          />
          {config ? (
            <View style={styles.card}>
              <View style={styles.header}>
                {headerIcon ? <Icon name={headerIcon} size={20} color={iconColor} /> : null}
                <Text style={styles.title}>{config.title}</Text>
              </View>
              {config.body ? (
                <ScrollView
                  style={styles.bodyBox}
                  contentContainerStyle={styles.bodyContent}
                  showsVerticalScrollIndicator
                >
                  <Text style={styles.bodyText} selectable>
                    {config.body}
                  </Text>
                </ScrollView>
              ) : config.message ? (
                <Text style={styles.message}>{config.message}</Text>
              ) : null}
              <View style={styles.actions}>
                {config.buttons.map((b, i) => (
                  <Button
                    key={i}
                    label={b.label}
                    icon={b.icon}
                    variant={b.variant ?? 'secondary'}
                    small
                    onPress={() => {
                      setConfig(null);
                      b.onPress?.();
                    }}
                    testID={`dialog-button-${i}`}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogApi {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog må brukes inne i DialogProvider');
  return ctx;
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    backdrop: { backgroundColor: colors.overlay },
    card: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 18,
      gap: 12,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { color: colors.text, fontSize: 17, fontWeight: '800', flex: 1 },
    message: { color: colors.textDim, fontSize: 13.5, lineHeight: 20 },
    bodyBox: {
      maxHeight: 340,
      backgroundColor: colors.bgDeep,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: 10,
    },
    bodyContent: { paddingVertical: 8 },
    bodyText: { color: colors.text, fontSize: 12, lineHeight: 18 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' },
  });
