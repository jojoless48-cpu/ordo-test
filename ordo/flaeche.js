/* ORDO Testversion · Fläche: Werkzeuge über „:“, Markieren, Startscreen, Geräte-Screens,
   Splitscreen, Fenstergrößen, Mindmap-Listen.
   Übertragbar: jede Funktion ist für sich beschrieben in ordo-src/UEBERTRAGUNG.md. */
'use strict';

function UI() { if (!S.ui) S.ui = {}; return S.ui; }
function DEV() { if (!S.devices) S.devices = {}; return S.devices; }

/* ================= Werkzeuge ohne Seitenleiste ================= */
var TOOLNAMES = { pen: 'Malen', erase: 'Radieren', frame: 'Bereich aufziehen', link: 'Verknüpfen', mark: 'Markieren' };
var toolPill = document.createElement('div'); toolPill.className = 'tool-pill'; toolPill.id = 'toolPill'; toolPill.hidden = true;
toolPill.innerHTML = '<span class="tp-n" id="tpName"></span><span class="tp-x" id="tpExtra"></span><button type="button" class="tp-done" id="tpDone">Fertig</button>';
$('#app').appendChild(toolPill);
(function () { var pp = $('#penPop'); if (pp) { $('#tpExtra').appendChild(pp); } })();
var setTool0 = setTool;
setTool = function (t) {
  setTool0(t);
  var on = t && t !== 'select';
  toolPill.hidden = !on;
  if (on) { $('#tpName').textContent = TOOLNAMES[t] || t; var pp = $('#penPop'); if (pp) pp.hidden = t !== 'pen'; }
  if (t !== 'mark') hideMarkBar();
};
$('#tpDone').addEventListener('click', function () { setTool('select'); });

/* ================= „:“-Befehle ================= */
var COLON = [
  ['malen', ['stift', 'zeichnen', 'pen'], 'Mit dem Stift zeichnen', function () { setTool('pen'); }],
  ['radieren', ['radierer', 'löschen-stift'], 'Striche wegradieren', function () { setTool('erase'); }],
  ['verknüpfen', ['link', 'verbinden'], 'Zwei Objekte verbinden', function () { setTool('link'); }],
  ['markieren', ['auswahl', 'auswählen', 'ausschnitt'], 'Einen Bereich der Fläche markieren', function () { setTool('mark'); }],
  ['bereich', ['rahmen', 'frame'], 'Bereich aufziehen', function () { setTool('frame'); }],
  ['fertig', ['aus', 'stopp', 'normal'], 'Werkzeug beenden', function () { setTool('select'); }],
  ['notiz', ['zettel'], 'Neue Notiz', function () { ai('notiz: '); }],
  ['überschrift', ['text', 'titel'], 'Neue Überschrift', function () { placeNew({ id: uid(), type: 'text', text: 'Überschrift' }); }],
  ['mindmap', ['map'], 'Neue Mindmap', function () { ai('erstelle eine mindmap'); }],
  ['widget', ['widgets', 'galerie'], 'Widget hinzufügen', function () { openWidgetGallery(); }],
  ['datei', ['foto', 'upload', 'bild'], 'Foto oder Datei hochladen', function () { $('#fileIn').click(); }],
  ['kalender', ['termine', 'calendar'], 'Kalender öffnen', function () { openApp('kalender'); }],
  ['mail', ['mails', 'email', 'e-mail', 'post'], 'Mail öffnen', function () { openApp('mail'); }],
  ['aufgaben', ['todo', 'todos'], 'Aufgaben öffnen', function () { openApp('aufgaben'); }],
  ['kontakte', ['adressbuch'], 'Kontakte öffnen', function () { openPanel('contacts'); }],
  ['meldungen', ['inbox'], 'Meldungen', function () { openPanel('inbox'); }],
  ['archiv', ['firmenarchiv'], 'Firmenarchiv', function () { openPanel('archive'); }],
  ['karte', ['visitenkarte', 'qr', 'profil'], 'Meine Karte', function () { openPanel('card'); }],
  ['call', ['anruf', 'meeting'], 'Call starten', function () { openCall(); }],
  ['messe', ['messe-modus'], 'Messe-Modus', function () { openMesse(); }],
  ['split', ['splitscreen', 'teilen-bildschirm', 'zwei'], 'Zwei Stellen gleichzeitig', function (arg) { splitCmd(arg); }],
  ['start', ['startscreen', 'home', 'mitte'], 'Startscreen zeigen', function () { showStart(); }],
  ['handy', ['phone', 'mobil'], 'Handy-Screen zeigen', function () { showDevice('phone'); }],
  ['tablet', ['ipad'], 'Tablet-Screen zeigen', function () { showDevice('tablet'); }],
  ['alles', ['übersicht'], 'Alles zeigen', function () { fitAll(); }],
  ['zurück', ['back'], 'Vorige Ansicht', function () { goBack(); }],
  ['präsentieren', ['präsentation'], 'Bereiche präsentieren', function (arg) { ai('präsentiere ' + (arg || '')); }],
  ['vorlagen', ['template'], 'Vorlagen', function () { openPanel('templates'); }],
  ['integrationen', ['apps'], 'Integrationen', function () { openPanel('integrations'); }],
  ['sicherheit', ['protokoll', 'schleuse'], 'Sicherheit und Protokoll', function () { openPanel('security'); }],
  ['einstellungen', ['optionen'], 'Einstellungen', function () { openPanel('settings'); }],
  ['dunkel', ['nacht'], 'Dunkler Modus', function () { ai('dunkel'); }],
  ['hell', ['tag'], 'Heller Modus', function () { ai('hell'); }],
  ['rückgängig', ['undo'], 'Rückgängig', function () { undo(); }],
  ['suche', ['finde', 'such'], 'Suchen: „:suche Brandt“', function (arg) { if (arg) ai('suche ' + arg); else cmdInput(':suche '); }],
  ['einrichtung', ['setup', 'workspace'], 'Arbeitsplatz mit ORDO einrichten', function () { startSetup(); }],
  ['tour', ['einführung', 'tutorial'], 'Kurze Einführung', function () { startTour(); }],
  ['hilfe', ['befehle', '?'], 'Alles, was ORDO kann', function () { openPanel('help'); }]
];
function colonFind(w) {
  w = String(w || '').toLowerCase();
  var hit = COLON.find(function (c) { return c[0] === w || c[1].indexOf(w) >= 0; });
  if (hit) return hit;
  if (w.length >= 2) { hit = COLON.find(function (c) { return c[0].indexOf(w) === 0; }) || COLON.find(function (c) { return c[1].some(function (a) { return a.indexOf(w) === 0; }); }); if (hit) return hit; }
  var best = null, bd = 9; COLON.forEach(function (c) { [c[0]].concat(c[1]).forEach(function (n) { var d = lev(w, n); if (d < bd) { bd = d; best = c; } }); });
  return bd <= (w.length > 5 ? 2 : 1) ? best : null;
}
function colonRun(raw) {
  var m = String(raw).trim().match(/^:\s*(\S*)\s*(.*)$/), c = colonFind(m[1]);
  if (!m[1]) { cmdInput(':'); return; }
  if (!c) { toast('„:' + m[1] + '“ kenne ich nicht. Tipp: „:“ zeigt alle Befehle.'); cmdInput(':'); return; }
  c[3](m[2].trim());
}
function colonSugg(q) {
  var w = q.slice(1).split(' ')[0];
  return COLON.filter(function (c) { return !w || c[0].indexOf(w) === 0 || c[1].some(function (a) { return a.indexOf(w) === 0; }); }).slice(0, 8)
    .map(function (c) { return { l: ':' + c[0], sub: c[2], run: function () { c[3](q.split(' ').slice(1).join(' ')); } }; });
}

