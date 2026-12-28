/* TSMux: baca MPEG-TS (HLS lama) berisi H.264 + AAC lalu kembalikan track untuk MP4Mux.
   Tidak mendukung HEVC atau audio selain AAC; kalau begitu akan melempar error (pemanggil menyimpan .ts). */
(function (root) {
  'use strict';
  const M = root.MP4Mux || (typeof require !== 'undefined' ? require('./mp4mux.js') : null);
  const { be32, mk, full, cat, pU32 } = M;

  function isTs(b) { return b.length > 376 && b[0] === 0x47 && b[188] === 0x47; }
  function isAdts(b) {
    let p = 0;
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) p = 10 + (((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f));
    return b[p] === 0xff && (b[p + 1] & 0xf6) === 0xf0;
  }
  const ts33 = (b, o) => (b[o] & 0x0e) * 536870912 + b[o + 1] * 4194304 + (b[o + 2] & 0xfe) * 16384 + b[o + 3] * 128 + (b[o + 4] >> 1);

  // ---------- Bit reader untuk SPS ----------
  function unescape(nal) {
    const o = [];
    for (let i = 0; i < nal.length; i++) {
      if (i > 2 && nal[i] === 3 && nal[i - 1] === 0 && nal[i - 2] === 0) continue;
      o.push(nal[i]);
    }
    return Uint8Array.from(o);
  }
  function BR(b) { this.b = b; this.p = 0; }
  BR.prototype.u = function (n) { let v = 0; for (let i = 0; i < n; i++) { v = v * 2 + ((this.b[this.p >> 3] >> (7 - (this.p & 7))) & 1); this.p++; } return v; };
  BR.prototype.ue = function () { let z = 0; while (this.u(1) === 0 && z < 32) z++; return z ? (Math.pow(2, z) - 1 + this.u(z)) : 0; };
  BR.prototype.se = function () { const k = this.ue(); return k & 1 ? (k + 1) / 2 : -k / 2; };
  function parseSps(nal) {
    const r = new BR(unescape(nal.subarray(1)));
    const profile = r.u(8); r.u(8); r.u(8); r.ue();
    let chroma = 1, bdL = 8, bdC = 8;
    if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].includes(profile)) {
      chroma = r.ue();
      if (chroma === 3) r.u(1);
      bdL = 8 + r.ue(); bdC = 8 + r.ue(); r.u(1);
      if (r.u(1)) {
        for (let i = 0; i < (chroma !== 3 ? 8 : 12); i++) {
          if (r.u(1)) { let last = 8, next = 8; const size = i < 6 ? 16 : 64; for (let j = 0; j < size; j++) { if (next !== 0) { next = (last + r.se() + 256) % 256; } last = next === 0 ? last : next; } }
        }
      }
    }
    r.ue();
    const poc = r.ue();
    if (poc === 0) r.ue();
    else if (poc === 1) { r.u(1); r.se(); r.se(); const n = r.ue(); for (let i = 0; i < n; i++) r.se(); }
    r.ue(); r.u(1);
    const wMb = r.ue() + 1, hMap = r.ue() + 1, frameOnly = r.u(1);
    if (!frameOnly) r.u(1);
    r.u(1);
    let cl = 0, cr = 0, ct = 0, cb = 0;
    if (r.u(1)) { cl = r.ue(); cr = r.ue(); ct = r.ue(); cb = r.ue(); }
    const cux = chroma === 0 || chroma === 3 ? 1 : 2, cuy = (chroma === 1 ? 2 : 1) * (2 - frameOnly);
    return { profile, chroma, bdL, bdC, width: wMb * 16 - cux * (cl + cr), height: (2 - frameOnly) * hMap * 16 - cuy * (ct + cb) };
  }

  // ---------- Pembuat box ----------
  const u16 = (n) => new Uint8Array([(n >> 8) & 255, n & 255]);
  function dinf() {
    const url = full('url ', 0, 1, []);
    return mk('dinf', [full('dref', 0, 0, [be32(1), url])]);
  }
  function mvhdBox(movieTs) {
    const o = new Uint8Array(108);
    pU32(o, 0, 108); o[4] = 109; o[5] = 118; o[6] = 104; o[7] = 100;
    pU32(o, 20, movieTs); pU32(o, 32, 0x00010000); o[36] = 1;
    const mat = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];
    mat.forEach((v, i) => pU32(o, 48 + i * 4, v));
    pU32(o, 104, 2);
    return o;
  }
  function tkhdBox(w, h, isAudio) {
    const o = new Uint8Array(92);
    pU32(o, 0, 92); o[4] = 116; o[5] = 107; o[6] = 104; o[7] = 100;
    o[11] = 3; pU32(o, 20, 1);
    if (isAudio) o[36] = 1;
    const mat = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];
    mat.forEach((v, i) => pU32(o, 40 + i * 4, v));
    pU32(o, 76, w * 65536); pU32(o, 80, h * 65536);
    return o;
  }
  function mdhdBox(ts) {
    const o = new Uint8Array(32);
    pU32(o, 0, 32); o[4] = 109; o[5] = 100; o[6] = 104; o[7] = 100;
    pU32(o, 20, ts); o[28] = 0x55; o[29] = 0xc4;
    return o;
  }
  function hdlrBox(type, name) {
    const nm = new TextEncoder().encode(name + '\0');
    return full('hdlr', 0, 0, [be32(0), new Uint8Array([type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)]), new Uint8Array(12), nm]);
  }

  function avcStsd(sps, pps, info) {
    const hi = [100, 110, 122, 144].includes(info.profile);
    const avcC = mk('avcC', [new Uint8Array([1, sps[1], sps[2], sps[3], 0xff, 0xe1]), u16(sps.length), sps, new Uint8Array([1]), u16(pps.length), pps,
      ...(hi ? [new Uint8Array([0xfc | info.chroma, 0xf8 | (info.bdL - 8), 0xf8 | (info.bdC - 8), 0])] : [])]);
    const pre = new Uint8Array(78);
    pre[7] = 1; pre[24] = info.width >> 8; pre[25] = info.width & 255; pre[26] = info.height >> 8; pre[27] = info.height & 255;
    pre[28] = 0; pre[29] = 0x48; pre[32] = 0; pre[33] = 0x48; pre[41] = 1; pre[74] = 0; pre[75] = 0x18; pre[76] = 0xff; pre[77] = 0xff;
    const avc1 = mk('avc1', [pre, avcC]);
    return full('stsd', 0, 0, [be32(1), avc1]);
  }
  function aacStsd(adts) {
    const asc = new Uint8Array([(adts.obj << 3) | (adts.sfi >> 1), ((adts.sfi & 1) << 7) | (adts.ch << 3)]);
    const dsi = new Uint8Array([0x05, 2, ...asc]);
    const dcd = new Uint8Array([0x04, 13 + dsi.length, 0x40, 0x15, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...dsi]);
    const es = new Uint8Array([0x03, 3 + dcd.length + 3, 0, 1, 0, ...dcd, 0x06, 1, 0x02]);
    const esds = full('esds', 0, 0, [es]);
    const pre = new Uint8Array(28);
    pre[7] = 1; pre[16] = 0; pre[17] = adts.ch; pre[18] = 0; pre[19] = 16;
    pre[24] = (adts.sr >> 8) & 255; pre[25] = adts.sr & 255;
    return full('stsd', 0, 0, [be32(1), mk('mp4a', [pre, esds])]);
  }
  const SR = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

  function splitAdts(b, start) {
    const frames = [];
    let p = start, first = null;
    while (p + 7 <= b.length) {
      if (b[p] !== 0xff || (b[p + 1] & 0xf6) !== 0xf0) { p++; continue; }
      const noCrc = b[p + 1] & 1, len = ((b[p + 3] & 3) << 11) | (b[p + 4] << 3) | (b[p + 5] >> 5), hs = noCrc ? 7 : 9;
      if (len < hs || p + len > b.length) break;
      if (!first) { const sfi = (b[p + 2] >> 2) & 15; first = { obj: ((b[p + 2] >> 6) & 3) + 1, sfi, sr: SR[sfi] || 44100, ch: ((b[p + 2] & 1) << 2) | (b[p + 3] >> 6) }; }
      frames.push(b.subarray(p + hs, p + len));
      p += len;
    }
    return { frames, info: first };
  }

  function audioTrack(frames, info, firstPtsSec) {
    return {
      id: 2, handler: 'soun', timescale: info.sr, mediaTime: null, delay: 0, firstPts: firstPtsSec,
      raw: { tkhd: tkhdBox(0, 0, true), mdhd: mdhdBox(info.sr), hdlr: hdlrBox('soun', 'SoundHandler'), stsd: aacStsd(info), minf: [full('smhd', 0, 0, [new Uint8Array(4)]), dinf()] },
      samples: frames.map((f) => ({ src: f, off: 0, size: f.length, dur: 1024, cts: 0, sync: true }))
    };
  }

  function fromTs(b) {
    if (!isTs(b)) throw new Error('Bukan MPEG-TS');
    const pmtPids = new Set();
    let vpid = -1, apid = -1;
    const cur = {};
    const vAus = [], aPes = [];
    const handlePes = (pid, chunks) => {
      let len = 0;
      for (const c of chunks) len += c.length;
      const p = new Uint8Array(len);
      let k = 0;
      for (const c of chunks) { p.set(c, k); k += c.length; }
      if (len < 9 || p[0] !== 0 || p[1] !== 0 || p[2] !== 1) return;
      const flags = p[7] >> 6, hl = p[8];
      let pts = null, dts = null;
      if (flags & 2) pts = ts33(p, 9);
      if (flags === 3) dts = ts33(p, 14);
      const data = p.subarray(9 + hl);
      if (pid === vpid) vAus.push({ pts, dts: dts === null ? pts : dts, data });
      else aPes.push({ pts, data });
    };
    for (let o = 0; o + 188 <= b.length; o += 188) {
      if (b[o] !== 0x47) { const n = b.indexOf(0x47, o + 1); if (n < 0) break; o = n - 188; continue; }
      const pid = ((b[o + 1] & 0x1f) << 8) | b[o + 2], pusi = b[o + 1] & 0x40, afc = (b[o + 3] >> 4) & 3;
      if (!(afc & 1)) continue;
      let ps = o + 4;
      if (afc & 2) ps += 1 + b[o + 4];
      if (ps >= o + 188) continue;
      const payload = b.subarray(ps, o + 188);
      if (pid === 0 && pusi) {
        const s = payload[0] + 1, secLen = ((payload[s + 1] & 0x0f) << 8) | payload[s + 2];
        for (let i = s + 8; i + 4 <= s + 3 + secLen - 4; i += 4) { const prog = (payload[i] << 8) | payload[i + 1]; if (prog) pmtPids.add(((payload[i + 2] & 0x1f) << 8) | payload[i + 3]); }
      } else if (pmtPids.has(pid) && pusi && vpid < 0 && apid < 0) {
        const s = payload[0] + 1, secLen = ((payload[s + 1] & 0x0f) << 8) | payload[s + 2];
        const pil = ((payload[s + 10] & 0x0f) << 8) | payload[s + 11];
        for (let i = s + 12 + pil; i + 5 <= s + 3 + secLen - 4;) {
          const st = payload[i], ep = ((payload[i + 1] & 0x1f) << 8) | payload[i + 2], il = ((payload[i + 3] & 0x0f) << 8) | payload[i + 4];
          if (st === 0x1b && vpid < 0) vpid = ep;
          else if (st === 0x0f && apid < 0) apid = ep;
          else if (st === 0x24 && vpid < 0) throw new Error('Video HEVC di TS belum didukung');
          i += 5 + il;
        }
      } else if (pid === vpid || pid === apid) {
        if (pusi) { if (cur[pid] && cur[pid].length) handlePes(pid, cur[pid]); cur[pid] = []; }
        if (cur[pid]) cur[pid].push(payload);
      }
    }
    for (const pid of [vpid, apid]) if (pid >= 0 && cur[pid] && cur[pid].length) handlePes(pid, cur[pid]);
    if (vpid < 0 && apid < 0) throw new Error('Tidak ada stream H.264/AAC di TS');

    const tracks = [];
    let vFirst = null;
    if (vAus.length) {
      let sps = null, pps = null;
      const samples = [];
      for (const au of vAus) {
        const d = au.data, nals = [];
        for (let i = 0; i + 3 <= d.length;) {
          if (d[i] === 0 && d[i + 1] === 0 && (d[i + 2] === 1 || (d[i + 2] === 0 && d[i + 3] === 1))) {
            const st = i + (d[i + 2] === 1 ? 3 : 4);
            if (nals.length) nals[nals.length - 1][1] = i;
            nals.push([st, d.length]);
            i = st;
          } else i++;
        }
        const parts = [];
        let sync = false, total = 0;
        for (const [s, e] of nals) {
          let end = e;
          while (end > s && d[end - 1] === 0) end--;
          const nal = d.subarray(s, end), t = nal[0] & 0x1f;
          if (t === 7) { if (!sps) sps = nal.slice(); continue; }
          if (t === 8) { if (!pps) pps = nal.slice(); continue; }
          if (t === 9) continue;
          if (t === 5) sync = true;
          parts.push(be32(nal.length), nal);
          total += 4 + nal.length;
        }
        if (!total) continue;
        samples.push({ src: cat(parts), off: 0, size: total, sync, pts: au.pts, dts: au.dts });
      }
      if (!sps || !pps || !samples.length) throw new Error('Data video H.264 tidak lengkap');
      const info = parseSps(sps);
      const dts0 = samples[0].dts;
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i], n = samples[i + 1];
        s.cts = s.pts - s.dts;
        s.dur = n ? Math.max(1, n.dts - s.dts) : (i ? samples[i - 1].dur : 3000);
        s.dts -= dts0;
      }
      const minPts = Math.min(...samples.map((s) => s.pts));
      vFirst = minPts / 90000;
      tracks.push({
        id: 1, handler: 'vide', timescale: 90000, mediaTime: null,
        raw: { tkhd: tkhdBox(info.width, info.height, false), mdhd: mdhdBox(90000), hdlr: hdlrBox('vide', 'VideoHandler'), stsd: avcStsd(sps, pps, info), minf: [full('vmhd', 0, 1, [new Uint8Array(8)]), dinf()] },
        samples: samples.map((s) => ({ src: s.src, off: 0, size: s.size, dur: s.dur, cts: s.cts, sync: s.sync }))
      });
    }
    if (aPes.length) {
      const frames = [];
      let info = null, firstPts = null;
      for (const pe of aPes) {
        const r = splitAdts(pe.data, 0);
        if (!r.info) continue;
        if (!info) info = r.info;
        if (firstPts === null && pe.pts !== null) firstPts = pe.pts / 90000;
        frames.push(...r.frames);
      }
      if (info && frames.length) {
        const at = audioTrack(frames, info, firstPts || 0);
        if (vFirst !== null && firstPts !== null) at.delay = firstPts - vFirst;
        tracks.push(at);
      }
    }
    if (!tracks.length) throw new Error('Tidak ada stream yang bisa diubah');
    return { tracks, movieTs: 1000, mvhd: mvhdBox(1000) };
  }

  function fromAdts(b) {
    let p = 0;
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) p = 10 + (((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f));
    const r = splitAdts(b, p);
    if (!r.info || !r.frames.length) throw new Error('Audio AAC tidak terbaca');
    return { tracks: [audioTrack(r.frames, r.info, 0)], movieTs: 1000, mvhd: mvhdBox(1000) };
  }

  function fromAny(b) {
    if (isTs(b)) return fromTs(b);
    if (isAdts(b)) return fromAdts(b);
    throw new Error('Format tidak dikenali');
  }

  const api = { isTs, isAdts, fromTs, fromAdts, fromAny };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TSMux = api;
})(typeof self !== 'undefined' ? self : this);
