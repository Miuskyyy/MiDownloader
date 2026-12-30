// MiDownloader service worker: menangkap alamat media, antrean unduhan, progres, menu klik kanan.

const store = new Map(); // tabId -> [entry media]
const jobs = new Map(); // jobId -> catatan pekerjaan (disimpan juga di storage.session)
const queue = [];
const hlsCache = new Map();
const forced = new Map(); // url -> path (memaksa nama file kita)
const persistTimers = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let active = 0;
let maxPar = 3;
let paused = false;

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'sync' && ch.maxParallel) maxPar = Math.max(1, Number(ch.maxParallel.newValue) || 3);
});

// ---------- Pemulihan setelah service worker tertidur ----------
const ready = (async () => {
  try {
    // setelan antrean harus terbaca dulu sebelum antrean dijalankan lagi
    const [all, cfg] = await Promise.all([chrome.storage.session.get(null), chrome.storage.sync.get({ maxParallel: 3 })]);
    maxPar = Math.max(1, Number(cfg.maxParallel) || 3);
    paused = !!all.paused;
    for (const [k, v] of Object.entries(all)) {
      if (k.startsWith('tab_')) store.set(Number(k.slice(4)), v);
      else if (k.startsWith('job_') && v && typeof v === 'object') jobs.set(k.slice(4), v);
    }
    const alive = (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length;
    // urutan antrean mengikuti waktu dibuat, bukan urutan acak ID
    for (const [id, j] of [...jobs].sort((a, b) => (a[1].at || 0) - (b[1].at || 0))) {
      if (j.state === 'queued') queue.push(id);
      else if (j.state === 'run') {
        active++;
        if (j.dlId != null) watchDirect(id);
        else if (j.off && alive) offCount++;
        else setTimeout(() => finishJob(id, 'error', 'Terputus. Tekan Coba lagi.'), 0);
      }
    }
    pump();
  } catch (e) {}
})();

const saveJob = (id) => { const j = jobs.get(id); if (j) chrome.storage.session.set({ ['job_' + id]: j }).catch(() => {}); };

function persist(tabId) {
  clearTimeout(persistTimers.get(tabId));
  persistTimers.set(tabId, setTimeout(() => chrome.storage.session.set({ ['tab_' + tabId]: store.get(tabId) || [] }).catch(() => {}), 400));
}

// ---------- Menangkap media dari lalu lintas jaringan ----------
chrome.webRequest.onResponseStarted.addListener(
  async (d) => {
    try {
      if (d.tabId < 0 || (d.statusCode !== 200 && d.statusCode !== 206)) return;
      let u;
      try { u = new URL(d.url); } catch (e) { return; }
      if (/googlevideo\.com$/.test(u.hostname)) return; // potongan YouTube tidak berguna di sini
      const path = u.pathname.toLowerCase();
      const h = {};
      for (const x of d.responseHeaders || []) h[x.name.toLowerCase()] = x.value || '';
      const ct = (h['content-type'] || '').toLowerCase().split(';')[0].trim();
      let type = null;
      if (ct.includes('mpegurl') || path.endsWith('.m3u8')) type = 'hls';
      else if (ct === 'video/mp2t' || ct === 'application/dash+xml' || /\.(ts|m4s|cmfv|cmfa|cmft|cmfm|mpd|aac)$/.test(path)) return;
      else if (ct.startsWith('audio/')) type = 'audio';
      else if (ct.startsWith('video/')) type = 'video';
      else if ((ct === 'application/octet-stream' || ct === 'binary/octet-stream' || ct === '') && /\.(mp4|m4v|mov|webm|m4a|mp3)$/.test(path)) type = /\.(m4a|mp3)$/.test(path) ? 'audio' : 'video';
      else return;

      let size = 0;
      const cr = h['content-range'];
      const m = cr && /\/(\d+)$/.exec(cr);
      size = m ? Number(m[1]) : Number(h['content-length']) || 0;
      let url = d.url;
      if (u.searchParams.has('bytestart') || u.searchParams.has('byteend')) {
        u.searchParams.delete('bytestart'); u.searchParams.delete('byteend');
        url = u.toString();
        if (!m) size = 0;
      }
      if (type !== 'hls' && size && size < 40000) return;
      await ready;
      const arr = store.get(d.tabId) || [];
      if (arr.some((e) => e.url === url)) return;
      arr.push({ url, type, size, ct, time: Date.now(), frameId: d.frameId });
      while (arr.length > 200) { const i = arr.findIndex((e) => e.type !== 'hls'); arr.splice(Math.max(0, i), 1); }
      store.set(d.tabId, arr);
      persist(d.tabId);
    } catch (e) {}
  },
  { urls: ['<all_urls>'], types: ['media', 'xmlhttprequest', 'other'] },
  ['responseHeaders']
);
chrome.tabs.onRemoved.addListener((tabId) => { store.delete(tabId); chrome.storage.session.remove('tab_' + tabId).catch(() => {}); });

// ---------- HLS ----------
const absUrl = (u, base) => new URL(u, base).toString();
function parseAttrs(s) { const o = {}; const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g; let m; while ((m = re.exec(s))) o[m[1]] = m[2].replace(/^"|"$/g, ''); return o; }
// 1920x800 tetap 1080p, 1080x1920 (tegak) juga 1080p
function resLabel(r) { const [w, h] = String(r || '0x0').split('x').map(Number); return Math.max(Math.min(w, h), Math.round(Math.max(w, h) * 9 / 16)) || 0; }
function parseMaster(txt, base) {
  const L = txt.split(/\r?\n/), audios = [], variants = [];
  for (const line of L) if (line.startsWith('#EXT-X-MEDIA:')) { const a = parseAttrs(line.slice(13)); if (a.TYPE === 'AUDIO' && a.URI) audios.push({ group: a['GROUP-ID'], url: absUrl(a.URI, base), def: a.DEFAULT === 'YES' }); }
  for (let i = 0; i < L.length; i++) {
    if (!L[i].startsWith('#EXT-X-STREAM-INF:')) continue;
    const a = parseAttrs(L[i].slice(18));
    let j = i + 1;
    while (j < L.length && (!L[j] || L[j].startsWith('#'))) j++;
    if (!L[j]) continue;
    const grp = audios.filter((x) => x.group === a.AUDIO), au = grp.find((x) => x.def) || grp[0];
    variants.push({ url: absUrl(L[j].trim(), base), height: resLabel(a.RESOLUTION) || Number((String(a.NAME || '').match(/\d{3,4}/) || L[j].match(/(2160|1440|1080|720|480|360|240)p?/) || []).pop()) || 0, bw: Number(a.BANDWIDTH) || 0, audioUrl: au ? au.url : '' });
  }
  variants.sort((a, b) => b.height - a.height || b.bw - a.bw);
  return variants;
}
function mediaInfo(txt) { let d = 0; const re = /#EXTINF:([\d.]+)/g; let m; while ((m = re.exec(txt))) d += Number(m[1]); return { duration: d, live: !txt.includes('#EXT-X-ENDLIST') }; }
async function analyzeHls(url) {
  const hit = hlsCache.get(url);
  if (hit && Date.now() - hit.t < 300000) return hit;
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error('Playlist tidak bisa dibuka (' + res.status + ')');
  const txt = await res.text();
  let variants = [], info = { duration: 0, live: false };
  if (txt.includes('#EXT-X-STREAM-INF')) {
    variants = parseMaster(txt, url);
    if (variants[0]) { try { info = mediaInfo(await (await fetch(variants[0].url, { credentials: 'include' })).text()); } catch (e) {} }
  } else { info = mediaInfo(txt); variants = [{ url, height: 0, bw: 0, audioUrl: '' }]; }
  const out = { variants, duration: info.duration, live: info.live, t: Date.now() };
  hlsCache.set(url, out);
  return out;
}

// ---------- Kartu progres ke halaman ----------
async function notify(id, data) {
  await ready;
  const j = jobs.get(id);
  if (!j || j.tabId == null) return;
  j.last = data; // supaya side bar bisa menampilkan progres lagi setelah F5
  chrome.tabs.sendMessage(j.tabId, Object.assign({ type: 'um-progress', jobId: id, label: j.label }, data), { frameId: j.frameId || 0 }).catch(() => {});
}

let histChain = Promise.resolve();
function addHistory(id, j, state, text) { return (histChain = histChain.then(() => writeHistory(id, j, state, text))); }
async function writeHistory(id, j, state, text) {
  try {
    const { hist = [] } = await chrome.storage.local.get('hist');
    const keep = j.job && !(j.job.url && String(j.job.url).startsWith('data:')) ? j.job : null;
    const entry = { id, label: j.label, state, text: String(text || '').slice(0, 160), time: Date.now(), job: keep, tabId: j.tabId, frameId: j.frameId };
    const next = [entry, ...hist.filter((h) => h.id !== id)].slice(0, 40);
    await chrome.storage.local.set({ hist: next });
  } catch (e) {}
}

// ---------- Offscreen ----------
let offCount = 0;
// Beberapa unduhan bisa mulai bersamaan: cukup satu yang membuat halaman pemroses, sisanya ikut menunggu
let offMaking = null;
function ensureOffscreen() {
  if (!offMaking) offMaking = (async () => {
    const ctx = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    if (ctx.length) return;
    await chrome.offscreen.createDocument({ url: 'dl.html', reasons: ['BLOBS'], justification: 'Memproses dan menggabungkan file media sebelum disimpan' });
  })().finally(() => { offMaking = null; });
  return offMaking;
}
async function closeOffscreenIfIdle() {
  if (offCount > 0) return;
  try { await chrome.offscreen.closeDocument(); } catch (e) {}
}

const refererRule = (id, referer, hosts) => ({ id, priority: 2, action: { type: 'modifyHeaders', requestHeaders: [{ header: 'referer', operation: 'set', value: referer }] },
  condition: { initiatorDomains: [chrome.runtime.id], requestDomains: hosts, resourceTypes: ['xmlhttprequest', 'media', 'other'] } });
// server potongan video baru diketahui setelah playlist dibaca
async function addHosts(id, more) {
  const j = jobs.get(id);
  if (!j || !j.ruleId || !j.job || !j.job.referer) return;
  const hosts = [...new Set([...(j.hosts || []), ...more])];
  if (hosts.length === (j.hosts || []).length) return;
  j.hosts = hosts;
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [j.ruleId], addRules: [refererRule(j.ruleId, j.job.referer, hosts)] }).catch(() => {});
}
async function setReferer(id, job) {
  if (!job.referer) return;
  try {
    const hosts = new Set();
    for (const u of [job.url, job.audioUrl].concat((job.items || []).map((i) => i.url))) { try { if (u && /^https?:/.test(u)) hosts.add(new URL(u).hostname); } catch (e) {} }
    if (!hosts.size) return;
    const ruleId = (Date.now() % 2000000000) + Math.floor(Math.random() * 1000) + 1;
    jobs.get(id).hosts = [...hosts];
    await chrome.declarativeNetRequest.updateSessionRules({ addRules: [refererRule(ruleId, job.referer, [...hosts])] });
    jobs.get(id).ruleId = ruleId;
  } catch (e) {}
}