/* ================= Markieren: Ausschnitt wählen und damit arbeiten ================= */
var markDrag = null, markRect = null;
var markBar = document.createElement('div'); markBar.className = 'mark-bar'; markBar.id = 'markBar'; markBar.hidden = true; $('#app').appendChild(markBar);
function hideMarkBar() { markBar.hidden = true; $('#marquee').hidden = true; markRect = null; }
board.addEventListener('pointerdown', function (e) {
  if (tool !== 'mark' || (e.button > 0 && e.pointerType === 'mouse')) return;
  e.stopImmediatePropagation(); e.preventDefault();
  hideMarkBar(); markDrag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY }; board.setPointerCapture(e.pointerId);
}, true);
board.addEventListener('pointermove', function (e) {
  if (!markDrag) return; e.stopImmediatePropagation();
  markDrag.x1 = e.clientX; markDrag.y1 = e.clientY;
  var mq = $('#marquee'), r = board.getBoundingClientRect(); mq.hidden = false; mq.className = 'marquee is-mark';
  mq.style.left = (Math.min(markDrag.x0, e.clientX) - r.left) + 'px'; mq.style.top = (Math.min(markDrag.y0, e.clientY) - r.top) + 'px';
  mq.style.width = Math.abs(e.clientX - markDrag.x0) + 'px'; mq.style.height = Math.abs(e.clientY - markDrag.y0) + 'px';
}, true);
function markUp(e) {
  if (!markDrag) return; e.stopImmediatePropagation();
  var d = markDrag; markDrag = null;
  if (Math.abs(d.x1 - d.x0) < 12 || Math.abs(d.y1 - d.y0) < 12) { hideMarkBar(); return; }
  var a = screenToWorld(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1)), b = screenToWorld(Math.max(d.x0, d.x1), Math.max(d.y0, d.y1));
  markRect = { x: Math.round(a.x), y: Math.round(a.y), w: Math.round(b.x - a.x), h: Math.round(b.y - a.y) };
  var ids = itemsIn(markRect); setSel(ids);
  showMarkBar(Math.max(d.x0, d.x1), Math.max(d.y0, d.y1), ids.length);
}
board.addEventListener('pointerup', markUp, true); board.addEventListener('pointercancel', markUp, true);
function itemsIn(R) {
  // Ausgewählt ist, was zum größten Teil (mindestens 60 %) im Ausschnitt liegt
  return S.items.filter(function (it) {
    var bx = boxOf(it); if (!bx || isHidden(it) || (it.type === 'frame' && !it.collapsed)) return false;
    var ix = Math.max(0, Math.min(bx.x + bx.w, R.x + R.w) - Math.max(bx.x, R.x)), iy = Math.max(0, Math.min(bx.y + bx.h, R.y + R.h) - Math.max(bx.y, R.y));
    return ix * iy >= 0.6 * bx.w * bx.h;
  }).map(function (it) { return it.id; });
}
function showMarkBar(sx, sy, n) {
  var acts = [['frame', 'Bereich daraus'], ['start', 'Als Startscreen'], ['phone', 'Als Handy-Screen'], ['split', 'Im Splitscreen'], ['zoom', 'Hinzoomen']];
  if (n) acts.push(['map', 'Mindmap daraus'], ['share', 'Teilen …'], ['del', 'Löschen']);
  markBar.innerHTML = '<span class="mb-n">' + (n ? plural(n, 'Objekt', 'Objekte') : 'Leerer Ausschnitt') + '</span>' + acts.map(function (a) { return '<button type="button" data-mk="' + a[0] + '"' + (a[0] === 'del' ? ' class="danger"' : '') + '>' + a[1] + '</button>'; }).join('') + '<button type="button" data-mk="x" aria-label="Schließen">×</button>';
  markBar.hidden = false;
  var w = markBar.offsetWidth, h = markBar.offsetHeight;
  markBar.style.left = clamp(sx - w, 10, innerWidth - w - 10) + 'px'; markBar.style.top = clamp(sy + 10, 70, innerHeight - h - 12) + 'px';
}
markBar.addEventListener('click', function (e) {
  var b = e.target.closest('[data-mk]'); if (!b || !markRect) return;
  var a = b.getAttribute('data-mk'), R = markRect, ids = sel.slice();
  if (a === 'x') { hideMarkBar(); setSel([]); return; }
  hideMarkBar(); setTool('select');
  if (a === 'frame') { askText('Name für den Bereich', '', 'z. B. Projekt, Messe').then(function (t) { if (!t) return; var f = { id: uid(), type: 'frame', x: R.x, y: R.y + 36, w: Math.max(220, R.w), h: Math.max(140, R.h - 36), title: t.slice(0, 60), collapsed: false, pinned: true, grid: 'none', vis: 'Nur ich', created: Date.now() }; ids.forEach(function (id) { var it = byId(id); if (it && it.type !== 'frame') it.parent = f.id; }); S.items.push(f); render(); settle(f); save(); toast('Bereich „' + f.title + '“ angelegt.', { act: undo }); }); }
  else if (a === 'start') { S.home = R; save(); toast('Das ist jetzt dein Startscreen. „:start“ zeigt ihn.', { label: 'Zeigen', act: showStart }); }
  else if (a === 'phone') { DEV().phoneRect = R; delete DEV().phone; save(); toast('Dieser Ausschnitt erscheint, wenn du ORDO am Handy öffnest.', { act: undo }); }
  else if (a === 'split') { openSplit({ kind: 'board', view: rectView(R, true) }); }
  else if (a === 'zoom') flyRect(R);
  else if (a === 'map') { var nd = placeNew({ id: uid(), type: 'node', title: 'Auswahl', kids: ids.map(byId).filter(Boolean).slice(0, 8).map(function (it) { return { label: headingOf(it), go: 'item:' + it.id, ref: it.id }; }), created: Date.now() }); rs[nd.id] = []; renderRadials(); toast('Mindmap aus ' + plural(ids.length, 'Objekt', 'Objekten') + '. Benenne sie mit Doppelklick.', { act: undo }); }
  else if (a === 'share') { openGate({ title: 'Ausschnitt teilen', what: 'Ausschnitt mit ' + plural(ids.length, 'Objekt', 'Objekten') + ': ' + ids.map(byId).filter(Boolean).slice(0, 4).map(headingOf).join(', '), dests: ['E-Mail', 'Teams', 'Slack', 'LinkedIn'], who: 'die Empfänger auf der gewählten Plattform', notIn: 'Nur diese Objekte. Keine Kontaktdaten, nichts außerhalb des Ausschnitts.' }); }
  else if (a === 'del') { confirmDlg(plural(ids.length, 'Objekt', 'Objekte') + ' löschen?', 'Rückgängig geht danach mit „rückgängig“.', 'Löschen').then(function (ok) { if (ok) delItems(ids); }); }
});
function flyRect(R, pad) { var r = board.getBoundingClientRect(); pad = pad == null ? (mobile() ? 16 : 80) : pad; var z = clamp(Math.min((r.width - pad) / R.w, (r.height - 110 - pad) / R.h), 0.15, 2.5); flyTo(R.x + R.w / 2, R.y + R.h / 2 - 16 / z, z); }

