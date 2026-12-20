/* ORDO Testversion · Notizen als App und Widget; Notizen an Zweigen erscheinen nur, wenn der Zweig offen ist.
   - Notizen = Objekte vom Typ sticky und text auf dem Whiteboard (eine Quelle, keine Kopie).
   - Hängt eine Notiz (oder ein Widget) an einem Mindmap-Zweig, ist sie unsichtbar, bis man diesen Zweig öffnet
     (darüberfahren oder antippen). Klick daneben schließt den Zweig, die Notiz verschwindet wieder.
     Abschaltbar in Einstellungen: S.settings.attShowAlways. */
'use strict';

/* ---------------- Notizen an Zweigen ---------------- */
/* Alle angehängten Objekte: { id → { node, path } }; path = Index-Pfad der Liste, in der der Verweis steht */
function attachedRefs() {
  var out = {};
  S.items.forEach(function (n) { if (n.type !== 'node') return; (function walk(list, path) { (list || []).forEach(function (k, i) { if (k.ref) out[k.ref] = { node: n.id, path: path.slice() }; if (k.kids) walk(k.kids, path.concat(i)); }); })(n.kids, []); });
  return out;
}
/* Sichtbar, wenn die Mindmap offen ist und ihr offener Pfad bis zur Liste mit dem Verweis reicht */
function attachOpen(ref) { var p = rs[ref.node]; if (p === undefined) return false; for (var i = 0; i < ref.path.length; i++) if (p[i] !== ref.path[i]) return false; return true; }
function applyAttachVisibility() {
  if (!S || (S.settings && S.settings.attShowAlways)) { document.querySelectorAll('.it.att-off').forEach(function (e) { e.classList.remove('att-off'); }); return; }
  var refs = attachedRefs();
  document.querySelectorAll('#items > .it').forEach(function (el) {
    var id = el.getAttribute('data-id'), ref = refs[id]; if (!ref) { el.classList.remove('att-off'); return; }
    var show = attachOpen(ref) || sel.indexOf(id) >= 0 || tool === 'link' || el.contains(document.activeElement);
    if (show && el.classList.contains('att-off')) { el.classList.remove('att-off'); el.classList.add('att-pop'); setTimeout(function () { el.classList.remove('att-pop'); }, 400); }
    else if (!show) el.classList.add('att-off');
  });
}
var renderRadials0notes = renderRadials;
renderRadials = function (instant) { renderRadials0notes(instant); applyAttachVisibility(); };

