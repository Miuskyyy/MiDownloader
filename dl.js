// Halaman offscreen MiDownloader: mengunduh, menggabung video + suara, TS ke MP4, MP3/M4A, dan menyimpan.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bg = (m) => new Promise((res) => { try { chrome.runtime.sendMessage(m, (r) => res(r || {})); } catch (e) { res({}); } });
const fmt = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB');
const MAX_MEM = 1.3e9; // batas aman untuk digabung di memori

const ctls = new Map(); // id -> AbortController
let paused = false;
const hold = async (c) => { while (paused && !c.signal.aborted) await sleep(300); };
chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (!msg || msg.target !== 'offscreen') return false;
  if (msg.type === 'pause') { paused = msg.on; send({ ok: true }); }
  else if (msg.type === 'run') { run(msg.id, msg.job); send({ ok: true }); }
  else if (msg.type === 'cancel') { const c = ctls.get(msg.id); if (c) c.abort(); send({ ok: true }); }
  return false;
});

// laporan progres dibatasi agar tidak membanjiri pesan
function makeProg(id) {
  let last = 0, lastText = '';
  return (pct, text) => {
    const now = Date.now();
    if (now - last < 250 && text === lastText && pct < 1) return;
    last = now; lastText = text;
    bg({ type: 'off-progress', id, pct, text });
  };
}
const aborted = (c) => { if (c.signal.aborted) throw new Error('Dibatalkan'); };

async function okFetch(c, url, headers, tries = 3) {
  let err;
  for (let i = 0; i < tries; i++) {
    aborted(c);
    try {
      const r = await fetch(url, { credentials: 'include', headers, signal: c.signal });
      if (r.ok || r.status === 206) return r;
      err = new Error('Server menolak (' + r.status + ')');
      if (r.status === 403 || r.status === 404) break;
    } catch (e) { if (c.signal.aborted) throw new Error('Dibatalkan'); err = e; }
    await sleep(500 * (i + 1));
  }
  throw err;
}

// potongan langsung dibungkus Blob supaya data pindah ke penyimpanan Blob (bukan menumpuk di memori JS)
async function fetchBlob(c, url, onProg) {
  const r = await okFetch(c, url);
  const total = Number(r.headers.get('content-length')) || 0;
  const type = r.headers.get('content-type') || '';
  if (!r.body) return new Blob([await r.arrayBuffer()], { type });
  const reader = r.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    await hold(c);
    aborted(c);
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(new Blob([value]));
    got += value.length;
    if (onProg) onProg(got, total);
  }
  if (/^(text\/|application\/(json|xml))/i.test(type)) throw new Error('Server mengirim halaman teks, bukan media. Segarkan halaman lalu coba lagi.');
  return new Blob(parts, { type });
}
const realExt = (b, def) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'video/mp4': 'mp4', 'video/webm': 'webm' })[b.type.split(';')[0]] || def;

// jenis file ditentukan dari isinya, supaya video tidak pernah tersimpan sebagai .txt dan sejenisnya
async function fixType(blob, path) {
  if (/\.srt$/.test(path) || (blob.type.startsWith('text/plain') && blob.size < 1048576 && /\.txt$/.test(path))) return { blob, path }; // berkas keterangan
  const h = new Uint8Array(await blob.slice(0, 400).arrayBuffer());
  const t = String.fromCharCode(...h.slice(0, 12));
  const m = path.match(/\.([A-Za-z0-9]{1,5})$/);
  const cur = m ? m[1].toLowerCase() : '';
  const known = ['mp4', 'm4v', 'mov', 'webm', 'ts', 'm4a', 'mp3', 'aac', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'];
  let ext = '';
  if (t.slice(4, 8) === 'ftyp') ext = /avif/.test(t.slice(8)) ? 'avif' : ['mp4', 'm4a', 'm4v', 'mov'].includes(cur) ? cur : 'mp4';
  else if (h[0] === 0x47 && h[188] === 0x47) ext = 'ts';
  else if (h[0] === 0x1a && h[1] === 0x45) ext = 'webm';
  else if (t.startsWith('GIF8')) ext = 'gif';
  else if (h[0] === 0x89 && t.slice(1, 4) === 'PNG') ext = 'png';
  else if (h[0] === 0xff && h[1] === 0xd8) ext = 'jpg';
  else if (t.slice(8, 12) === 'WEBP') ext = 'webp';
  if (!ext) ext = known.includes(cur) ? cur : 'mp4';
  const mime = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', ts: 'video/mp2t', m4a: 'audio/mp4', mp3: 'audio/mpeg', aac: 'audio/aac', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' }[ext];
  return { blob: new Blob([blob], { type: mime }), path: (m ? path.slice(0, -m[0].length) : path) + '.' + ext };
}

