/**
 * Enhetstester for normaliseringen av API-svar.
 * Kjør: npx tsc -p tsconfig.test.json && node dist-test/client.test.js
 */
import {
  normalizeActivity,
  normalizeContainers,
  normalizeContainerStats,
  normalizeImages,
  normalizeLogs,
  normalizeNetworks,
  normalizePendingUpdates,
  normalizePrune,
  normalizeStacks,
  normalizeStackStats,
  normalizeVolumes,
  extractUpdateIds,
  stripAnsi,
  toArray,
} from '../api/client';
import { releaseNotesUrl } from '../utils/releaseNotes';

let failures = 0;
declare const process: { exit(code: number): never };
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    console.log(`  ok - ${name}`);
  } else {
    failures++;
    console.log(`  FAIL - ${name}`, extra ?? '');
  }
}

// 1. Flat container-liste (forventet hovedform)
const flat = [
  { id: 'abc123', name: 'nginx', image: 'nginx:latest', state: 'running', status: 'Up 2 hours' },
  { id: 'def456', name: '/db', image: 'postgres:16', state: 'exited', status: 'Exited (0) 5 minutes ago' },
];
const c1 = normalizeContainers(flat);
check('flat liste: 2 containere', c1.length === 2);
check('navn uten ledende /', c1[1].name === 'db');
check('state leses', c1[0].state === 'running' && c1[1].state === 'exited');
check('image leses', c1[0].image === 'nginx:latest');

check(
  'GHCR release notes',
  releaseNotesUrl('ghcr.io/seerr-team/seerr:latest') === 'https://github.com/seerr-team/seerr/releases',
);
check(
  'LinuxServer release notes',
  releaseNotesUrl('lscr.io/linuxserver/sonarr:latest') === 'https://github.com/linuxserver/docker-sonarr/releases',
);
check('ukjent image har ingen release-lenke', releaseNotesUrl('postgres:16-alpine') === null);

// 2. Innpakketliste
const wrapped = { containers: flat };
check('innpakket {containers: []}', normalizeContainers(wrapped).length === 2);

// 3. Docker-inspect-stil (store forbokstaver)
const dockerStyle = [{ Id: 'xyz789', Names: ['/watchtower'], Image: 'ghcr.io/containrrr/watchtower:latest', State: { Status: 'running' } }];
const c3 = normalizeContainers(dockerStyle);
check('docker-stil: navn fra Names', c3[0].name === 'watchtower');
check('docker-stil: image fra Image', c3[0].image.includes('watchtower'));
check('docker-stil: state fra State.Status', c3[0].state === 'running');

// 4. Oppdateringsflagg i ulike varianter
check('flagg updateAvailable', normalizeContainers([{ id: 'a', name: 'a', updateAvailable: true }])[0].updateAvailable);
check('flagg hasUpdate', normalizeContainers([{ id: 'b', name: 'b', hasUpdate: true }])[0].updateAvailable);
check('flagg newDigest', normalizeContainers([{ id: 'c', name: 'c', newDigest: 'sha256:aa' }])[0].updateAvailable);
check('flagg hasImageUpdate', normalizeContainers([{ id: 'd', name: 'd', hasImageUpdate: true }])[0].updateAvailable);

// 5. extractUpdateIds fra ulike former
check('ids fra array', extractUpdateIds([{ containerId: 'a' }, { containerId: 'b' }]).size === 2);
check('ids fra {updates:[...]}', extractUpdateIds({ updates: [{ containerId: 'x', newDigest: 'sha256:1' }] }).has('x'));
check('ids fra map', extractUpdateIds({ 'id-1': { hasUpdate: true } }).has('id-1'));
check('ingen ids fra tom', extractUpdateIds({ containers: [] }).size === 0);

// 6) Resten av logg-normaliseringen
check('logger som tekst', normalizeLogs('linje1\nlinje2').length === 2);
check('logger som {logs}', normalizeLogs({ logs: 'a\nb\nc' }).length === 3);
check('ANSI fjernes', stripAnsi('\u001b[32mgrønn\u001b[0m') === 'grønn');
check('logger med ANSI', normalizeLogs({ logs: '\u001b[31mfeil\u001b[0m' })[0].text === 'feil');