async function runOffscreen(id, job) {
  const j = jobs.get(id);
  if (!j || j.state !== 'run') return;
  j.off = true; offCount++;
  saveJob(id);
  await setReferer(id, job);
  // bisa saja dibatalkan saat menunggu: jangan diteruskan
  if (j.state !== 'run') {
    if (j.ruleId) chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [j.ruleId] }).catch(() => {});
    return;
  }
  saveJob(id);
  try {
    await ensureOffscreen();
    if (j.state !== 'run') return;
    await chrome.runtime.sendMessage({ target: 'offscreen', type: 'run', id, job });
  } catch (e) { finishJob(id, 'error', 'Gagal memulai pemroses: ' + (e.message || e)); }
}

// ---------- Antrean dan siklus pekerjaan ----------
async function setPaused(on) {
  paused = on;
  await chrome.storage.session.set({ paused: on });
  for (const j of jobs.values()) if (j.dlId != null && j.state === 'run') (on ? chrome.downloads.pause(j.dlId) : chrome.downloads.resume(j.dlId)).catch(() => {});
  chrome.runtime.sendMessage({ target: 'offscreen', type: 'pause', on }).catch(() => {});
  if (!on) pump();
}
function pump() {
  while (!paused && active < maxPar && queue.length) {
    const id = queue.shift();
    const j = jobs.get(id);
    if (j && j.state === 'queued') launch(id);
  }
}