/* ================= Startscreen und Geräte-Screens ================= */
function deviceFrame(kind) { var id = DEV()[kind]; var f = id ? byId(id) : null; if (id && !f) { delete DEV()[kind]; } return f; }
function homeHook() {
  if (mobile()) {
    var pf = deviceFrame('phone');
    if (pf) { var r = board.getBoundingClientRect(), z = clamp((r.width - 12) / pf.w, 0.3, 1.6); flyTo(pf.x + pf.w / 2, pf.y - 36 + (r.height / 2 - 70) / z, z); return true; }
    if (DEV().phoneRect) { flyRect(DEV().phoneRect, 8); return true; }
  }
  if (S.home) { flyRect(S.home); return true; }
  return false;
}
function showStart() {
  goHome();
  var R = mobile() && deviceFrame('phone') ? null : S.home;
  setTimeout(function () {
    var m = $('#homeMark'); if (!m) { m = document.createElement('div'); m.id = 'homeMark'; m.className = 'home-mark'; board.appendChild(m); }
    if (R) { var a = worldToScreen(R.x, R.y), b = worldToScreen(R.x + R.w, R.y + R.h), br = board.getBoundingClientRect(); m.style.left = (a.x - br.left) + 'px'; m.style.top = (a.y - br.top) + 'px'; m.style.width = (b.x - a.x) + 'px'; m.style.height = (b.y - a.y) + 'px'; m.textContent = 'Startscreen'; m.classList.remove('full'); }
    else { m.style.cssText = ''; m.classList.add('full'); m.textContent = mobile() && deviceFrame('phone') ? 'Handy-Startscreen' : 'Startscreen (Standard)'; }
    m.hidden = false; m.classList.remove('show'); void m.offsetWidth; m.classList.add('show');
    clearTimeout(m._t); m._t = setTimeout(function () { m.hidden = true; }, 2600);
  }, 560);
  toast(S.home ? 'Dein Startscreen. Ändern: „:markieren“ und „Als Startscreen“.' : 'Noch kein eigener Startscreen. Markiere einen Ausschnitt mit „:markieren“ und wähle „Als Startscreen“.');
}
function worldToScreen(x, y) { var r = board.getBoundingClientRect(); return { x: r.left + S.view.x + x * S.view.z, y: r.top + S.view.y + y * S.view.z }; }
var DEVICES = { phone: { name: 'Handy', w: 390, h: 760 }, tablet: { name: 'Tablet', w: 820, h: 600 } };
function freeSpot(w, h) {
  var bs = S.items.map(boxOf).filter(Boolean), x1 = Math.max.apply(0, bs.map(function (b) { return b.x + b.w; }).concat([0])), y0 = Math.min.apply(0, bs.map(function (b) { return b.y; }).concat([0]));
  return { x: Math.round(x1 + 160), y: Math.round(y0 + 40) };
}
function makeDeviceScreen(kind, quiet) {
  var d = DEVICES[kind], ex = deviceFrame(kind); if (ex) { if (!quiet) flyToItem(ex); return ex; }
  var p = freeSpot(d.w, d.h), f = { id: uid(), type: 'frame', device: kind, x: p.x, y: p.y, w: d.w, h: d.h, title: d.name, collapsed: false, pinned: true, grid: 'none', vis: 'Nur ich', created: Date.now() };
  S.items.push(f);
  var kids = [{ type: 'today', x: f.x + 24, y: f.y + 24, w: d.w - 48 }, { type: 'tasks', tasks: [], title: 'Unterwegs', x: f.x + 24, y: f.y + 250, w: d.w - 48 }];
  if (kind === 'tablet') kids = [{ type: 'today', x: f.x + 24, y: f.y + 24, w: 360 }, { type: 'mail', x: f.x + 420, y: f.y + 24, w: 360 }];
  kids.forEach(function (k) { k.id = uid(); k.parent = f.id; k.vis = 'Nur ich'; k.created = Date.now(); S.items.push(k); });
  DEV()[kind] = f.id; render(); settle(f); save();
  if (!quiet) { flyToItem(f); toast(d.name + '-Screen angelegt. Was hier liegt, siehst du, wenn du ORDO auf dem ' + d.name + ' öffnest.', { act: undo, ms: 8000 }); }
  return f;
}
function showDevice(kind) {
  var f = deviceFrame(kind);
  if (!f) { askChoice(DEVICES[kind].name + '-Screen anlegen?', 'Ein eigener Ausschnitt der Fläche, der beim Öffnen auf dem ' + DEVICES[kind].name + ' erscheint.', [{ label: 'Anlegen', run: function () { makeDeviceScreen(kind); } }]); return; }
  flyToItem(f); toast('Dein ' + DEVICES[kind].name + '-Screen. Zieh Widgets hinein, die du dort sehen willst.');
}
document.addEventListener('DOMContentLoaded', function () { if (mobile() && (deviceFrame('phone') || DEV().phoneRect) && !S.startOverride) goHome(); });

