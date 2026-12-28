// Situs seperti TikTok/IG menangkap tombol keyboard lebih dulu, sehingga kolom di side bar tidak bisa diketik.
// Dipasang sebelum skrip situs (document_start) supaya kejadian dari side bar tidak sampai ke situs.
['keydown', 'keyup', 'keypress', 'beforeinput', 'focusin', 'focusout'].forEach(t => window.addEventListener(t, e => {
  if (!e.target || e.target.id !== '__mipdf_host') return;
  e.stopImmediatePropagation();
  if (t === 'keydown' && window.__miKey) window.__miKey(e);
}, true));

// Klik pada ikon unduh di dalam postingan ditangani sebelum situs sempat membuka postingannya
['click', 'auxclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup'].forEach(t => window.addEventListener(t, e => {
  if (window.__miDockEvent && window.__miDockEvent(e)) { e.stopImmediatePropagation(); if (t === 'click' || t === 'auxclick') e.preventDefault(); }
}, true));