function launch(id) {
  const j = jobs.get(id);
  const job = j.job;
  j.state = 'run';
  active++;
  saveJob(id);
  notify(id, { state: 'run', pct: 0, text: 'Menyiapkan...' });
  const direct = job.viaChrome && ((job.kind === 'file' && !job.audioUrl && !job.process) || (job.kind === 'image' && job.imageFormat === 'original'));
  if (!direct) return runOffscreen(id, job);
  const okExt = /^(mp4|m4v|mov|webm|ts|m4a|mp3|aac|jpg|jpeg|png|webp|gif|avif)$/i.test(job.ext || '');
  const filename = job.base + '.' + (okExt ? job.ext : job.kind === 'image' ? 'jpg' : 'mp4');
  force(job.url, filename);
  chrome.downloads.download({ url: job.url, filename, conflictAction: 'uniquify', saveAs: !!job.saveAs }, async (dlId) => {
    if (chrome.runtime.lastError || dlId === undefined) { unforce(job.url); return runOffscreen(id, job); }
    if (j.state !== 'run') { chrome.downloads.cancel(dlId).catch(() => {}); return; } // dibatalkan sebelum sempat mulai
    j.dlId = dlId;
    saveJob(id);
    if (paused) chrome.downloads.pause(dlId).catch(() => {});
    watchDirect(id);
  });
}

