/**
 * Varsler i bakgrunnen: sjekker med jevne mellomrom (via Android WorkManager,
 * minimum 15 minutter) om et overvåket miljø, en stack eller en container har
 * gått ned, og sender en lokal varsel når tilstanden endrer seg.
 *
 * Ingenting sendes til skyen: alt skjer lokalt på telefonen mot Dockhand-
 * serveren du allerede er koblet til. Regler og forrige øyeblikksbilde lagres i
 * AsyncStorage (SecureStore er for liten for lister/øyeblikksbilder).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import { getLocales } from 'expo-localization';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { DockhandClient } from '../api/client';
import { resolveLang, type AppLang, type LangChoice } from '../i18n/translations';
import {
  defaultRules,
  diffNotifications,
  parseRules,
  parseSnapshot,
  ruleKey,
  type NotifyMessage,
  type NotifyRules,
  type NotifySnapshot,
} from '../utils/notifyDiff';

const KEY_RULES = 'dockmobile.notify.rules';
const KEY_SNAPSHOT = 'dockmobile.notify.snapshot';
const KEY_LAST_RUN = 'dockmobile.notify.lastRun';
const KEY_LAST_ATTEMPT = 'dockmobile.notify.lastAttempt';
const KEY_LAST_ERROR = 'dockmobile.notify.lastError';

// Samme SecureStore-nøkler som SettingsContext bruker for tilkobling og språk.
const SS_URL = 'dockhand.baseUrl';
const SS_TOKEN = 'dockhand.token';
const SS_LANG = 'dockhand.langChoice';

export const NOTIFY_CHANNEL = 'docker-alerts';
export const NOTIFY_TASK = 'dockmobile-notifications';
const CHECK_INTERVAL_MINUTES = 15;

/** Vis varslene også når appen er i forgrunnen. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// ---- Lagring ----------------------------------------------------------------

export async function loadNotifyRules(): Promise<NotifyRules> {
  try {
    return parseRules(await AsyncStorage.getItem(KEY_RULES));
  } catch {
    return defaultRules();
  }
}

export async function saveNotifyRules(rules: NotifyRules): Promise<void> {
  await AsyncStorage.setItem(KEY_RULES, JSON.stringify(rules));
}

export async function loadLastChecked(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEY_LAST_RUN);
  } catch {
    return null;
  }
}

export interface NotifyDiagnostics {
  /** Sist en sjekk fullførte uten feil. */
  lastChecked: string | null;
  /** Sist en sjekk startet (også når den feilet eller hoppet over). */
  lastAttempt: string | null;
  /** Feilmelding fra siste mislykkede forsøk, ellers null. */
  lastError: string | null;
}

export async function loadNotifyDiagnostics(): Promise<NotifyDiagnostics> {
  try {
    const [lastChecked, lastAttempt, lastError] = await Promise.all([
      AsyncStorage.getItem(KEY_LAST_RUN),
      AsyncStorage.getItem(KEY_LAST_ATTEMPT),
      AsyncStorage.getItem(KEY_LAST_ERROR),
    ]);
    return { lastChecked, lastAttempt, lastError };
  } catch {
    return { lastChecked: null, lastAttempt: null, lastError: null };
  }
}

async function recordAttempt(iso: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY_LAST_ATTEMPT, iso);
  } catch {
    // ignorer
  }
}

async function recordError(message: string | null): Promise<void> {
  try {
    if (message) await AsyncStorage.setItem(KEY_LAST_ERROR, message);
    else await AsyncStorage.removeItem(KEY_LAST_ERROR);
  } catch {
    // ignorer
  }
}

/** Glemmer hele øyeblikksbildet – neste sjekk varsler for alt som er nede nå. */
export async function clearNotifySnapshot(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY_SNAPSHOT);
  } catch {
    // ignorer
  }
}

/**
 * Fjerner forrige tilstand for ett mål (eller setter miljøet til «online»), slik
 * at neste sjekk varsler hvis målet er nede allerede når regelen slås på.
 */
export async function resetSnapshotForTarget(
  envId: string,
  kind: 'env' | 'stack' | 'container',
  target?: string,
): Promise<void> {
  try {
    const snap = parseSnapshot(await AsyncStorage.getItem(KEY_SNAPSHOT));
    if (!snap || !snap[envId]) return;
    if (kind === 'env') snap[envId].online = true;
    else if (kind === 'stack' && target) delete snap[envId].stacks[target];
    else if (kind === 'container' && target) delete snap[envId].containers[target];
    await AsyncStorage.setItem(KEY_SNAPSHOT, JSON.stringify(snap));
  } catch {
    // ignorer
  }
}

// ---- Kanal, tillatelse og testvarsel ---------------------------------------

export async function ensureNotificationChannel(): Promise<void> {
  try {
    await Notifications.setNotificationChannelAsync(NOTIFY_CHANNEL, {
      name: 'DockMobile alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#0A84FF',
      sound: 'default',
    });
  } catch {
    // Kanaler finnes bare på Android – ignorer feil.
  }
}

/** Ber om varseltillatelse (Android 13+) og oppretter kanalen. */
export async function requestNotificationPermission(): Promise<boolean> {
  await ensureNotificationChannel();
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  } catch {
    return false;
  }
}

export async function sendTestNotification(title: string, body: string): Promise<void> {
  await ensureNotificationChannel();
  await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: 'default' },
    trigger: { channelId: NOTIFY_CHANNEL },
  });
}

// ---- Bakgrunnsoppgave -------------------------------------------------------

