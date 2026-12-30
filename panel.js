// MiDownloader - content script (tanpa library luar)
(() => {
  // ================================================================== konstanta & util umum
  const IMG_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)(?:[?#]|$)/i;
  const ATTR_NAME = /(src|url|orig|lazy|image|img|full|large|zoom|bg|background|poster)/i;
  const BIG_ATTR = ['data-large', 'data-full', 'data-zoom-image', 'data-original-src', 'data-large-file', 'data-orig-file'];
  const JUNK = /(sprite|favicon|emoji|avatar|logo|icon|blank|spacer|pixel|1x1|loading|placeholder|tracking|beacon|(?<![a-z])ads?[-_/.])/i;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clip = (s, max) => s.length <= max ? s : s.slice(0, max - 61).trim() + ' … ' + s.slice(-58).trim();
  const sanitize = v => {
    const s = String(v).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\\/:*?"<>|~\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
    const x = (s.match(/\.(pdf|zip|jpe?g|png|gif|webp|avif|bmp|svg)$/i) || [''])[0];
    return clip(s.slice(0, s.length - x.length), 150) + x;
  };
  const { LOGO, LOGO_LIGHT, ICONS, CSS } = window.__miStyle;
  const ic = (n, s = 18) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  const canvasIds = new WeakMap(); let canvasSeq = 0;
  const canvasUrl = c => { if (!canvasIds.has(c)) canvasIds.set(c, ++canvasSeq); return 'canvas:' + canvasIds.get(c); };
  const canvasEls = new Map();

  function* deepAll(root, cap = { n: 0 }) {
    for (const el of root.querySelectorAll('*')) {
      if (cap.n++ > 30000) return;
      if (el.id === '__mipdf_host' || el.id === 'midownloader-host') continue;
      yield el;
      if (el.shadowRoot) yield* deepAll(el.shadowRoot, cap);
    }
  }
  const looksImg = v => typeof v === 'string' && v.length < 2500 && !/\s/.test(v.trim()) && (IMG_EXT.test(v) || /^data:image\//i.test(v));
  const looksUrlish = v => typeof v === 'string' && v.length < 2500 && /^(https?:)?\/\/|^\//.test(v.trim()) && !/\s/.test(v.trim());
  function largestSrcset(s) {
    if (!s) return null;
    let best = null, bw = -1;
    s.split(/,\s+/).forEach(part => {
      const [u, d] = part.trim().split(/\s+/);
      const w = d ? parseFloat(d) : 1;
      if (u && w >= bw) { best = u; bw = w; }
    });
    return best;
  }

  // Satu fungsi pencari gambar, dipakai frame utama maupun frame anak
  const scripted = new Set();
  // "siap" = gambar besar sudah benar-benar dimuat dan tidak ada gambar yang masih menunggu di-scroll
  function domReady() {
    let good = 0;
    for (const im of document.images) {
      const cur = im.currentSrc || im.src || '';
      if (!cur || (cur.startsWith('data:') && cur.length < 3000)) {
        if ([...im.attributes].some(a => /^data-/.test(a.name) && looksImg(a.value)) && im.getBoundingClientRect().width >= 150) return false;
      } else if (im.complete && im.naturalWidth >= 300 && im.naturalHeight >= 300) good++;
    }
    return good >= 3;
  }
  function collectDoc(doc, add, o) {
    const base = doc.baseURI;
    const fromAttrs = el => {
      const out = [];
      for (const a of el.attributes) {
        if (a.name === 'src' || a.name === 'srcset' || a.name === 'alt' || a.name === 'class' || a.name === 'id') continue;
        if (!/^data-/.test(a.name) && !/^(poster)$/.test(a.name)) continue;
        if (/srcset/i.test(a.name)) { const u = largestSrcset(a.value); if (u && (looksImg(u) || looksUrlish(u))) out.push(u); }
        else if (looksImg(a.value) || (ATTR_NAME.test(a.name) && looksUrlish(a.value))) out.push(a.value.trim());
      }
      return out;
    };
    for (const el of deepAll(doc)) {
      const tag = el.tagName;
      if (tag === 'IMG') {
        const cur = el.currentSrc || el.src || '';
        const loaded = el.complete && el.naturalWidth > 0;
        const lazy = fromAttrs(el);
        const isPh = !cur || (cur.startsWith('data:') && cur.length < 3000) || (lazy.length > 0 && JUNK.test(cur));
        let u = cur, shown = cur;
        if (isPh && lazy.length) { u = lazy[0]; shown = lazy[0]; }
        if (o.hiRes) {
          const a = el.closest && el.closest('a');
          let big = null;
          for (const k of BIG_ATTR) { const v = el.getAttribute(k); if (v && !/\s/.test(v)) { big = v; break; } }
          if (!big && a && a.href && IMG_EXT.test(a.href)) big = a.href;
          if (!big) big = largestSrcset(el.getAttribute('srcset')) || largestSrcset(el.getAttribute('data-srcset'));
          if (big) u = big;
        }
        const r = o.remote ? { width: 0, height: 0 } : el.getBoundingClientRect();
        const known = loaded && u === cur;
        const an = el.closest && el.closest('a');
        const cx = !o.remote && r.width > 0 ? (r.left + r.width / 2) / Math.max(1, innerWidth) : null;
        add(u, { w: known ? el.naturalWidth : 0, h: known ? el.naturalHeight : 0, rw: r.width, rh: r.height, el, thumb: shown || u, kind: 'img', link: an && an.getAttribute('href') ? an.href : '', cx }, base);
      } else if (tag === 'CANVAS') {
        if (el.width < 60 || el.height < 60) continue;
        const u = canvasUrl(el); canvasEls.set(u, el);
        add(u, { w: el.width, h: el.height, rw: el.clientWidth, rh: el.clientHeight, el, thumb: null, kind: 'canvas' }, base);
      } else if (tag === 'NOSCRIPT' && !o.ready) {
        const m = (el.textContent || '').matchAll(/<img[^>]+(?:src|data-src)=["']([^"']+)["']/gi);
        for (const x of m) add(x[1], { w: 0, h: 0, rw: 0, rh: 0, el, thumb: null, kind: 'script' }, base);
      } else if (tag !== 'SCRIPT' && tag !== 'STYLE' && tag !== 'HEAD' && tag !== 'HTML' && tag !== 'BODY') {
        const r = o.remote ? { width: 100, height: 100 } : el.getBoundingClientRect();
        const cs = o.remote ? '' : getComputedStyle(el).backgroundImage;
        if (cs && cs !== 'none' && r.width >= 40 && r.height >= 40) {
          for (const m of cs.matchAll(/url\((['"]?)(.*?)\1\)/g)) add(m[2], { w: 0, h: 0, rw: r.width, rh: r.height, el, thumb: null, kind: 'bg' }, base);
        }
        if (!o.ready && el.attributes.length > 1) for (const u of fromAttrs(el)) add(u, { w: 0, h: 0, rw: r.width, rh: r.height, el, thumb: null, kind: 'bg' }, base);
        const st = el.getAttribute('style');
        if (st && st.includes('url(')) for (const m of st.matchAll(/url\((['"]?)(.*?)\1\)/g)) add(m[2], { w: 0, h: 0, rw: r.width, rh: r.height, el, thumb: null, kind: 'bg' }, base);
      }
    }
  }
  // "Deteksi mendalam": gambar yang URL-nya ada di kode halaman (JSON/script/noscript) walau belum dimuat
  function deepScanHtml(doc, add) {
    const html = doc.documentElement.outerHTML.replace(/\\\//g, '/');
    const seen = new Set();
    const push = u => {
      u = u.replace(/\\u0026/g, '&').replace(/\\\//g, '/').replace(/&amp;/g, '&');
      if (seen.size > 700 || seen.has(u) || JUNK.test(u)) return;
      seen.add(u);
      add(u, { w: 0, h: 0, rw: 0, rh: 0, el: null, thumb: null, kind: 'script' }, doc.baseURI);
    };
    for (const m of html.matchAll(/(?:https?:)?(?:\\?\/){2}[^\s"'<>()\\]+(?:\\\/[^\s"'<>()\\]+)*?\.(?:jpe?g|png|webp|gif|avif)(?:\?[^\s"'<>()\\]*)?/gi)) push(m[0]);
    for (const m of html.matchAll(/["'](\/?(?:[\w%~@!$&+,;=:.-]+\/)*[\w%~@!$&+,;=:.-]+\.(?:jpe?g|png|webp|gif|avif)(?:\?[^"'\s<>]*)?)["']/gi)) push(m[1]);
  }

  // ================================================================== dimensi gambar dari header (tanpa unduh penuh)
  const { jpegInfo, parseDims, sniff, buildPdf, buildZip } = window.__miLib;

  // ================================================================== frame anak (iframe lintas-domain)
  function childMode() {
    if (window.__miChild) return;
    window.__miChild = true;
    const send = () => {
      try {
        const found = new Map();
        collectDoc(document, (url, d, base) => {
          try { url = new URL(url, base).href; } catch (e) { return; }
          if (!/^https?:/i.test(url) || found.has(url) || d.kind === 'canvas') return;
          found.set(url, { url, w: d.w, h: d.h, rw: d.rw, rh: d.rh, thumb: d.thumb && /^https?:/i.test(d.thumb) ? d.thumb : null, kind: d.kind });
        }, { hiRes: true });
        if (found.size) chrome.runtime.sendMessage({ type: 'frameItems', items: [...found.values()].slice(0, 400) }).catch(() => {});
      } catch (e) {}
    };
    try { chrome.runtime.onMessage.addListener(m => { if (m && m.type === 'scanFrame') send(); }); } catch (e) {}
    if (document.readyState === 'complete') send(); else window.addEventListener('load', send);
  }
  if (window !== window.top) { childMode(); return; }
  if (window.__miPdfPicker) { window.__miPdfPicker.toggle(); return; }

  const SYNC_DEF = { template: '{platform} {@author} {datetime}', folder: 'MiDownloader', mp3Kbps: 192, showVideo: true, showImage: true, videoMode: 'hover', saveSubs: true, pos: 'top', minImage: 150, blocked: '', saveAs: false, imageFormat: 'original', cardSeconds: 3, timeFormat: 'datetime', dlMode: 'all', useFolder: true, directMode: false, saveCaption: false, maxParallel: 3 };
  const SY = { ...SYNC_DEF };

  // ================================================================== state
  const S = {
    items: [], list: [], numByUrl: new Map(), thumbByUrl: new Map(), meta: new Map(), dims: new Map(), probeFail: new Set(),
    elUrl: new WeakMap(), sprites: new Set(), tiles: new Map(), frameItems: new Map(), remote: new Map(), replace: new Map(), anim: new Set(), curPageNum: 0, crawl: null, animNote: 0,
    canvasThumb: new Map(), gridKey: '', undo: [], redo: [], merges: [], mid: 0, folderWarn: '', lastDlId: null, pages: 1, saver: null,
    selected: [], anchor: null, anchorOn: true, edits: new Map(),
    picker: false, scrolling: false, busy: false, cancel: false, probing: 0, editing: false, dragging: false, tab: 'pick',
    o: {
      lang: /^id/i.test(navigator.language || 'id') ? 'id' : 'en', mode: 'page', focus: 'main', minMain: 200, gifs: true, hiRes: true, deep: true, basket: false,
      wide: false, theme: 'auto', side: 'right', autoClose: false,
      format: 'pdf', useFolder: true, loc: 'downloads', folder: 'MiDownloader', layout: 'title', subName: '', cleanTitle: true, namePattern: '[judul]_[nomor]', startNum: 1,
      crawlSpeed: 'normal',
      page: 'fit', imgFmt: 'orig', quality: 'orig', margin: 0, name: '', pngMode: 'jpeg', limitMB: 0, maxPages: 0,
      filter: 'none', autoTrim: false, tall: 'none', tallPx: 1600, trim: { t: 0, b: 0, l: 0, r: 0 }
    }
  };

  // ================================================================== UI
  const host = document.createElement('div');
  host.id = '__mipdf_host';
  host.setAttribute('popover', 'manual');
  host.style.cssText = 'all:initial;position:fixed;top:0;right:0;z-index:2147483647;margin:0;padding:0;border:0;background:none;overflow:visible;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
  <style>${CSS}</style>
  <div class="panel" id="panel">
    <header>
      <img class="logo" id="logo" src="${LOGO}" alt="MiDownloader" width="149" height="30">
      <span class="sp"></span>
      <button class="ghost sq" id="undo" title="Batalkan langkah pilih terakhir (Ctrl+Z)" disabled>${ic('undo')}</button>
      <button class="ghost sq" id="redo" title="Ulangi langkah yang dibatalkan (Ctrl+Y)" disabled>${ic('redo')}</button>
      <button class="ghost sq" id="mini" title="Kecilkan panel">${ic('min')}</button>
      <button class="ghost sq" id="close" title="Tutup (pilihanmu tetap tersimpan)">${ic('close')}</button>
    </header>
    <div class="tabs">
      <button id="tabPick" class="act">${ic('pick')}<span>Pilih File</span></button>
      <button id="tabSet">${ic('sliders')}<span>Pengaturan</span></button>
    </div>

    <div class="pane show" id="paneP">
      <div class="seg" id="modeSeg">
        <button class="act" data-m="page">${ic('image')}<span>Gambar</span></button>
        <button data-m="video">${ic('film')}<span>Video</span></button>
      </div>

      <div class="tbar" id="vidBar" style="display:none"><button class="tb" id="vAll" title="Pilih semua video">${ic('checks', 17)}</button><button class="tb" id="vNone" title="Batal pilih semua">${ic('close', 17)}</button><button class="tb" id="vReload" title="Muat ulang">${ic('refresh', 17)}</button></div>
      <div id="vidList" style="display:none;flex-direction:column;gap:10px"></div>
      <div class="card2" id="focusCard"><label class="f">Fokus gambar<select id="focus"><option value="main">Konten utama</option><option value="others">Selain konten utama</option><option value="all">Semua gambar</option></select></label></div>

      <div class="card2" id="pickCard">
        <div class="stat" id="count">Mencari gambar…</div>
        <div class="rng" id="rngRow"><span id="rngLbl">Gambar</span><input type="number" id="from" min="1"><span>-</span><input type="number" id="to" min="1"></div>
        <div class="rng" id="gRng" style="display:none"><span id="galN">Gambar</span><input type="number" id="gFrom" min="1"><span>-</span><input type="number" id="gTo" min="1"></div>
        <div class="tbar" id="tools"><button class="tb" id="selAll" title="Pilih semua">${ic('checks', 17)}</button><button class="tb" id="selNone" title="Batal pilih semua">${ic('close', 17)}</button><span id="toolsOth" style="display:contents"><button class="tb" id="rev" title="Balik urutan">${ic('swap', 17)}</button><button class="tb" id="sort" title="Urutkan nomor">${ic('sortnum', 17)}</button></span><button class="tb" id="wake" title="Muat semua gambar (halaman di-scroll sebentar lalu kembali)">${ic('wake', 17)}</button><button class="tb" id="rescan" title="Muat ulang">${ic('refresh', 17)}</button><button class="tb" id="rescan2" title="Scan ulang" style="display:none">${ic('refresh', 17)}</button></div>
        <div class="muted">Tip: tahan <b>Shift</b> lalu klik gambar untuk memilih banyak sekaligus.</div>
        <div id="galExtra" style="display:none"><div class="muted" id="galName"></div></div>
      </div>

      <div id="gGrid"></div>

      <button id="picker" style="display:none"></button><div id="strip" style="display:none"></div>
      <div id="grid" class="grid"></div>

      <div class="card2" id="dlCard" style="display:none"><div class="muted" id="dlEmpty">Belum ada unduhan.</div><select id="dlFilter"><option value="">Semua status</option><option value="antri">Antri</option><option value="proses">Proses</option><option value="selesai">Selesai</option><option value="gagal">Gagal</option></select><div id="dlList"></div><button id="dlRetry" style="display:none"><span>Ulangi yang gagal</span></button></div>

      <div style="display:none"><div class="muted" id="crawlInfo"></div><div style="display:grid;gap:10px"><button class="primary" id="crawlGo">${ic('refresh')}<span>Ambil semua halaman</span></button><button id="crawlStop" style="display:none">${ic('stop')}<span>Hentikan</span></button></div>
        <details>
          <summary>Atur manual</summary>
          <div class="in">
            <label class="f">Alamat halaman, pakai {n} untuk nomor (kosong = otomatis)<input type="text" id="crawlTpl" placeholder="https://situs.com/galeri?page={n}"></label>
            <div class="g2"><label class="f">Dari halaman<input type="number" id="crawlFrom" min="0" value="1"></label><label class="f">Sampai halaman<input type="number" id="crawlTo" min="0" value="10"></label></div>
          </div>
        </details></div>
    </div>

    <div class="pane" id="paneS">
      <div class="card2"><label class="chk"><input type="checkbox" id="ownSite"><span>Khusus web ini<small id="ownHint"></small></span></label></div>
      <div class="seg" id="grpSeg" style="grid-template-columns:1fr 1fr 1fr"><button class="act" data-s="gen">Umum</button><button data-s="img">Gambar</button><button data-s="vid">Video</button></div>
      <div class="card2" data-g="gen">
        <h4>${ic('pencil')}<span>Penamaan file</span></h4>
        <label class="f">Pola nama file<input type="text" id="vtpl" data-k="template" placeholder="{platform} {@author} {datetime}"></label>
        <div class="chips" id="chips"></div>
        <div class="pathbox" id="prevName"></div>
      </div>

      <div class="card2" data-g="gen">
        <h4>${ic('folder')}<span>Lokasi simpan</span></h4>
        <label class="f">Simpan di
          <select id="loc"><option value="downloads">Folder Downloads Chrome (otomatis)</option><option value="custom">Folder pilihan saya (mis. D:\\Gambar)</option></select>
        </label>
        <div id="customBox" style="display:none;gap:10px;flex-direction:column">
          <button id="pickFolder">${ic('folder')}<span>Pilih folder…</span></button>
          <div class="muted" id="locStatus"></div>
        </div>
        <label class="f">Nama folder utama<input type="text" id="folder" placeholder="MiDownloader"></label>
        <label class="chk"><input type="checkbox" id="useFolder" checked><span>Simpan ke folder khusus<small>Matikan = langsung ke Downloads tanpa folder baru.</small></span></label>
        <div class="pathbox" id="pathPrev"></div>
      </div>

      <div class="card2" data-g="gen">
        <h4>${ic('download')}<span>File unduhan</span></h4>
        <label class="chk"><input type="checkbox" data-k="saveAs"><span>Tanya lokasi simpan<small>Berlaku untuk tombol unduh dan video.</small></span></label>
        <label class="chk"><input type="checkbox" data-k="saveCaption"><span>Simpan caption sebagai teks</span></label>
        <label class="chk"><input type="checkbox" data-k="directMode"><span>Unduh langsung lewat Chrome<small>Hemat memori untuk file besar.</small></span></label>
        <label class="f">Unduhan bersamaan<select data-k="maxParallel"><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option></select></label>
      </div>

      <div class="card2" data-g="gen">
        <h4>${ic('sliders')}<span>Tampilan &amp; perilaku</span></h4>
        <div class="g2">
          <label class="f">Bahasa<select id="langSel"><option value="id">Indonesia</option><option value="en">English</option></select></label>
          <label class="f">Tema<select id="themeSel"><option value="auto">Ikut sistem</option><option value="light">Terang</option><option value="dark">Gelap</option></select></label>
          <label class="f">Posisi panel<select id="sideSel"><option value="right">Kanan</option><option value="left">Kiri</option></select></label>
          <label class="f">Lebar panel<select id="wideSel"><option value="false">Normal (2 kolom)</option><option value="true">Lebar (3 kolom)</option></select></label>
        </div>
        <label class="chk"><input type="checkbox" id="autoClose"><span>Tutup panel setelah selesai mengunduh</span></label>
        <button id="resetAll"><span>Kembalikan semua pengaturan</span></button>
      </div>
      <div class="card2" data-g="gen">
        <h4>${ic('sliders')}<span>Tombol unduh di halaman</span></h4>
        <div class="g2"><label class="f">Posisi tombol<select data-k="pos"><option value="top">Kanan atas</option><option value="mid">Kanan tengah</option><option value="bottom">Kanan bawah</option></select></label><label class="f">Kartu selesai (detik)<input type="number" data-k="cardSeconds" min="1" max="30"></label></div>
        <button id="resetPos">Kembalikan posisi tombol</button>
        <label class="f">Matikan di situs ini (satu per baris)<textarea data-k="blocked"></textarea></label>
      </div>

      <div class="card2" data-g="gen">
        <h4>${ic('archive')}<span>Cadangan pengaturan</span></h4>
        <div class="g2"><button id="exp">Ekspor</button><button id="imp">Impor</button></div>
        <input type="file" id="impfile" accept="application/json" hidden>
      </div>

      <div class="card2" data-g="img">
        <h4>${ic('image')}<span>Tombol unduh di foto</span></h4>
        <label class="chk"><input type="checkbox" data-k="showImage"><span>Tampilkan tombol di foto</span></label>
        <div class="g2"><label class="f">Format foto<select data-k="imageFormat"><option value="original">Asli</option><option value="jpg">JPG</option><option value="png">PNG</option></select></label><label class="f">Ukuran foto min. (px)<input type="number" data-k="minImage" min="60" max="800"></label></div>
      </div>

      <div class="card2" data-g="img">
        <h4>${ic('folder')}<span>Susunan file dari side bar</span></h4>
        <label class="f">Nama folder judul (kosong = otomatis)<input type="text" id="subName" placeholder="mis. Judul"></label>
        <div class="g2">
          <label class="f">Nama file foto<select id="namePattern"><option value="[nomor]">001.jpg</option><option value="[judul]_[nomor]">Judul_001.jpg</option><option value="[judul] - [nomor]">Judul - 001.jpg</option></select></label>
          <label class="f">Mulai nomor dari<input type="number" id="startNum" min="0" value="1"></label>
        </div>
        <label class="chk"><input type="checkbox" id="cleanTitle" checked><span>Rapikan judul<small>Buang nama situs dan "Halaman 2" dari judul.</small></span></label>
      </div>

      <div class="card2" data-g="img">
        <h4>${ic('image')}<span>Pengaturan gambar</span></h4>
        <label class="f">Format hasil gambar (foto satu-satu, ZIP, gambar panjang)<select id="imgFmt"><option value="orig">Sama seperti asli</option><option value="jpg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select></label>
        <div class="g2">
          <label class="f">Kualitas gambar<select id="quality"><option value="orig">Asli (paling jernih)</option><option value="med">Seimbang (2000 px)</option><option value="small">Hemat (1200 px)</option></select></label>
          <label class="f">PNG / WebP<select id="pngMode"><option value="jpeg">Jadi JPEG (kecil)</option><option value="lossless">Tetap tajam</option></select></label>
        </div>
      </div>

      <div class="card2" data-g="img">
        <h4>${ic('pdf')}<span>Pengaturan PDF</span></h4>
        <div class="g2">
          <label class="f">Halaman PDF<select id="page"><option value="fit">Sesuai gambar</option><option value="a4">A4</option></select></label>
          <label class="f">Margin PDF<select id="margin"><option value="0">Tanpa margin</option><option value="14">5 mm</option><option value="28">10 mm</option></select></label>
        </div>
        <div class="g2">
          <label class="f">Batas ukuran PDF (MB)<input type="number" id="limitMB" min="0" value="0"></label>
          <label class="f">Pecah PDF tiap … hal.<input type="number" id="maxPages" min="0" value="0"></label>
        </div>
      </div>

      <div class="card2" data-g="img">
        <h4>${ic('layers')}<span>Pengambilan gambar</span></h4>
        <div class="g2">
          <label class="f">Kecepatan galeri<select id="crawlSpeed"><option value="slow">Pelan (aman)</option><option value="normal">Normal</option><option value="fast">Cepat</option></select></label>
          <label class="f">Ukuran gambar min. (px)<input type="number" id="minMain" min="0" value="200"></label>
        </div>
        <label class="chk"><input type="checkbox" id="gifs" checked><span>Sertakan GIF animasi<small>Disimpan utuh di ZIP dan foto satu-satu.</small></span></label>
        <label class="chk"><input type="checkbox" id="deep" checked><span>Cari gambar yang belum tampil<small>Temukan gambar dari kode halaman tanpa menggulir.</small></span></label>
        <label class="chk"><input type="checkbox" id="hires" checked><span>Pakai versi paling jernih<small>Ambil ukuran terbesar jika situs menyediakan.</small></span></label>
        <label class="chk"><input type="checkbox" id="basket"><span>Ingat pilihan saat pindah halaman<small>Kumpulkan gambar dari beberapa halaman jadi satu hasil.</small></span></label>
      </div>

      <div class="card2" data-g="vid">
        <h4>${ic('film')}<span>Video</span></h4>
        <label class="chk"><input type="checkbox" data-k="showVideo"><span>Tampilkan tombol di video<small>Muncul saat kursor di atas video.</small></span></label>
        <label class="f">Konten berisi banyak file<select data-k="dlMode"><option value="all">Unduh semua</option><option value="one">Satu yang dilihat</option></select></label>
      </div>

      <div class="card2" data-g="vid">
        <h4>${ic('music')}<span>Musik</span></h4>
        <label class="f">Kualitas MP3<select data-k="mp3Kbps"><option value="128">128 kbps</option><option value="192">192 kbps</option><option value="256">256 kbps</option><option value="320">320 kbps</option></select></label>
      </div>

    </div>

    <div class="dock">
      <div class="bar" id="bar"><div></div></div>
      <div class="msg" id="msg"></div>
      <div class="dockrow">
        <select id="fmt" title="Cara menyimpan">
          <option value="pdf">PDF (satu file)</option>
          <option value="folder">Foto satu-satu</option>
          <option value="zip">ZIP</option>
          <option value="long">Satu gambar panjang</option>
        </select>
        <button class="primary" id="make" disabled>${ic('download')}<span id="makeTxt">Unduh</span></button>
        <button class="primary" id="vidGo" style="display:none" disabled>${ic('download')}<span>Pilih video</span></button>
        <button id="listBtn" title="Daftar unduhan">${ic('list')}</button>
      </div>
      <button id="cancel" style="display:none">${ic('stop')}<span>Batal</span></button>
    </div>
  </div>
  <div id="hl" style="position:fixed;pointer-events:none;border:3px solid #0eadcd;background:rgba(14,173,205,.18);display:none;z-index:1;border-radius:3px"></div>
  <div id="tags"></div>
  <div class="modal" id="ed"><div class="panel mbox" id="edPanel" style="width:min(1180px,97vw);height:auto;border:1px solid var(--line)">
    <div class="mhead"><b id="edTitle">Edit gambar</b><div class="g2" style="min-width:300px"><button id="edCancel"><span>Batal</span></button><button class="primary" id="edOk">${ic('check')}<span>Simpan</span></button></div></div>
    <div class="mmain">
      <div class="stagewrap"><div class="stage" id="stage"><canvas id="edCv"></canvas><div id="cropbox"></div></div></div>
      <div class="side">
        <div class="pills" id="edMode"><button data-m="crop" class="act">Potong</button><button data-m="erase">Hapus area</button></div>
        <div id="exactBox"><div class="muted" id="edSize" style="margin-bottom:6px"></div><div class="g2">
          <label class="f">X<input type="text" inputmode="numeric" id="ex" autocomplete="off"></label><label class="f">Y<input type="text" inputmode="numeric" id="ey" autocomplete="off"></label>
          <label class="f">Lebar<input type="text" inputmode="numeric" id="ew" autocomplete="off"></label><label class="f">Tinggi<input type="text" inputmode="numeric" id="eh" autocomplete="off"></label></div></div>
        <div id="eraseBox" style="display:none"><div class="muted" style="margin-bottom:6px">Geser pita merah ke bagian yang mau dibuang, lalu tekan Hapus. Sisanya disatukan.</div>
          <div class="pills" id="eraseDir"><button data-d="h" title="Buang pita mendatar, atas dan bawah disatukan">Horizontal</button><button data-d="v" title="Buang pita tegak, kiri dan kanan disatukan">Vertikal</button></div>
          <div class="g2" style="margin-top:8px"><button class="primary" id="eraseDo"><span>Hapus area merah</span></button><button id="eraseUndo"><span>Urungkan</span></button></div></div>
        <div id="ratioBox"><div class="muted" style="margin-bottom:6px">Bentuk potongan</div>
          <div class="pills" id="ratios"><button data-r="0" class="act">Bebas</button><button data-r="1">1:1</button><button data-r="0.75">3:4</button><button data-r="1.3333">4:3</button><button data-r="0.7071">A4</button><button data-r="1.7778">16:9</button></div></div>
        <div class="g2"><button id="rotL">${ic('rotl', 16)}<span>Putar kiri</span></button><button id="rotR">${ic('rotr', 16)}<span>Putar kanan</span></button></div>
        <button id="edUndo" style="display:none" title="Buang hasil edit, kembali ke gambar asli"><span>Batal edit (kembali asli)</span></button>
        <button id="edReset"><span>Reset potongan &amp; area</span></button>
        <button id="edCopy" title="Terapkan potongan yang sama (proporsional) ke semua gambar terpilih"><span>Terapkan ke semua terpilih</span></button>
        <div class="msg" id="edMsg"></div>
      </div>
    </div>
  </div></div>`;
  document.documentElement.appendChild(host);
  try { host.showPopover(); } catch (e) {}
  const $ = id => root.getElementById(id);
  ['keydown', 'keyup', 'keypress'].forEach(t => host.addEventListener(t, e => e.stopPropagation()));
  // klik di panel tidak diteruskan ke skrip iklan halaman; tab iklan yang tetap terbuka ditutup oleh background
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'touchstart', 'touchend'].forEach(t => host.addEventListener(t, e => e.stopPropagation()));
  ['pointerdown', 'click'].forEach(t => host.addEventListener(t, () => { try { const p = chrome.runtime.sendMessage({ type: 'panelClick' }); if (p && p.catch) p.catch(() => {}); } catch (e) {} }, true));
  function bumpTop() {
    // dialog modal membuat seisi halaman "inert"; panel pindah ke dalam dialog/elemen layar penuh agar tetap bisa dipakai
    try {
      const t = document.querySelector('dialog:modal') || (document.fullscreenElement && !/^(VIDEO|IMG|CANVAS|IFRAME)$/.test(document.fullscreenElement.tagName) ? document.fullscreenElement : null);
      const want = t || document.documentElement;
      if (host.parentNode !== want) want.appendChild(host);
      host.hidePopover(); host.showPopover();
    } catch (e) { try { host.showPopover(); } catch (e2) {} }
  }

  // ================================================================== pencarian & pengukuran
  const normUrl = (u, base) => { try { return new URL(u, base).href; } catch (e) { return null; } };
  function rescan() {
    if (!S.busy && !S.editing && S.postKey && S.postKey !== pageKey()) loadPost();
    if (!S.busy && !S.editing && !S.o.basket && resetIfMoved()) { S.movedAt = Date.now(); detect(); }
    const found = new Map();
    let seq = 0; const base0 = (S.curPageNum || 0) * 1e6;
    const add = (url, d, base) => {
      const orig = url;
      url = d.kind === 'canvas' ? url : normUrl(url, base);
      if (!url || S.sprites.has(url)) return;
      if (S.replace.has(url)) { d = { ...d, w: 0, h: 0, thumb: d.thumb || url }; url = S.replace.get(url); }
      if (!/^(https?:|blob:|canvas:)/i.test(url) && !(/^data:image\//i.test(url) && url.length > 400)) return;
      if (d.el) S.elUrl.set(d.el, url);
      const th = d.thumb && d.thumb !== url ? normUrl(d.thumb, base) : null;
      const cur = found.get(url);
      if (!cur) found.set(url, { url, thumb: th || url, w: d.w || 0, h: d.h || 0, rw: d.rw || 0, rh: d.rh || 0, el: d.el, kind: d.kind, link: d.link || '', cx: d.cx == null ? null : d.cx, ord: d.ord != null ? d.ord : (d.far ? 1e12 : base0) + seq++ });
      else {
        if ((d.w || 0) * (d.h || 0) > cur.w * cur.h) { cur.w = d.w; cur.h = d.h; }
        if (!cur.el && d.el) { cur.el = d.el; if (th) cur.thumb = th; }
        if (cur.kind === 'script' && d.kind !== 'script') cur.kind = d.kind;
      }
    };
    const ready = domReady();
    const o = { hiRes: S.o.hiRes, ready };
    collectDoc(document, add, o);
    document.querySelectorAll('iframe').forEach(f => { try { if (f.contentDocument) collectDoc(f.contentDocument, add, o); } catch (e) {} });
    if (S.o.deep && !ready) { try { deepScanHtml(document, (u, d, base) => { const n = normUrl(u, base); if (n) scripted.add(n); add(u, d, base); }); } catch (e) {} }
    // buang tambahan dari kode yang sempat masuk saat halaman belum selesai
    if (ready) S.selected = S.selected.filter(u => found.has(u) || !scripted.has(u));
    for (const it of S.remote.values()) add(it.url, { w: 0, h: 0, rw: 0, rh: 0, el: null, thumb: it.thumb, kind: it.kind, link: it.link, ord: it.ord }, location.href);
    for (const fi of S.frameItems.values()) for (const it of fi) add(it.url, { w: it.w, h: it.h, rw: it.rw, rh: it.rh, el: null, thumb: it.thumb, kind: it.kind, far: true }, location.href);
    // sesaat setelah pindah halaman, gambar lama yang sudah hilang dari halaman dilepas
    if (!S.o.basket && Date.now() - (S.movedAt || 0) < 8000) S.selected = S.selected.filter(u => found.has(u) || u.startsWith('merge:'));
    for (const u of S.selected) if (!found.has(u)) found.set(u, { url: u, thumb: (S.meta.get(u) || {}).thumb || u, w: 0, h: 0, rw: 0, rh: 0, el: null, kind: 'basket', ord: 2e12 + seq++ });
    for (const it of found.values()) {
      const dm = S.dims.get(it.url);
      if ((!it.w || !it.h) && dm) { it.w = dm.w; it.h = dm.h; }
      if (it.kind === 'canvas' && !S.canvasThumb.has(it.url)) makeCanvasThumb(it);
      if (it.kind === 'canvas') it.thumb = S.canvasThumb.get(it.url) || '';
      S.thumbByUrl.set(it.url, it.thumb);
    }
    if (S.post) S.post.forEach((p, n) => {
      if (p.video) return;
      const it = found.get(p.url) || { url: p.url, thumb: p.thumb, w: 0, h: 0, rw: 0, rh: 0, el: null, kind: 'img', link: '', ord: n };
      it.postN = n; const dm = S.dims.get(p.url); if (dm) { it.w = dm.w; it.h = dm.h; }
      found.set(p.url, it); S.thumbByUrl.set(p.url, p.thumb);
    });
    S.items = [...found.values()];
    if (S.remote.size) S.items.sort((x, y) => x.ord - y.ord);
    queueProbes();
    render();
  }
  function makeCanvasThumb(it) {
    try {
      const c = canvasEls.get(it.url); if (!c) return;
      const k = Math.min(1, 240 / Math.max(c.width, c.height)), t = document.createElement('canvas');
      t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k));
      t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
      S.canvasThumb.set(it.url, t.toDataURL('image/jpeg', 0.6));
    } catch (e) { S.canvasThumb.set(it.url, ''); }
  }
  const probeQueue = []; let probeRunning = 0, probeRenderTimer = null;
  function queueProbes() {
    for (const it of S.items) {
      if ((it.w && it.h) || S.dims.has(it.url) || S.probeFail.has(it.url) || it.kind === 'canvas' || it.queued) continue;
      it.queued = true; probeQueue.push(it.url);
    }
    pumpProbes();
  }
  async function pumpProbes() {
    while (probeRunning < 6 && probeQueue.length) {
      const url = probeQueue.shift(); probeRunning++; S.probing = probeQueue.length + probeRunning;
      probeDims(url).then(d => { if (d) S.dims.set(url, d); else S.probeFail.add(url); }).catch(() => S.probeFail.add(url))
        .finally(() => {
          probeRunning--; S.probing = probeQueue.length + probeRunning;
          const it = S.items.find(i => i.url === url); if (it) { it.queued = false; const dm = S.dims.get(url); if (dm) { it.w = dm.w; it.h = dm.h; } }
          clearTimeout(probeRenderTimer); probeRenderTimer = setTimeout(() => { if (!S.dragging && !S.editing) render(); }, 250);
          pumpProbes();
        });
    }
  }
  async function readHead(url) {
    if (/^(blob:|data:)/i.test(url)) { const r = await fetch(url); return new Uint8Array(await (await r.blob()).slice(0, 131072).arrayBuffer()); }
    try {
      const r = await fetch(url, { credentials: 'include', headers: { Range: 'bytes=0-131071' } });
      if (r.ok) {
        const rd = r.body.getReader(), chunks = []; let n = 0;
        while (n < 131072) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; }
        rd.cancel().catch(() => {});
        const out = new Uint8Array(Math.min(n, 131072)); let o = 0;
        for (const c of chunks) { const t = c.subarray(0, out.length - o); out.set(t, o); o += t.length; if (o >= out.length) break; }
        return out;
      }
    } catch (e) {}
    const res = await bg({ type: 'probe', url, referrer: location.href });
    if (res && res.ok) return b64ToBytes(res.b64);
    throw new Error('probe gagal');
  }
  const viaImg = url => new Promise(res => { const im = new Image(); const t = setTimeout(() => res(null), 15000); im.onload = () => { clearTimeout(t); res({ w: im.naturalWidth, h: im.naturalHeight }); }; im.onerror = () => { clearTimeout(t); res(null); }; im.src = url; });
  async function probeDims(url) {
    try { const head = await readHead(url); if (isAnimated(head, sniff(head))) S.anim.add(url); const d = parseDims(head); if (d && d.w && d.h) return d; } catch (e) {}
    try { const bmp = await createImageBitmap(new Blob([await getBytes(url)])); const d = { w: bmp.width, h: bmp.height }; bmp.close(); return d; } catch (e) { return viaImg(url); }
  }

  // Gambar utama = kelompok gambar berpiksel paling besar (pemisahan Otsu pada log luas)
  const JUNK_MAIN = /(logo|favicon|sprite|avatar|emoji|badge|icon[s]?[-_./])/i;
  function otsuSet(cands) {
    if (cands.length <= 3) return new Set(cands.map(i => i.url));
    const v = cands.map(i => ({ u: i.url, l: Math.log(i.w * i.h) })).sort((a, b) => a.l - b.l), n = v.length;
    let best = -1, at = 0;
    const pre = [0]; v.forEach((x, k) => pre.push(pre[k] + x.l));
    for (let k = 1; k < n; k++) {
      const m0 = pre[k] / k, m1 = (pre[n] - pre[k]) / (n - k), bt = (k / n) * ((n - k) / n) * (m1 - m0) ** 2;
      if (bt > best) { best = bt; at = k; }
    }
    const m0 = pre[at] / at, m1 = (pre[n] - pre[at]) / (n - at);
    if (Math.exp(m1 - m0) < 2.2) return new Set(cands.map(i => i.url));
    return new Set(v.slice(at).map(x => x.u));
  }
  // gambar utama biasanya ada di tengah halaman; ikon/sidebar di pinggir dibuang
  function centeredOnly(keep) {
    const withCx = S.items.filter(i => keep.has(i.url) && i.cx != null);
    const centered = withCx.filter(i => Math.abs(i.cx - 0.5) <= 0.28);
    if (centered.length < 2 || centered.length < withCx.length * 0.5) return keep;
    const areas = centered.map(i => i.w * i.h).sort((x, y) => x - y), med = areas[Math.floor(areas.length / 2)] || 0;
    const out = new Set(keep);
    for (const i of withCx) if (Math.abs(i.cx - 0.5) > 0.28 && i.w * i.h < med * 0.5) out.delete(i.url); // sidebar yang lebih kecil dari gambar utama
    return out;
  }
  function mainKeep() {
    const sel = new Set(S.selected), gallery = G.thumbs, minS = gallery ? 100 : (S.o.minMain || 0);
    const known = S.items.filter(i => i.w && i.h && Math.min(i.w, i.h) >= minS && !(JUNK_MAIN.test(i.url) && i.w * i.h < 400000));
    let keep = otsuSet(known);
    if (!gallery) keep = centeredOnly(keep);
    if (S.o.gifs) {
      for (const i of S.items) if ((/\.gif(?:[?#]|$)/i.test(i.url) || S.anim.has(i.url)) && i.w && i.h && Math.min(i.w, i.h) >= 200 && (!i.link || sameOrigin(i.link, location.href))) keep.add(i.url);
    }
    return keep;
  }
  const mkey = id => 'merge:' + id;
  const ord = m => m.rev ? m.keys.slice().reverse() : m.keys;
  function virtual(m) {
    const its = ord(m).map(k => S.items.find(i => i.url === k) || { url: k, thumb: k, w: (S.dims.get(k) || {}).w, h: (S.dims.get(k) || {}).h });
    const ok = its.every(i => i.w && i.h), W = Math.max(...its.map(i => i.w || 0)), H = Math.max(...its.map(i => i.h || 0));
    const w = !ok ? 0 : m.dir === 'v' ? W : its.reduce((a, i) => a + Math.round(i.w * H / i.h), 0);
    const h = !ok ? 0 : m.dir === 'v' ? its.reduce((a, i) => a + Math.round(i.h * W / i.w), 0) : H;
    return { url: mkey(m.id), merged: m, parts: its, w, h, kind: 'img', link: '' };
  }
  function applyMerges(list) {
    list = list.filter(i => !String(i.url).startsWith('merge:'));
    if (!S.merges.length) return list;
    const have = new Set(list.map(i => i.url)); let out = list.slice();
    for (const m of S.merges) {
      if (!m.keys.every(k => have.has(k))) continue;
      const at = out.findIndex(i => m.keys.includes(i.url));
      out = out.filter(i => !m.keys.includes(i.url)); out.splice(at, 0, virtual(m));
    }
    return out;
  }
  const mergeHTML = (parts, dir) => { const ok = parts.every(p => p.w && p.h), ar = ok ? (dir === 'v' ? Math.max(...parts.map(p => p.w)) / parts.reduce((a, p) => a + p.h * Math.max(...parts.map(q => q.w)) / p.w, 0) : parts.reduce((a, p) => a + p.w * Math.max(...parts.map(q => q.h)) / p.h, 0) / Math.max(...parts.map(p => p.h))) : 0.7; return ar; };
  function mergedPreview(parts, dir, srcOf) {
    const W = Math.max(...parts.map(p => p.w || 0)), H = Math.max(...parts.map(p => p.h || 0)), ok = parts.every(p => p.w && p.h);
    const ar = !ok ? 0.7 : dir === 'v' ? W / parts.reduce((a, p) => a + p.h * W / p.w, 0) : parts.reduce((a, p) => a + p.w * H / p.h, 0) / H;
    return `<div class="mg"><div class="mgi ${dir}" style="aspect-ratio:${ar}">${parts.map(p => { const r = ok ? (dir === 'v' ? p.h / p.w : p.w / p.h) : 1; return `<img style="flex:${r} 1 0" ${srcOf ? srcOf(p) : `src="${esc(p.thumb || p.url)}"`}>`; }).join('')}</div></div>`;
  }
  const mjHTML = (l, r) => (l ? `<button class="mj l" data-mj="-1" title="Gabung dengan gambar sebelumnya">${ic('chevL', 16)}</button>` : '') + (r ? `<button class="mj r" data-mj="1" title="Gabung dengan gambar berikutnya">${ic('chevR', 16)}</button>` : '');
  function decorateMj(box, sel) { const cs = [...box.querySelectorAll(sel)]; cs.forEach((c, i) => { c.querySelectorAll('.mj').forEach(x => x.remove()); c.insertAdjacentHTML('beforeend', mjHTML(i > 0, i < cs.length - 1)); }); }
  const mergedCtl = dir => `<div class="mgb"><button data-e="1" title="Edit / potong gambar gabungan">${ic('pencil', 15)}</button><button data-md="1" title="Ganti arah gabungan (vertikal / horizontal)">${ic(dir === 'v' ? 'rows' : 'cols', 15)}</button><button data-mr="1" title="Balik urutan gabungan (yang di atas pindah ke bawah)">${ic('swap', 15)}</button><button data-mu="1" title="Pisahkan lagi">${ic('split', 15)}</button></div>`;
  function computeList() {
    const raw = computeList0();
    return applyMerges(dropExtras(raw));
  }
  // cover tidak ikut halaman
  const isCover = it => {
    if (/(^|[\/_.-])(cover|poster)s?([\/_.-]|$)/i.test(it.url.split('?')[0])) return true;
    for (let el = it.el, n = 0; el && el.classList && n < 3; el = el.parentElement, n++)
      if ([el.id, ...el.classList].some(t => /(^|[-_])(cover|poster)([-_]|$)/i.test(t) && !/^(object|bg|background)-/i.test(t))) return true;
    return false;
  };
  function dropExtras(list) {
    if (S.o.focus !== 'main') return list;
    const locked = new Set([...S.merges.flatMap(m => m.keys), ...S.selected]), plain = list.filter(i => !isCover(i));
    return plain.length >= 5 ? list.filter(i => !isCover(i) || locked.has(i.url)) : list;
  }

  function computeList0() {
    const sel = new Set(S.selected), f = S.o.focus;
    S.merges.forEach(m => m.keys.forEach(k => sel.add(k)));
    let out;
    if (S.post && f === 'main') return S.items.filter(i => i.postN !== undefined).sort((x, y) => x.postN - y.postN);
    if (G.thumbs && f === 'main') return [];
    if (f === 'all') out = S.items.slice();
    else { const keep = mainKeep(); out = f === 'others' ? S.items.filter(i => !keep.has(i.url) || sel.has(i.url)) : S.items.filter(i => keep.has(i.url) || sel.has(i.url)); }
    // pada galeri, thumbnail konten utama diwakili daftar gambar penuh di atas
    return G.thumbs ? out.filter(i => !G.thumbOf.has(i.url) && !G.lazy.has(i.link)) : out;
  }

  // ================================================================== bytes, pesan ke background
  function b64ToBytes(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  async function bg(msg) {
    try {
      if (!chrome.runtime || !chrome.runtime.id) throw new Error('Extension context invalidated');
      return await chrome.runtime.sendMessage(msg);
    } catch (e) {
      if (/context invalidated/i.test(String(e && e.message)) || !(chrome.runtime && chrome.runtime.id)) throw new Error('Ekstensi baru di-reload. Muat ulang halaman ini lalu buka lagi.');
      throw e;
    }
  }
  // selama mengunduh, tombol Batal memutus penantian saat itu juga
  const getBytes = async (url) => {
    while (S.busy && S.paused && !S.cancel) await sleep(300);
    return S.busy && S.cancelled ? Promise.race([loadBytes(url), S.cancelled]) : loadBytes(url);
  };
  async function loadBytes(url) {
    if (url.startsWith('canvas:')) {
      const c = canvasEls.get(url);
      const blob = c && await new Promise(r => { try { c.toBlob(r, 'image/png'); } catch (e) { r(null); } });
      if (!blob) throw new Error('canvas tidak bisa dibaca (dilindungi)');
      return new Uint8Array(await blob.arrayBuffer());
    }
    try { const r = await fetch(url, { credentials: 'include' }); if (r.ok) return new Uint8Array(await r.arrayBuffer()); } catch (e) {}
    if (/^https?:/i.test(url)) {
      const res = await bg({ type: 'fetch', url, referrer: location.href });
      if (res && res.ok) {
        if (!res.big) return b64ToBytes(res.b64);
        const out = new Uint8Array(res.size); let off = 0;
        for (let i = 0; i < res.chunks; i++) { const r = await bg({ type: 'chunk', token: res.token, i }); if (!r || !r.ok) throw new Error('data gambar kedaluwarsa, coba unduh lagi'); const u = b64ToBytes(r.b64); out.set(u, off); off += u.length; }
        bg({ type: 'free', token: res.token }).catch(() => {});
        return out;
      }
    }
    const it = S.items.find(i => i.url === url);
    if (it && it.el && it.el.tagName === 'IMG') {
      try {
        const c = document.createElement('canvas'); c.width = it.el.naturalWidth; c.height = it.el.naturalHeight;
        c.getContext('2d').drawImage(it.el, 0, 0);
        const blob = await new Promise(r => c.toBlob(r, 'image/png'));
        if (blob) return new Uint8Array(await blob.arrayBuffer());
      } catch (e) {}
    }
    throw new Error(S.noPerm ? 'akses situs belum diizinkan: klik ikon ekstensi lalu pilih Izinkan' : 'tidak bisa mengambil gambar');
  }
  const bytesCache = new Map();
  async function cachedBytes(url) {
    if (bytesCache.has(url)) return bytesCache.get(url);
    const b = await getBytes(url);
    bytesCache.set(url, b);
    if (bytesCache.size > 6) bytesCache.delete(bytesCache.keys().next().value);
    return b;
  }

  // ================================================================== render panel
  function say(text, cls = '') { const m = $('msg'); m.textContent = text; m.className = 'msg ' + cls; }
  S.known = new Set();
  S.jobs = new Map();
  function render() {
    S.list = computeList();
    S.numByUrl = new Map(S.list.map((i, k) => [i.url, k + 1]));
    if (!S.selFocus) S.selFocus = S.o.focus;
    let base = S.list;
    if (S.o.focus !== S.selFocus) { const f = S.o.focus; S.o.focus = S.selFocus; base = computeList(); S.o.focus = f; }
    const baseKey = base === S.list ? '' : base.map(i => i.url).join(' ');
    const key = baseKey + S.list.map(i => i.url + (i.merged ? i.merged.dir + (i.merged.rev ? 'r' : '') : '')).join('\n');
    if (key !== S.gridKey) {
      S.gridKey = key;
      $('rngLbl').textContent = `Gambar 1-${S.list.length}`;
      if (!S.touched) { S.selected = []; base.forEach(i => setSel(i.url, true)); }
      else if (S.autoSel !== false && !S.restored) base.forEach(i => {
        if (i.merged || S.known.has(i.url) || S.selected.includes(i.url)) return;
        const n = S.numByUrl.get(i.url), at = n ? S.selected.findIndex(u => S.numByUrl.get(u) > n) : -1;
        setSel(i.url, true); if (at >= 0) S.selected.splice(at, 0, S.selected.pop());
      });
      base.forEach(i => S.known.add(i.url)); if (base.length) S.restored = false;
      $('from').value = 1; $('to').value = S.list.length;
      const thumbsOnly = !S.list.length && S.items.some(i => i.link);
      $('grid').innerHTML = S.list.length ? S.list.map((i, k) =>
        `<div class="card" data-u="${esc(i.url)}">${i.merged ? mergedPreview(i.parts, i.merged.dir) : i.thumb ? `<img src="${esc(i.thumb)}" loading="lazy">` : '<div class="empty">(tanpa pratinjau)</div>'}<span class="badge"></span><span class="num">${k + 1}</span>${i.merged ? mergedCtl(i.merged.dir) : `<button class="ed" data-e="1" title="Edit / potong gambar ini">${ic('pencil', 14)}<span>Edit</span></button>`}<span class="dim">${i.w ? `${i.w}×${i.h}` : '…'}</span></div>`
      ).join('') : `<div class="empty" style="grid-column:1/-1">${S.probing ? 'Mengukur gambar…' : thumbsOnly ? 'Hanya ada gambar kecil. Coba pilih <b>Semua gambar</b> di Fokus gambar.' : 'Belum ada gambar besar. Scroll halamannya sekali, lalu klik <b>Muat ulang</b> di Alat lainnya, atau ubah Fokus gambar.'}</div>`;
      decorateMj($('grid'), '.card');
    } else {
      root.querySelectorAll('#grid .card').forEach((c, k) => { const i = S.list[k]; const d = c.querySelector('.dim'); if (d && i) d.textContent = i.w ? `${i.w}×${i.h}` : '…'; });
    }
    paintSel();
  }
  const FMT_LABEL = { pdf: 'PDF', zip: 'ZIP', folder: 'foto', long: 'gambar panjang' };
  function paintSel() {
    const idx = new Map(S.selected.map((u, k) => [u, k]));
    root.querySelectorAll('#grid .card').forEach(c => {
      const k = idx.get(c.dataset.u), e = S.edits.get(c.dataset.u);
      c.classList.toggle('sel', k !== undefined);
      c.classList.toggle('edited', !!e);
      c.querySelector('.badge').textContent = k !== undefined ? k + 1 : '';
      const ed = c.querySelector('.ed span'); if (ed) ed.textContent = e ? 'Diedit' : 'Edit';
    });
    const hidden = S.items.length - S.list.length, f = S.o.focus;
    if (!(G.thumbs && f !== 'others')) $('count').textContent = `${S.list.length} gambar ${f === 'main' ? 'utama' : f === 'others' ? 'lainnya' : 'ditemukan'} · ${S.selected.length} dipilih` + (f === 'main' && hidden > 0 ? ` · ${hidden} disembunyikan` : '') + (S.probing ? ` · mengukur ${S.probing}…` : '');
    const n = S.selected.length;
    $('make').disabled = S.busy || !n;
    $('makeTxt').textContent = n ? `Unduh ${n}` : 'Pilih gambar';
    $('undo').disabled = !S.undo.length; $('redo').disabled = !S.redo.length; updMerge();
    if (typeof updatePath === 'function') updatePath();
    if (G.thumbs) { paintGal(); if (S.o.focus === 'all') paintPreview(); }
    applyPreviews(); drawTags(); schedulePersist();
  }

  // ---- pratinjau hasil edit (potong / putar) di daftar gambar
  const editThumbs = new Map();
  async function srcBytes(url) {
    if (!S.busy) S.cancel = false;
    if (url.startsWith('merge:')) return composeMerge(url, true);
    return G.lazy.has(url) || G.thumbOf.has(url) ? jobBytes(url) : cachedBytes(url);
  }
  function applyEdit(src, sw, sh, e) {
    const r = applyCuts(e.rot ? rotated(src, sw, sh, e.rot) : src, e.rot % 180 ? sh : sw, e.rot % 180 ? sw : sh, e.cuts), rw = r.width, rh = r.height;
    const x = clamp(Math.round(e.fx * rw), 0, rw - 1), y = clamp(Math.round(e.fy * rh), 0, rh - 1);
    const w = clamp(Math.round(e.fw * rw), 1, rw - x), h = clamp(Math.round(e.fh * rh), 1, rh - y);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(r, x, y, w, h, 0, 0, w, h);
    return c;
  }
  function editSig(key) {
    if (!key.startsWith('merge:')) return S.edits.has(key) ? JSON.stringify(S.edits.get(key)) : '';
    const m = S.merges.find(x => mkey(x.id) === key); if (!m) return '';
    const own = S.edits.get(key), parts = m.keys.map(k => S.edits.get(k));
    return own || parts.some(Boolean) ? JSON.stringify([own, parts, m.dir, !!m.rev]) : '';
  }
  async function makeEditThumb(key) {
    const bytes = await srcBytes(key), e = S.edits.get(key);
    if (sniff(bytes).type === 'gif') { const g = await editGif(bytes, key, 360); return { data: URL.createObjectURL(new Blob([g.data], { type: 'image/gif' })), w: g.w, h: g.h }; }
    const d = await decode(bytes);
    const full = e ? applyEdit(d.src, d.w, d.h, e) : d.src;
    const w = e ? full.width : d.w, h = e ? full.height : d.h, k = Math.min(1, 480 / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(full, 0, 0, c.width, c.height);
    if (d.src.close) d.src.close();
    return { data: c.toDataURL('image/jpeg', 0.85), w, h };
  }
  function applyPreviews() {
    root.querySelectorAll('#grid .card, #gGrid .gc').forEach(el => {
      const key = el.dataset.u || (el.dataset.mid ? mkey(el.dataset.mid) : entryUrl(+el.dataset.n)); if (!key) return;
      const sig = editSig(key), dim = el.querySelector('.dim'), ed = el.querySelector('.ed span');
      let ov = el.querySelector('img.evw');
      el.classList.toggle('edited', !!sig);
      if (ed) ed.textContent = sig ? 'Diedit' : 'Edit';
      if (!sig) { if (ov) ov.remove(); if (dim && dim.dataset.o) { dim.textContent = dim.dataset.o; delete dim.dataset.o; } return; }
      let t = editThumbs.get(key);
      if (!t || t.sig !== sig) {
        if (t && /^blob:/.test(t.data || '')) URL.revokeObjectURL(t.data);
        t = { sig }; editThumbs.set(key, t);
        makeEditThumb(key).then(r => { Object.assign(t, r); applyPreviews(); }).catch(err => say('Pratinjau edit gagal: ' + err.message, 'warn'));
      }
      if (!t.data) return;
      if (!ov) { ov = document.createElement('img'); ov.className = 'evw'; el.appendChild(ov); }
      if (ov.src !== t.data) ov.src = t.data;
      if (dim) { if (!dim.dataset.o) dim.dataset.o = dim.textContent; dim.textContent = `${t.w}×${t.h}`; }
    });
  }

  // ================================================================== pemilihan
  function setSel(url, on) {
    const k = S.selected.indexOf(url);
    if (on && k < 0) { S.selected.push(url); S.meta.set(url, { title: document.title, pageUrl: location.href, thumb: S.thumbByUrl.get(url) || '' }); }
    else if (!on && k >= 0) S.selected.splice(k, 1);
  }
  const state = () => ({ s: S.selected.slice(), p: [...G.pick], r: !!G.rev, m: JSON.parse(JSON.stringify(S.merges)) });
  function snap() { S.undo.push(state()); S.redo.length = 0; if (S.undo.length > 50) S.undo.shift(); }
  function clickItem(url, shift) {
    S.touched = true;
    snap();
    const n = S.numByUrl.get(url);
    if (shift && S.anchor && S.numByUrl.has(S.anchor) && n) {
      const a = S.numByUrl.get(S.anchor), lo = Math.min(a, n), hi = Math.max(a, n);
      for (let i = lo; i <= hi; i++) setSel(S.list[i - 1].url, S.anchorOn);
    } else { const on = !S.selected.includes(url); setSel(url, on); S.anchor = url; S.anchorOn = on; }
    paintSel();
  }
  function selectRange() {
    const n = S.list.length; if (!n) return;
    let a = Math.min(n, Math.max(1, +$('from').value || 1)), b = Math.min(n, Math.max(1, +$('to').value || n));
    $('from').value = a; $('to').value = b; if (a > b) [a, b] = [b, a];
    snap(); S.autoSel = false; S.selected = []; for (let i = a; i <= b; i++) setSel(S.list[i - 1].url, true);
    S.touched = true; paintSel();
  }
  ['from', 'to'].forEach(id => $(id).addEventListener('change', selectRange));
  $('grid').addEventListener('mousedown', e => { if (e.shiftKey) e.preventDefault(); });
  function mergeAct(e, id) {
    const t = e.target.closest('[data-md],[data-mu],[data-mr]'); if (!t) return false;
    e.stopImmediatePropagation(); e.preventDefault();
    const m = S.merges.find(x => String(x.id) === String(id)); if (!m) return true;
    snap();
    if (t.dataset.mr) { m.rev = !m.rev; S.edits.delete(mkey(m.id)); }
    else if (t.dataset.md) { m.dir = m.dir === 'v' ? 'h' : 'v'; S.edits.delete(mkey(m.id)); }
    else { S.merges = S.merges.filter(x => x !== m); const at = S.selected.indexOf(mkey(m.id)); if (at >= 0) S.selected.splice(at, 1, ...m.keys); G.pick = new Set([...G.pick]); G.sig = ''; }
    if (G.thumbs && S.o.focus !== 'others') { G.sig = ''; paintPreview(); }
    S.gridKey = ''; render(); return true;
  }
  // gabung dengan gambar di sebelahnya; urutan mengikuti posisi di daftar (yang kiri/atas selalu pertama)
  function mergeNb(card, d) {
    if (S.busy) return;
    if (card.closest('#gGrid')) {
      const cs = [...$('gGrid').querySelectorAll('.gc')], i = cs.indexOf(card), nb = cs[i + d]; if (!nb) return;
      const us = (d > 0 ? [card, nb] : [nb, card]).map(c => { const k = entryUrl(+c.dataset.n), m = mergeOfKey(k); return { keys: m ? ord(m) : [k], m, n: +c.dataset.n }; });
      const keys = us.flatMap(u => u.keys), old = new Set(us.map(u => u.m).filter(Boolean)), dir = (us.find(u => u.m) || { m: { dir: 'v' } }).m.dir;
      snap(); S.merges = S.merges.filter(m => !old.has(m));
      S.merges.push({ id: ++S.mid, keys, dir });
      const picked = us.some(u => G.pick.has(u.n));
      G.pick = new Set([...G.pick].filter(n => !keys.includes(entryUrl(n)))); if (picked) G.pick.add(us[0].n);
      G.touched = true; G.sig = ''; paintPreview();
    } else {
      const i = S.list.findIndex(x => x.url === card.dataset.u), nb = S.list[i + d]; if (i < 0 || !nb) return;
      const pair = d > 0 ? [S.list[i], nb] : [nb, S.list[i]], keys = pair.flatMap(x => x.merged ? ord(x.merged) : [x.url]);
      const dir = (pair.find(x => x.merged) || { merged: { dir: 'v' } }).merged.dir, old = new Set(pair.filter(x => x.merged).map(x => x.merged.id));
      snap(); S.merges = S.merges.filter(m => !old.has(m.id));
      const m = { id: ++S.mid, keys, dir }; S.merges.push(m);
      const was = pair.some(x => S.selected.includes(x.url)), at = Math.min(...pair.map(x => { const k = S.selected.indexOf(x.url); return k < 0 ? 1e9 : k; }));
      S.selected = S.selected.filter(u => !pair.some(x => x.url === u));
      if (was) S.selected.splice(Math.min(at, S.selected.length), 0, mkey(m.id));
      S.touched = true; S.gridKey = ''; render();
    }
  }
  const onMj = e => { const b = e.target.closest('[data-mj]'); if (!b) return; e.stopImmediatePropagation(); e.preventDefault(); mergeNb(b.closest('.card,.gc'), +b.dataset.mj); };
  $('grid').addEventListener('click', onMj, true); $('gGrid').addEventListener('click', onMj, true);
  $('grid').addEventListener('click', e => { const c = e.target.closest('.card'); if (c && c.dataset.u.startsWith('merge:')) mergeAct(e, c.dataset.u.slice(6)); }, true);
  $('gGrid').addEventListener('click', e => { const c = e.target.closest('.gc'); if (c && c.dataset.mid) mergeAct(e, c.dataset.mid); }, true);
  $('grid').addEventListener('click', e => {
    const c = e.target.closest('.card'); if (!c) return;
    if (e.target.closest('[data-e]')) { openEditor(c.dataset.u); return; }
    clickItem(c.dataset.u, e.shiftKey);
  });
  $('strip').addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (x) { snap(); S.selected.splice(+x.dataset.x, 1); paintSel(); } });
  $('strip').addEventListener('dblclick', e => { const c = e.target.closest('.chip'); if (c) openEditor(S.selected[+c.dataset.k]); });
  let dragK = null;
  $('strip').addEventListener('dragstart', e => { const c = e.target.closest('.chip'); if (c) { dragK = +c.dataset.k; S.dragging = true; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'x'); } });
  $('strip').addEventListener('dragend', () => { S.dragging = false; dragK = null; paintSel(); });
  $('strip').addEventListener('dragover', e => { const c = e.target.closest('.chip'); if (c && dragK !== null) { e.preventDefault(); c.classList.add('over'); } });
  $('strip').addEventListener('dragleave', e => { const c = e.target.closest('.chip'); if (c) c.classList.remove('over'); });
  $('strip').addEventListener('drop', e => {
    const c = e.target.closest('.chip'); if (!c || dragK === null) return;
    e.preventDefault();
    snap(); const [m] = S.selected.splice(dragK, 1); S.selected.splice(+c.dataset.k, 0, m); dragK = null; S.dragging = false; paintSel();
  });
  $('rev').onclick = () => { snap(); if (gm()) { G.rev = !G.rev; paintPick(); } else { S.selected.reverse(); paintSel(); } };
  $('sort').onclick = () => { snap(); if (gm()) { G.rev = false; paintPick(); } else { S.selected.sort((a, b) => (S.numByUrl.get(a) || 1e9) - (S.numByUrl.get(b) || 1e9)); paintSel(); } };
  function reloadPreviews() {
    root.querySelectorAll('#grid img, #gGrid img').forEach(im => {
      const o = im.dataset.o || im.getAttribute('src'); delete im.dataset.h;
      if (!o || /^data:/.test(o) || im.closest('.gc.ot') === null && im.closest('#gGrid')) return;
      im.removeAttribute('src'); setTimeout(() => { im.src = o; }, 30);
    });
    if (G.thumbs) { G.full.clear(); G.sig = ''; $('gGrid').innerHTML = ''; paintPreview(); }
  }
  $('rescan').onclick = () => { askFrames(); S.gridKey = ''; rescan(); reloadPreviews(); say('Memuat ulang…'); };
  $('close').onclick = () => hide();
  $('mini').onclick = () => { $('panel').classList.toggle('mini'); $('mini').innerHTML = ic($('panel').classList.contains('mini') ? 'plus' : 'min'); };
  function askFrames() { try { bg({ type: 'askFrames' }).catch(() => {}); } catch (e) {} }

  // ================================================================== pilih langsung di halaman + nomor di tiap gambar
  const PICKER_HTML = $('picker').innerHTML;
  const hl = $('hl');
  const inHost = e => e.composedPath().includes(host);
  function findItem(el) {
    let u = S.elUrl.get(el);
    if (!u) { rescan(); u = S.elUrl.get(el); }
    return u && S.items.find(i => i.url === u) ? { url: u, el } : null;
  }
  function imageAt(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el === host || host.contains(el)) continue;
      if (el.tagName === 'IMG' || el.tagName === 'CANVAS') return findItem(el);
      const bgi = getComputedStyle(el).backgroundImage;
      if (bgi && bgi !== 'none' && /url\(/.test(bgi)) return findItem(el);
    }
    return null;
  }
  function onMove(e) {
    if (!S.picker || inHost(e)) { hl.style.display = 'none'; return; }
    const it = imageAt(e.clientX, e.clientY);
    if (!it) { hl.style.display = 'none'; return; }
    const r = it.el.getBoundingClientRect();
    Object.assign(hl.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderColor: S.selected.includes(it.url) ? '#22c55e' : '#0eadcd' });
  }
  function onBlock(e) {
    if (!S.picker || S.hidden || inHost(e)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === 'click') { const it = imageAt(e.clientX, e.clientY); if (it) clickItem(it.url, e.shiftKey); }
  }
  const BLOCK = ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'auxclick', 'contextmenu', 'dragstart', 'selectstart'];
  BLOCK.forEach(t => window.addEventListener(t, onBlock, true));
  window.addEventListener('mousemove', onMove, true);
  let tagRaf = null;
  function drawTags() {
    const box = $('tags');
    if (!S.picker) { box.innerHTML = ''; return; }
    let h = '';
    for (const it of S.list) {
      if (!it.el || it.el.ownerDocument !== document || !it.el.getBoundingClientRect) continue;
      const r = it.el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight || r.width < 30 || r.height < 30) continue;
      const k = S.selected.indexOf(it.url);
      h += `<div class="tag ${k >= 0 ? 'on' : ''}" style="left:${Math.round(r.left + 6)}px;top:${Math.round(Math.max(r.top, 0) + 6)}px">#${S.numByUrl.get(it.url)}${k >= 0 ? ' · ' + (k + 1) : ''}</div>`;
    }
    box.innerHTML = h;
  }
  const onScrollTags = () => { if (S.picker) { cancelAnimationFrame(tagRaf); tagRaf = requestAnimationFrame(drawTags); } };
  window.addEventListener('scroll', onScrollTags, true);
  window.addEventListener('resize', onScrollTags);
  $('picker').onclick = () => {
    S.picker = !S.picker;
    $('picker').classList.toggle('on', S.picker);
    $('picker').innerHTML = S.picker ? '<b>Mode klik gambar aktif</b><br><span class="muted">Klik gambar di halaman (Shift+klik = rentang). Klik tombol ini lagi untuk selesai.</span>' : PICKER_HTML;
    if (!S.picker) hl.style.display = 'none';
    if (S.picker) { $('panel').classList.add('mini'); rescan(); }
    drawTags();
  };

  // ================================================================== decode & editor potong
  function loadImg(blob) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(blob), im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); res(im); };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('format gambar tidak dikenali')); };
      im.src = url;
    });
  }
  async function decode(u8) {
    const kind = sniff(u8);
    if (kind.type === 'other') {
      const head = new TextDecoder().decode(u8.subarray(0, 300)).trim().toLowerCase();
      if (head.startsWith('<!doctype html') || head.startsWith('<html')) throw new Error('server mengirim halaman HTML, bukan gambar');
    }
    const dm = parseDims(u8), px = dm ? dm.w * dm.h : 0;
    if (px > 150e6) throw new Error(`gambar terlalu besar (${Math.round(px / 1e6)} MP) untuk diproses ulang; pakai Kualitas "Asli" tanpa edit`);
    let src;
    if (kind.type === 'svg') src = await loadImg(new Blob([u8], { type: 'image/svg+xml' }));
    else {
      try {
        if (px > 60e6) { const k = Math.sqrt(60e6 / px); src = await createImageBitmap(new Blob([u8]), { resizeWidth: Math.round(dm.w * k), resizeHeight: Math.round(dm.h * k), resizeQuality: 'medium' }); }
        else src = await createImageBitmap(new Blob([u8]));
      } catch (e) { src = await loadImg(new Blob([u8])); }
    }
    return { src, w: src.width || src.naturalWidth || 1000, h: src.height || src.naturalHeight || 1000, type: kind.type };
  }
  function rotated(src, sw, sh, rot) {
    const w = rot % 180 ? sh : sw, h = rot % 180 ? sw : sh;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.translate(w / 2, h / 2); x.rotate(rot * Math.PI / 180); x.drawImage(src, -sw / 2, -sh / 2);
    return c;
  }

  // ---- hapus area: buang pita mendatar/tegak lalu satukan sisanya
  function applyCuts(src, w, h, cuts) {
    let cur = src;
    for (const k of cuts || []) {
      const hor = k.d === 'h', size = hor ? h : w, p = Math.round(k.a * size), q = Math.round(k.b * size), rest = size - (q - p);
      if (rest < 1 || q <= p) continue;
      const c = document.createElement('canvas'); c.width = hor ? w : rest; c.height = hor ? rest : h;
      const x = c.getContext('2d');
      if (hor) { if (p) x.drawImage(cur, 0, 0, w, p, 0, 0, w, p); if (q < h) x.drawImage(cur, 0, q, w, h - q, 0, p, w, h - q); }
      else { if (p) x.drawImage(cur, 0, 0, p, h, 0, 0, p, h); if (q < w) x.drawImage(cur, q, 0, w - q, h, p, 0, w - q, h); }
      cur = c; w = c.width; h = c.height;
    }
    if (cur.width === undefined || cur.width !== w) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(cur, 0, 0); return c; }
    return cur;
  }

  // ---- GIF animasi: baca tiap frame, edit, lalu susun lagi
  function readGif(u) {
    let p = 13; const W = u[6] | u[7] << 8, H = u[8] | u[9] << 8, frames = [];
    const table = n => { const t = u.subarray(p, p + n * 3); p += n * 3; return t; };
    const gct = u[10] & 128 ? table(2 << (u[10] & 7)) : null;
    const blocks = () => { const parts = []; let len = 0; while (p < u.length && u[p]) { parts.push(u.subarray(p + 1, p + 1 + u[p])); len += u[p]; p += u[p] + 1; } p++; const out = new Uint8Array(len); let o = 0; for (const b of parts) { out.set(b, o); o += b.length; } return out; };
    let gce = {}, loop = null;
    while (p < u.length) {
      const b = u[p++];
      if (b === 0x21) {
        const label = u[p++], data = blocks();
        if (label === 0xF9) gce = { dispose: data[0] >> 2 & 7, delay: data[1] | data[2] << 8, tr: data[0] & 1 ? data[3] : -1 };
        if (label === 0xFF && data.length >= 14 && data[11] === 1) loop = data[12] | data[13] << 8;
      } else if (b === 0x2C) {
        const x = u[p] | u[p + 1] << 8, y = u[p + 2] | u[p + 3] << 8, w = u[p + 4] | u[p + 5] << 8, h = u[p + 6] | u[p + 7] << 8, f = u[p + 8]; p += 9;
        const ct = f & 128 ? table(2 << (f & 7)) : gct, min = u[p++];
        frames.push({ x, y, w, h, interlace: f & 64, ct, min, data: blocks(), ...gce }); gce = {};
      } else break;
    }
    return { W, H, frames, loop };
  }
  function unlzw(min, data, n) {
    const out = new Uint8Array(n), clear = 1 << min, pre = new Int32Array(4096), suf = new Uint8Array(4096), stack = new Uint8Array(4097);
    let size = min + 1, next = clear + 2, prev = -1, first = 0, bits = 0, acc = 0, i = 0, o = 0;
    while (o < n) {
      while (bits < size) { if (i >= data.length) return out; acc |= data[i++] << bits; bits += 8; }
      let code = acc & ((1 << size) - 1); acc >>>= size; bits -= size;
      if (code === clear) { size = min + 1; next = clear + 2; prev = -1; continue; }
      if (code === clear + 1) break;
      if (prev < 0) { out[o++] = first = code; prev = code; continue; }
      const got = code; let sp = 0;
      if (code >= next) { stack[sp++] = first; code = prev; }
      while (code >= clear) { stack[sp++] = suf[code]; code = pre[code]; }
      first = code; stack[sp++] = first;
      while (sp && o < n) out[o++] = stack[--sp];
      if (next < 4096) { pre[next] = prev; suf[next] = first; next++; if (next === (1 << size) && size < 12) size++; }
      prev = got;
    }
    return out;
  }
  function lzw(px, out) {
    let size = 9, next = 258, acc = 0, bits = 0; const dict = new Map(), buf = [];
    const flush = () => { if (!buf.length) return; out.push(buf.length); for (const b of buf) out.push(b); buf.length = 0; };
    const put = c => { acc |= c << bits; bits += size; while (bits >= 8) { buf.push(acc & 255); acc >>>= 8; bits -= 8; if (buf.length === 255) flush(); } };
    out.push(8); put(256);
    let cur = px[0];
    for (let i = 1; i < px.length; i++) {
      const k = cur << 8 | px[i], hit = dict.get(k);
      if (hit !== undefined) { cur = hit; continue; }
      put(cur);
      if (next < 4096) { dict.set(k, next++); if (next > (1 << size) && size < 12) size++; }
      else { put(256); dict.clear(); size = 9; next = 258; }
      cur = px[i];
    }
    put(cur); put(257); if (bits) buf.push(acc & 255); flush(); out.push(0);
  }
  function palette(frames) { // median cut, maksimal 255 warna (indeks 255 = transparan)
    const hist = new Map(), total = frames.reduce((a, f) => a + f.d.length / 4, 0), step = Math.max(1, Math.floor(total / 600000)) * 4;
    for (const f of frames) for (let i = 0; i < f.d.length; i += step) if (f.d[i + 3] > 127) { const k = (f.d[i] >> 3) << 10 | (f.d[i + 1] >> 3) << 5 | f.d[i + 2] >> 3; let e = hist.get(k); if (!e) hist.set(k, e = [0, 0, 0, 0]); e[0] += f.d[i]; e[1] += f.d[i + 1]; e[2] += f.d[i + 2]; e[3]++; }
    let boxes = [[...hist.values()].map(e => [e[0] / e[3], e[1] / e[3], e[2] / e[3], e[3]])];
    while (boxes.length < 255) {
      let best = -1, ch = 0, score = 0;
      boxes.forEach((b, i) => { if (b.length < 2) return; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const e of b) { if (e[c] < lo) lo = e[c]; if (e[c] > hi) hi = e[c]; } const sc = (hi - lo) * Math.sqrt(b.length); if (sc > score) { score = sc; best = i; ch = c; } } });
      if (best < 0) break;
      const b = boxes[best].sort((x, y) => x[ch] - y[ch]), half = b.reduce((a, e) => a + e[3], 0) / 2; let n = 0, i = 0;
      while (i < b.length - 1 && n + b[i][3] <= half) n += b[i++][3];
      boxes.splice(best, 1, b.slice(0, i || 1), b.slice(i || 1));
    }
    return boxes.filter(b => b.length).map(b => { let r = 0, g = 0, bl = 0, n = 0; for (const e of b) { r += e[0] * e[3]; g += e[1] * e[3]; bl += e[2] * e[3]; n += e[3]; } return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)]; });
  }
  async function* gifFrames(g) {
    const screen = document.createElement('canvas'); screen.width = g.W; screen.height = g.H;
    const sx = screen.getContext('2d', { willReadFrequently: true });
    let n = 0;
    for (const f of g.frames) {
      const idx = unlzw(f.min, f.data, f.w * f.h), before = sx.getImageData(0, 0, g.W, g.H), img = sx.createImageData(f.w, f.h);
      img.data.set(sx.getImageData(f.x, f.y, f.w, f.h).data);
      let row = 0;
      for (const [start, step] of f.interlace ? [[0, 8], [4, 8], [2, 4], [1, 2]] : [[0, 1]]) for (let y = start; y < f.h; y += step, row++) for (let x = 0; x < f.w; x++) {
        const c = idx[row * f.w + x]; if (c === f.tr) continue;
        const o = (y * f.w + x) * 4; img.data[o] = f.ct[c * 3]; img.data[o + 1] = f.ct[c * 3 + 1]; img.data[o + 2] = f.ct[c * 3 + 2]; img.data[o + 3] = 255;
      }
      sx.putImageData(img, f.x, f.y);
      yield { screen, delay: f.delay || 0 };
      if (f.dispose === 2) sx.clearRect(f.x, f.y, f.w, f.h); else if (f.dispose === 3) sx.putImageData(before, 0, 0);
      if (++n % 8 === 0) await new Promise(r => setTimeout(r));
    }
  }
  async function editGif(u8, url, max) {
    const g = readGif(u8), edit = S.edits.get(url), t = S.o.trim;
    const out = []; let fw = 0, fh = 0, mem = 0;
    for await (const { screen, delay } of gifFrames(g)) {
      let src = screen;
      if (edit) src = applyEdit(screen, g.W, g.H, edit);
      else if (t.t || t.b || t.l || t.r) src = applyEdit(screen, g.W, g.H, { rot: 0, fx: t.l / g.W, fy: t.t / g.H, fw: (g.W - t.l - t.r) / g.W, fh: (g.H - t.t - t.b) / g.H });
      fw = src.width; fh = src.height;
      const k = max && Math.max(fw, fh) > max ? max / Math.max(fw, fh) : 1, w = Math.max(1, Math.round(fw * k)), h = Math.max(1, Math.round(fh * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h; const cx = c.getContext('2d', { willReadFrequently: true });
      cx.filter = FILTERS[S.o.filter] || 'none'; cx.drawImage(src, 0, 0, w, h);
      out.push({ d: cx.getImageData(0, 0, w, h).data, w, h, delay });
      if ((mem += w * h * 4) > 7e8) throw new Error('GIF terlalu besar untuk diedit');
    }
    if (!out.length) throw new Error('GIF tidak bisa dibaca');
    return { data: await encodeGif(out, g.loop), w: fw, h: fh };
  }
  async function encodeGif(out, loop) {
    const pal = palette(out), near = new Int16Array(32768).fill(-1), W = out[0].w, H = out[0].h;
    const pick = (r, gg, b) => { const k = (r >> 3) << 10 | (gg >> 3) << 5 | b >> 3; if (near[k] < 0) { let best = 0, bd = 1e9; pal.forEach((p, i) => { const d = (p[0] - r) ** 2 * 3 + (p[1] - gg) ** 2 * 4 + (p[2] - b) ** 2 * 2; if (d < bd) { bd = d; best = i; } }); near[k] = best; } return near[k]; };
    const clear = out.some(f => { for (let i = 3; i < f.d.length; i += 4) if (f.d[i] < 128) return true; return false; });
    const bytes = [], le = n => bytes.push(n & 255, n >> 8 & 255), str = t2 => { for (const ch of t2) bytes.push(ch.charCodeAt(0)); };
    str('GIF89a'); le(W); le(H); bytes.push(0xF7, 0, 0);
    for (let i = 0; i < 256; i++) bytes.push(...(pal[i] || [0, 0, 0]));
    if (loop !== null) { bytes.push(0x21, 0xFF, 11); str('NETSCAPE2.0'); bytes.push(3, 1); le(loop); bytes.push(0); }
    let last = null;
    for (const f of out) {
      const px = new Uint8Array(W * H);
      for (let i = 0; i < px.length; i++) px[i] = f.d[i * 4 + 3] < 128 ? 255 : pick(f.d[i * 4], f.d[i * 4 + 1], f.d[i * 4 + 2]);
      let send = px;
      if (!clear && last) send = px.map((v, i) => v === last[i] ? 255 : v); // hanya bagian yang berubah
      last = px;
      bytes.push(0x21, 0xF9, 4, (clear ? 2 : 1) << 2 | 1); le(f.delay); bytes.push(255, 0);
      bytes.push(0x2C); le(0); le(0); le(W); le(H); bytes.push(0);
      lzw(send, bytes);
      await new Promise(r => setTimeout(r));
    }
    bytes.push(0x3B);
    return new Uint8Array(bytes);
  }

  const ED = { mode: 'crop', cuts: [], band: null, bandDir: 'h', bandTouched: false, url: null, src: null, sw: 0, sh: 0, rot: 0, cv: null, w: 0, h: 0, crop: null, scale: 1, ratio: 0, drag: null };
  const edOpen = () => $('ed').style.display === 'flex';
  async function openEditor(url, num) {
    S.editing = true;
    $('ed').style.display = 'flex';
    $('edTitle').textContent = `Edit gambar #${num || S.numByUrl.get(url) || ''}`;
    ED.url = url; ED.src = null; ED.cv = null; ED.crop = null; const req = ED.req = (ED.req || 0) + 1;
    $('edOk').disabled = $('edCopy').disabled = true; $('cropbox').style.display = 'none'; $('edCv').width = $('edCv').height = 0;
    $('edMsg').textContent = 'Memuat gambar...'; $('edMsg').className = 'msg';
    try {
      const d = await decode(await srcBytes(url));
      if (req !== ED.req || !edOpen()) return;
      ED.src = d.src; ED.sw = d.w; ED.sh = d.h;
    } catch (e) { $('edMsg').textContent = 'Gagal memuat: ' + e.message; $('edMsg').className = 'msg err'; return; }
    const e = S.edits.get(url);
    $('edUndo').style.display = e ? '' : 'none';
    ED.rot = e ? e.rot : 0; ED.ratio = 0;
    root.querySelectorAll('#ratios button').forEach(b => b.classList.toggle('act', b.dataset.r === '0'));
    ED.cuts = e && e.cuts ? e.cuts.map(c => ({ ...c })) : [];
    buildRot(); setEdMode('crop');
    ED.crop = e && (e.fw < 1 || e.fh < 1) ? { x: Math.round(e.fx * ED.w), y: Math.round(e.fy * ED.h), w: Math.round(e.fw * ED.w), h: Math.round(e.fh * ED.h) } : null;
    layoutEd(); $('edMsg').textContent = ''; $('edOk').disabled = $('edCopy').disabled = false;
  }
  function buildRot() {
    ED.cv = applyCuts(rotated(ED.src, ED.sw, ED.sh, ED.rot), ED.rot % 180 ? ED.sh : ED.sw, ED.rot % 180 ? ED.sw : ED.sh, ED.cuts);
    ED.w = ED.cv.width; ED.h = ED.cv.height;
  }
  function normCrop() {
    const c = ED.crop; if (!c) return;
    c.x = clamp(Math.round(c.x), 0, ED.w - 1); c.y = clamp(Math.round(c.y), 0, ED.h - 1);
    c.w = clamp(Math.round(c.w), 1, ED.w - c.x); c.h = clamp(Math.round(c.h), 1, ED.h - c.y);
  }
  // kotak potong selalu terlihat; dianggap "tanpa potongan" selama belum disentuh
  function centerRatio() { if (!ED.ratio) return; const w = Math.max(1, Math.round(Math.min(ED.w, ED.h * ED.ratio))), h = Math.max(1, Math.round(w / ED.ratio)); ED.crop = { x: Math.round((ED.w - w) / 2), y: Math.round((ED.h - h) / 2), w, h }; normCrop(); }
  function autoCrop() { ED.crop = { x: 0, y: 0, w: ED.w, h: ED.h }; centerRatio(); }
  const isFull = c => !c || (c.x === 0 && c.y === 0 && c.w === ED.w && c.h === ED.h);
  function layoutEd() {
    if (!ED.crop) autoCrop();
    const maxW = Math.max(280, Math.min(1180, innerWidth * 0.97) - 340), maxH = Math.max(240, innerHeight * 0.97 - 130);
    const s = Math.min(maxW / ED.w, maxH / ED.h, 1.5);
    ED.scale = s;
    const cv = $('edCv'); cv.width = Math.max(1, Math.round(ED.w * s)); cv.height = Math.max(1, Math.round(ED.h * s));
    cv.getContext('2d').drawImage(ED.cv, 0, 0, cv.width, cv.height);
    $('edSize').textContent = `Ukuran asli: ${ED.w} × ${ED.h} px`;
    syncCrop();
  }
  function syncCrop() {
    const erase = ED.mode === 'erase', c = erase ? ED.band : ED.crop, s = ED.scale, b = $('cropbox');
    b.className = erase ? 'er-' + ED.bandDir : '';
    $('ex').disabled = $('ew').disabled = erase && ED.bandDir === 'h';
    $('ey').disabled = $('eh').disabled = erase && ED.bandDir === 'v';
    $('edSize').textContent = `Ukuran asli: ${ED.w} × ${ED.h} px`;
    if (!c) { b.style.display = 'none'; $('ex').value = 0; $('ey').value = 0; $('ew').value = ED.w; $('eh').value = ED.h; return; }
    b.style.display = 'block';
    Object.assign(b.style, { left: c.x * s - 2 + 'px', top: c.y * s - 2 + 'px', width: c.w * s + 4 + 'px', height: c.h * s + 4 + 'px' });
    if (!b.firstChild) {
      const pos = { nw: [0, 0], n: [.5, 0], ne: [1, 0], e: [1, .5], se: [1, 1], s: [.5, 1], sw: [0, 1], w: [0, .5] };
      for (const [k, [px, py]] of Object.entries(pos)) {
        const i = document.createElement('i'); i.dataset.h = k;
        i.style.cssText = `left:calc(${px * 100}% - ${7.5 + 4 * px - 2}px);top:calc(${py * 100}% - ${7.5 + 4 * py - 2}px);cursor:${k}-resize`;
        b.appendChild(i);
      }
    }
    $('ex').value = c.x; $('ey').value = c.y; $('ew').value = c.w; $('eh').value = c.h;
    $('edSize').textContent = `Ukuran asli: ${ED.w} × ${ED.h} px`;
  }
  function fitRatio(c, aRight, aBottom) {
    const R = ED.ratio, right = c.x + c.w, bottom = c.y + c.h;
    const maxW = aRight ? right : ED.w - c.x, maxH = aBottom ? bottom : ED.h - c.y;
    const w = Math.max(1, Math.round(Math.min(c.w, maxW, maxH * R))), h = Math.max(1, Math.round(w / R));
    return { x: aRight ? right - w : c.x, y: aBottom ? bottom - h : c.y, w, h };
  }
  function dragTo(hnd, st, dx, dy) {
    let { x, y } = st, r = st.x + st.w, b = st.y + st.h;
    if (hnd === 'move') { x = clamp(st.x + dx, 0, ED.w - st.w); y = clamp(st.y + dy, 0, ED.h - st.h); return { x, y, w: st.w, h: st.h }; }
    if (hnd.includes('w')) x = clamp(st.x + dx, 0, r - 1);
    if (hnd.includes('e')) r = clamp(r + dx, x + 1, ED.w);
    if (hnd.includes('n')) y = clamp(st.y + dy, 0, b - 1);
    if (hnd.includes('s')) b = clamp(b + dy, y + 1, ED.h);
    let c = { x, y, w: r - x, h: b - y };
    if (ED.ratio) { if (hnd === 'n' || hnd === 's') c.w = Math.round(c.h * ED.ratio); else c.h = Math.round(c.w / ED.ratio); c = fitRatio(c, hnd.includes('w'), hnd.includes('n')); }
    return c;
  }
  // hanya garis/sudut (jarak 8 px) yang bisa ditarik; bagian dalam untuk memindahkan
  const curBox = () => ED.mode === 'erase' ? ED.band : ED.crop;
  function grabAt(e) {
    const r = $('edCv').getBoundingClientRect(), c = curBox(), s = ED.scale, T = 8;
    const x = e.clientX - r.left - c.x * s, y = e.clientY - r.top - c.y * s, w = c.w * s, h = c.h * s;
    if (x < -T || y < -T || x > w + T || y > h + T) return null;
    let v = Math.abs(y) <= T ? 'n' : Math.abs(y - h) <= T ? 's' : '', z = Math.abs(x) <= T ? 'w' : Math.abs(x - w) <= T ? 'e' : '';
    if (ED.mode === 'erase') { if (ED.bandDir === 'h') z = ''; else v = ''; }
    else if (!v && !z && isFull(c)) return null;
    return v + z || 'move';
  }
  const curFor = g => !g ? 'default' : g === 'move' ? 'move' : g + '-resize';
  $('stage').addEventListener('pointerdown', e => {
    if (!ED.cv || !curBox()) return;
    const h = e.target.dataset.h || grabAt(e); if (!h) return;
    $('stage').setPointerCapture(e.pointerId); e.preventDefault();
    ED.drag = { h, sx: e.clientX, sy: e.clientY, st: { ...curBox() } };
  });
  $('stage').addEventListener('pointermove', e => {
    if (!ED.cv || !curBox()) return;
    if (!ED.drag) { $('stage').style.cursor = $('cropbox').style.cursor = curFor(e.target.dataset.h || grabAt(e)); return; }
    const ratio = ED.ratio; if (ED.mode === 'erase') ED.ratio = 0;
    const box = dragTo(ED.drag.h, ED.drag.st, (e.clientX - ED.drag.sx) / ED.scale, (e.clientY - ED.drag.sy) / ED.scale);
    ED.ratio = ratio;
    for (const k of ['x', 'y', 'w', 'h']) box[k] = Math.round(box[k]);
    if (ED.mode === 'erase') { ED.band = box; ED.bandTouched = true; } else { ED.crop = box; normCrop(); }
    syncCrop();
  });
  const endDrag = () => { ED.drag = null; };
  $('stage').addEventListener('pointerup', endDrag); $('stage').addEventListener('pointercancel', endDrag);
  // ----- hapus area: pita yang ditandai dibuang, sisa kiri-kanan / atas-bawah disatukan
  function newBand() {
    ED.band = ED.bandDir === 'h' ? { x: 0, y: Math.round(ED.h / 3), w: ED.w, h: Math.max(1, Math.round(ED.h / 3)) } : { x: Math.round(ED.w / 3), y: 0, w: Math.max(1, Math.round(ED.w / 3)), h: ED.h };
    ED.bandTouched = false;
  }
  function setEdMode(m) {
    ED.mode = m; const erase = m === 'erase';
    root.querySelectorAll('#edMode button').forEach(b => b.classList.toggle('act', b.dataset.m === m));
    root.querySelectorAll('#eraseDir button').forEach(b => b.classList.toggle('act', b.dataset.d === ED.bandDir));
    $('eraseBox').style.display = erase ? '' : 'none';
    $('ratioBox').style.display = erase ? 'none' : '';
    $('eraseUndo').disabled = !ED.cuts.length;
    if (erase && ED.cv) newBand();
    if (ED.cv) syncCrop();
  }
  root.querySelectorAll('#edMode button').forEach(b => b.onclick = () => { if (ED.cv) setEdMode(b.dataset.m); });
  root.querySelectorAll('#eraseDir button').forEach(b => b.onclick = () => { ED.bandDir = b.dataset.d; if (ED.cv) setEdMode('erase'); });
  const recut = () => { buildRot(); ED.crop = null; layoutEd(); setEdMode('erase'); };
  function doErase() {
    const h = ED.bandDir === 'h', size = h ? ED.h : ED.w, at = h ? ED.band.y : ED.band.x, len = h ? ED.band.h : ED.band.w;
    if (len >= size) { $('edMsg').textContent = 'Area yang dihapus tidak boleh seluruh gambar.'; $('edMsg').className = 'msg err'; return false; }
    ED.cuts.push({ d: ED.bandDir, a: at / size, b: (at + len) / size }); $('edMsg').textContent = ''; recut(); return true;
  }
  $('eraseDo').onclick = () => { if (ED.cv) doErase(); };
  $('eraseUndo').onclick = () => { if (ED.cv && ED.cuts.pop()) recut(); };
  // klik pertama memilih semua angka; klik lagi menaruh kursor di angka yang diklik
  ['ex', 'ey', 'ew', 'eh'].forEach(id => {
    const i = $(id), ctx = document.createElement('canvas').getContext('2d');
    i.addEventListener('mousedown', e => {
      e.preventDefault();
      if (root.activeElement !== i || e.detail >= 2) { i.focus(); i.select(); return; }
      const cs = getComputedStyle(i); ctx.font = `${cs.fontSize} ${cs.fontFamily}`;
      const x = e.clientX - i.getBoundingClientRect().left - parseFloat(cs.paddingLeft) - parseFloat(cs.borderLeftWidth) + i.scrollLeft;
      let pos = 0; while (pos < i.value.length && ctx.measureText(i.value.slice(0, pos + 1)).width - ctx.measureText(i.value[pos]).width / 2 < x) pos++;
      i.setSelectionRange(pos, pos);
    });
    i.addEventListener('focus', () => i.select());
    i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); i.dispatchEvent(new Event('change')); i.select(); } });
  });
  ['ex', 'ey', 'ew', 'eh'].forEach(id => $(id).addEventListener('change', () => {
    const v = Math.round(+$(id).value) || 0;
    if (ED.mode === 'erase') {
      const c = ED.band; if (!c) return;
      const k = { ex: 'x', ey: 'y', ew: 'w', eh: 'h' }[id], hor = ED.bandDir === 'h';
      c[k] = v; c.w = hor ? ED.w : clamp(c.w, 1, ED.w); c.h = hor ? clamp(c.h, 1, ED.h) : ED.h;
      c.x = clamp(c.x, 0, ED.w - c.w); c.y = clamp(c.y, 0, ED.h - c.h); ED.bandTouched = true; syncCrop(); return;
    }
    if (!ED.crop) ED.crop = { x: 0, y: 0, w: ED.w, h: ED.h };
    const c = ED.crop;
    if (id === 'ex') c.x = v; else if (id === 'ey') c.y = v; else {
      if (id === 'ew') { c.w = v; if (ED.ratio) c.h = Math.round(v / ED.ratio); } else { c.h = v; if (ED.ratio) c.w = Math.round(v * ED.ratio); }
      // kotak digeser mundur bila ukuran baru tidak muat dari posisinya sekarang
      c.w = clamp(c.w, 1, ED.w); c.h = clamp(c.h, 1, ED.h); c.x = Math.min(c.x, ED.w - c.w); c.y = Math.min(c.y, ED.h - c.h);
    }
    normCrop(); if (ED.ratio) ED.crop = fitRatio(ED.crop, false, false);
    syncCrop();
  }));
  root.querySelectorAll('#ratios button').forEach(b => b.onclick = () => {
    ED.ratio = +b.dataset.r;
    root.querySelectorAll('#ratios button').forEach(x => x.classList.toggle('act', x === b));
    if (!ED.cv) return;
    if (isFull(ED.crop)) autoCrop(); else if (ED.ratio) { ED.crop = fitRatio({ ...ED.crop, w: Math.min(ED.crop.w, Math.round(ED.crop.h * ED.ratio)) }, false, false); normCrop(); }
    syncCrop();
  });
  const rotate = d => { if (!ED.src) return; ED.rot = (ED.rot + d + 360) % 360;
    ED.cuts = ED.cuts.map(c => { const flip = d > 0 ? c.d === 'h' : c.d === 'v'; return { d: c.d === 'h' ? 'v' : 'h', a: flip ? 1 - c.b : c.a, b: flip ? 1 - c.a : c.b }; });
    buildRot(); ED.crop = null; layoutEd(); setEdMode(ED.mode); };
  $('rotL').onclick = () => { if (ED.src) rotate(-90); }; $('rotR').onclick = () => { if (ED.src) rotate(90); };
  $('edReset').onclick = () => { if (!ED.src) return; ED.rot = 0; ED.cuts = []; buildRot(); ED.crop = null; layoutEd(); setEdMode(ED.mode); };
  const currentEdit = () => {
    const c = isFull(ED.crop) ? null : ED.crop;
    if (!ED.rot && !c && !ED.cuts.length) return null;
    return { rot: ED.rot, cuts: ED.cuts.map(k => ({ ...k })), fx: c ? c.x / ED.w : 0, fy: c ? c.y / ED.h : 0, fw: c ? c.w / ED.w : 1, fh: c ? c.h / ED.h : 1 };
  };
  function closeEditor() { $('ed').style.display = 'none'; S.editing = false; if (ED.src && ED.src.close) ED.src.close(); ED.src = null; ED.cv = null; ED.crop = null; $('cropbox').style.display = 'none'; }
  $('edOk').onclick = () => { if (ED.mode === 'erase' && ED.bandTouched && !doErase()) return; const e = currentEdit(); if (e) S.edits.set(ED.url, e); else S.edits.delete(ED.url); closeEditor(); paintSel(); };
  $('edCancel').onclick = closeEditor;
  $('edUndo').onclick = () => { S.edits.delete(ED.url); closeEditor(); paintSel(); };
  window.addEventListener('resize', () => { if (edOpen() && ED.cv) layoutEd(); });
  $('edCopy').onclick = () => {
    if (ED.mode === 'erase' && ED.bandTouched && !doErase()) return;
    const e = currentEdit(); let n = 0;
    const targets = new Set([...(useOthers() ? S.selected : []), ...(useMain() ? chosen().map(k => { const u = entryUrl(k), m = mergeOfKey(u); return m ? mkey(m.id) : u; }) : [])]);
    targets.forEach(u => { if (e) S.edits.set(u, { ...e }); else S.edits.delete(u); n++; });
    if (e) S.edits.set(ED.url, e); else S.edits.delete(ED.url);
    $('edMsg').textContent = `Diterapkan ke ${n} gambar terpilih (proporsional).`; $('edMsg').className = 'msg ok'; paintSel();
  };
  host.addEventListener('keydown', e => { if (!edOpen()) return; if (e.key === 'Escape') closeEditor(); });

  // ================================================================== pemrosesan gambar
  const QUAL = { orig: { max: 0, q: 0.92 }, med: { max: 2000, q: 0.85 }, small: { max: 1200, q: 0.75 } };
  const SHRINK = [{ max: 0, q: 0.85 }, { max: 2500, q: 0.8 }, { max: 2000, q: 0.7 }, { max: 1600, q: 0.6 }, { max: 1200, q: 0.5 }];
  const FILTERS = { none: 'none', gray: 'grayscale(1)', contrast: 'contrast(1.3)', scan: 'grayscale(1) contrast(1.4)' };
  const OUT_MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  const toBlob = (cv, type, q) => new Promise(r => cv.toBlob(r, type, q));
  const needRaster = url => { const o = S.o, t = o.trim; return S.edits.has(url) || t.t || t.b || t.l || t.r || o.autoTrim || o.filter !== 'none' || o.tall !== 'none' || o.quality !== 'orig'; };

  function autoTrimBox(cv) {
    const w = cv.width, h = cv.height, x = cv.getContext('2d', { willReadFrequently: true });
    const px = (a, b) => x.getImageData(a, b, 1, 1).data;
    const cs = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
    const bg = [0, 1, 2].map(k => Math.round(cs.reduce((s, c) => s + c[k], 0) / 4));
    if (cs.some(c => [0, 1, 2].some(k => Math.abs(c[k] - bg[k]) > 40))) return { x: 0, y: 0, w, h };
    const tol = 24;
    const bgLine = d => { let bad = 0, n = 0; for (let i = 0; i < d.length; i += 8) { n++; if (Math.abs(d[i] - bg[0]) > tol || Math.abs(d[i + 1] - bg[1]) > tol || Math.abs(d[i + 2] - bg[2]) > tol) bad++; } return bad / n <= 0.004; };
    let t = 0, b = h - 1, l = 0, r = w - 1;
    while (t < h * 0.4 && bgLine(x.getImageData(0, t, w, 1).data)) t++;
    while (b > h * 0.6 && bgLine(x.getImageData(0, b, w, 1).data)) b--;
    while (l < w * 0.4 && bgLine(x.getImageData(l, 0, 1, h).data)) l++;
    while (r > w * 0.6 && bgLine(x.getImageData(r, 0, 1, h).data)) r--;
    const pad = 2; l = Math.max(0, l - pad); t = Math.max(0, t - pad); r = Math.min(w - 1, r + pad); b = Math.min(h - 1, b + pad);
    return { x: l, y: t, w: r - l + 1, h: b - t + 1 };
  }
  function tallSlices(cv) {
    const o = S.o; if (o.tall === 'none') return [cv];
    const sliceH = o.tall === 'a4' ? Math.round(cv.width * 1.4142) : Math.max(200, o.tallPx);
    if (cv.height <= sliceH * 1.15) return [cv];
    const n = Math.ceil(cv.height / sliceH), per = Math.ceil(cv.height / n), out = [];
    for (let i = 0; i < n; i++) {
      const y = i * per, hh = Math.min(per, cv.height - y); if (hh <= 0) break;
      const c = document.createElement('canvas'); c.width = cv.width; c.height = hh;
      c.getContext('2d').drawImage(cv, 0, y, cv.width, hh, 0, 0, cv.width, hh); out.push(c);
    }
    return out;
  }
  // gambar -> kanvas hasil akhir (rotasi, potong, skala, buang tepi, filter)
  async function toCanvas(u8, url, qopt) {
    const d = await decode(u8), q = qopt || QUAL[S.o.quality];
    const edit = S.edits.get(url), rot = edit ? edit.rot : 0;
    const turned = rot ? rotated(d.src, d.w, d.h, rot) : d.src;
    const rs = applyCuts(turned, rot % 180 ? d.h : d.w, rot % 180 ? d.w : d.h, edit && edit.cuts);
    const rw = rs.width, rh = rs.height;
    let cx = 0, cy = 0, cw = rw, ch = rh;
    if (edit) { cx = Math.round(edit.fx * rw); cy = Math.round(edit.fy * rh); cw = Math.round(edit.fw * rw); ch = Math.round(edit.fh * rh); }
    else { const t = S.o.trim; if (t.t || t.b || t.l || t.r) { cx = Math.min(t.l, rw - 1); cy = Math.min(t.t, rh - 1); cw = rw - cx - t.r; ch = rh - cy - t.b; } }
    cx = clamp(cx, 0, rw - 1); cy = clamp(cy, 0, rh - 1); cw = clamp(cw, 1, rw - cx); ch = clamp(ch, 1, rh - cy);
    const k = q.max && Math.max(cw, ch) > q.max ? q.max / Math.max(cw, ch) : 1;
    const ow = Math.max(1, Math.round(cw * k)), oh = Math.max(1, Math.round(ch * k));
    let cv = document.createElement('canvas'); cv.width = ow; cv.height = oh;
    let x = cv.getContext('2d', { willReadFrequently: S.o.autoTrim }); x.fillStyle = '#fff'; x.fillRect(0, 0, ow, oh); x.drawImage(rs, cx, cy, cw, ch, 0, 0, ow, oh);
    if (d.src.close) d.src.close();
    let box = null;
    if (S.o.autoTrim && !edit) { const b = autoTrimBox(cv); if (b.w < ow || b.h < oh) box = b; }
    if (box || S.o.filter !== 'none') {
      const bw = box ? box.w : ow, bh = box ? box.h : oh, c2 = document.createElement('canvas'); c2.width = bw; c2.height = bh;
      const x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, bw, bh); x2.filter = FILTERS[S.o.filter] || 'none';
      x2.drawImage(cv, box ? box.x : 0, box ? box.y : 0, bw, bh, 0, 0, bw, bh); cv = c2;
    }
    return { cv, type: d.type, q };
  }
  async function flatePage(cv) {
    const w = cv.width, h = cv.height, id = cv.getContext('2d').getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3);
    for (let i = 0, j = 0; i < id.length; i += 4) { rgb[j++] = id[i]; rgb[j++] = id[i + 1]; rgb[j++] = id[i + 2]; }
    const comp = new Uint8Array(await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    return { kind: 'flate', data: comp, w, h, cs: 'DeviceRGB' };
  }
  // mode: 'pdf' -> halaman PDF, 'files' -> berkas gambar, 'canvas' -> kanvas mentah (untuk gambar panjang)
  function isAnimated(u8, sn) {
    if (sn.type === 'gif') return true;
    const head = new TextDecoder('latin1').decode(u8.subarray(0, 4096));
    if (sn.type === 'png') return head.includes('acTL');
    if (sn.type === 'webp') return head.slice(0, 80).includes('ANIM');
    return false;
  }
  const urlExt = u => { const m = String(u).match(/\.(jpe?g|png|gif|webp|avif|bmp|svg)(?:[?#]|$)/i); return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : null; };
  async function processEntry(u8, url, mode, qopt) {
    const sn = sniff(u8);
    if (sn.ext === 'img') sn.ext = urlExt(url) || 'jpg';
    if (mode !== 'canvas' && isAnimated(u8, sn)) {
      const t = S.o.trim, changed = S.edits.has(url) || t.t || t.b || t.l || t.r || S.o.filter !== 'none';
      if (mode === 'files' && !changed) return [{ kind: 'file', data: u8, ext: sn.ext }]; // GIF/WebP/APNG animasi tetap utuh
      if (mode === 'files' && sn.type === 'gif') return [{ kind: 'file', data: (await editGif(u8, url, (qopt || QUAL[S.o.quality]).max)).data, ext: 'gif' }];
      S.animNote++;
    }
    const want = mode === 'files' && S.o.imgFmt !== 'orig' ? S.o.imgFmt : '';
    if (mode !== 'canvas' && !needRaster(url) && !qopt && (!want || sn.ext === want)) {
      if (mode === 'files') return [{ kind: 'file', data: u8, ext: sn.ext }];
      if (sn.type === 'jpeg') { const i = jpegInfo(u8); if (i && i.orient === 1 && (i.comps === 1 || i.comps === 3)) return [{ kind: 'dct', data: u8, w: i.w, h: i.h, cs: i.comps === 1 ? 'DeviceGray' : 'DeviceRGB' }]; }
    }
    const { cv, type, q } = await toCanvas(u8, url, qopt);
    if (mode === 'canvas') return [{ kind: 'canvas', cv }];
    const lossless = S.o.pngMode === 'lossless' && type !== 'jpeg';
    const out = [];
    for (const s of tallSlices(cv)) {
      if (mode === 'pdf') {
        if (lossless && s.width * s.height <= 40e6) out.push(await flatePage(s));
        else { const b = await toBlob(s, 'image/jpeg', q.q); if (!b) throw new Error('gagal mengonversi'); out.push({ kind: 'dct', data: new Uint8Array(await b.arrayBuffer()), w: s.width, h: s.height, cs: 'DeviceRGB' }); }
      } else {
        const ext = want || (lossless ? 'png' : 'jpg'), b = await toBlob(s, OUT_MIME[ext], q.q);
        if (!b) throw new Error('gagal mengonversi');
        out.push({ kind: 'file', data: new Uint8Array(await b.arrayBuffer()), ext });
      }
    }
    return out;
  }

  // ================================================================== penulis PDF & ZIP
  // ================================================================== simpan (folder Downloads/<folder>/...)
  const pathPart = s => sanitize(s).replace(/^[\s.]+|[\s.]+$/g, '') || '_';
  const siteName = () => location.hostname.replace(/^www\./, '');
  // "Judul - NamaSitus" -> "Judul"
  const TAGS = new Set('english eng en indonesian indonesia bahasa id japanese jp jpn chinese cn chi korean kr kor spanish es french fr german de russian ru thai th vietnamese vi portuguese pt italian it arabic ar translated translation decensored uncensored digital raw textless colorized color full complete ongoing end mtl dl ai generated'.split(' '));
  const stripTags = t => t.replace(/\s*[\[(【（]([^\])】）]{1,40})[\])】）]/g, (m, g) => { const w = g.toLowerCase().split(/[\s,\/&+.-]+/).filter(Boolean); return w.length && w.every(x => TAGS.has(x)) ? '' : m; }).replace(/\s{2,}/g, ' ').trim();
  function cleanTitle(t) {
    t = String(t || '').replace(/^\s*[(\[]\d+[)\]]\s*/, '').trim(); if (!t || !S.o.cleanTitle) return t;
    t = t.replace(/[\s\-–|:•·]*[(\[]?\b(?:page|halaman|hal\.?|p\.?)\s*\d+(?:\s*(?:of|\/|dari)\s*\d+)?[)\]]?/ig, '').trim() || t;
    const parts = t.split(/\s+[\-–—•·»:]\s+|\s*[|]\s*/).filter((p, i) => !isSite(p) && !(i && /read online|free|porn|hentai manga|comic porn/i.test(p)));
    return stripTags(stripSite(parts.join(' - ').trim())) || t;
  }
  const tokens = new Set();
  function loadTokens() {
    if (G.tokP) return G.tokP;
    const add = v => { v = String(v || '').trim(); if (v.length >= 3 && v.length <= 60) tokens.add(v); };
    const fromDoc = d => { add(((d.querySelector('link[type="application/opensearchdescription+xml"]') || {}).title)); const lg = d.querySelector('a[href="/"]'); if (lg) { const x = (lg.textContent || '').trim() || ((lg.querySelector('img') || {}).alt || ''); if (x.length <= 30) add(x); } add((d.querySelector('meta[property="og:site_name"]') || {}).content); add((d.querySelector('meta[name="application-name"]') || {}).content); };
    fromDoc(document); add(siteName().split('.').slice(0, -1).join('.'));
    const key = 'siteTok:' + location.hostname;
    G.tokP = (async () => {
      try { const r = await chrome.storage.local.get(key); (r[key] || []).forEach(add); } catch (e) {}
      const split = t => String(t || '').split(/\s+[\-–—•·»:|~]\s+|\s*\|\s*/).map(x => x.trim()).filter(Boolean);
      const work = (async () => {
        const d = parsePage(await fetch(location.origin + '/', { credentials: 'omit' }).then(r => r.text()), location.origin + '/');
        fromDoc(d); if (norm(d.title) !== norm(document.title)) split(d.title).forEach(add); // judul sama persis = bukan halaman beranda yang sebenarnya
        // bagian judul yang sama di halaman tingkat-situs lain (tentang, genre, dst) = nama situs
        const mine = new Set(split(document.title).map(x => norm(x))), here = location.pathname.split('/')[1] || '';
        const links = [...new Set([...document.querySelectorAll('header a[href],nav a[href],footer a[href]')].map(a => { try { const u = new URL(a.getAttribute('href'), location.href); u.hash = ''; return u.origin === location.origin && u.pathname.length > 1 && (u.pathname.split('/')[1] || '') !== here ? u.href : null; } catch (e) { return null; } }).filter(Boolean))].slice(0, 2);
        for (const l of links) { try { const tt = parsePage(await fetch(l, { credentials: 'omit' }).then(r => r.text()), l).title; if (norm(tt) !== norm(document.title)) split(tt).forEach(p => { if (mine.has(norm(p))) add(p); }); } catch (e) {} }
      })().catch(() => {});
      await Promise.race([sleep(5000), work]);
      try { await chrome.storage.local.set({ [key]: [...tokens].slice(0, 30) }); } catch (e) {}
    })();
    return G.tokP;
  }
  const esc2 = v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function stripSite(t) {
    const sep = '[\\s\\-–—|:·»«•~_]';
    for (let k = 0; k < 4; k++) {
      let o = t;
      for (const tok of [...tokens].sort((a, b) => b.length - a.length)) {
        t = t.replace(new RegExp('^' + esc2(tok) + sep + '+', 'i'), '').replace(new RegExp(sep + '+' + esc2(tok) + '$', 'i'), '');
      }
      if (t === o) break;
    }
    return t.trim();
  }
  const norm = v => String(v || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const isSite = v => {
    const k = norm(v), h = norm(siteName().split('.').slice(0, -1).join('')), og = norm((document.querySelector('meta[property="og:site_name"]') || {}).content);
    if ([...tokens].some(x => k === norm(x))) return true;
    return !k || k === og || (!!h && (k === h || (k.length > 3 && h.includes(k)) || (k.includes(h) && k.length < h.length + 6)));
  };
  function contentTitle() {
    const t = cleanTitle(document.title);
    if (t && !isSite(t)) return t;
    const meta = n => (document.querySelector(`meta[property="${n}"],meta[name="${n}"]`) || {}).content;
    const txt = e => e.textContent.replace(/\s+/g, ' ').trim();
    for (const c of [meta('og:title'), meta('twitter:title'), ...[...document.querySelectorAll('h1,h2')].map(txt)]) { const cc = cleanTitle(c); if (cc && cc.length > 1 && !isSite(cc)) return cc; }
    return t;
  }
  const subName = () => sanitize(S.o.subName) || sanitize(contentTitle()) || siteName();
  const tokenMap = (title, platform, author, id, quality, nick) => {
    const d = S.stamp || new Date(), p = n => String(n).padStart(2, '0');
    const date = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time = `${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
    return { '{platform}': platform, '{@author}': author ? '@' + author : '', '{author}': nick || author, '{datetime}': date + ' ' + time, '{date}': date, '{time}': time, '{title}': title, '{id}': id, '{quality}': quality };
  };
  const fillTpl = (t, m) => sanitize(Object.entries(m).reduce((a, [k, v]) => a.split(k).join(v), String(t)).replace(/\(\s*\)|\[\s*\]/g, ''));
  const metaAuthor = () => ((document.querySelector('meta[name="author"]') || {}).content || '').trim();
  const baseName = () => sanitize(S.o.name) || fillTpl(SY.template || SYNC_DEF.template, tokenMap(subName(), webName(), (S.who && S.who.user) || metaAuthor(), '', '', S.who && S.who.nick)) || subName();
  const webName = () => pathPart((window.__miVideo && window.__miVideo.platform && window.__miVideo.platform()) || siteName());
  function dirParts() {
    if (!S.o.useFolder) return [];
    const d = [pathPart(S.o.folder || 'MiDownloader'), webName()];
    if (S.o.format === 'folder' || S.o.format === 'long') d.push(pathPart(subName()));
    return d;
  }
  const imgName = (i, pad, j, parts, ext) => {
    const num = String(i + Math.max(0, Math.round(S.o.startNum) || 0)).padStart(pad, '0') + (parts > 1 ? '_' + (j + 1) : '');
    return S.o.namePattern.replace('[judul]', baseName()).replace('[nomor]', num) + '.' + ext;
  };
  function targetPath(name) { const d = dirParts(); return (d.length ? d.join('/') + '/' : '') + name; }
  const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain' };
  function bytesToB64(u) { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
  // Folder pilihan pengguna (mis. D:\Gambar) lewat jendela penyimpan MiDownloader
  async function ensureSaverReady() {
    const t0 = Date.now(); let asked = false;
    while (Date.now() - t0 < 180000) {
      const st = await bg({ type: 'saverStatus', open: !asked }); asked = true;
      if (st && st.ok && st.perm === 'granted') { S.saver = st; return st; }
      say(st && st.perm === 'none' ? 'Pilih folder dulu di jendela kecil MiDownloader yang terbuka (tombol "Pilih folder").' : 'Klik "Izinkan akses" di jendela kecil MiDownloader yang terbuka.', 'warn');
      if (S.cancel) throw new Error('dibatalkan');
      await sleep(1200);
    }
    throw new Error('jendela penyimpan folder tidak merespons');
  }
  async function saveCustom(blob, rel) {
    await ensureSaverReady();
    const buf = new Uint8Array(await blob.arrayBuffer()), CH = 8 * 1048576;
    let off = 0, first = true;
    do {
      const last = off + CH >= buf.length;
      const r = await bg({ type: 'saverWrite', path: rel, b64: bytesToB64(buf.subarray(off, off + CH)), first, last });
      if (!r || !r.ok) throw new Error((r && r.error) || 'gagal menulis ke folder pilihan');
      first = false; off += CH;
    } while (off < buf.length);
    return 'custom';
  }
  // Simpan lewat chrome.downloads (folder dibuat otomatis) atau ke folder pilihan. Kalau gagal, alasannya dicatat.
  async function saveFile(blob, name) {
    const clean = pathPart(name), ext = (clean.split('.').pop() || '').toLowerCase();
    if (!blob.type || blob.type === 'application/octet-stream') blob = new Blob([blob], { type: MIME[ext] || 'application/octet-stream' });
    if (S.o.useFolder && S.o.loc === 'custom') return await saveCustom(blob, targetPath(clean));
    {
      const ask = SY.saveAs && !S.askedSave; S.askedSave = true; // satu kali per unduhan, sama seperti tombol unduh
      const url = URL.createObjectURL(blob);
      let err = '';
      try {
        const r = await bg({ type: 'pdownload', url, filename: targetPath(clean), saveAs: ask });
        if (ask && (!r || !r.ok)) { S.cancel = true; URL.revokeObjectURL(url); throw new Error('dibatalkan'); }
        if (r && r.ok) { S.lastDlId = r.id;
          const got = String(r.actual || '').split(/[\\/]/).pop(), want = clean.replace(/\.[^.]+$/, '').slice(0, 20);
          if (got && !got.startsWith(want)) S.renamed = got; setTimeout(() => URL.revokeObjectURL(url), 30000); return 'folder'; }
        err = (r && r.error) || 'tidak diketahui';
      } catch (e) { if (/di-reload|dibatalkan/.test(e.message)) throw e; err = e.message; }
      S.folderWarn = err;
      URL.revokeObjectURL(url);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = clean; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
    return 'browser';
  }
  const longExt = () => S.o.imgFmt !== 'orig' ? S.o.imgFmt : S.o.pngMode === 'lossless' ? 'png' : 'jpg';
  function updatePath() {
    $('galName').textContent = 'Nama file: ' + baseName(); $('galExtra').style.display = 'block';
    const f = S.o.format, base = baseName(), n = S.selected.length || 0;
    const x = S.o.imgFmt !== 'orig' ? S.o.imgFmt : 'jpg';
    const sample = { pdf: base + '.pdf', zip: base + '.zip', folder: imgName(0, 3, 0, 1, x) + '  …  ' + imgName(Math.max(n - 1, 1), 3, 0, 1, x), long: base + '_1.' + longExt() }[f];
    const dir = dirParts();
    $('pathPrev').textContent = !S.o.useFolder ? 'Downloads' : [S.o.loc === 'custom' ? ((S.saver && S.saver.name) || '(folder pilihan)') : 'Downloads', pathPart(S.o.folder || 'MiDownloader'), webName()].join(' / ');
  }

  // ================================================================== ekspor
  // jeda dan lanjutkan antrean (unduhan video maupun foto)
  const pauseBtn = document.createElement('button');
  pauseBtn.id = 'pauseBtn';
  const ctlRow = document.createElement('div');
  ctlRow.className = 'dockrow ctlrow';
  $('cancel').before(ctlRow);
  ctlRow.append($('cancel'), pauseBtn);
  const showPause = on => { S.paused = on; pauseBtn.textContent = on ? 'Lanjutkan' : 'Jeda'; };
  showPause(false);
  pauseBtn.onclick = () => { showPause(!S.paused); bg({ type: 'pause', on: S.paused }); say(S.paused ? 'Antrean dijeda.' : 'Antrean dilanjutkan.'); };
  $('cancel').onclick = () => { if (S.paused) { showPause(false); bg({ type: 'pause', on: false }); } if (S.busy) { S.cancel = true; if (S.abort) S.abort(); } cancelJobs(); say('Membatalkan...'); };
  async function runExport(fill, urls) {
    const n = urls.length, fmt = S.o.format, base = baseName(), pad = Math.max(3, String(n).length);
    const mode = fmt === 'pdf' ? 'pdf' : fmt === 'long' ? 'canvas' : 'files';
    const jobs = new Array(n).fill(null), failed = [], saved = [];
    const start = i => { if (i < n && !jobs[i]) jobs[i] = jobBytes(urls[i]).then(b => ({ b }), e => ({ e })); };
    const fetchAt = async i => { for (let k = 0; k < 4; k++) start(i + k); const r = await jobs[i]; jobs[i] = null; if (r.e) throw r.e; mark(urls[i], 'selesai'); return r.b; };
    const no = i => { const d = G.dl.find(x => x.url === urls[i]); return d ? d.n - 1 : i; };
    const prog = (i, t) => { mark(urls[i], 'proses'); fill.style.width = (i / n * 95) + '%'; say(`${t} ${i + 1} dari ${n}...`); };
    const fail = (i, e) => (mark(urls[i], 'gagal', e.message), 1) && failed.push(`#${no(i) + 1}: ${e.message}`);
    const note = () => failed.length ? ` ${failed.length} gagal: ${failed.slice(0, 5).join(' | ')}` : '';
    S.folderWarn = ''; S.animNote = 0;
    const done = (what) => {
      fill.style.width = '100%';
      const warn = S.o.useFolder && S.folderWarn ? ` Peringatan: folder tidak bisa dibuat (${S.folderWarn}), jadi file disimpan biasa di Downloads.` : '';
      const anim = S.animNote ? ` Info: ${S.animNote} gambar animasi (GIF) hanya diambil frame pertamanya karena hasilnya bukan format GIF. Pilih "Foto satu-satu", atau ZIP untuk GIF utuh.` : '';
      say(`Selesai: ${what}.` + warn + anim + note(), warn || failed.length ? 'warn' : 'ok');
      if (S.o.autoClose && !warn && !failed.length) setTimeout(() => hide(), 2000);
    };
    const where = () => S.o.useFolder ? `${S.o.loc === 'custom' ? ((S.saver && S.saver.name) || 'folder pilihan') : 'Downloads'}/${dirParts().join('/')}/` : 'folder Downloads';

    if (fmt === 'folder') {
      let files = 0;
      for (let i = 0; i < n && !S.cancel; i++) {
        prog(i, 'Menyimpan gambar');
        try {
          const es = await processEntry(await fetchAt(i), urls[i], 'files');
          for (let j = 0; j < es.length; j++) { await saveFile(new Blob([es[j].data]), imgName(no(i), pad, j, es.length, es[j].ext)); files++; }
        } catch (e) { fail(i, e); }
      }
      if (S.cancel) { say('Dibatalkan.', 'err'); return; }
      done(`${files} foto disimpan di ${where()}`);
      return;
    }

    if (fmt === 'zip') {
      let entries = [], bytes = 0, vol = 0, split = false, count = 0;
      const flush = async last => {
        if (!entries.length) return;
        vol++; if (!last) split = true;
        const nm = split || vol > 1 ? `${base}_part${vol}` : base;
        await saveFile(buildZip(entries), `${nm}.${fmt}`); saved.push(nm); entries = []; bytes = 0;
      };
      for (let i = 0; i < n && !S.cancel; i++) {
        prog(i, 'Mengemas gambar');
        try {
          const es = await processEntry(await fetchAt(i), urls[i], 'files');
          es.forEach((e, j) => { entries.push({ name: `${String(no(i) + 1).padStart(pad, '0')}${es.length > 1 ? '_' + (j + 1) : ''}.${e.ext}`, data: e.data }); bytes += e.data.length; count++; });
          if (bytes > 900e6) await flush(false);
        } catch (e) { fail(i, e); }
      }
      if (S.cancel) { say('Dibatalkan.', 'err'); return; }
      await flush(true);
      done(`${count} gambar dikemas ke ${saved.join(', ')}.${fmt} di ${where()}`);
      return;
    }

    if (fmt === 'long') {
      const known = urls.map(u => (S.dims.get(u) || {}).w).filter(Boolean);
      const freq = new Map(); known.forEach(w => freq.set(w, (freq.get(w) || 0) + 1));
      let W = known.length ? [...freq.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0] : 0;
      const MAXH = 16000; let chunk = [], chunkH = 0, idx = 0;
      const lossless = S.o.pngMode === 'lossless';
      const flushChunk = async () => {
        if (!chunk.length) return;
        const c = document.createElement('canvas'); c.width = W; c.height = chunkH;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, chunkH);
        let y = 0; for (const p of chunk) { x.drawImage(p.cv, 0, p.sy, p.cv.width, p.sh, 0, y, W, p.dh); y += p.dh; }
        const ext = longExt(), b = await toBlob(c, OUT_MIME[ext], 0.92);
        if (!b) throw new Error('gagal membuat gambar panjang');
        idx++; await saveFile(b, `${base}_${idx}.${ext}`); saved.push(idx);
        chunk = []; chunkH = 0; c.width = c.height = 0;
      };
      for (let i = 0; i < n && !S.cancel; i++) {
        prog(i, 'Menggabung gambar');
        try {
          const [e] = await processEntry(await fetchAt(i), urls[i], 'canvas'); let cv = e.cv;
          if (!W) W = Math.min(cv.width, 2400);
          const k = W / cv.width; let remain = cv.height, sy = 0;
          while (remain > 0) {
            const room = MAXH - chunkH, srcH = Math.min(remain, Math.max(1, Math.floor(room / k)));
            const dh = Math.max(1, Math.round(srcH * k));
            if (dh > room && chunk.length) { await flushChunk(); continue; }
            chunk.push({ cv, sy, sh: srcH, dh }); chunkH += dh; sy += srcH; remain -= srcH;
            if (chunkH >= MAXH - 1) await flushChunk();
          }
        } catch (e) { fail(i, e); }
      }
      if (S.cancel) { say('Dibatalkan.', 'err'); return; }
      await flushChunk();
      done(`${saved.length} gambar panjang disimpan di ${where()}`);
      return;
    }

    // ---- PDF (dengan pembagian volume, batas ukuran, bookmark)
    const maxPages = S.o.maxPages > 0 ? S.o.maxPages : 0, limit = S.o.limitMB > 0 ? S.o.limitMB * 1048576 : 0;
    let splitNames = maxPages > 0 && n > maxPages, vol = 0, pages = [], marks = [], srcs = [], bytes = 0, lastTitle = null;
    const buildVol = async () => {
      let useP = pages, note2 = '';
      let blob = buildPdf(useP, S.o, base, marks);
      if (limit && blob.size > limit) {
        let best = blob;
        for (const qopt of SHRINK) {
          if (S.cancel) break;
          say(`Memperkecil PDF (maks ${S.o.limitMB} MB)...`);
          const np = [];
          let lost = false;
          for (const s of srcs) { try { np.push(...await processEntry(s.u8, s.url, 'pdf', qopt)); } catch (e) { lost = true; break; } }
          if (lost || !np.length) break; // jangan pernah membuat PDF dengan halaman hilang
          const b2 = buildPdf(np, S.o, base, marks);
          if (b2.size < best.size) best = b2;
          if (b2.size <= limit) break;
        }
        blob = best; if (blob.size > limit) note2 = ` (masih ${(blob.size / 1048576).toFixed(1)} MB, melebihi batas)`;
      }
      vol++;
      const nm = splitNames ? `${base}_part${vol}` : base;
      await saveFile(blob, `${nm}.pdf`); saved.push(`${nm}.pdf ${(blob.size / 1048576).toFixed(2)} MB${note2}`);
      pages = []; marks = []; srcs = []; bytes = 0; lastTitle = null;
    };
    for (let i = 0; i < n && !S.cancel; i++) {
      prog(i, 'Memproses gambar');
      try {
        const u8 = await fetchAt(i);
        const es = await processEntry(u8, urls[i], 'pdf');
        const title = (S.meta.get(urls[i]) || {}).title || '';
        if (title !== lastTitle) { marks.push({ title, page: pages.length }); lastTitle = title; }
        pages.push(...es); if (limit) srcs.push({ u8, url: urls[i] });
        bytes += es.reduce((s, p) => s + p.data.length, 0);
        if ((maxPages && pages.length >= maxPages && i < n - 1) || bytes > 600e6) { if (bytes > 600e6) splitNames = true; await buildVol(); }
      } catch (e) { fail(i, e); }
    }
    if (S.cancel) { say('Dibatalkan.', 'err'); return; }
    if (!pages.length && !saved.length) { say('Semua gambar gagal diambil.' + note(), 'err'); return; }
    if (pages.length) await buildVol();
    done(`${saved.join(' · ')} di ${where()}`);
  }

  // ================================================================== galeri banyak halaman (ambil semua halaman di latar belakang)
  const PAGE_KEYS = ['page', 'p', 'paged', 'pg', 'pn', 'pageno', 'pagenum', 'offset', 'start'];
  const NEXT_TEXT = /^[^\p{L}\p{N}]*(?:next(?: page| chapter)?|selanjutnya|berikutnya|chapter selanjutnya|後頁|後一頁|下一頁|下一页|后页|lanjut(?:kan)?|older(?: posts)?)[^\p{L}\p{N}]*$|^\s*[›»>→]+\s*$/iu;
  const intOf = v => (v != null && /^\d{1,5}$/.test(v) ? +v : null);
  const sameOrigin = (u, b) => { try { return new URL(u, b).origin === location.origin; } catch (e) { return false; } };

  // Cari pola nomor halaman dari tautan paginasi: ?page=N, ?p=N, /page/N
  const PM = new Map(); // nomor halaman -> alamat
  function pager(doc, base) {
    const num = e => /^\d{1,4}$/.test(e.textContent.trim()) ? +e.textContent.trim() : 0;
    const found = new Map();
    for (const a of doc.querySelectorAll('a[href]')) {
      if (!num(a) || a.querySelector('img')) continue;
      const yr = num(a) >= 1900 && num(a) <= 2100;
      let box = a.parentElement;
      for (let k = 0; box && k < 3; k++, box = box.parentElement) {
        const paged = /pag|ptt/i.test(box.className + ' ' + box.id);
        if (yr && !paged) break; // arsip tahun, bukan nomor halaman
        if (paged || [...box.querySelectorAll('a[href]')].filter(num).length > 1) {
          try { const u = new URL(a.getAttribute('href'), base); u.hash = ''; if (u.origin === location.origin) found.set(num(a), { url: u.href, box, paged }); } catch (e) {}
          break;
        }
      }
    }
    if (!found.size) return found;
    if (![...found.values()].some(v => v.paged) && Math.max(...found.keys()) > 500) found.clear();
    if (!found.size) return found;
    const out = new Map([...found].map(([n, v]) => [n, v.url]));
    // nomor halaman yang sedang dibuka biasanya bukan tautan
    for (const { box } of found.values()) for (const e of box.querySelectorAll('span,b,strong,em,i')) if (num(e) && !e.closest('a') && !out.has(num(e))) out.set(num(e), base.split('#')[0]);
    return out;
  }
  function detectPages(doc, baseUrl) {
    const pg = pager(doc, baseUrl);
    if (pg.size) {
      pg.forEach((u, n) => PM.set(n, u));
      const here = [...pg].find(([, u]) => u === baseUrl.split('#')[0]), ns = [...pg.keys()];
      return { type: 'num', cur: here ? here[0] : 1, min: Math.min(...ns), max: Math.max(...ns), urlFor: n => PM.get(n) };
    }
    let cur; try { cur = new URL(baseUrl); } catch (e) { return null; }
    const byKey = new Map(), pathNums = new Set();
    const pm = cur.pathname.match(/^(.*\/(?:page|p)\/)(\d{1,5})(\/?)$/i);
    const pathBase = pm ? pm[1] : cur.pathname.replace(/\/$/, '') + '/page/';
    const pathRe = new RegExp('^' + pathBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d{1,5})/?$', 'i');
    for (const a of doc.querySelectorAll('a[href]')) {
      let u; try { u = new URL(a.getAttribute('href'), baseUrl); } catch (e) { continue; }
      if (u.origin !== cur.origin) continue;
      if (u.pathname === cur.pathname) {
        for (const k of PAGE_KEYS) { const n = intOf(u.searchParams.get(k)); if (n !== null) { if (!byKey.has(k)) byKey.set(k, new Set()); byKey.get(k).add(n); } }
      }
      const m = u.pathname.match(pathRe); if (m) pathNums.add(+m[1]);
    }
    let best = null;
    for (const [k, set] of byKey) if (!best || set.size > best.set.size) best = { k, set };
    const sizeP = best ? best.set.size : 0;
    if (pathNums.size > sizeP) {
      const own = pm ? +pm[2] : null, min = Math.min(...pathNums), max = Math.max(...pathNums, own ?? 0);
      const c = own !== null ? own : Math.max(0, min - 1);
      return { type: 'num', cur: c, min: Math.min(c, min), max, urlFor: n => { const u = new URL(cur.href); u.pathname = pathBase + n + (pm ? pm[3] : ''); u.hash = ''; return u.href; } };
    }
    if (best && best.set.size) {
      const own = intOf(cur.searchParams.get(best.k)), min = Math.min(...best.set);
      const c = own !== null ? own : Math.max(0, min - 1), max = Math.max(...best.set, c);
      return { type: 'num', cur: c, min: Math.min(c, min), max, urlFor: n => { const u = new URL(cur.href); u.searchParams.set(best.k, n); u.hash = ''; return u.href; } };
    }
    return null;
  }
  function findNext(doc, baseUrl) {
    const el = doc.querySelector('link[rel~="next"], a[rel~="next"]');
    const tryHref = h => { if (!h || h.startsWith('#') || /^javascript:/i.test(h)) return null; try { const u = new URL(h, baseUrl); u.hash = ''; return u.href !== baseUrl && u.origin === location.origin ? u.href : null; } catch (e) { return null; } };
    if (el) { const u = tryHref(el.getAttribute('href')); if (u) return u; }
    for (const a of doc.querySelectorAll('a[href]')) {
      const txt = (a.textContent || '').trim(), meta = (a.getAttribute('aria-label') || '') + ' ' + (a.getAttribute('title') || '') + ' ' + (a.className || '');
      if (NEXT_TEXT.test(txt) || /(^|[\s_-])(next|selanjutnya|berikutnya)([\s_-]|$)/i.test(meta)) { const u = tryHref(a.getAttribute('href')); if (u) return u; }
    }
    return null;
  }
  async function fetchHtml(url) {
    try { const r = await fetch(url, { credentials: 'include' }); if (r.ok) return { text: await r.text(), url: r.url || url }; } catch (e) {}
    const res = await bg({ type: 'fetchText', url, referrer: location.href });
    if (res && res.ok) return { text: res.text, url: res.url || url };
    throw new Error((res && res.error) || 'halaman gagal dimuat');
  }
  function parsePage(text, url) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const b = doc.createElement('base'); b.href = url; doc.head.insertBefore(b, doc.head.firstChild);
    return doc;
  }
  function collectRemote(doc, url, pageNo) {
    let i = 0, n = 0;
    const add = (u, d, base) => {
      if (d.kind === 'canvas') return;
      const nu = normUrl(u, base); if (!nu || !/^https?:/i.test(nu) || S.remote.has(nu)) return;
      S.remote.set(nu, { url: nu, thumb: d.thumb ? normUrl(d.thumb, base) : null, kind: d.kind, link: d.link || '', ord: pageNo * 1e6 + (i++) });
      n++;
    };
    collectDoc(doc, add, { hiRes: S.o.hiRes, remote: true });
    const inDom = [...doc.querySelectorAll('img[src]')].filter(i => looksImg(i.getAttribute('src'))).length;
    if (S.o.deep && inDom < 3) { try { deepScanHtml(doc, add); } catch (e) {} }
    return n;
  }
  const waitProbes = async ms => { const t0 = Date.now(); await sleep(300); while ((S.probing || probeQueue.length) && Date.now() - t0 < ms) await sleep(300); };
  const speedCfg = () => ({ slow: [1, 700], normal: [2, 300], fast: [4, 100] }[S.o.crawlSpeed] || [2, 300]);

  function updateCrawlInfo() {
    const plan = detectPages(document, location.href), nx = findNext(document, location.href);
    $('crawlInfo').textContent = plan ? `Terdeteksi ${plan.max - plan.min + 1} halaman (nomor ${plan.min}-${plan.max}). Semua bisa diambil sekaligus tanpa membukanya satu per satu.`
      : nx ? 'Terdeteksi tombol "berikutnya". Halaman akan diikuti satu per satu di latar belakang.'
      : 'Pola halaman belum terdeteksi. Kalau galerinya punya banyak halaman, isi alamat manual di "Atur manual".';
  }

  async function crawlGallery() {
    if (S.crawl) return;
    readOpts(); saveOpts();
    S.crawl = { cancel: false };
    $('crawlGo').style.display = 'none'; $('crawlStop').style.display = ''; 
    const [conc, delay] = speedCfg(), cap = 100000; // tanpa batas; penjelajahan berhenti saat halaman habis atau dibatalkan
    const tpl = $('crawlTpl').value.trim();
    let fetched = 0, failed = 0, pagesTotal = 1, mode = '', cancelled = false;
    const bar = $('bar'), fill = bar.firstElementChild; bar.style.display = 'block';
    const progress = () => { fill.style.width = Math.min(95, fetched / Math.max(pagesTotal, 1) * 95) + '%'; say(`Memuat halaman ${fetched} dari ±${pagesTotal}… ${S.remote.size} gambar terkumpul`); };
    const pageTask = async (url, no) => {
      const r = await fetchHtml(url);
      collectRemote(parsePage(r.text, r.url), r.url, no);
    };
    try {
      let plan = null, queue = [];
      if (tpl && tpl.includes('{n}')) {
        mode = 'num'; S.curPageNum = -1;
        const a = Math.max(0, parseInt($('crawlFrom').value, 10) || 0), b = Math.max(a, parseInt($('crawlTo').value, 10) || a);
        for (let n = a; n <= b && queue.length < cap; n++) queue.push({ n, url: tpl.replace('{n}', n) });
        pagesTotal = queue.length;
      } else {
        plan = detectPages(document, location.href);
        if (plan) {
          mode = 'num'; S.curPageNum = plan.cur;
          for (let n = plan.min; n <= plan.max && queue.length < cap; n++) if (n !== plan.cur) queue.push({ n, url: plan.urlFor(n) });
          pagesTotal = queue.length + 1;
        } else mode = 'next';
      }
      if (mode === 'num') {
        let seenMax = plan ? plan.max : 0, miss = 0;
        const worker = async () => {
          while (!S.crawl.cancel && fetched < cap) {
            const t = queue.shift(); if (!t || miss >= 3) break;
            try {
              const r = await fetchHtml(t.url), doc = parsePage(r.text, r.url);
              collectRemote(doc, r.url, t.n); miss = 0;
              if (plan) { const p2 = detectPages(doc, r.url); if (p2 && p2.max > seenMax) { for (let k = seenMax + 1; k <= p2.max && fetched + queue.length < cap; k++) queue.push({ n: k, url: plan.urlFor(k) }); seenMax = p2.max; pagesTotal = Math.max(pagesTotal, seenMax - plan.min + 1); } }
            } catch (e) { failed++; miss++; }
            fetched++; progress(); await sleep(delay);
          }
        };
        await Promise.all(Array.from({ length: conc }, worker));
      } else {
        // tidak ada nomor halaman: ikuti tombol "berikutnya"
        S.curPageNum = 0; const visited = new Set([location.href.split('#')[0]]);
        let url = findNext(document, location.href), no = 1, empty = 0;
        while (url && !visited.has(url) && !S.crawl.cancel && fetched < cap && empty < 2) {
          visited.add(url); pagesTotal = Math.max(pagesTotal, fetched + 2);
          try {
            const r = await fetchHtml(url), doc = parsePage(r.text, r.url), before = S.remote.size;
            collectRemote(doc, r.url, no++); empty = S.remote.size === before ? empty + 1 : 0;
            url = findNext(doc, r.url);
          } catch (e) { failed++; break; }
          fetched++; progress(); await sleep(delay);
        }
      }
      S.crawl.cancelled = S.crawl.cancel;
      rescan(); say('Mengukur ukuran gambar…'); await waitProbes(30000); rescan();
      snap(); S.selected = []; S.list.forEach(i => setSel(i.url, true)); paintSel();
      const pages = tpl ? fetched : fetched + 1; S.pages = pages; cancelled = !!S.crawl.cancelled;
      say(`${cancelled ? 'Dihentikan. ' : ''}Ditemukan ${S.list.length} gambar dari ${pages} halaman, semuanya sudah terpilih.${failed ? ` (${failed} halaman gagal dimuat, klik Ambil semua halaman untuk mengulang)` : ''}`, failed ? 'warn' : 'ok');
      fill.style.width = '100%';
    } catch (e) { say('Gagal mengambil halaman: ' + e.message, 'err'); }
    S.crawl = null; $('crawlGo').style.display = ''; $('crawlStop').style.display = 'none'; setTimeout(() => { bar.style.display = 'none'; }, 1500);
    updateGalStat();
  }
  $('crawlGo').onclick = crawlGallery;
  $('crawlStop').onclick = () => { if (S.crawl) { S.crawl.cancel = true; say('Menghentikan…'); } };

  const G = { touched: false, extra: [], sig: '', pick: new Set(), preview: false, url: location.href.replace(/#[^0-9]*$/, ''), orig: new Map(), thumbOf: new Map(), full: new Map(), note: new Map(), thumb: new Map(), links: [], total: 0, loading: null, dl: [], cache: new Map(), lazy: new Set() };
  // Tautan thumbnail pada satu halaman daftar, sesuai urutan
  function linkGroups(doc, url) {
    const abs = a => { try { const u = new URL(a.getAttribute('href'), url); u.hash = ''; return u.origin === location.origin && !IMG_EXT.test(u.pathname) ? u.href : null; } catch (e) { return null; } };
    const groups = new Map(), gdt = [...doc.querySelectorAll('#gdt a[href]')];
    for (const a of gdt.length ? gdt : doc.querySelectorAll('a[href]')) {
      const im = a.querySelector('img'), bg = a.querySelector('[style*="url("]'), link = abs(a);
      if (!(im || bg) || !link || a.closest('aside,nav,footer,[class*="sidebar"],[class*="relat"],[class*="recommend"]')) continue;
      const k = gdt.length ? 'gdt' : new URL(link).pathname.split('/')[1].replace(/\d+/g, '#') + '|' + ((a.parentElement.parentElement || a.parentElement).className || '');
      (groups.get(k) || groups.set(k, new Set()).get(k)).add(link);
      // bentuk thumbnail dipakai untuk mengenali gambar aslinya
      if (bg) G.thumb.set(link, { r: parseFloat(bg.style.width) / parseFloat(bg.style.height) || 0 });
      else { const v = im.getAttribute('data-original') || im.getAttribute('data-src') || im.getAttribute('src'); try { G.thumb.set(link, { src: new URL(v, url).href }); } catch (e) {} }
    }
    return groups;
  }
  function mainKey(pages) {
    const all = new Map();
    for (const g of pages) for (const [k, set] of g) { const t = all.get(k) || all.set(k, new Set()).get(k); set.forEach(l => t.add(l)); }
    // utamakan: jumlahnya sama dengan yang ditulis situs, lalu alamat halaman gambar (/s/, view)
    const st = statedTotal(), score = ([, set]) => set.size + (st && set.size === st ? 1e7 : 0) + (/\/(s|[\w-]*view[\w-]*)[\/-]/i.test([...set][0]) ? 1e5 : 0);
    return ([...all].sort((a, b) => score(b) - score(a))[0] || [])[0];
  }
  function listLinks(doc, url) {
    const g = linkGroups(doc, url), links = [...(g.get(mainKey([g])) || [])];
    return links.length >= 3 ? links : [];
  }
  const statedTotal = () => { const t = document.body.innerText || document.body.textContent, m = /Showing\s+[\d,]+\s*-\s*[\d,]+\s+of\s+([\d,]+)\s+images/i.exec(t) || /(?:頁數|页数|張數|张数)\s*[:：]\s*([\d,]+)/.exec(t); const p = m || /\bPages?\s*[:：]\s*([\d,]+)/i.exec(t) || /\b([\d,]+)\s+pages\b/i.exec(t); const n = p ? +p[1].replace(/,/g, '') : 0; return n > 5000 || (n >= 1990 && n <= 2100) ? 0 : n; }; // angka mirip tahun / tak masuk akal diabaikan
  // /view/123/1, /view/123/2, ... : bila berurutan, sisanya bisa disusun sendiri
  function expandLinks(links, total) {
    const m = links.map(l => /^(.*\D)(\d+)(\/?(?:\.html?)?)$/.exec(l));
    if (!links.length || total <= links.length || m.some(x => !x || x[1] !== m[0][1] || x[3] !== m[0][3]) || !m.some(x => +x[2] === 1)) return links;
    return Array.from({ length: total }, (_, i) => m[0][1] + (i + 1) + m[0][3]);
  }
  async function revealAll() {
    for (let k = 0; k < 100; k++) {
      const btn = [...document.querySelectorAll('button,a,[role="button"]')].find(e => /^\s*(show all|load all|view all|show more|load more|lihat semua|muat semua|tampilkan semua)\s*$/i.test(e.textContent) && e.offsetParent && /^(#.*|javascript:.*)?$/i.test(e.getAttribute('href') || ''));
      if (!btn) return;
      const count = () => document.querySelectorAll('img').length, before = count();
      btn.click();
      for (let j = 0; j < 20 && count() === before; j++) await sleep(250);
      if (count() === before) return;
    }
  }
  function loadLinks() {
    if (!G.loading) G.loading = (async () => {
      const here = location.href.split('#')[0], [, delay] = speedCfg();
      const pages = new Map(), done = new Map(); // nomor -> alamat, alamat -> tautan gambar
      const addPages = (doc, url) => {
        const p = detectPages(doc, url);
        if (p) for (let n = p.min; n <= p.max && pages.size < 2000; n++) { const u = p.urlFor(n); if (u && !pages.has(n)) pages.set(n, u); }
      };
      addPages(document, here);
      done.set(here, linkGroups(document, here));
      let stale = 0, last = 0;
      for (let todo; (todo = [...pages].sort((x, y) => x[0] - y[0]).find(([, u]) => !done.has(u)));) {
        if (stale >= 3) break; // 3 halaman berturut-turut tanpa gambar baru: nomor halaman tidak nyata
        let r, err;
        for (let k = 0; k < 3 && !r; k++) { try { r = await fetchHtml(todo[1]); } catch (e) { err = e; await sleep(1000 * (k + 1)); } }
        if (!r) throw err;
        const doc = parsePage(r.text, r.url);
        done.set(todo[1], linkGroups(doc, r.url)); addPages(doc, r.url);
        let tot = 0; done.forEach(g => g.forEach(x => { tot += x.size; })); stale = tot > last ? 0 : stale + 1; last = tot;
        const nx = findNext(doc, r.url); // jaga-jaga bila pager tidak menampilkan semua nomor
        if (nx && ![...pages.values()].includes(nx) && pages.size < 2000) pages.set(Math.max(0, ...pages.keys()) + 1, nx);
        await sleep(delay);
      }
      const order = [...pages].sort((x, y) => x[0] - y[0]).map(p => p[1]);
      if (!order.includes(here)) { // halaman yang dibuka tanpa nomor di pager
        const n = +((here.match(/(?:[?&](?:page|p)=|page[-_\/])(\d+)/i) || [])[1] || 0);
        order.splice(n, 0, here);
      }
      const key = mainKey([...done.values()]);
      const seen = new Set(order.flatMap(u => [...((done.get(u) || new Map()).get(key) || [])]));
      const st = statedTotal();
      let links = expandLinks([...seen], st);
      if (links.length > seen.size) { try { const r = await fetchHtml(links[links.length - 1]); if (!/<img/i.test(r.text)) throw 0; } catch (e) { links = [...seen]; } }
      if (st > links.length) { await revealAll(); links = [...new Set([...links, ...(linkGroups(document, here).get(key) || [])])]; }
      G.links = links; G.lazy = new Set(links); setTotal(links.length);
      if (st && st !== G.links.length) say(`Situs menulis ${st} gambar, yang terbaca ${G.links.length}. Coba muat ulang halaman.`, 'warn');
    })().catch(e => { G.loading = null; throw e; });
    return G.loading;
  }
  function setTotal(n) {
    if (n !== G.total) { G.total = n; $('gFrom').value = n ? 1 : ''; $('gTo').value = n || ''; }
    paintGal();
  }
  function range() {
    const n = totalAll(), c = v => Math.min(n, Math.max(1, v));
    const a = c(+$('gFrom').value || 1), b = c(+$('gTo').value || n);
    return n ? [Math.min(a, b), Math.max(a, b)] : [0, -1];
  }
  const useOthers = () => !G.thumbs || S.o.focus === 'others', useMain = () => G.thumbs && S.o.focus !== 'others';
  function paintGal() {
    const t = G.total ? totalAll() : 0;
    if (t && t !== G.shown) { G.shown = t; $('gFrom').value = 1; $('gTo').value = t; G.pick = new Set([...G.pick].filter(k => k <= t)); }
    const m = useMain() ? chosen().length : 0, n = m + (useOthers() ? S.selected.length : 0);
    if (useMain()) $('count').textContent = G.total ? `${totalAll()} ${S.o.focus === 'all' ? 'gambar' : 'gambar utama'} · ${m} dipilih` : 'Menghitung gambar…';
    $('galN').textContent = G.total ? `Gambar 1-${totalAll()}` : 'Gambar';
    $('galName').textContent = 'Nama file: ' + baseName();
    $('undo').disabled = !S.undo.length; $('redo').disabled = !S.redo.length; updMerge();
    if (S.o.mode === 'page') { $('make').disabled = S.busy || !n; $('makeTxt').textContent = n ? `Unduh ${n}` : 'Pilih gambar'; }
  }
  ['gFrom', 'gTo'].forEach(id => $(id).addEventListener('change', () => { G.touched = true; snap(); const [a, b] = range(); G.pick = new Set(Array.from({ length: b - a + 1 }, (_, i) => a + i)); paintPick(); }));
  const SIDE_SEL = 'header,nav,aside,footer,[class*="sidebar"],[class*="banner"],[class*="avatar"],[class*="comment"],[class*="related"],[class*="recommend"],[class^="ads"],[id^="ads"]';
  function imageCands(doc) {
    const all = new Set(), side = new Set();
    const add = (u, d, base) => { const nu = normUrl(u, base); if (nu && /^https?:/i.test(nu)) { all.add(nu); if (JUNK.test(nu) || (d && d.el && d.el.closest && d.el.closest(SIDE_SEL) && !d.el.matches('body,html'))) side.add(nu); } };
    collectDoc(doc, add, { hiRes: true, remote: true });
    const og = doc.querySelector('meta[property="og:image"]'), ou = og && normUrl(og.getAttribute('content'), doc.baseURI);
    if (ou && !all.has(ou)) { all.add(ou); side.add(ou); }
    return { all, side };
  }
  // gambar yang muncul di lebih dari satu halaman gambar = iklan/hiasan situs
  function findAds() {
    return G.ads || (G.ads = (async () => {
      const seen = new Set(), ads = new Set();
      for (const l of G.links.slice(0, 3)) {
        try { const r = await fetchHtml(l); imageCands(parsePage(r.text, r.url)).all.forEach(u => (seen.has(u) ? ads : seen).add(u)); } catch (e) {}
      }
      return ads;
    })());
  }
  // halaman yang gambarnya baru dipasang oleh JavaScript: buka diam-diam di bingkai tersembunyi
  function renderPage(link, ads, thumb) {
    return new Promise(res => {
      const f = document.createElement('iframe'); let n = 0, seen = 0, last = '', same = 0;
      f.setAttribute('sandbox', 'allow-same-origin allow-scripts'); f.setAttribute('aria-hidden', 'true');
      f.style.cssText = 'position:fixed;left:-20000px;top:0;width:1200px;height:900px;visibility:hidden;border:0';
      const end = url => { clearInterval(iv); f.remove(); res({ url, seen }); };
      const iv = setInterval(() => {
        let top = null, area = 90000;
        try {
          const imgs = [...f.contentDocument.images]; seen = imgs.length;
          for (const i of imgs) { const u = i.currentSrc || i.src, a = i.naturalWidth * i.naturalHeight; if (/^https?:/i.test(u) && u !== thumb && !ads.has(u) && a > area) { top = u; area = a; } }
        } catch (e) {}
        same = top && top === last ? same + 1 : 0; last = top;
        if (same >= 2 || ++n >= 20) end(top);
      }, 500);
      f.src = link; document.documentElement.appendChild(f);
    });
  }
  async function resolveFull(link) {
    let why = '';
    if (/\.(jpe?g|png|webp|gif|avif)$/i.test(link.split(/[?#]/)[0]) && !/\.(php|html?)/i.test(link)) { const d = await probeDims(link).catch(() => null); if (d) return link; }
    const r = await fetchHtml(link), doc = parsePage(r.text, r.url), main = doc.querySelector('#img, #gimg, #picarea, img#image, img#main-image');
    const ms = main && (main.getAttribute('data-src') || main.getAttribute('src'));
    let best = ms ? new URL(ms, r.url).href : null;
    if (!best) {
      const { all, side } = imageCands(doc), ads = await findAds();
      const t = G.thumb.get(link) || {};
      if (!t.r && t.src) { const d = await probeDims(t.src).catch(() => null); if (d) t.r = d.w / d.h; }
      const low = u => ads.has(u) || side.has(u);
      const list = [...all].filter(u => u !== t.src).sort((x, y) => low(x) - low(y)).slice(0, 40);
      let score = 0, spare = null, spareScore = 0;
      for (const u of list) {
        const d = await probeDims(u).catch(() => null); if (!d || d.w * d.h < 90000) continue;
        const same = t.r && Math.abs(d.w / d.h / t.r - 1) < 0.08, sc = d.w * d.h * (same ? 1000 : 1);
        if (!low(u)) { if (sc > score) { best = u; score = sc; } }
        // cadangan: gambar halaman sebelah sering ikut dimuat lebih dulu, jadi terlihat seperti iklan
        else if ((same || !t.r) && sc > spareScore) { spare = u; spareScore = sc; }
      }
      best = best || spare;
      const big = async urls => {
        let top = null, area = 90000;
        for (const u of urls) { if (u === t.src || ads.has(u)) continue; const d = await probeDims(u).catch(() => null); if (d && d.w * d.h > area) { top = u; area = d.w * d.h; } }
        return top;
      };
      if (!best) { // alamat gambar ditulis di dalam script/JSON halaman
        const inCode = new Set();
        deepScanHtml(doc, (u, d, base) => { const nu = normUrl(u, base); if (nu && /^https?:/i.test(nu) && !all.has(nu)) inCode.add(nu); });
        best = await big([...inCode].slice(0, 30));
      }
      let seen = 0;
      if (!best && sameOrigin(link, location.href)) { const shot = await renderPage(link, ads, t.src); best = shot.url; seen = shot.seen; }
      if (!best) why = `halaman ${Math.round(r.text.length / 1024)} KB, ${all.size} calon gambar, ${seen} gambar saat dirender, judul "${(doc.title || '').slice(0, 40)}"`;
    }
    const full = doc.querySelector('a[href*="fullimg"]');
    if (full) G.orig.set(link, new URL(full.getAttribute('href'), r.url).href);
    if (!best || /\/509s?\.gif/i.test(best)) throw new Error(best ? 'batas unduhan situs tercapai' : `gambar penuh tidak ditemukan (${why})`);
    return best;
  }
  const isImg = b => b && b.length > 12 && ((b[0] === 0xFF && b[1] === 0xD8) || (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0x47 && b[1] === 0x49) || (b[0] === 0x52 && b[8] === 0x57) || (b[0] === 0x42 && b[1] === 0x4D) || (b[4] === 0x66 && b[5] === 0x74));
  async function mergeGif(keys, gifs, bmps, sizes, v, W, H) {
    const csec = d => d > 1 ? d : 10; // jeda 0/1 diputar 100 ms oleh browser
    const frames = gifs.map(g => g ? g.frames.map(f => csec(f.delay || 0)) : null);
    const total = Math.max(...frames.map(f => f ? f.reduce((a, d) => a + d, 0) : 0));
    // titik waktu pergantian frame dari semua GIF; yang pendek diulang sampai yang terpanjang selesai
    const marks = new Set([0]);
    frames.forEach(f => { if (!f || f.length < 2) return; for (let t = 0, i = 0; t < total && marks.size < 600; t += f[i % f.length], i++) marks.add(t); });
    let times = [...marks].sort((a, b) => a - b);
    times = times.filter((t, i) => !i || t - times[i - 1] >= 2).slice(0, 300);
    const k = Math.min(1, 1600 / Math.max(W, H), Math.sqrt(1e8 / (W * H * times.length)));
    const size = sizes.map(z => [Math.max(1, Math.round(z[0] * k)), Math.max(1, Math.round(z[1] * k))]);
    const OW = v ? Math.max(...size.map(z => z[0])) : size.reduce((a, z) => a + z[0], 0), OH = v ? size.reduce((a, z) => a + z[1], 0) : Math.max(...size.map(z => z[1]));
    const parts = [];
    for (let i = 0; i < keys.length; i++) {
      const fit = src => { const c = document.createElement('canvas'); c.width = size[i][0]; c.height = size[i][1]; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c; };
      if (!frames[i] || frames[i].length < 2) { parts.push({ list: [fit(bmps[i])], ends: [Infinity], len: Infinity }); continue; }
      const list = [], ends = [], e = S.edits.get(keys[i]); let t = 0;
      for await (const f of gifFrames(gifs[i])) { list.push(fit(e ? applyEdit(f.screen, gifs[i].W, gifs[i].H, e) : f.screen)); ends.push(t += frames[i][list.length - 1]); }
      parts.push({ list, ends, len: t });
    }
    bmps.forEach(b => { if (b.close) b.close(); });
    const cv = document.createElement('canvas'); cv.width = OW; cv.height = OH; const cx = cv.getContext('2d', { willReadFrequently: true });
    const out = [];
    for (let n = 0; n < times.length; n++) {
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, OW, OH);
      let o = 0;
      parts.forEach((p, i) => { const at = p.len === Infinity ? 0 : times[n] % p.len; const img = p.list[Math.max(0, p.ends.findIndex(x => x > at))]; cx.drawImage(img, v ? 0 : o, v ? o : 0); o += size[i][v ? 1 : 0]; });
      out.push({ d: cx.getImageData(0, 0, OW, OH).data, w: OW, h: OH, delay: (n + 1 < times.length ? times[n + 1] : Math.max(total, times[n] + 2)) - times[n] });
    }
    return encodeGif(out, 0);
  }
  async function composeMerge(url, anim = !['pdf', 'long'].includes(S.o.format)) {
    const m = S.merges.find(x => mkey(x.id) === url); if (!m) throw new Error('grup gabungan tidak ditemukan');
    const bmps = [], datas = [];
    for (const k of ord(m)) {
      const data = await jobBytes(k); datas.push(data);
      const b = await createImageBitmap(new Blob([data])), e = S.edits.get(k);
      if (e) { bmps.push(applyEdit(b, b.width, b.height, e)); b.close(); } else bmps.push(b);
    }
    const v = m.dir === 'v', W0 = Math.max(...bmps.map(b => b.width)), H0 = Math.max(...bmps.map(b => b.height));
    let sizes = bmps.map(b => v ? [W0, Math.round(b.height * W0 / b.width)] : [Math.round(b.width * H0 / b.height), H0]);
    let W = v ? W0 : sizes.reduce((a, z) => a + z[0], 0), H = v ? sizes.reduce((a, z) => a + z[1], 0) : H0;
    const k = Math.min(1, 16000 / Math.max(W, H), Math.sqrt(1.2e8 / (W * H)));
    if (k < 1) { sizes = sizes.map(z => [Math.max(1, Math.round(z[0] * k)), Math.max(1, Math.round(z[1] * k))]); W = v ? Math.max(...sizes.map(z => z[0])) : sizes.reduce((a, z) => a + z[0], 0); H = v ? sizes.reduce((a, z) => a + z[1], 0) : Math.max(...sizes.map(z => z[1])); }
    const gifs = datas.map(d => anim && sniff(d).type === 'gif' ? readGif(d) : null);
    if (gifs.some(g => g && g.frames.length > 1)) {
      S.dims.set(url, { w: W, h: H });
      return mergeGif(ord(m), gifs, bmps, sizes, v, W, H);
    }
    const cv = new OffscreenCanvas(W, H), cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H); cx.imageSmoothingQuality = 'high';
    let o = 0; bmps.forEach((b, i) => { v ? cx.drawImage(b, 0, o, sizes[i][0], sizes[i][1]) : cx.drawImage(b, o, 0, sizes[i][0], sizes[i][1]); o += v ? sizes[i][1] : sizes[i][0]; if (b.close) b.close(); });
    S.dims.set(url, { w: W, h: H });
    const png = S.o.imgFmt === 'png' && S.o.format !== 'pdf';
    return new Uint8Array(await (await cv.convertToBlob({ type: png ? 'image/png' : 'image/jpeg', quality: 0.95 })).arrayBuffer());
  }
  async function bestBytes(url) {
    if (url.startsWith('merge:')) return composeMerge(url);
    const link = G.lazy.has(url) ? url : G.thumbOf.get(url);
    if (!link) return getBytes(url);
    const shown = G.full.get(link) || await resolveFull(link), orig = G.orig.get(link);
    G.full.set(link, shown);
    if (orig) {
      try { const b = await getBytes(orig); if (isImg(b)) { G.note.delete(url); return b; } } catch (e) {}
      G.note.set(url, 'versi tampilan: file asli ditolak situs (perlu login/kuota)');
    }
    try { return await getBytes(shown); } catch (e) { G.full.delete(link); throw e; }
  }
  // #komentar dsb. bukan pindah halaman; hash yang berisi angka (#page=2) dihitung pindah
  const pageKey = () => location.href.replace(/#[^0-9]*$/, '');
  function resetIfMoved() {
    if (G.url === pageKey()) return false;
    G.url = pageKey(); S.frameItems.clear(); G.links = []; G.lazy = new Set(); G.loading = null; G.ads = null; G.total = 0; G.dl = [];
    [G.orig, G.thumbOf, G.full, G.note, G.thumb, G.cache, PM].forEach(m => m.clear());
    G.touched = false; G.prevAll = null; G.sig = ''; G.pick = new Set(); G.rev = false; S.merges = [];
    S.known.clear(); S.autoSel = true; S.selFocus = null;
    S.remote.clear(); S.selected = []; S.touched = false;
    return true;
  }
  const wait = []; let running = 0, seenObs = null;
  function failCell(c, e) {
    c.title = 'Gagal dimuat: ' + e.message;
    if (c.querySelector('.why')) return;
    const d = document.createElement('div'); d.className = 'why'; d.textContent = 'Gagal: ' + e.message; c.appendChild(d);
  }
  // ukuran asli gambar (gabungan: dihitung dari bagian-bagiannya)
  function showDim(c) {
    const d = c.querySelector('.dim'); if (!d) return;
    const ims = [...c.querySelectorAll('img:not(.evw)')];
    if (!ims.length || !ims.every(i => i.dataset.full && i.complete && i.naturalWidth)) return;
    const m = c.dataset.mid && S.merges.find(x => String(x.id) === c.dataset.mid);
    let w = ims[0].naturalWidth, h = ims[0].naturalHeight;
    if (m && m.dir === 'v') { w = Math.max(...ims.map(i => i.naturalWidth)); h = ims.reduce((a, i) => a + Math.round(i.naturalHeight * w / i.naturalWidth), 0); }
    else if (m) { h = Math.max(...ims.map(i => i.naturalHeight)); w = ims.reduce((a, i) => a + Math.round(i.naturalWidth * h / i.naturalHeight), 0); }
    if (d.dataset.o !== undefined) d.dataset.o = `${w}×${h}`; else d.textContent = `${w}×${h}`;
  }
  function pump() {
    while (running < 3 && wait.length) {
      const c = wait.shift(); running++;
      (async () => { for (const im of c.querySelectorAll('img[data-n]')) {
        const link = G.links[im.dataset.n - 1], t = (G.thumb.get(link) || {}).src;
        if (t && !im.getAttribute('src')) im.src = t;
        const u = G.full.get(link) || await resolveFull(link); G.full.set(link, u);
        im.onerror = () => { im.onerror = null; getBytes(u).then(b => { im.src = URL.createObjectURL(new Blob([b])); }).catch(e => failCell(c, e)); };
        im.onload = () => { im.dataset.full = '1'; showDim(c); };
        im.src = u;
      } })()
        .catch(e => failCell(c, e)).finally(() => { running--; pump(); });
    }
  }
  function paintPick() {
    const at = new Map(chosen().map((n, k) => [n, k + 1])); // nomor urut pilihan
    $('gGrid').querySelectorAll('.gc').forEach(c => {
      const n = +c.dataset.n; c.classList.toggle('on', G.pick.has(n));
      let o = c.querySelector('.ord'); if (!o) { o = document.createElement('em'); o.className = 'ord'; c.appendChild(o); }
      o.textContent = at.get(n) || '';
    });
    paintGal();
  }
  const totalAll = () => (G.links.length || G.total) + (S.o.focus === 'all' ? G.extra.length : 0);
  function defaultPick() {
    if (G.touched) return;
    G.pick = new Set(Array.from({ length: S.selFocus === 'all' ? totalAll() : G.links.length || G.total }, (_, i) => i + 1));
    $('gFrom').value = totalAll() ? 1 : ''; $('gTo').value = totalAll() || '';
    paintPick();
  }
  async function paintPreview() {
    const box = $('gGrid');
    if (!G.thumbs) return;
    try { await loadLinks(); } catch (e) { say('Gagal memuat preview: ' + e.message, 'err'); return; }
    G.extra = S.o.focus === 'all' ? S.list.map(i => i.url) : [];
    const sig = G.links.length + '|' + G.extra.join(' ') + '|' + JSON.stringify(S.merges);
    if (sig === G.sig) return;
    G.sig = sig;
    const all = G.links.concat(G.extra);
    // pilihan mengikuti gambarnya (bukan nomornya), dan gambar baru ikut terpilih
    if (G.touched && G.prevAll) {
      const picked = new Set([...G.pick].map(n => G.prevAll[n - 1])), old = new Set(G.prevAll);
      G.pick = new Set(all.map((u, i) => picked.has(u) || (S.autoSel !== false && !old.has(u) && (i < G.links.length || S.selFocus === 'all')) ? i + 1 : 0).filter(Boolean));
    }
    G.prevAll = all;
    const cell = n => {
      const u = all[n - 1], m = mergeOfKey(u);
      if (m && m.keys[0] !== u) return '';
      if (m) {
        const parts = ord(m).map(k => { const q = all.indexOf(k) + 1; return { n: q, url: k, w: (S.dims.get(G.full.get(k)) || {}).w, h: (S.dims.get(G.full.get(k)) || {}).h }; });
        return `<div class="gc mgc" data-n="${n}" data-mid="${m.id}">${mergedPreview(parts, m.dir, p => `data-n="${p.n}" alt=""`)}<b>${n}</b>${mergedCtl(m.dir)}<span class="dim"></span></div>`;
      }
      return n <= G.links.length ? `<div class="gc" data-n="${n}"><img data-n="${n}" alt=""><b>${n}</b><button class="ed" data-e="1" title="Edit / potong gambar ini">${ic('pencil', 14)}<span>Edit</span></button><span class="dim"></span></div>` : `<div class="gc ot" data-n="${n}"><img alt="" src="${esc(u)}"><b>${n}</b><button class="ed" data-e="1" title="Edit / potong gambar ini">${ic('pencil', 14)}<span>Edit</span></button><span class="dim"></span></div>`;
    };
    box.innerHTML = all.map((_, i) => cell(i + 1)).join('');
    decorateMj(box, '.gc');
    box.querySelectorAll('.gc.ot img').forEach(im => { im.dataset.full = '1'; const c = im.closest('.gc'); if (im.complete) showDim(c); else im.onload = () => showDim(c); });
    if (seenObs) seenObs.disconnect();
    wait.length = 0;
    seenObs = new IntersectionObserver(es => { es.forEach(e => { if (e.isIntersecting) { seenObs.unobserve(e.target); wait.push(e.target); } }); pump(); }, { rootMargin: '300px' });
    box.querySelectorAll('.gc:not(.ot)').forEach(c => seenObs.observe(c));
    updMerge();
    defaultPick(); paintPick(); applyPreviews();
  }
  const gm = () => G.thumbs && S.o.focus !== 'others';
  const entryUrl = n => n <= G.links.length ? G.links[n - 1] : G.extra[n - G.links.length - 1];
  const mergeOfKey = k => S.merges.find(m => m.keys.includes(k));
  const hiddenN = n => { const m = mergeOfKey(entryUrl(n)); return !!m && m.keys[0] !== entryUrl(n); };
  function updMerge() {}
  $('selAll').onclick = () => { snap(); S.autoSel = true; S.touched = G.touched = true; if (gm()) { G.pick = new Set(Array.from({ length: totalAll() }, (_, i) => i + 1)); paintPick(); } else { S.selected = []; S.list.forEach(i => setSel(i.url, true)); paintSel(); } };
  $('selNone').onclick = () => { snap(); S.autoSel = false; S.touched = G.touched = true; if (gm()) { G.pick = new Set(); paintPick(); } else { S.selected = []; paintSel(); } };
  let gAnchor = 0, gOn = true;
  $('gGrid').addEventListener('mousedown', e => { if (e.shiftKey) e.preventDefault(); });
  $('gGrid').onclick = e => {
    const c = e.target.closest('.gc'); if (!c) return; const n = +c.dataset.n;
    if (e.target.closest('[data-e]')) { openEditor(c.dataset.mid ? mkey(c.dataset.mid) : entryUrl(n), n); return; }
    G.touched = true; snap();
    if (e.shiftKey && gAnchor) { for (let i = Math.min(gAnchor, n); i <= Math.max(gAnchor, n); i++) gOn ? G.pick.add(i) : G.pick.delete(i); }
    else { gOn = !G.pick.has(n); gOn ? G.pick.add(n) : G.pick.delete(n); gAnchor = n; }
    paintPick();
  };
  $('rescan2').onclick = async () => {
    if (S.busy) return;
    say('Memindai ulang…');
    await revealAll(); G.loading = null; G.total = 0; G.pick.clear(); G.rev = false; G.touched = false; G.prevAll = null; G.sig = ''; $('gGrid').innerHTML = '';
    try { await loadLinks(); say(`Terbaca ${G.links.length} gambar.`, 'ok'); paintPreview(); } catch (e) { say('Gagal memindai: ' + e.message, 'err'); }
  };
  // nomor yang akan diunduh
  function chosen() { if (!G.thumbs) return []; const a = [...G.pick].sort((x, y) => x - y).filter(n => !hiddenN(n)); return G.rev ? a.reverse() : a; }
  async function jobBytes(url) {
    if (G.cache.has(url)) return G.cache.get(url);
    let err;
    for (let k = 0; k < 3 && !S.cancel; k++) {
      try {
        const b = await bestBytes(url);
        if (!isImg(b) && !/\.svg/i.test(url)) throw new Error('balasan situs bukan gambar');
        G.cache.set(url, b);
        return b;
      } catch (e) { err = e; await sleep(800 * (k + 1)); }
    }
    throw err || new Error('dibatalkan');
  }
  function mark(url, state, info) {
    const d = G.dl.find(x => x.url === url); if (!d) return;
    d.state = state; d.info = info || G.note.get(url) || ''; paintDl();
  }
  function paintDl() {
    const f = $('dlFilter').value;
    $('dlCard').style.display = S.o.mode === 'list' ? '' : 'none';
    $('dlEmpty').style.display = G.dl.length || S.jobs.size ? 'none' : '';
    const vids = [...S.jobs.values()].reverse().filter(j => !f || j.state === f).map(j => `<div class="dlr ${j.state}"><span>${j.state === 'proses' ? j.pct + '%' : ''}</span><b>${j.state}</b><span>${esc(j.label)}${j.state === 'gagal' ? ': ' + esc(j.text) : ''}${j.state === 'proses' ? `<div class="job"><i style="width:${j.pct}%"></i></div>` : ''}${(j.state === 'antri' || j.state === 'proses') && !j.id.startsWith('siap') ? ` <button class="small" data-c="${esc(j.id)}">Batal</button>` : ''}${j.state === 'gagal' && j.retry ? ` <button class="small" data-r="${esc(j.id)}">Ulangi</button>` : ''}</span></div>`).join('');
    $('cancel').style.display = S.busy || activeJobs().length ? '' : 'none';
    $('dlList').innerHTML = vids + G.dl.filter(d => !f || d.state === f).map(d => `<div class="dlr ${d.state}"><span>${d.n}</span><b>${d.state}</b><span>${esc(d.info || 'Gambar ' + d.n)}</span></div>`).join('');
    $('dlRetry').style.display = !S.busy && G.dl.some(d => d.state === 'gagal') ? '' : 'none';
  }
  $('dlFilter').onchange = paintDl;
  async function startDownload(retry) {
    if (S.busy) return;
    if (resetIfMoved()) { detect(); setMode('page'); say('Halaman sudah berganti. Cek jumlah dan nama, lalu klik Unduh lagi.', 'warn'); return; }
    S.renamed = '';
    S.stamp = new Date(); S.askedSave = false;
    S.who = window.__miVideo && window.__miVideo.author ? await window.__miVideo.author() : null;
    await loadTokens();
    readOpts(); saveOpts();
    S.busy = true; S.cancel = false; say('');
    S.cancelled = new Promise((_, no) => { S.abort = () => no(new Error('dibatalkan')); }); S.cancelled.catch(() => {}); $('cancel').style.display = ''; $('make').disabled = true;
    const bar = $('bar'), fill = bar.firstElementChild; bar.style.display = 'block'; fill.style.width = '0';
    try {
      if (!retry) {
        const items = [];
        if (useMain()) { say('Menyiapkan daftar gambar…'); await loadLinks(); defaultPick(); chosen().forEach(n => { const u = entryUrl(n), m = mergeOfKey(u); items.push({ url: m ? mkey(m.id) : u, n }); }); }
        if (useOthers()) S.selected.forEach((url, k) => items.push({ url, n: (G.thumbs ? G.total : 0) + k + 1 }));
        G.cache.clear(); G.dl = items.map(d => ({ ...d, state: 'antri' }));
      }
      setMode('list');
      // foto satu-satu cukup mengulang yang gagal; PDF/ZIP disusun ulang (yang sudah terunduh dipakai lagi)
      const todo = G.dl.filter(d => !retry || S.o.format !== 'folder' || d.state === 'gagal');
      todo.forEach(d => { d.state = 'antri'; d.info = ''; });
      paintDl();
      await runExport(fill, todo.map(d => d.url));
      if (!S.cancel && !G.dl.some(d => d.state === 'gagal')) G.cache.clear(); // lepas memori setelah semua berhasil
    } catch (e) { say('Gagal: ' + e.message, 'err'); }
    S.busy = false; S.stamp = null; $('cancel').style.display = 'none'; setTimeout(() => { bar.style.display = 'none'; }, 1500);
    paintSel(); paintDl();
    if (S.renamed) say(`Nama file diubah oleh Chrome/ekstensi lain menjadi “${S.renamed}”. Matikan ekstensi pengunduh lain (mis. eh helper), lalu unduh lagi.`, 'warn');
  }
  $('dlRetry').onclick = () => startDownload(true);
  $('make').onclick = () => startDownload(false);

  function updateGalStat() {}
  // di medsos, isi "Konten utama" adalah seluruh foto postingan yang dibuka, bukan komentar atau saran
  async function loadPost() {
    const key = pageKey();
    if (S.postKey === key) return;
    S.postKey = key; S.post = null;
    const api = window.__miVideo;
    const list = api && api.post ? await api.post() : null;
    if (S.postKey !== key || !list) return;
    S.post = list;
    if (!list.some(p => !p.video)) return; // postingan video saja: tab Gambar tetap seperti biasa
    G.thumbs = false; S.touched = false; S.restored = false; S.selected = []; S.selFocus = null; S.known.clear(); S.gridKey = '';
    if (S.o.mode === 'page') { layout(); rescan(); }
  }
  function detect() {
    resetIfMoved();
    loadPost();
    G.thumbs = !S.post && listLinks(document, location.href).length > 0;
    G.thumb.forEach((t, l) => { if (t.src) G.thumbOf.set(t.src, l); });
  }
  function layout() {
    const main = useMain(), oth = useOthers();
    ['pickCard', 'tools'].forEach(id => { $(id).style.display = ''; $('focusCard').style.display = ''; });
    $('rngRow').style.display = oth ? '' : 'none'; $('gRng').style.display = main ? '' : 'none';
    $('galExtra').style.display = 'block'; $('rescan2').style.display = G.thumbs && !oth ? '' : 'none'; $('toolsOth').style.display = 'contents'; $('rescan').style.display = G.thumbs && !oth ? 'none' : '';
    $('gGrid').style.display = main ? '' : 'none'; $('grid').style.display = oth ? '' : 'none';
    $('focusCard').querySelector('option[value="main"]').textContent = 'Konten utama';
  }
  function setMode(m) {
    S.o.mode = m;
    const video = m === 'video';
    $('vidList').style.display = video ? 'flex' : 'none';
    $('listBtn').classList.toggle('act', m === 'list');
    $('fmt').style.display = $('make').style.display = video ? 'none' : '';
    $('vidGo').style.display = video ? '' : 'none'; $('vidBar').style.display = video ? 'flex' : 'none';
    root.querySelectorAll('#modeSeg button').forEach(b => b.classList.toggle('act', b.dataset.m === m));
    const list = m === 'list';
    if (video) { ['focusCard', 'gGrid', 'pickCard', 'tools', 'grid', 'dlCard'].forEach(id => { $(id).style.display = 'none'; }); paintVideos(); return; }
    if (list) { ['focusCard', 'gGrid', 'pickCard', 'tools', 'grid'].forEach(id => { $(id).style.display = 'none'; }); paintDl(); return; }
    if (resetIfMoved()) detect();
    layout(); rescan(); paintDl(); paintPreview();
    if (G.thumbs) {
      const n = statedTotal(); if (n && n <= 5000 && !(n >= 1990 && n <= 2100)) setTotal(n); else paintGal();
      loadLinks().catch(e => say('Gagal menghitung: ' + e.message, 'err'));
    }
  }
  root.querySelectorAll('#modeSeg button').forEach(b => b.onclick = () => setMode(b.dataset.m));


  loadTokens();
  bg({ type: 'perm' }).then(r => { if (r && r.ok === false) { S.noPerm = true; say('Akses ke semua situs belum diizinkan, jadi gambar dari server lain bisa gagal diambil. Klik ikon ekstensi lagi lalu pilih Izinkan.', 'warn'); } }).catch(() => {});

  // preview yang gagal dimuat browser (hotlink, CSP, lazy-load) diambil lewat jalur yang sama dengan unduhan
  const healQ = []; let healing = 0;
  const mimeOf = b => b[0] === 0xFF ? 'image/jpeg' : b[0] === 0x89 ? 'image/png' : b[0] === 0x47 ? 'image/gif' : b[0] === 0x52 ? 'image/webp' : 'image/avif';
  function healRun() {
    while (healing < 3 && healQ.length) {
      const im = healQ.shift(); healing++;
      (async () => { const b = await getBytes(im.getAttribute('src')); if (isImg(b)) im.src = URL.createObjectURL(new Blob([b], { type: mimeOf(b) })); })()
        .catch(() => {}).finally(() => { healing--; healRun(); });
    }
  }
  root.addEventListener('error', e => {
    const im = e.target;
    if (im.tagName === 'IMG' && im.closest('.card,.gc') && !im.dataset.h && (im.dataset.o = im.getAttribute('src')) && /^https?:/i.test(im.getAttribute('src') || '')) { im.dataset.h = 1; healQ.push(im); healRun(); }
  }, true);

  // ================================================================== bahasa (Indonesia / English)
  const { EN, FR } = window.__miLang;
  const trEn = t => { const k = t.trim(); if (EN[k] !== undefined) return t.replace(k, EN[k]); let o = t; for (const [a, b] of FR) o = o.replace(a, b); return o; };
  const origTxt = new WeakMap(), doneTxt = new WeakMap(), origAttr = new WeakMap();
  function trNode(n) {
    if (S.o.lang !== 'en') { if (doneTxt.get(n) === n.data) { n.data = origTxt.get(n); doneTxt.delete(n); } return; }
    if (doneTxt.get(n) === n.data) return;
    const o = n.data, e = trEn(o); origTxt.set(n, o);
    if (e !== o) { doneTxt.set(n, e); n.data = e; } else doneTxt.delete(n);
  }
  function trEl(el) {
    for (const a of ['placeholder', 'title']) {
      const v = el.getAttribute && el.getAttribute(a); if (v == null) continue;
      const m = origAttr.get(el) || {}, cur = m[a];
      if (S.o.lang !== 'en') { if (cur && cur.en === v) { el.setAttribute(a, cur.id); delete m[a]; } continue; }
      if (cur && cur.en === v) continue;
      const e = trEn(v); if (e !== v) { m[a] = { id: v, en: e }; origAttr.set(el, m); el.setAttribute(a, e); }
    }
  }
  function trTree(node) {
    if (node.nodeType === 3) return trNode(node);
    if (node.nodeType === 11) return node.childNodes.forEach(trTree);
    if (node.nodeType !== 1 || /^(STYLE|SCRIPT)$/.test(node.tagName)) return;
    trEl(node); node.childNodes.forEach(trTree);
  }
  new MutationObserver(ms => ms.forEach(m => { if (m.type === 'characterData') trNode(m.target); else if (m.type === 'attributes') trEl(m.target); else m.addedNodes.forEach(trTree); }))
    .observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  function applyLang() { trTree(root); }

  // ================================================================== opsi, penyimpanan, siklus hidup
  const DEFAULTS = JSON.parse(JSON.stringify(S.o));
  const IDS_CHK = { gifs: 'gifs', deep: 'deep', hiRes: 'hires', basket: 'basket', useFolder: 'useFolder', cleanTitle: 'cleanTitle', autoClose: 'autoClose' };
  const IDS_VAL = { wide: 'wideSel', format: 'fmt', focus: 'focus', loc: 'loc', folder: 'folder', subName: 'subName', namePattern: 'namePattern', startNum: 'startNum', crawlSpeed: 'crawlSpeed', minMain: 'minMain', page: 'page', quality: 'quality', imgFmt: 'imgFmt', margin: 'margin', pngMode: 'pngMode', limitMB: 'limitMB', maxPages: 'maxPages', theme: 'themeSel', lang: 'langSel', side: 'sideSel' };
  function readOpts() {
    const o = S.o;
    for (const [k, id] of Object.entries(IDS_CHK)) o[k] = $(id).checked;
    for (const [k, id] of Object.entries(IDS_VAL)) o[k] = $(id).value;
    o.wide = String(o.wide) === 'true'; o.margin = +o.margin || 0; o.folder = String(o.folder).trim() || 'MiDownloader'; o.name = String(o.name).trim();
    o.limitMB = Math.max(0, +o.limitMB || 0); o.maxPages = Math.max(0, Math.round(+o.maxPages || 0));
    o.startNum = Math.max(0, Math.round(+o.startNum || 0)); o.minMain = Math.max(0, Math.round(+o.minMain || 0));
  }
  function writeOpts() {
    const o = S.o;
    for (const [k, id] of Object.entries(IDS_CHK)) $(id).checked = !!o[k];
    for (const [k, id] of Object.entries(IDS_VAL)) $(id).value = o[k];
    $('customBox').style.display = o.loc === 'custom' ? 'flex' : 'none';
  }
  const GLOBAL_KEYS = ['v7', 'v14', 'lang', 'gifs', 'crawlSpeed', 'minMain', 'format', 'loc', 'folder', 'useFolder', 'layout', 'cleanTitle', 'namePattern', 'startNum', 'theme', 'side', 'wide', 'autoClose', 'basket', 'deep', 'hiRes', 'imgFmt'];
  const SITE_KEYS = ['page', 'quality', 'margin', 'pngMode', 'limitMB', 'maxPages', 'focus'];
  const pick = (o, ks) => Object.fromEntries(ks.map(k => [k, o[k]]));
  const ownKey = 'mipdf_own:' + location.hostname.replace(/^www\./, '');
  function saveOpts() {
    try {
      if (S.own) { chrome.storage.local.set({ [ownKey]: pick(S.o, GLOBAL_KEYS.concat(SITE_KEYS)) }); return; }
      chrome.storage.local.get('mipdf_sites', d => {
        const sites = (d && d.mipdf_sites) || {}; sites[location.hostname] = pick(S.o, SITE_KEYS);
        chrome.storage.local.set({ mipdf: pick(S.o, GLOBAL_KEYS), mipdf_sites: sites });
      });
    } catch (e) {}
  }
  let persistTimer = null;
  function persistNow() {
    try {
      const keep = S.selected.slice(0, 3000);
      const meta = keep.map(u => { const m = S.meta.get(u) || {}; return [u, { title: m.title || '', pageUrl: m.pageUrl || '', thumb: /^https?:/i.test(m.thumb || '') ? m.thumb : '' }]; });
      const edits = keep.filter(u => S.edits.has(u)).map(u => [u, S.edits.get(u)]);
      chrome.storage.local.set({ mipdf_basket: { url: location.href.split('#')[0], selected: keep, meta, edits } });
    } catch (e) {}
  }
  function schedulePersist() { clearTimeout(persistTimer); persistTimer = setTimeout(persistNow, 500); }

  // ---- tab, tema, sisi panel, undo
  function setTab(t) {
    S.tab = t;
    $('paneP').classList.toggle('show', t === 'pick'); $('paneS').classList.toggle('show', t === 'set');
    $('tabPick').classList.toggle('act', t === 'pick'); $('tabSet').classList.toggle('act', t === 'set');
    if (t === 'set') { updatePath(); pollSaver(); }
  }
  $('tabPick').onclick = () => setTab('pick'); $('tabSet').onclick = () => setTab('set');
  function applyTheme() {
    const light = S.o.theme === 'light' || (S.o.theme === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
    $('panel').classList.toggle('light', light); $('edPanel').classList.toggle('light', light); $('logo').src = light ? LOGO_LIGHT : LOGO;
    $('themeSel').value = S.o.theme;
  }
  function applySide() {
    const l = S.o.side === 'left';
    host.style.right = l ? 'auto' : '0'; host.style.left = l ? '0' : 'auto';
    $('panel').classList.toggle('left', l); $('panel').classList.toggle('wide', !!S.o.wide);
  }
  // ================================================================== tab Video, riwayat, pengaturan bersama
  const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  // "1:05" atau "65" -> detik
  const secs = v => String(v).trim().split(':').reduce((a, p) => a * 60 + (parseFloat(p) || 0), 0);
  let vidRun = 0;
  async function cropShot(rect) {
    const r = await bg({ type: 'shot' }).catch(() => null); if (!r || !r.ok) return '';
    const im = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = r.url; }); if (!im) return '';
    const k = im.width / innerWidth, pr = $('panel').getBoundingClientRect();
    const x = Math.max(rect.x, S.o.side === 'left' ? pr.right : 0), y = Math.max(rect.y, 0);
    const w = Math.min(rect.x + rect.w, S.o.side === 'left' ? innerWidth : pr.left) - x, h = Math.min(rect.y + rect.h, innerHeight) - y;
    if (w < 60 || h < 60) return '';
    const c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * h / w);
    c.getContext('2d').drawImage(im, x * k, y * k, w * k, h * k, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  }
  const vcard = (attr, thumb, title, meta, extra) => `<div class="card2 vcard" ${attr}><input type="checkbox" class="pick" title="Pilih">${thumb ? `<img class="vthumb" src="${esc(thumb)}">` : `<div class="vthumb" style="display:grid;place-items:center;color:var(--mut)">${ic('film', 34)}</div>`}<div class="vtitle">${esc(title)}</div><div class="muted meta">${esc(meta)}</div>${extra}<div class="vrow"><button data-a="music" title="Unduh musiknya saja (MP3)">${ic('music')}</button>${attr.startsWith('data-i') ? '<select><option value="-1">Kualitas tertinggi</option></select>' : '<span style="flex:1"></span>'}<button class="primary" data-a="video" title="Unduh video ini">${ic('download')}</button></div></div>`;
  const TRIM = '<div class="g2"><label class="f">Potong dari<input type="text" class="t0" placeholder="0:00"></label><label class="f">Sampai<input type="text" class="t1" placeholder="akhir"></label></div>';
  const vkeys = []; // nomor kartu -> kunci video
  let vQueue = Promise.resolve(), vTimer = 0;
  async function fillQuality(i, run) {
    const list = await window.__miVideo.qualities(vkeys[i]).catch(() => []);
    const card = $('vidList').querySelector(`[data-i="${i}"]`);
    if (!card || run !== vidRun) return;
    card.querySelector('select').insertAdjacentHTML('beforeend', list.map((q, k) => `<option value="${k}">${esc(q.label)}</option>`).join(''));
    const best = list.find(q => q.size);
    if (best) card.querySelector('.meta').textContent = [card.querySelector('.meta').textContent, `${(best.size / 1048576).toFixed(1)} MB`].filter(Boolean).join(' · ');
  }
  // tambahkan video yang baru terlihat (misalnya setelah halaman di-scroll) tanpa mengganggu pilihan yang ada
  async function addVideos(run) {
    const box = $('vidList');
    for (const v of window.__miVideo.list()) {
      if (vkeys.includes(v.key) || vkeys.length >= 60) continue;
      if (!vkeys.length) box.innerHTML = '';
      const i = vkeys.push(v.key) - 1;
      box.insertAdjacentHTML('beforeend', vcard(`data-i="${i}"`, v.thumb, v.title || `Video ${i + 1}`, v.duration ? clock(v.duration) : '', TRIM));
      vQueue = vQueue.then(() => run === vidRun && fillQuality(i, run));
      if (!v.thumb && v.rect) { const t = await cropShot(v.rect), ph = box.querySelector(`[data-i="${i}"] div.vthumb`); if (t && ph && run === vidRun) ph.outerHTML = `<img class="vthumb" src="${t}">`; }
    }
    updVid();
  }
  async function paintVideos() {
    const run = ++vidRun, box = $('vidList'), api = window.__miVideo;
    const live = () => run === vidRun && S.o.mode === 'video' && host.isConnected;
    clearTimeout(vTimer); vkeys.length = 0; vQueue = Promise.resolve();
    if (!api || !api.list) { box.innerHTML = '<div class="empty">Segarkan halaman ini (F5) sekali, lalu buka side bar lagi.</div>'; return updVid(); }
    const posted = (S.post || []).filter(p => p.video);
    if (posted.length > 1) {
      box.items = posted.map(p => ({ url: p.url, type: 'video' }));
      box.innerHTML = posted.map((p, i) => vcard(`data-n="${i}"`, p.thumb, contentTitle() || 'Video', `Video ${i + 1} dari ${posted.length}`, '')).join('');
      return updVid();
    }
    box.innerHTML = '<div class="empty">Mencari video…</div>'; updVid();
    let tries = 0;
    const tick = async () => {
      if (!live()) return;
      if (!S.hidden) await addVideos(run);
      if (!vkeys.length && ++tries === 4) {
        // cadangan: media yang tertangkap dari jaringan (mis. pemutar di dalam frame)
        const r = await bg({ type: 'getMedia' }).catch(() => null);
        if (!live() || vkeys.length) return;
        box.items = ((r && r.items) || []).slice(0, 12);
        box.innerHTML = box.items.length ? box.items.map((it, i) => vcard(`data-n="${i}"`, '', contentTitle() || `Media ${i + 1}`, it.type === 'hls' ? 'Streaming (HLS)' : it.type === 'audio' ? 'Audio' : 'Video', '')).join('')
          : '<div class="empty">Belum ada video. Putar videonya beberapa detik, lalu tekan muat ulang.</div>';
        updVid();
        if (box.items.length) return;
      }
      vTimer = setTimeout(tick, 1200);
    };
    tick();
  }
  function updVid() {
    const n = root.querySelectorAll('#vidList .pick:checked').length;
    root.querySelectorAll('#vidList .vcard').forEach(c => c.classList.toggle('sel', c.querySelector('.pick').checked));
    $('vidGo').disabled = !n; $('vidGo').querySelector('span').textContent = n ? `Unduh ${n} video` : 'Pilih video';
  }
  const markAll = on => { root.querySelectorAll('#vidList .pick').forEach(x => { x.checked = on; }); updVid(); };
  $('vAll').onclick = () => markAll(true); $('vNone').onclick = () => markAll(false); $('vReload').onclick = () => paintVideos();
  $('vidList').addEventListener('change', e => { if (e.target.classList.contains('pick')) updVid(); });
  async function getVideo(card, music) {
    const a = card.querySelector('.t0'), b = card.querySelector('.t1');
    const from = a ? secs(a.value) : 0, to = b ? secs(b.value) : 0;
    if (to && to <= from) return say('Waktu "Sampai" harus lebih besar dari "Potong dari".', 'err');
    const trim = from || to ? { from, to } : null;
    if (card.dataset.i !== undefined) { const k = vkeys[+card.dataset.i]; return music ? window.__miVideo.music(k, trim) : window.__miVideo.download(k, +card.querySelector('select').value, trim); }
    const it = $('vidList').items[+card.dataset.n], hls = it.type === 'hls';
    const name = baseName(), base = (S.o.useFolder ? [pathPart(SY.folder || 'MiDownloader'), webName()] : []).concat(name).join('/');
    const job = music ? { kind: 'mp3', src: hls ? 'hls' : 'file', ext: 'mp3', kbps: +SY.mp3Kbps } : hls ? { kind: 'hls' } : { kind: 'file', ext: it.type === 'audio' ? 'm4a' : 'mp4', process: true };
    return bg({ type: 'download', job: { ...job, url: it.url, base, label: name, referer: location.href, saveAs: SY.saveAs } });
  }
  const showList = () => { setTab('pick'); setMode('list'); };
  let prepNo = 0;
  async function startVideo(card, music) {
    const id = 'siap' + ++prepNo;
    S.jobs.set(id, { id, label: (card.querySelector('.vtitle') || {}).textContent || 'Video', state: 'proses', pct: 0, text: 'Menyiapkan' });
    paintDl();
    try { await getVideo(card, music); } catch (x) { say('Gagal: ' + ((x && x.message) || x), 'err'); }
    S.jobs.delete(id); paintDl();
  }
  $('vidList').addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b) { // klik gambar atau judul = centang
      const card = e.target.closest('.vcard');
      if (card && !e.target.closest('input,select,label,button')) { const x = card.querySelector('.pick'); x.checked = !x.checked; updVid(); }
      return;
    }
    const card = b.closest('.vcard'); showList(); startVideo(card, b.dataset.a === 'music');
  });
  $('vidGo').onclick = async () => {
    const cards = [...root.querySelectorAll('#vidList .vcard.sel')];
    showList();
    await Promise.all(cards.map(c => startVideo(c, false)));
  };
  const jobState = m => ({ state: m.state === 'done' ? 'selesai' : m.state === 'error' ? 'gagal' : m.pct ? 'proses' : 'antri', pct: Math.round(Math.max(0, Math.min(1, m.pct || 0)) * 100), text: m.text || '' });
  const activeJobs = () => [...S.jobs.values()].filter(j => (j.state === 'antri' || j.state === 'proses') && !j.id.startsWith('siap'));
  async function loadJobs() {
    const r = await bg({ type: 'jobs' }).catch(() => null); if (!r || !r.ok) return;
    showPause(!!r.paused);
    const day = Date.now() - 864e5;
    (r.hist || []).filter(h => h.time > day).reverse().forEach(h => S.jobs.set(h.id, { id: h.id, label: h.label, state: h.state === 'error' ? 'gagal' : 'selesai', pct: 100, text: h.text, retry: h.state === 'error' && !!h.job && h.text !== 'Dibatalkan' }));
    (r.active || []).forEach(j => S.jobs.set(j.id, { id: j.id, label: j.label, ...jobState(j) }));
    paintDl();
  }
  loadJobs();
  const cancelJobs = () => activeJobs().forEach(j => bg({ type: 'cancel', jobId: j.id }));
  chrome.runtime.onMessage.addListener(m => {
    if (!m || m.type !== 'um-progress') return;
    const old = S.jobs.get(m.jobId) || {};
    S.jobs.set(m.jobId, { id: m.jobId, label: m.label || old.label || 'Unduhan', ...jobState(m), retry: !!m.canRetry });
    paintDl();
  });
  $('dlList').addEventListener('click', e => { const b = e.target.closest('[data-r],[data-c]'); if (!b) return; if (b.dataset.c) return void bg({ type: 'cancel', jobId: b.dataset.c }); S.jobs.delete(b.dataset.r); bg({ type: 'retry', jobId: b.dataset.r }); paintDl(); });
  $('listBtn').onclick = () => { setTab('pick'); setMode(S.o.mode === 'list' ? 'page' : 'list'); };

  const SITE = 'site:' + location.hostname.replace(/^www\./, '');
  const EVERYWHERE = new Set(['blocked', 'maxParallel']); // selalu berlaku untuk semua web
  let GY = { ...SYNC_DEF }, OWN = null;
  function putShared(k, v) {
    SY[k] = v;
    try {
      if (OWN && !EVERYWHERE.has(k)) { OWN[k] = v; chrome.storage.sync.set({ [SITE]: OWN }); }
      else { GY[k] = v; chrome.storage.sync.set({ [k]: v }); }
    } catch (e) {}
  }
  const showOwn = () => {
    $('ownSite').checked = !!OWN;
    $('ownHint').textContent = OWN ? `Setelan di bawah hanya berlaku di ${siteName()}.` : `Setelan di bawah berlaku untuk semua web. Centang agar ${siteName()} punya setelan sendiri.`;
  };
  $('ownSite').onchange = e => {
    if (e.target.checked) {
      OWN = Object.fromEntries(Object.entries(SY).filter(([k]) => !EVERYWHERE.has(k)));
      S.own = true; try { chrome.storage.sync.set({ [SITE]: OWN }); } catch (x) {}
      saveOpts(); showOwn(); return;
    }
    OWN = null; S.own = false; Object.assign(SY, GY);
    const back = d => {
      Object.assign(S.o, JSON.parse(JSON.stringify(DEFAULTS)), (d && d.mipdf) || {}, ((d && d.mipdf_sites) || {})[location.hostname] || {}, { mode: S.o.mode, folder: SY.folder, useFolder: SY.useFolder });
      writeOpts(); applyLang(); applyTheme(); applySide(); fillShared(); showOwn(); render();
    };
    try { chrome.storage.sync.remove(SITE); chrome.storage.local.remove(ownKey); chrome.storage.local.get(['mipdf', 'mipdf_sites'], back); } catch (x) { back(); }
  };
  const shared = [...root.querySelectorAll('[data-k]')];
  function fillShared() {
    for (const el of shared) { const v = SY[el.dataset.k]; if (el.type === 'checkbox') el.checked = !!v; else if (root.activeElement !== el) el.value = v; }
    previewNames();
  }
  function saveShared(el) {
    const k = el.dataset.k, v = el.type === 'checkbox' ? el.checked : el.type === 'number' || k === 'mp3Kbps' || k === 'maxParallel' ? Number(el.value) || SYNC_DEF[k] : el.value;
    putShared(k, v); previewNames();
  }
  shared.forEach(el => el.addEventListener('change', () => saveShared(el)));
  const TOKENS = ['{platform}', '{@author}', '{author}', '{datetime}', '{date}', '{time}', '{title}', '{id}', '{quality}'];
  function previewNames() {
    const v = $('vtpl').value;
    $('prevName').textContent = 'Contoh: ' + fillTpl(v || SYNC_DEF.template, tokenMap('Judul konten', 'TikTok', 'namaakun', '7312345678', '1080p', 'Nama Akun')) + '.mp4';
    root.querySelectorAll('#chips [data-t]').forEach(b => b.classList.toggle('on', v.includes(b.dataset.t)));
  }
  $('chips').innerHTML = TOKENS.map(t => `<button type="button" data-t="${t}">${t}</button>`).join('') + `<button type="button" id="tplReset" title="Kembali ke pola bawaan">${ic('undo', 13)}</button>`;
  $('chips').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const el = $('vtpl'), t = b.dataset.t, v = el.value.trim();
    el.value = !t ? SYNC_DEF.template : v.includes(t) ? v.split(t).join('').replace(/\s{2,}/g, ' ').trim() : (v + ' ' + t).trim();
    saveShared(el);
  };
  $('vtpl').addEventListener('input', () => saveShared($('vtpl')));
  $('useFolder').addEventListener('change', () => { putShared('useFolder', S.o.useFolder); });
  $('folder').addEventListener('change', () => { putShared('folder', S.o.folder); });
  const showGroup = g => {
    root.querySelectorAll('#grpSeg button').forEach(b => b.classList.toggle('act', b.dataset.s === g));
    root.querySelectorAll('#paneS [data-g]').forEach(c => { c.style.display = c.dataset.g === g ? '' : 'none'; });
  };
  root.querySelectorAll('#grpSeg button').forEach(b => b.onclick = () => showGroup(b.dataset.s));
  showGroup('gen');
  // dipanggil keyguard.js karena tombol dari side bar ditahan sebelum sampai ke situs
  window.__miKey = e => {
    if (edOpen()) { if (e.key === 'Escape') closeEditor(); return; }
    if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA|SELECT)$/.test((root.activeElement || {}).tagName || '')) return;
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (k === 'y') { e.preventDefault(); redo(); } else if (e.key === 'Enter') $('make').click();
  };
  $('resetPos').onclick = () => { try { chrome.storage.local.set({ pillOff: {} }); } catch (e) {} say('Posisi tombol dikembalikan.', 'ok'); };
  const getAll = area => new Promise(res => chrome.storage[area].get(null, d => res(d || {})));
  const only = (o, re) => Object.fromEntries(Object.entries(o).filter(([k]) => re.test(k)));
  const PANEL_KEYS = /^(mipdf|mipdf_sites|mipdf_own:.+)$/;
  $('exp').onclick = async () => {
    const [sync, local] = [await getAll('sync'), await getAll('local')];
    const data = { versi: 2, umum: { ...SYNC_DEF, ...GY }, web: only(sync, /^site:/), sidebar: only(local, PANEL_KEYS) };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = 'MiDownloader-pengaturan.json';
    root.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('imp').onclick = () => $('impfile').click();
  $('impfile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text()), src = j.umum || j, v = {};
      for (const k in SYNC_DEF) if (k in src && typeof src[k] === typeof SYNC_DEF[k]) v[k] = src[k];
      const web = only(j.web || {}, /^site:/), side = only(j.sidebar || {}, PANEL_KEYS);
      if (!Object.keys(v).length) throw new Error('kosong');
      await chrome.storage.sync.set({ ...v, ...web });
      if (Object.keys(side).length) await chrome.storage.local.set(side);
      say('Pengaturan diimpor. Segarkan halaman (F5) agar semuanya berlaku.', 'ok');
    } catch (x) { say('File pengaturan tidak valid.', 'err'); }
    e.target.value = '';
  };
  try { chrome.storage.sync.get({ ...SYNC_DEF, [SITE]: null }, v => { OWN = v[SITE] || null; delete v[SITE]; GY = v; Object.assign(SY, GY, OWN || {}); showOwn(); S.o.folder = SY.folder || S.o.folder; S.o.useFolder = SY.useFolder !== false; $('useFolder').checked = S.o.useFolder; $('folder').value = S.o.folder; fillShared(); }); } catch (e) { fillShared(); }

  const restore = x => { S.merges = x.m || []; G.sig = ''; S.gridKey = ''; S.selected = x.s; G.pick = new Set(x.p); G.rev = !!x.r; paintSel(); render(); paintPreview(); paintPick(); };
  const undo = () => { if (S.undo.length) { S.redo.push(state()); restore(S.undo.pop()); } };
  const redo = () => { if (S.redo.length) { S.undo.push(state()); restore(S.redo.pop()); } };
  $('undo').onclick = undo; $('redo').onclick = redo;
  host.addEventListener('keydown', e => {
    if (edOpen()) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/^(INPUT|TEXTAREA|SELECT)$/.test((root.activeElement || {}).tagName || '')) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !/^(INPUT|TEXTAREA|SELECT)$/.test((root.activeElement || {}).tagName || '')) { e.preventDefault(); redo(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') $('make').click();
  });

  // ---- folder pilihan pengguna (jendela penyimpan MiDownloader)
  let saverTimer = null;
  async function pollSaver() {
    clearTimeout(saverTimer);
    if (S.tab !== 'set' || S.o.loc !== 'custom') return;
    try {
      const st = await bg({ type: 'saverStatus', open: false });
      if (st && st.ok) {
        S.saver = st;
        $('locStatus').textContent = st.perm === 'none' ? 'Belum ada folder dipilih.' : st.perm === 'granted' ? `Folder terpilih: ${st.name}` : `Folder terpilih: ${st.name} (perlu izin akses ulang saat mengunduh).`;
      } else $('locStatus').textContent = 'Belum ada folder dipilih. Klik "Pilih folder…".';
    } catch (e) { $('locStatus').textContent = e.message; }
    updatePath();
    saverTimer = setTimeout(pollSaver, 2000);
  }
  $('pickFolder').onclick = () => bg({ type: 'saverOpen' }).then(() => { $('locStatus').textContent = 'Pilih folder di jendela kecil MiDownloader yang terbuka…'; pollSaver(); }).catch(e => say(e.message, 'err'));
  $('resetAll').onclick = () => {
    if (!confirm('Kembalikan semua pengaturan ke bawaan?')) return;
    Object.assign(S.o, JSON.parse(JSON.stringify(DEFAULTS)));
    try { chrome.storage.local.remove(['mipdf', 'mipdf_sites', ownKey]); chrome.storage.sync.remove(SITE); OWN = null; S.own = false; showOwn(); } catch (e) {}
    writeOpts(); applyLang(); applyTheme(); applySide(); setMode('page'); render(); say('Pengaturan dikembalikan.', 'ok');
  };

  // pengaturan: tiap perubahan disimpan
  Object.values(IDS_CHK).concat(Object.values(IDS_VAL)).forEach(id => $(id).addEventListener('change', () => {
    readOpts(); saveOpts();
    if (id === 'loc') { $('customBox').style.display = S.o.loc === 'custom' ? 'flex' : 'none'; pollSaver(); }
    if (id === 'themeSel') applyTheme();
    if (id === 'langSel') applyLang();
    if (id === 'sideSel' || id === 'wideSel') applySide();
    if (id === 'focus') layout();
    if (id === 'focus' || id === 'minMain' || id === 'gifs' || id === 'fmt') render();
    if (id === 'hires' || id === 'deep') rescan();
    updatePath();
  }));
  Object.values(IDS_VAL).forEach(id => { const el = $(id); if (el.tagName === 'INPUT') el.addEventListener('input', () => { readOpts(); updatePath(); }); });

  let mo = null, moTimer = null, topIv = null, dirty = false, lastTop = null;
  const onFrame = m => {
    if (m && m.type === 'frameItems' && Array.isArray(m.items)) { S.frameItems.set(m.frameId ?? m.items.length, m.items); clearTimeout(moTimer); moTimer = setTimeout(rescan, 600); }
  };
  function destroy() {
    persistNow(); clearTimeout(persistTimer);
    S.scrolling = false; clearInterval(topIv);
    BLOCK.forEach(t => window.removeEventListener(t, onBlock, true));
    window.removeEventListener('mousemove', onMove, true);
    window.removeEventListener('scroll', onScrollTags, true);
    window.removeEventListener('resize', onScrollTags);
    document.removeEventListener('fullscreenchange', bumpTop);
    try { chrome.runtime.onMessage.removeListener(onFrame); } catch (e) {}
    if (mo) mo.disconnect();
    host.remove();
    delete window.__miPdfPicker;
  }
  function hide() { persistNow(); S.scrolling = false; S.hidden = true; host.style.display = 'none'; }
  function show() {
    S.hidden = false; host.style.display = ''; bumpTop();
    if (!S.busy && !S.editing) rescan();
  }
  window.__miPdfPicker = { toggle: () => (S.hidden || !host.isConnected ? (host.isConnected || document.documentElement.appendChild(host), show()) : hide()) };

  async function wakeLazy() {
    const key = pageKey(); if (S.waking || S.busy) return;
    // wadah gulir: halaman itu sendiri, atau kotak pembaca yang menggulir sendiri
    const page = document.scrollingElement || document.documentElement;
    let box = page;
    if (page.scrollHeight < innerHeight * 1.5) box = [...document.querySelectorAll('body *')].filter(e => e.scrollHeight > e.clientHeight * 1.5 && e.clientHeight > 300 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.querySelector('img'))[0];
    if (!box) { say('Halaman ini tidak perlu di-scroll.'); return; }
    S.waking = true; say('Men-scroll halaman untuk memuat gambar… klik halaman untuk berhenti.');
    const back = box.scrollTop; let touched = false;
    const stop = () => { touched = true; }, evs = ['wheel', 'touchstart', 'mousedown', 'keydown'];
    evs.forEach(e => window.addEventListener(e, stop, { capture: true, passive: true }));
    try {
      const t0 = Date.now(), step = Math.max(300, box.clientHeight * 0.9);
      for (let y = 0; y < box.scrollHeight && !touched && Date.now() - t0 < 12000 && pageKey() === key; y += step) { box.scrollTo({ top: y, behavior: 'instant' }); await sleep(100); }
      if (!touched) await sleep(400);
    } finally {
      evs.forEach(e => window.removeEventListener(e, stop, { capture: true }));
      if (!touched) box.scrollTo({ top: back, behavior: 'instant' });
      S.waking = false; say(''); rescan();
    }
  }
  $('wake').onclick = () => wakeLazy();
  function start(saved) {
    const d = saved || {};
    Object.assign(S.o, d.mipdf || {}, (d.mipdf_sites || {})[location.hostname] || {}, d[ownKey] || {});
    S.own = !!d[ownKey];
    if (S.o.format === 'cbz') S.o.format = 'zip';
    if (!(d.mipdf || {}).v7) S.o.namePattern = '[judul]_[nomor]';
    S.o.v7 = true;
    if (!S.o.v14) { S.o.cleanTitle = true; S.o.v14 = true; }
    if (/^(MiPDF|Mi[D]ocs)$/.test(S.o.folder)) S.o.folder = 'MiDownloader'; // nama lama
    S.o.mode = 'page';
    const b = d.mipdf_basket, here = location.href.split('#')[0];
    if (!(d.mipdf || {}).v7) saveOpts();
    if ((d.mipdf || {}).v7 && b && Array.isArray(b.selected) && (S.o.basket || b.url === here)) {
      S.selected = b.selected.filter(u => !String(u).startsWith('merge:')); S.touched = true; S.restored = true;
      (b.meta || []).forEach(([u, m]) => S.meta.set(u, m));
      (b.edits || []).forEach(([u, e]) => S.edits.set(u, e));
    }
    if (!['main', 'others', 'all'].includes(S.o.focus)) S.o.focus = 'main';
    writeOpts(); readOpts(); applyLang(); applyTheme(); applySide(); setTab('pick'); detect(); setMode('page');
    rescan(); askFrames(); updateCrawlInfo();
  }
  try { chrome.runtime.onMessage.addListener(onFrame); } catch (e) {}
  try { chrome.storage.local.get(['mipdf', 'mipdf_sites', 'mipdf_basket', ownKey], start); } catch (e) { start(null); }
  if (!(chrome.storage && chrome.storage.local)) start(null);

  mo = new MutationObserver(recs => {
    if (S.busy || S.editing || S.dragging || S.hidden) return;
    const rel = recs.some(r => {
      if (host.contains(r.target) || r.target === host) return false;
      if (r.type === 'attributes') return r.target.tagName === 'IMG';
      return [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches?.('img,picture,canvas,source,iframe') || n.querySelector?.('img,canvas,iframe')));
    });
    if (!rel) return;
    if ($('panel').classList.contains('mini') && !S.picker) { dirty = true; return; }
    clearTimeout(moTimer); moTimer = setTimeout(rescan, 1200);
  });
  mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'data-src', 'data-original', 'data-lazy-src'] });
  $('mini').addEventListener('click', () => { if (dirty && !$('panel').classList.contains('mini')) { dirty = false; rescan(); } });
  window.addEventListener('pagehide', persistNow);
  document.addEventListener('fullscreenchange', bumpTop);
  topIv = setInterval(() => { if (S.hidden) return; if (G.url !== pageKey() && !S.busy && !S.editing && !S.o.basket) rescan(); const t = document.querySelector('dialog[open]') || document.fullscreenElement; if (t !== lastTop) { lastTop = t; bumpTop(); } if (S.picker) drawTags(); }, 1500);
})();