/* ================= Splitscreen ================= */
var SP = null;
var pane2 = document.createElement('section'); pane2.className = 'pane2'; pane2.id = 'pane2'; pane2.hidden = true; pane2.setAttribute('aria-label', 'Zweite Ansicht');
pane2.innerHTML = '<div class="p2-in" id="p2In"></div><div class="p2-bar"><span id="p2Label"></span><button type="button" id="p2Swap" title="Ansichten tauschen">⇄</button><button type="button" id="p2Close" aria-label="Splitscreen schließen">×</button></div>';
var splitDiv = document.createElement('div'); splitDiv.className = 'split-div'; splitDiv.id = 'splitDiv'; splitDiv.hidden = true; splitDiv.innerHTML = '<i></i>';
$('#app').appendChild(pane2); $('#app').appendChild(splitDiv);
function splitCmd(arg) {
  arg = String(arg || '').toLowerCase();
  if (SP && !arg) { closeSplit(); return; }
  if (/kalender|termine/.test(arg)) { openSplit({ kind: 'app', app: 'kalender' }); return; }
  if (/mail/.test(arg)) { openSplit({ kind: 'app', app: 'mail' }); return; }
  if (/aufgab/.test(arg)) { openSplit({ kind: 'app', app: 'aufgaben' }); return; }
  if (/linkedin/.test(arg)) { openSplit({ kind: 'app', app: 'linkedin' }); return; }
  if (arg) { var it = itemByName(arg); if (it) { var b = boxOf(it) || { x: it.x, y: it.y, w: 300, h: 200 }; openSplit({ kind: 'board', view: rectView({ x: b.x - 40, y: b.y - 60, w: b.w + 80, h: b.h + 120 }, true) }); return; } }
  openSplit({ kind: 'board' });
}
function paneRect(second) {
  var mob = mobile(), f = SP ? SP.f : 0.5, W = innerWidth, H = innerHeight;
  var boardFirst = SP ? SP.boardFirst : true, first = second ? !boardFirst : boardFirst;
  return mob ? { x: 0, y: first ? 0 : H * f, w: W, h: first ? H * f : H * (1 - f) } : { x: first ? 0 : W * f, y: 0, w: first ? W * f : W * (1 - f), h: H };
}
function rectView(R, forPane2) {
  var pr = SP ? paneRect(!!forPane2) : { w: mobile() ? innerWidth : innerWidth / 2, h: mobile() ? innerHeight / 2 : innerHeight };
  var z = clamp(Math.min((pr.w - 40) / R.w, (pr.h - 120) / R.h), 0.15, 2);
  return { z: z, x: pr.w / 2 - (R.x + R.w / 2) * z, y: pr.h / 2 - (R.y + R.h / 2) * z + 20 };
}
function openSplit(o) {
  closePanel(); closeItemMenu();
  var wasOpen = !!SP;
  SP = { kind: o.kind, app: o.app, f: SP ? SP.f : (UI().split || 0.5), boardFirst: SP ? SP.boardFirst : true, view: o.view || (SP && SP.view) || { x: S.view.x - 200, y: S.view.y + 40, z: S.view.z } };
  document.body.classList.add('split'); pane2.hidden = false; splitDiv.hidden = false;
  layoutSplit();
  if (o.kind === 'board' && !o.view && !wasOpen) { var pr = paneRect(true); SP.view = { x: pr.w / 2 - (viewCenter().x + 600) * S.view.z, y: S.view.y, z: S.view.z }; }
  fillPane2();
  toast(o.kind === 'app' ? 'Splitscreen: ' + (APPNAMES[o.app] || o.app) + ' und Whiteboard nebeneinander.' : 'Splitscreen: zwei Stellen der Fläche. Tippen in die andere Hälfte wechselt dorthin.', { ms: 3500 });
}
function closeSplit() {
  if (!SP) return; SP = null;
  document.body.classList.remove('split'); pane2.hidden = true; splitDiv.hidden = true; $('#p2In').innerHTML = '';
  board.style.cssText = ''; applyView();
}
function layoutSplit() {
  if (!SP) return;
  var a = paneRect(false), b = paneRect(true);
  board.style.left = a.x + 'px'; board.style.top = a.y + 'px'; board.style.width = a.w + 'px'; board.style.height = a.h + 'px'; board.style.right = 'auto'; board.style.bottom = 'auto';
  pane2.style.left = b.x + 'px'; pane2.style.top = b.y + 'px'; pane2.style.width = b.w + 'px'; pane2.style.height = b.h + 'px';
  var mob = mobile(), boundary = mob ? (SP.boardFirst ? a.y + a.h : b.y + b.h) : (SP.boardFirst ? a.x + a.w : b.x + b.w);
  splitDiv.className = 'split-div' + (mob ? ' h' : ''); if (mob) { splitDiv.style.top = (boundary - 7) + 'px'; splitDiv.style.left = '0'; } else { splitDiv.style.left = (boundary - 7) + 'px'; splitDiv.style.top = '0'; }
  applyView();
}
var mirrorT = null, mirrorObs = new MutationObserver(function () { if (!SP || SP.kind !== 'board') return; clearTimeout(mirrorT); mirrorT = setTimeout(drawMirror, 120); });
mirrorObs.observe($('#world'), { childList: true, subtree: true, attributes: true, characterData: true });
function fillPane2() {
  var host = $('#p2In');
  if (SP.kind === 'board') { host.className = 'p2-in p2-board'; host.innerHTML = '<div class="mworld" id="mworld"></div>'; $('#p2Label').textContent = 'Whiteboard · andere Stelle'; drawMirror(); }
  else { host.className = 'p2-in p2-app'; $('#p2Label').textContent = APPNAMES[SP.app] || SP.app; renderApp(SP.app, host); }
}
function drawMirror() {
  var mw = $('#mworld'); if (!mw || !SP) return;
  mw.innerHTML = $('#world').innerHTML.replace(/ id="[^"]*"/g, '').replace(/data-id=/g, 'data-mid=');
  applyMirror();
}
function applyMirror() {
  var mw = $('#mworld'); if (!mw || !SP) return; var v = SP.view;
  mw.style.transform = 'translate(' + v.x + 'px,' + v.y + 'px) scale(' + v.z + ')';
  var host = $('#p2In'), size = (S.settings.gridSize || 24) * v.z; while (size < 12) size *= 2;
  host.style.backgroundImage = board.style.backgroundImage; host.style.backgroundSize = size + 'px ' + size + 'px'; host.style.backgroundPosition = v.x + 'px ' + v.y + 'px';
}
function swapSplit() {
  if (!SP || SP.kind !== 'board') return;
  var v = { x: S.view.x, y: S.view.y, z: S.view.z };
  SP.boardFirst = !SP.boardFirst; S.view.x = SP.view.x; S.view.y = SP.view.y; S.view.z = SP.view.z; SP.view = v;
  layoutSplit(); drawMirror(); save(true);
}
(function () {
  var pd = null;
  pane2.addEventListener('pointerdown', function (e) { if (!SP || SP.kind !== 'board' || e.target.closest('.p2-bar')) return; pd = { x: e.clientX, y: e.clientY, vx: SP.view.x, vy: SP.view.y, moved: false }; pane2.setPointerCapture(e.pointerId); });
  pane2.addEventListener('pointermove', function (e) { if (!pd) return; var dx = e.clientX - pd.x, dy = e.clientY - pd.y; if (Math.abs(dx) + Math.abs(dy) > 4) pd.moved = true; if (pd.moved) { SP.view.x = pd.vx + dx; SP.view.y = pd.vy + dy; applyMirror(); } });
  pane2.addEventListener('pointerup', function () { if (!pd) return; var m = pd.moved; pd = null; if (!m) swapSplit(); });
  pane2.addEventListener('wheel', function (e) { if (!SP || SP.kind !== 'board') return; e.preventDefault(); var r = pane2.getBoundingClientRect(), f = Math.exp(-e.deltaY * 0.0015), v = SP.view, nz = clamp(v.z * f, 0.15, 3), px = (e.clientX - r.left - v.x) / v.z, py = (e.clientY - r.top - v.y) / v.z; v.x = e.clientX - r.left - px * nz; v.y = e.clientY - r.top - py * nz; v.z = nz; applyMirror(); }, { passive: false });
})();
$('#p2Close').addEventListener('click', closeSplit);
$('#p2Swap').addEventListener('click', function () { if (SP.kind === 'board') swapSplit(); else { SP.boardFirst = !SP.boardFirst; layoutSplit(); } });
window.addEventListener('resize', function () { if (SP) layoutSplit(); });