async function watchDirect(id) {
  const j = jobs.get(id);
  const r = await waitDownload(j.dlId, (d) => { const pct = d.totalBytes > 0 ? d.bytesReceived / d.totalBytes : 0; notify(id, { state: 'run', pct, text: 'Mengunduh ' + Math.round(pct * 100) + '%' }); });
  if (r.ok) finishJob(id, 'done', 'Tersimpan: ' + r.file);
  else if (r.cancelled) finishJob(id, 'error', 'Dibatalkan');
  else { j.dlId = null; notify(id, { state: 'run', pct: 0, text: 'Mencoba cara lain...' }); runOffscreen(id, j.job); }
}

async function finishJob(id, state, text) {
  const j = jobs.get(id);
  if (!j || j.state === 'done' || j.state === 'error') return;
  j.state = state;
  notify(id, { state, text, canRetry: state === 'error' && !!j.job });
  addHistory(id, j, state, text);
  if (j.ruleId) chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [j.ruleId] }).catch(() => {});
  if (j.off) { offCount = Math.max(0, offCount - 1); setTimeout(closeOffscreenIfIdle, 4000); }
  active = Math.max(0, active - 1);
  chrome.storage.session.remove('job_' + id).catch(() => {});
  setTimeout(() => jobs.delete(id), 20000);
  pump();
}

