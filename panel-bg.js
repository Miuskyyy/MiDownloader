(() => { // bagian side bar, dibungkus agar nama tidak bentrok
// MiDownloader - service worker
// Tab bisa sudah ditutup saat ikon/badge-nya diperbarui; itu bukan kesalahan
self.addEventListener('unhandledrejection', e => { if (/No tab with id/i.test(String(e.reason && e.reason.message || e.reason))) e.preventDefault(); });
const quiet = p => { if (p && p.catch) p.catch(() => {}); };
// dijalankan di dunia halaman: window.open yang dipicu klik pada panel ditolak
function adGuard() {
  if (window.__miGuard) return;
  window.__miGuard = true;
  let at = 0;
  const mine = e => !!(e && e.target && e.target.id === '__mipdf_host');
  ['pointerdown', 'mousedown', 'click'].forEach(t => window.addEventListener(t, e => { at = mine(e) ? Date.now() : 0; }, true));
  const blocked = () => mine(window.event) || Date.now() - at < 800;
  const open = window.open;
  window.open = function (...args) { return blocked() ? null : open.apply(this, args); };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.target === '_blank' && blocked()) return; return click.call(this); };
}

// cadangan: tab baru yang lahir dari tab ini tepat saat panel diklik = pop-up iklan
const panelClicks = new Map();
let newTabs = [];
chrome.tabs.onCreated.addListener(t => {
  if (t.openerTabId == null) return;
  const now = Date.now();
  if (now - (panelClicks.get(t.openerTabId) || 0) < 1000) { chrome.tabs.remove(t.id).catch(() => {}); return; }
  newTabs = newTabs.filter(x => now - x.at < 600).concat({ id: t.id, opener: t.openerTabId, at: now });
});
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== 'panelClick' || !sender.tab) return;
  const now = Date.now(), from = sender.tab.id;
  panelClicks.set(from, now);
  newTabs.filter(x => x.opener === from && now - x.at < 600).forEach(x => chrome.tabs.remove(x.id).catch(() => {}));
  newTabs = newTabs.filter(x => x.opener !== from);
});

// pasang ulang skrip halaman bila tidak ada atau sisa versi lama, supaya tidak perlu F5
async function injectContent(tabId, force, guard) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: f => { if (!f && window.__miVideo && window.__miVideo.list) return true; delete window.__miLoaded; delete window.__miVideo; return false; }, args: [!!force] });
  if (!r.result) await chrome.scripting.executeScript({ target: { tabId }, files: guard ? ['keyguard.js', 'content.js'] : ['content.js'] });
}
chrome.runtime.onInstalled.addListener(async () => {
  for (const t of await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] })) if (!/youtube\.com|youtu\.be/.test(t.url)) injectContent(t.id, true, true).catch(() => {});
});
// buka halaman video di tab latar lalu ambil isinya: situs sering hanya memberi data lengkap pada kunjungan asli
async function deepPage(url) {
  if (!/^https?:/.test(url)) return { ok: false };
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    for (let i = 0; i < 50 && (await chrome.tabs.get(tab.id)).status !== 'complete'; i++) await new Promise(r => setTimeout(r, 300));
    await new Promise(r => setTimeout(r, 1500));
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ html: document.documentElement.innerHTML.slice(0, 6e6), src: [...document.querySelectorAll('video, video source')].map(v => v.currentSrc || v.src).filter(u => /^https?:/.test(u)) }) });
    return { ok: true, ...r.result };
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}
async function togglePanel(tabId) {
  try {
    await injectContent(tabId).catch(() => {});
    try { await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['panel-style.js', 'panel-lang.js', 'panel-lib.js', 'panel.js'] }); }
    catch (e) { await chrome.scripting.executeScript({ target: { tabId }, files: ['panel-style.js', 'panel-lang.js', 'panel-lib.js', 'panel.js'] }); }
    chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', func: adGuard }).catch(() => {});
  } catch (e) {
    quiet(chrome.action.setBadgeBackgroundColor({ color: '#dc2626' }));
    quiet(chrome.action.setBadgeText({ tabId, text: '!' }));
  }
}
chrome.action.onClicked.addListener(tab => togglePanel(tab.id));

