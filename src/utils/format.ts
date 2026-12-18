/**
 * Små formateringshjelpere for tall og datoer som vises i UI-et.
 */

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** Bytes til kort tekst, f.eks. "412 MB" / "1.2 GB". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < BYTE_UNITS.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 10 ? 0 : 1)} ${BYTE_UNITS[i]}`;
}

/** CPU-prosent: én desimal under 10 %, ellers heltall ("1.4%", "23%"). */
export function formatCpu(pct: number): string {
  if (!Number.isFinite(pct) || pct < 0) return '—';
  return pct >= 10 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
}

/**
 * Kort datotekst. Godtar Unix-tid i sekunder (Docker-images) eller en ISO-streng
 * (volumer). `locale` er språkkoden fra innstillingene ('en' | 'nb' | 'es' | 'fr').
 */
export function formatShortDate(value: number | string, locale: string): string {
  if (value === '' || value === 0) return '—';
  const d = typeof value === 'number' ? new Date(value * 1000) : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** Kort dato + klokkeslett for aktivitetsloggen, f.eks. "17. des, 20:12". */
export function formatEventTime(iso: string, locale: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}