async function save(c, blob, path, saveAs) {
  aborted(c);
  ({ blob, path } = await fixType(blob, path));
  const url = URL.createObjectURL(blob);
  try {
    const r = await bg({ type: 'off-save', id: c.id, url, path, saveAs });
    if (!r.ok) throw new Error(r.error || 'Gagal menyimpan');
  } finally { URL.revokeObjectURL(url); }
}

// ---------- HLS ----------
const abs = (u, b) => new URL(u, b).toString();
function parseAttrs(s) {
  const o = {}; const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g; let m;
  while ((m = re.exec(s))) o[m[1]] = m[2].replace(/^"|"$/g, '');
  return o;
}
// 1920x800 tetap 1080p, 1080x1920 (tegak) juga 1080p
function resLabel(r) { const [w, h] = String(r || '0x0').split('x').map(Number); return Math.max(Math.min(w, h), Math.round(Math.max(w, h) * 9 / 16)) || 0; }
function parseMaster(txt, base) {
  const L = txt.split(/\r?\n/); const audios = []; const v = [];
  for (const line of L) if (line.startsWith('#EXT-X-MEDIA:')) { const a = parseAttrs(line.slice(13)); if (a.TYPE === 'AUDIO' && a.URI) audios.push({ group: a['GROUP-ID'], url: abs(a.URI, base), def: a.DEFAULT === 'YES' }); }
  for (let i = 0; i < L.length; i++) {
    if (L[i].startsWith('#EXT-X-STREAM-INF:')) {
      const a = parseAttrs(L[i].slice(18)); let j = i + 1;
      while (j < L.length && (!L[j] || L[j].startsWith('#'))) j++;
      if (!L[j]) continue;
      const g = audios.filter((x) => x.group === a.AUDIO); const au = g.find((x) => x.def) || g[0];
      v.push({ url: abs(L[j].trim(), base), height: resLabel(a.RESOLUTION), bw: Number(a.BANDWIDTH) || 0, audioUrl: au ? au.url : '' });
    }
  }
  v.sort((a, b) => b.height - a.height || b.bw - a.bw);
  return v;
}
function parseMedia(txt, base) {
  const segs = []; let key = null, map = null, seq = 0, range = null, lastEnd = 0;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#EXT-X-MEDIA-SEQUENCE:')) seq = Number(line.split(':')[1]) || 0;
    else if (line.startsWith('#EXT-X-KEY:')) { const a = parseAttrs(line.slice(11)); key = a.METHOD === 'NONE' ? null : { method: a.METHOD, uri: a.URI ? abs(a.URI, base) : null, iv: a.IV || null }; }
    else if (line.startsWith('#EXT-X-MAP:')) { const a = parseAttrs(line.slice(11)); const [len, off = 0] = String(a.BYTERANGE || '').split('@').map(Number); map = { url: abs(a.URI, base), range: len ? { start: off, end: off + len - 1 } : null }; }
    else if (line.startsWith('#EXT-X-BYTERANGE:')) { const [len, off] = line.slice(17).trim().split('@'); const start = off !== undefined ? Number(off) : lastEnd; range = { start, end: start + Number(len) - 1 }; lastEnd = start + Number(len); }
    else if (line && !line.startsWith('#')) { segs.push({ url: abs(line, base), key, seq: seq + segs.length, range, map }); range = null; }
  }
  return { segs, map };
}
const keyCache = new Map();
async function decrypt(c, buf, key, seq) {
  if (key.method !== 'AES-128') throw new Error('Video ini terenkripsi (DRM), tidak bisa diunduh.');
  let ck = keyCache.get(key.uri);
  if (!ck) { ck = await crypto.subtle.importKey('raw', await (await okFetch(c, key.uri)).arrayBuffer(), 'AES-CBC', false, ['decrypt']); keyCache.set(key.uri, ck); }
  const iv = new Uint8Array(16);
  if (key.iv) { const hex = key.iv.replace(/^0x/i, '').padStart(32, '0'); for (let i = 0; i < 16; i++) iv[i] = parseInt(hex.substr(i * 2, 2), 16); }
  else new DataView(iv.buffer).setUint32(12, seq);
  return await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, ck, buf);
}
async function getSeg(c, s) {
  const h = s.range ? { Range: 'bytes=' + s.range.start + '-' + s.range.end } : undefined;
  let buf = await (await okFetch(c, s.url, h)).arrayBuffer();
  if (s.key) buf = await decrypt(c, buf, s.key, s.seq);
  // sebagian web menyamarkan potongan video (.txt/.png/.jpg) dengan data palsu di depannya
  const u = new Uint8Array(buf);
  if (u[0] !== 0x47) for (let o = 1; o < 4096 && o + 376 < u.length; o++) if (u[o] === 0x47 && u[o + 188] === 0x47 && u[o + 376] === 0x47) return buf.slice(o);
  return buf;
}
async function resolvePlaylist(c, url, audioOverride) {
  const txt = await (await okFetch(c, url)).text();
  if (txt.includes('#EXT-X-STREAM-INF')) {
    const v = parseMaster(txt, url);
    if (!v.length) throw new Error('Playlist kosong.');
    return { videoUrl: v[0].url, audioUrl: audioOverride || v[0].audioUrl };
  }
  return { videoUrl: url, audioUrl: audioOverride || '' };
}
// minta Referer berlaku juga untuk server ini sebelum diambil
const allow = (c, urls) => bg({ type: 'off-hosts', id: c.id, hosts: [...new Set(urls.filter(Boolean).map((u) => new URL(u).hostname))] });
async function readPlaylist(c, url) {
  await allow(c, [url]);
  const txt = await (await okFetch(c, url)).text();
  const r = parseMedia(txt, url);
  await allow(c, r.segs.flatMap((s) => [s.url, s.key && s.key.uri, s.map && s.map.url]));
  if (!r.segs.length) throw new Error('Tidak ada potongan video di playlist.');
  if (!txt.includes('#EXT-X-ENDLIST')) throw new Error('Ini siaran langsung (live), belum bisa diunduh.');
  return r;
}
async function fetchPlaylist(c, pl, onSeg) {
  const { segs, map } = pl;
  const parts = new Array(segs.length);
  let idx = 0;
  const worker = async () => { while (idx < segs.length) { await hold(c); aborted(c); const i = idx++; parts[i] = new Blob([await getSeg(c, segs[i])]); onSeg(parts[i].size); } };
  await Promise.all(Array.from({ length: 6 }, worker));
  const all = [];
  const inits = new Map();
  let prev = '';
  for (let i = 0; i < segs.length; i++) {
    const m = segs[i].map, key = m ? m.url + JSON.stringify(m.range) : '';
    if (m && key !== prev) {
      if (!inits.has(key)) inits.set(key, new Blob([await (await okFetch(c, m.url, m.range ? { Range: 'bytes=' + m.range.start + '-' + m.range.end } : undefined)).arrayBuffer()]));
      // bagian awal yang isinya sama tidak perlu diulang
      if (!prev || (await inits.get(key).text()) !== (await inits.get(prev).text())) all.push(inits.get(key));
      prev = key;
    }
    all.push(parts[i]);
  }
  const fmp4 = !!map || /\.(m4s|mp4|cmfv|cmfa|fmp4)(\?|$)/i.test(segs[0].url);
  return { blob: new Blob(all), fmp4 };
}

