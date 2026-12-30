(() => {
  if (window.__miLoaded) return;
  window.__miLoaded = true;
  document.querySelectorAll('#midownloader-host,.mi-dock').forEach((e) => e.remove());
  const dead = () => !(window.chrome && chrome.runtime && chrome.runtime.id);
  const HOST = location.hostname;
  if (/(^|\.)(youtube\.com|youtube-nocookie\.com)$/.test(HOST) || HOST === 'youtu.be') return;
  const IS_FB = /(^|\.)(facebook\.com|fb\.watch)$/.test(HOST);
  const IS_X = /(^|\.)(x|twitter)\.com$/.test(HOST);
  const IS_TT = /tiktok/.test(HOST);
  const IS_IG = /(^|\.)instagram\.com$/.test(HOST);
  const IS_PIXIV = /(^|\.)pixiv\.net$/.test(HOST);
  const IS_PIN = /pinterest\./.test(HOST);
  const PIN_TILE = '[data-test-id="pin"],[data-grid-item]';
  if (window.top !== window && (innerWidth < 220 || innerHeight < 140)) return;

  // ---------- Pengaturan ----------
  const DEF = {
    template: '{platform} {@author} {datetime}', folder: 'MiDownloader', mp3Kbps: 192, showVideo: true, showImage: true, videoMode: 'hover', pos: 'top', minImage: 150,
    blocked: '', saveAs: false, imageFormat: 'original', cardSeconds: 3, timeFormat: 'datetime',
    dlMode: 'all', saveSubs: true, useFolder: true, directMode: false, saveCaption: false
  };
  let S = Object.assign({}, DEF);
  let isBlocked = false;
  const refreshBlocked = () => { isBlocked = String(S.blocked || '').split(/[\s,]+/).filter(Boolean).some((d) => HOST === d || HOST.endsWith('.' + d)); };
  const off = { dx: 0, dy: 0 };
  try {
    // setelan bawaan semua web, ditimpa setelan "khusus web ini" bila ada
    const SITE = 'site:' + location.hostname.replace(/^www\./, '');
    let base = {}, own = {};
    const merge = () => { S = Object.assign({}, DEF, base, own); refreshBlocked(); };
    chrome.storage.sync.get(Object.assign({ [SITE]: null }, DEF), (v) => { own = v[SITE] || {}; delete v[SITE]; base = v; merge(); });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'sync') { for (const k in ch) { if (k === SITE) own = ch[k].newValue || {}; else base[k] = ch[k].newValue === undefined ? DEF[k] : ch[k].newValue; } merge(); }
      else if (area === 'local' && ch.pillOff) { const o = (ch.pillOff.newValue || {})[HOST] || { dx: 0, dy: 0 }; off.dx = o.dx; off.dy = o.dy; }
    });
    chrome.storage.local.get('pillOff', (v) => { const o = (v.pillOff || {})[HOST]; if (o) { off.dx = o.dx || 0; off.dy = o.dy || 0; } });
  } catch (e) {}
  const saveOff = () => { try { chrome.storage.local.get('pillOff', (v) => { const all = v.pillOff || {}; all[HOST] = { dx: off.dx, dy: off.dy }; chrome.storage.local.set({ pillOff: all }); }); } catch (e) {} };

  const send = (m) =>
    new Promise((res) => {
      try { chrome.runtime.sendMessage(m, (r) => res(r || { ok: false, error: (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'Tidak ada respons' })); }
      catch (e) { res({ ok: false, error: 'Ekstensi baru diperbarui. Segarkan halaman ini (F5).' }); }
    });
  const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB');

  // ---------- UI (shadow DOM) ----------
  const host = document.createElement('div');
  host.id = 'midownloader-host';
  host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
  <style>
    *{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
    .pill{position:fixed;display:flex;align-items:stretch;background:rgba(17,23,41,.9);border-radius:999px;box-shadow:0 2px 10px rgba(0,0,0,.45);
      overflow:hidden;pointer-events:auto;opacity:.93;transition:opacity .15s;touch-action:none}
    .pill:hover{opacity:1}
    .pill.dim{opacity:.55}
    .pill button{all:unset;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:4px;color:#fff;height:34px}
    .pill .main{min-width:36px;padding:0 8px}
    .pill .more{width:24px;border-left:1px solid rgba(255,255,255,.22)}
    .pill button:hover{background:#2563eb}
    .pill .cnt{font-size:12px;font-weight:600}
    .pill .sp{display:none;width:16px;height:16px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:sp .8s linear infinite}
    .pill.busy .sp{display:block}
    .pill.busy .ic,.pill.busy .cnt{display:none}
    @keyframes sp{to{transform:rotate(360deg)}}
    .menu{position:fixed;min-width:250px;max-width:340px;max-height:70vh;overflow:auto;background:#111729;color:#f1f5f9;border-radius:12px;padding:6px;
      box-shadow:0 8px 28px rgba(0,0,0,.5);font-size:13px;pointer-events:auto}
    .menu[hidden]{display:none}
    .pill .more{padding-right:6px}
    .menu,.grid{scrollbar-width:thin;scrollbar-color:#334155 transparent}
    .sec{font-size:11px;color:#94a3b8;padding:8px 10px 3px}
    .it{display:flex;justify-content:space-between;gap:14px;padding:9px 10px;border-radius:8px;cursor:pointer;line-height:1.25}
    .it:hover{background:#1e293b}
    .it small{color:#94a3b8;white-space:nowrap}
    .note{padding:8px 10px;color:#cbd5e1;line-height:1.35}
    .cards{position:fixed;right:16px;bottom:16px;display:flex;flex-direction:column;gap:8px;align-items:flex-end;pointer-events:none}
    .card{pointer-events:auto;width:300px;background:#111729;color:#f1f5f9;border-radius:12px;padding:10px 12px;box-shadow:0 6px 22px rgba(0,0,0,.5);font-size:13px;
      border-left:4px solid #0bb4d3;animation:in .18s ease-out}
    .card.err{border-left-color:#ef4444}
    .card .ct{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .card .cs{margin-top:2px;color:#cbd5e1;line-height:1.35;word-break:break-word}
    .card .track{height:5px;background:#1e293b;border-radius:99px;margin-top:8px;overflow:hidden}
    .card .track i{display:block;height:100%;width:0;background:#0bb4d3;transition:width .25s}
    .card.done .track,.card.msg .track,.card.err .track{display:none}
    .card.err .cs{color:#fca5a5}
    .card .cr{display:flex;gap:6px;margin-top:8px}
    .card .cr:empty{display:none}
    .card .cr button{all:unset;cursor:pointer;font-size:12px;padding:4px 10px;border-radius:7px;background:#1e293b}
    .card .cr button:hover{background:#334155}
    @keyframes in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
    .back{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;pointer-events:auto}
    .panel{background:#111729;color:#f1f5f9;border-radius:14px;width:min(640px,92vw);max-height:86vh;display:flex;flex-direction:column;box-shadow:0 12px 40px rgba(0,0,0,.6)}
    .panel h3{margin:0;padding:14px 16px 4px;font-size:15px}
    .panel .sub{padding:0 16px 10px;color:#94a3b8;font-size:12px}
    .grid{padding:6px 12px;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}
    .tile{position:relative;aspect-ratio:1;border-radius:10px;overflow:hidden;cursor:pointer;background:#1e293b;outline:3px solid transparent}
    .tile.sel{outline-color:#0bb4d3}
    .tile img{width:100%;height:100%;object-fit:cover;display:block}
    .tile .num{position:absolute;left:6px;top:6px;background:rgba(17,23,41,.85);border-radius:99px;font-size:11px;padding:2px 7px}
    .tile .ck{position:absolute;right:6px;top:6px;width:18px;height:18px;border-radius:99px;background:rgba(17,23,41,.85);border:2px solid #fff}
    .tile.sel .ck{background:#0bb4d3;border-color:#0bb4d3}
    .foot{display:flex;gap:8px;justify-content:flex-end;padding:12px 16px;border-top:1px solid #1e293b}
    .foot button{all:unset;cursor:pointer;padding:8px 14px;border-radius:8px;background:#1e293b;font-size:13px}
    .foot button.go{background:#2563eb}
    .foot button:hover{filter:brightness(1.2)}
    .panel.range{width:min(360px,92vw);padding:0 16px 16px}
    .range h3,.range .sub{padding-left:0;padding-right:0}
    .panel.fol{width:min(420px,94vw);max-height:80vh;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#334155 transparent;border-radius:14px}
    .fol .fx{all:unset;float:right;cursor:pointer;color:#94a3b8;padding:12px 2px 4px 12px;font:14px sans-serif}
    .fr{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #1e293b}
    .fu{display:flex;align-items:center;gap:10px;flex:1;min-width:0;text-decoration:none;color:#f1f5f9;font:13px sans-serif}
    .fu img{width:40px;height:40px;border-radius:50%;background:#334155;flex:none}
    .fu span{display:flex;flex-direction:column;min-width:0}
    .fu small{color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .fol .ub{all:unset;flex:none;cursor:pointer;padding:6px 12px;border-radius:8px;background:#1e293b;color:#f1f5f9;font:600 12px sans-serif}
    .fol .ub:hover{background:#b91c1c}
    .range .go{all:unset;cursor:pointer;text-align:center;padding:10px;border-radius:8px;background:#2563eb;color:#fff;font:600 14px sans-serif}
  </style>
  <div id="layer"></div>
  <div class="menu" hidden></div>
  <div class="cards"></div>
  <div id="modal"></div>`;
  const layer = root.getElementById('layer');
  const menu = root.querySelector('.menu');
  const cards = root.querySelector('.cards');
  const modal = root.getElementById('modal');
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'contextmenu', 'keydown'].forEach((t) => root.addEventListener(t, (e) => e.stopPropagation()));

  const mount = () => {
    const fe = document.fullscreenElement;
    const target = fe && fe.tagName !== 'VIDEO' ? fe : document.documentElement;
    if (host.parentNode !== target) target.appendChild(host);
  };
  mount();
  document.addEventListener('fullscreenchange', mount);

  // ---------- Kartu progres ----------
  const cardMap = new Map();
  function cardFor(id, label) {
    let c = cardMap.get(id);
    if (!c) {
      const el = document.createElement('div');
      el.className = 'card';
      el.innerHTML = '<div class="ct"></div><div class="cs"></div><div class="track"><i></i></div><div class="cr"></div>';
      cards.appendChild(el);
      c = { el, timer: 0 };
      cardMap.set(id, c);
    }
    c.el.querySelector('.ct').textContent = label || 'MiDownloader';
    return c;
  }
  function dropCard(id, ms) {
    const c = cardMap.get(id);
    if (!c) return;
    clearTimeout(c.timer);
    c.timer = setTimeout(() => { c.el.remove(); cardMap.delete(id); }, ms);
  }
  function setButtons(c, defs) {
    const row = c.el.querySelector('.cr');
    row.innerHTML = '';
    for (const [text, fn] of defs) { const b = document.createElement('button'); b.textContent = text; b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); row.appendChild(b); }
  }
  function say(text, secs = 3.5, isErr) {
    const id = 'msg' + Math.random();
    const c = cardFor(id, 'MiDownloader');
    c.el.classList.add('msg');
    if (isErr) c.el.classList.add('err');
    c.el.querySelector('.cs').textContent = text;
    dropCard(id, secs * 1000);
  }
  try {
    chrome.runtime.onMessage.addListener((m) => {
      if (!m) return;
      if (m.type === 'um-progress') {
        const c = cardFor(m.jobId, m.label);
        clearTimeout(c.timer);
        c.el.classList.remove('done', 'err');
        c.el.querySelector('.cs').textContent = m.text || '';
        c.el.querySelector('.track i').style.width = Math.round(Math.max(0, Math.min(1, m.pct || 0)) * 100) + '%';
        if (m.state === 'done') { c.el.classList.add('done'); setButtons(c, []); dropCard(m.jobId, Math.max(1, S.cardSeconds) * 1000); }
        else if (m.state === 'error') {
          c.el.classList.add('err');
          c.el.querySelector('.cs').textContent = m.text === 'Dibatalkan' ? 'Dibatalkan' : 'Gagal: ' + (m.text || '');
          const defs = [['Tutup', () => dropCard(m.jobId, 0)]];
          if (m.canRetry && m.text !== 'Dibatalkan') defs.unshift(['Coba lagi', () => { send({ type: 'retry', jobId: m.jobId }); dropCard(m.jobId, 0); }]);
          setButtons(c, defs);
          dropCard(m.jobId, m.text === 'Dibatalkan' ? 2500 : 12000);
        } else setButtons(c, [['Batal', () => send({ type: 'cancel', jobId: m.jobId })]]);
      } else if (m.type === 'um-context') { onContext(); }
      else if (m.type === 'um-hotkey') { onHotkey(); }
      else if (m.type === 'um-page-gallery') { if (window.top === window) pageGallery(); }
    });
  } catch (e) {}

  const ICON_DL = '<svg class="ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/></svg>';
  const ICON_CH = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

  let suppress = 0;
  function makePill(onMain, onMore) {
    const el = document.createElement('div');
    el.className = 'pill';
    el.innerHTML = `<button class="main" title="Unduh (kualitas tertinggi). Geser untuk memindahkan.">${ICON_DL}<span class="cnt"></span><span class="sp"></span></button><button class="more" title="Pilihan kualitas, banyak foto, dan MP3">${ICON_CH}</button>`;
    el.querySelector('.main').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (Date.now() > suppress) onMain(el); });
    el.querySelector('.more').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (Date.now() <= suppress) return; if (!menu.hidden && menuOwner === el) return closeMenu(); onMore(el); });
    // geser tombol (posisi diingat per situs)
    let sx = 0, sy = 0, down = false, moved = false, so = null;
    el.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; sx = e.clientX; sy = e.clientY; down = true; moved = false; so = { dx: off.dx, dy: off.dy }; });
    el.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved) { if (Math.hypot(dx, dy) < 6) return; moved = true; try { el.setPointerCapture(e.pointerId); } catch (x) {} }
      off.dx = so.dx + dx; off.dy = so.dy + dy;
      if (el._anchor) placePill(el, ...el._anchor);
    });
    el.addEventListener('pointerup', (e) => {
      down = false;
      if (moved) { try { el.releasePointerCapture(e.pointerId); } catch (x) {} saveOff(); suppress = Date.now() + 120; }
    });
    layer.appendChild(el);
    return el;
  }
  function placePill(el, x1, y1, x2, y2) {
    el._anchor = [x1, y1, x2, y2];
    const w = el.offsetWidth || 64;
    let top = y1 + 8;
    const PIN = /pinterest/.test(HOST);
    if (PIN) top = y2 - 46;
    else if (S.pos === 'mid') top = (y1 + y2) / 2 - 17;
    else if (S.pos === 'bottom') top = y2 - 42;
    const left = Math.min(Math.max(4, (PIN ? (x1 + x2) / 2 - w / 2 : x2 - w - 8) + off.dx), innerWidth - w - 4);
    const tp = Math.min(Math.max(4, top + off.dy), innerHeight - 38);
    el.style.left = left + 'px';
    el.style.top = tp + 'px';
  }

  // ---------- Menu ----------
  ['mouseout', 'mouseleave', 'pointerout', 'pointerleave'].forEach((t) => window.addEventListener(t, (e) => { if (e.relatedTarget === host) e.stopImmediatePropagation(); }, true));
  let menuOwner = null;
  function closeMenu() { menu.hidden = true; menuOwner = null; }
  document.addEventListener('mousedown', (e) => { if (!menu.hidden && !e.composedPath().includes(host) && !e.composedPath().includes(menuOwner)) closeMenu(); }, true);
  function openMenu(anchor) { menuOwner = anchor; menu.innerHTML = ''; menu.hidden = false; place(anchor); }
  function place(anchor) {
    const r = anchor.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(r.right - menu.offsetWidth, document.documentElement.clientWidth - menu.offsetWidth - 20)) + 'px';
    let top = r.bottom + 6;
    if (top + menu.offsetHeight > innerHeight - 8) top = Math.max(8, r.top - menu.offsetHeight - 6);
    menu.style.top = top + 'px';
  }
  const menuNote = (t) => { const d = document.createElement('div'); d.className = 'note'; d.textContent = t; menu.appendChild(d); };
  const menuSection = (t) => { const d = document.createElement('div'); d.className = 'sec'; d.textContent = t; menu.appendChild(d); };
  function menuItem(left, right, fn) {
    const d = document.createElement('div');
    d.className = 'it';
    const a = document.createElement('span'); a.textContent = left;
    const b = document.createElement('small'); b.textContent = right || '';
    d.append(a, b);
    d.addEventListener('click', (e) => { e.stopPropagation(); closeMenu(); fn(); });
    menu.appendChild(d);
    return d;
  }

  // ---------- Penamaan ----------
  const pad2 = (n) => String(n).padStart(2, '0');
  const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  const clean = (s) => {
    const t = String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
    return RESERVED.test(t) ? '_' + t : t;
  };
  let topTitle = '';
  if (window !== top) try { chrome.runtime.sendMessage({ type: 'tabInfo' }, (r) => { topTitle = (r && r.title) || ''; }); } catch (e) {}
  function platformName() {
    // di dalam pemutar tertanam (iframe), pakai nama web yang sedang dibuka, bukan server pemutarnya
    const up = window !== top && location.ancestorOrigins && location.ancestorOrigins[location.ancestorOrigins.length - 1];
    const h = (up ? new URL(up).hostname : HOST).replace(/^www\./, '');
    const map = [[/tiktok\.com$/, 'TikTok'], [/instagram\.com$/, 'Instagram'], [/(facebook\.com|fb\.watch|fb\.com)$/, 'Facebook'], [/pinterest\./, 'Pinterest'], [/(^|\.)(x|twitter)\.com$/, 'X'], [/threads\.(net|com)$/, 'Threads'], [/reddit\.com$/, 'Reddit'], [/vimeo\.com$/, 'Vimeo'], [/snapchat\.com$/, 'Snapchat'], [/bsky\.app$/, 'Bluesky'], [/weibo\.com$/, 'Weibo'], [/(youtube\.com|youtu\.be|youtube-nocookie\.com)$/, 'YouTube']];
    for (const [re, n] of map) if (re.test(h)) return n;
    const p = h.split('.');
    const name = p.length > 2 && p[p.length - 2].length <= 3 ? p[p.length - 3] : p[p.length - 2] || h;
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  function scan(el, fn, levels = 12) {
    for (let n = el, i = 0; n && i < levels; n = n.parentElement, i++) { const r = fn(n); if (r) return r; }
    return '';
  }
  const owners = new WeakMap(); // elemen video -> { url, name }
  const postUrlOf = (v) => {
    if (IS_FB) return fbPageOf(v);
    if (IS_PIN) { const a = v.closest('a[href*="/pin/"]'); return a ? a.href : /\/pin\//.test(location.pathname) ? location.href : ''; }
    return '';
  };
  async function warmOwner(v) {
    if (!v || (!IS_FB && !IS_PIN)) return;
    const url = postUrlOf(v);
    if (!url || (owners.get(v) || {}).url === url) return;
    await Promise.race([page(url).then((t) => { const name = authorOf(t, url); if (name) owners.set(v, { url, name }); }).catch(() => {}), wait(2500)]);
  }
  function findAuthor(el) {
    try {
      const o = el && owners.get(el);
      if (o && o.url === postUrlOf(el)) return o.name;
      const path = location.pathname;
      if (/tiktok\.com$/.test(HOST)) {
        const m = path.match(/^\/@([^/]+)/);
        if (m) return decodeURIComponent(m[1]);
        return scan(el, (n) => {
          const d = n.querySelector('[data-e2e="video-author-uniqueid"],[data-e2e="browse-username"],[data-e2e="user-title"]');
          if (d && d.textContent.trim()) return d.textContent.trim();
          for (const a of n.querySelectorAll('a[href]')) { const mm = (a.getAttribute('href') || '').match(/^(?:https?:\/\/www\.tiktok\.com)?\/@([\w.]+)/); if (mm) return mm[1]; }
          return '';
        });
      }
      if (IS_IG) {
        const RES = /^(explore|reels?|p|tv|stories|accounts|direct|about|legal|api|web|static|developer)$/;
        const m = path.match(/^\/([A-Za-z0-9._]+)\/?$/);
        if (m && !RES.test(m[1])) return m[1];
        const m2 = path.match(/^\/stories\/([^/]+)/);
        if (m2) return m2[1];
        return scan(el, (n) => { for (const a of n.querySelectorAll('a[href]')) { const mm = (a.getAttribute('href') || '').match(/^\/([A-Za-z0-9._]+)\/?$/); if (mm && !RES.test(mm[1])) return mm[1]; } return ''; });
      }
      if (/(^|\.)(x|twitter)\.com$/.test(HOST)) {
        const m = path.match(/^\/([A-Za-z0-9_]+)\/status\//);
        if (m && !(el.closest && el.closest('article'))) return m[1];
        return scan(el, (n) => { for (const a of n.querySelectorAll('a[href*="/status/"]')) { const mm = (a.getAttribute('href') || '').match(/^\/([A-Za-z0-9_]+)\/status\//); if (mm) return mm[1]; } return ''; }) || (m ? m[1] : '');
      }
      if (/(facebook\.com|fb\.watch)$/.test(HOST)) {
        // video di baris Reels: jangan pinjam nama dari postingan di atasnya
        if (el && el.closest && el.closest('a[href*="/reel/"]')) return '';
        for (let n = el, i = 0; n && i < 12; n = n.parentElement, i++) {
          if (n.matches && n.matches('[role="article"],[aria-posinset],[role="dialog"]')) break;
          if (n.querySelectorAll && n.querySelectorAll('a[href*="/reel/"]').length > 1) return '';
        }
        const bx = el && el.closest && el.closest('[role="article"],[aria-posinset],[role="dialog"]');
        if (bx) {
          const pn = bx.querySelector('[data-ad-rendering-role="profile_name"]') || bx.querySelector('h2 a, h3 a, h4 a, strong a');
          const nm = pn && pn.textContent.trim();
          if (nm && nm.length < 60) return nm;
        }
        const a = scan(el, (n) => { const x = n.querySelector('h2 a, h3 a, h4 a, strong a'); const t = x && x.textContent.trim(); return t && t.length < 60 ? t : ''; });
        if (a) return a;
        const m = path.match(/^\/([A-Za-z0-9.]+)\/(videos|posts|photos)\//);
        if (m) return m[1];
      }
      if (/pinterest\./.test(HOST)) {
        const meta = document.querySelector('meta[name="pinterestapp:pinner"]');
        if (meta) { const mm = (meta.content || '').match(/pinterest\.[a-z.]+\/([^/?#]+)/); if (mm) return mm[1]; }
        const a = document.querySelector('[data-test-id="creator-profile-link"], [data-test-id="pinner-link"]');
        if (a && a.textContent.trim()) return a.textContent.trim();
      }
      const m1 = document.querySelector('meta[name="author"], meta[property="article:author"], meta[name="twitter:creator"]');
      if (m1 && m1.content && !/^https?:/.test(m1.content)) return m1.content.replace(/^@/, '');
      const ra = document.querySelector('[rel="author"]');
      if (ra && ra.textContent.trim().length < 60) return ra.textContent.trim();
      for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
        try { const j = JSON.parse(s.textContent); const a = (Array.isArray(j) ? j[0] : j).author; const nm = a && (a.name || (a[0] && a[0].name)); if (nm) return nm; } catch (e) {}
      }
    } catch (e) {}
    return '';
  }
  function postId() {
    const p = location.pathname;
    let m = p.match(/\/(?:video|status|p|reel|reels|tv|pin|watch|shorts)\/([\w-]+)/);
    if (m) return m[1];
    m = location.search.match(/[?&]v=([\w-]+)/);
    return m ? m[1] : '';
  }
  function stamp() {
    const d = new Date();
    const date = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    const time = pad2(d.getHours()) + '.' + pad2(d.getMinutes()) + '.' + pad2(d.getSeconds());
    return { date, time, datetime: date + ' ' + time };
  }
  const pageTitle = () => clean(document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*[-|]\s*YouTube$/i, '')).slice(0, 50);
  function nameBase(ctx, quality) {
    capEl = ctx.el; capText = ctx.caption || '';
    const author = clean(String(ctx.author || findAuthor(ctx.el) || '').split(/\s*[·•]\s*/)[0].replace(/\s*(Ikuti|Mengikuti|Follow|Following)$/, '')).replace(/^@/, '').slice(0, 40);
    const st = stamp();
    let t = String(S.template || DEF.template);
    const map = {
      '{platform}': platformName(), '{@author}': author ? '@' + author : '', '{author}': clean(findNick(ctx.el, author)).slice(0, 40) || author, '{datetime}': st.datetime,
      '{date}': st.date, '{time}': st.time, '{title}': clean(ctx.title) || clean(topTitle).slice(0, 80) || pageTitle(), '{id}': ctx.id || postId(), '{quality}': quality || ''
    };
    for (const k in map) t = t.split(k).join(map[k]);
    t = clean(t.replace(/\(\s*\)|\[\s*\]/g, ''));
    if (!author && !String(S.template || DEF.template).includes('{title}')) {
      const web = platformName();
      const og = document.querySelector('meta[property="og:title"]'), h1 = document.querySelector('h1');
      const title = [ctx.title, topTitle, pageTitle(), og && og.content, h1 && h1.textContent, ctx.el && ctx.el.alt].map((x) => clean(String(x || '')).slice(0, 60)).find((x) => x && x.toLowerCase() !== web.toLowerCase() && !/^(\(\d+\)\s*)?(beranda|home|feed|facebook|pinterest|instagram|tiktok|reels?)\b.{0,14}$/i.test(x));
      t = clean([web, title, st.datetime].filter(Boolean).join(' - ') + (quality ? ' ' + quality : ''));
    }
    return t || clean(platformName() + ' ' + st.datetime);
  }
  function dirFor() {
    if (!S.useFolder) return '';
    const parts = String(S.folder || '').split('/').map(clean).filter(Boolean);
    parts.push(clean(platformName()));
    return parts.join('/');
  }
  const join = (...p) => p.filter(Boolean).join('/');
  const fit = (base, dirLen, times) => { const max = Math.max(20, Math.floor((200 - dirLen - 8) / times)); return base.length > max ? base.slice(0, max).replace(/[. ]+$/, '') : base; };

  const CT_EXT = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/webm': 'webm', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  function extOf(url, def, ct) {
    try { const m = /\.(mp4|m4v|mov|webm|m4a|mp3|jpg|jpeg|png|webp|gif|avif)$/i.exec(new URL(url).pathname); if (m) return m[1].toLowerCase(); } catch (e) {}
    return (ct && CT_EXT[ct]) || def;
  }
  const close = (a, b, tol = 0.35) => Math.abs(a - b) <= tol;
  const urlKey = (u) => { try { return new URL(u, location.href).pathname.split('/').pop(); } catch (e) { return u; } };

  async function toDataUrl(url) {
    const b = await (await fetch(url)).blob();
    return await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('x')); fr.readAsDataURL(b); });
  }
  let capEl = null, capText = '';
  function getCaption(el) {
    const bx = el && el.closest && el.closest('article,[role="article"],[aria-posinset],[role="dialog"]');
    const d = bx && bx.querySelector('[data-e2e="browse-video-desc"],[data-e2e="video-desc"],[data-testid="tweetText"],[data-ad-rendering-role="story_message"],h1');
    let t = d ? d.textContent : '';
    if (!t && /\/(video|photo|p|reel|status|pin)\//.test(location.pathname)) t = document.querySelector('meta[property="og:description"]')?.content || '';
    return t.trim().slice(0, 3000);
  }
  // ---------- Subtitle yang terpisah dari video ----------
  const textOf = async (u) => { const r = await fetch(u, { credentials: /tiktok/.test(u) ? 'include' : 'same-origin' }); if (!r.ok) throw new Error('x'); return r.text(); };
  function toSrt(vtt) {
    const stampOf = (t) => { const p = t.trim().split(/\s/)[0].replace(',', '.').split(':'); while (p.length < 3) p.unshift('00'); const [s, ms = '0'] = p[2].split('.'); return p[0].padStart(2, '0') + ':' + p[1].padStart(2, '0') + ':' + s.padStart(2, '0') + ',' + ms.padEnd(3, '0').slice(0, 3); };
    const seen = new Set(), out = [];
    for (const block of String(vtt).replace(/\r/g, '').split(/\n{2,}/)) {
      const lines = block.split('\n'), i = lines.findIndex((l) => l.includes('-->'));
      if (i < 0) continue;
      const [a, b] = lines[i].split('-->'), text = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim();
      const cue = stampOf(a) + ' --> ' + stampOf(b) + '\n' + text;
      if (text && !seen.has(cue)) { seen.add(cue); out.push(cue); }
    }
    return out.sort().map((cue, i) => i + 1 + '\n' + cue).join('\n\n');
  }
  async function hlsSubs(url, add) {
    const master = await textOf(url).catch(() => '');
    for (const line of master.split('\n').filter((l) => /^#EXT-X-MEDIA:.*TYPE=SUBTITLES/.test(l)).slice(0, 3)) {
      const uri = (line.match(/URI="([^"]+)"/) || [])[1];
      if (!uri) continue;
      const listUrl = new URL(uri, url).href, list = await textOf(listUrl).catch(() => '');
      const parts = list.split('\n').filter((l) => l.trim() && l[0] !== '#').slice(0, 900);
      const texts = await Promise.all(parts.map((x) => textOf(new URL(x.trim(), listUrl).href).catch(() => '')));
      add((line.match(/LANGUAGE="([^"]+)"/) || [])[1] || 'sub', texts.join('\n\n'));
    }
  }
  const saveSubFiles = (list, base) => list.forEach((s) => send({ type: 'download', job: { kind: 'text', ext: 'srt', text: s.text, base: base + (list.length > 1 ? '.' + s.lang.replace(/[^\w-]/g, '') : ''), label: 'Subtitle ' + s.lang, referer: location.href } }));
  // perkiraan ukuran tiap pilihan, diisi ke menu begitu diketahui
  async function fillSize(row, o, dur) {
    const small = row && row.querySelector('small');
    if (!small) return;
    let size = o.size || 0, est = '';
    if (!size && o.bw && dur) { size = o.bw * dur / 8; est = '±'; }
    if (!size && o.kind === 'file' && /^https?:/.test(o.url)) size = (await send({ type: 'size', url: o.url })).size || 0;
    if (size >= 102400) small.textContent = est + fmtSize(size) + ' · ' + (o.kind === 'hls' ? 'HLS' : String(o.ext || 'mp4').toUpperCase());
  }
  async function subsFor(v) {
    const out = [];
    const add = (lang, text) => { const srt = toSrt(text); if (srt && out.length < 3 && !out.some((o) => o.text === srt)) out.push({ lang, text: srt }); };
    try {
      for (const t of v.querySelectorAll('track[src]')) if (!t.kind || /sub|cap/.test(t.kind)) add(t.srclang || t.label || 'sub', await textOf(t.src));
      if (!out.length && v.textTracks) for (const t of v.textTracks) {
        if (!/sub|cap/.test(t.kind)) continue;
        const mode = t.mode;
        if (mode === 'disabled') { t.mode = 'hidden'; await wait(900); }
        const clock = (s) => new Date(s * 1000).toISOString().slice(11, 23);
        add(t.language || t.label || 'sub', [...(t.cues || [])].map((q) => clock(q.startTime) + ' --> ' + clock(q.endTime) + '\n' + (q.text || '')).join('\n\n'));
        t.mode = mode;
      }
      if (!out.length && IS_TT) { const u = ttUrl(v), p = u && (await readPost(u)); for (const s of (p && p.subs) || []) add(s.lang, await textOf(s.url)); }
      if (!out.length && !IS_TT) { // daftar subtitle di dalam playlist HLS
        const r = await send({ type: 'getMedia' });
        for (const item of ((r && r.items) || []).filter((i) => i.type === 'hls').slice(0, 8)) { await hlsSubs(item.url, add); if (out.length) break; }
      }
    } catch (e) {}
    return out;
  }
  async function doDownload(job) {
    job.referer = location.href;
    const known = capText, from = capEl;
    if (job.items) await Promise.all(job.items.map(upgrade)); else await upgrade(job);
    job.saveAs = S.saveAs;
    job.viaChrome = !!S.directMode && !job.trim;
    try {
      if (job.url && job.url.startsWith('blob:')) job.url = await toDataUrl(job.url);
      if (job.items) for (const it of job.items) if (it.url.startsWith('blob:')) it.url = await toDataUrl(it.url);
    } catch (e) { return say('Gambar ini tidak bisa diunduh langsung.', 4, true); }
    const r = await send({ type: 'download', job });
    if (!r.ok) return say('Gagal: ' + r.error, 5, true);
    if (S.saveCaption && job.kind !== 'text' && job.kind !== 'mp3' && job.kind !== 'm4a') {
      const cap = known || getCaption(from);
      if (cap) {
        const first = job.kind === 'batch' ? job.items[0].base : job.base;
        const dir = job.kind === 'batch' ? first.split('/').slice(0, -1).join('/') : '';
        const base = job.kind === 'batch' ? first.replace(/ \d+$/, '') + ' (keterangan)' : job.base + ' (keterangan)';
        send({ type: 'download', job: { kind: 'text', text: cap, base, label: 'Keterangan', referer: location.href } });
      }
    }
  }

  // ---------- Instagram (data resmi halaman agar lengkap dan bersuara) ----------
  const igCache = new Map();
  const nickCache = new Map(); // username -> nama tampilan
  function findNick(el, user) {
    if (nickCache.get(user)) return nickCache.get(user);
    const q = IS_TT ? '[data-e2e="browser-nickname"],[data-e2e="video-author-nickname"],[data-e2e="user-subtitle"]' : IS_X ? '[data-testid="User-Name"] span' : '';
    if (!q) return '';
    for (let n = el, i = 0; n && i < 14; n = n.parentElement, i++) { const d = n.querySelector && n.querySelector(q); if (d && d.textContent.trim()) return d.textContent.trim(); }
    return '';
  }
  function igShortToId(code) {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let id = BigInt(0);
    for (const ch of code.slice(0, 11)) { const i = A.indexOf(ch); if (i < 0) return null; id = id * BigInt(64) + BigInt(i); }
    return id.toString();
  }
  function igRef(el) {
    const m = location.pathname.match(/^\/stories\/[^/]+\/(\d+)/);
    if (m) return { id: m[1], key: m[1] };
    let code = null;
    const own = el && el.closest && el.closest('a[href]');
    const om = own && (own.getAttribute('href') || '').match(/\/(?:p|reel)\/([\w-]+)/);
    if (om) code = om[1];
    const art = el && el.closest && el.closest('article');
    if (!code && art) { const a = art.querySelector('a[href*="/p/"],a[href*="/reel/"]'); const mm = a && (a.getAttribute('href') || '').match(/\/(?:p|reel)\/([\w-]+)/); if (mm) code = mm[1]; }
    if (!code) { const mm = location.pathname.match(/\/(?:p|reel|reels|tv)\/([\w-]+)/); if (mm) code = mm[1]; }
    if (!code) return null;
    const id = igShortToId(code);
    return id ? { id, key: code } : null;
  }
  function igNorm(it) {
    const list = it.carousel_media && it.carousel_media.length ? it.carousel_media : [it];
    return {
      author: (nickCache.set((it.user || {}).username, (it.user || {}).full_name), (it.user || {}).username),
      caption: it.caption && it.caption.text,
      items: list.map((m) => ({
        dur: m.video_duration,
        video: m.video_versions && m.video_versions.length ? m.video_versions.map((v) => ({ url: v.url, width: v.width, height: v.height })).sort((a, b) => b.height - a.height) : null,
        images: ((m.image_versions2 && m.image_versions2.candidates) || []).map((c) => ({ url: c.url, width: c.width, height: c.height })).sort((a, b) => b.width - a.width)
      }))
    };
  }
  // data postingan yang ditangkap page-hook.js dari halaman
  const seenPosts = new Map();
  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.__mi !== 'posts' || !Array.isArray(e.data.list)) return;
    for (const p of e.data.list) { seenPosts.delete(p.key); seenPosts.set(p.key, p.data); }
    while (seenPosts.size > 800) seenPosts.delete(seenPosts.keys().next().value);
  });
  window.postMessage({ __mi: 'need' }, location.origin);
  function igInfo(ref) {
    if (seenPosts.has(ref.key)) return Promise.resolve(igNorm(seenPosts.get(ref.key)));
    if (!igCache.has(ref.key)) {
      const p = fetch(location.origin + '/api/v1/media/' + ref.id + '/info/', { credentials: 'include', headers: { 'x-ig-app-id': '936619743392459', 'x-asbd-id': '129477', 'x-requested-with': 'XMLHttpRequest' } })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('x'))))
        .then((j) => { const it = j.items && j.items[0]; if (!it) throw new Error('x'); return igNorm(it); })
        .catch(() => { igCache.delete(ref.key); return null; });
      igCache.set(ref.key, p);
    }
    return igCache.get(ref.key);
  }

  // ---------- Video ----------
  const loadTimes = new WeakMap();
  document.addEventListener('loadstart', (e) => { if (e.target && e.target.tagName === 'VIDEO') loadTimes.set(e.target, Date.now()); }, true);

  let probing = 0;
  const probeCache = new Map();
  async function probe(url) {
    if (probeCache.has(url)) return probeCache.get(url);
    while (probing >= 6) await new Promise((r) => setTimeout(r, 120));
    probing++;
    const p = new Promise((res) => {
      const v = document.createElement('video');
      v.preload = 'metadata'; v.muted = true;
      let done = false;
      const fin = (r) => { if (done) return; done = true; clearTimeout(t); try { v.removeAttribute('src'); v.load(); } catch (e) {} probing--; res(r); };
      const t = setTimeout(() => fin(null), 2500);
      v.onloadedmetadata = () => fin({ duration: v.duration, w: v.videoWidth, h: v.videoHeight });
      v.onerror = () => fin(null);
      v.src = url;
    });
    probeCache.set(url, p);
    p.then((r) => { if (!r) probeCache.delete(url); });
    return p;
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function resolveVideo(video) {
    const out = { video: [], audio: [], author: '' };
    const seen = new Set();
    const src = video.currentSrc || video.src || '';
    const dur = video.duration;
    const hasDur = isFinite(dur) && dur > 0;
    const push = (o) => { if (seen.has(o.url)) return; seen.add(o.url); (o.audioOnly ? out.audio : out.video).push(o); };

    if (IS_IG) {
      try {
        const ref = igRef(video);
        const info = ref && (await igInfo(ref));
        if (info) {
          out.author = info.author || '';
          const vids = info.items.filter((i) => i.video);
          const item = vids.find((i) => hasDur && i.dur && close(i.dur, dur, 0.6)) || (vids.length === 1 ? vids[0] : null);
          if (item) { item.video.forEach((v) => push({ kind: 'file', url: v.url, height: v.height, bw: v.bw, size: 0, ext: 'mp4', unsure: 0, direct: true })); return finish(out, 0); }
        }
      } catch (e) {}
    }
    const isHlsSrc = /\.m3u8(\?|$)/i.test(src);
    if (IS_X) {
      const mid = ((video.poster || '').match(/(?:amplify_video_thumb|ext_tw_video_thumb)\/(\d+)/) || [])[1];
      if (mid) {
        const all = await send({ type: 'getMedia' });
        const mine = ((all && all.items) || []).filter((i) => i.type === 'hls' && i.url.includes('/' + mid + '/'));
        const found = await Promise.all(mine.map((i) => send({ type: 'analyzeHls', url: i.url })));
        const master = found.filter((a) => a.ok && a.variants.some((v) => v.height)).sort((a, b) => b.variants.length - a.variants.length)[0];
        if (master) {
          for (const v of master.variants) push({ kind: 'hls', url: v.url, audioUrl: v.audioUrl || '', height: v.height, bw: v.bw, size: 0, ext: 'mp4', unsure: 0 });
          return finish(out, 0);
        }
      }
    }
    if (/^https?:/i.test(src) && !isHlsSrc) {
      push({ kind: 'file', url: src, height: video.videoHeight || 0, size: 0, ext: extOf(src, 'mp4'), unsure: 0, direct: true });
      if (!hasDur) return finish(out, 0);
    }
    if (hasDur) await Promise.race([extraQualities(video, src, dur, push, seen), wait(2500)]);
    const r = await send({ type: 'getMedia' });
    const all = ((r && r.items) || []).filter((i) => !seen.has(i.url));
    const items = all.filter((i) => i.type !== 'hls').slice(0, 14);
    const lists = all.filter((i) => i.type === 'hls').slice(0, 60);
    if (isHlsSrc) lists.unshift({ type: 'hls', url: src, time: Date.now() });
    // playlist induk diproses dulu supaya daftar resolusinya tidak tertimpa playlist satuan
    const read = await Promise.all(lists.map(async (it) => ({ it, a: await Promise.race([send({ type: 'analyzeHls', url: it.url }), wait(5000).then(() => ({ ok: false }))]) })));
    read.filter((x) => x.a.ok).sort((p, q) => q.a.variants.filter((v) => v.height).length - p.a.variants.filter((v) => v.height).length).forEach(({ it, a }) => {
      const unsure = !hasDur || !a.duration || a.live || !close(a.duration, dur, Math.max(1.5, dur * 0.02)) ? 1 : 0;
      for (const v of a.variants) {
        if (seen.has(v.url)) continue;
        seen.add(v.url);
        out.video.push({ kind: 'hls', url: v.url, audioUrl: v.audioUrl || '', height: v.height, bw: v.bw, size: 0, ext: 'mp4', unsure, time: v.height ? undefined : it.time });
      }
    });
    if (hasDur) await Promise.race([hlsSiblings(read, dur, out, seen), wait(4000)]);
    await Promise.all(items.map(async (it) => {
      {
        const p = await probe(it.url);
        let unsure = 0;
        if (p) { if (hasDur && isFinite(p.duration) && !close(p.duration, dur)) return; } else unsure = 1;
        const audioOnly = it.type === 'audio' || (p && p.w === 0);
        push({ kind: 'file', url: it.url, height: p ? p.h : 0, size: it.size, ext: extOf(it.url, audioOnly ? 'm4a' : 'mp4', it.ct), audioOnly, unsure, time: it.time });
      }
    }));
    return finish(out, loadTimes.get(video) || 0);
  }

  // cari playlist induk dan kualitas saudara dari alamat playlist yang sedang diputar
  async function hlsSiblings(read, dur, out, seen) {
    if (new Set(out.video.filter((o) => !o.unsure && o.height).map((o) => o.height)).size > 1) return;
    const q = /([\/_\-.=])(2160|1440|1080|720|480|360|240)(p?)(?=[\/_\-.&?]|$)/i;
    const guess = new Set();
    for (const { it, a } of read.filter((x) => x.a.ok && close(x.a.duration, dur, Math.max(1.5, dur * 0.02))).slice(0, 3)) {
      const m = it.url.match(q);
      const own = out.video.find((o) => o.url === it.url);
      if (m && own && !own.height) own.height = Number(m[2]);
      if (m) for (const h of [1080, 720, 480, 360]) guess.add(it.url.replace(q, (x, p, n, z) => p + h + z));
      try {
        const u = new URL(it.url);
        for (const dir of ['./', '../']) for (const f of ['master.m3u8', 'playlist.m3u8']) { const x = new URL(dir + f, u); x.search = u.search; guess.add(x.toString()); }
      } catch (e) {}
    }
    await Promise.all([...guess].filter((u) => !seen.has(u)).map(async (url) => {
      const a = await send({ type: 'analyzeHls', url });
      if (!a.ok || !close(a.duration, dur, Math.max(1.5, dur * 0.02))) return;
      for (const v of a.variants) {
        const height = v.height || Number((v.url.match(q) || [])[2]) || 0;
        if (!height || seen.has(v.url)) continue;
        seen.add(v.url);
        out.video.push({ kind: 'hls', url: v.url, audioUrl: v.audioUrl || '', height, size: 0, ext: 'mp4', unsure: 0 });
      }
    }));
  }

  // kualitas lain dari <source>, konfigurasi pemutar di halaman, dan pola nama berkas
  async function extraQualities(video, src, dur, push, seen) {
    const found = new Set();
    const add = (u) => { try { const x = new URL(u, location.href).toString(); if (/^https?:/.test(x) && !seen.has(x)) found.add(x); } catch (e) {} };
    video.querySelectorAll('source').forEach((x) => x.src && add(x.src));
    let text = '';
    for (const sc of document.scripts) { if (!sc.src && /\.(mp4|m3u8|webm)/i.test(sc.textContent)) text += sc.textContent.slice(0, 400000) + '\n'; if (text.length > 1500000) break; }
    for (let n = video, i = 0; n && i < 4; n = n.parentElement, i++) for (const a of n.attributes) if (/\.(mp4|m3u8|webm)/i.test(a.value)) text += a.value + '\n';
    text = text.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/\\u0026/gi, '&').replace(/&amp;/g, '&');
    (text.match(/https?:\/\/[^"'\s<>\\]+?\.(?:mp4|m3u8|webm)(?:\?[^"'\s<>\\]*)?/gi) || []).slice(0, 30).forEach(add);
    const q = /([\/_\-.=])(2160|1440|1080|720|480|360|240|144)(p?)(?=[\/_\-.&?]|$)/i;
    for (const u of [src, ...found]) {
      if (/^https?:/.test(u) && q.test(u)) for (const h of [2160, 1440, 1080, 720, 480, 360, 240, 144]) add(u.replace(q, (m, a, b, p) => a + h + p));
    }
    await Promise.all([...found].slice(0, 40).map(async (url) => {
      if (/\.m3u8(\?|$)/i.test(url)) {
        const a = await send({ type: 'analyzeHls', url });
        if (a.ok && a.duration && close(a.duration, dur, 1)) for (const v of a.variants) push({ kind: 'hls', url: v.url, audioUrl: v.audioUrl || '', height: v.height, bw: v.bw, size: 0, ext: 'mp4', unsure: 0 });
        return;
      }
      const p = await probe(url);
      if (p && p.w && close(p.duration, dur, 1)) push({ kind: 'file', url, height: p.h, size: 0, ext: extOf(url, 'mp4'), unsure: 0, direct: true });
    }));
  }

  function finish(out, loadStart) {
    for (const k of ['video', 'audio']) {
      if (loadStart) { const t = out[k].filter((o) => o.time === undefined || o.time >= loadStart - 1500); if (t.length) out[k] = t; }
      out[k].sort((a, b) => a.unsure - b.unsure || b.height - a.height || b.size - a.size || (a.kind === 'file' ? -1 : 1));
      if (out[k].some((o) => !o.unsure)) out[k] = out[k].filter((o) => !o.unsure); else out[k] = out[k].slice(0, 10);
    }
    if (out.audio.length) out.video.forEach((o) => { if (o.kind === 'file' && !o.direct && !o.audioUrl) o.audioUrl = out.audio[0].url; });
    return out;
  }

  function pickByQuality(list) {
    if (!list.length) return null;
    return list.slice().sort((a, b) => (b.height || 0) - (a.height || 0) || (b.size || 0) - (a.size || 0) || (b.bandwidth || 0) - (a.bandwidth || 0))[0];
  }
  function optLabel(o) {
    let l = o.height ? o.height + 'p' : o.audioOnly ? 'Audio' : o.kind === 'hls' ? 'Streaming' : 'Video';
    if (o.unsure) l += ' (belum pasti)';
    const r = [];
    if (o.size) r.push(fmtSize(o.size));
    r.push(o.kind === 'hls' ? 'HLS' : o.ext.toUpperCase());
    return [l, r.join(' · ')];
  }

  function videoJob(o, ctx, el) {
    const base = fit(nameBase(ctx, o.height ? o.height + 'p' : ''), dirFor().length, 1);
    const path = join(dirFor(), base);
    if (o.kind === 'hls') return { kind: 'hls', url: o.url, audioUrl: o.audioUrl, base: path, label: base };
    return { kind: 'file', url: o.url, audioUrl: o.audioUrl, base: path, ext: o.ext, label: base, process: true, wantVideo: !o.audioOnly };
  }
  function audioJob(kind, res, ctx, el) {
    const src = res.audio[0] || res.video[res.video.length - 1];
    const base = fit(nameBase(ctx, ''), dirFor().length, 1);
    return { kind, src: src.kind, url: src.url, audioUrl: src.audioUrl, base: join(dirFor(), base), ext: kind === 'mp3' ? 'mp3' : 'm4a', kbps: Number(S.mp3Kbps) || 192, label: base };
  }

  // status tiap video: checking | ready | failed
  const vstate = new Map();
  const vkey = (v) => (v.currentSrc || v.src || '') + '|' + (isFinite(v.duration) ? Math.round(v.duration / 60) : 'x') + '|' + (loadTimes.get(v) || 0);
  async function checkVideo(v, s) {
    const token = s.token;
    s.running = token;
    try {
      const res = await resolveVideo(v);
      if (token !== s.token) return;
      if (res.video.length || res.audio.length) { s.status = 'ready'; s.res = res; }
      else { s.tries++; s.next = Date.now() + (s.tries < 8 ? 1500 : 4000); if (s.tries >= 12) s.status = 'failed'; }
    } catch (e) {
      if (token === s.token) { s.tries++; s.err = e.message; s.next = Date.now() + (e.down ? 4000 : 3000); if (s.tries >= 12) s.status = 'failed'; }
    } finally { if (s.running === token) s.running = 0; }
  }

  // video bisa ada di dalam shadow DOM; cari hanya kalau perlu
  const shadowHosts = new Set();
  let lastShadowScan = 0;
  function scanShadows() {
    lastShadowScan = Date.now();
    const w = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT);
    let n, c = 0;
    while ((n = w.nextNode()) && c++ < 8000) if (n.shadowRoot) shadowHosts.add(n);
  }
  function collectVideos() {
    const list = [...document.querySelectorAll('video')];
    if (!list.length && Date.now() - lastShadowScan > 15000) scanShadows();
    for (const h of shadowHosts) { if (!h.isConnected) { shadowHosts.delete(h); continue; } list.push(...h.shadowRoot.querySelectorAll('video')); }
    return list;
  }

  setInterval(() => {
    if (isBlocked || !S.showVideo || document.hidden || dead()) return;
    for (const v of collectVideos()) if (!vstate.has(v)) vstate.set(v, { pill: null, key: '', token: 0, running: 0, status: 'checking', res: null, tries: 0, next: 0, visible: false, err: '' });
    if (vstate.size && !framing) { framing = true; requestAnimationFrame(frame); }
    for (const [v, s] of vstate) {
      if (!v.isConnected) { if (s.pill) s.pill.remove(); vstate.delete(v); continue; }
      const k = vkey(v);
      if (k !== s.key) { s.key = k; s.token++; s.running = 0; s.status = 'checking'; s.res = null; s.tries = 0; s.next = 0; s.err = ''; }
      if (s.visible && s.status === 'checking' && !thumbPost(v) && !s.running && v.readyState >= 1 && Date.now() >= s.next) checkVideo(v, s);
    }
  }, 400);

  let mouse = { x: -1, y: -1 };
  document.addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY }; }, { passive: true, capture: true });

  let lastFrame = 0;
  let framing = false; // putaran per frame hanya jalan bila halaman punya video
  function frame(now) {
    if (!vstate.size || dead()) { framing = false; return; }
    requestAnimationFrame(frame);
    if (now - lastFrame < 50 || document.hidden) return;
    lastFrame = now;
    const vw = innerWidth, vh = innerHeight;
    for (const [v, s] of vstate) {
      const r = v.getBoundingClientRect();
      const x1 = Math.max(r.left, 0), y1 = Math.max(r.top, 0), x2 = Math.min(r.right, vw), y2 = Math.min(r.bottom, vh);
      const ok = S.showVideo && !isBlocked && r.width >= 200 && r.height >= 120 && x2 - x1 >= 160 && y2 - y1 >= 100;
      s.visible = ok;
      if (ok && (thumbPost(v) || (IS_PIN && v.closest(PIN_TILE)))) { if (s.pill) s.pill.style.display = 'none'; continue; }
      let show = ok;
      if (ok) {
        const inside = mouse.x >= x1 && mouse.x <= x2 && mouse.y >= y1 && mouse.y <= y2;
        show = inside || (menuOwner && menuOwner === s.pill) || (s.pill && s.pill.matches(':hover'));
      }
      if (!show) { if (s.pill) s.pill.style.display = 'none'; continue; }
      if (!s.pill) s.pill = makePill((p) => videoMain(p, v), (p) => videoMore(p, v));
      s.pill.style.display = 'flex';
      s.pill.classList.toggle('busy', s.status === 'checking' && !thumbPost(v));
      if (mouse.x >= x1 && mouse.x <= x2 && mouse.y >= y1 && mouse.y <= y2) prefetch(thumbPost(v));
      s.pill.classList.toggle('dim', s.status === 'failed');
      s.pill.title = s.status === 'checking' ? 'Menunggu video selesai dimuat...' : '';
      placePill(s.pill, x1, y1, x2, y2);
      if (IS_PIN && v.closest(PIN_TILE)) s.pill.style.display = 'none';
      if (hasDock(v) || covered(v, (x1 + x2) / 2, y1 + 24)) s.pill.style.display = 'none';
    }
  }

  const NO_SOURCE = 'Video ini belum terdeteksi. Putar videonya beberapa detik lalu klik lagi, atau segarkan halaman (F5).';

  async function settle(v, s) {
    for (let i = 0; i < 150 && s.status === 'checking'; i++) {
      if (!s.running) await checkVideo(v, s);
      if (s.status === 'checking') await wait(200);
    }
  }

  // kembalikan status siap, atau tangani kondisi belum siap/gagal
  function guardVideo(v) {
    const s = vstate.get(v);
    if (!s) return null;
    if (s.status === 'checking') { say('Video masih dimuat, tunggu sebentar lalu klik lagi.', 4.5); return null; }
    if (s.status === 'failed') {
      const msg = s.err;
      s.status = 'checking'; s.tries = 0; s.next = 0; s.token++; s.running = 0;
      say(msg || NO_SOURCE, 6, true);
      return null;
    }
    return s;
  }

  // ---------- Thumbnail yang menuju halaman video: ambil video aslinya, bukan cuplikannya ----------
  function tileOf(el) {
    const a = el && el.closest && el.closest('a[href]');
    if (!a || a.pathname === location.pathname || !/^https?:/.test(a.href)) return null;
    const p = a.pathname + a.search;
    if (IS_TT) return /\/video\/\d+/.test(p) ? a : null;
    if (IS_IG) return /\/reel\//.test(p) || (/\/p\//.test(p) && a.querySelector('svg[aria-label="Clip"],svg[aria-label="Reel"],svg[aria-label="Video"]')) ? a : null;
    return /\/(reels?|videos?|watch|view_video(\.php)?|v)(\/|\?)|[?&]v=\w/i.test(p) || a.querySelector('video') || /(^|\s)\d{1,2}:\d{2}(\s|$)/.test(a.textContent) ? a : null;
  }
  const linkCache = new Map();
  function linkSources(url) {
    if (!linkCache.has(url)) linkCache.set(url, (async () => {
      if (IS_IG || IS_TT) {
        const p = await readPost(url), it = p.items.find((x) => x.kind === 'file');
        return it ? { video: it.variants && it.variants.length ? it.variants : [{ kind: 'file', url: it.url, ext: 'mp4', height: 0 }], author: p.author, id: p.id, caption: p.caption } : { video: [] };
      }
      if (IS_FB) { const t = await page(url); return { video: pickVideo(t, url), author: authorOf(t, url) }; }
      const res = await fetch(url, { credentials: 'include', headers: { accept: 'text/html' } });
      const html = await res.text(), doc = new DOMParser().parseFromString(html, 'text/html');
      const found = [];
      doc.querySelectorAll('meta[property="og:video:secure_url"],meta[property="og:video:url"],meta[property="og:video"],meta[name="twitter:player:stream"]').forEach((m) => found.push(m.content));
      doc.querySelectorAll('video[src],video source[src]').forEach((m) => found.push(m.getAttribute('src')));
      doc.querySelectorAll('script').forEach((s) => { for (const m of s.textContent.matchAll(/"contentUrl"\s*:\s*"([^"]+)"|["'](https?:[^"'\s]+?\.(?:mp4|m3u8)(?:\?[^"'\s]*)?)["']/g)) found.push(unesc(m[1] || m[2])); });
      const list = [...new Set(found.filter((u) => u && /\.(mp4|webm|m3u8)(\?|$)/i.test(u)).map((u) => new URL(u, res.url).href))];
      return { video: list.map((u) => ({ kind: /m3u8/i.test(u) ? 'hls' : 'file', url: u, ext: /webm/i.test(u) ? 'webm' : 'mp4', height: 0, unsure: 0 })), author: authorOf(html, url), caption: doc.title };
    })().catch(() => { linkCache.delete(url); return { video: [] }; }));
    return linkCache.get(url);
  }
  async function downloadLinked(url, opt = {}) {
    const { q = -1, mp3, trim } = opt;
    if ((IS_IG || IS_TT) && q < 0 && !mp3 && !trim) return postDownload(url, true);
    const r = await linkSources(url), o = r.video[Math.max(0, q)];
    if (!o) return false;
    const ctx = linkedCtx(r.author, r.id, r.caption);
    const job = mp3 ? audioJob('mp3', { video: [o], audio: [] }, ctx, null) : videoJob(o, ctx, null);
    await doDownload(trim ? Object.assign(job, { trim }) : job);
    return true;
  }
  // tombol di pojok kiri thumbnail (reels Facebook dan web lain yang tidak punya posisi khusus)
  let tileBtn = null, tileA = null;
  if (!IS_IG && !IS_TT && !IS_X && !IS_PIN) document.addEventListener('mousemove', (e) => {
    if (dead() || isBlocked || !S.showVideo || e.timeStamp - (document._miT || 0) < 120) return;
    document._miT = e.timeStamp;
    let a = null;
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
      if (el === host) return;
      const t = tileOf(el);
      if (t && t.querySelector('img,video') && t.getBoundingClientRect().width >= 120 && t.getBoundingClientRect().height >= 90) { a = t; break; }
    }
    if (!a && tileA && tileA.isConnected) { const t = tileA.getBoundingClientRect(); if (e.clientX >= t.left && e.clientX <= t.right && e.clientY >= t.top && e.clientY <= t.bottom) return; }
    if (!a) { if (tileBtn) tileBtn.remove(); tileBtn = tileA = null; return; }
    if (a === tileA && tileBtn && tileBtn.isConnected) return;
    if (tileBtn) tileBtn.remove();
    tileA = a;
    tileBtn = document.createElement('span');
    const r = a.getBoundingClientRect();
    tileBtn.style.cssText = 'position:fixed;display:flex;align-items:center;height:36px;border-radius:999px;background:rgba(20,22,26,.82);color:#fff;pointer-events:auto;left:' + Math.max(0, r.right - 84) + 'px;top:' + (r.top + 8) + 'px';
    const mk = (icon, tip, w, fn) => { const b = document.createElement('button'); b.type = 'button'; b.title = tip; b.innerHTML = icon; b.style.cssText = 'all:unset;cursor:pointer;display:flex;align-items:center;justify-content:center;height:36px;width:' + w + 'px'; b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); fn(b); }); tileBtn.appendChild(b); };
    const fail = () => lastResort(a.href);
    mk(ICON_DL, 'Unduh video asli', 46, async () => { say('Menyiapkan video...', 2); if (!(await downloadLinked(a.href))) await lastResort(a.href); });
    mk(ICON_CH, 'Pilihan unduhan', 30, async (btn) => {
      const list = (await linkSources(a.href)).video;
      if (!list.length) return fail();
      openMenu(btn); menuSection('Kualitas');
      list.forEach((o, i) => menuItem([o.height ? o.height + 'p' : '', o.label].filter(Boolean).join(' ') || 'Video ' + (i + 1), '', () => downloadLinked(a.href, { q: i })));
      menuItem('Musik saja (MP3)', '', () => downloadLinked(a.href, { mp3: true }));
      place(btn);
    });
    if (imgPill) imgPill.style.display = 'none';
    layer.appendChild(tileBtn);
  }, { passive: true });
  window.addEventListener('scroll', () => { if (tileBtn) tileBtn.remove(); tileBtn = tileA = null; }, { passive: true, capture: true });

  async function lastResort(url, opt = {}) {
    const { mp3, trim } = opt, here = url === location.href;
    say('Mencari video aslinya...', 3);
    const owner = '';
    const run = async (o, extra) => {
      const ctx = here ? { el: document.querySelector('video') || document.body, caption: document.title } : linkedCtx(owner, '', '');
      const job = mp3 ? audioJob('mp3', { video: [o], audio: [] }, ctx, null) : videoJob(o, ctx, null);
      await doDownload(Object.assign(job, extra, trim ? { trim } : {}));
      return true;
    };
    try { if (await downloadLinked(url, opt)) return true; } catch (e) {}
    if (here) { // hanya untuk halaman ini: media yang benar-benar dimuat pemutarnya
      const r = await send({ type: 'getMedia' });
      const items = ((r && r.items) || []).filter((i) => i.type !== 'audio').sort((a, b) => (b.type === 'hls') - (a.type === 'hls') || (b.size || 0) - (a.size || 0));
      if (items[0]) return run({ kind: items[0].type === 'hls' ? 'hls' : 'file', url: items[0].url, ext: 'mp4', height: 0 });
    }
    say('Video ini tidak bisa diambil dari halaman ini. Situsnya mungkin melindungi videonya (DRM).', 6, true);
    return false;
  }

  async function videoMain(pill, v) {
    await warmOwner(v);
    const tv = thumbPost(v);
    if (tv) { if (pill) pill.classList.add('busy'); try { await postDownload(tv); } finally { if (pill) pill.classList.remove('busy'); } return; }
    if (IS_TT) { const u = ttUrl(v); if (u && ((await postDownload(u, true)) || (await postDownload(u, true)))) return; }
    const tl = tileOf(v); if (tl && (await downloadLinked(tl.href))) return;
    if (IS_IG || IS_FB) { const g = await (IS_IG ? galleryFor(v) : null); if (g && g.items.length > 1 && S.dlMode !== 'one') return doDownload(batchJob(g, g.items.map((_, i) => i), { el: v, author: g.author })); }
    if (IS_FB && S.dlMode !== 'one') {
      const bx = postBox(v), im = bx && bx.querySelector('a[href*="fbid="] img, a[href*="/photos/"] img');
      const g = im && (await fbGallery(im)), u = g && (await fbVideo(v));
      if (u) { g.items.push({ kind: 'file', url: u, alts: [], ext: 'mp4' }); return doDownload(batchJob(g, g.items.map((_, i) => i), { el: v })); }
    }
    if (IS_FB) { if (pill) pill.classList.add('busy'); else say('Menyiapkan video...', 2); const u = await fbVideo(v); if (pill) pill.classList.remove('busy'); if (u) return doDownload(videoJob({ kind: 'file', url: u, ext: 'mp4', height: 0, direct: true }, { el: v }, v)); }
    const st = ensureV(v);
    if (st.status === 'checking') { if (pill) pill.classList.add('busy'); await Promise.race([settle(v, st), wait(4000)]); if (pill) pill.classList.remove('busy'); }
    if (st.status !== 'ready') return lastResort(location.href);
    const s = guardVideo(v);
    if (!s) return;
    const best = pickByQuality(s.res.video);
    if (!best) return lastResort(location.href);
    return doDownload(videoJob(best, { el: v, author: s.res.author, title: s.res.title }, v));
  }

  async function videoMore(pill, v) {
    await warmOwner(v);
    const tv = thumbPost(v);
    if (tv) { openMenu(pill); menuSection('Postingan ini'); menuItem('Unduh isinya', 'kualitas tertinggi', () => postDownload(tv)); return place(pill); }
    const pre = vstate.get(v);
    if (pre && pre.status === 'checking') { pill.classList.add('busy'); await settle(v, pre); pill.classList.remove('busy'); }
    const s = guardVideo(v);
    if (!s) return;
    const res = s.res;
    const ctx = { el: v, author: res.author, title: res.title };
    openMenu(pill);
    if (res.video.length) {
      menuSection('Video');
      let vl = res.video.slice();
      vl = vl.some((o) => o.height > 0) ? vl.filter((o) => o.height > 0 || o.kind !== 'hls') : vl.slice(0, 1);
      vl = vl.filter((o, i) => !o.height || vl.findIndex((x) => x.height === o.height && x.kind === o.kind) === i);
      const dur = isFinite(v.duration) ? v.duration : 0;
      for (const o of vl) { const [l, r] = optLabel(o); fillSize(menuItem(l, r, () => doDownload(videoJob(o, ctx, v))), o, dur); }
    }
    for (const o of res.audio) { if (res === s.res && o === res.audio[0]) menuSection('Audio'); const [, r] = optLabel(o); menuItem('Audio saja', r, () => doDownload(videoJob({ ...o, direct: false }, ctx, v))); }
    menuSection('Hanya suara');
    menuItem('MP3', 'dikonversi', () => doDownload(audioJob('mp3', res, ctx, v)));
    menuItem('M4A', 'kualitas asli', () => doDownload(audioJob('m4a', res, ctx, v)));
    modeItems();
    place(pill);
    const main = res.video[0] || res.audio[0];
    if (main) subsFor(v).then((list) => {
      if (!list.length || menu.hidden || menuOwner !== pill) return;
      menuSection('Subtitle');
      menuItem('Hanya subtitle', list.map((s) => s.lang).join(', ') + ' · SRT', () => saveSubFiles(list, videoJob(main, ctx, v).base));
      place(pill);
    });
  }

  // ---------- Foto ----------
  const bgUrl = (el) => {
    try { const bg = getComputedStyle(el).backgroundImage; const m = bg && bg !== 'none' && bg.match(/url\((["']?)(.*?)\1\)/); return m && !/^data:image\/svg/.test(m[2]) ? m[2] : ''; } catch (e) { return ''; }
  };
  const isImg = (el) => el && el.tagName === 'IMG';

  const urlEl = new Map();
  const bestCache = new Map();
  const imgSize = (url) => new Promise((res) => { const i = new Image(); const t = setTimeout(() => res(null), 4000); i.onload = () => { clearTimeout(t); res({ url, w: i.naturalWidth, h: i.naturalHeight }); }; i.onerror = () => { clearTimeout(t); res(null); }; i.src = url; });
  function bigCandidates(img, first) {
    const c = new Set();
    const add = (u) => { try { if (u) c.add(new URL(u, location.href).toString()); } catch (e) {} };
    add(first); add(img.currentSrc || img.src);
    for (const a of img.attributes || []) if (/^data-(src|original|full|large|hires|zoom)/i.test(a.name) && /^(https?:)?\/\/|^\//.test(a.value)) add(a.value);
    const link = img.closest('a[href]');
    if (link && /\.(jpe?g|png|gif|webp|avif)(\?|$)/i.test(link.href)) add(link.href);
    if (img.parentElement && img.parentElement.tagName === 'PICTURE') img.parentElement.querySelectorAll('source[srcset]').forEach((x) => x.srcset.split(',').forEach((p) => add(p.trim().split(/\s+/)[0])));
    for (const u of [...c]) {
      if (u.startsWith('data:') || u.startsWith('blob:')) continue;
      add(u.replace(/-\d{2,4}x\d{2,4}(?=\.\w{3,4}(\?|$))/, ''));
      const x = new URL(u);
      let cut = false;
      for (const k of ['w', 'h', 'width', 'height', 'resize', 'fit', 'quality', 'q']) if (x.searchParams.has(k)) { x.searchParams.delete(k); cut = true; }
      if (cut) add(x.toString());
    }
    return [...c].slice(0, 14);
  }
  // ukuran terbesar yang benar-benar bisa dimuat, plus jenis asli dari isi berkas
  function bestImage(url) {
    const img = urlEl.get(url);
    if (!img || !isImg(img)) return Promise.resolve(null);
    if (!bestCache.has(url)) bestCache.set(url, (async () => {
      const all = (await Promise.all(bigCandidates(img, url).map(imgSize))).filter(Boolean);
      const top = all.sort((a, b) => b.w * b.h - a.w * a.h)[0] || { url, w: img.naturalWidth, h: img.naturalHeight };
      const t = /^https?:/.test(top.url) ? await send({ type: 'sniff', url: top.url }) : null;
      return Object.assign(top, { type: (t && t.ok && t.kind) || extOf(top.url, 'jpg') });
    })());
    return bestCache.get(url);
  }
  async function upgrade(it) {
    if (it.kind !== 'image') return;
    const b = await bestImage(it.url);
    if (!b) return;
    if (b.url !== it.url) it.alts = [it.url, ...(it.alts || [])];
    it.url = b.url; it.ext = b.type;
    if (b.type === 'mp4' || b.type === 'webm') it.kind = 'file';
  }
  // video yang menumpuk di atas thumbnail
  function tileVideo(img) {
    const box = img.closest('a') || (img.parentElement && img.parentElement.parentElement);
    if (!box) return null;
    const a = img.getBoundingClientRect();
    return [...box.querySelectorAll('video')].find((v) => { const b = v.getBoundingClientRect(); return (v.currentSrc || v.src) && b.width >= a.width * 0.7 && Math.abs(b.left - a.left) < a.width * 0.3 && Math.abs(b.top - a.top) < a.height * 0.3; }) || null;
  }

  function resolveImage(img) {
    const abs = (u) => { try { return new URL(u, location.href).toString(); } catch (e) { return ''; } };
    if (!isImg(img)) { const u = abs(bgUrl(img)); return u ? [{ url: u, label: 'Gambar latar', alts: [] }] : []; }
    const cur = abs(img.currentSrc || img.src || img.getAttribute('data-src') || '');
    let best = '', bw = 0;
    if (img.srcset) {
      img.srcset.split(',').forEach((p) => {
        const parts = p.trim().split(/\s+/);
        const d = parts[1] || '';
        const n = parseFloat(d) || 1;
        const val = /x$/.test(d) ? n * 1000 : n;
        if (parts[0] && val >= bw) { bw = val; best = parts[0]; }
      });
    }
    best = best ? abs(best) : '';
    let original = '';
    try { if (/(^|\.)pinimg\.com$/.test(new URL(cur).hostname)) { const o = cur.replace(/\/\d+x\d*\//, '/originals/'); if (o !== cur) original = o; } } catch (e) {}
    try { const x = new URL(cur); if (x.hostname === 'pbs.twimg.com') { x.searchParams.set('name', 'orig'); original = x.toString(); } } catch (e) {}
    const list = [];
    const add = (url, label) => { if (url && !list.some((x) => x.url === url)) list.push({ url, label }); };
    add(original, 'Asli (tertinggi)');
    add(best, 'Ukuran terbesar');
    add(cur, 'Ukuran tampil (' + img.naturalWidth + 'x' + img.naturalHeight + ')');
    if (list[0]) urlEl.set(list[0].url, img);
    list.forEach((o, i) => { o.alts = list.filter((_, j) => j !== i).map((x) => x.url); });
    return list;
  }

  function usable(im) {
    const r = im.getBoundingClientRect();
    const m = S.minImage;
    return (r.width >= m && r.height >= m * 0.66) || (im.naturalWidth >= 300 && im.naturalHeight >= 300 && r.width >= 60);
  }
  function galItem(im) {
    const v = resolveImage(im);
    const o = v[0] || { url: '', alts: [] };
    return { kind: 'image', url: o.url, alts: o.alts, ext: extOf(o.url, 'jpg'), thumb: im.currentSrc || im.src, variants: v };
  }
  function xGallery(img) {
    const a = img.closest('a[href*="/status/"]');
    const sid = a && (a.getAttribute('href').match(/\/status\/(\d+)\/photo\//) || [])[1];
    if (!sid) return null;
    const byNo = new Map();
    for (const l of document.querySelectorAll('a[href*="/status/' + sid + '/photo/"]')) {
      const im = l.querySelector('img[src*="pbs.twimg.com/media"]');
      if (im) byNo.set(Number((l.getAttribute('href').match(/\/photo\/(\d+)/) || [])[1]), im);
    }
    if (byNo.size < 2) return null;
    const list = [...byNo.keys()].sort((p, q) => p - q).map((k) => byNo.get(k));
    return { items: list.map(galItem), index: Math.max(0, list.findIndex((im) => urlKey(im.currentSrc || im.src) === urlKey(img.currentSrc || img.src))) };
  }
  function domGallery(img) {
    if (!isImg(img)) return null;
    if (IS_X) { const g = xGallery(img); if (g) return g; }
    const ir = img.getBoundingClientRect();
    const ia = ir.width * ir.height;
    let n = img.parentElement;
    for (let d = 0; n && d < 12; d++, n = n.parentElement) {
      if (n === document.body || n === document.documentElement) break;
      const r = n.getBoundingClientRect();
      if (r.width * r.height > ia * 6) continue;
      const seen = new Set();
      const list = [];
      n.querySelectorAll('img').forEach((im) => {
        if (!usable(im)) return;
        if (postLink(im) !== postLink(img)) return;
        const k = urlKey(im.currentSrc || im.src || im.getAttribute('data-src') || '');
        if (!k || seen.has(k)) return;
        seen.add(k);
        list.push(im);
      });
      if (list.length >= 2) {
        const myKey = urlKey(img.currentSrc || img.src);
        let index = list.indexOf(img);
        if (index < 0) index = Math.max(0, list.findIndex((im) => urlKey(im.currentSrc || im.src) === myKey));
        return { items: list.map(galItem), index };
      }
    }
    return null;
  }
  async function pinGallery(img) {
    try {
      const a = img.closest('a[href*="/pin/"]') || img.querySelector('a[href*="/pin/"]');
      const id = ((a && a.href) || location.pathname).match(/\/pin\/(\d+)/);
      if (!id) return null;
      const data = JSON.stringify({ options: { id: id[1], field_set_key: 'auth_web_main_pin', noCache: true }, context: {} });
      const r = await fetch('/resource/PinResource/get/?source_url=' + encodeURIComponent('/pin/' + id[1] + '/') + '&data=' + encodeURIComponent(data), { credentials: 'include', headers: { accept: 'application/json', 'x-requested-with': 'XMLHttpRequest', 'x-pinterest-pws-handler': 'www/pin/[id].js' } });
      const d = (await r.json()).resource_response.data;
      const items = [];
      const img_ = (o) => { const u = o && (o.orig || o.originals || o['736x'] || {}).url; if (u) items.push({ kind: 'image', url: u, alts: [(o['736x'] || {}).url, u.replace('/originals/', '/736x/')].filter((x) => x && x !== u), ext: extOf(u, 'jpg'), thumb: u }); };
      const vid = (vl) => { const all = Object.values(vl || {}).filter((x) => x && x.url && /\.mp4/.test(x.url)).sort((p, q) => (q.width || 0) - (p.width || 0)), b = all[0]; if (b) { items.push({ kind: 'file', url: b.url, alts: all.slice(1).map((x) => x.url), ext: 'mp4', thumb: b.thumbnail }); return; } const h = Object.values(vl || {}).find((x) => x && /m3u8/.test(x.url || '')); if (h) items.push({ kind: 'hls', url: h.url, ext: 'mp4', thumb: h.thumbnail }); };
      const slots = d.carousel_data && d.carousel_data.carousel_slots;
      // video bisa tersimpan di tingkat mana pun di data halaman pin, jadi ditelusuri semuanya
      const walk = (n) => { if (!n || typeof n !== 'object') return; if (n.video_list) return vid(n.video_list); for (const k in n) walk(n[k]); };
      const story = d.story_pin_data && d.story_pin_data.pages;
      (story || (slots && slots.length ? slots : [d])).forEach((pg) => {
        const before = items.length;
        walk(pg === d ? d.videos : pg);
        if (items.length > before) return; // halaman ini video: sampulnya tidak ikut diambil
        if (pg.blocks) pg.blocks.forEach((b) => { if (b.image) img_(b.image.images); });
        else img_(pg.images || (pg.image && pg.image.images));
      });
      if (!items.length) img_(d.images);
      for (const it of items) if (it.kind === 'hls') { const an = await send({ type: 'analyzeHls', url: it.url }); if (an.ok && an.variants[0]) { it.url = an.variants[0].url; it.audioUrl = an.variants[0].audioUrl; } }
      return items.length ? { items, index: 0, author: d.pinner && d.pinner.username } : null;
    } catch (e) { return null; }
  }
  const pixivCache = new Map();
  const pixivId = (el) => { const a = el.closest && el.closest('a[href*="/artworks/"]'); return ((a ? a.getAttribute('href') : location.pathname).match(/artworks\/(\d+)/) || [])[1]; };
  function pixivGallery(id) {
    if (!pixivCache.has(id)) pixivCache.set(id, (async () => {
      const get = async (u) => (await (await fetch(u, { credentials: 'include' })).json()).body;
      const info = await get('/ajax/illust/' + id);
      let items;
      if (info.illustType === 2) { const u = await get('/ajax/illust/' + id + '/ugoira_meta'); items = [{ kind: 'file', url: u.originalSrc, alts: [u.src], ext: 'zip', thumb: info.urls.small }]; }
      else items = (await get('/ajax/illust/' + id + '/pages')).map((p) => ({ kind: 'image', url: p.urls.original, alts: [p.urls.regular], ext: extOf(p.urls.original, 'jpg'), thumb: p.urls.small }));
      return { items, index: 0, author: info.userName };
    })().catch(() => { pixivCache.delete(id); return null; }));
    return pixivCache.get(id);
  }
  async function galleryFor(img) {
    if (IS_PIXIV && /pximg/.test(img.currentSrc || img.src || '')) { const id = pixivId(img); const g = id && (await pixivGallery(id)); if (g) return g; }
    if (IS_PIN) {
      const g = await pinGallery(img);
      if (g) return g;
      if (!isImg(img)) img = img.querySelector('img') || img;
    }
    if (IS_FB && isImg(img)) { const g = await fbLoad(img); if (g) return g; }
    if (IS_IG && img) {
      try {
        const ref = igRef(img);
        const info = ref && (await igInfo(ref));
        if (info && info.items.length) {
          const items = info.items.map((it) => {
            const thumb = it.images[0] && it.images[0].url;
            if (it.video) return { kind: 'file', url: it.video[0].url, alts: it.video.slice(1).map((x) => x.url), ext: 'mp4', thumb };
            const u = it.images[0] ? it.images[0].url : '';
            return { kind: 'image', url: u, alts: it.images.slice(1).map((x) => x.url), ext: extOf(u, 'jpg'), thumb: u };
          });
          const myKey = urlKey(img.currentSrc || img.src || img.poster || '');
          let index = info.items.findIndex((it) => (it.images || []).some((c) => urlKey(c.url) === myKey));
          if (index < 0) index = 0;
          return { items, index, author: info.author };
        }
      } catch (e) {}
    }
    return domGallery(img);
  }

  const pad = (i, total) => String(i + 1).padStart(Math.max(2, String(total).length), '0');
  function singleJob(gal, i, ctx) {
    const it = gal.items[i];
    const total = gal.items.length;
    const dir = dirFor();
    const base = fit(nameBase(ctx, ''), dir.length, 1);
    const name = total > 1 ? base + ' ' + pad(i, total) : base;
    const path = join(dir, name);
    if (it.kind === 'hls') return { kind: 'hls', url: it.url, audioUrl: it.audioUrl, base: path, label: name };
    if (it.kind === 'file') return { kind: 'file', url: it.url, alts: it.alts, base: path, ext: it.ext, label: name, process: true };
    return { kind: 'image', url: it.url, alts: it.alts, base: path, ext: it.ext, imageFormat: S.imageFormat, label: name };
  }
  function batchJob(gal, indices, ctx) {
    const dir0 = dirFor();
    const base = fit(nameBase(ctx, ''), dir0.length, 1);
    const total = gal.items.length;
    const dir = dir0;
    return {
      kind: 'batch', label: base + ' (' + indices.length + ' file)', imageFormat: S.imageFormat,
      items: indices.map((i) => ({ kind: gal.items[i].kind, url: gal.items[i].url, alts: gal.items[i].alts, ext: gal.items[i].ext, audioUrl: gal.items[i].audioUrl, base: join(dir, base + ' ' + pad(i, total)) }))
    };
  }

  function openGallery(gal, ctx) {
    const sel = new Set(gal.items.map((_, i) => i));
    modal.innerHTML = '';
    const back = document.createElement('div'); back.className = 'back';
    const panel = document.createElement('div'); panel.className = 'panel';
    const h = document.createElement('h3'); h.textContent = 'Pilih foto yang mau diunduh';
    const sub = document.createElement('div'); sub.className = 'sub'; sub.textContent = 'Nomor sesuai urutan di konten. Klik foto untuk memilih atau membatalkan.';
    const grid = document.createElement('div'); grid.className = 'grid';
    const go = document.createElement('button'); go.className = 'go';
    const upd = () => { go.textContent = 'Unduh ' + sel.size + ' file'; go.style.opacity = sel.size ? 1 : 0.4; };
    gal.items.forEach((it, i) => {
      const t = document.createElement('div'); t.className = 'tile sel';
      const im = document.createElement('img'); im.src = it.thumb || it.url; im.referrerPolicy = 'no-referrer'; im.loading = 'lazy';
      const num = document.createElement('span'); num.className = 'num'; num.textContent = String(i + 1);
      const ck = document.createElement('span'); ck.className = 'ck';
      t.append(im, num, ck);
      t.addEventListener('click', () => { if (sel.has(i)) { sel.delete(i); t.classList.remove('sel'); } else { sel.add(i); t.classList.add('sel'); } upd(); });
      grid.appendChild(t);
    });
    const foot = document.createElement('div'); foot.className = 'foot';
    const all = document.createElement('button'); all.textContent = 'Pilih semua';
    all.onclick = () => { gal.items.forEach((_, i) => sel.add(i)); grid.querySelectorAll('.tile').forEach((t) => t.classList.add('sel')); upd(); };
    const none = document.createElement('button'); none.textContent = 'Kosongkan';
    none.onclick = () => { sel.clear(); grid.querySelectorAll('.tile').forEach((t) => t.classList.remove('sel')); upd(); };
    const cancel = document.createElement('button'); cancel.textContent = 'Batal';
    const onKey = (e) => { if (e.key === 'Escape') closeIt(); };
    const closeIt = () => { modal.innerHTML = ''; document.removeEventListener('keydown', onKey, true); };
    document.addEventListener('keydown', onKey, true);
    cancel.onclick = closeIt;
    back.addEventListener('mousedown', (e) => { if (e.target === back) closeIt(); });
    go.onclick = () => { if (!sel.size) return; const idx = [...sel].sort((a, b) => a - b); closeIt(); doDownload(batchJob(gal, idx, ctx)); };
    foot.append(all, none, cancel, go);
    panel.append(h, sub, grid, foot);
    back.appendChild(panel);
    modal.appendChild(back);
    upd();
  }

  function pageGallery() {
    const seen = new Set();
    const imgs = [];
    document.querySelectorAll('img').forEach((im) => {
      if (!usable(im)) return;
      const k = urlKey(im.currentSrc || im.src || im.getAttribute('data-src') || '');
      if (!k || seen.has(k)) return;
      seen.add(k);
      imgs.push(im);
    });
    if (!imgs.length) return say('Tidak ada foto yang cukup besar di halaman ini.', 4, true);
    openGallery({ items: imgs.slice(0, 300).map(galItem), index: 0 }, { el: imgs[0] });
  }

  // ---------- Tombol foto (muncul saat kursor di atas foto) ----------
  let imgPill = null, imgTarget = null, imgGal = null, hideTimer = 0, lastMove = 0;

  function deepStack(x, y) {
    if (document.elementsFromPoint(x, y).some((e) => e.id === '__mipdf_host')) return [];
    let list = document.elementsFromPoint(x, y);
    for (let d = 0; d < 3; d++) {
      let changed = false;
      for (const el of list) {
        const sr = el.shadowRoot;
        if (sr && sr.elementsFromPoint) { const inner = sr.elementsFromPoint(x, y); if (inner.length && !list.includes(inner[0])) { list = inner.concat(list); changed = true; break; } }
      }
      if (!changed) break;
    }
    return list;
  }
  function pickFromStack(stack) {
    let checked = 0;
    for (const el of stack) {
      if (el === host) continue;
      // jangan tembus ke belakang dialog atau latar gelap
      const top = stack.find((x) => x !== host), dlg = top && top.closest && top.closest('[role="dialog"]');
      if (dlg && !dlg.contains(el)) break;
      if (!isImg(el) && el !== document.body && el !== document.documentElement) { const q = el.getBoundingClientRect(); if (q.width >= innerWidth * 0.95 && q.height >= innerHeight * 0.95 && !/transparent|, 0\)$/.test(getComputedStyle(el).backgroundColor)) break; }
      if (el.tagName === 'VIDEO' && vstate.has(el)) return { video: el };
      if (isImg(el)) { const r = el.getBoundingClientRect(); if (r.width >= S.minImage && r.height >= S.minImage) return { img: el }; }
      else if (el.nodeType === 1 && checked++ < 8) {
        const r = el.getBoundingClientRect();
        if (r.width >= S.minImage && r.height >= S.minImage && !(r.width >= innerWidth * 0.95 && r.height >= innerHeight * 0.9) && bgUrl(el)) return { img: el };
      }
    }
    return null;
  }

  function setBadge(n) { if (imgPill) imgPill.querySelector('.cnt').textContent = n > 1 ? (S.dlMode === 'one' ? '1' : String(n)) : ''; }
  function setMode(m) { S.dlMode = m; chrome.storage.sync.set({ dlMode: m }); setBadge(imgGal ? imgGal.items.length : 0); }
  function modeItems() {
    menuSection('Saat ikon ditekan');
    menuItem((S.dlMode !== 'one' ? '✓ ' : '') + 'Unduh semua isi konten', 'bawaan', () => setMode('all'));
    menuItem((S.dlMode === 'one' ? '✓ ' : '') + 'Unduh yang tampil saja', 'satuan', () => setMode('one'));
  }
  function refreshGallery(img) {
    const dom = domGallery(img);
    imgGal = dom;
    setBadge(dom ? dom.items.length : 0);
    const tp = thumbPost(img);
    if (tp) return void readPost(tp).then((g) => { if (imgTarget === img && imgPill) imgPill.querySelector('.cnt').textContent = g.items.length > 1 ? String(g.items.length) : ''; }).catch(() => {});
    if (IS_FB && isImg(img)) { const box = postBox(img), n = box && img.closest('a') ? fbCount(box) : 0; if (n > 1) { setBadge(n); fbLoad(img); } }
    if (((IS_IG || IS_PIXIV) && isImg(img)) || IS_PIN) currentGallery(img).then((g) => { if (g && imgTarget === img) { imgGal = g; setBadge(g.items.length > 1 ? g.items.length : 0); } });
  }
  function hideImg() {
    if (menuOwner === imgPill && !menu.hidden) return;
    if (imgPill) imgPill.style.display = 'none';
    imgTarget = null;
  }
  const galCache = new WeakMap();
  const pinCache = new Map();
  async function currentGallery(img) {
    if (IS_IG || IS_PIXIV) return galleryFor(img);
    if (IS_PIN) {
      const a = img.closest('a[href*="/pin/"]') || img.querySelector('a[href*="/pin/"]');
      const key = (a ? a.getAttribute('href') : location.pathname) + '|' + (isImg(img) ? urlKey(img.currentSrc || img.src) : '');
      if (!pinCache.has(key)) pinCache.set(key, galleryFor(img));
      const g = await pinCache.get(key);
      if (!g || !g.author) pinCache.delete(key);
      return g;
    }
    if (IS_FB) { const g = await galleryFor(img); if (g && g.total > g.items.length) say('Hanya ' + g.items.length + ' dari ' + g.total + ' foto yang terbaca.', 6, true); return g; }
    return imgGal && imgTarget === img ? imgGal : galleryFor(img);
  }

  async function imageMain(pill, el) {
    const img = el || imgTarget;
    if (!img) return;
    const tp = thumbPost(img);
    if (tp) {
      if (await postDownload(tp, true)) return;
      const v = tileVideo(img);
      // postingan foto jangan dialihkan ke pengunduh video
      if (v && !/\/photo\//.test(tp)) { say('Data postingan belum terbaca, hanya video yang tampil yang diunduh. Segarkan halaman (F5) lalu coba lagi.', 7, true); ensureV(v); return videoMain(pill, v); }
      return postDownload(tp);
    }
    const tv = isImg(img) && tileVideo(img);
    if (tv) { ensureV(tv); return videoMain(pill, tv); }
    if (pill) pill.classList.add('busy');
    try {
      const gal = await currentGallery(img);
      if (IS_PIN && !isImg(img) && img.querySelector('video') && !(gal && gal.items.some((x) => x.kind !== 'image'))) return lastResort(((img.closest('a[href*="/pin/"]') || img.querySelector('a[href*="/pin/"]')) || location).href);
      if (gal && gal.items.length) return doDownload(gal.items.length > 1 && S.dlMode !== 'one' ? batchJob(gal, gal.items.map((_, i) => i), { el: img, author: gal.author }) : singleJob(gal, gal.index || 0, { el: img, author: gal.author }));
      if (IS_PIN && !isImg(img) && img.querySelector('video')) return lastResort(((img.closest('a[href*="/pin/"]') || img.querySelector('a[href*="/pin/"]')) || location).href);
      const list = resolveImage(isImg(img) ? img : img.querySelector('img') || img);
      if (!list.length) {
        const bg = (getComputedStyle(img).backgroundImage.match(/url\(["']?(http[^"')]+)/) || [])[1];
        if (!bg) return say('Tidak ada gambar di bagian ini.', 3, true);
        list.push({ url: bg, alts: [] });
      }
      doDownload(singleJob({ items: [{ kind: 'image', url: list[0].url, alts: list[0].alts, ext: extOf(list[0].url, 'jpg') }], index: 0 }, 0, { el: img }));
    } finally { if (pill) pill.classList.remove('busy'); }
  }
  async function imageMore(pill) {
    const img = imgTarget;
    if (!img) return;
    const tvid = !thumbPost(img) && isImg(img) && tileVideo(img);
    if (tvid) { ensureV(tvid); return videoMore(pill, tvid); }
    if (IS_PIN) {
      const g = await currentGallery(img);
      if (g && g.items.length) {
        const ctx = { el: img, author: g.author }, n = g.items.length, it = g.items[0];
        openMenu(pill);
        menuSection('Pin ini');
        if (n > 1) {
          menuItem('Unduh semua', n + ' file', () => doDownload(batchJob(g, g.items.map((_, i) => i), ctx)));
          menuItem('Pilih sendiri', n + ' file', () => openGallery(g, ctx));
        } else {
          const video = it.kind !== 'image';
          menuItem(video ? 'Video' : 'Foto asli', video ? 'MP4' : it.ext.toUpperCase(), () => doDownload(singleJob(g, 0, ctx)));
          if (video && it.thumb) menuItem('Gambar sampul saja', 'JPG', () => doDownload(singleJob({ items: [{ kind: 'image', url: it.thumb, alts: [], ext: 'jpg' }], index: 0 }, 0, ctx)));
        }
        modeItems();
        return place(pill);
      }
      if (!isImg(img) && img.querySelector('video')) return lastResort(((img.closest('a[href*="/pin/"]') || img.querySelector('a[href*="/pin/"]')) || location).href);
    }
    const tp = thumbPost(img);
    if (tp) {
      openMenu(pill);
      menuSection('Postingan ini');
      menuItem('Unduh isinya', 'semua foto dan video', () => postDownload(tp));
      menuItem('Gambar sampul saja', 'thumbnail', () => { const l = resolveImage(img); if (l.length) doDownload(singleJob({ items: [{ kind: 'image', url: l[0].url, alts: l[0].alts, ext: extOf(l[0].url, 'jpg') }], index: 0 }, 0, { el: img })); });
      return place(pill);
    }
    openMenu(pill);
    menuNote('Memuat pilihan...');
    place(pill);
    const gal = await currentGallery(img);
    if (menuOwner !== pill) return;
    menu.innerHTML = '';
    const ctx = { el: img, author: gal && gal.author };
    const variants = resolveImage(isImg(img) ? img : img.querySelector('img') || img);
    if (gal && gal.items.length > 1) {
      const total = gal.items.length;
      menuSection('Foto di konten ini');
      menuItem('Foto ini', gal.index + 1 + ' dari ' + total, () => doDownload(singleJob(gal, gal.index, ctx)));
      menuItem('Semua foto', total + ' file', () => doDownload(batchJob(gal, gal.items.map((_, i) => i), ctx)));
      menuItem('Pilih foto...', '', () => openGallery(gal, ctx));
    }
    if (variants.length) {
      const big = await bestImage(variants[0].url);
      if (menuOwner !== pill) return;
      const o = variants[0], type = big ? big.type : extOf(o.url, 'jpg');
      menuSection(type === 'mp4' || type === 'webm' ? 'Video' : type === 'gif' ? 'GIF' : 'Foto');
      menuItem('Ukuran asli' + (big ? ' (' + big.w + 'x' + big.h + ')' : ''), type.toUpperCase(), () => {
        const g = gal && gal.items.length > 1 ? gal : { items: [{}], index: 0 };
        const items = g.items.slice();
        items[g.index] = { kind: 'image', url: o.url, alts: o.alts, ext: type };
        doDownload(singleJob({ items, index: g.index }, g.index, ctx));
      });
    }
    if (!menu.children.length) menuNote('Gambar tidak ditemukan.');
    modeItems();
    place(pill);
  }

  document.addEventListener('mousemove', (e) => {
    if (!S.showImage || isBlocked) { if (imgPill) imgPill.style.display = 'none'; return; }
    const now = Date.now();
    if (now - lastMove < 80) return;
    lastMove = now;
    let found = null;
    const stack = deepStack(e.clientX, e.clientY);
    if (stack[0] === host) found = imgTarget;
    else {
      let tile = IS_PIN && stack.map((x) => x !== host && x.closest && x.closest(PIN_TILE)).find(Boolean);
      if (IS_PIN && !tile) {
        for (let n = stack.find((x) => x !== host), i = 0; n && i < 7; n = n.parentElement, i++) {
          const w = n.getBoundingClientRect().width;
          if (w > 600) break;
          if (w >= 100 && n.querySelector('img[src*="pinimg"],video') && new Set([...n.querySelectorAll('a[href*="/pin/"]')].map((x) => x.getAttribute('href'))).size === 1) { tile = n; break; }
        }
      }
      const link = (IS_IG || IS_TT) && stack.map((x) => x !== host && x.closest && x.closest('a[href]')).find((a) => a && thumbPost(a) && a.querySelector('img,video') && a.getBoundingClientRect().width >= 100);
      if (link) found = link;
      else if (tile && tile.querySelector('a[href*="/pin/"]')) found = tile;
      else { const p = pickFromStack(stack); found = p && p.img ? p.img : null; }
    }
    if (found && floatDock && found.getBoundingClientRect().height > innerHeight * 0.5) found = null;
    prefetch(found && isImg(found) ? thumbPost(found) : '');
    if (found && hasDock(found)) found = null;
    if (found && isImg(found) && !thumbPost(found)) { const v = tileVideo(found); if (v && v.getBoundingClientRect().width >= 200 && v.getBoundingClientRect().height >= 120) found = null; }
    if (found) {
      const top = stack.find((x) => x !== host), dlg = top && top.closest && top.closest('[role="dialog"]');
      if (dlg && !dlg.contains(found)) found = null;
      else if (IS_IG && isImg(found) && found.getBoundingClientRect().width < 260 && found.closest('article,[role="dialog"]')) found = null;
    }
    if (found) {
      clearTimeout(hideTimer); hideTimer = 0;
      if (!imgPill) imgPill = makePill(() => imageMain(imgPill), () => imageMore(imgPill));
      if (found !== imgTarget || imgPill.style.display === 'none') {
        imgTarget = found;
        imgPill.style.display = 'flex';
        refreshGallery(found);
        const r = found.getBoundingClientRect();
        placePill(imgPill, Math.max(r.left, 0), Math.max(r.top, 0), Math.min(r.right, innerWidth), Math.min(r.bottom, innerHeight));
      }
    } else if (imgPill && imgPill.style.display !== 'none' && !hideTimer) {
      const q = imgTarget && imgTarget.isConnected && imgTarget.getBoundingClientRect();
      if (q && e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom && !hasDock(imgTarget)) return;
      hideTimer = setTimeout(() => { hideTimer = 0; hideImg(); }, 350);
    }
  }, { passive: true });
  window.addEventListener('scroll', () => { if (imgPill && menu.hidden) imgPill.style.display = 'none'; }, { passive: true, capture: true });

  // ---------- Tambahan 1.3 ----------
  function postLink(el) { const a = el.closest && el.closest('a[href]'); const h = a ? a.getAttribute('href') : ''; return /\/(p|reel|video|photo|status|pin)\//.test(h) ? h.split('?')[0] : ''; }
  function covered(v, x, y) {
    const top = document.elementsFromPoint(x, y).find((e) => e !== host);
    if (!top || top === v) return false;
    let box = v; for (let i = 0; i < 5 && box.parentElement; i++) box = box.parentElement;
    return !box.contains(top);
  }
  const unesc = (s) => { try { return JSON.parse('"' + s + '"'); } catch (e) { return ''; } };
  const page = async (u) => (await fetch(u, { credentials: 'include', headers: { accept: 'text/html' } })).text();
  const postBox = (el) => el.closest('article, [role="article"], [aria-posinset], [role="dialog"]');
  const fbUrls = new Map();
  function fbUrl(url) {
    if (!fbUrls.has(url)) fbUrls.set(url, (async () => {
      const res = await fetch(url, { credentials: 'include', headers: { accept: 'text/html' } });
      const rd = res.body.getReader(), dec = new TextDecoder();
      let t = '', m = null;
      for (;;) {
        const { done, value } = await rd.read();
        if (value) t += dec.decode(value, { stream: true });
        m = t.match(/"(?:browser_native_hd_url|playable_url_quality_hd)":"([^"]+)"/);
        if (m || done) break;
      }
      rd.cancel().catch(() => {});
      m = m || t.match(/"(?:browser_native_sd_url|playable_url)":"([^"]+)"/);
      if (!m) fbUrls.delete(url);
      setTimeout(() => fbUrls.delete(url), 600000);
      return m ? unesc(m[1]) : '';
    })().catch(() => { fbUrls.delete(url); return ''; }));
    return fbUrls.get(url);
  }
  // semua ukuran yang disediakan Facebook untuk satu video
  // alamat video di dalam data halaman; dicari dulu di dekat nomor videonya supaya tidak tertukar
  function pickVideo(html, url) {
    const id = (String(url).match(/\d{8,}/) || [])[0], at = id ? html.indexOf('"' + id + '"') : -1;
    for (const t of at > 0 ? [html.slice(at), html] : [html]) {
      const one = (re) => { const m = t.match(re); return m ? unesc(m[1]) : ''; };
      const hd = one(/"(?:browser_native_hd_url|playable_url_quality_hd|hd_src)":"(http[^"]+)"/) || one(/"progressive_url":"(http[^"]+)"[^{}]*?(?:\{[^{}]*)?"quality":"HD"/);
      const sd = one(/"(?:browser_native_sd_url|playable_url|sd_src)":"(http[^"]+)"/) || one(/"progressive_url":"(http[^"]+)"/);
      const other = one(/"video_versions":\[\{[^\]]*?"url":"(http[^"]+)"/) || one(/"playAddr":"(http[^"]+)"/);
      const list = [['HD', hd || other], ['SD', sd]].filter((x, i) => x[1] && !(i && x[1] === hd)).map(([label, u]) => ({ kind: 'file', url: u, label, height: 0, size: 0, ext: 'mp4', unsure: 0, direct: true }));
      if (list.length) return list;
    }
    return [];
  }
  async function fbSizes(url) { return pickVideo(await page(url), url); }
  function authorOf(html, url) {
    const id = (String(url).match(/\d{8,}/) || [])[0], at = id ? html.indexOf('"' + id + '"') : -1;
    if (IS_PIN) { const m = html.match(/"(?:native_creator|origin_pinner|pinner|closeup_attribution)":\{[^{}]{0,600}?"(?:username|full_name)":"((?:[^"\\]|\\.)+)"/); if (m) return unesc(m[1]); }
    for (const t of at > 0 ? [html.slice(at), html] : [html]) {
      const m = t.match(/"(?:video_owner|owner_as_page|owner)":\{[^{}]{0,400}?"name":"((?:[^"\\]|\\.)+)"/);
      if (m) return unesc(m[1]);
    }
    const d = new DOMParser().parseFromString(html.slice(0, 200000), 'text/html');
    const meta = d.querySelector('meta[name="author"],meta[property="article:author"],meta[name="twitter:creator"]');
    if (meta && meta.content && !/^https?:/.test(meta.content)) return meta.content;
    const og = d.querySelector('meta[property="og:title"]'), head = IS_FB && og ? og.content.split(/\s+[|\-]\s+/).pop() : '';
    return /^facebook$/i.test(head) ? '' : head;
  }
  // wadah kosong: penamaan tidak boleh mengambil nama dari postingan lain di halaman ini
  const linkedCtx = (author, id, caption) => ({ el: document.createElement('div'), author, id, caption, title: clean(caption || '').slice(0, 80) });
  const fbPageOf = (v) => {
    if (/\/(reel|videos)\/\d+/.test(location.href)) return location.href;
    const a = (postBox(v) || v.parentElement).querySelector('a[href*="/videos/"],a[href*="/reel/"],a[href*="watch/?v="]');
    return a ? a.href : /\/(videos|reel|watch)/.test(location.href) ? location.href : '';
  };
  async function fbVideo(v) {
    try {
      let url = /\/(reel|videos)\/\d+/.test(location.href) ? location.href : '';
      if (!url) { const a = (postBox(v) || v.parentElement).querySelector('a[href*="/videos/"],a[href*="/reel/"],a[href*="watch/?v="]'); url = a ? a.href : /\/(videos|reel|watch)/.test(location.href) ? location.href : ''; }
      return url ? await fbUrl(url) : '';
    } catch (e) { return ''; }
  }
  const fbId = (h) => (h.match(/fbid=(\d+)/) || h.match(/\/photos\/[^/]+\/(\d+)/) || [])[1];
  const fbLinks = (box) => [...new Map([...box.querySelectorAll('a[href*="fbid="],a[href*="/photos/"]')].filter((a) => a.querySelector('img') && fbId(a.href)).map((a) => [fbId(a.href), a])).values()];
  const fbCount = (box) => { const l = fbLinks(box); if (!l.length) return 0; const n = (Number((l[l.length - 1].parentElement.textContent.match(/\+\s?(\d{1,3})(?!\d)/) || [])[1]) || 0); return n ? l.length - 1 + n : l.length; };
  const fbCache = new Map();
  function fbLoad(img) {
    const box = postBox(img), l = box && fbLinks(box);
    if (!l || !l.length) return fbGallery(img);
    const key = fbId(l[0].href) + '/' + fbCount(box);
    if (!fbCache.has(key)) fbCache.set(key, fbGallery(img).then((g) => { if (!g || g.items.length < g.total) fbCache.delete(key); return g; }));
    return fbCache.get(key);
  }
  const fbPhotos = new Map();
  function fbPhoto(id, set) {
    if (!fbPhotos.has(id)) fbPhotos.set(id, (async () => {
      const res = await fetch(location.origin + '/photo.php?fbid=' + id + (set ? '&set=' + set : ''), { credentials: 'include', headers: { accept: 'text/html' } });
      const rd = res.body.getReader(), dec = new TextDecoder();
      let t = '', uri = '', next = '';
      for (;;) {
        const { done, value } = await rd.read();
        if (value) t += dec.decode(value, { stream: true });
        const m = t.match(/"currMedia":\{.{0,1500}?"image":\{"uri":"([^"]+)"/);
        const n = t.match(/"nextMediaAfterNodeId":\{[^{}]*?"id":"(\d+)"/) || t.match(/"nextMedia":\{"edges":\[\{"node":\{[^{}]*?"id":"(\d+)"/);
        if (m) uri = m[1];
        if (n) next = n[1];
        if (done || (uri && next)) break;
      }
      rd.cancel().catch(() => {});
      if (!uri) uri = (t.match(/"image":\{"uri":"([^"]+)"/) || [])[1];
      if (!uri) throw new Error('x');
      return { url: unesc(uri), next };
    })().catch(() => { fbPhotos.delete(id); return null; }));
    return fbPhotos.get(id);
  }
  async function fbGallery(img) {
    try {
      const a = img.closest('a[href*="fbid="],a[href*="/photos/"]');
      const box = a && postBox(img);
      if (!box) return null;
      const links = fbLinks(box);
      if (!links.length) return null;
      const total = Math.min(fbCount(box), 100);
      const set = (links[0].href.match(/[?&]set=([^&]+)/) || [])[1];
      const ids = links.map((l) => fbId(l.href)).slice(0, total);
      const got = await Promise.all(ids.map((id) => fbPhoto(id, set)));
      const seenId = new Set(ids), items = [];
      const add = (p) => { if (p) items.push({ kind: 'image', url: p.url, alts: [], ext: extOf(p.url, 'jpg'), thumb: p.url }); };
      got.forEach(add);
      for (let id = got[got.length - 1] && got[got.length - 1].next; id && !seenId.has(id) && seenId.size < total;) {
        seenId.add(id);
        const p = await fbPhoto(id, set);
        add(p);
        id = p && p.next;
      }
      return items.length ? { items, index: Math.max(0, ids.indexOf(fbId(a.href))), total } : null;
    } catch (e) { return null; }
  }

  // tombol menempel di baris aksi postingan
  const DOCK = /instagram/.test(HOST) ? 'svg[aria-label="Save"],svg[aria-label="Simpan"],svg[aria-label="Remove"],svg[aria-label="Hapus"]'
    : /tiktok/.test(HOST) ? '[data-e2e="undefined-icon"],[data-e2e="favorite-icon"],[data-e2e="share-icon"]'
    : IS_X ? 'article [role="group"]:has([data-testid="like"],[data-testid="unlike"])'
    : IS_FB ? '[data-ad-rendering-role="share_button"],[aria-label^="Send this"],[aria-label^="Kirim ini"],[aria-label="Share"],[aria-label="Bagikan"]' : '';
  const docks = new WeakMap(); // wadah postingan -> tombol
  const dockBoxes = new Map();
  let floatDock = null;
  function hasDock(el) {
    if (feedDocks.size) { const q = el.getBoundingClientRect(), y = q.top + q.height / 2; for (const post of feedDocks.keys()) { const t = post.getBoundingClientRect(); if (q.left >= t.left - 2 && q.right <= t.right + 2 && y >= t.top && y <= t.bottom) return true; } }
    if (IS_PIN && el.tagName === 'VIDEO') { const t = el.closest(PIN_TILE); if (t && t.getBoundingClientRect().width < 350) return true; }
    if (tileBtn && tileA) { const t = tileA.getBoundingClientRect(), q = el.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2; if (x >= t.left && x <= t.right && y >= t.top && y <= t.bottom) return true; }
    if ((IS_IG || IS_TT || IS_X) && el.getBoundingClientRect().height >= 250 && (!readyAt || Date.now() - Math.max(readyAt, navAt) < 2500)) return true;
    if (shareMedia && shareMedia.isConnected && (pinDock || document.querySelector('.mi-dock')) && (el === shareMedia || el.contains(shareMedia) && el.getBoundingClientRect().width >= 300)) return true;
    if ((floatDock || storyDock) && el.tagName === 'VIDEO') return true;
    if (IS_PIN && shareMedia && shareMedia.isConnected && document.querySelector('.mi-dock')) {
      const a = el.getBoundingClientRect(), b = shareMedia.getBoundingClientRect();
      const ov = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      if (ov > b.width * b.height * 0.5) return true;
    }
    if (IS_TT && ((floatDock && floatDock.style.visibility !== 'hidden') || storyDock) && el.getBoundingClientRect().height >= 250) return true;
    for (const [box, b] of dockBoxes) { if (!b.isConnected) dockBoxes.delete(box); else if (box.contains(el)) return true; }
    return false;
  }
  function visArea(e) { const r = e.getBoundingClientRect(); return Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); }
  function bestMedia(root) {
    const c = [...root.querySelectorAll('video, img')].filter((e) => { const r = e.getBoundingClientRect(); return r.width >= 200 && r.height >= 150 && visArea(e) > 0; });
    if (!c.length) return null;
    const top = Math.max(...c.map(visArea));
    return c.filter((e) => e.tagName === 'VIDEO' && visArea(e) >= top * 0.3).sort((a, b) => visArea(b) - visArea(a))[0] || c.sort((a, b) => visArea(b) - visArea(a))[0];
  }
  function mediaNear(btn) {
    for (let n = btn.parentElement, i = 0; n && n !== document.body && i < 14; n = n.parentElement, i++) {
      const el = bestMedia(n);
      if (el) return { box: n, el };
      if (n.matches(IS_IG ? '[role="dialog"],main' : 'article,[aria-posinset]')) return null;
    }
    return null;
  }
  function ensureV(el) { if (!vstate.has(el)) vstate.set(el, { pill: null, key: vkey(el), token: 0, running: 0, status: 'checking', res: null, tries: 0, next: 0, visible: false, err: '' }); return vstate.get(el); }
  function makeDock(getMedia, color) {
    const b = document.createElement('span');
    b.className = 'mi-dock';
    b.style.cssText = 'display:inline-flex;align-items:center;flex:none;pointer-events:auto!important;color:' + (color || 'inherit');
    const mk = (html, tip, w) => { const x = document.createElement('button'); x.type = 'button'; x.title = tip; x.innerHTML = html; x.style.cssText = 'all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;height:36px;width:' + w + 'px;color:inherit;pointer-events:auto!important'; return x; };
    const dl = mk(ICON_DL + '<span class="mi-lab" style="font:600 11px sans-serif;margin-left:1px"></span>', 'Unduh', 36), more = mk(ICON_CH, 'Pilihan unduhan', 18);
    more.style.marginRight = '6px';
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    dl.addEventListener('click', (e) => {
      stop(e);
      if (!e.isTrusted) return; // klik buatan skrip situs ditolak
      const m = getMedia(); if (!m) return;
      if (m.run) return m.run();
      if (m.el.tagName !== 'VIDEO') return imageMain(null, m.el);
      ensureV(m.el); videoMain(null, m.el);
    });
    more.addEventListener('click', async (e) => {
      stop(e);
      if (!e.isTrusted) return;
      if (!menu.hidden && menuOwner === more) return closeMenu();
      const m = getMedia(); if (!m) return;
      if (m.menu) return m.menu(more);
      if (m.el.tagName !== 'VIDEO') { imgTarget = m.el; return imageMore(more); }
      const st = ensureV(m.el);
      if (st.status === 'checking') await settle(m.el, st);
      videoMore(more, m.el);
    });
    ['mousedown', 'pointerdown', 'mouseup', 'pointerup', 'mouseover', 'mouseout', 'pointerover', 'pointerout'].forEach((t) => b.addEventListener(t, (e) => e.stopPropagation()));
    b.append(dl, more);
    b._get = getMedia;
    return b;
  }
  // X: cari baris aksi lewat posisinya (di bawah media), lalu taruh di ujung kanan setelah bagikan
  function dockX() {
    for (const m of document.querySelectorAll('video, img[src*="pbs.twimg.com/media"], img[src*="video_thumb"]')) {
      const mr = m.getBoundingClientRect();
      if (mr.width < 200 || mr.height < 120 || hasDock(m)) continue;
      for (let n = m.parentElement, i = 0; n && n !== document.body && i < 16; n = n.parentElement, i++) {
        const row = [...n.querySelectorAll('button,[role="button"],a[role="link"]')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height < 60 && r.width < 140 && r.top >= mr.bottom - 4 && r.top < mr.bottom + 110; });
        if (row.length < 3) continue;
        row.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        let bar = row[0].parentElement;
        while (bar && !bar.contains(row[row.length - 1])) bar = bar.parentElement;
        if (!bar || bar.querySelector('.mi-dock')) break;
        const d = makeDock(() => { const el = bestMedia(n) || m; return { el }; });
        d.style.cssText += ';align-self:center;margin:-8px -6px -8px 4px';
        const xg = isImg(m) && xGallery(m);
        if (xg) d.dataset.n = xg.items.length;
        if (getComputedStyle(bar).display !== 'flex') { bar.style.display = 'flex'; bar.style.justifyContent = 'space-between'; }
        bar.appendChild(d);
        dockBoxes.set(n, d);
        break;
      }
    }
  }
  // Melayang di lapisan sendiri: TikTok (di atas tombol naik) dan reels IG/FB (di atas tombol suka)
  const TT_UP = '[data-e2e="arrow-up"],[data-e2e="arrow-left"],button[aria-label*="revious" i],button[aria-label*="ebelumnya" i]';
  const TT_DOWN = '[data-e2e="arrow-down"],[data-e2e="arrow-right"],button[aria-label*="next video" i],button[aria-label*="erikutnya" i]';
  const seen = (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  const rectOf = (e) => e.getBoundingClientRect();
  const fits = (e) => { const r = rectOf(e); return seen(r) && r.top >= 104 && r.bottom <= innerHeight; };
  const nearest = (list) => list.sort((a, b) => Math.abs(rectOf(a).top - innerHeight / 2) - Math.abs(rectOf(b).top - innerHeight / 2))[0];
  function reelAnchor() {
    if (IS_FB && !/\/stories\//.test(location.pathname)) {
      const vid = [...document.querySelectorAll('video')].filter((e) => { const r = rectOf(e); return seen(r) && r.height > 400 && r.height > r.width; }).sort((a, b) => visArea(b) - visArea(a))[0] || (/\/reel/.test(location.pathname) && [...document.querySelectorAll('video')].filter((e) => visArea(e) > 0).sort((a, b) => visArea(b) - visArea(a))[0]);
      if (vid) {
        const v = rectOf(vid);
        const btns = [...document.querySelectorAll('[role="button"],[aria-label]')].filter((e) => { const r = rectOf(e); return fits(e) && r.width >= 16 && r.width < 100 && r.height >= 16 && r.height < 100 && r.left > v.left + v.width * 0.6 && r.left < v.right + 160 && r.top > v.top + v.height * 0.2; }).sort((a, b) => rectOf(a).top - rectOf(b).top);
        const mid = (r) => r.left + r.width / 2;
        for (const e of btns) {
          const r = rectOf(e); let last = r.top, n = 1;
          for (const o of btns) { const q = rectOf(o); if (q.top - last >= 30 && q.top - last < 140 && Math.abs(mid(q) - mid(r)) < 14) { last = q.top; n++; } }
          if (n >= 3) return e;
        }
        if (/\/reel/.test(location.pathname)) return { isConnected: true, getBoundingClientRect: () => { const q = rectOf(vid), top = q.top + q.height * 0.5; return { left: q.right + 14, right: q.right + 62, width: 48, height: 36, top, bottom: top + 36 }; } };
      }
    }
    const all = [...document.querySelectorAll('[aria-label]')];
    const pick = (re) => all.filter((e) => re.test(e.getAttribute('aria-label'))).map((e) => e.closest('button,[role="button"]') || e).filter(fits);
    const likes = pick(/^(like|unlike|suka|batal suka|hapus suka|batalkan suka)$/i).filter((e) => rectOf(e).height >= 22 || [...e.querySelectorAll('svg')].some((x) => rectOf(x).height >= 20)), under = pick(/^(comment|komentar|komentari|beri komentar|leave a comment|share|bagikan|send this.*|kirim ini.*)$/i);
    const col = likes.filter((l) => under.some((c) => { const p = rectOf(l), q = rectOf(c); return q.top > p.top + 30 && q.top < p.top + 200 && Math.abs(q.left + q.width / 2 - p.left - p.width / 2) < 16; }));
    if (col.length || !IS_FB || !/\/reel/.test(location.pathname)) return nearest(col);
    const v = [...document.querySelectorAll('video')].map(rectOf).filter((r) => seen(r) && r.height > 150 && r.width > 200).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!v) return;
    const btns = [...document.querySelectorAll('[role="button"]')].filter((e) => { const r = rectOf(e); return fits(e) && r.width < 100 && r.height < 100 && r.left > v.left + v.width * 0.7 && r.left < v.right + 140 && r.top > v.top + v.height * 0.25; }).sort((a, b) => rectOf(a).top - rectOf(b).top);
    // tidak ada kolom tombol yang cocok: taruh ikon di samping kanan bawah video
    const beside = { isConnected: true, getBoundingClientRect: () => { const left = Math.min(v.right + 14, innerWidth - 70), top = Math.max(110, v.top + v.height * 0.5); return { left, right: left + 48, width: 48, height: 36, top, bottom: top + 36 }; } };
    return btns.find((e) => { const r = rectOf(e); return btns.filter((o) => { const q = rectOf(o); return q.top >= r.top && Math.abs(q.left + q.width / 2 - r.left - r.width / 2) < 10; }).length >= 3; }) || beside;
  }
  // warna ikon dibaca dari latar halaman di titik itu
  // warna ikon dari latar di belakang elemen; berlaku juga untuk postingan yang belum terlihat di layar
  function colorOf(el) {
    for (let n = el; n; n = n.parentElement || (n.getRootNode && n.getRootNode().host)) {
      const m = n.nodeType === 1 && getComputedStyle(n).backgroundColor.match(/[\d.]+/g);
      if (m && (m.length < 4 || +m[3] > 0.5)) return 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2] < 128 ? '#e4e6eb' : '#4b4f56';
    }
    return matchMedia('(prefers-color-scheme: dark)').matches ? '#e4e6eb' : '#4b4f56';
  }
  function themeColor(x, y) {
    for (const e of document.elementsFromPoint(x, y)) {
      if (e === host) continue;
      if (e.tagName === 'VIDEO' || e.tagName === 'IMG') return '#e4e6eb';
      const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g);
      if (m && (m.length < 4 || +m[3] > 0.5)) return 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2] < 128 ? '#e4e6eb' : '#4b4f56';
    }
    return colorOf(document.body);
  }
  let floatRef = null, floatLift = 44, floatFollow = 0;
  function followFloat() {
    floatFollow = 0;
    if (!floatDock || !floatRef) return;
    const r = rectOf(floatRef), top = r.top - floatLift;
    const ok = floatRef.isConnected && seen(r) && top >= 56 && r.bottom <= innerHeight;
    floatDock.style.visibility = ok ? 'visible' : 'hidden';
    if (ok) { floatDock.style.left = r.left + r.width / 2 - 30 + 'px'; floatDock.style.top = top + 'px'; }
    floatFollow = requestAnimationFrame(followFloat);
  }
  // tombol like dan simpan sejajar mendatar = postingan biasa (reels menyusunnya ke bawah)
  function igRow() {
    const mid = (e) => { const r = rectOf(e); return r.width && r.bottom > 0 && r.top < innerHeight ? r : null; };
    const likes = [...document.querySelectorAll('svg[aria-label="Like"],svg[aria-label="Unlike"],svg[aria-label="Suka"],svg[aria-label="Batal suka"]')].map(mid).filter((r) => r && r.width >= 20);
    return [...document.querySelectorAll(DOCK)].map(mid).some((s) => s && likes.some((l) => Math.abs(l.top - s.top) < 30 && l.left < s.left - 40));
  }
  function float(ref, lift) {
    if (!ref) { if (floatDock) { floatDock.remove(); floatDock = null; floatRef = null; } return; }
    if (!floatDock) {
      floatDock = makeDock(() => { const v = [...document.querySelectorAll('video')].filter((e) => rectOf(e).width >= 200 && visArea(e) > 0).sort((a, b) => visArea(b) - visArea(a))[0]; const el = v || bestMedia(document.body); return el && { el }; }, '#e4e6eb');
      floatDock.style.cssText += ';position:fixed';
      layer.appendChild(floatDock);
    }
    floatRef = ref; floatLift = lift;
    const r = rectOf(ref);
    floatDock.style.color = themeColor(r.left + r.width / 2, Math.max(1, r.top - lift + 18));
    cancelAnimationFrame(floatFollow); followFloat();
  }
  let scrollT = 0;
  window.addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(() => dock(), 120); }, { passive: true, capture: true });
  async function igStory() {
    const get = async (u) => {
      const r = await fetch(u, { credentials: 'include', headers: { 'x-ig-app-id': '936619743392459', 'x-asbd-id': '129477', 'x-requested-with': 'XMLHttpRequest' } });
      if (!r.ok) throw new Error('x');
      return r.json();
    };
    const first = async (...tries) => { for (const t of tries) { try { const v = await t(); if (v && (!Array.isArray(v) || v.length)) return v; } catch (e) {} } return null; };
    const p = location.pathname.split('/').filter(Boolean), high = p[1] === 'highlights';
    const pk = !high && /^\d+$/.test(p[2] || '') ? p[2] : '';
    const one = () => get('/api/v1/media/' + pk + '/info/').then((j) => j.items);
    const uid = high ? '' : await first(
      () => get('/api/v1/users/web_profile_info/?username=' + encodeURIComponent(p[1])).then((j) => j.data.user.id),
      () => get('/web/search/topsearch/?query=' + encodeURIComponent(p[1])).then((j) => (j.users.find((u) => u.user.username === p[1]) || {}).user.pk),
      () => pk && one().then((i) => i[0].user.pk));
    const reel = high ? 'highlight:' + p[2] : uid;
    const raw = await first(
      () => reel && get('/api/v1/feed/reels_media/?reel_ids=' + encodeURIComponent(reel)).then((j) => ((j.reels && j.reels[reel]) || j.reels_media[0]).items),
      () => uid && get('/api/v1/feed/user/' + uid + '/story/').then((j) => j.reel.items),
      () => pk && one());
    if (!raw) throw new Error('x');
    const items = raw.map((x) => {
      const img = ((x.image_versions2 || {}).candidates || [{}])[0].url;
      return x.video_versions ? { kind: 'file', url: x.video_versions[0].url, alts: x.video_versions.slice(1).map((y) => y.url), ext: 'mp4', thumb: img } : { kind: 'image', url: img, alts: [], ext: 'jpg', thumb: img };
    });
    const v = [...document.querySelectorAll('video')].find((e) => visArea(e) > 0 && rectOf(e).height > 300);
    const keys = [...document.querySelectorAll('img')].filter((e) => rectOf(e).height > 300).map((e) => urlKey(e.currentSrc || e.src));
    let i = raw.findIndex((x) => String(x.pk) === p[2]);
    if (i < 0 && v) i = raw.findIndex((x) => x.video_duration && Math.abs(x.video_duration - v.duration) < 0.5);
    if (i < 0) i = raw.findIndex((x) => ((x.image_versions2 || {}).candidates || []).some((c) => keys.includes(urlKey(c.url))));
    return { gal: { items, index: Math.max(0, i) }, ctx: { el: document.body, author: high ? '' : p[1] } };
  }
  // cadangan terakhir: simpan yang sedang tampil di layar
  async function saveShown(el, author) {
    if (el && el.tagName === 'IMG') return doDownload(singleJob({ items: [{ kind: 'image', url: el.currentSrc || el.src, alts: [], ext: extOf(el.currentSrc || el.src, 'jpg') }], index: 0 }, 0, { el, author }));
    const src = el && (el.currentSrc || el.src);
    if (src && /^https?:/.test(src)) return doDownload(videoJob({ kind: 'file', url: src, ext: 'mp4', height: 0, direct: true }, { el, author }, el));
    return lastResort(location.href);
  }
  const storyRun = async (all) => {
    try {
      const { gal, ctx } = await igStory();
      await doDownload(all ? batchJob(gal, gal.items.map((_, i) => i), ctx) : singleJob(gal, gal.index, ctx));
    } catch (e) {
      if (all) say('Daftar story tidak terbaca, yang sedang tampil saja yang diunduh.', 5);
      await saveShown(storyDock && storyDock._el, location.pathname.split('/')[2]);
    }
  };
  let storyDock = null;
  function dockStory() {
    const on = /^\/stories\//.test(location.pathname) || (IS_TT && !floatDock && !!document.querySelector('[data-e2e*="story-player" i],[class*="StoryPlayer"],[class*="StoryContainer"]'));
    const el = on && [...document.querySelectorAll('video, img')].filter((e) => { const r = rectOf(e); return r.width >= 200 && r.height >= 300 && visArea(e) > 0; }).sort((a, b) => (b.tagName === 'VIDEO') - (a.tagName === 'VIDEO') || visArea(b) - visArea(a))[0];
    if (!el) { if (storyDock) { storyDock.remove(); storyDock = null; } return false; }
    if (!storyDock) {
      storyDock = makeDock(() => (IS_IG ? { run: () => storyRun(false), menu: (m) => { openMenu(m); menuSection('Story'); menuItem('Yang ini saja', '', () => storyRun(false)); menuItem('Semua story akun ini', '', () => storyRun(true)); place(m); } } : { el: storyDock._el }), '#fff');
      storyDock.style.cssText += ';position:fixed;background:rgba(0,0,0,.55);border-radius:999px';
      layer.appendChild(storyDock);
    }
    storyDock._el = el;
    const who = location.pathname.split('/')[2] || '';
    if (IS_IG && storyDock._who !== who) {
      const d = storyDock;
      d._who = who; d.querySelector('.mi-lab').textContent = '';
      igStory().then((x) => { if (d._who === who) d.querySelector('.mi-lab').textContent = x.gal.items.length > 1 ? x.gal.items.length : ''; }).catch(() => {});
    }
    const r = rectOf(el);
    const reply = [...document.querySelectorAll('textarea,[contenteditable="true"],[placeholder],[aria-placeholder],[role="button"] span, span')].find((e) => {
      const t = e.getAttribute('placeholder') || e.getAttribute('aria-placeholder') || e.getAttribute('aria-label') || (e.children.length ? '' : e.textContent) || '';
      const q = rectOf(e);
      return /^(reply|balas|send message|kirim pesan)/i.test(t.trim()) && seen(q) && q.top > innerHeight * 0.55 && q.left < r.right && q.right > r.left;
    });
    const q = reply && rectOf(reply);
    storyDock.style.left = (r.right - 72) + 'px';
    storyDock.style.top = (q ? q.top - 56 : r.bottom - 110) + 'px';
    return true;
  }

  // Pixiv dan halaman pin Pinterest: ikon di samping tombol bagikan
  const runGallery = async (el) => {
    const g = await currentGallery(el);
    if (!g || !g.items.length) return el.tagName === 'VIDEO' ? (ensureV(el), videoMain(null, el)) : imageMain(null, el);
    const ctx = { el, author: g.author };
    return doDownload(g.items.length > 1 && S.dlMode !== 'one' ? batchJob(g, g.items.map((_, i) => i), ctx) : singleJob(g, g.index || 0, ctx));
  };
  let shareMedia = null, pinDock = null, pinRef = null, pinFrame = 0;
  function pinTarget(img) {
    const m = rectOf(img);
    const row = [...document.querySelectorAll('button,[role="button"]')].filter((e) => { const r = rectOf(e); return seen(r) && r.width < 90 && r.height < 70 && r.left > m.right - 10 && r.top >= m.top - 30 && r.top < m.top + 100; }).sort((a, b) => rectOf(a).left - rectOf(b).left);
    const name = (e) => (e.getAttribute('aria-label') || '') + ' ' + ((e.closest('[data-test-id]') || e).getAttribute('data-test-id') || '');
    let end = row.find((e) => /share|bagikan/i.test(name(e))) || null;
    const more = row.find((e) => /more|lainnya|opsi|option|overflow/i.test(name(e)));
    if (more && (!end || rectOf(more).left > rectOf(end).left)) end = more;
    if (!end && row.length) { end = row[0]; for (const e of row.slice(1)) { if (rectOf(e).left - rectOf(end).right < 70) end = e; else break; } }
    return end;
  }
  function followPin() {
    pinFrame = 0;
    if (!pinDock || !pinRef) return;
    const r = rectOf(pinRef);
    pinDock.style.visibility = pinRef.isConnected && seen(r) ? 'visible' : 'hidden';
    pinDock.style.left = r.right + 8 + 'px';
    pinDock.style.top = r.top + r.height / 2 - 18 + 'px';
    pinFrame = requestAnimationFrame(followPin);
  }
  function dropPin() { if (pinDock) { pinDock.remove(); pinDock = null; pinRef = null; shareMedia = null; } }
  function dockPin(el) {
    const end = pinTarget(el);
    if (!end) return dropPin();
    if (!pinDock) {
      pinDock = makeDock(() => shareMedia && { el: shareMedia, run: () => runGallery(shareMedia) }, '#111');
      pinDock.style.cssText += ';position:fixed';
      layer.appendChild(pinDock);
    }
    shareMedia = el; pinRef = end;
    pinDock.style.color = themeColor(rectOf(end).right + 20, rectOf(end).top + rectOf(end).height / 2);
    cancelAnimationFrame(pinFrame); followPin();
  }
  function dockPinterest() {
    const media = [...document.querySelectorAll('video, img[src*="pinimg.com"]')].filter((e) => rectOf(e).width >= 250 && rectOf(e).height >= 200 && visArea(e) > 0).sort((a, b) => visArea(b) - visArea(a))[0];
    const shares = [...document.querySelectorAll('[aria-label*="bagikan" i],[aria-label*="share" i],[data-test-id*="share" i]')]
      .map((e) => e.closest('button,[role="button"]') || e.querySelector('button,[role="button"]') || e)
      .filter((b) => { const r = rectOf(b), tile = b.closest(PIN_TILE); return r.width && r.width < 100 && r.height < 90 && seen(r) && !(tile && rectOf(tile).width < 350); });
    if (!media || !shares.length) return dropPin();
    const m = rectOf(media);
    const share = shares.sort((a, b) => Math.hypot(rectOf(a).left - m.right, rectOf(a).top - m.top) - Math.hypot(rectOf(b).left - m.right, rectOf(b).top - m.top))[0];
    dropPin();
    shareMedia = media;
    let w = share;
    while (w.parentElement && w.parentElement.children.length === 1) w = w.parentElement;
    if (w.nextElementSibling && w.nextElementSibling.classList.contains('mi-dock')) return;
    document.querySelectorAll('.mi-dock').forEach((d) => d.remove());
    const d = makeDock(() => shareMedia && { el: shareMedia, run: () => runGallery(shareMedia) });
    d.style.cssText += ';align-self:center;margin:0 2px';
    w.parentElement.insertBefore(d, w.nextSibling);
  }
  function dockShare() {
    const main = () => [...document.querySelectorAll(IS_PIXIV ? 'img[src*="i.pximg.net"]' : 'video, img[src*="pinimg.com"]')].filter((e) => rectOf(e).width >= (IS_PIXIV ? 200 : 300) && visArea(e) > 0 && !(IS_PIN && e.closest(PIN_TILE))).sort((a, b) => visArea(b) - visArea(a))[0];
    if (IS_PIN) return dockPinterest();
    if (!/\/artworks\/\d+/.test(location.pathname)) return;
    const el = main();
    const old = document.querySelector('.mi-dock');
    if (!el) return;
    if (old) { shareMedia = el; return; }
    let target = null;
    if (IS_PIXIV) {
      const like = [...document.querySelectorAll('button')].find((b) => /^(like|liked|suka|disukai|いいね！?)$/i.test(b.textContent.trim()) && rectOf(b).width);
      for (let n = like && like.parentElement, i = 0; n && i < 5 && !target; n = n.parentElement, i++) {
        const l = rectOf(like), mid = l.top + l.height / 2;
        const row = [...n.querySelectorAll('button,a')].filter((e) => { const r = rectOf(e); return r.width && r.width < 140 && r.left > l.right - 2 && Math.abs(r.top + r.height / 2 - mid) < 24 && !e.closest('.mi-dock'); }).sort((p, q) => rectOf(p).left - rectOf(q).left);
        if (row.length >= 3) target = row[row.length - 2];
      }
      while (target && target.parentElement.children.length === 1) target = target.parentElement;
    }
    if (!target) return;
    const d = makeDock(() => { const m = main(); return m && { el: m, run: () => runGallery(m) }; });
    d.style.cssText += ';align-self:center;margin:0 2px';
    target.parentElement.insertBefore(d, target.nextSibling);
    shareMedia = el;
  }

  function ttUrl(el) {
    if (/\/(video|photo)\/\d+/.test(location.pathname)) return location.href;
    for (let n = el, i = 0; n && i < 14; n = n.parentElement, i++) {
      const id = (String(n.id).match(/(?:xgwrapper|video)-?\d*-(\d{15,})/) || [])[1];
      if (id) return 'https://www.tiktok.com/@_/video/' + id;
      const links = n.querySelectorAll ? n.querySelectorAll('a[href*="/video/"],a[href*="/photo/"]') : [];
      if (links.length === 1) return links[0].href;
      if (links.length > 1) break;
    }
    return '';
  }

  // jumlah isi ditampilkan di ikon
  function countDocks() {
    if (!(IS_IG || IS_TT || IS_PIN || IS_PIXIV)) return;
    for (const d of [...document.querySelectorAll('.mi-dock'), floatDock, pinDock, ...outs.values()]) {
      if (!d || !d._get) continue;
      const m = d._get(); if (!m || !m.el) continue;
      const key = location.pathname + (m.el.currentSrc || m.el.src || '');
      if (d._key === key) continue;
      if (d._media !== key) { d._media = key; d._try = 0; d.dataset.n = ''; } // angka konten sebelumnya tidak boleh terbawa
      d._key = key;
      const tp = IS_TT ? ttUrl(m.el) || thumbPost(m.el) : '';
      const again = () => { d._try = (d._try || 0) + 1; if (d._try < 6) setTimeout(() => { if (d._key === key) d._key = ''; }, 2000); };
      // satu video di TikTok: jumlahnya hanya boleh berasal dari data postingan, bukan dari foto di komentar
      const shown = async () => (IS_TT && m.el.tagName === 'VIDEO' && !/\/photo\//.test(location.pathname) ? null : currentGallery(m.el.tagName === 'VIDEO' && IS_TT ? [...document.querySelectorAll('img')].filter((e) => rectOf(e).width >= 250 && visArea(e) > 0).sort((a, b) => visArea(b) - visArea(a))[0] || m.el : m.el));
      (tp ? readPost(tp).catch(shown) : shown()).then((g) => { if (d._key !== key) return; if (g && g.items.length > 1) d.dataset.n = g.items.length; else again(); }).catch(again);
    }
  }

  // lapisan penuh atau dialog yang memuat elemen ini
  function layerOf(el) {
    for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement || (n.getRootNode && n.getRootNode().host)) {
      if (n.nodeType !== 1) continue;
      if (n.matches('[role="dialog"],[aria-modal="true"],dialog')) return n;
      if (getComputedStyle(n).position === 'fixed') { const r = rectOf(n); if (r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) return n; }
    }
    return null;
  }
  // penampil foto: ada gambar besar dan tidak ada video
  const isViewer = (o) => !o.querySelector('video') && [...o.querySelectorAll('img')].some((i) => { const r = rectOf(i); return r.width * r.height > innerWidth * innerHeight * 0.15; });
  setInterval(() => {
    if (dead() || document.hidden) return;
    for (const b of layer.children) {
      if (!b.matches('.mi-dock,.pill') && b !== tileBtn) continue;
      const r = b.getBoundingClientRect();
      if (!r.width) continue;
      const hit = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).find((e) => e !== host);
      const top = hit ? layerOf(hit) : null;
      if (b._base === undefined) b._base = top; // lapisan tempat ikon ini pertama muncul tetap boleh
      const covered = !!top && top !== b._base && isViewer(top);
      b.style.opacity = covered ? '0' : '';
      b.style.pointerEvents = covered ? 'none' : 'auto';
      for (const x of b.querySelectorAll('button')) x.style.pointerEvents = covered ? 'none' : '';
    }
  }, 200);

  const outs = new Map(); // tombol simpan -> ikon di luar bingkai
  let outFrame = 0;
  function followOuts() {
    outFrame = 0;
    for (const [btn, b] of outs) {
      if (!btn.isConnected || dead()) { b.remove(); outs.delete(btn); continue; }
      const r = rectOf(btn);
      let edge = r.right;
      for (let n = btn.parentElement; n && n !== document.body; n = n.parentElement) { const q = rectOf(n); if (q.right - r.right > 40) break; edge = Math.max(edge, q.right); }
      const x = edge + 66 <= innerWidth ? edge + 8 : r.left - 62, y = r.top + r.height / 2 - 18;
      const top = seen(r) && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      b.style.visibility = top && btn.contains(top) ? 'visible' : 'hidden'; // sembunyikan bila tertutup jendela lain
      b.style.left = x + 'px'; b.style.top = y + 'px';
    }
    if (outs.size) outFrame = requestAnimationFrame(followOuts);
  }
  const dropOuts = () => { outs.forEach((b) => b.remove()); outs.clear(); };

  // ---------- Threads dan Reddit ----------
  const IS_THREADS = /(^|\.)threads\.(net|com)$/.test(HOST), IS_REDDIT = /(^|\.)reddit\.com$/.test(HOST);
  const FEED = IS_THREADS ? '[data-pressable-container="true"]' : 'shreddit-post';
  const feedDocks = new Map(), redditCache = new Map();
  function threadsMedia(post) {
    const videos = [...post.querySelectorAll('video')].filter((v) => /^https?:/.test(v.currentSrc || v.src));
    const boxes = videos.map(rectOf);
    const items = [...post.querySelectorAll('video,img')].map((el) => {
      const r = rectOf(el), url = el.currentSrc || el.src;
      if (!/^https?:/.test(url)) return null;
      if (el.tagName === 'VIDEO') return { kind: 'file', url, alts: [], ext: 'mp4', thumb: el.poster };
      if (r.width < 140 || r.height < 100) return null; // foto profil dan ikon
      if (boxes.some((b) => Math.abs(b.left - r.left) < 8 && Math.abs(b.top - r.top) < 8)) return null; // sampul video
      return { kind: 'image', url, alts: [], ext: extOf(url, 'jpg'), thumb: url };
    }).filter(Boolean);
    const link = post.querySelector('a[href^="/@"]');
    return { items, author: link ? link.getAttribute('href').slice(2).split('/')[0] : '', title: '' };
  }
  function redditMedia(post) {
    const path = post.getAttribute('permalink') || location.pathname;
    if (!redditCache.has(path)) redditCache.set(path, (async () => {
      const res = await fetch(path.replace(/\/$/, '') + '.json?raw_json=1', { credentials: 'include' });
      let d = (await res.json())[0].data.children[0].data;
      if (d.crosspost_parent_list && d.crosspost_parent_list[0]) d = Object.assign({}, d.crosspost_parent_list[0], { author: d.author, title: d.title });
      const items = [], v = ((d.secure_media || d.media || {}).reddit_video) || (d.preview && d.preview.reddit_video_preview);
      const image = (url, ext) => items.push({ kind: ext === 'mp4' ? 'file' : 'image', url, alts: [], ext: ext || extOf(url, 'jpg'), thumb: url });
      if (d.gallery_data) for (const g of d.gallery_data.items) { const s = ((d.media_metadata || {})[g.media_id] || {}).s || {}; if (s.mp4) image(s.mp4, 'mp4'); else if (s.u || s.gif) image(s.u || s.gif); }
      else if (v) items.push({ kind: v.hls_url ? 'hls' : 'file', url: v.hls_url || v.fallback_url, alts: [], ext: 'mp4', duration: v.duration || 0 });
      else if (/\.(jpe?g|png|gif|webp)(\?|$)/i.test(d.url_overridden_by_dest || '')) image(d.url_overridden_by_dest);
      return { items, author: d.author, title: d.title };
    })().catch(() => { redditCache.delete(path); return { items: [], author: post.getAttribute('author') || '', title: '' }; }));
    return redditCache.get(path);
  }
  const feedMedia = async (post) => (IS_THREADS ? threadsMedia(post) : redditMedia(post));
  const hasMedia = (post) => IS_THREADS ? !!(post.querySelector('video') || [...post.querySelectorAll('img')].some((i) => rectOf(i).width >= 140 && rectOf(i).height >= 100))
    : /image|gallery|video|multi_media/.test(post.getAttribute('post-type') || '') || !!post.querySelector('shreddit-player,gallery-carousel');
  async function feedDownload(post, pick) {
    const info = await feedMedia(post);
    if (!info.items.length) return say('Postingan ini tidak berisi foto atau video yang bisa diunduh.', 5, true);
    const ctx = linkedCtx(info.author, '', info.title), gal = { items: info.items, index: 0, author: info.author };
    if (info.items.length === 1 && info.items[0].kind !== 'image') return doDownload(videoJob({ kind: info.items[0].kind, url: info.items[0].url, ext: 'mp4', height: 0 }, ctx, null));
    if (info.items.length === 1) return doDownload(singleJob(gal, 0, ctx));
    if (pick) return openGallery(gal, ctx);
    return doDownload(batchJob(gal, gal.items.map((_, i) => i), ctx));
  }
  async function feedMenu(post, anchor) {
    const info = await feedMedia(post), n = info.items.length;
    openMenu(anchor); menuSection('Postingan ini');
    menuItem(n > 1 ? 'Unduh semua' : 'Unduh', n > 1 ? n + ' file' : 'kualitas tertinggi', () => feedDownload(post));
    if (n > 1) menuItem('Pilih sendiri', n + ' file', () => feedDownload(post, true));
    place(anchor);
    const item = info.items.find((x) => x.kind !== 'image');
    if (!item) return;
    const ctx = linkedCtx(info.author, '', info.title), open = () => !menu.hidden && menuOwner === anchor;
    const video = post.querySelector('video'), dur = item.duration || (video && isFinite(video.duration) ? video.duration : 0);
    let list = [Object.assign({ height: 0 }, item)];
    if (item.kind === 'hls') {
      const a = await send({ type: 'analyzeHls', url: item.url });
      if (a.ok && a.variants.length) list = a.variants.map((q) => ({ kind: 'hls', url: q.url, audioUrl: q.audioUrl || '', height: q.height, bw: q.bw, ext: 'mp4' })).sort((p, q) => q.height - p.height).filter((o, i, all) => all.findIndex((x) => x.height === o.height) === i);
    }
    if (!open()) return;
    menuSection('Ukuran video');
    for (const o of list) fillSize(menuItem(o.height ? o.height + 'p' : 'Kualitas asli', 'MP4', () => doDownload(videoJob(o, ctx, null))), o, dur);
    place(anchor);
    const subs = [];
    if (item.kind === 'hls') await hlsSubs(item.url, (lang, text) => { const srt = toSrt(text); if (srt) subs.push({ lang, text: srt }); });
    if (!subs.length && video) subs.push(...(await subsFor(video)));
    if (!subs.length || !open()) return;
    menuSection('Subtitle');
    menuItem('Hanya subtitle', subs.map((s) => s.lang).join(', ') + ' · SRT', () => saveSubFiles(subs, videoJob(list[0], ctx, null).base));
    place(anchor);
  }
  // baris aksi asli milik postingan, supaya ikon ikut menyatu dan bergulir bersamanya
  function actionRow(post) {
    if (IS_REDDIT) return (post.shadowRoot && (post.shadowRoot.querySelector('[data-testid="action-row"]') || post.shadowRoot.querySelector('.shreddit-post-container'))) || null;
    // kumpulan ikon kecil yang sejajar mendatar paling bawah = tombol suka, balas, bagikan
    const icons = [...post.querySelectorAll('svg')].filter((x) => !x.closest('.mi-dock')).map((el) => ({ el, r: rectOf(el) })).filter((x) => x.r.width >= 14 && x.r.width <= 30);
    const lines = [];
    for (const i of icons) { const y = i.r.top + i.r.height / 2; const l = lines.find((q) => Math.abs(q.y - y) < 10); if (l) l.list.push(i); else lines.push({ y, list: [i] }); }
    const line = lines.filter((l) => l.list.length >= 3).sort((a, b) => b.y - a.y)[0];
    if (!line) return null;
    let n = line.list[0].el.parentElement;
    while (n && n !== post && !line.list.every((i) => n.contains(i.el))) n = n.parentElement;
    return n && n !== post ? n : null;
  }
  function dockFeed() {
    for (const post of document.querySelectorAll(FEED)) {
      const r = rectOf(post);
      if (r.bottom < 0 || r.top > innerHeight || (post.parentElement && post.parentElement.closest(FEED))) continue;
      let b = feedDocks.get(post);
      const row = actionRow(post);
      // situs membangun ulang barisnya, atau barisnya baru muncul belakangan: pasang lagi
      if (b && (!b.isConnected || (row && b._spare))) { b.remove(); feedDocks.delete(post); b = null; }
      if (!b) {
        if (!hasMedia(post)) continue;
        b = makeDock(() => ({ el: post, run: () => feedDownload(post), menu: (anchor) => feedMenu(post, anchor) }));
        b._feedPost = post;
        // di atas lapisan link transparan milik situs, supaya klik tidak membuka postingannya
        b.style.cssText += ';position:relative;z-index:2;pointer-events:auto;flex:none;align-self:center';
        if (row) {
          row.querySelectorAll(':scope > .mi-dock').forEach((e) => e.remove());
          if (!/flex|grid/.test(getComputedStyle(row).display)) { row.style.display = 'flex'; row.style.alignItems = 'center'; }
          row.style.alignItems = 'center';
          // lebarkan sampai tepi postingan, supaya ikon benar-benar di ujung kanan
          for (let n = row; n && n !== post; n = n.parentElement) if (rectOf(post).right - rectOf(n).right > 40) { n.style.width = '100%'; n.style.alignSelf = 'stretch'; }
          b.style.margin = '-8px 0 -8px auto'; // tidak menambah tinggi baris
          row.appendChild(b);
        } else {
          // baris belum ketemu: taruh sebagai bagian halaman (ikut bergulir), tidak melayang
          b._spare = true;
          const holder = document.createElement('div');
          holder.style.cssText = 'display:flex;justify-content:flex-end;padding:4px 8px';
          holder.appendChild(b);
          if (IS_REDDIT) post.after(holder); else post.appendChild(holder);
          const remove = b.remove.bind(b);
          b.remove = () => { remove(); holder.remove(); };
        }
        feedDocks.set(post, b);
      } else if (!post.isConnected) { b.remove(); feedDocks.delete(post); continue; }
      const tone = colorOf(post); // diperbarui tiap putaran, jadi ikut bila tema situs diganti
      if (b._tone !== tone) { b._tone = tone; b.style.color = tone; }
      // angka bila isinya lebih dari satu
      const count = (info) => { const n = info.items.length; b.dataset.n = n > 1 ? n : ''; b.querySelector('.mi-lab').textContent = b.dataset.n; };
      if (IS_THREADS) count(threadsMedia(post));
      else if (/gallery|multi_media/.test(post.getAttribute('post-type') || '') && !b._counted) { b._counted = 1; redditMedia(post).then(count); }
    }
    for (const [post, b] of feedDocks) if (!post.isConnected) { b.remove(); feedDocks.delete(post); }
  }
  window.__miDockEvent = (e) => {
    if (dead()) return false;
    const path = e.composedPath(), dockEl = path.find((n) => n._feedPost);
    if (!dockEl) return false;
    if (e.type === 'click' && e.isTrusted) {
      const btn = path.find((n) => n.tagName === 'BUTTON');
      if (btn) {
        if (btn === dockEl.querySelector('button')) { say('Menyiapkan unduhan...', 2); feedDownload(dockEl._feedPost); }
        else if (!menu.hidden && menuOwner === btn) closeMenu();
        else feedMenu(dockEl._feedPost, btn);
      }
    }
    return true;
  };
  // cadangan untuk tab yang terbuka sebelum ekstensi dimuat ulang (keyguard.js belum terpasang di sana)
  ['click', 'pointerdown', 'mousedown', 'mouseup'].forEach((t) => window.addEventListener(t, (e) => {
    if (window.__miDockEvent(e)) { e.stopImmediatePropagation(); if (t === 'click') e.preventDefault(); }
  }, true));

  let readyAt = document.readyState === 'complete' ? Date.now() : 0;
  if (!readyAt) window.addEventListener('load', () => { readyAt = Date.now(); }, { once: true });
  let navPath = location.pathname, navAt = Date.now();
  function dock() {
    if (dead()) return document.querySelectorAll('#midownloader-host,.mi-dock').forEach((e) => e.remove());
    if (document.hidden) return;
    if (navPath !== location.pathname) { navPath = location.pathname; navAt = Date.now(); }
    if (!readyAt || Date.now() - readyAt < 900) return;
    if (IS_PIXIV) { if (!isBlocked && !document.hidden) { dockShare(); countDocks(); document.querySelectorAll('.mi-dock .mi-lab').forEach((l) => { l.textContent = l.closest('.mi-dock').dataset.n || ''; }); } return; }
    if (!isBlocked && !document.hidden) {
      if ((IS_IG || IS_FB || IS_TT) && dockStory()) { if (floatDock) float(null); dropOuts(); return; }
      if (IS_PIN) dockShare();
      countDocks();
    }
    const mode = S.dlMode === 'one' ? '1' : '';
    for (const r of [document, root]) r.querySelectorAll('.mi-lab').forEach((l) => { l.textContent = mode ? '' : l.closest('.mi-dock').dataset.n || ''; });
    if (IS_THREADS || IS_REDDIT) { if (!isBlocked && !document.hidden) dockFeed(); return; }
    if (!DOCK) return;
    if (isBlocked || document.hidden) return;
    if (IS_FB) for (const b of document.querySelectorAll('.mi-dock')) { const r = rectOf(b.parentElement); if (seen(r)) b.style.color = themeColor(r.left + 2, r.top + r.height / 2); }
    if (IS_X) return dockX();
    if (IS_TT) {
      const shown = (q) => [...document.querySelectorAll(q)].find((e) => seen(rectOf(e)));
      const up = shown(TT_UP), ref = up || shown(TT_DOWN);
      float(ref, ref && (up ? 48 : 60 + rectOf(ref).height));
      if (ref) { for (const b of document.querySelectorAll('.mi-dock')) b.remove(); return; }
    }
    if (IS_IG || IS_FB) {
      const ref = IS_IG && igRow() ? null : reelAnchor();
      float(ref, 44);
      if (ref) { dropOuts(); for (const b of document.querySelectorAll('.mi-dock')) { if (b.parentElement.style.marginRight === '64px') b.parentElement.style.marginRight = ''; b.remove(); } return; }
    }
    for (const icon of document.querySelectorAll(DOCK)) {
      try {
        const btn = icon.closest('button,[role="button"]') || icon;
        const slot = btn.parentElement;
        if (!slot || (!IS_IG && slot.parentElement.querySelector('.mi-dock'))) continue;
        const near = mediaNear(btn);
        if (!near || (!IS_IG && dockBoxes.get(near.box) && dockBoxes.get(near.box).isConnected)) continue;
        const ref = btn.querySelector('span') || btn;
        const b = makeDock(() => mediaNear(btn), IS_FB ? getComputedStyle(ref).color : '');
        if (IS_IG) {
          let w = btn, row = null;
          for (let i = 0; i < 6 && w.parentElement; i++, w = w.parentElement) {
            const p = w.parentElement, cs = getComputedStyle(p);
            if (cs.display === 'flex' && cs.flexDirection === 'row' && rectOf(p).width >= 200) { row = p; break; }
          }
          let save = row ? btn : slot;
          while (row && save.parentElement !== row) save = save.parentElement;
          const have = save.querySelector('.mi-dock'), out = outs.get(btn), before = save.style.marginRight;
          save.style.marginRight = '';
          // ruang kosong di antara ikon terakhir (like, komen, bagikan) dan tombol simpan
          const marks = row ? [...row.children].filter((x) => x !== save).flatMap((x) => [...x.querySelectorAll('svg,span')]).map(rectOf).filter((q) => q.width) : [];
          const s0 = rectOf(btn), tops = marks.map((q) => q.top + q.height / 2);
          const wrapped = tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 14;
          const inside = !wrapped && s0.left - Math.max(0, ...marks.map((q) => q.right)) >= 72;
          if (inside ? have : out) { save.style.marginRight = inside ? '64px' : ''; continue; }
          if (have) have.remove();
          if (out) { out.remove(); outs.delete(btn); }
          save.style.marginRight = inside ? '64px' : '';
          if (inside) {
            save.style.position = 'relative';
            save.appendChild(b);
            b.style.cssText += ';position:absolute;left:calc(100% + 4px);top:50%;transform:translateY(-50%);z-index:2';
          } else {
            b.style.cssText += ';position:fixed;color:' + themeColor(Math.min(innerWidth - 1, s0.right + 60), s0.top + 8);
            layer.appendChild(b);
            outs.set(btn, b);
            if (!outFrame) followOuts();
          }
        }
        else if (IS_FB) slot.parentElement.insertBefore(b, slot.nextSibling);
        else slot.parentElement.insertBefore(b, slot);
        if (IS_FB) b.style.cssText += ';align-self:center;margin:0 4px';
        dockBoxes.set(near.box, b);
        if (IS_FB) { const box = postBox(btn), n = box ? fbCount(box) : 0; if (n > 1) { b.dataset.n = n; fbLoad(fbLinks(box)[0].querySelector('img')); } }
      } catch (e) {}
    }
  }
  setInterval(dock, 700);

  // unduh rentang dari daftar (favorit, tersimpan, profil)
  const POSTS = 'a[href*="/video/"],a[href*="/photo/"],a[href*="/p/"],a[href*="/reel/"]';
  const postCache = new Map();
  function readPost(url) {
    const hit = postCache.get(url);
    if (hit && Date.now() - hit.t < 240000) return hit.p;
    const p = (async () => {
      let items = [], author = '', caption = '', subs = [];
      const id = (url.match(/\/(?:video|photo|p|reel)\/([\w-]+)/) || [])[1];
      if (IS_IG) {
        const code = url.match(/\/(?:p|reel)\/([\w-]+)/)[1];
        const info = await igInfo({ id: igShortToId(code), key: code });
        author = info.author; caption = info.caption;
        items = info.items.map((i) => i.video ? { kind: 'file', url: i.video[0].url, ext: 'mp4' } : { kind: 'image', url: i.images[0].url, ext: 'jpg' });
      } else {
        const find = (o, d) => { if (!o || typeof o !== 'object' || d > 9) return null; if (o.author && (o.video || o.imagePost) && String(o.id) === id) return o; for (const k in o) { const r = find(o[k], d + 1); if (r) return r; } return null; };
        let it = seenPosts.get(id) || null;
        if (it && /\/photo\//.test(url) && !it.imagePost) it = null;
        for (const u of it ? [] : [url, url.replace('/photo/', '/video/'), url]) {
          const t = await page(u);
          for (const m of t.matchAll(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) { try { it = find(JSON.parse(m[1]), 0); } catch (x) {} if (it) break; }
          if (it) break;
          if (u !== url) await new Promise((r) => setTimeout(r, 400));
        }
        if (!it) { try { it = JSON.parse(await page('https://www.tiktok.com/api/item/detail/?aid=1988&itemId=' + id)).itemInfo.itemStruct; } catch (x) {} }
        if (!it) throw new Error('x');
        author = it.author.uniqueId; nickCache.set(author, it.author.nickname); caption = it.desc;
        subs = ((it.video && it.video.subtitleInfos) || []).filter((x) => x.Url && /vtt/i.test(x.Format || '')).map((x) => ({ lang: x.LanguageCodeName || 'sub', url: x.Url }));
        const res = (b) => Math.min(b.PlayAddr.Width || 0, b.PlayAddr.Height || 0), h265 = (b) => /265|hevc|bytevc/i.test(b.CodecType || '');
        const rates = ((it.video && it.video.bitrateInfo) || []).filter((b) => b.PlayAddr && b.PlayAddr.UrlList && b.PlayAddr.UrlList[0]).sort((p, q) => res(q) - res(p) || h265(p) - h265(q) || q.Bitrate - p.Bitrate);
        items = it.imagePost ? it.imagePost.images.map((p) => ({ kind: 'image', url: p.imageURL.urlList[0], ext: 'jpg' })) : [{ kind: 'file', url: rates[0] ? rates[0].PlayAddr.UrlList[0] : it.video.playAddr, ext: 'mp4' }];
        if (!it.imagePost) items[0].variants = rates.map((b) => ({ kind: 'file', url: b.PlayAddr.UrlList[0], height: res(b), size: Number(b.PlayAddr.DataSize) || 0, ext: 'mp4', unsure: 0, direct: true, label: h265(b) ? 'H265' : '' }));
      }
      if (!items.length || !items[0].url) throw new Error('x');
      return { items, author, id, caption, subs };
    })();
    postCache.set(url, { t: Date.now(), p });
    p.catch(() => postCache.delete(url));
    return p;
  }
  let preTimer = 0, preUrl = '';
  function prefetch(url) {
    if (url === preUrl) return;
    preUrl = url; clearTimeout(preTimer);
    if (url) preTimer = setTimeout(() => readPost(url).catch(() => {}), 250);
  }
  async function postDownload(url, quiet) {
    try {
      const { items, author, id, caption } = await readPost(url);
      const gal = { items, index: 0 }, ctx = { el: document.body, author, id, caption };
      await doDownload(items.length > 1 ? batchJob(gal, items.map((_, i) => i), ctx) : singleJob(gal, 0, ctx));
      return true;
    } catch (e) {
      if (quiet) return false;
      const shown = [...document.querySelectorAll('img')].filter((x) => usable(x) && visArea(x) > 0).sort((a, b) => visArea(b) - visArea(a))[0];
      const video = [...document.querySelectorAll('video')].some((x) => visArea(x) > 0);
      if (!/\/photo\//.test(url) && (video || /\/(video|reel)\//.test(url))) return lastResort(url);
      if (shown) { say('Data postingan tidak terbaca, foto yang sedang tampil saja yang diunduh.', 5); return saveShown(shown); }
      return lastResort(url);
    }
  }
  function thumbPost(img) {
    const a = img.closest && img.closest('a[href]');
    if (!a || !(IS_IG || /tiktok/.test(HOST))) return '';
    const m = a.href.match(/\/(?:video|photo|p|reel)\/([\w-]+)/);
    return m && !location.pathname.includes(m[1]) ? a.href : '';
  }
  let ranging = false;
  async function rangeDownload(from, to) {
    if (ranging) return say('Unduh banyak masih berjalan.', 3);
    ranging = true;
    let stop = false, fail = 0;
    to = Math.min(to, from + 199);
    const c = cardFor('range', 'Unduh banyak');
    clearTimeout(c.timer); c.el.className = 'card';
    const show = (t, p) => { c.el.querySelector('.cs').textContent = t; c.el.querySelector('.track i').style.width = (p || 0) * 100 + '%'; };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    setButtons(c, [['Batal', () => { stop = true; show('Menghentikan...'); }]]);
    try {
      show('Membaca daftar dari atas...');
      const y0 = scrollY;
      window.scrollTo(0, 0); await wait(900);
      const list = [], pos = new Map();
      for (let tries = 0, same = 0; tries < 80 && !stop && list.length < to && same < 6; tries++) {
        const before = list.length;
        for (const a of document.querySelectorAll(POSTS)) { const r = a.getBoundingClientRect(); if (r.width < 100 || a.closest('[role="dialog"],aside,nav') || !a.querySelector('img') || pos.has(a.href)) continue; pos.set(a.href, [Math.round((r.top + scrollY) / 20), r.left]); list.push(a.href); }
        same = list.length === before ? same + 1 : 0;
        window.scrollBy(0, innerHeight); await wait(700);
      }
      window.scrollTo(0, y0);
      list.sort((a, b) => pos.get(a)[0] - pos.get(b)[0] || pos.get(a)[1] - pos.get(b)[1]);
      const pick = list.slice(from - 1, to);
      if (!pick.length) return show('Tidak ada postingan di rentang itu.');
      let n = 0;
      for (; n < pick.length && !stop; n++) {
        show('Menyiapkan ' + (n + 1) + ' dari ' + pick.length, n / pick.length);
        if (!(await postDownload(pick[n], true))) fail++;
        await wait(900 + Math.random() * 1600);
      }
      show((stop ? 'Dihentikan. ' : 'Selesai. ') + (n - fail) + ' diproses' + (fail ? ', ' + fail + ' gagal' : ''), n / pick.length);
    } finally { ranging = false; setButtons(c, []); dropCard('range', 8000); }
  }
  chrome.runtime.onMessage.addListener((m) => { if (m && m.type === 'um-range' && window.top === window) rangeDownload(m.from, m.to); });

  function rangeDialog() {
    modal.innerHTML = ''; modal.hidden = false;
    const back = document.createElement('div'); back.className = 'back';
    const panel = document.createElement('div'); panel.className = 'panel range';
    const h = document.createElement('h3'); h.textContent = 'Unduh banyak sekaligus';
    const sub = document.createElement('div'); sub.className = 'sub'; sub.textContent = 'Dari urutan teratas di tab ini. Isi nomor awal dan akhir.';
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;align-items:center;margin:4px 0 14px;font:13px sans-serif;color:#f1f5f9';
    const inp = (v) => { const i = document.createElement('input'); i.type = 'number'; i.min = 1; i.value = v; i.style.cssText = 'width:80px;padding:7px;border-radius:7px;border:1px solid #475569;background:#111729;color:#fff;font-size:14px'; return i; };
    const a = inp(1), z = inp(10);
    row.append('Dari nomor', a, 'sampai', z);
    const go = document.createElement('button'); go.className = 'go'; go.textContent = 'Unduh';
    go.addEventListener('click', () => { const f = Math.max(1, +a.value || 1), t = Math.max(f, +z.value || f); modal.innerHTML = ''; rangeDownload(f, t); });
    back.addEventListener('mousedown', (e) => { if (e.target === back) modal.innerHTML = ''; });
    panel.append(h, sub, row, go); back.append(panel); modal.append(back);
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.innerHTML = ''; });
    a.focus();
  }
  if (IS_TT) setInterval(() => {
    for (const t of document.querySelectorAll('[role="tab"],[data-e2e$="-tab"]')) {
      const tab = t.closest('[role="tab"]') || t;
      if (tab.dataset.miRange || !/video|repost|favorit|liked|suka|posts|postingan|reels|saved|tersimpan/i.test(tab.textContent) || tab.textContent.length > 24) continue;
      tab.dataset.miRange = 1;
      const b = document.createElement('span');
      b.title = 'Unduh banyak (pilih nomor sekian sampai sekian)';
      b.innerHTML = ICON_DL;
      b.style.cssText = 'display:inline-flex;margin-left:8px;width:28px;height:28px;border-radius:7px;color:inherit;opacity:.9;align-items:center;justify-content:center;cursor:pointer;vertical-align:middle;pointer-events:auto';
      b.addEventListener('click', () => setTimeout(rangeDialog, 1300));
      tab.appendChild(b);
    }
  }, 1500);

  if (IS_IG && window.top === window) {
    const fab = document.createElement('button');
    fab.style.cssText = 'all:unset;position:fixed;display:none;align-items:center;gap:8px;padding:5px 10px;border-radius:5px;border:1px solid currentColor;font:600 12px sans-serif;cursor:pointer;pointer-events:auto';
    fab.innerHTML = ICON_DL + '<span>Unduh banyak</span>';
    fab.addEventListener('click', rangeDialog);
    layer.appendChild(fab);
    let fabTop = null, fabPath = '';
    const placeFab = () => {
      if (fabPath !== location.pathname) { fabPath = location.pathname; fabTop = null; }
      if (fab.style.display === 'none') return;
      const rs = [...document.querySelectorAll(POSTS)].filter((a) => !a.closest('[role="dialog"]') && a.querySelector('img')).map((a) => a.getBoundingClientRect()).filter((r) => r.width >= 100);
      fab.style.visibility = rs.length ? 'visible' : 'hidden';
      if (!rs.length) return;
      fab.style.left = Math.max(...rs.map((r) => r.right)) - fab.offsetWidth + 'px';
      // dihitung dalam koordinat halaman sekali, lalu ikut tergulung seperti judul All Posts
      const t = Math.min(...rs.map((r) => r.top)) + scrollY - fab.offsetHeight - 4;
      fabTop = fabTop === null ? t : Math.min(fabTop, t);
      fab.style.top = fabTop - scrollY + 'px';
      fab.style.color = themeColor(parseFloat(fab.style.left) - 6, parseFloat(fab.style.top) + 16);
    };
    window.addEventListener('scroll', placeFab, { passive: true, capture: true });
    const label = (e) => (e.querySelector('svg[aria-label]') || e).getAttribute('aria-label') || '';
    setInterval(() => {
      if (isBlocked || document.hidden) return;
      const folder = /^\/[^/]+\/saved\/[^/]+/.test(location.pathname) && !document.querySelector('[role="dialog"]');
      fab.style.display = folder ? 'inline-flex' : 'none';
      placeFab();
      const mark = [...document.querySelectorAll('svg[aria-label]')].find((x) => /^(tagged|ditandai)$/i.test(x.getAttribute('aria-label')) && x.closest('a,[role="tab"]'));
      const last = mark ? mark.closest('[role="tab"],a') : document.querySelector('a[href$="/tagged/"]');
      if (!last) return;
      const row = last.closest('[role="tablist"]') || last.parentElement;
      const tabs = row.querySelectorAll('[role="tab"]').length > 1 ? row.querySelectorAll('[role="tab"]') : row.querySelectorAll('a');
      for (const tab of tabs) {
        if (tab.querySelector('.mi-tab') || /saved|tersimpan|disimpan/i.test(label(tab) + (tab.getAttribute('href') || ''))) continue;
        const b = document.createElement('span');
        b.className = 'mi-tab';
        b.title = 'Unduh banyak dari tab ini';
        b.innerHTML = ICON_DL;
        b.style.cssText = 'display:inline-flex;margin-left:10px;padding:5px;cursor:pointer;color:inherit;pointer-events:auto';
        b.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const open = tab.getAttribute('aria-selected') === 'true' || tab.pathname === location.pathname;
          if (!open) tab.click();
          setTimeout(rangeDialog, open ? 0 : 1300);
        });
        tab.appendChild(b);
      }
    }, 1200);
  }

  if (IS_IG && window.top === window) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText = 'all:unset;display:inline-block;flex:none;margin-left:8px;padding:5px 12px;border-radius:999px;border:1px solid currentColor;font:600 12px sans-serif;cursor:pointer;color:inherit;pointer-events:auto';
    btn.textContent = 'Cek unfollower';
    setInterval(() => {
      const own = !!document.querySelector('a[href*="/accounts/edit"]') && /^\/[^/]+(\/(saved|reposts|tagged|reels))?\/?$/.test(location.pathname) && !document.querySelector('[role="dialog"]');
      if (!own || isBlocked) return btn.remove();
      if (btn.isConnected) return;
      const gear = document.querySelector('main svg[aria-label="Options"],main svg[aria-label="Opsi"],main svg[aria-label="Settings"],main svg[aria-label="Pengaturan"]');
      if (!gear) return;
      let w = gear.closest('a,button,[role="button"]') || gear;
      while (w.parentElement && w.parentElement.children.length === 1) w = w.parentElement;
      w.parentElement.insertBefore(btn, w.nextSibling);
    }, 1500);
    let busy = false;
    const info = {};
    btn.addEventListener('click', async () => {
      if (busy) return;
      const uid = (document.cookie.match(/ds_user_id=(\d+)/) || [])[1];
      if (!uid) return say('Login Instagram dulu.', 4, true);
      const last = (await new Promise((res) => chrome.storage.local.get('miFollow_' + uid, res)))['miFollow_' + uid];
      if (last && Date.now() - last.t < 21600000 && Date.now() - (btn._ask || 0) > 8000) { btn._ask = Date.now(); return say('Kamu sudah cek kurang dari 6 jam lalu. Terlalu sering bisa membuat akun dibatasi. Klik sekali lagi kalau tetap mau.', 8, true); }
      busy = true;
      let stop = false;
      const c = cardFor('follow', 'Cek unfollower');
      clearTimeout(c.timer); c.el.className = 'card';
      const show = (t) => { c.el.querySelector('.cs').textContent = t; };
      setButtons(c, [['Batal', () => { stop = true; }]]);
      const read = async (kind) => {
        const all = {};
        let max = '';
        do {
          const r = await fetch('/api/v1/friendships/' + uid + '/' + kind + '/?count=50' + (max ? '&max_id=' + encodeURIComponent(max) : ''), { credentials: 'include', headers: { 'x-ig-app-id': '936619743392459', 'x-requested-with': 'XMLHttpRequest' } });
          if (!r.ok) throw new Error('Instagram menolak (' + r.status + '). Coba lagi nanti.');
          const j = await r.json();
          for (const u of j.users) { all[u.pk || u.id] = u.username; info[u.pk || u.id] = u; }
          max = j.next_max_id || '';
          show('Membaca ' + (kind === 'followers' ? 'pengikut' : 'yang diikuti') + ': ' + Object.keys(all).length);
          await new Promise((res) => setTimeout(res, 1200 + Math.random() * 1200));
          if (stop) throw new Error('Dibatalkan.');
        } while (max);
        return all;
      };
      try {
        const followers = await read('followers'), following = await read('following');
        const key = 'miFollow_' + uid;
        const prev = (await new Promise((res) => chrome.storage.local.get(key, res)))[key];
        const save = () => chrome.storage.local.set({ [key]: { t: Date.now(), followers } });
        save();
        modal.innerHTML = ''; modal.hidden = false;
        const back = document.createElement('div'); back.className = 'back';
        const panel = document.createElement('div'); panel.className = 'panel range fol';
        const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
        const person = (id, name, canUnfollow) => {
          const u = info[id] || {}, row = el('div', 'fr');
          const link = el('a', 'fu'); link.href = 'https://www.instagram.com/' + name + '/'; link.target = '_blank';
          const pic = el('img'); pic.loading = 'lazy'; if (u.profile_pic_url) pic.src = u.profile_pic_url;
          const names = el('span'); names.append(el('b', '', name), el('small', '', u.full_name || ''));
          link.append(pic, names); row.append(link);
          if (canUnfollow) {
            const b = el('button', 'ub', 'Berhenti ikuti');
            let armed = 0;
            b.addEventListener('click', async () => {
              if (!armed) { b.textContent = 'Yakin?'; armed = setTimeout(() => { armed = 0; b.textContent = 'Berhenti ikuti'; }, 3000); return; }
              clearTimeout(armed); b.disabled = true; b.textContent = '...';
              const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
              let res = null;
              for (const url of ['/api/v1/friendships/destroy/' + id + '/', '/web/friendships/' + id + '/unfollow/']) {
                b.textContent = 'Proses...';
                res = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-csrftoken': csrf, 'x-ig-app-id': '936619743392459', 'x-requested-with': 'XMLHttpRequest', 'x-instagram-ajax': '1' }, body: url.startsWith('/api') ? 'user_id=' + id : '' }).catch(() => null);
                const j = res && res.ok ? await res.json().catch(() => null) : null;
                if (j && j.status === 'ok') { b.textContent = 'Sudah berhenti'; return; }
                if (res && res.status === 429) break;
              }
              armed = 0; b.disabled = false; b.textContent = 'Gagal ' + ((res && res.status) || '') + ', coba lagi';
            });
            row.append(b);
          }
          return row;
        };
        const list = (title, ids, names) => {
          panel.append(el('h3', '', title + ' (' + ids.length + ')'));
          if (!ids.length) panel.append(el('div', 'sub', 'Tidak ada.'));
          for (const id of ids.sort((p, q) => names[p].localeCompare(names[q]))) panel.append(person(id, names[id], !!following[id]));
        };
        const x = el('button', 'fx', '✕'); x.addEventListener('click', () => { modal.innerHTML = ''; });
        panel.append(x, el('div', 'sub', prev ? 'Dibandingkan dengan cek ' + new Date(prev.t).toLocaleString('id-ID') : 'Ini cek pertama. Yang berhenti follow baru terlihat di cek berikutnya.'));
        const warn = el('div', 'sub', 'Jangan terlalu sering cek, sekali sehari sudah cukup. Permintaan data berulang bisa membuat akun dibatasi atau diblokir Instagram.');
        warn.style.cssText = 'color:#f87171;font-weight:600';
        panel.append(warn);
        if (prev) list('Berhenti mengikutimu', Object.keys(prev.followers).filter((k) => !followers[k]), prev.followers);
        list('Tidak follow balik', Object.keys(following).filter((k) => !followers[k]), following);
        back.addEventListener('mousedown', (e) => { if (e.target === back) modal.innerHTML = ''; });
        back.append(panel); modal.append(back);
        show('Selesai.');
      } catch (e) { show(e.message); }
      finally { busy = false; setButtons(c, []); dropCard('follow', 8000); }
    });
  }

  // ---------- Klik kanan dan pintasan keyboard ----------
  let lastCtx = { stack: [], t: 0 };
  document.addEventListener('contextmenu', (e) => { lastCtx = { stack: deepStack(e.clientX, e.clientY), t: Date.now() }; }, true);
  function doPick(p) {
    if (p.video) return videoMain(null, p.video);
    imgTarget = p.img; imgGal = null;
    imageMain(null, p.img);
  }
  function onContext() {
    const p = Date.now() - lastCtx.t < 60000 ? pickFromStack(lastCtx.stack) : null;
    if (p) return doPick(p);
    const v = [...vstate.keys()].find((x) => { const r = x.getBoundingClientRect(); return r.width >= 200 && lastCtx.stack.includes(x); });
    if (v) return videoMain(null, v);
    say('Tidak ada video atau foto di titik yang kamu klik kanan.', 4, true);
  }
  function onHotkey() {
    const p = pickFromStack(deepStack(mouse.x, mouse.y));
    if (p) return doPick(p);
    let best = null, area = 0;
    for (const [v, s] of vstate) { if (!s.visible) continue; const r = v.getBoundingClientRect(); const a = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); if (a > area) { area = a; best = v; } }
    if (best) videoMain(null, best);
  }

  // ---------- Jembatan untuk side bar (tab Video) ----------
  const panelItems = new Map(); // kunci -> { v } atau { url }
  const panelRes = new WeakMap();
  const thumbOf = (v) => {
    if (v.poster) return v.poster;
    if (v.videoWidth) try { const c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * v.videoHeight / v.videoWidth); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.6); } catch (e) {}
    const w = v.getBoundingClientRect().width;
    for (let el = v.parentElement, i = 0; el && i < 4; el = el.parentElement, i++) { const im = [...el.querySelectorAll('img')].find((x) => x.width >= w * 0.8 && x.width <= w * 1.3); if (im) return im.currentSrc || im.src; }
    return '';
  };
  // daftar ukuran resmi dari data situs; null berarti pakai deteksi umum (IG dan X sudah punya cabang sendiri di resolveVideo)
  const siteVideo = async (v) => {
    let list = [];
    if (IS_TT) {
      const u = ttUrl(v);
      const p = u && (await readPost(u));
      list = (p && p.items[0] && p.items[0].variants) || [];
    } else if (IS_FB) { const u = fbPageOf(v); list = u ? await fbSizes(u) : []; }
    return list.length ? { video: list, audio: [], author: '' } : null;
  };
  const qualitiesOf = async (v) => {
    const st = vstate.get(v);
    if (st && st.status === 'ready' && !IS_TT && !IS_FB) { panelRes.set(v, { key: vkey(v), res: st.res }); return st.res; }
    let c = panelRes.get(v);
    if (!c || c.key !== vkey(v)) { c = { key: vkey(v), res: (await siteVideo(v).catch(() => null)) || (await resolveVideo(v)) }; panelRes.set(v, c); }
    return c.res;
  };
  window.__miVideo = {
    platform: () => platformName(),
    // pemilik konten yang sedang dibuka, untuk penamaan file dari side bar
    async author() {
      let user = '';
      try {
        if (IS_IG) { const ref = igRef(null), info = ref && (await igInfo(ref)); user = (info && info.author) || ''; }
        const el = document.querySelector('video, main img, article img') || document.body;
        user = clean(String(user || findAuthor(el) || '')).replace(/^@/, '').slice(0, 40);
        return { user, nick: clean(findNick(el, user)).slice(0, 40) || user };
      } catch (e) { return { user, nick: user }; }
    },
    // isi lengkap satu postingan yang sedang dibuka (bukan beranda atau profil), tanpa komentar
    async post() {
      const at = location.pathname + location.search;
      const open = IS_IG ? /\/(p|reel|reels|tv|stories)\// : IS_TT ? /\/(video|photo)\// : IS_X ? /\/status\/\d+/ : IS_FB ? /\/(posts|photos?|videos|reel)\b|fbid=/ : IS_PIN ? /\/pin\// : IS_PIXIV ? /\/artworks\// : null;
      if (!open || !open.test(at)) return null;
      try {
        if (IS_IG) {
          const ref = igRef(null), info = ref && (await igInfo(ref));
          if (info) return info.items.map((it) => { const thumb = it.images[0] && it.images[0].url; return it.video ? { url: it.video[0].url, thumb, video: true } : { url: thumb, thumb }; }).filter((x) => x.url);
        }
        // situs lain: mulai dari foto terbesar yang terlihat, lalu ambil seluruh isi galerinya
        let main = null, area = 0;
        for (const im of document.images) {
          const r = im.getBoundingClientRect(), a = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
          if (a > area && usable(im)) { main = im; area = a; }
        }
        const g = main && (await galleryFor(main));
        return g && g.items.length ? g.items.map((it) => ({ url: it.url, thumb: it.thumb || it.url, video: it.kind !== 'image' })) : null;
      } catch (e) { return null; }
    },
    list() {
      const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 100 && r.height > 70 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
      const rectOfEl = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
      const out = [], used = new Set();
      for (const a of document.querySelectorAll('a[href]')) {
        if (!seen(a) || used.has(a.href) || tileOf(a) !== a) continue;
        const media = a.querySelector('img,video');
        if (!media) continue;
        used.add(a.href);
        panelItems.set(a.href, { url: a.href });
        out.push({ key: a.href, thumb: media.tagName === 'IMG' ? media.currentSrc || media.src : thumbOf(media), title: clean(media.alt || a.title || a.textContent || '').slice(0, 90), duration: 0, rect: rectOfEl(a) });
      }
      for (const v of collectVideos()) {
        if (!seen(v) || tileOf(v) || !(v.currentSrc || v.src || v.poster || v.readyState)) continue;
        const key = 'v:' + (vkey(v) || out.length);
        panelItems.set(key, { v });
        const st = ensureV(v); if (st.status === 'checking' && !st.running) checkVideo(v, st).catch(() => {});
        const title = clean(String(getCaption(v) || '')).slice(0, 90) || [findAuthor(v), pageTitle()].filter(Boolean).join(' - ').slice(0, 90);
        out.unshift({ key, thumb: thumbOf(v), title, duration: isFinite(v.duration) ? v.duration : 0, rect: rectOfEl(v) });
      }
      return out;
    },
    async qualities(key) {
      const it = panelItems.get(key); if (!it) return [];
      const res = it.url ? await linkSources(it.url) : await qualitiesOf(it.v);
      return Promise.all(res.video.map(async (o) => {
        const dur = it.v && isFinite(it.v.duration) ? it.v.duration : 0;
        let size = o.size || 0;
        if (!size && o.kind === 'file' && /^https?:/.test(o.url)) size = (await send({ type: 'size', url: o.url })).size || 0;
        if (size < 102400) size = 0; // jawaban server yang terlalu kecil bukan ukuran videonya
        const est = !size && o.bw ? o.bw * dur / 8 : 0;
        return { label: ([o.height ? o.height + 'p' : '', o.label].filter(Boolean).join(' ') || optLabel(o)[0]) + (size ? ' · ' + fmtSize(size) : est ? ' · ±' + fmtSize(est) : ''), size: size || est };
      }));
    },
    async download(key, q, trim) {
      const it = panelItems.get(key); if (!it) return;
      if (it.url) { if (!(await downloadLinked(it.url, { q, trim }))) await lastResort(it.url, { trim }); return; }
      const v = it.v;
      await warmOwner(v);
      if (q < 0 && !trim) {
        const c = panelRes.get(v), o = c && c.key === vkey(v) && !thumbPost(v) && !IS_IG && !IS_FB && pickByQuality(c.res.video);
        return o ? doDownload(videoJob(o, { el: v, author: c.res.author }, v)) : videoMain(null, v); // kualitas sudah dicek: langsung mulai
      }
      const res = await qualitiesOf(v), o = q < 0 ? pickByQuality(res.video) : res.video[q];
      if (!o) return lastResort(location.href, { trim });
      return doDownload(Object.assign(videoJob(o, { el: v }, v), trim ? { trim } : {}));
    },
    async music(key, trim) {
      const it = panelItems.get(key); if (!it) return;
      if (it.url) { if (!(await downloadLinked(it.url, { mp3: true, trim }))) await lastResort(it.url, { mp3: true, trim }); return; }
      const v = it.v; await warmOwner(v);
      const res = await qualitiesOf(v);
      if (!res.video.length && !res.audio.length) return lastResort(location.href, { mp3: true, trim });
      return doDownload(Object.assign(audioJob('mp3', res, { el: v }, v), trim ? { trim } : {}));
    }
  };
})();
