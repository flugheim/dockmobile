/**
 * Ren, testbar logikk for varsler: sammenligner forrige og nytt øyeblikksbilde av
 * miljøer, containere og stacker og bestemmer hvilke varsler som skal sendes.
 * Ingen native avhengigheter her – slik at modulen kan testes med node.
 */
import { containerStateLabel, translate, type AppLang } from '../i18n/translations';

export interface ContainerSnap {
  name: string;
  state: string;
}

export interface EnvSnapshot {
  online: boolean;
  containers: Record<string, ContainerSnap>;
  stacks: Record<string, string>;
}

/** Øyeblikksbilde per miljø-id. */
export type NotifySnapshot = Record<string, EnvSnapshot>;

export interface NotifyRules {
  enabled: boolean;
  /** Miljø-id-er som skal varsle når miljøet er utilgjengelig. */
  envOffline: string[];
  /** «<envId>:<stacknavn>» – varsle når stacken stopper. */
  stacks: string[];
  /** «<envId>:<containerId>» – varsle når containeren stopper. */
  containers: string[];
}

export interface NotifyMessage {
  title: string;
  body: string;
}

export function defaultRules(): NotifyRules {
  return { enabled: false, envOffline: [], stacks: [], containers: [] };
}

/** Nøkkel for en regel: miljø + stacknavn eller container-id. */
export function ruleKey(envId: string, nameOrId: string): string {
  return `${envId}:${nameOrId}`;
}

function stringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
}

/** Parser lagrede regler; ugyldig/eldre innhold faller tilbake til standard (av). */
export function parseRules(raw: string | null | undefined): NotifyRules {
  if (!raw) return defaultRules();
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return defaultRules();
    return {
      enabled: o['enabled'] === true,
      envOffline: stringArray(o['envOffline']),
      stacks: stringArray(o['stacks']),
      containers: stringArray(o['containers']),
    };
  } catch {
    return defaultRules();
  }
}

/** Parser lagret øyeblikksbilde; null når det mangler eller er ugyldig. */
export function parseSnapshot(raw: string | null | undefined): NotifySnapshot | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const out: NotifySnapshot = {};
    for (const [envId, v] of Object.entries(o)) {
      if (!v || typeof v !== 'object') continue;
      const e = v as Record<string, unknown>;
      const containers: Record<string, ContainerSnap> = {};
      const cRaw = e['containers'];
      if (cRaw && typeof cRaw === 'object' && !Array.isArray(cRaw)) {
        for (const [id, cv] of Object.entries(cRaw as Record<string, unknown>)) {
          if (!cv || typeof cv !== 'object') continue;
          const c = cv as Record<string, unknown>;
          containers[id] = {
            name: typeof c['name'] === 'string' && c['name'] ? c['name'] : id,
            state: typeof c['state'] === 'string' && c['state'] ? c['state'] : 'unknown',
          };
        }
      }
      const stacks: Record<string, string> = {};
      const sRaw = e['stacks'];
      if (sRaw && typeof sRaw === 'object' && !Array.isArray(sRaw)) {
        for (const [name, status] of Object.entries(sRaw as Record<string, unknown>)) {
          if (typeof status === 'string') stacks[name] = status;
        }
      }
      out[envId] = { online: e['online'] === true, containers, stacks };
    }
    return out;
  } catch {
    return null;
  }
}

function isActive(state: string): boolean {
  const s = state.toLowerCase();
  return s === 'running' || s === 'restarting';
}

/**
 * Sammenligner forrige og nytt øyeblikksbilde og returnerer varslene som skal
 * sendes. Varsel sendes når et overvåket mål går fra oppe til nede – også når
 * målet allerede er nede ved første sjekk (eller når regelen nettopp er slått
 * på og øyeblikksbildet mangler målet). Når målet er nede i to sjekker på rad,
 * varsles det bare én gang; det må ha vært oppe igjen for å gi nytt varsel.
 */
export function diffNotifications(
  prev: NotifySnapshot | null,
  next: NotifySnapshot,
  rules: NotifyRules,
  lang: AppLang,
  envNames: Record<string, string>,
): NotifyMessage[] {
  const out: NotifyMessage[] = [];
  if (!rules.enabled) return out;

  for (const [envId, cur] of Object.entries(next)) {
    const old = prev?.[envId];
    const envName = envNames[envId] || envId;

    // Miljø gikk fra online (eller ukjent) til utilgjengelig.
    if ((old === undefined || old.online) && !cur.online && rules.envOffline.includes(envId)) {
      out.push({ title: translate(lang, 'notify_titleEnvDown'), body: envName });
    }

    // Containere som overvåkes og gikk fra aktiv til ikke-aktiv.
    for (const [id, c] of Object.entries(cur.containers)) {
      if (!rules.containers.includes(ruleKey(envId, id))) continue;
      // Ukjent forrige tilstand regnes som «var oppe», så en container som
      // allerede står stille når regelen slås på, gir ett varsel.
      const before = old?.containers?.[id]?.state;
      const wasActive = before === undefined || isActive(before);
      if (wasActive && !isActive(c.state)) {
        out.push({
          title: translate(lang, 'notify_titleContainerStopped'),
          body: `${c.name} · ${containerStateLabel(c.state, lang)}`,
        });
      }
    }

    // Stacker som overvåkes og gikk til stoppet.
    for (const [name, status] of Object.entries(cur.stacks)) {
      if (!rules.stacks.includes(ruleKey(envId, name))) continue;
      const before = old?.stacks?.[name];
      if ((before === undefined || before !== 'stopped') && status === 'stopped') {
        out.push({ title: translate(lang, 'notify_titleStackStopped'), body: name });
      }
    }
  }
  return out;
}