// ---------- Utilitas ----------
async function convertImage(blob, fmtName) {
  const want = fmtName === 'png' ? 'image/png' : 'image/jpeg';
  if (blob.type === want) return blob;
  const bmp = await createImageBitmap(blob);
  const cv = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = cv.getContext('2d');
  if (fmtName !== 'png') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, bmp.width, bmp.height); }
  ctx.drawImage(bmp, 0, 0);
  return await cv.convertToBlob({ type: want, quality: 0.95 });
}
async function fetchFirst(c, urls, onProg) {
  let err;
  for (const u of urls) { try { return await fetchBlob(c, u, onProg); } catch (e) { if (c.signal.aborted) throw e; err = e; } }
  throw err;
}
const toBytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
function partsBlob(r, type) { return new Blob(r.parts, { type }); }
function tooBig(...blobs) { return blobs.reduce((a, b) => a + (b ? b.size : 0), 0) > MAX_MEM; }

// ubah sumber (MP4 / TS / ADTS) menjadi sumber yang dikenali penggabung
async function asSource(blob) {
  const b = await toBytes(blob);
  if (TSMux.isTs(b) || TSMux.isAdts(b)) return TSMux.fromAny(b);
  return b;
}

// ---------- Pekerjaan ----------
async function jobImage(c, job, prog) {
  prog(0, 'Mengunduh foto...');
  let blob = await fetchFirst(c, [job.url].concat(job.alts || []), (g, t) => prog(t ? g / t : 0, 'Mengunduh foto'));
  let ext = realExt(blob, job.ext);
  if (job.imageFormat === 'jpg' || job.imageFormat === 'png') { blob = await convertImage(blob, job.imageFormat); ext = job.imageFormat; }
  await save(c, blob, job.base + '.' + ext, job.saveAs);
}

