/* ORDO Meet · Gast-Seite ohne Konto: Code + Name, Wartebereich, dann nur die eine Teamfläche, live.
   Lädt bewusst KEINE ORDO-Daten aus dem Browser; alles kommt vom Host (Testversion: BroadcastChannel, richtige App: Server). */
'use strict';
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ordo-team') : null;
  var gid = 'g' + Math.random().toString(36).slice(2, 10), code = '', snap = null, tm = null;
  var q = new URLSearchParams(location.search); if (q.get('code')) $('#code').value = q.get('code');
  function msg(t) { $('#msg').textContent = t; }
  $('#joinForm').addEventListener('submit', function (e) {
    e.preventDefault(); if (!ch) { msg('Dieser Browser unterstützt die Testverbindung nicht.'); return; }
    code = $('#code').value.trim().toUpperCase(); var name = $('#name').value.trim();
    msg('Verbinde …'); ch.postMessage({ t: 'hello', gid: gid, code: code, name: name });
    clearTimeout(tm); tm = setTimeout(function () { if (!snap) msg('Keine Antwort. Der Host ist gerade nicht online (Testversion: ORDO-Tab des Hosts muss offen sein).'); }, 4000);
  });
  if (ch) ch.onmessage = function (e) {
    var m = e.data || {};
    if (m.t === 'closed' && snap && m.code.replace(/-/g, '') === code.replace(/-/g, '')) { snap = null; $('#area').hidden = true; $('#join').hidden = false; msg('Der Zugang zu dieser Teamfläche wurde beendet.'); return; }
    if (m.gid !== gid) return;
    if (m.t === 'deny') { clearTimeout(tm); msg(m.why); }
    if (m.t === 'wait') { clearTimeout(tm); msg('Du bist im Wartebereich von „' + m.title + '“. Der Host lässt dich gleich rein.'); }
    if (m.t === 'snap') { clearTimeout(tm); snap = m.snap; show(); }
  };
  function show() {
    $('#join').hidden = true; $('#area').hidden = false;
    $('#title').textContent = snap.title; $('#people').textContent = [snap.host + ' (Host)'].concat(snap.members).join(' · ');
    $('#addForm').hidden = $('#growBtn').hidden = !snap.edit;
    var b = $('#board'), wrap = b.parentNode, z = Math.min(1, (wrap.clientWidth - 2) / snap.w);
    b.style.width = snap.w + 'px'; b.style.height = snap.h + 'px'; b.style.transform = 'scale(' + z + ')'; wrap.style.height = snap.h * z + 'px';
    if (b.contains(document.activeElement)) return; // nicht unter dem Tippen neu zeichnen
    b.innerHTML = snap.items.map(function (i) {
      var st = 'left:' + i.x + 'px;top:' + i.y + 'px;width:' + Math.min(i.w, snap.w - i.x) + 'px';
      if (i.type === 'sticky') return '<div class="mt-it mt-sticky c-' + esc(i.color || 'paper') + '" style="' + st + '"><div' + (snap.edit ? ' contenteditable="true"' : '') + ' data-edit="' + i.id + '">' + esc(i.text) + '</div></div>';
      if (i.tasks) return '<div class="mt-it mt-card" style="' + st + '"><b>' + esc(i.text) + '</b>' + i.tasks.map(function (t, k) { return '<label><input type="checkbox" data-ck="' + i.id + '" data-i="' + k + '"' + (t.d ? ' checked' : '') + (snap.edit ? '' : ' disabled') + '> ' + esc(t.t) + '</label>'; }).join('') + '</div>';
      return '<div class="mt-it mt-card" style="' + st + '">' + esc(i.text) + '</div>';
    }).join('') || '<p class="mt-mute mt-empty">Noch leer. Leg die erste Notiz an.</p>';
  }
  window.addEventListener('resize', function () { if (snap) show(); });
  $('#board').addEventListener('focusout', function (e) { var d = e.target.closest('[data-edit]'); if (d) ch.postMessage({ t: 'edit', gid: gid, id: d.dataset.edit, text: d.innerText }); });
  $('#board').addEventListener('change', function (e) { var c = e.target.closest('[data-ck]'); if (c) ch.postMessage({ t: 'check', gid: gid, id: c.dataset.ck, i: +c.dataset.i, d: c.checked }); });
  $('#addForm').addEventListener('submit', function (e) { e.preventDefault(); var t = $('#addIn').value.trim(); if (t) { ch.postMessage({ t: 'add', gid: gid, text: t }); $('#addIn').value = ''; } });
  $('#growBtn').addEventListener('click', function () { ch.postMessage({ t: 'grow', gid: gid }); });
  $('#leave').addEventListener('click', function () { ch.postMessage({ t: 'bye', gid: gid }); snap = null; $('#area').hidden = true; $('#join').hidden = false; msg('Du hast die Teamfläche verlassen.'); });
  window.addEventListener('beforeunload', function () { if (snap && ch) ch.postMessage({ t: 'bye', gid: gid }); });
})();
