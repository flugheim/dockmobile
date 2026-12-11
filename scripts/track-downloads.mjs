#!/usr/bin/env node
/**
 * Samler nedlastingstall for alle GitHub-releases og lagrer et daglig øyeblikksbilde.
 *
 * Kjøres av .github/workflows/track-downloads.yml (daglig + manuelt), men kan også
 * kjøres lokalt:
 *
 *   GITHUB_TOKEN=$(gh auth token) node scripts/track-downloads.mjs
 *
 * Skriver:
 *   metrics/downloads.csv   – én rad per release per dag (apk/aab-nedlastinger)
 *   metrics/downloads.svg   – stolpediagram for de siste 60 dagene
 *   metrics/README.md       – oppsummering som vises på GitHub
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const METRICS = join(ROOT, 'metrics');
const CSV = join(METRICS, 'downloads.csv');
const SVG = join(METRICS, 'downloads.svg');
const README = join(METRICS, 'README.md');

const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? 'flugheim/dockmobile').split('/');
const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? '';
const today = new Date().toISOString().slice(0, 10);

const HEADER = 'date,tag,published_at,apk,aab,total';

/** Gjør om et tag («v1.5.5-1») til en tallnøkkel slik at versjoner sorteres riktig. */
function versionKey(tag) {
  const m = String(tag).match(/^v?(\d+)\.(\d+)\.(\d+)(?:-(\d+))?/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? Number(m[4]) : 0] : [0, 0, 0, 0];
}

/** Sammenligner to tags numerisk (stigende). */
function compareVersions(a, b) {
  const ka = versionKey(a);
  const kb = versionKey(b);
  for (let i = 0; i < ka.length; i++) {
    if (ka[i] !== kb[i]) return ka[i] - kb[i];
  }
  return String(a).localeCompare(String(b));
}