async function jobBatch(c, job, prog) {
  const n = job.items.length; let ok = 0;
  for (let i = 0; i < n; i++) {
    aborted(c);
    const it = job.items[i];
    prog(i / n, 'Foto ' + (i + 1) + ' dari ' + n);
    try {
      if (it.kind === 'hls') { await jobHls(c, { kind: 'hls', url: it.url, audioUrl: it.audioUrl, base: it.base, saveAs: i === 0 && job.saveAs }, () => {}); ok++; continue; }
      let blob = await fetchFirst(c, [it.url].concat(it.alts || []));
      let ext = realExt(blob, it.ext);
      if (it.kind !== 'file' && (job.imageFormat === 'jpg' || job.imageFormat === 'png')) { blob = await convertImage(blob, job.imageFormat); ext = job.imageFormat; }
      await save(c, blob, it.base + '.' + ext, i === 0 ? job.saveAs : false);
      ok++;
    } catch (e) { if (c.signal.aborted) throw e; }
  }
  if (!ok) throw new Error('Semua foto gagal diunduh.');
  return ok === n ? 'Selesai, ' + n + ' file' : 'Selesai ' + ok + ' dari ' + n + ' (sebagian gagal)';
}

async function jobText(c, job) {
  await save(c, new Blob([job.text], { type: job.ext === 'srt' ? 'application/x-subrip' : 'text/plain;charset=utf-8' }), job.base + '.' + (job.ext === 'srt' ? 'srt' : 'txt'), false);
}

async function jobFile(c, job, prog) {
  prog(0, 'Mengunduh...');
  const blob = await fetchBlob(c, job.url, (g, t) => prog(t ? g / t : 0, 'Mengunduh ' + fmt(g) + (t ? ' / ' + fmt(t) : '')));
  const info = await MP4Mux.scanBlob(blob);
  if (!info.isMp4) {
    const head = new Uint8Array(await blob.slice(0, 400).arrayBuffer());
    if (TSMux.isTs(head) && !tooBig(blob)) {
      try {
        prog(0.95, 'Mengubah ke MP4...');
        const out = MP4Mux.mergeParts([TSMux.fromAny(await toBytes(blob))], { trim: job.trim });
        return await save(c, partsBlob(out, 'video/mp4'), job.base + '.mp4', job.saveAs);
      } catch (e) { if (c.signal.aborted) throw e; }
    }
    return await save(c, blob, job.base + '.' + job.ext, job.saveAs);
  }
  if (job.wantVideo && !info.hasVideo) throw new Error('Yang tertangkap hanya suara. Putar videonya sebentar lalu klik lagi.');
  const needAudio = !info.hasAudio && job.audioUrl;
  if (!needAudio && !info.fragmented && !job.trim) {
    await save(c, blob, job.base + '.mp4', job.saveAs);
    return info.hasVideo && !info.hasAudio ? 'Selesai (video ini memang tanpa suara)' : undefined;
  }
  if (tooBig(blob) && job.trim) throw new Error('File terlalu besar untuk dipotong di browser.');
  if (tooBig(blob)) { await save(c, blob, job.base + '.mp4', job.saveAs); return 'Selesai (file besar, format asli)'; }
  const srcs = [await toBytes(blob)];
  if (needAudio) {
    prog(0.9, 'Mengunduh suara...');
    srcs.push(await asSource(await fetchBlob(c, job.audioUrl)));
  }
  prog(0.95, needAudio ? 'Menggabungkan video dan suara...' : 'Merapikan format...');
  await save(c, partsBlob(MP4Mux.mergeParts(srcs, { trim: job.trim }), 'video/mp4'), job.base + '.mp4', job.saveAs);
}