// 7) toArray-fallback
check('toArray direkte array', toArray([1, 2]).length === 2);
check('toArray nøstet nøkkel', toArray({ data: [1] }).length === 1);
check('toArray tomt objekt', toArray({}).length === 0);

// 8) normalizePendingUpdates: bare reelle image-oppdateringer
const modernPending = {
  pendingUpdates: [
    { containerId: 'a', containerName: 'a', hasImageUpdate: true },
    { containerId: 'b', containerName: 'b', hasImageUpdate: false, pinnedToDigest: true },
    { containerId: 'c', containerName: 'c', hasImageUpdate: false, newerVersion: { tag: '2.0' } },
    { containerId: 'd', containerName: 'd', hasImageUpdate: false, releaseAgeRemainingHours: 12 },
  ],
};
const modernNorm = normalizePendingUpdates(modernPending);
check('pending: kun reelle oppdateringer beholdes', modernNorm.length === 1 && modernNorm[0].id === 'a');
const legacyPending = { pendingUpdates: [{ containerId: 'x' }, { containerId: 'y' }] };
check('pending: eldre svar uten flagg tar alle', normalizePendingUpdates(legacyPending).length === 2);
const pinnedOnly = { pendingUpdates: [{ containerId: 'p', hasImageUpdate: false, pinnedToDigest: true }] };
check('pending: kun pinned gir ingen oppdatering', normalizePendingUpdates(pinnedOnly).length === 0);
const wrappedPending = { data: [{ containerId: 'w', hasImageUpdate: true }] };
check('pending: innpakket form', normalizePendingUpdates(wrappedPending).length === 1);

// 9) normalizeStacks
const stacks = normalizeStacks([
  {
    name: 'web',
    status: 'running',
    health: 'healthy',
    containers: ['a', 'b'],
    containerDetails: [
      { id: 'a', name: 'web-1', service: 'web', state: 'running', image: 'nginx:latest', updateAvailable: true },
      { id: 'b', name: 'web-2', service: 'db', state: 'exited', image: 'postgres:16' },
    ],
    updateCount: 1,
  },
  { name: 'db', status: 'stopped', containers: [], containerDetails: [] },
]);
check('stacks: to stacks', stacks.length === 2);
check('stacks: teller containere', stacks.find((s) => s.name === 'web')!.containerCount === 2);
check('stacks: kjørende', stacks.find((s) => s.name === 'web')!.runningCount === 1);
check('stacks: oppdateringer', stacks.find((s) => s.name === 'web')!.updateCount === 1);
check('stacks: helse', stacks.find((s) => s.name === 'web')!.health === 'healthy');
check('stacks: containerdetaljer', stacks.find((s) => s.name === 'web')!.containers[0].service === 'web');
const wrappedStacks = normalizeStacks({ stacks: [{ name: 's', containers: [], containerDetails: [] }] });
check('stacks: innpakket form', wrappedStacks.length === 1);
const emptyStacks = normalizeStacks([{ name: '', containers: [] }]);
check('stacks: tomme navn filtreres', emptyStacks.length === 0);


// 10) Live ressursbruk: GET /api/containers/stats og /api/stack-stats
const cStats = normalizeContainerStats([
  { id: 'c1', name: 'tautulli', stack: 'media', cpuPercent: 1.42, memoryUsage: 100, memoryLimit: 1000, memoryPercent: 10, networkRx: 5, networkTx: 6, blockRead: 7, blockWrite: 8 },
  { id: 'c2', name: 'standalone', stack: null, cpuPercent: 0, memoryUsage: 50, memoryLimit: 100 },
  { name: '' },
]);
check('container-stats: to gyldige rader', cStats.length === 2);
check('container-stats: felter leses', cStats[0].cpuPercent === 1.42 && cStats[0].memoryUsage === 100 && cStats[0].stack === 'media');
check('container-stats: memoryPercent regnes ut når den mangler', cStats[1].memoryPercent === 50);
check('container-stats: stack null når standalone', cStats[1].stack === null);
const sStats = normalizeStackStats({ stats: [{ name: 'media', cpuPercent: 2.5, memoryUsage: 300, memoryLimit: 2000, runningCount: 3 }] });
check('stack-stats: innpakket form', sStats.length === 1 && sStats[0].name === 'media' && sStats[0].runningCount === 3);
check('stack-stats: tomt objekt gir tom liste', normalizeStackStats({}).length === 0);

