/* MP4Mux: ubah MP4 terpecah (fMP4/CMAF/cmfv) jadi MP4 biasa, gabung video + suara, ambil satu track.
   Hemat memori: hasil dikembalikan sebagai potongan (parts) yang merujuk ke data sumber tanpa salinan. */
(function (root) {
  'use strict';
  const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const i32 = (b, o) => (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3];
  const u64 = (b, o) => u32(b, o) * 4294967296 + u32(b, o + 4);
  const cc = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

  function boxes(b, start, end) {
    const out = [];
    let p = start;
    while (p + 8 <= end) {
      let size = u32(b, p);
      const type = cc(b, p + 4);
      let hs = 8;
      if (size === 1) { size = u64(b, p + 8); hs = 16; } else if (size === 0) size = end - p;
      if (size < hs) break;
      out.push({ type, start: p, end: Math.min(p + size, end), hs });
      p += size;
    }
    return out;
  }
  const kids = (b, bx) => boxes(b, bx.start + bx.hs, bx.end);
  const find = (list, t) => list.find((x) => x.type === t);
  const slice = (b, bx) => b.slice(bx.start, bx.end);

  // ---------- Membaca ----------
  function readTrak(b, trak) {
    const tk = kids(b, trak);
    const tkhd = find(tk, 'tkhd');
    const tv = b[tkhd.start + tkhd.hs];
    const id = u32(b, tkhd.start + tkhd.hs + 4 + (tv ? 16 : 8));
    const mk = kids(b, find(tk, 'mdia'));
    const mdhd = find(mk, 'mdhd');
    const mv = b[mdhd.start + mdhd.hs];
    const timescale = u32(b, mdhd.start + mdhd.hs + 4 + (mv ? 16 : 8));
    const hdlr = find(mk, 'hdlr');
    const handler = cc(b, hdlr.start + hdlr.hs + 8);
    const nk = kids(b, find(mk, 'minf'));
    const stbl = find(nk, 'stbl');
    const sk = stbl ? kids(b, stbl) : [];
    let mediaTime = null;
    const edts = find(tk, 'edts');
    if (edts) {
      const el = find(kids(b, edts), 'elst');
      if (el) {
        const ev = b[el.start + el.hs];
        let o = el.start + el.hs + 4;
        const n = u32(b, o);
        o += 4;
        for (let i = 0; i < n; i++) {
          let mt;
          if (ev) { mt = i32(b, o + 8) * 4294967296 + u32(b, o + 12); o += 20; }
          else { mt = i32(b, o + 4); o += 12; }
          if (mt !== -1 && mediaTime === null) mediaTime = mt;
        }
      }
    }
    const stsdBox = find(sk, 'stsd');
    return {
      id, timescale, handler, mediaTime, b, sk, samples: [],
      raw: { tkhd: slice(b, tkhd), mdhd: slice(b, mdhd), hdlr: slice(b, hdlr), stsd: stsdBox ? slice(b, stsdBox) : null, minf: nk.filter((x) => x.type !== 'stbl').map((x) => slice(b, x)) }
    };
  }

  function readStbl(b, t) {
    const sk = t.sk;
    const stts = find(sk, 'stts'), stsc = find(sk, 'stsc'), stsz = find(sk, 'stsz');
    const stco = find(sk, 'stco') || find(sk, 'co64'), stss = find(sk, 'stss'), ctts = find(sk, 'ctts');
    if (!stts || !stsc || !stsz || !stco) return;
    let o = stsz.start + stsz.hs + 4;
    const fixed = u32(b, o), count = u32(b, o + 4);
    if (!count) return;
    o += 8;
    const sizes = new Array(count);
    for (let i = 0; i < count; i++) sizes[i] = fixed ? fixed : u32(b, o + i * 4);
    const durs = new Array(count);
    o = stts.start + stts.hs + 4;
    let n = u32(b, o); o += 4;
    let k = 0;
    for (let i = 0; i < n && k < count; i++, o += 8) { const c = u32(b, o), d = u32(b, o + 4); for (let j = 0; j < c && k < count; j++) durs[k++] = d; }
    while (k < count) { durs[k] = durs[k - 1] || 0; k++; }
    const ctsArr = new Array(count).fill(0);
    if (ctts) {
      o = ctts.start + ctts.hs + 4; n = u32(b, o); o += 4; k = 0;
      for (let i = 0; i < n && k < count; i++, o += 8) { const c = u32(b, o), d = i32(b, o + 4); for (let j = 0; j < c && k < count; j++) ctsArr[k++] = d; }
    }
    let syncSet = null;
    if (stss) { syncSet = new Set(); o = stss.start + stss.hs + 4; n = u32(b, o); o += 4; for (let i = 0; i < n; i++) syncSet.add(u32(b, o + i * 4)); }
    const offs = [];
    o = stco.start + stco.hs + 4; n = u32(b, o); o += 4;
    const is64 = stco.type === 'co64';
    for (let i = 0; i < n; i++) offs.push(is64 ? u64(b, o + i * 8) : u32(b, o + i * 4));
    o = stsc.start + stsc.hs + 4;
    const nsc = u32(b, o); o += 4;
    const sc = [];
    for (let i = 0; i < nsc; i++) sc.push([u32(b, o + i * 12), u32(b, o + i * 12 + 4)]);
    let si = 0;
    for (let ci = 0; ci < offs.length && si < count; ci++) {
      let spc = 0;
      for (let j = 0; j < sc.length; j++) if (sc[j][0] <= ci + 1) spc = sc[j][1];
      let pos = offs[ci];
      for (let j = 0; j < spc && si < count; j++, si++) {
        if (pos + sizes[si] > b.length) return;
        t.samples.push({ src: b, off: pos, size: sizes[si], dur: durs[si], cts: ctsArr[si], sync: syncSet ? syncSet.has(si + 1) : true });
        pos += sizes[si];
      }
    }
  }

  function readFrags(b, top, tracks, trex) {
    for (const m of top) {
      if (m.type !== 'moof') continue;
      let lastEnd = m.start, firstTraf = true;
      for (const traf of kids(b, m).filter((x) => x.type === 'traf')) {
        const tk = kids(b, traf);
        const tfhd = find(tk, 'tfhd');
        if (!tfhd) continue;
        const o = tfhd.start + tfhd.hs;
        const flags = u32(b, o) & 0xffffff, id = u32(b, o + 4);
        let p = o + 8, base = null, dDur, dSize, dFlags;
        if (flags & 1) { base = u64(b, p); p += 8; }
        if (flags & 2) p += 4;
        if (flags & 8) { dDur = u32(b, p); p += 4; }
        if (flags & 0x10) { dSize = u32(b, p); p += 4; }
        if (flags & 0x20) { dFlags = u32(b, p); p += 4; }
        const tr = tracks.find((t) => t.id === id);
        if (!tr) { firstTraf = false; continue; }
        const tx = trex[id] || { dur: 0, size: 0, flags: 0 };
        if (dDur === undefined) dDur = tx.dur;
        if (dSize === undefined) dSize = tx.size;
        if (dFlags === undefined) dFlags = tx.flags;
        if (base === null) base = (flags & 0x20000) || firstTraf ? m.start : lastEnd;
        firstTraf = false;
        let cursor = base;
        for (const trun of tk.filter((x) => x.type === 'trun')) {
          const q = trun.start + trun.hs, ver = b[q], tf = u32(b, q) & 0xffffff, n = u32(b, q + 4);
          let r = q + 8, dataOff = null, first = null;
          if (tf & 1) { dataOff = i32(b, r); r += 4; }
          if (tf & 4) { first = u32(b, r); r += 4; }
          let ptr = dataOff !== null ? base + dataOff : cursor;
          for (let s = 0; s < n; s++) {
            let dur = dDur, size = dSize, fl = dFlags, cts = 0;
            if (tf & 0x100) { dur = u32(b, r); r += 4; }
            if (tf & 0x200) { size = u32(b, r); r += 4; }
            if (tf & 0x400) { fl = u32(b, r); r += 4; } else if (s === 0 && first !== null) fl = first;
            if (tf & 0x800) { cts = ver ? i32(b, r) : u32(b, r) | 0; r += 4; }
            if (ptr + size > b.length) break;
            tr.samples.push({ src: b, off: ptr, size, dur, cts, sync: !(fl & 0x10000) });
            ptr += size;
          }
          cursor = ptr;
        }
        lastEnd = cursor;
      }
    }
  }

  function readFile(b) {
    const top = boxes(b, 0, b.length);
    const moov = find(top, 'moov');
    if (!moov) throw new Error('Bukan file MP4 yang valid');
    const mk = kids(b, moov);
    const mvhd = find(mk, 'mvhd');
    const mv = b[mvhd.start + mvhd.hs];
    const movieTs = u32(b, mvhd.start + mvhd.hs + 4 + (mv ? 16 : 8)) || 1000;
    const trex = {};
    const mvex = find(mk, 'mvex');
    if (mvex) for (const t of kids(b, mvex)) if (t.type === 'trex') { const o = t.start + t.hs; trex[u32(b, o + 4)] = { dur: u32(b, o + 12), size: u32(b, o + 16), flags: u32(b, o + 20) }; }
    const tracks = mk.filter((x) => x.type === 'trak').map((t) => readTrak(b, t));
    for (const t of tracks) readStbl(b, t);
    if (top.some((x) => x.type === 'moof')) readFrags(b, top, tracks, trex);
    for (const t of tracks) { delete t.b; delete t.sk; }
    return { mvhd: slice(b, mvhd), movieTs, tracks };
  }

  // ---------- Menulis ----------
  const be32 = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
  function words(arr) {
    const o = new Uint8Array(arr.length * 4), dv = new DataView(o.buffer);
    for (let i = 0; i < arr.length; i++) dv.setUint32(i * 4, arr[i] >>> 0);
    return o;
  }
  function cat(parts) {
    let n = 0;
    for (const p of parts) n += p.length;
    const o = new Uint8Array(n);
    let k = 0;
    for (const p of parts) { o.set(p, k); k += p.length; }
    return o;
  }
  function mk(type, parts) {
    const body = cat(parts), o = new Uint8Array(8 + body.length);
    o.set(be32(o.length), 0);
    for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i);
    o.set(body, 8);
    return o;
  }
  const full = (type, ver, flags, parts) => mk(type, [new Uint8Array([ver, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255]), ...parts]);
  const pU32 = (a, o, v) => { a[o] = (v >>> 24) & 255; a[o + 1] = (v >>> 16) & 255; a[o + 2] = (v >>> 8) & 255; a[o + 3] = v & 255; };
  const pU64 = (a, o, v) => { pU32(a, o, Math.floor(v / 4294967296)); pU32(a, o + 4, v >>> 0); };
  function runs(list, key) {
    const out = [];
    for (const s of list) { const v = key(s), l = out[out.length - 1]; if (l && l[1] === v) l[0]++; else out.push([1, v]); }
    return out;
  }

  function buildTrak(t, newId, movieTs, chunks, base) {
    const S = t.samples;
    let dur = 0;
    for (const s of S) dur += s.dur;
    const sttsR = runs(S, (s) => s.dur);
    const stts = full('stts', 0, 0, [words([sttsR.length]), words(sttsR.flat())]);
    let minCts = Infinity, anyNeg = false, anyCts = false;
    for (const s of S) { if (s.cts !== 0) anyCts = true; if (s.cts < 0) anyNeg = true; if (s.cts < minCts) minCts = s.cts; }
    let ctts = null;
    if (anyCts) { const cR = runs(S, (s) => s.cts); ctts = full('ctts', anyNeg ? 1 : 0, 0, [words([cR.length]), words(cR.flat())]); }
    let stss = null;
    if (t.handler === 'vide' && S.some((s) => !s.sync)) {
      const list = [];
      S.forEach((s, i) => { if (s.sync) list.push(i + 1); });
      stss = full('stss', 0, 0, [words([list.length]), words(list)]);
    }
    const scR = [];
    chunks.forEach((c, i) => { const cnt = c.j - c.i, l = scR[scR.length - 1]; if (!l || l[1] !== cnt) scR.push([i + 1, cnt, 1]); });
    const stsc = full('stsc', 0, 0, [words([scR.length]), words(scR.flat())]);
    const stsz = full('stsz', 0, 0, [words([0, S.length]), words(S.map((s) => s.size))]);
    const stco = full('stco', 0, 0, [words([chunks.length]), words(chunks.map((c) => c.off + base))]);
    const stbl = mk('stbl', [t.raw.stsd, stts, ...(stss ? [stss] : []), ...(ctts ? [ctts] : []), stsc, stsz, stco]);
    const minf = mk('minf', [...t.raw.minf, stbl]);
    const mdhd = t.raw.mdhd.slice();
    if (mdhd[8]) pU64(mdhd, 32, dur); else pU32(mdhd, 24, dur);
    const mdia = mk('mdia', [mdhd, t.raw.hdlr, minf]);
    const mdur = Math.round((dur * movieTs) / t.timescale);
    const tkhd = t.raw.tkhd.slice();
    tkhd[9] = 0; tkhd[10] = 0; tkhd[11] = 3;
    if (tkhd[8]) { pU32(tkhd, 28, newId); pU64(tkhd, 36, mdur); } else { pU32(tkhd, 20, newId); pU32(tkhd, 28, mdur); }

    let mt = t.mediaTime !== null && t.mediaTime !== undefined ? t.mediaTime : t.handler === 'vide' && minCts > 0 ? minCts : 0;
    if (mt < 0) mt = 0;
    let delay = t.delay || 0;
    if (delay < 0) { mt += Math.round(-delay * t.timescale); delay = 0; }
    const segMedia = t.handler === 'vide' ? dur + (t.mediaTime === null || t.mediaTime === undefined ? mt : 0) : dur - mt;
    const entries = [];
    if (delay > 0) entries.push(Math.round(delay * movieTs), 0xffffffff, 0x00010000);
    if (mt > 0 || delay > 0) entries.push(Math.max(0, Math.round((segMedia * movieTs) / t.timescale)), mt, 0x00010000);
    const parts = [tkhd];
    if (entries.length) parts.push(mk('edts', [full('elst', 0, 0, [words([entries.length / 3, ...entries])])]));
    parts.push(mdia);
    return { trak: mk('trak', parts), mdur };
  }

  // sources: array Uint8Array (MP4) atau objek {tracks, movieTs, mvhd} dari tsmux
  function mergeParts(sources, opts) {
    opts = opts || {};
    const files = sources.map((x) => (x && x.tracks ? x : readFile(x instanceof Uint8Array ? x : new Uint8Array(x))));
    let vid = null, aud = null, vfile = null;
    for (const f of files) {
      for (const t of f.tracks) {
        if (!t.samples.length || !t.raw.stsd) continue;
        if (t.handler === 'vide' && !vid && opts.only !== 'soun') { vid = t; vfile = f; }
        else if (t.handler === 'soun' && !aud && opts.only !== 'vide') aud = t;
      }
    }
    let sel = [vid, aud].filter(Boolean);
    if (opts.trim) {
      const { from = 0, to = 0 } = opts.trim;
      let start = from;
      sel = sel.map((t) => {
        const at = [];
        let cum = 0;
        for (const s of t.samples) { at.push(cum / t.timescale); cum += s.dur; }
        let a = 0;
        // video hanya bisa mulai dari keyframe; suara mengikuti titik yang sama
        if (t.handler === 'vide') { at.forEach((v, k) => { if (v <= from && t.samples[k].sync) a = k; }); start = at[a]; }
        else { while (a < at.length && at[a] < start) a++; }
        let b = a;
        while (b < at.length && (!to || at[b] < to)) b++;
        return Object.assign({}, t, { samples: t.samples.slice(a, b) });
      }).filter((t) => t.samples.length);
    }
    if (!sel.length) throw new Error('Tidak ada video atau suara yang bisa diproses');
    const src = vfile || files.find((f) => f.tracks.includes(sel[0])) || files[0];
    const movieTs = src.movieTs;

    const chunks = [];
    sel.forEach((t, ti) => {
      let i = 0, cum = 0;
      while (i < t.samples.length) {
        let acc = 0, j = i;
        while (j < t.samples.length && acc < t.timescale) { acc += t.samples[j].dur; j++; }
        chunks.push({ ti, t, i, j, start: cum / t.timescale });
        cum += acc;
        i = j;
      }
    });
    chunks.sort((a, b) => a.start - b.start || a.ti - b.ti);
    let pos = 0;
    for (const c of chunks) { let sz = 0; for (let k = c.i; k < c.j; k++) sz += c.t.samples[k].size; c.off = pos; pos += sz; }
    if (pos > 3.9e9) throw new Error('File terlalu besar untuk diproses di browser');

    const ftyp = mk('ftyp', [new Uint8Array([105, 115, 111, 109]), be32(512), new Uint8Array([105, 115, 111, 109, 105, 115, 111, 50, 97, 118, 99, 49, 109, 112, 52, 49])]);
    const buildMoov = (base) => {
      const traks = [];
      let maxDur = 0;
      sel.forEach((t, ti) => {
        const r = buildTrak(t, ti + 1, movieTs, chunks.filter((c) => c.ti === ti), base);
        traks.push(r.trak);
        if (r.mdur > maxDur) maxDur = r.mdur;
      });
      const mvhd = src.mvhd.slice();
      if (mvhd[8]) pU64(mvhd, 32, maxDur); else pU32(mvhd, 24, maxDur);
      pU32(mvhd, mvhd.length - 4, sel.length + 1);
      return mk('moov', [mvhd, ...traks]);
    };
    const moov0 = buildMoov(0);
    const moov = buildMoov(ftyp.length + moov0.length + 8);
    const head = new Uint8Array(8);
    pU32(head, 0, 8 + pos);
    head[4] = 109; head[5] = 100; head[6] = 97; head[7] = 116;
    const parts = [ftyp, moov, head];
    let curSrc = null, curStart = 0, curEnd = 0;
    const flush = () => { if (curSrc) parts.push(curSrc.subarray(curStart, curEnd)); curSrc = null; };
    for (const c of chunks) {
      for (let k = c.i; k < c.j; k++) {
        const s = c.t.samples[k];
        if (curSrc === s.src && s.off === curEnd) curEnd += s.size;
        else { flush(); curSrc = s.src; curStart = s.off; curEnd = s.off + s.size; }
      }
    }
    flush();
    return { parts, size: ftyp.length + moov.length + 8 + pos };
  }

  function merge(sources, opts) { return cat(mergeParts(sources, opts).parts); }

  // ---------- Pemeriksaan ringan ----------
  function inspect(b) {
    const top = boxes(b, 0, b.length);
    const moov = find(top, 'moov');
    const info = { isMp4: !!moov, fragmented: top.some((x) => x.type === 'moof'), hasVideo: false, hasAudio: false };
    if (!moov) return info;
    for (const trak of kids(b, moov).filter((x) => x.type === 'trak')) {
      try {
        const h = cc(b, find(kids(b, find(kids(b, trak), 'mdia')), 'hdlr').start + 16);
        if (h === 'vide') info.hasVideo = true;
        if (h === 'soun') info.hasAudio = true;
      } catch (e) {}
    }
    return info;
  }

  // Pemindai blob besar tanpa memuat semuanya: baca hanya header box tingkat atas.
  async function scanBlob(blob) {
    const info = { isMp4: false, fragmented: false, hasVideo: false, hasAudio: false };
    let pos = 0, seenMoov = false;
    const size = blob.size;
    while (pos + 8 <= size) {
      const hd = new Uint8Array(await blob.slice(pos, pos + 16).arrayBuffer());
      let bs = u32(hd, 0);
      const type = cc(hd, 4);
      if (!/^[a-z0-9 ]{4}$/i.test(type)) break;
      if (bs === 1) bs = u64(hd, 8); else if (bs === 0) bs = size - pos;
      if (bs < 8) break;
      if (type === 'moov') {
        seenMoov = true;
        info.isMp4 = true;
        const mb = new Uint8Array(await blob.slice(pos, Math.min(size, pos + bs)).arrayBuffer());
        Object.assign(info, inspect(mb), { isMp4: true });
        info.fragmented = false;
      } else if (type === 'moof') { info.fragmented = true; if (seenMoov) break; }
      else if (type === 'ftyp' || type === 'styp') info.isMp4 = info.isMp4 || type === 'ftyp';
      pos += bs;
    }
    return info;
  }

  const api = { merge, mergeParts, inspect, scanBlob, pU32, be32, mk, full, cat, words };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MP4Mux = api;
})(typeof self !== 'undefined' ? self : this);