async function jobHls(c, job, prog) {
  prog(0, 'Membaca playlist...');
  const { videoUrl, audioUrl } = await resolvePlaylist(c, job.url, job.audioUrl);
  const vpl = await readPlaylist(c, videoUrl);
  const apl = audioUrl ? await readPlaylist(c, audioUrl) : null;
  const total = vpl.segs.length + (apl ? apl.segs.length : 0);
  let done = 0, bytes = 0;
  const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
  const onSeg = (size) => { done++; bytes += size || 0; prog(done / total, 'Mengunduh ' + mb(bytes) + ' dari ±' + mb(bytes / done * total)); };
  const [v, a] = await Promise.all([fetchPlaylist(c, vpl, onSeg), apl ? fetchPlaylist(c, apl, onSeg) : null]);
  prog(0.97, 'Menyusun file...');
  if (!tooBig(v.blob, a && a.blob)) {
    try {
      const srcs = [await asSource(v.blob)];
      if (a) srcs.push(await asSource(a.blob));
      await save(c, partsBlob(MP4Mux.mergeParts(srcs, { trim: job.trim }), 'video/mp4'), job.base + '.mp4', job.saveAs);
      return;
    } catch (e) { if (c.signal.aborted) throw e; }
  }
  if (job.trim) throw new Error('Format video ini tidak bisa dipotong. Kosongkan kolom potong lalu unduh lagi.');
  const head = new Uint8Array(await v.blob.slice(0, 400).arrayBuffer());
  await save(c, v.blob, job.base + (v.fmp4 ? '.mp4' : TSMux.isTs(head) ? '.ts' : '.mp4'), job.saveAs);
  if (a) await save(c, a.blob, job.base + ' (suara).' + (a.fmp4 ? 'm4a' : 'aac'), false);
  return 'Selesai (format asli, tidak bisa digabung otomatis)';
}

// ambil sumber audio (blob) dari job mp3/m4a
async function audioSource(c, job, prog) {
  if (job.src === 'hls') {
    const { videoUrl, audioUrl } = await resolvePlaylist(c, job.url, job.audioUrl);
    const pl = await readPlaylist(c, audioUrl || videoUrl);
    let done = 0;
    const r = await fetchPlaylist(c, pl, () => { done++; prog(done / pl.segs.length, 'Mengunduh sumber audio ' + done + '/' + pl.segs.length); });
    return r.blob;
  }
  prog(0, 'Mengunduh sumber audio...');
  return await fetchBlob(c, job.audioUrl || job.url, (g, t) => prog(t ? g / t : 0, 'Mengunduh sumber ' + fmt(g)));
}

async function jobM4a(c, job, prog) {
  const blob = await audioSource(c, job, prog);
  if (tooBig(blob)) throw new Error('File terlalu besar untuk diproses di browser.');
  prog(0.95, 'Mengambil audio...');
  const out = MP4Mux.mergeParts([await asSource(blob)], { only: 'soun', trim: job.trim });
  await save(c, partsBlob(out, 'audio/mp4'), job.base + '.m4a', job.saveAs);
}

