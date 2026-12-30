// MiDownloader - membaca data postingan yang memang sudah diterima halaman (daftar thumbnail, beranda, profil),
// supaya unduh dari thumbnail tidak perlu meminta ulang atau membuka tab baru. Tidak mengubah data apa pun.
(() => {
  if (window.__miHook) return;
  window.__miHook = true;
  const MARK = /"(itemList|itemStruct|imagePost|carousel_media|image_versions2|video_versions)"/;
  const found = new Map(); // id TikTok atau kode IG -> data ringkas
  const send = (list) => { if (list.length) window.postMessage({ __mi: 'posts', list }, location.origin); };

  function slim(o) {
    if (o.author && o.id && (o.imagePost || o.video)) { // TikTok
      const v = o.video || {};
      return { key: String(o.id), data: { id: String(o.id), desc: o.desc, author: { uniqueId: o.author.uniqueId || o.author, nickname: o.author.nickname || o.nickname }, imagePost: o.imagePost, video: { playAddr: v.playAddr, bitrateInfo: v.bitrateInfo, subtitleInfos: v.subtitleInfos } } };
    }
    if (typeof o.code === 'string' && o.user) { // Instagram / Threads
      const many = o.carousel_media && o.carousel_media.length;
      // carousel tanpa daftar isinya dilewati, supaya tidak terbaca cuma 1
      if (!many && (o.media_type === 8 || o.carousel_media_count > 1 || !(o.image_versions2 || o.video_versions))) return null;
      return { key: o.code, data: { code: o.code, user: { username: o.user.username, full_name: o.user.full_name }, caption: o.caption && { text: o.caption.text }, carousel_media: o.carousel_media, image_versions2: o.image_versions2, video_versions: o.video_versions, video_duration: o.video_duration } };
    }
    return null;
  }
  function scan(root) {
    const stack = [root], fresh = [];
    for (let n = 0; stack.length && n < 60000; n++) {
      const o = stack.pop();
      if (!o || typeof o !== 'object') continue;
      let p = null;
      try { p = slim(o); } catch (e) {}
      if (p) { found.delete(p.key); found.set(p.key, p.data); fresh.push(p); continue; }
      for (const k in o) if (o[k] && typeof o[k] === 'object') stack.push(o[k]);
    }
    while (found.size > 800) found.delete(found.keys().next().value);
    try { send(fresh); } catch (e) {}
  }
  const later = (v) => { if (v && typeof v === 'object') setTimeout(() => scan(v), 0); };

  const parse = JSON.parse;
  JSON.parse = function (text) {
    const v = parse.apply(this, arguments);
    if (typeof text === 'string' && text.length > 300 && MARK.test(text)) later(v);
    return v;
  };
  const json = Response.prototype.json;
  Response.prototype.json = function () { return json.apply(this, arguments).then((v) => { later(v); return v; }); };
  const xhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    if (this.responseType === 'json') this.addEventListener('load', () => later(this.response));
    return xhrSend.apply(this, arguments);
  };

  // data bawaan saat halaman pertama dimuat
  const boot = () => document.querySelectorAll('script[type="application/json"]').forEach((s) => { const t = s.textContent; if (MARK.test(t)) { try { scan(parse(t)); } catch (e) {} } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  // skrip ekstensi dimuat belakangan: kirim ulang saat diminta
  window.addEventListener('message', (e) => { if (e.source === window && e.data && e.data.__mi === 'need') send([...found].map(([key, data]) => ({ key, data }))); });
})();
