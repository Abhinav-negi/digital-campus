// `npm run share`: a public https link to this laptop. Uses a Cloudflare quick tunnel if `cloudflared` is installed (fast),
// else localhost.run over ssh (nothing to install, but its free tier adds ~4 s to every request).
// Builds the web app and serves the build (a handful of files, not Vite dev's hundreds of modules), plus the API,
// with APP_URL set to the link, so the CSRF origin check, invite/reset links and file URLs all use it.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { Resolver } from 'node:dns/promises';
import { connect } from 'node:net';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';

const root = new URL('..', import.meta.url).pathname;
const API = 3000;
const WEB = 4173; // not 5173: the built app's service worker would otherwise keep serving stale files to later `npm run dev`

/** The public URL from one line of tunnel output (localhost.run JSON or cloudflared log), or null. */
export const tunnelUrl = (line) => {
  try {
    const msg = JSON.parse(line);
    return msg?.type === 'run.localhost.tunnel.registered' && msg.data?.address ? `https://${msg.data.address}` : null;
  } catch {
    return line.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0] ?? null; // api.* shows up in cloudflared error lines
  }
};

if (process.argv.includes('--self-test')) {
  const lines = [
    'Welcome to localhost.run!',
    'To set up and manage custom domains go to https://admin.localhost.run/',
    '{"type":"run.localhost.tunnel.registered","data":{"address":"b3690958539086.app.lhr.life","port":80}}\r',
    '{"type":"run.localhost.tunnel.notice","data":{"message":"The free tier is busy","stage":"capped"}}',
    'null',
    '2026-12-10T03:00:00Z INF Requesting new quick Tunnel on trycloudflare.com...',
    '2026-12-10T03:00:01Z INF |  https://quiet-river-lamp-node.trycloudflare.com                                           |',
    '2026-12-10T03:00:02Z ERR failed to request quick Tunnel: Post "https://api.trycloudflare.com/tunnel"',
  ];
  assert.deepEqual(lines.map(tunnelUrl), [null, null, 'https://b3690958539086.app.lhr.life', null, null, null, 'https://quiet-river-lamp-node.trycloudflare.com', null]);
  console.log('share self-test ok');
  process.exit(0);
}

// Connect instead of listen: Vite binds only [::1] and the API binds *, and a test listen would itself grab the port.
const inUse = (port) =>
  new Promise((done) => {
    const s = connect({ port, host: 'localhost' }, () => (s.destroy(), done(true)));
    s.on('error', () => done(false));
  });
const portsAre = async (up) => (await inUse(API)) === up && (await inUse(WEB)) === up;
const waitPorts = async (up, seconds) => {
  for (let i = 0; i < seconds * 2 && !(await portsAre(up)); i++) await sleep(500);
};

// A fresh tunnel name takes a few seconds to appear in DNS; opening it sooner makes the Wi-Fi router cache
// "no such host" for minutes. So ask public DNS directly and print the link only once it resolves.
const publicDns = new Resolver();
publicDns.setServers(['1.1.1.1', '8.8.8.8']);
const waitDns = async (host) => {
  for (let i = 0; i < 60; i++) {
    if (await publicDns.resolve4(host).then(() => true, () => false)) return;
    await sleep(1000);
  }
};

if ((await inUse(API)) || (await inUse(WEB))) {
  console.error(`Port ${API} or ${WEB} is busy. Stop \`npm run dev\` first — share starts its own.`);
  process.exit(1);
}

console.log('Building the web app...');
if (spawnSync('npm', ['run', 'build', '-w', 'web'], { cwd: root, stdio: 'inherit' }).status !== 0) process.exit(1);

const cloudflare = spawnSync('cloudflared', ['--version']).status === 0;
const [cmd, args, name] = cloudflare
  ? ['cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${WEB}`], 'a Cloudflare quick tunnel']
  : ['ssh', ['-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=30', '-o', 'ExitOnForwardFailure=yes', '-R', `80:localhost:${WEB}`, 'nokey@localhost.run', '--', '--output', 'json'], 'localhost.run (slow: install cloudflared for a fast link, see README)'];

let url = null;
let app = null;
let stopping = false;

const banner = () =>
  console.log(
    `\n${'='.repeat(72)}\n\n  Share this link:  ${url}\n\n  Open this link on this laptop too (localhost writes are refused while sharing).\n  Ctrl+C stops sharing.\n\n${'='.repeat(72)}\n`,
  );

const startApp = () => {
  // detached: its own process group, so we can kill concurrently and everything under it in one go.
  const child = spawn(
    `${root}node_modules/.bin/concurrently`,
    ['-k', '-n', 'server,web', '-c', 'blue,magenta', 'npm run dev -w server', `npm run preview -w web -- --port ${WEB} --strictPort`],
    { cwd: root, env: { ...process.env, APP_URL: url }, stdio: ['ignore', 'inherit', 'inherit'], detached: true },
  );
  child.on('exit', () => !child.stopped && shutdown(1, 'The app stopped (see the error above), so sharing stopped.'));
  app = child;
};

const stopApp = async () => {
  if (!app) return;
  const child = app;
  app = null;
  child.stopped = true;
  const kill = (sig) => {
    try {
      process.kill(-child.pid, sig);
    } catch {} // group already gone
  };
  kill('SIGTERM');
  await waitPorts(false, 10);
  kill('SIGKILL'); // stragglers that ignored SIGTERM
};

const shutdown = async (code, message) => {
  if (stopping) return;
  stopping = true;
  if (message) console.error(`\n${message}`);
  tunnel.kill();
  await stopApp();
  process.exit(code);
};

const tunnel = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] }); // ssh: stdin stays open, EOF would end the session
// Set `stopping` synchronously: Ctrl+C also hits the tunnel, and its exit must not read as a dropped tunnel.
// SIGHUP: closing the terminal must not orphan the detached app.
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => shutdown(0));
tunnel.on('error', (e) => shutdown(1, `Could not run ${cmd}: ${e.message}`));
tunnel.on('exit', () => shutdown(1, `The tunnel closed (${cmd} exited). Run \`npm run share\` again for a new link.`));
console.log(`Opening a tunnel through ${name}...`);

let queue = Promise.resolve();
const onLine = (line) => {
  const found = tunnelUrl(line);
  if (!found || stopping || found === url) return;
  const moved = url !== null;
  url = found;
  queue = queue.then(async () => {
    if (moved) {
      console.log(`\nThe free link rotated to ${url}; restarting the app for it...`);
      await stopApp();
    }
    if (stopping) return;
    startApp();
    await waitPorts(true, 90);
    await waitDns(new URL(url).hostname);
    if (!stopping) banner();
  });
};
// readline: localhost.run's registered line carries a QR code and spans several chunks; cloudflared logs to stderr.
createInterface({ input: tunnel.stdout }).on('line', onLine);
createInterface({ input: tunnel.stderr }).on('line', (line) => (onLine(line), cloudflare || console.error(line)));