async function startDownload(job, sender) {
  await ready;
  const id = crypto.randomUUID();
  const tabId = sender && sender.tab ? sender.tab.id : job.tabId;
  const frameId = sender && sender.frameId ? sender.frameId : job.frameId || 0;
  const slim = Object.assign({}, job);
  jobs.set(id, { tabId, frameId, label: job.label || 'MiDownloader', state: 'queued', kind: job.kind, job: slim, off: false, at: Date.now() });
  saveJob(id);
  if (paused || active >= maxPar) { queue.push(id); notify(id, { state: 'run', pct: 0, text: paused ? 'Dijeda' : 'Menunggu antrean...' }); }
  else launch(id);
  return id;
}

async function cancelJob(id) {
  const j = jobs.get(id);
  if (!j) return;
  if (j.state === 'queued') { const i = queue.indexOf(id); if (i >= 0) queue.splice(i, 1); return finishJobQueued(id); }
  if (j.dlId != null) chrome.downloads.cancel(j.dlId).catch(() => {});
  if (j.off) chrome.runtime.sendMessage({ target: 'offscreen', type: 'cancel', id }).catch(() => {});
  await finishJob(id, 'error', 'Dibatalkan');
}
function finishJobQueued(id) {
  const j = jobs.get(id);
  if (!j) return;
  j.state = 'run'; active++; // finishJob akan mengurangi lagi
  finishJob(id, 'error', 'Dibatalkan');
}

async function retryJob(id) {
  const { hist = [] } = await chrome.storage.local.get('hist');
  const h = hist.find((x) => x.id === id) || (jobs.get(id) && { job: jobs.get(id).job, tabId: jobs.get(id).tabId, frameId: jobs.get(id).frameId });
  if (!h || !h.job) return false;
  await startDownload(Object.assign({}, h.job, { tabId: h.tabId, frameId: h.frameId }), null);
  return true;
}

// ---------- Unduhan Chrome ----------
function waitDownload(dlId, onProg) {
  return (async () => {
    for (;;) {
      await sleep(500);
      const [d] = await chrome.downloads.search({ id: dlId });
      if (!d) return { ok: false, error: 'Unduhan hilang' };
      if (d.state === 'complete') return { ok: true, file: (d.filename || '').split(/[\\/]/).pop() };
      if (d.state === 'interrupted') return { ok: false, cancelled: d.error === 'USER_CANCELED', error: d.error || 'Terputus' };
      if (onProg) onProg(d);
    }
  })();
}
// pastikan nama file kita yang dipakai (menghindari ekstensi lain yang mengubah nama)
// Pendengar hanya aktif selama ada unduhan MiDownloader yang menunggu nama,
// supaya tidak menimpa nama file dari ekstensi lain.
function onName(item, suggest) {
  const p = forced.get(item.url) || forced.get(item.finalUrl);
  if (p) { suggest({ filename: p, conflictAction: 'uniquify' }); unforce(item.url); unforce(item.finalUrl); }
  else suggest();
}
function force(url, name) {
  forced.set(url, name);
  if (!chrome.downloads.onDeterminingFilename.hasListener(onName)) chrome.downloads.onDeterminingFilename.addListener(onName);
}
function unforce(url) {
  forced.delete(url);
  if (!forced.size) chrome.downloads.onDeterminingFilename.removeListener(onName);
}

// ---------- Menu klik kanan dan pintasan keyboard ----------
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'mi-download', title: 'Unduh dengan MiDownloader', contexts: ['page', 'image', 'video', 'frame'] });
  });
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'mi-download' && tab) chrome.tabs.sendMessage(tab.id, { type: 'um-context', srcUrl: info.srcUrl || '' }, { frameId: info.frameId || 0 }).catch(() => {});
});
chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== 'download-here') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) chrome.tabs.sendMessage(tab.id, { type: 'um-hotkey' }).catch(() => {});
});