/* ================= Jedes Fenster lässt sich größer und kleiner ziehen ================= */
function addGrip(el, mode, apply, done) {
  var g = document.createElement('span'); g.className = 'grip g-' + mode; g.setAttribute('aria-hidden', 'true'); el.appendChild(g);
  g.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId);
    var r = el.getBoundingClientRect(), s = { x: e.clientX, y: e.clientY, w: r.width, h: r.height };
    document.body.classList.add('resizing');
    function mv(ev) { apply(s, ev.clientX - s.x, ev.clientY - s.y); }
    function up() { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); document.body.classList.remove('resizing'); if (done) done(); save(true); }
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
  });
  return g;
}
(function () {
  var pnl = $('#panel');
  addGrip(pnl, 'l', function (s, dx) { if (mobile()) return; var w = clamp(s.w - dx, 300, innerWidth - 20); pnl.style.width = w + 'px'; UI().pw = w; document.documentElement.style.setProperty('--pw', w + 'px'); pnl.classList.remove('max'); });
  addGrip(pnl, 't', function (s, dx, dy) { if (!mobile()) return; var h = clamp(s.h - dy, 220, innerHeight - 20); pnl.style.height = h + 'px'; UI().ph = h; });
  var mx = document.createElement('button'); mx.type = 'button'; mx.className = 'ico-btn p-max'; mx.id = 'panelMax'; mx.setAttribute('aria-label', 'Groß öffnen'); mx.title = 'Groß öffnen'; mx.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';
  $('#panelClose').parentNode.insertBefore(mx, $('#panelClose'));
  mx.addEventListener('click', function () { pnl.classList.toggle('max'); pnl.style.width = pnl.classList.contains('max') ? '' : (UI().pw ? UI().pw + 'px' : ''); });
  document.addEventListener('DOMContentLoaded', function () { if (UI().pw && !mobile()) { pnl.style.width = UI().pw + 'px'; document.documentElement.style.setProperty('--pw', UI().pw + 'px'); } if (UI().ph && mobile()) pnl.style.height = UI().ph + 'px'; });
  $$('.modal').forEach(function (m) { addGrip(m, 'br', function (s, dx, dy) { m.style.width = clamp(s.w + dx * 2, 280, innerWidth - 24) + 'px'; m.style.maxWidth = 'none'; m.style.height = clamp(s.h + dy, 160, innerHeight - 24) + 'px'; m.style.maxHeight = 'none'; }); });
  addGrip(splitDiv, 'div', function (s, dx, dy) {
    if (!SP) return; var mob = mobile(), pos = mob ? (s.y + dy) / innerHeight : (s.x + dx) / innerWidth;
    pos = clamp(pos, 0.2, 0.8); SP.f = SP.boardFirst ? pos : 1 - pos; UI().split = SP.f; layoutSplit(); if (SP.kind === 'board') applyMirror();
  });
  splitDiv.querySelector('.grip').addEventListener('pointerdown', function (e) { var r = splitDiv.getBoundingClientRect(); this._s = { x: r.left + 7, y: r.top + 7 }; }, true);
})();
/* Größe von Fenstern, die erst später entstehen (Call-Seitenleiste, App-Ansicht, Einrichtung) */
function gripLater(sel, mode, key, minW) {
  var el = $(sel); if (!el || el._grip) return; el._grip = 1;
  if (UI()[key]) el.style.width = UI()[key] + 'px';
  addGrip(el, mode, function (s, dx) { var w = clamp(mode === 'l' ? s.w - dx : s.w + dx, minW || 260, innerWidth - 24); el.style.width = w + 'px'; UI()[key] = w; });
}
new MutationObserver(function () { gripLater('#callSide', 'l', 'callw', 280); gripLater('#coach', 'l', 'coachw', 280); }).observe($('#app'), { childList: true, subtree: true });

