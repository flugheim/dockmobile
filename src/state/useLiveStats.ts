/**
 * Live ressursbruk (CPU, minne, nettverk, disk) fra Dockhand.
 *
 * Dockhand deler én snapshot per miljø som oppdateres maks hvert fjerde sekund,
 * så vi poller hvert femte sekund mens skjermen har fokus og stopper når den
 * mister fokus. En eldre server (eller et token uten tilgang) svarer 403/404/405
 * – da blir kartet tomt og tallene skjules uten feilmelding. Ved nettfeil
 * beholder vi forrige måling til neste forsøk.
 */
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ApiError } from '../api/client';
import { useSettings } from './SettingsContext';
import type { ContainerStats, StackStats } from '../types';

const POLL_MS = 5000;

const EMPTY: Record<string, never> = {};

function isUnsupported(e: unknown): boolean {
  return e instanceof ApiError && (e.status === 403 || e.status === 404 || e.status === 405);
}

export function useContainerStats(): Record<string, ContainerStats> {
  const { client, settings } = useSettings();
  const envId = settings?.envId ?? '';
  const [state, setState] = useState<{ envId: string; map: Record<string, ContainerStats> }>({
    envId,
    map: {},
  });

  useFocusEffect(
    useCallback(() => {
      if (!client) return;
      let cancelled = false;
      const tick = async () => {
        try {
          const list = await client.getContainerStats();
          if (cancelled) return;
          const map: Record<string, ContainerStats> = {};
          for (const s of list) map[s.id] = s;
          setState({ envId, map });
        } catch (e) {
          if (!cancelled && isUnsupported(e)) setState({ envId, map: {} });
        }
      };
      void tick();
      const timer = setInterval(() => void tick(), POLL_MS);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }, [client, envId]),
  );

  // Ikke vis forrige miljøs tall mens det nye miljøet lastes.
  return state.envId === envId ? state.map : EMPTY;
}

export function useStackStats(): Record<string, StackStats> {
  const { client, settings } = useSettings();
  const envId = settings?.envId ?? '';
  const [state, setState] = useState<{ envId: string; map: Record<string, StackStats> }>({
    envId,
    map: {},
  });

  useFocusEffect(
    useCallback(() => {
      if (!client) return;
      let cancelled = false;
      const tick = async () => {
        try {
          const list = await client.getStackStats();
          if (cancelled) return;
          const map: Record<string, StackStats> = {};
          for (const s of list) map[s.name] = s;
          setState({ envId, map });
        } catch (e) {
          if (!cancelled && isUnsupported(e)) setState({ envId, map: {} });
        }
      };
      void tick();
      const timer = setInterval(() => void tick(), POLL_MS);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }, [client, envId]),
  );

  return state.envId === envId ? state.map : EMPTY;
}
