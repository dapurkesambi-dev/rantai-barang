/* TARIK DATA: laporan PDF otomatis tersimpan ke folder Google Drive dari link yang ditempel + caption WhatsApp.
 * Dipanggil dari assets/main-*.js lewat window.DapurTarik({modul, sesi, items, data, kosong, cfg, blob, nama, uploadLama, catat}). */
(function () {
  var KODE = { stok: 'STOK OPNAME', terima: 'PENERIMAAN BAHAN', pakai: 'PEMAKAIAN BARANG' };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function toast(t) {
    var el = document.getElementById('toast'); if (!el) return;
    el.textContent = t; el.classList.add('tampil');
    clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('tampil'); }, 3500);
  }
  var GS = function () { return String(window.DAPUR_GS_URL || '').trim(); };
  /* FOLDER-PUSAT (10 Des 2026): link folder diatur Kepala SPPG di sheet Config Agen Rekap (kolom "Link Folder PDF"),
   * diambil otomatis dari <Agen Rekap>?aksi=folder. Petugas tidak bisa mengubahnya di aplikasi. */
  var AGEN = function () { return String(window.AGEN_REKAP_URL || 'https://script.google.com/macros/s/AKfycbxzBprn2PYhrfFA5vBcS1NASFiEwSih61YuZD_FE1dW5bOqaw7CUfY0vFOULjAalOdMog/exec').trim(); };
  var KODE_PUSAT = { stok: 'rantai.stokopname', terima: 'rantai.penerimaan', pakai: 'rantai.pemakaian' };
  var KUNCI_PUSAT = 'dapur-folder-pusat';
  var pusat = function () { try { return JSON.parse(localStorage.getItem(KUNCI_PUSAT) || 'null'); } catch (e) { return null; } };
  var ambilPusat = function (batasMs) {
    if (!AGEN() || !window.fetch) return Promise.resolve(pusat());
    var ctl = window.AbortController ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, batasMs || 8000) : 0;
    return fetch(AGEN() + '?aksi=folder&t=' + Date.now(), ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.json(); })
      .then(function (o) {
        if (o && o.ok && o.folder) { o.disimpan = Date.now(); try { localStorage.setItem(KUNCI_PUSAT, JSON.stringify(o)); } catch (e) {} return o; }
        return pusat();
      }, function () { return pusat(); })
      .then(function (o) { clearTimeout(t); return o; });
  };
  // folder dari Kepala SPPG untuk modul ini: {link, nama} atau null
  var folderPusat = function (x, o) {
    var k = KODE_PUSAT[x.modul], id = o && o.folder && o.folder[k];
    return id ? { link: 'https://drive.google.com/drive/folders/' + id, nama: (o.info && o.info[k] && o.info[k].nama) || '' } : null;
  };
  ambilPusat(); // segarkan diam-diam saat aplikasi dibuka
  var linkSah = function (v) { return /^https:\/\/drive\.google\.com\/.*folders\/[-\w]{20,}/.test(v); };
  // tiap modul boleh punya folder sendiri; tersimpan di perangkat ini
  var baca = function (x) { var fp = folderPusat(x, pusat()); if (fp) return fp.link; var v = ''; try { v = localStorage.getItem('dapur-folder-' + x.modul) || ''; } catch (e) {} return v || x.cfg.driveFolder || String(window.DAPUR_FOLDER || '').trim(); };
  var b64 = function (blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.onerror = no; r.readAsDataURL(blob); }); };

  async function kirim(x, folder) {
    if (!navigator.onLine) throw new Error('Tidak ada sinyal');
    if (!GS()) { // jembatan lama dari menu Pengaturan > Google Drive
      var p = await x.uploadLama(folder, [{ nama: x.nama, blob: x.blob }], [KODE[x.modul], x.sesi.tanggal.slice(0, 7)]), b = (p.berkas || [])[0] || {};
      return { nama: b.nama || x.nama, url: b.url, folder: p.folder };
    }
    var isi = JSON.stringify({ aksi: 'unggah_dapur', modul: KODE[x.modul], id: x.sesi.id, tanggal: x.sesi.tanggal, petugas: x.sesi.petugas, folder: folder, data: await b64(x.blob) }), r;
    try { r = await fetch(GS(), { method: 'POST', body: isi }); } catch (e) { throw new Error('Koneksi ke Google gagal'); }
    try { r = await r.json(); } catch (e) { throw new Error('Balasan Google tidak terbaca. Akses Apps Script harus "Siapa saja"'); }
    if (!r.ok) throw new Error(r.pesan || 'Upload ditolak');
    return r.data;
  }

  /* ---------- caption WhatsApp (maks 1000 karakter; batas WA 1024) ---------- */
  var JUDUL = { stok: 'LAPORAN STOK OPNAME BAHAN BAKU', terima: 'LAPORAN PENERIMAAN BAHAN BAKU', pakai: 'LAPORAN PEMAKAIAN BARANG' };
  var rapi = function (s, n) { s = String(s == null ? '' : s).replace(/[*\s]+/g, ' ').trim(); return n && s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
  var tgl = function (t) { var p = String(t || '').split('-').map(Number); return p[0] && p[2] ? new Date(p[0], p[1] - 1, p[2]) : null; };
  function caption(x) {
    var K = { stok: [4, 5, 3], terima: [3, 4, 7], pakai: [3, 4, 5] }[x.modul], d = tgl(x.sesi.tanggal), grup = new Map(), T = [];
    (x.data.tabelA || []).forEach(function (b) {
      var g = rapi(b[K[2]], 40); if (!g || g === '-') g = 'Lainnya';
      var t = '• ' + rapi(b[1], 40) + ': *' + rapi(b[K[0]]) + (b[K[1]] && b[K[1]] !== '-' ? ' ' + rapi(b[K[1]]) : '') + '*';
      if (x.modul === 'terima' && /\d/.test(b[6])) t += ' · ' + b[6].replace(' (!)', '') + '°C' + (/!/.test(b[6]) ? ' ⚠️' : '');
      if (!grup.has(g)) grup.set(g, []); grup.get(g).push(t);
    });
    if (x.modul === 'terima') T = (x.data.temuan || []).slice();
    else {
      if (x.modul === 'stok') x.items.forEach(function (i) {
        if (i.kondisi && !/^baik$/i.test(i.kondisi)) T.push(i.barang + ': ' + i.kondisi + (i.keterangan ? ' (' + i.keterangan + ')' : ''));
        var k = tgl(i.kedaluwarsa), h = k && d ? Math.round((k - d) / 864e5) : 99;
        if (h <= 30) T.push(i.barang + ': ' + (h < 0 ? 'sudah lewat kedaluwarsa' : h ? 'kedaluwarsa ' + h + ' hari lagi' : 'kedaluwarsa hari ini'));
      });
      String(x.sesi.catatan || '').split('\n').forEach(function (c) { if (c.trim()) T.push(c); });
    }
    var semua = []; grup.forEach(function (v, g) { v.forEach(function (t) { semua.push([g, t]); }); });
    var susun = function (n, nt) {
      var L = ['*' + JUDUL[x.modul] + '*', '🏠 ' + rapi(x.cfg.namaDapur || x.cfg.namaSppg, 60), '📅 ' + (d ? d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '-'), '📦 ' + semua.length + ' barang'], g = null;
      semua.slice(0, n).forEach(function (b) { if (b[0] !== g) { g = b[0]; L.push('', '*' + g + '*'); } L.push(b[1]); });
      if (semua.length > n) L.push('+' + (semua.length - n) + ' barang lainnya (lihat PDF)');
      if (T.length) {
        L.push('', '⚠️ *Catatan & temuan*'); T.slice(0, nt).forEach(function (t) { L.push('• ' + rapi(t, 110)); });
        if (T.length > nt) L.push('+' + (T.length - nt) + ' catatan lainnya (lihat PDF)');
      }
      L.push('', '✍️ ' + rapi(x.sesi.petugas, 60)); return L.join('\n');
    };
    var n = semua.length, nt = 5, t = susun(n, nt);
    while (t.length > 1000 && n > 0) t = susun(--n, nt);
    while (t.length > 1000 && nt > 0) t = susun(n, --nt);
    return t;
  }
  function salin(c) {
    var cara2 = function () { c.focus(); c.select(); try { return document.execCommand('copy'); } catch (e) { return false; } };
    try { return navigator.clipboard.writeText(c.value).then(function () { return true; }, cara2); } catch (e) { return Promise.resolve(cara2()); }
  }
  async function bagikan(x, c, info) {
    var f = new File([x.blob], x.nama, { type: 'application/pdf' }), teks = c.value, disalin = salin(c); // cadangan bila WA membuang caption
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f], text: teks }); info.textContent = 'Kalau caption tidak ikut, tempel di kolom pesan WA (sudah disalin).'; return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    var u = URL.createObjectURL(x.blob), a = document.createElement('a'); a.href = u; a.download = x.nama; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    info.textContent = 'PDF diunduh' + ((await disalin) ? ' dan caption disalin. Lampirkan PDF di grup WA, lalu tempel caption.' : '. Lampirkan di grup WA, lalu salin caption di atas.');
  }

  function buka(x) {
    var siap = !!(GS() || x.cfg.driveUrl), sibuk = false, m = document.createElement('dialog'); m.className = 'td-dlg';
    m.innerHTML = '<div class="td-isi"><h2>Tarik data</h2>' +
      '<div class="td-file">📄 ' + esc(x.nama) + '</div>' +
      (x.kosong ? '<p class="td-kecil">' + x.kosong + ' baris yang jumlahnya kosong tidak masuk laporan.</p>' : '') +
      '<label class="td-lbl" for="tdUrl">Link folder Google Drive <span class="td-kunci">🔒 diatur oleh Kepala SPPG</span></label>' +
      '<input type="url" id="tdUrl" readonly tabindex="-1" value="' + esc(baca(x)) + '" autocomplete="off">' +
      '<p class="td-kecil" id="tdFd">Memeriksa folder dari Kepala SPPG…</p>' +
      '<div id="tdSt" role="status">' + (siap ? '' : '<div class="td-st no"><b>Apps Script belum dipasang</b><small>Isi DAPUR_GS_URL di config.js dulu.</small></div>') + '</div>' +
      '<div class="td-aksi"><button type="button" class="tbl" id="tdX">Tutup</button><button type="button" class="tbl utama" id="tdGo"' + (siap ? '' : ' disabled') + '>Tarik &amp; simpan ke Drive</button></div>' +
      '<label class="td-lbl" for="tdCap">Caption WhatsApp (bisa diedit)</label><textarea id="tdCap">' + esc(caption(x)) + '</textarea>' +
      '<div class="td-aksi"><button type="button" class="tbl" id="tdSalin">Salin</button><button type="button" class="tbl" id="tdWA">Bagikan PDF + caption ke WA</button></div><p class="td-kecil" id="tdInfo" role="status"></p></div>';
    document.body.appendChild(m);
    m.addEventListener('close', function () { m.remove(); });
    m.addEventListener('cancel', function (e) { if (sibuk) e.preventDefault(); });
    var q = function (s) { return m.querySelector(s); }, go = q('#tdGo'), tutup = q('#tdX'), url = q('#tdUrl'), st = q('#tdSt');
    var cap = q('#tdCap'), sl = q('#tdSalin');
    sl.onclick = async function () { sl.textContent = (await salin(cap)) ? '✓ Disalin' : 'Gagal'; };
    q('#tdWA').onclick = function () { bagikan(x, cap, q('#tdInfo')); };
    tutup.onclick = function () { m.close(); };
    go.onclick = async function () {
      var v = url.value.trim();
      if (!linkSah(v)) { st.innerHTML = '<div class="td-st no">Folder Drive belum diatur Kepala SPPG. Hubungi Kepala SPPG.</div>'; return; }
      try { localStorage.setItem('dapur-folder-' + x.modul, v); } catch (e) {}
      sibuk = go.disabled = tutup.disabled = url.disabled = true;
      go.innerHTML = '<span class="putar"></span>Menyimpan…'; st.innerHTML = '';
      try {
        var H = await kirim(x, v);
        try { await x.catat(H.folder); } catch (e) {}
        st.innerHTML = '<div class="td-st ok"><b>✓ Tersimpan di Google Drive</b><small>' + esc(H.nama) + (H.diarsip ? '<br>' + H.diarsip + ' versi lama diberi label ARSIP' : '') + '</small>' + (/^https:/.test(H.folder || '') ? '<a href="' + esc(H.folder) + '" target="_blank" rel="noopener">Buka folder Drive ↗</a>' : '') + '</div>';
        go.hidden = true; go.style.display = 'none';
      } catch (e) {
        st.innerHTML = '<div class="td-st no"><b>✕ Belum tersimpan</b><small>' + esc((e && e.message) || 'Gagal') + '</small></div>';
        go.disabled = false; url.disabled = false; go.textContent = 'Coba lagi';
      }
      sibuk = tutup.disabled = false;
    };
    var fd = q('#tdFd');
    var tampilFolder = function (o, segar) {
      var fp = folderPusat(x, o);
      if (fp) {
        url.value = fp.link;
        fd.innerHTML = '📁 ' + esc(fp.nama || 'Folder Drive') + ' · diambil otomatis dari Agen Rekap' + (segar ? '' : ' (tersimpan, belum diperbarui)');
      } else if (linkSah(url.value)) {
        fd.innerHTML = 'Belum menerima folder dari Kepala SPPG (periksa internet). Sementara memakai folder terakhir.';
      } else {
        fd.innerHTML = '<b>Folder belum diatur Kepala SPPG.</b> Hubungi Kepala SPPG, lalu buka jendela ini lagi.';
        if (!sibuk) go.disabled = true;
      }
    };
    tampilFolder(pusat(), false);
    ambilPusat(6000).then(function (o) { if (!sibuk && m.open) { tampilFolder(o, !!(o && o.disimpan && Date.now() - o.disimpan < 15000)); if (linkSah(url.value) && siap) go.disabled = false; } });
    m.showModal();
    if (linkSah(url.value)) go.focus();
  }

  window.DapurTarik = function (x) {
    if (!x.items.length) return toast('Isi jumlah barang dulu sebelum menarik data.');
    if (!String(x.sesi.petugas || '').trim()) return toast('Isi nama petugas dulu.');
    buka(x);
  };
  // di HP bilah ekspor ada di dalam menu ☰, jadi ada tombol hijau kedua di sebelah "Unduh"
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-tarik]')) return;
    var b = document.getElementById('tarikData'); if (!b || b.disabled) return;
    toast('Menyiapkan laporan…'); b.click();
  });

  var g = document.createElement('style');
  g.textContent = 'dialog.td-dlg{position:fixed;inset:0;margin:auto!important;width:min(460px,calc(100vw - 20px))!important;max-width:none!important;height:fit-content!important;max-height:92dvh!important;border:0;border-radius:16px!important;padding:0;overflow:auto;background:#fff;color:#1f2937}' +
    '.td-isi{padding:16px;font-size:14px;line-height:1.45}.td-isi h2{margin:0 0 10px!important;font-size:17px!important}' +
    '.td-file{background:#f1ecff;color:#4b3b9a;border-radius:10px;padding:9px 11px;margin-bottom:8px;font-weight:600;overflow-wrap:anywhere}' +
    '.td-lbl{display:block;font-size:13px;font-weight:600;margin:10px 0 4px}.td-kecil{font-size:12.5px;color:#4b5563;margin:5px 0 10px}' +
    '.td-isi #tdUrl{width:100%;box-sizing:border-box;font-size:16px;min-height:44px;border:1px solid #c9c3e6;border-radius:10px;padding:8px 10px}' +
    '.td-isi #tdUrl:focus{outline:0;background:#eff6ff;border-color:#3b82f6;box-shadow:0 0 0 3px #3b82f640}' +
    '.td-isi #tdUrl[readonly]{background:#f3f4f6;color:#4b5563;border-style:dashed;cursor:not-allowed}.td-isi #tdUrl[readonly]:focus{background:#f3f4f6;box-shadow:none}' +
    '.td-kunci{font-weight:500;font-size:12px;color:#6b4e00;background:#fff4d6;border-radius:6px;padding:1px 6px;margin-left:4px;white-space:nowrap}' +
    '.td-st{border-radius:10px;padding:9px 11px;display:flex;flex-direction:column;gap:2px;overflow-wrap:anywhere}.td-st.ok{background:#e2f3ea;color:#1c6b45}.td-st.no{background:#fdecea;color:#a3200f}.td-st small{font-size:12.5px}.td-st a{font-weight:700;color:inherit;padding:4px 0}' +
    '.td-isi #tdCap{display:block;width:100%;height:170px;box-sizing:border-box;font:16px/1.4 system-ui,sans-serif;border:1px solid #c9c3e6;border-radius:10px;padding:9px}.td-isi #tdCap:focus{outline:0;background:#eff6ff;border-color:#3b82f6;box-shadow:0 0 0 3px #3b82f640}.td-isi #tdWA{background:#128c4a!important;border-color:#128c4a!important;color:#fff!important;flex:1}' +
    '.td-aksi{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}.td-aksi .tbl{min-height:44px;justify-content:center}' +
    '@media(min-width:1100px){.td-hp{display:none!important}}.td-hp,.bilah #tarikData{background:#128c4a!important;border-color:#128c4a!important;color:#fff!important}';
  document.head.appendChild(g);
})();