/* ---------------- Notizen-App ---------------- */
APPNAMES.notizen = 'Notizen';
AV.nf = ''; AV.nfq = ''; AV.note = null;
function allNotes() { return S.items.filter(function (i) { return i.type === 'sticky' || i.type === 'text'; }).sort(function (a, b) { return (b.edited || b.created || 0) - (a.edited || a.created || 0); }); }
function noteWhere(it, refs) {
  var r = (refs || attachedRefs())[it.id], f = frameOf(it), out = [];
  if (r) { var n = byId(r.node), names = [n ? n.title : 'Mindmap'], l = n && n.kids; r.path.forEach(function (i) { if (l && l[i]) { names.push(l[i].label); l = l[i].kids; } }); out.push(['zweig', 'Zweig ' + names.join(' › ')]); }
  if (f) out.push(['bereich', 'Bereich ' + f.title + (f.team ? ' (Team)' : '')]);
  if (!out.length) out.push(['lose', 'auf dem Whiteboard']);
  return out;
}
function notesApp() {
  var refs = attachedRefs(), list = allNotes().filter(function (n) { var w = noteWhere(n, refs).map(function (x) { return x[0]; }); return (!AV.nf || w.indexOf(AV.nf) >= 0) && (!AV.nfq || String(n.text || '').toLowerCase().indexOf(AV.nfq.toLowerCase()) >= 0 || scoreText((n.text || '') + ' ' + noteWhere(n, refs).map(function (x) { return x[1]; }).join(' '), AV.nfq) > 45); });
  var cur = byId(AV.note);
  return '<div class="hub-bar"><input type="search" class="hub-q" data-nfq="1" placeholder="Alle Notizen durchsuchen …" value="' + esc(AV.nfq) + '" aria-label="Notizen durchsuchen">' +
    chipRow('data-nf', AV.nf, [['zweig', 'An Zweigen'], ['bereich', 'In Bereichen'], ['lose', 'Lose']]) + '</div>' +
    '<div class="files2"><ul class="list notes-l">' + (list.length ? list.map(function (n) { return '<li class="li note-it' + (cur === n ? ' is-on' : '') + '" data-nopen2="' + n.id + '" tabindex="0"><i class="sw n-' + esc(n.color || 'paper') + '"></i><span class="nm">' + esc(String(n.text || '').split('\n')[0].slice(0, 80) || 'Leere Notiz') + '</span><span class="sub">' + esc(noteWhere(n, refs).map(function (x) { return x[1]; }).join(' · ')) + '</span></li>'; }).join('') : '<li class="empty">Keine Notizen.</li>') + '</ul>' +
    (cur ? '<article class="m-read"><textarea class="note-ed" data-ned="' + cur.id + '" rows="10" aria-label="Notiz bearbeiten">' + esc(cur.text || '') + '</textarea><p class="fine">' + esc(noteWhere(cur, refs).map(function (x) { return x[1]; }).join(' · ')) + '</p><div class="acts"><button type="button" data-nact2="show">Auf dem Whiteboard zeigen</button><button type="button" data-nact2="attach">An Zweig hängen</button><button type="button" data-nact2="del">Löschen</button></div></article>' : '') + '</div>' +
    '<p class="fine av-note">' + plural(allNotes().length, 'Notiz', 'Notizen') + '. Notizen an Zweigen erscheinen auf dem Whiteboard nur, wenn der Zweig offen ist.</p>';
}
function notesNav() { return '<button type="button" class="mini dark" data-nnew2="1">Neue Notiz</button>'; }
var renderApp0notes = renderApp;
renderApp = function (name, host) {
  if (name !== 'notizen') return renderApp0notes(name, host);
  host = host || appEl; var inSplit = host !== appEl;
  host.innerHTML = (inSplit ? '' : appHead(name, notesNav())) + '<div class="av-b av-notizen">' + notesApp() + '</div>'; host._app = name;
};
GALLERY.splice(GALLERY.length - 1, 0, ['app:notizen', 'Notizen']);
if (!COLON.some(function (x) { return x[0] === 'notizen'; })) COLON.push(['notizen', ['notiz', 'notes', 'zettel'], 'Notizen öffnen', function () { openApp('notizen'); }]);
var appWidgetHTML0notes = appWidgetHTML;
appWidgetHTML = function (it) {
  var h = appWidgetHTML0notes(it); if ((it.opt || {}).app !== 'notizen') return h;
  var ns = allNotes().slice(0, 3);
  return h.replace(/<p class="app-l">[\s\S]*?<\/p>/, '<p class="app-l">' + plural(allNotes().length, 'Notiz', 'Notizen') + '</p>' + ns.map(function (n) { return '<p class="app-n">' + esc(String(n.text || '').split('\n')[0].slice(0, 50)) + '</p>'; }).join(''));
};
function notesClick(e) {
  var t = e.target, b;
  if ((b = t.closest('[data-nf]'))) { AV.nf = b.getAttribute('data-nf'); rerenderApps(); return; }
  if ((b = t.closest('[data-nopen2]'))) { AV.note = b.getAttribute('data-nopen2'); rerenderApps(); var ta = document.querySelector('[data-ned]'); if (ta) ta.focus(); return; }
  if ((b = t.closest('[data-nnew2]'))) { var n = placeNew({ id: uid(), type: 'sticky', color: 'sand', text: '', created: Date.now() }, null, true); AV.note = n.id; AV.nf = ''; rerenderApps(); var ta2 = document.querySelector('[data-ned]'); if (ta2) ta2.focus(); return; }
  if ((b = t.closest('[data-nact2]'))) {
    var it = byId(AV.note); if (!it) return; var a = b.getAttribute('data-nact2');
    if (a === 'show') { closeApp(); var r = attachedRefs()[it.id]; if (r) activate(r.node, r.path.join('.')); flyToItem(it); setSel([it.id]); }
    if (a === 'attach') { closeApp(); flyToItem(it); setTool('link'); linkFirst = { id: it.id, key: null }; hint('Mit der Maus über eine Mindmap fahren und den Zweig anklicken'); }
    if (a === 'del') { delItems([it.id]); AV.note = null; rerenderApps(); }
  }
}
function notesInput(e) { var t = e.target; if (t.matches('[data-ned]')) { var it = byId(t.getAttribute('data-ned')); if (it) { it.text = t.value; it.edited = Date.now(); renderOne(it); save(); clearTimeout(notesInput.tm); notesInput.tm = setTimeout(function () { var l = document.querySelector('.note-it.is-on .nm'); if (l) l.textContent = t.value.split('\n')[0].slice(0, 80) || 'Leere Notiz'; }, 200); } }
  if (t.matches('[data-nfq]')) { AV.nfq = t.value; clearTimeout(notesInput.qt); notesInput.qt = setTimeout(function () { rerenderApps(); var q = document.querySelector('[data-nfq]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); } }
[appEl, pane2].forEach(function (h) { h.addEventListener('click', notesClick); h.addEventListener('input', notesInput); });
setTimeout(applyAttachVisibility, 0);