export async function registerNotificationTask(): Promise<void> {
  await BackgroundTask.registerTaskAsync(NOTIFY_TASK, {
    minimumInterval: CHECK_INTERVAL_MINUTES,
  });
}

export async function unregisterNotificationTask(): Promise<void> {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(NOTIFY_TASK);
    if (registered) await BackgroundTask.unregisterTaskAsync(NOTIFY_TASK);
  } catch {
    // ignorer
  }
}

/** Kalles ved appstart: oppretter kanal og sørger for at oppgaven er registrert. */
export async function initBackgroundNotifications(): Promise<void> {
  await ensureNotificationChannel();
  try {
    const rules = await loadNotifyRules();
    if (rules.enabled) await registerNotificationTask();
  } catch {
    // ignorer – brukeren kan slå på/av fra varselskjermen
  }
}

// ---- Selve sjekken ----------------------------------------------------------

async function currentLang(): Promise<AppLang> {
  try {
    const stored = await SecureStore.getItemAsync(SS_LANG);
    const choice: LangChoice =
      stored === 'en' || stored === 'nb' || stored === 'es' || stored === 'fr' || stored === 'system'
        ? stored
        : 'system';
    const device = getLocales()[0]?.languageCode ?? 'en';
    return resolveLang(choice, device);
  } catch {
    return 'en';
  }
}

/**
 * Henter status for alle overvåkede miljøer, sammenligner med forrige
 * øyeblikksbilde og sender lokale varsler. Lagrer nytt øyeblikksbilde.
 */
let checkInFlight: Promise<NotifyMessage[]> | null = null;

/** Kjører en sjekk nå. Samtidige kall deler samme kjøring (unngår doble varsler). */
export function runNotificationCheck(): Promise<NotifyMessage[]> {
  if (!checkInFlight) {
    checkInFlight = doNotificationCheck().finally(() => {
      checkInFlight = null;
    });
  }
  return checkInFlight;
}

async function doNotificationCheck(): Promise<NotifyMessage[]> {
  const rules = await loadNotifyRules();
  if (!rules.enabled) return [];

  const now = new Date().toISOString();
  await recordAttempt(now);
  await recordError(null);

  try {
    const [baseUrl, token] = await Promise.all([
      SecureStore.getItemAsync(SS_URL),
      SecureStore.getItemAsync(SS_TOKEN),
    ]);
    if (!baseUrl || !token) {
      await recordError('No saved connection');
      return [];
    }

    const monitored = new Set<string>();
    for (const id of rules.envOffline) monitored.add(id);
    for (const key of rules.stacks) monitored.add(key.split(':')[0]);
    for (const key of rules.containers) monitored.add(key.split(':')[0]);
    if (monitored.size === 0) return [];

    const root = new DockhandClient({ baseUrl, token, timeoutMs: 15000 });
    let environments;
    try {
      environments = await root.getEnvironments();
    } catch (e) {
      // Dockhand-serveren er ikke tilgjengelig fra telefonen akkurat nå.
      await recordError(`Dockhand: ${e instanceof Error ? e.message : String(e)}`);
      return [];
    }

    const envNames: Record<string, string> = {};
    for (const e of environments) envNames[e.id] = e.name;

    let prev: NotifySnapshot | null = null;
    try {
      prev = parseSnapshot(await AsyncStorage.getItem(KEY_SNAPSHOT));
    } catch {
      prev = null;
    }

    const next: NotifySnapshot = {};
    for (const envId of monitored) {
      // Hopp over miljøer som er slettet fra Dockhand.
      if (!(envId in envNames)) continue;
      const envClient = root.withEnv(envId);
      try {
        const [containers, stacks] = await Promise.all([
          envClient.getContainers(),
          envClient.getStacks(),
        ]);
        const cMap: NotifySnapshot[string]['containers'] = {};
        for (const c of containers) cMap[c.id] = { name: c.name, state: c.state };
        const sMap: Record<string, string> = {};
        for (const s of stacks) sMap[s.name] = s.status;
        next[envId] = { online: true, containers: cMap, stacks: sMap };
      } catch {
        // Miljøet svarte ikke (vertsmaskinen nede eller Docker utilgjengelig).
        next[envId] = { online: false, containers: {}, stacks: {} };
      }
    }

    const lang = await currentLang();
    const messages = diffNotifications(prev, next, rules, lang, envNames);

    for (const msg of messages) {
      try {
        await Notifications.scheduleNotificationAsync({
          content: { title: msg.title, body: msg.body, sound: 'default' },
          trigger: { channelId: NOTIFY_CHANNEL },
        });
      } catch (e) {
        // Klarte vi ikke å varsle, skal ikke øyeblikksbildet oppdateres – da
        // prøves varselet igjen ved neste sjekk.
        const msgText = e instanceof Error ? e.message : String(e);
        await recordError(`Notification: ${msgText}`);
        throw e;
      }
    }

    await AsyncStorage.setItem(KEY_SNAPSHOT, JSON.stringify(next));
    await AsyncStorage.setItem(KEY_LAST_RUN, now);
    return messages;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await recordError((await loadDiagnosticsError()) ?? msg);
    throw e;
  }
}

async function loadDiagnosticsError(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEY_LAST_ERROR);
  } catch {
    return null;
  }
}

// Bakgrunnsoppgaven må defineres i globalt scope. Executoren kjøres i en
// hodeløs JS-kontekst mens appen er lukket; alle moduler lastes på nytt.
if (!TaskManager.isTaskDefined(NOTIFY_TASK)) {
  TaskManager.defineTask(NOTIFY_TASK, async () => {
    try {
      await runNotificationCheck();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export { ruleKey };