const bigStore = new Map();
function toB64(buf) {
  const u = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
  return btoa(s);
}

let ruleId = 900000;
// Mengambil gambar dengan izin ekstensi (tanpa batas CORS) dan menyamar sebagai halaman asal (Referer)
async function withReferer(url, referrer, fn) {
  const id = ruleId++;
  let added = false;
  try {
    if (referrer && !/[*^|]/.test(url)) {
      try {
        await chrome.declarativeNetRequest.updateSessionRules({
          removeRuleIds: [id], // sisa aturan dari sesi worker sebelumnya
          addRules: [{
            id, priority: 1,
            action: { type: 'modifyHeaders', requestHeaders: [{ header: 'referer', operation: 'set', value: referrer }] },
            condition: { urlFilter: url, resourceTypes: ['xmlhttprequest', 'other'], tabIds: [-1] }
          }]
        });
        added = true;
      } catch (e) { /* lanjut tanpa Referer */ }
    }
    return await fn();
  } finally {
    if (added) chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [id] }).catch(() => {});
  }
}
async function fetchBytes(url, referrer) {
  try {
    return await withReferer(url, referrer, async () => {
      const r = await fetch(url, { credentials: 'include' });
      if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
      const buf = await r.arrayBuffer();
      if (buf.byteLength > 24 * 1048576) {
        const token = Math.random().toString(36).slice(2), CH = 12 * 1048576;
        bigStore.set(token, buf); setTimeout(() => bigStore.delete(token), 10 * 60 * 1000);
        return { ok: true, big: true, token, size: buf.byteLength, chunks: Math.ceil(buf.byteLength / CH) };
      }
      return { ok: true, b64: toB64(buf) };
    });
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}
async function fetchText(url, referrer) {
  try {
    return await withReferer(url, referrer, async () => {
      const r = await fetch(url, { credentials: 'include' });
      if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
      return { ok: true, text: (await r.text()).slice(0, 8 * 1048576), url: r.url };
    });
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}
// Hanya 128 KB pertama (cukup untuk membaca ukuran gambar dari header)
async function probeBytes(url, referrer) {
  try {
    return await withReferer(url, referrer, async () => {
      const r = await fetch(url, { credentials: 'include', headers: { Range: 'bytes=0-131071' } });
      if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
      const rd = r.body.getReader(), chunks = []; let n = 0;
      while (n < 131072) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; }
      rd.cancel().catch(() => {});
      const out = new Uint8Array(Math.min(n, 131072)); let o = 0;
      for (const c of chunks) { const t = c.subarray(0, out.length - o); out.set(t, o); o += t.length; if (o >= out.length) break; }
      return { ok: true, b64: toB64(out.buffer) };
    });
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}
// Simpan ke Downloads/<folder>/... dan tunggu sampai selesai
function downloadFile(url, filename, saveAs) {
  return new Promise(resolve => {
    force(url, filename);
    chrome.downloads.download({ url, filename, conflictAction: 'uniquify', saveAs: !!saveAs }, id => {
      if (chrome.runtime.lastError || id === undefined) { unforce(url); resolve({ ok: false, error: (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'unknown' }); return; }
      const t = setTimeout(async () => { unforce(url); chrome.downloads.onChanged.removeListener(fn); const [d] = await chrome.downloads.search({ id }); resolve(d && d.state !== 'interrupted' ? { ok: true, id } : { ok: false, error: 'interrupted' }); }, saveAs ? 600000 : 120000);
      const fn = d => {
        if (d.id !== id || !d.state) return;
        if (d.state.current === 'complete') { unforce(url); clearTimeout(t); chrome.downloads.onChanged.removeListener(fn); chrome.downloads.search({ id }, r => resolve({ ok: true, id, actual: r && r[0] && r[0].filename })); }
        else if (d.state.current === 'interrupted') { unforce(url); clearTimeout(t); chrome.downloads.onChanged.removeListener(fn); resolve({ ok: false, error: 'interrupted' }); }
      };
      chrome.downloads.onChanged.addListener(fn);
      // file kecil bisa sudah selesai sebelum pemantau terpasang
      chrome.downloads.search({ id }).then(([d]) => { if (d && d.state !== 'in_progress') fn({ id, state: { current: d.state }, error: { current: d.error } }); });
    });
  });
}

// ---- jendela penyimpan folder pilihan pengguna
async function pingSaver() { try { const r = await chrome.runtime.sendMessage({ type: 'saverPing' }); return r && r.ok ? r : null; } catch (e) { return null; } }
async function findSaverWindow() {
  const wins = await chrome.windows.getAll({ populate: true, windowTypes: ['popup'] });
  return wins.find(w => (w.tabs || []).some(t => (t.url || '').includes('saver.html'))) || null;
}
async function openSaver() {
  const w = await findSaverWindow();
  if (w) { await chrome.windows.update(w.id, { focused: true }); return; }
  await chrome.windows.create({ url: chrome.runtime.getURL('saver.html'), type: 'popup', width: 480, height: 420, focused: true });
}
async function saverStatus(open) {
  let r = await pingSaver();
  if (!r && open) {
    await openSaver();
    for (let i = 0; i < 25 && !r; i++) { await new Promise(res => setTimeout(res, 600)); r = await pingSaver(); }
  }
  return r ? { ok: true, perm: r.perm, name: r.name } : { ok: false };
}

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (!msg) return;
  if (msg.type === 'shot' && sender.tab) { chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'jpeg', quality: 60 }).then(url => send({ ok: true, url }), () => send({ ok: false })); return true; }
  if (msg.type === 'size') { fetch(msg.url, { method: 'HEAD', credentials: 'include' }).then(r => send({ ok: true, size: r.ok ? Number(r.headers.get('content-length')) || 0 : 0 }), () => send({ ok: false })); return true; }
  if (msg.type === 'deepPage') { deepPage(msg.url).then(send, () => send({ ok: false })); return true; }
  if (msg.type === 'saverStatus') { saverStatus(!!msg.open).then(send); return true; }
  if (msg.type === 'saverOpen') { openSaver().then(() => send({ ok: true })); return true; }
  if (msg.type === 'fetch') { fetchBytes(msg.url, msg.referrer).then(send); return true; }
  if (msg.type === 'fetchText') { fetchText(msg.url, msg.referrer).then(send); return true; }
  if (msg.type === 'perm') { chrome.permissions.contains({ origins: ['<all_urls>'] }).then(ok => send({ ok })); return true; }
  if (msg.type === 'probe') { probeBytes(msg.url, msg.referrer).then(send); return true; }
  if (msg.type === 'pdownload') { downloadFile(msg.url, msg.filename, msg.saveAs).then(send); return true; }
  if (msg.type === 'chunk') {
    const buf = bigStore.get(msg.token), CH = 12 * 1048576;
    send(buf ? { ok: true, b64: toB64(buf.slice(msg.i * CH, (msg.i + 1) * CH)) } : { ok: false, error: 'expired' });
    return;
  }
  if (msg.type === 'free') { bigStore.delete(msg.token); send({ ok: true }); return; }
  if (msg.type === 'show') { try { chrome.downloads.show(msg.id); } catch (e) {} send({ ok: true }); return; }
  if (msg.type === 'showFolder') { try { chrome.downloads.showDefaultFolder(); } catch (e) {} send({ ok: true }); return; }
  if (msg.type === 'frameItems' && sender.tab) {
    chrome.tabs.sendMessage(sender.tab.id, { type: 'frameItems', frameId: sender.frameId, items: msg.items }, { frameId: 0 }).catch(() => {});
  }
  if (msg.type === 'askFrames' && sender.tab) {
    chrome.tabs.sendMessage(sender.tab.id, { type: 'scanFrame' }).catch(() => {});
    send({ ok: true });
  }
});

})();