// ---------- Pesan ----------
const PANEL_MSG = new Set(['saverStatus', 'saverOpen', 'saverPing', 'saverWrite', 'fetch', 'fetchText', 'perm', 'probe', 'pdownload', 'chunk', 'free', 'show', 'showFolder', 'frameItems', 'askFrames', 'panelClick', 'shot', 'size', 'deepPage']);
chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (msg && (msg.target === 'offscreen' || PANEL_MSG.has(msg.type))) return false;
  (async () => {
    try {
      await ready; // setelah service worker tertidur, pulihkan daftar pekerjaan dulu
      switch (msg.type) {
        case 'getMedia': {
          await ready;
          const tabId = msg.tabId != null ? msg.tabId : sender.tab && sender.tab.id;
          return send({ ok: true, items: (store.get(tabId) || []).slice().reverse() });
        }
        case 'tabInfo': return send({ ok: true, title: (sender.tab && sender.tab.title) || '' });
        case 'sniff': {
          const c = new AbortController();
          setTimeout(() => c.abort(), 4000);
          const res = await fetch(msg.url, { credentials: 'include', headers: { Range: 'bytes=0-63' }, signal: c.signal });
          const v = res.ok ? (await res.body.getReader().read()).value : null;
          c.abort();
          if (!v) return send({ ok: false });
          const t = String.fromCharCode(...v.slice(0, 16));
          const kind = t.startsWith('GIF8') ? 'gif' : t.slice(4, 8) === 'ftyp' ? (/avi|hei|mif/.test(t.slice(8, 12)) ? 'avif' : 'mp4') : v[0] === 0x1a && v[1] === 0x45 ? 'webm' : v[0] === 0x89 ? 'png' : v[0] === 0xff && v[1] === 0xd8 ? 'jpg' : t.slice(8, 12) === 'WEBP' ? 'webp' : '';
          return send({ ok: true, kind });
        }
        case 'analyzeHls': return send(Object.assign({ ok: true }, await analyzeHls(msg.url)));
        case 'download': return send({ ok: true, id: await startDownload(msg.job, sender) });
        case 'pause': await setPaused(!!msg.on); return send({ ok: true });
        case 'cancel': await cancelJob(msg.jobId); return send({ ok: true });
        case 'retry': return send({ ok: await retryJob(msg.jobId) });
        case 'jobs': {
          await ready;
          const { hist = [] } = await chrome.storage.local.get('hist');
          return send({ ok: true, hist, paused, active: [...jobs].map(([id, j]) => Object.assign({ id, label: j.label }, j.last || { state: 'run', pct: 0 })) });
        }
        case 'history': { const { hist = [] } = await chrome.storage.local.get('hist'); return send({ ok: true, items: hist }); }
        case 'historyClear': await chrome.storage.local.set({ hist: [] }); return send({ ok: true });
        case 'off-progress': notify(msg.id, { state: 'run', pct: msg.pct, text: msg.text }); return send({ ok: true });
        case 'off-hosts': await addHosts(msg.id, msg.hosts || []); return send({ ok: true });
        case 'off-done': {
          const j = jobs.get(msg.id);
          await finishJob(msg.id, 'done', msg.text || (j && j.lastFile ? 'Tersimpan: ' + j.lastFile : 'Selesai'));
          return send({ ok: true });
        }
        case 'off-error': await finishJob(msg.id, 'error', msg.error || 'Gagal'); return send({ ok: true });
        case 'off-save':
          if (jobs.get(msg.id) && jobs.get(msg.id).state === 'error') return send({ ok: false, error: 'Dibatalkan' }); {
          force(msg.url, msg.path);
          chrome.downloads.download({ url: msg.url, filename: msg.path, conflictAction: 'uniquify', saveAs: !!msg.saveAs }, async (dlId) => {
            if (chrome.runtime.lastError || dlId === undefined) { unforce(msg.url); return send({ ok: false, error: (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'Gagal menyimpan' }); }
            const r = await waitDownload(dlId);
            const j = jobs.get(msg.id);
            if (j && r.file) j.lastFile = r.file;
            send(r);
          });
          return;
        }
        default: return send({ ok: false, error: 'Perintah tidak dikenal' });
      }
    } catch (e) { send({ ok: false, error: String((e && e.message) || e) }); }
  })();
  return true;
});

importScripts('panel-bg.js');
