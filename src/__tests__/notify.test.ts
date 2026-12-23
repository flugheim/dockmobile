/**
 * Tester for varsellogikken (diff mellom to øyeblikksbilder).
 */
import {
  defaultRules,
  diffNotifications,
  parseRules,
  parseSnapshot,
  ruleKey,
  type NotifyRules,
  type NotifySnapshot,
} from '../utils/notifyDiff';

declare const process: { exit(code: number): never };
let failures = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    console.log(`  ok - ${name}`);
  } else {
    failures++;
    console.log(`  FAIL - ${name}`, extra ?? '');
  }
}

// parseRules / parseSnapshot
check('rules: null gir standard (av)', parseRules(null).enabled === false);
check('rules: ugyldig JSON gir standard', parseRules('{ikke json').envOffline.length === 0);
const parsedRules = parseRules(
  JSON.stringify({ enabled: true, envOffline: ['e1'], stacks: ['e1:web'], containers: ['e1:c1', 5, ''] }),
);
check('rules: gyldige felt leses', parsedRules.enabled && parsedRules.envOffline[0] === 'e1' && parsedRules.stacks[0] === 'e1:web');
check('rules: ugyldige listeelementer filtreres', parsedRules.containers.length === 1);
check('snapshot: null/ugyldig gir null', parseSnapshot(null) === null && parseSnapshot('nope') === null);
const snapRound = parseSnapshot(
  JSON.stringify({ e1: { online: true, containers: { c1: { name: 'web', state: 'running' } }, stacks: { media: 'running' } } }),
);
check('snapshot: leses tilbake', snapRound?.e1.online === true && snapRound.e1.containers.c1.state === 'running' && snapRound.e1.stacks.media === 'running');

const rules = (patch: Partial<NotifyRules> = {}): NotifyRules => ({ ...defaultRules(), enabled: true, ...patch });
const snap = (patch: Partial<NotifySnapshot> = {}): NotifySnapshot => ({
  e1: { online: true, containers: { c1: { name: 'web', state: 'running' } }, stacks: { media: 'running' } },
  ...patch,
});
const names = { e1: 'Servarr' };

// Avslått = ingenting
check(
  'avslåtte varsler gir ingen meldinger',
  diffNotifications(snap(), snap({ e1: { online: false, containers: {}, stacks: {} } }), defaultRules(), 'en', names).length === 0,
);

// Miljø offline
const offRules = rules({ envOffline: ['e1'] });
const offlineNext = snap({ e1: { online: false, containers: {}, stacks: {} } });
const envDown = diffNotifications(snap(), offlineNext, offRules, 'en', names);
check('miljø: online -> offline gir ett varsel', envDown.length === 1 && envDown[0].title === 'Environment unreachable' && envDown[0].body === 'Servarr');
check('miljø: allerede offline ved første sjekk gir ett varsel', diffNotifications(null, offlineNext, offRules, 'en', names).length === 1);
check('miljø: fortsatt offline gjentar ikke', diffNotifications(offlineNext, offlineNext, offRules, 'en', names).length === 0);
check('miljø: tilbake online gir ingen varsel', diffNotifications(offlineNext, snap(), offRules, 'en', names).length === 0);
check('miljø: uten regel ingen varsel', diffNotifications(snap(), offlineNext, rules(), 'en', names).length === 0);

// Containere
const cRules = rules({ containers: [ruleKey('e1', 'c1')] });
const exited = snap({ e1: { online: true, containers: { c1: { name: 'web', state: 'exited' } }, stacks: {} } });
const cDown = diffNotifications(snap(), exited, cRules, 'en', names);
check('container: running -> exited gir varsel', cDown.length === 1 && cDown[0].title === 'Container stopped' && cDown[0].body === 'web · Stopped');
check('container: norsk tekst', diffNotifications(snap(), exited, cRules, 'nb', names)[0]?.title === 'Container stoppet');
check('container: allerede stoppet ved første sjekk gir ett varsel', diffNotifications(null, exited, cRules, 'en', names).length === 1);
check('container: kjørende ved første sjekk gir ingen varsel', diffNotifications(null, snap(), cRules, 'en', names).length === 0);
check('container: fortsatt stoppet gjentar ikke', diffNotifications(exited, exited, cRules, 'en', names).length === 0);
check('container: start igjen gir ingen varsel', diffNotifications(exited, snap(), cRules, 'en', names).length === 0);
const paused = snap({ e1: { online: true, containers: { c1: { name: 'web', state: 'paused' } }, stacks: {} } });
const cPaused = diffNotifications(snap(), paused, cRules, 'en', names);
check('container: pauset regnes som nede', cPaused.length === 1 && cPaused[0].body === 'web · Paused');
check('container: uten regel ingen varsel', diffNotifications(snap(), exited, rules(), 'en', names).length === 0);

// Stacker
const sRules = rules({ stacks: [ruleKey('e1', 'media')] });
const stackStopped = snap({ e1: { online: true, containers: {}, stacks: { media: 'stopped' } } });
const sDown = diffNotifications(snap(), stackStopped, sRules, 'en', names);
check('stack: running -> stopped gir varsel', sDown.length === 1 && sDown[0].title === 'Stack stopped' && sDown[0].body === 'media');
const partial = snap({ e1: { online: true, containers: {}, stacks: { media: 'partial' } } });
check('stack: partial -> stopped gir varsel', diffNotifications(partial, stackStopped, sRules, 'en', names).length === 1);
check('stack: fortsatt stoppet gjentar ikke', diffNotifications(stackStopped, stackStopped, sRules, 'en', names).length === 0);
check('stack: allerede stoppet ved første sjekk gir ett varsel', diffNotifications(null, stackStopped, sRules, 'en', names).length === 1);
check('stack: kjørende ved første sjekk gir ingen varsel', diffNotifications(null, snap(), sRules, 'en', names).length === 0);

// Flere regler samtidig
const all = rules({ envOffline: ['e1'], containers: [ruleKey('e1', 'c1')], stacks: [ruleKey('e1', 'media')] });
const bothDown = diffNotifications(snap(), stackStopped, all, 'en', names);
check('flere: kun stack-regelen utløses når bare stacken stopper', bothDown.length === 1 && bothDown[0].title === 'Stack stopped');

if (failures > 0) {
  console.log(`\n${failures} TESTER FEILET`);
  process.exit(1);
}
console.log('\nALLE VARSLETESTER BESTÅTT');