// 11) Images / volumer / nettverk
const imgs = normalizeImages([
  { Id: 'sha256:aaa', RepoTags: ['nginx:latest', 'nginx:1.27'], Size: 142000000, Created: 1719830400 },
  { Id: 'sha256:bbb', RepoTags: null, Size: 1000, Created: 1719830400 },
  { RepoTags: ['uten-id'] },
]);
check('images: to gyldige', imgs.length === 2);
check('images: alle tagger beholdes', imgs[0].repoTags.length === 2);
check('images: null-tagger blir tom liste', imgs[1].repoTags.length === 0);
const vols = normalizeVolumes({ volumes: [{ Name: 'media_data', Driver: 'local', Mountpoint: '/mnt', Scope: 'local', CreatedAt: '2026-06-01T10:00:00Z' }, { Name: '' }] });
check('volumes: felter og filtrering', vols.length === 1 && vols[0].name === 'media_data' && vols[0].createdAt === '2026-06-01T10:00:00Z');
const nets = normalizeNetworks([
  { Id: 'n1', Name: 'bridge', Driver: 'bridge', Scope: 'local', Internal: false, Attachable: true },
  { Name: 'isolated', Internal: true },
]);
check('networks: to nettverk', nets.length === 2);
check('networks: interne flagg', nets[1].internal === true && nets[0].internal === false);
check('networks: mangler id bruker navn', nets[1].id === 'isolated');

// 12) Prune-svar
const pruned = normalizePrune(
  { success: true, result: { ImagesDeleted: [{ Id: 'a' }, null, { Id: 'b' }], SpaceReclaimed: 1024 } },
  'ImagesDeleted',
);
check('prune: teller slettede og frigjort plass', pruned.removed === 2 && pruned.reclaimed === 1024);
const prunedNet = normalizePrune({ success: true, result: { NetworksDeleted: ['bridge-old'] } }, 'NetworksDeleted');
check('prune: nettverk uten plass', prunedNet.removed === 1 && prunedNet.reclaimed === 0);
let pruneFailed = false;
try {
  normalizePrune({ success: false, error: 'Failed to prune images' }, 'ImagesDeleted');
} catch (e) {
  pruneFailed = e instanceof Error && e.message === 'Failed to prune images';
}
check('prune: success:false kaster feil', pruneFailed);


// 13) Aktivitetslogg: GET /api/activity
const act = normalizeActivity({
  events: [
    { id: 5, environmentId: 2, environmentName: 'Servarr', containerId: 'abc', containerName: 'tautulli', image: 'lscr.io/linuxserver/tautulli:latest', action: 'UPDATE', timestamp: '2026-12-17T05:00:00Z', actorAttributes: { name: 'auto' } },
    { id: '6', container_id: 'def', action: 'oom', timestamp: '2026-12-17T06:00:00Z' },
    { action: 'start' },
  ],
  total: 12,
  limit: 50,
  offset: 0,
});
check('activity: to gyldige hendelser', act.events.length === 2);
check('activity: total leses', act.total === 12);
check('activity: handling i små bokstaver', act.events[0].action === 'update');
check('activity: containernavn faller tilbake til id', act.events[1].containerName === 'def');
check('activity: aktørattributter', act.events[0].actorAttributes?.name === 'auto' && act.events[1].actorAttributes === null);
const actEmpty = normalizeActivity({ events: [] });
check('activity: tom liste', actEmpty.events.length === 0 && actEmpty.total === 0);
const actRaw = normalizeActivity([{ id: 1, action: 'start' }]);
check('activity: rå array godtas', actRaw.events.length === 1 && actRaw.total === 1);

console.log(failures === 0 ? '\\nALLE TESTER BESTÅTT' : `\\n${failures} FEIL`);
process.exit(failures === 0 ? 0 : 1);