function toI16(f32) {
  const o = new Int16Array(f32.length);
  for (let i = 0; i < f32.length; i++) { const x = Math.max(-1, Math.min(1, f32[i])); o[i] = x < 0 ? x * 32768 : x * 32767; }
  return o;
}
// pustaka MP3 (±150 KB) hanya dimuat saat benar-benar dipakai
let lameLoading = null;
function loadLame() {
  if (self.lamejs) return Promise.resolve();
  if (!lameLoading) lameLoading = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'lib/lame.min.js';
    s.onload = res;
    s.onerror = () => { lameLoading = null; s.remove(); rej(new Error('Komponen MP3 gagal dimuat.')); };
    document.head.appendChild(s);
  });
  return lameLoading;
}
async function encodeMp3(c, prog, audio, kbps) {
  await loadLame();
  const ch = Math.min(2, audio.numberOfChannels);
  const enc = new lamejs.Mp3Encoder(ch, audio.sampleRate, kbps || 192);
  const L = toI16(audio.getChannelData(0));
  const R = ch > 1 ? toI16(audio.getChannelData(1)) : null;
  const parts = []; const B = 1152;
  for (let i = 0, n = 0; i < L.length; i += B, n++) {
    const out = ch > 1 ? enc.encodeBuffer(L.subarray(i, i + B), R.subarray(i, i + B)) : enc.encodeBuffer(L.subarray(i, i + B));
    if (out.length) parts.push(out.slice());
    if (n % 300 === 0) { aborted(c); prog(i / L.length, 'Mengubah ke MP3 ' + Math.round((i / L.length) * 100) + '%'); await sleep(0); }
  }
  const end = enc.flush();
  if (end.length) parts.push(end.slice());
  return new Blob(parts, { type: 'audio/mpeg' });
}

async function jobMp3(c, job, prog) {
  const blob = await audioSource(c, job, prog);
  if (blob.type === 'audio/mpeg' && !job.trim) return await save(c, blob, job.base + '.mp3', job.saveAs);
  if (tooBig(blob) || blob.size > 450 * 1048576) throw new Error('File terlalu besar untuk diubah ke MP3 di browser.');
  prog(0, 'Membaca audio...');
  let mp4;
  try {
    const out = MP4Mux.mergeParts([await asSource(blob)], { only: 'soun' });
    mp4 = await partsBlob(out, 'audio/mp4').arrayBuffer();
  } catch (e) { mp4 = await blob.arrayBuffer(); }
  const ctx = new (self.AudioContext || self.webkitAudioContext)({ sampleRate: 44100 });
  let audio;
  try { audio = await ctx.decodeAudioData(mp4); }
  catch (e) { throw new Error('Format audio ini tidak bisa dibaca browser (mungkin video tanpa suara).'); }
  finally { ctx.close().catch(() => {}); }
  if (job.trim) {
    const rate = audio.sampleRate, a = Math.floor((job.trim.from || 0) * rate), b = job.trim.to ? Math.min(audio.length, Math.floor(job.trim.to * rate)) : audio.length;
    if (a >= b) throw new Error('Waktu potong di luar durasi.');
    const full = audio;
    audio = { numberOfChannels: full.numberOfChannels, sampleRate: rate, getChannelData: (i) => full.getChannelData(i).subarray(a, b) };
  }
  const mp3 = await encodeMp3(c, prog, audio, job.kbps);
  await save(c, mp3, job.base + '.mp3', job.saveAs);
}

async function run(id, job) {
  const ac = new AbortController();
  ctls.set(id, ac);
  const c = { id, signal: ac.signal };
  const prog = makeProg(id);
  try {
    let note;
    if (job.kind === 'image') await jobImage(c, job, prog);
    else if (job.kind === 'batch') note = await jobBatch(c, job, prog);
    else if (job.kind === 'file') note = await jobFile(c, job, prog);
    else if (job.kind === 'hls') note = await jobHls(c, job, prog);
    else if (job.kind === 'mp3') await jobMp3(c, job, prog);
    else if (job.kind === 'm4a') await jobM4a(c, job, prog);
    else if (job.kind === 'text') await jobText(c, job);
    else throw new Error('Jenis unduhan tidak dikenal');
    await bg({ type: 'off-done', id, text: note });
  } catch (e) {
    const error = (e && e.message) || String(e);
    ac.abort(); // hentikan potongan lain yang masih diunduh untuk pekerjaan yang sudah gagal
    await bg({ type: 'off-error', id, error });
  } finally {
    ctls.delete(id);
  }
}

if (typeof module !== 'undefined') module.exports = { run, parseMaster, parseMedia };
