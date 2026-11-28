// Hard QC for the 27 Nov front page (v2): measures EVERY text-bearing element
// for overflow — each tile (headline, deck, source, kicker), every ALSO list
// item, every DATE CHECK item, the timeline, figures, chips, meta, footer.
// A tile whose inner text wraps past its box, or any element spilling past the
// 1024 canvas, is reported with the exact text. Exit 1 on any failure.
//   node poster/diag.mjs
import { spawn } from 'node:child_process';
import { readdirSync, mkdtempSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pageUrl = 'file://' + join(here, 'frontpage.html');
const cacheDir = join(process.env.HOME, '.cache', 'ms-playwright');
const chromeBin = readdirSync(cacheDir)
  .filter(d => d.startsWith('chromium-'))
  .flatMap(d => [join(cacheDir, d, 'chrome-linux64', 'chrome'), join(cacheDir, d, 'chrome-linux', 'chrome')])
  .find(p => { try { return statSync(p).isFile(); } catch { return false; } });
if (!chromeBin) throw new Error('no Chromium found under ~/.cache/ms-playwright');

const profileDir = mkdtempSync(join(tmpdir(), 'ni27v2-diag-'));
const chrome = spawn(chromeBin, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--hide-scrollbars', `--user-data-dir=${profileDir}`, '--remote-debugging-port=9224',
  '--remote-debugging-address=127.0.0.1', 'about:blank'], { stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms));
let socket;
try {
  for (let i = 0; i < 75; i++) {
    try { const r = await fetch('http://127.0.0.1:9224/json/version'); if (r.ok) break; } catch {}
    await wait(200);
  }
  let target;
  try {
    target = await (await fetch('http://127.0.0.1:9224/json/new?about:blank', { method: 'PUT' })).json();
  } catch {
    target = await (await fetch('http://127.0.0.1:9224/json/new?about:blank')).json();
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
  const result = await call('Runtime.evaluate', { expression: `(() => {
    const problems = [];
    const check = (el, label) => {
      const r = el.getBoundingClientRect();
      const overH = el.scrollHeight - el.clientHeight, overW = el.scrollWidth - el.clientWidth;
      if (r.bottom > 1024.5 || r.right > 1024.5 || overH > 1 || overW > 1)
        problems.push(label + ' :: ' + el.textContent.trim().slice(0, 60) + ' (dh=' + overH + ' dw=' + overW + ' bottom=' + Math.round(r.bottom) + ' right=' + Math.round(r.right) + ')');
    };
    // every tile, and every text child inside it
    document.querySelectorAll('.tile').forEach((tile, i) => {
      check(tile, 'tile ' + (i + 1));
      tile.querySelectorAll('h3, p, .src, .kicker2').forEach(el => check(el, 'tile ' + (i + 1) + ' ' + el.tagName.toLowerCase()));
    });
    // every list item, date-check item, timeline cell, figure cell, chip
    document.querySelectorAll('.alsolist .it').forEach((el, i) => check(el, 'also ' + (16 + i)));
    document.querySelectorAll('.datebox .it').forEach((el, i) => check(el, 'datecheck ' + (i + 1)));
    document.querySelectorAll('.daycell').forEach((el, i) => check(el, 'timeline ' + (i + 1)));
    document.querySelectorAll('.figcell').forEach((el, i) => check(el, 'figure ' + (i + 1)));
    document.querySelectorAll('.chip').forEach((el, i) => check(el, 'chip ' + (i + 1)));
    document.querySelectorAll('h1, .deck, .metabar, .kicker, .footbar, .footbar .legend, .footbar .note, .mapcap, .lower, h2').forEach(el => check(el, el.className || el.tagName));
    // tile text must not be clipped by the tile box: compare each text child's
    // bottom against its tile's bottom (with 2px slack)
    document.querySelectorAll('.tile').forEach((tile, i) => {
      const tr = tile.getBoundingClientRect();
      tile.querySelectorAll('h3, p, .src').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.bottom > tr.bottom + 1) problems.push('tile ' + (i + 1) + ' text past box :: ' + el.textContent.trim().slice(0, 50));
      });
    });
    return JSON.stringify({ problems, tiles: document.querySelectorAll('.tile').length,
      also: document.querySelectorAll('.alsolist .it').length,
      dc: document.querySelectorAll('.datebox .it').length, bodyH: document.body.scrollHeight });
  })()`, returnByValue: true });
  const out = JSON.parse(result.result.value);
  console.log(JSON.stringify(out, null, 1));
  if (out.problems.length) process.exit(1);
} finally {
  try { socket?.close(); } catch {}
  chrome.kill('SIGKILL');
  rmSync(profileDir, { recursive: true, force: true });
}