async function api(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

async function fetchReleases() {
  const all = [];
  for (let page = 1; page < 20; page++) {
    const batch = await api(`/repos/${owner}/${repo}/releases?per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all.filter((r) => !r.draft);
}

/** Leser eksisterende CSV og returnerer rader uten dagens dato (så en ny kjøring overskriver). */
function readHistory() {
  if (!existsSync(CSV)) return [];
  const lines = readFileSync(CSV, 'utf8').trim().split('\n');
  const rows = [];
  for (const line of lines.slice(1)) {
    const [date, tag, publishedAt, apk, aab, total] = line.split(',');
    if (!date || !tag || date === today) continue;
    rows.push({ date, tag, publishedAt, apk: Number(apk), aab: Number(aab), total: Number(total) });
  }
  return rows;
}

function toCsv(rows) {
  const sorted = [...rows].sort((a, b) =>
    a.date === b.date ? compareVersions(a.tag, b.tag) : a.date.localeCompare(b.date),
  );
  return [HEADER, ...sorted.map((r) => [r.date, r.tag, r.publishedAt, r.apk, r.aab, r.total].join(','))].join('\n') + '\n';
}

/** Summerte nedlastinger per dato (kumulativt), og nye nedlastinger mellom to datoer. */
function dailySeries(rows) {
  const totals = new Map();
  for (const r of rows) totals.set(r.date, (totals.get(r.date) ?? 0) + r.apk);
  const dates = [...totals.keys()].sort();
  return dates.map((date, i) => ({
    date,
    total: totals.get(date),
    // Første øyeblikksbilde har ingen «forrige» – da er deltaet ukjent (0).
    added: i === 0 ? 0 : Math.max(0, totals.get(date) - totals.get(dates[i - 1])),
  }));
}

function renderSvg(series) {
  const last = series.slice(-60);
  if (last.length < 2) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="80" viewBox="0 0 720 80" role="img" aria-label="Venter på flere målinger">
  <text x="12" y="44" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="12" fill="#8b93a7">Collecting data – the chart appears after the second daily snapshot.</text>
</svg>
`;
  }
  const W = 720;
  const H = 200;
  const padL = 44;
  const padR = 12;
  const padT = 18;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const max = Math.max(1, ...last.map((d) => d.added));
  const slot = innerW / Math.max(last.length, 1);
  const barW = Math.min(40, Math.max(2, slot * 0.72));

  const bars = last
    .map((d, i) => {
      const h = Math.round((d.added / max) * innerH);
      const x = padL + i * slot + (slot - barW) / 2;
      const y = padT + innerH - h;
      const label = `${d.date}: ${d.added} nye nedlastinger`;
      return `<rect x="${x.toFixed(1)}" y="${y}" width="${barW.toFixed(1)}" height="${Math.max(h, 1)}" rx="2" fill="#4c7dd8"><title>${label}</title></rect>`;
    })
    .join('\n  ');

  const first = last[0]?.date ?? today;
  const lastDate = last[last.length - 1]?.date ?? today;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Nedlastinger per dag">
  <text x="${padL}" y="12" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="11" fill="#8b93a7">${max} maks/dag</text>
  <line x1="${padL}" y1="${padT + innerH}" x2="${W - padR}" y2="${padT + innerH}" stroke="#8b93a7" stroke-opacity="0.35" />
  ${bars}
  <text x="${padL}" y="${H - 8}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="10" fill="#8b93a7">${first}</text>
  <text x="${W - padR}" y="${H - 8}" text-anchor="end" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="10" fill="#8b93a7">${lastDate}</text>
</svg>
`;
}

function renderReadme(rows, series) {
  const latestDate = series[series.length - 1]?.date ?? today;
  const latest = rows.filter((r) => r.date === latestDate);
  const total = latest.reduce((sum, r) => sum + r.apk, 0);
  const last7 = series.slice(-7).reduce((sum, d) => sum + d.added, 0);
  const last1 = series[series.length - 1]?.added ?? 0;
  // Nyeste release øverst, uavhengig av antall nedlastinger.
  const sorted = [...latest].sort((a, b) => compareVersions(b.tag, a.tag));

  const table = sorted
    .map((r) => {
      const share = total > 0 ? Math.round((r.apk / total) * 100) : 0;
      return `| ${r.tag} | ${r.publishedAt.slice(0, 10)} | ${r.apk} | ${share} % |`;
    })
    .join('\n');

  const trend =
    series.length < 2
      ? '_First snapshot collected. Daily deltas and the chart start with the next run._'
      : `**${last1}** downloads since the previous snapshot · **${last7}** the last 7 days.`;

  return `# Download statistics

_Updated ${latestDate} by the [Track downloads](${`https://github.com/${owner}/${repo}/actions/workflows/track-downloads.yml`}) workflow. Counts are GitHub release asset downloads only — CI artifacts, mirrors and F-Droid are not included._

**${total}** APK downloads in total. ${trend}

![Downloads per day](downloads.svg)

## Per version

Newest release first.

| Version | Published | APK downloads | Share |
|---|---|---:|---:|
${table}

Raw data: [downloads.csv](downloads.csv).
`;
}

const releases = await fetchReleases();
const snapshot = releases.map((r) => {
  const apk = r.assets.find((a) => a.name.endsWith('.apk'))?.download_count ?? 0;
  const aab = r.assets.find((a) => a.name.endsWith('.aab'))?.download_count ?? 0;
  return {
    date: today,
    tag: r.tag_name,
    publishedAt: r.published_at.slice(0, 10),
    apk,
    aab,
    total: apk + aab,
  };
});

const rows = [...readHistory(), ...snapshot];
mkdirSync(METRICS, { recursive: true });
writeFileSync(CSV, toCsv(rows));

const series = dailySeries(rows);
writeFileSync(SVG, renderSvg(series));
writeFileSync(README, renderReadme(rows, series));

const latest = series[series.length - 1];
console.log(
  `Snapshot ${today}: ${snapshot.length} releases, ${latest?.total ?? 0} APK downloads total, ${latest?.added ?? 0} since last snapshot.`,
);