/* ================= Mindmap: Ebene 1 im Uhrzeigersinn, darunter Listen schräg daneben ================= */
function radialLayout(tree, path, fs) {
  var out = [], base = 112 * clamp((fs || 16) / 16, 0.8, 2), n = tree.length, R = Math.max(base, n * 25), ai0 = path[0];
  var hasActive = ai0 !== undefined && tree[ai0] && tree[ai0].kids && tree[ai0].kids.length;
  tree.forEach(function (k, i) {
    var a = -135 + i * 360 / n, r = a * Math.PI / 180, x = R * Math.cos(r) * 1.15, y = R * Math.sin(r) * 0.8;
    out.push({ cnt: k.kids ? k.kids.length : 0, key: String(i), label: k.label, x: x, y: y, px: 0, py: 0, a: a, R: R, depth: 0, pkey: '', gone: hasActive && i !== ai0, act: hasActive && i === ai0, more: !!(k.kids && k.kids.length), ref: !!k.ref, ord: i });
    if (hasActive && i === ai0) (function list(kids, depth, pkey, side) {
      var ai = path[depth];
      kids.forEach(function (c, j) {
        var key = pkey + '.' + j, act = ai === j && c.kids && c.kids.length;
        out.push({ cnt: c.kids ? c.kids.length : 0, key: key, label: c.label, x: 0, y: 0, px: 0, py: 0, a: a, R: R, depth: depth, pkey: pkey, li: j, side: side, gone: false, act: !!act, more: !!(c.kids && c.kids.length), ref: !!c.ref, ord: j });
        if (act) list(c.kids, depth + 1, key, side);
      });
    })(k.kids, 1, String(i), x >= 0 ? 1 : -1);
  });
  return out;
}
function fitRadial(it, el, host, svg, list) {
  var anchor = it.type === 'frame' ? el.querySelector('.frame-t') : el.querySelector('.node-t');
  var aw = anchor ? anchor.offsetWidth : 120, ah = anchor ? anchor.offsetHeight : 28;
  var ox = it.x + (it.type === 'frame' ? (el.querySelector('.frame-h').offsetWidth / 2) : aw / 2), oy = it.y + (it.type === 'frame' ? el.querySelector('.frame-h').offsetHeight / 2 : ah / 2);
  var obs = S.items.filter(function (o) { return o.id !== it.id && !isHidden(o) && !(it.type === 'frame' && o.parent === it.id); }).map(boxOf).filter(Boolean).map(function (b) { return { x: b.x - ox, y: b.y - oy, w: b.w, h: b.h }; });
  var placed = [{ x: -aw / 2, y: -ah / 2, w: aw, h: ah }], pos = { '': { x: 0, y: 0, w: aw, h: ah } };
  function hit(a, b) { return a.x < b.x + b.w + 8 && a.x + a.w + 8 > b.x && a.y < b.y + b.h + 6 && a.y + a.h + 6 > b.y; }
  function free(box) { return !placed.some(function (q) { return hit(box, q); }) && !obs.some(function (q) { return hit(box, q); }); }
  function setBtn(b, l, n, cx, cy, w, h, par, d) {
    b.style.setProperty('--x', cx.toFixed(1) + 'px'); b.style.setProperty('--y', cy.toFixed(1) + 'px');
    b.style.setProperty('--px', par.x.toFixed(1) + 'px'); b.style.setProperty('--py', par.y.toFixed(1) + 'px');
    if (l) l.setAttribute('d', d);
  }
  var lists = {};
  list.forEach(function (n) {
    var b = host.querySelector('button[data-k="' + n.key + '"]'), l = svg.querySelector('path[data-k="' + n.key + '"]'); if (!b) return;
    var w = b.offsetWidth || n.label.length * 7 + 20, h = b.offsetHeight || 26, par = pos[n.pkey] || pos[''];
    b.classList.toggle('rk-li', n.depth > 0); b.classList.toggle('rk-left', n.depth > 0 && n.side < 0);
    if (n.depth === 0) {
      var best = null;
      if (!n.gone) {
        var mults = [1, 1.22, 1.45, 1.75, 2.1, 2.6], offs = [0, 14, -14, 28, -28, 42, -42, 60, -60];
        for (var m = 0; m < mults.length && !best; m++) for (var o = 0; o < offs.length; o++) {
          var a = (n.a + offs[o]) * Math.PI / 180, R = n.R * mults[m], cx = R * Math.cos(a) * 1.15, cy = R * Math.sin(a) * 0.8;
          if (free({ x: cx - w / 2, y: cy - h / 2, w: w, h: h })) { best = { x: cx, y: cy }; break; }
        }
      }
      if (!best) best = { x: n.x, y: n.y };
      if (!n.gone) placed.push({ x: best.x - w / 2, y: best.y - h / 2, w: w, h: h });
      pos[n.key] = { x: best.x, y: best.y, w: w, h: h, l: best.x - w / 2 };
      var s0 = edgePoint(0, 0, aw, ah, best.x, best.y), s1 = edgePoint(best.x, best.y, w, h, 0, 0), mx = (s0[0] + s1[0]) / 2, my = (s0[1] + s1[1]) / 2, nx = -(s1[1] - s0[1]) * 0.12, ny = (s1[0] - s0[0]) * 0.12;
      setBtn(b, l, n, best.x, best.y, w, h, { x: 0, y: 0 }, 'M' + s0[0].toFixed(1) + ' ' + s0[1].toFixed(1) + ' Q' + (mx + nx).toFixed(1) + ' ' + (my + ny).toFixed(1) + ' ' + s1[0].toFixed(1) + ' ' + s1[1].toFixed(1));
      return;
    }
    // Liste: schräg unten neben dem Eltern-Eintrag, Einträge untereinander, Linie als Leiste links davon
    var L = lists[n.pkey];
    if (!L) {
      var side = n.side, sib = list.filter(function (q) { return q.pkey === n.pkey; });
      var tryStart = function (sd) { var sx = sd > 0 ? (par.l != null ? par.l : par.x - par.w / 2) + par.w + 6 : (par.l != null ? par.l : par.x - par.w / 2) - 6, sy = par.y + par.h / 2 + 8, bad = 0;
        sib.forEach(function (q, j) { var bq = host.querySelector('button[data-k="' + q.key + '"]'), qw = bq ? bq.offsetWidth : 120, bx = { x: sd > 0 ? sx : sx - qw, y: sy + j * 30, w: qw, h: 26 }; if (!free(bx)) bad++; }); return { sx: sx, sy: sy, bad: bad, side: sd }; };
      var A = tryStart(side); if (A.bad) { var B = tryStart(-side); if (B.bad < A.bad) A = B; }
      L = lists[n.pkey] = { sx: A.sx, sy: A.sy, cy: A.sy, side: A.side, spine: A.side > 0 ? A.sx - 2 : A.sx + 2, top: par.y + par.h / 2 - 2 };
    }
    var y = L.cy + h / 2; L.cy += h + 4;
    var left = L.side > 0 ? L.sx + 8 : L.sx - 8 - w;
    b.classList.toggle('rk-left', L.side < 0);
    placed.push({ x: left, y: y - h / 2, w: w, h: h });
    pos[n.key] = { x: left + w / 2, y: y, w: w, h: h, l: left };
    var tip = L.side > 0 ? left - 2 : left + w + 2;
    setBtn(b, l, n, L.side > 0 ? left : left + w, y, w, h, { x: L.spine, y: L.top }, 'M' + L.spine.toFixed(1) + ' ' + L.top.toFixed(1) + ' V' + y.toFixed(1) + ' H' + tip.toFixed(1));
  });
}
function keepVisible(list, it, el) {
  var r = board.getBoundingClientRect(), top = r.top + 70, bot = r.bottom - (mobile() ? 80 : 20), left = r.left + (mobile() ? 10 : 20), right = r.right - 12;
  var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, host = el.querySelector('.radial'), hr = host.getBoundingClientRect(), z = S.view.z;
  $$('.rk:not(.gone):not(.bye)', el).forEach(function (b) {
    var x = hr.left + parseFloat(b.style.getPropertyValue('--x')) * z, y = hr.top + parseFloat(b.style.getPropertyValue('--y')) * z, w = b.offsetWidth * z, h = b.offsetHeight * z;
    var l = b.classList.contains('rk-li') ? (b.classList.contains('rk-left') ? x - w : x) : x - w / 2;
    x0 = Math.min(x0, l); x1 = Math.max(x1, l + w); y0 = Math.min(y0, y - h / 2); y1 = Math.max(y1, y + h / 2);
  });
  if (x0 > 1e8) return;
  var dx = x0 < left ? left - x0 : x1 > right ? right - x1 : 0, dy = y0 < top ? top - y0 : y1 > bot ? bot - y1 : 0;
  if (!dx && !dy) return;
  if (swipe) { swipe.x += dx; swipe.y += dy; }
  var from = { x: S.view.x, y: S.view.y }, t0 = performance.now(), dur = reduceMotion ? 1 : 320;
  (function step(t) { var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); S.view.x = from.x + dx * e; S.view.y = from.y + dy * e; applyView(); if (k < 1) requestAnimationFrame(step); else save(true); })(t0);
}

/* ================= Rückgängig / Wiederholen als Knöpfe ================= */
(function () {
  var wrap = document.createElement('div'); wrap.className = 'hist'; wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', 'Verlauf');
  wrap.innerHTML = '<button type="button" id="undoBtn" title="Rückgängig (⌘Z)" aria-label="Rückgängig"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg></button>' +
    '<button type="button" id="redoBtn" title="Wiederholen (⇧⌘Z)" aria-label="Wiederholen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/></svg></button>';
  var me = $('.me-wrap'); me.parentNode.insertBefore(wrap, me);
  $('#undoBtn').addEventListener('click', function () { undo(); syncHist(); });
  $('#redoBtn').addEventListener('click', function () { if (redoStack.length) redo(); else toast('Nichts zum Wiederholen.'); syncHist(); });
  function syncHist() { var u = $('#undoBtn'), r = $('#redoBtn'); if (!u) return; var pending = typeof S !== 'undefined' && S && JSON.stringify(S) !== lastSaved; u.disabled = !undoStack.length && !pending; r.disabled = !redoStack.length; }
  setInterval(syncHist, 400);
})();
