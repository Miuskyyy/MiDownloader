// pembaca ukuran gambar serta penulis PDF dan ZIP
(() => {
  function jpegInfo(u) {
    let o = 2, orient = 1, w = 0, h = 0, comps = 0;
    const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
    try {
      while (o + 4 < u.length) {
        if (u[o] !== 0xFF) { o++; continue; }
        const m = u[o + 1], len = dv.getUint16(o + 2);
        if (m === 0xFF) { o++; continue; }
        if (m === 0xE1 && dv.getUint32(o + 4) === 0x45786966) {
          try {
            const t = o + 10, le = dv.getUint16(t) === 0x4949, ifd = t + dv.getUint32(t + 4, le);
            for (let i = 0, n = dv.getUint16(ifd, le); i < n; i++) { const e = ifd + 2 + i * 12; if (dv.getUint16(e, le) === 0x0112) orient = dv.getUint16(e + 8, le); }
          } catch (e) {}
        }
        if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { h = dv.getUint16(o + 5); w = dv.getUint16(o + 7); comps = u[o + 9]; break; }
        if (m === 0xDA) break;
        o += 2 + len;
      }
    } catch (e) {}
    return w && h ? { w, h, comps, orient } : null;
  }
  function parseDims(u) {
    try {
      const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
      if (u[0] === 0xFF && u[1] === 0xD8) { const i = jpegInfo(u); return i ? (i.orient >= 5 ? { w: i.h, h: i.w } : { w: i.w, h: i.h }) : null; }
      if (u[0] === 0x89 && u[1] === 0x50) return { w: dv.getUint32(16), h: dv.getUint32(20) };
      if (u[0] === 0x47 && u[1] === 0x49) return { w: u[6] | u[7] << 8, h: u[8] | u[9] << 8 };
      if (u[0] === 0x42 && u[1] === 0x4D) return { w: dv.getInt32(18, true), h: Math.abs(dv.getInt32(22, true)) };
      if (u[0] === 0x52 && u[1] === 0x49 && u[8] === 0x57) {
        const t = String.fromCharCode(u[12], u[13], u[14], u[15]);
        if (t === 'VP8 ') return { w: (u[26] | u[27] << 8) & 0x3fff, h: (u[28] | u[29] << 8) & 0x3fff };
        if (t === 'VP8L') { const b = dv.getUint32(21, true); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
        if (t === 'VP8X') return { w: 1 + (u[24] | u[25] << 8 | u[26] << 16), h: 1 + (u[27] | u[28] << 8 | u[29] << 16) };
      }
    } catch (e) {}
    return null;
  }
  function sniff(u) {
    if (u[0] === 0xFF && u[1] === 0xD8) return { type: 'jpeg', ext: 'jpg' };
    if (u[0] === 0x89 && u[1] === 0x50) return { type: 'png', ext: 'png' };
    if (u[0] === 0x47 && u[1] === 0x49) return { type: 'gif', ext: 'gif' };
    if (u[0] === 0x52 && u[1] === 0x49 && u[8] === 0x57) return { type: 'webp', ext: 'webp' };
    if (u[0] === 0x42 && u[1] === 0x4D) return { type: 'bmp', ext: 'bmp' };
    if (u[4] === 0x66 && u[5] === 0x74 && u[6] === 0x79 && u[7] === 0x70) return { type: 'avif', ext: 'avif' };
    const head = new TextDecoder().decode(u.subarray(0, 200)).toLowerCase();
    if (head.includes('<svg')) return { type: 'svg', ext: 'svg' };
    return { type: 'other', ext: 'img' };
  }

  const f2 = n => (Math.round(n * 100) / 100).toString();
  function layoutPage(p, o) {
    const m = o.margin;
    if (o.page === 'a4') {
      const land = p.w > p.h, pw = land ? 842 : 595, ph = land ? 595 : 842;
      const s = Math.min((pw - 2 * m) / p.w, (ph - 2 * m) / p.h), dw = p.w * s, dh = p.h * s;
      return { pw, ph, dw, dh, x: (pw - dw) / 2, y: (ph - dh) / 2 };
    }
    let s = 0.75; const big = Math.max(p.w, p.h) * s + 2 * m;
    if (big > 14000) s *= 14000 / big;
    const dw = p.w * s, dh = p.h * s;
    return { pw: dw + 2 * m, ph: dh + 2 * m, dw, dh, x: m, y: m };
  }
  function buildPdf(pages, o, title, marks) {
    const enc = new TextEncoder(), parts = [], offs = [];
    let len = 0, next = 3;
    const push = b => { if (typeof b === 'string') b = enc.encode(b); parts.push(b); len += b.length; };
    const obj = (id, fn) => { offs[id] = len; push(`${id} 0 obj\n`); fn(); push('\nendobj\n'); };
    const newId = () => next++;
    const hex = s => { let h = 'FEFF'; for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0'); return h; };
    push('%PDF-1.4\n');
    const pageIds = [];
    pages.forEach(p => {
      const pg = newId(), ct = newId(), im = newId(); pageIds.push(pg);
      const L = layoutPage(p, o), content = `q ${f2(L.dw)} 0 0 ${f2(L.dh)} ${f2(L.x)} ${f2(L.y)} cm /Im0 Do Q`;
      obj(pg, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f2(L.pw)} ${f2(L.ph)}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`));
      obj(ct, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
      obj(im, () => {
        push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /${p.cs} /BitsPerComponent 8 /Filter /${p.kind === 'flate' ? 'FlateDecode' : 'DCTDecode'} /Length ${p.data.length} >>\nstream\n`);
        push(p.data); push('\nendstream');
      });
    });
    let outlines = null;
    if (marks && marks.length >= 2) {
      outlines = newId();
      const ids = marks.map(() => newId());
      obj(outlines, () => push(`<< /Type /Outlines /First ${ids[0]} 0 R /Last ${ids[ids.length - 1]} 0 R /Count ${ids.length} >>`));
      marks.forEach((m, i) => obj(ids[i], () => push(`<< /Title <${hex(m.title || 'Bagian ' + (i + 1))}> /Parent ${outlines} 0 R${i ? ` /Prev ${ids[i - 1]} 0 R` : ''}${i < ids.length - 1 ? ` /Next ${ids[i + 1]} 0 R` : ''} /Dest [${pageIds[m.page]} 0 R /Fit] >>`)));
    }
    obj(2, () => push(`<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map(i => `${i} 0 R`).join(' ')}] >>`));
    obj(1, () => push(`<< /Type /Catalog /Pages 2 0 R${outlines ? ` /Outlines ${outlines} 0 R /PageMode /UseOutlines` : ''} >>`));
    const info = newId();
    obj(info, () => push(`<< /Title <${hex(title)}> /Producer <${hex('MiDownloader')}> >>`));
    const total = next, xref = len;
    push(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let id = 1; id < total; id++) push(String(offs[id]).padStart(10, '0') + ' 00000 n \n');
    push(`trailer\n<< /Size ${total} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function buildZip(files) {
    const enc = new TextEncoder(), parts = [], cd = [];
    const d = new Date(), dd = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tt = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, tt, true); lh.setUint16(12, dd, true); lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, name.length, true);
      parts.push(new Uint8Array(lh.buffer), name, f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, tt, true); ch.setUint16(14, dd, true); ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
      cd.push(new Uint8Array(ch.buffer), name);
      off += 30 + name.length + sz;
    }
    const cdLen = cd.reduce((s, b) => s + b.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdLen, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...cd, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }

  window.__miLib = { jpegInfo, parseDims, sniff, f2, layoutPage, buildPdf, crc32, buildZip };
})();
