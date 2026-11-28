// Renders poster/frontpage.html to entry.png at exactly 1024 x 1024.
// Authoring tool only (uses the Chromium from the Playwright cache); the entry
// itself (main.ts) only copies entry.png.
//   node poster/render.mjs
// Talks to headless Chromium over Chrome DevTools Protocol with Node's
// built-in WebSocket client — no npm packages needed.
import { spawn } from 'node:child_process';
import { readdirSync, mkdtempSync, writeFileSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pngOut = join(here, '..', 'entry.png');
const pageUrl = 'file://' + join(here, 'frontpage.html');

const cacheDir = join(process.env.HOME, '.cache', 'ms-playwright');
const chromeBin = readdirSync(cacheDir)
  .filter(d => d.startsWith('chromium-'))
  .flatMap(d => [join(cacheDir, d, 'chrome-linux64', 'chrome'), join(cacheDir, d, 'chrome-linux', 'chrome')])
  .find(p => { try { return statSync(p).isFile(); } catch { return false; } });
if (!chromeBin) throw new Error('no Chromium found under ~/.cache/ms-playwright');

const profileDir = mkdtempSync(join(tmpdir(), 'ni27v2-render-'));
const chrome = spawn(chromeBin, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--hide-scrollbars', `--user-data-dir=${profileDir}`, '--remote-debugging-port=9223',
  '--remote-debugging-address=127.0.0.1', 'about:blank'], { stdio: 'ignore' });

const wait = ms => new Promise(r => setTimeout(r, ms));
async function waitForDevtools() {
  for (let i = 0; i < 75; i++) {
    try { const r = await fetch('http://127.0.0.1:9223/json/version'); if (r.ok) return; } catch {}
    await wait(200);
  }
  throw new Error('chrome devtools did not come up');
}

let socket;
try {
  await waitForDevtools();
  let target;
  try {
    target = await (await fetch('http://127.0.0.1:9223/json/new?about:blank', { method: 'PUT' })).json();
  } catch {
    target = await (await fetch('http://127.0.0.1:9223/json/new?about:blank')).json();
  }
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { socket.onopen = res; socket.onerror = rej; });
  let nextId = 0;
  const awaiting = new Map();
  const seenEvents = [];
  socket.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && awaiting.has(msg.id)) { awaiting.get(msg.id)(msg); awaiting.delete(msg.id); }
    else if (msg.method) seenEvents.push(msg.method);
  };
  const call = (method, params = {}) => new Promise((res, rej) => {
    const i = ++nextId;
    awaiting.set(i, m => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)));
    socket.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => { if (awaiting.has(i)) { awaiting.delete(i); rej(new Error('timeout ' + method)); } }, 20000);
  });
  const waitForEvent = async (method, ms = 20000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (seenEvents.includes(method)) return; await wait(100); }
    throw new Error('no event ' + method);
  };

  await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1024, height: 1024, deviceScaleFactor: 1, mobile: false });
  await call('Page.navigate', { url: pageUrl });
  await waitForEvent('Page.loadEventFired');
  await call('Runtime.evaluate', { expression: `document.fonts.ready.then(() => 'ready')`, awaitPromise: true });

  // Fail loudly if anything spills past its box or the 1024 canvas.
  const overflow = await call('Runtime.evaluate', { expression: `(() => {
    const bad = [];
    for (const el of document.querySelectorAll('.tile, h1, .dayline, .figures, .datebox, .alsolist, .footbar, .metabar, .deck')) {
      const r = el.getBoundingClientRect();
      if (r.bottom > 1024.5 || r.right > 1024.5 || el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
        bad.push(el.className + ': ' + el.textContent.trim().slice(0, 50));
    }
    return JSON.stringify({ bad, bodyH: document.body.scrollHeight });
  })()`, returnByValue: true });
  const shot = await call('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1024, height: 1024, scale: 1 } });
  writeFileSync(pngOut, Buffer.from(shot.data, 'base64'));
  console.log('wrote', pngOut, statSync(pngOut).size, 'bytes;', overflow.result.value);
  if (JSON.parse(overflow.result.value).bad.length) process.exit(1);
} finally {
  try { socket?.close(); } catch {}
  chrome.kill('SIGKILL');
  rmSync(profileDir, { recursive: true, force: true });
}
