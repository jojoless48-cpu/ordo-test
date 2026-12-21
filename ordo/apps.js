/* ORDO Testversion · Widgets zu allem, Widget-Einstellungen, Apps in voller Größe (Kalender, Mail, Aufgaben)
   Mail und Kalender-Konten sind in der Testversion simuliert (Beispieldaten). */
'use strict';

var APPNAMES = { kalender: 'Kalender', mail: 'Mail', aufgaben: 'Aufgaben', kontakte: 'Kontakte', archiv: 'Firmenarchiv', meldungen: 'Meldungen', karte: 'Meine Karte', einstellungen: 'Einstellungen', call: 'Call', messe: 'Messe-Modus', linkedin: 'LinkedIn' };
var PANELAPP = { kontakte: 'contacts', archiv: 'archive', meldungen: 'inbox', karte: 'card', einstellungen: 'settings' };

/* ---------------- Beispiel-Postfach ---------------- */
function seedMail() {
  if (S.mail) return;
  var d = function (n, h) { var x = addDays(-n); x.setHours(h, 12, 0, 0); return x.getTime(); };
  S.mail = [
    { id: uid(), from: 'Dr. Clara Vogt', addr: 'c.vogt@nordwerk.example', sub: 'Angebot 2027 – Termin im Januar?', body: 'Guten Tag,\n\nwir würden das Angebot gerne in der zweiten Januarwoche besprechen. Passt Ihnen Dienstag oder Mittwoch?\n\nViele Grüße\nClara Vogt', at: d(0, 8), read: false, star: true, box: 'in' },
    { id: uid(), from: 'Max Brandt', addr: 'max@brandt.example', sub: 'Re: Demo für 12 Leute', body: 'Hallo,\n\ndanke für die Infos. Können wir die Demo nächste Woche machen? Unser Team ist ab Montag wieder komplett.\n\nGruß\nMax', at: d(1, 16), read: false, box: 'in' },
    { id: uid(), from: 'Steuerkanzlei Wolf', addr: 'info@wolf.example', sub: 'Belege Dezember', body: 'Bitte laden Sie die Belege für Dezember bis zum 10.01. ins Archiv.\n\nFreundliche Grüße\nKanzlei Wolf', at: d(2, 10), read: true, box: 'in' },
    { id: uid(), from: 'Jonas Winkler', addr: 'jw@winkler.example', sub: 'Messe-Nachlese', body: 'Hi,\n\nwar schön, dich in Brüssel zu treffen. Hast du die Unterlagen schon?\n\nJonas', at: d(4, 12), read: true, box: 'in' }
  ];
  save(true);
}

/* ---------------- Widgets: neue Arten und Optionen ---------------- */
var itemHTML0 = itemHTML;
var WSIZES = { S: 220, M: 280, L: 360, XL: 480 };
itemHTML = function (it) {
  var o = it.opt || {}, h;
  if (it.type === 'mail') h = mailWidgetHTML(it);
  else if (it.type === 'app') h = appWidgetHTML(it);
  else if (it.type === 'ref') h = refWidgetHTML(it);
  else if (it.type === 'today' && o.view && o.view !== 'heute') h = calWidgetHTML(it);
  else if (it.type === 'tasks' && (o.filter || o.hideDone)) { var keep = it.tasks; it.tasks = filterTasks(it.tasks, o); h = itemHTML0(it); it.tasks = keep; h = h.replace(/data-task="(\d+)"/g, function (m0, i) { return 'data-task="' + keep.indexOf(filterTasks(keep, o)[+i]) + '"'; }); }
  else h = itemHTML0(it);
  if (WNAMES[it.type] || it.type === 'mail' || it.type === 'app' || it.type === 'ref') {
    var cls = ' w-' + (o.style || 'std') + (APPOF[it.type] || it.type === 'app' || it.type === 'ref' ? ' opens' : '');
    h = h.replace('class="card', 'class="card' + cls);
    if (it.h) h = h.replace(/class="card([^"]*)"(\s*style="([^"]*)")?/, function (m0, c, s1, st) { return 'class="card' + c + '" style="' + (st ? st + ';' : '') + 'min-height:' + it.h + 'px"'; });
    if (o.title && it.type !== 'tasks' && it.type !== 'contactsw') h = h.replace(/<div class="card-h">[^<]*/, '<div class="card-h">' + esc(o.title));
  }
  return h;
};
var APPOF = { today: 'kalender', week: 'kalender', mail: 'mail', tasks: 'aufgaben', contactsw: 'kontakte' };
WNAMES.mail = 'Mail'; WNAMES.app = 'App'; WNAMES.ref = 'Verknüpfung';
function filterTasks(list, o) {
  var t = isoDay(), wk = isoDay(addDays(7));
  return list.filter(function (x) {
    if (o.hideDone && x.d) return false;
    if (o.filter === 'heute') return !x.d && x.due && x.due <= t;
    if (o.filter === 'woche') return !x.d && x.due && x.due <= wk;
    if (o.filter === 'delegiert') return !!x.who;
    if (o.filter === 'offen') return !x.d;
    return true;
  });
}
function mailWidgetHTML(it) {
  seedMail();
  var o = it.opt || {}, n = o.rows || 4, box = S.mail.filter(function (m) { return m.box === 'in' && (o.only !== 'unread' || !m.read) && (o.only !== 'star' || m.star); }).sort(function (a, b) { return b.at - a.at; });
  var un = S.mail.filter(function (m) { return m.box === 'in' && !m.read; }).length, w = it.w ? ' style="width:' + it.w + 'px"' : '';
  return deco0(it) + '<div class="card"' + w + '><div class="card-h">Mail<span class="muted">' + (S.mailAccount ? esc(S.mailAccount) + ' · ' : '') + un + ' neu</span></div><div class="card-b">' +
    (box.length ? box.slice(0, n).map(function (m) { return '<div class="row mrow' + (m.read ? '' : ' unread') + '" data-mail="' + m.id + '"><span>' + esc(initials(m.from)) + '</span><b>' + esc(m.from.replace(/^Dr\.\s*/, '')) + '</b> ' + esc(m.sub) + '</div>'; }).join('') : '<p class="muted">Nichts Neues.</p>') +
    (S.mailAccount ? '' : '<p class="fine">Beispiel-Postfach. Verbinden über „:einrichtung“ oder Integrationen.</p>') + '</div></div>';
}
function appWidgetHTML(it) {
  var a = (it.opt || {}).app || 'kalender', w = it.w ? ' style="width:' + it.w + 'px"' : '';
  var line = { kalender: function () { var ev = upcoming(7); return ev.length ? plural(ev.length, 'Termin', 'Termine') + ' in 7 Tagen' : 'Keine Termine'; }, mail: function () { seedMail(); return S.mail.filter(function (m) { return !m.read; }).length + ' ungelesen'; }, aufgaben: function () { return openTasks().length + ' offen'; }, kontakte: function () { return S.contacts.length + ' Kontakte'; }, archiv: function () { return S.archive.folders.length + ' Ordner'; }, meldungen: function () { return S.inbox.filter(function (m) { return !m.read; }).length + ' neu'; }, karte: function () { return 'QR und Stufen'; }, einstellungen: function () { return 'Aussehen, Zeiten'; }, call: function () { return 'Starten'; }, messe: function () { return 'Kontakte sammeln'; } }[a];
  return deco0(it) + '<div class="card app-w"' + w + '><div class="card-h">' + esc(APPNAMES[a] || a) + '<span class="muted">öffnen</span></div><div class="card-b"><p class="app-l">' + esc(line ? line() : '') + '</p></div></div>';
}
function refWidgetHTML(it) {
  var o = it.opt || {}, w = it.w ? ' style="width:' + it.w + 'px"' : '', label = o.label || 'Verknüpfung', sub = '';
  if (o.kind === 'item') { var t = byId(o.id); label = t ? headingOf(t) : 'Gelöscht'; sub = t ? (t.type === 'frame' ? 'Bereich' : t.type === 'node' ? 'Mindmap' : WNAMES[t.type] || 'Notiz') : ''; }
  if (o.kind === 'contact') { var c = S.contacts.find(function (x) { return x.id === o.id; }); label = c ? c.name : 'Gelöscht'; sub = c ? [c.role, c.firm].filter(Boolean).join(' · ') : ''; }
  if (o.kind === 'folder') { var f = S.archive.folders.find(function (x) { return x.id === o.id; }); label = f ? f.name : 'Gelöscht'; sub = 'Archiv'; }
  return deco0(it) + '<div class="card app-w"' + w + '><div class="card-h">' + esc(sub || 'Verknüpfung') + '<span class="muted">öffnen</span></div><div class="card-b"><p class="app-l">' + esc(label) + '</p></div></div>';
}
function calWidgetHTML(it) {
  var o = it.opt || {}, w = it.w ? ' style="width:' + it.w + 'px"' : '', n = o.view === '3tage' ? 3 : o.view === 'woche' ? 7 : 0, h = '';
  if (o.view === 'monat') {
    var d0 = new Date(); d0.setDate(1); var first = (d0.getDay() + 6) % 7, days = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
    h = '<div class="mini-m">' + ['M', 'D', 'M', 'D', 'F', 'S', 'S'].map(function (x) { return '<i>' + x + '</i>'; }).join('');
    for (var i = 0; i < first; i++) h += '<span></span>';
    for (var dd = 1; dd <= days; dd++) { var iso = isoDay(new Date(d0.getFullYear(), d0.getMonth(), dd)); h += '<span class="' + (iso === isoDay() ? 'now' : '') + (eventsOn(iso).length ? ' has' : '') + '" data-calday="' + iso + '">' + dd + '</span>'; }
    h += '</div>';
    return deco0(it) + '<div class="card"' + w + '><div class="card-h">' + d0.toLocaleDateString('de-DE', { month: 'long' }) + '<span class="muted">' + d0.getFullYear() + '</span></div><div class="card-b">' + h + '</div></div>';
  }
  for (var k = 0; k < n; k++) { var di = isoDay(addDays(k)), ev = eventsOn(di); h += '<div class="row wk' + (k === 0 ? ' today' : '') + '"><span>' + new Date(di + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '') + ' ' + di.slice(8) + '</span><span class="wk-l">' + (ev.length ? ev.map(function (e) { return e.time + ' ' + esc(e.t); }).join(' · ') : '<i class="muted">frei</i>') + '</span></div>'; }
  return deco0(it) + '<div class="card"' + w + '><div class="card-h">' + (n === 3 ? '3 Tage' : 'Woche') + '<span class="muted">KW ' + kw(new Date()) + '</span></div><div class="card-b">' + h + '</div></div>';
}
function deco0(it) { return '<button type="button" class="dot-btn" data-dot="1" aria-label="Optionen"><i></i></button><span class="vis">' + esc(it.vis || 'Nur ich') + '</span>' + (it.stk ? '<span class="stk">' + esc(it.stk) + '</span>' : '') + '<span class="rs" data-resize="1" aria-hidden="true"></span>'; }

/* Klick auf ein Widget öffnet die Anwendung dahinter komplett */
var wDown = null;
$('#items').addEventListener('pointerdown', function (e) { wDown = { x: e.clientX, y: e.clientY, t: Date.now(), el: e.target }; }, true);
document.addEventListener('pointerup', function (e) {
  var d = wDown; wDown = null;
  if (!d || tool !== 'select' || Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6 || Date.now() - d.t > 700) return;
  var tg = d.el; if (!tg || !tg.closest) return;
  var itEl = tg.closest('.it'); if (!itEl) return; var it = byId(itEl.getAttribute('data-id')); if (!it) return;
  setTimeout(function () {
    var m = tg.closest('[data-mail]'); if (m) { openApp('mail', m.getAttribute('data-mail')); return; }
    var cd = tg.closest('[data-calday]'); if (cd) { openApp('kalender', { view: 'tag', day: cd.getAttribute('data-calday') }); return; }
    if (tg.closest('button, input, select, label, textarea, [data-ev], [data-contact], .dot-btn, [data-resize], [contenteditable="true"]')) return;
    if (!tg.closest('.card-h, .app-w, .card-b')) return;
    openWidgetTarget(it);
  }, 0);
}, true);
function openWidgetTarget(it) {
  var o = it.opt || {};
  if (it.type === 'ref') { if (o.kind === 'item') runGo('item:' + o.id); else if (o.kind === 'contact') openPanel('contacts', o.id); else if (o.kind === 'folder') openPanel('archive', o.id); return; }
  var a = it.type === 'app' ? o.app : APPOF[it.type]; if (!a) return;
  openApp(a, it.type === 'today' && o.view ? { view: o.view === 'monat' ? 'monat' : o.view === 'heute' ? 'tag' : 'woche' } : null);
}

/* ---------------- Widget-Galerie: zu allem ein Widget ---------------- */
var GALLERY = [
  ['today', 'Kalender · Heute'], ['today:3tage', 'Kalender · 3 Tage'], ['today:woche', 'Kalender · Woche'], ['today:monat', 'Kalender · Monat'],
  ['mail', 'Mail'], ['tasks', 'Aufgaben (neue Liste)'], ['contactsw', 'Kontakte'],
  ['calc', 'Taschenrechner'], ['timer', 'Timer'], ['focus', 'Fokus-Töne'], ['sticky', 'Notiz'],
  ['app:meldungen', 'Meldungen'], ['app:archiv', 'Firmenarchiv'], ['app:karte', 'Meine Karte'], ['app:call', 'Call'], ['app:messe', 'Messe-Modus'], ['app:einstellungen', 'Einstellungen'],
  ['ref', 'Aus etwas Vorhandenem …']
];
function openWidgetGallery() {
  dialog('Widget hinzufügen', '<p class="muted">Zu allem gibt es ein Widget. Klick auf ein Widget öffnet die Anwendung dahinter komplett. Anpassen über den Punkt.</p><div class="wgal">' + GALLERY.map(function (g) { return '<button type="button" data-wg="' + g[0] + '">' + esc(g[1]) + '</button>'; }).join('') + '</div>', [{ label: 'Schließen', value: null }]);
  $('#dlgBody').onclick = function (e) { var b = e.target.closest('[data-wg]'); if (!b) return; $('#dlg').hidden = true; if (dlgResolve) { var r = dlgResolve; dlgResolve = null; r(null); } addWidget(b.getAttribute('data-wg')); };
}
function addWidget(spec, pt) {
  var p = String(spec).split(':'), type = p[0], arg = p[1], it = { id: uid(), type: type, created: Date.now() };
  if (type === 'ref') { askText('Wofür?', '', 'z. B. Messe, Clara Vogt, Verträge').then(function (t) { if (t) widgetFor(t); }); return null; }
  if (type === 'today' && arg) it.opt = { view: arg };
  if (type === 'tasks') { it.tasks = []; if (arg) it.opt = { filter: arg }; }
  if (type === 'timer') { it.min = 25; it.left = 1500; }
  if (type === 'sticky') { it.color = 'sand'; it.text = 'Neue Notiz'; }
  if (type === 'app') it.opt = { app: arg };
  placeNew(it, pt); setSel([it.id]); lastRef = { kind: 'item', id: it.id, label: headingOf(it) };
  toast((it.type === 'app' ? APPNAMES[arg] : (GALLERY.find(function (g) { return g[0] === spec; }) || [0, WNAMES[type] || 'Widget'])[1]) + ' liegt auf der Fläche. Über den Punkt anpassen.', { act: undo });
  return it;
}
function widgetFor(term) {
  var t = String(term).toLowerCase().replace(/^(den|die|das|einen|eine|ein)\s+/, '');
  var app = Object.keys(APPNAMES).find(function (k) { return t === k || t === APPNAMES[k].toLowerCase() || (k === 'mail' && /^(mails?|e-?mails?|postfach)$/.test(t)) || (k === 'kalender' && /^termine$/.test(t)); });
  if (app) { if (app === 'kalender') return addWidget('today'); if (app === 'mail') return addWidget('mail'); if (app === 'aufgaben') return addWidget('tasks'); if (app === 'kontakte') return addWidget('contactsw'); return addWidget('app:' + app); }
  var t2 = t.replace(/(en|n|s)$/, ''), f = S.archive.folders.find(function (x) { return scoreText(x.name, t) > 50 || scoreText(x.name, t2) > 50; });
  var c = contactByName(t), r = findOne(t, ['item']);
  var o = f && (!r || scoreText(f.name, t) >= r.s) ? { kind: 'folder', id: f.id } : c && (!r || scoreText(c.name, t) * 1.1 >= r.s) ? { kind: 'contact', id: c.id } : r ? { kind: 'item', id: r.id } : null;
  if (!o) { toast('Dazu finde ich nichts. Zum Beispiel „Widget für die Messe“ oder „Widget für Clara“.'); return null; }
  var it = placeNew({ id: uid(), type: 'ref', opt: o, created: Date.now() }); lastRef = { kind: 'item', id: it.id, label: 'Verknüpfung' };
  toast('Widget angelegt. Ein Klick öffnet es, das Original bleibt, wo es ist.', { act: undo }); return it;
}

/* ---------------- Widget anpassen ---------------- */
function openWidgetSettings(it) {
  var o = it.opt || {}, sz = Object.keys(WSIZES).find(function (k) { return WSIZES[k] === it.w; }) || '';
  function sel(n, l, opts, v) { return '<label class="field">' + l + '<select name="' + n + '">' + opts.map(function (x) { return '<option value="' + x[0] + '"' + (String(v || '') === String(x[0]) ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>'; }
  var h = '<label class="field">Titel<input name="title" value="' + esc(o.title || it.title || '') + '" placeholder="' + esc(WNAMES[it.type] || 'Widget') + '"></label>' +
    sel('size', 'Größe', [['', 'Frei (ziehen an der Ecke)'], ['S', 'Klein'], ['M', 'Mittel'], ['L', 'Groß'], ['XL', 'Sehr groß']], sz) +
    sel('style', 'Darstellung', [['std', 'Standard'], ['tint', 'Getönt'], ['line', 'Nur Umriss'], ['dark', 'Dunkel']], o.style);
  if (it.type === 'today') h += sel('view', 'Zeigt', [['heute', 'Heute'], ['3tage', '3 Tage'], ['woche', 'Woche'], ['monat', 'Monat']], o.view || 'heute');
  if (it.type === 'tasks') h += sel('filter', 'Aufgaben', [['', 'Alle'], ['offen', 'Nur offene'], ['heute', 'Fällig bis heute'], ['woche', 'Diese Woche'], ['delegiert', 'Delegiert']], o.filter) + '<label class="check"><input type="checkbox" name="hideDone"' + (o.hideDone ? ' checked' : '') + '> Erledigte ausblenden</label>';
  if (it.type === 'mail') h += sel('only', 'Zeigt', [['', 'Posteingang'], ['unread', 'Nur ungelesen'], ['star', 'Nur wichtige']], o.only) + sel('rows', 'Anzahl', [[3, '3'], [4, '4'], [6, '6'], [8, '8']], o.rows || 4);
  if (it.type === 'contactsw') { var evs = uniq(S.contacts.map(function (c) { return c.event; })), brs = uniq(S.contacts.map(function (c) { return c.branch; })); h += sel('cf', 'Kontakte', [['', 'Alle']].concat(evs.map(function (e) { return ['event:' + e, 'Ereignis: ' + e]; })).concat(brs.map(function (b) { return ['branch:' + b, 'Branche: ' + b]; })).concat([['kind:privat', 'Privat'], ['kind:geschäftlich', 'Geschäftlich']]), it.filter && Object.keys(it.filter)[0] ? Object.keys(it.filter)[0] + ':' + it.filter[Object.keys(it.filter)[0]] : ''); }
  if (it.type === 'app') h += sel('app', 'Anwendung', Object.keys(APPNAMES).filter(function (k) { return k !== 'linkedin'; }).map(function (k) { return [k, APPNAMES[k]]; }), o.app);
  if (it.type === 'timer') h += sel('min', 'Standarddauer', [[5, '5 Minuten'], [15, '15 Minuten'], [25, '25 Minuten'], [50, '50 Minuten']], it.min || 25);
  dialog('Widget anpassen', h, [{ label: 'Abbrechen', value: null }, { label: 'Übernehmen', value: 1, dark: true }]).then(function (r) {
    if (!r) return; var f = r.f; it.opt = it.opt || {};
    if (it.type === 'tasks' || it.type === 'contactsw') { if (f.title) it.title = f.title; else delete it.title; } else if (f.title) it.opt.title = f.title; else delete it.opt.title;
    if (f.size) { it.w = WSIZES[f.size]; delete it.h; }
    it.opt.style = f.style;
    ['view', 'filter', 'only', 'app'].forEach(function (k) { if (f[k] != null) it.opt[k] = f[k] || undefined; });
    if (f.rows) it.opt.rows = +f.rows; if (it.type === 'tasks') it.opt.hideDone = !!f.hideDone;
    if (f.cf != null) { var p = f.cf.split(':'); it.filter = f.cf ? {} : {}; if (f.cf) it.filter[p[0]] = p.slice(1).join(':'); }
    if (f.min) { it.min = +f.min; if (!it.run) it.left = it.min * 60; }
    save(); renderOne(it); settle(it); toast('Widget angepasst.', { act: undo });
  });
}
/* Punkt-Menü: Anpassen, Öffnen, Als Widget */
var openItemMenu0 = openItemMenu;
openItemMenu = function (it, btn) {
  openItemMenu0(it, btn);
  var isW = WNAMES[it.type] && it.type !== 'link' && it.type !== 'image' && it.type !== 'file', extra = '';
  if (isW) extra += '<button type="button" data-im="x-set">Widget anpassen …</button>';
  if (APPOF[it.type] || it.type === 'app' || it.type === 'ref') extra += '<button type="button" data-im="x-open">Komplett öffnen</button>';
  if (!isW) extra += '<button type="button" data-im="x-widget">Als Widget auf die Startseite</button>';
  extra += '<button type="button" data-im="x-split">Im Splitscreen daneben</button>';
  $('#itemMenu').insertAdjacentHTML('afterbegin', extra);
};
$('#itemMenu').addEventListener('click', function (e) {
  var b = e.target.closest('[data-im^="x-"]'); if (!b || !imItem) return; e.stopImmediatePropagation();
  var it = imItem, a = b.getAttribute('data-im'); closeItemMenu();
  if (a === 'x-set') openWidgetSettings(it);
  else if (a === 'x-open') openWidgetTarget(it);
  else if (a === 'x-widget') { var hp = S.home ? { x: S.home.x + S.home.w / 2, y: S.home.y + S.home.h / 2 } : null; var w = placeNew({ id: uid(), type: 'ref', opt: { kind: 'item', id: it.id }, created: Date.now() }, hp, true); toast('Als Widget abgelegt' + (hp ? ' auf deinem Startscreen.' : '.'), { act: undo }); lastRef = { kind: 'item', id: w.id, label: 'Verknüpfung' }; }
  else if (a === 'x-split') splitCmd(headingOf(it));
}, true);

/* ---------------- Apps in voller Größe ---------------- */
var AV = { app: null, view: 'woche', day: isoDay(), mail: null, box: 'in' };
var appEl = document.createElement('section'); appEl.className = 'appview'; appEl.id = 'appview'; appEl.hidden = true; appEl.setAttribute('aria-label', 'Anwendung');
$('#app').appendChild(appEl);
function openApp(name, arg) {
  if (PANELAPP[name]) { openPanel(PANELAPP[name], typeof arg === 'string' ? arg : null); $('#panel').classList.add('max'); return; }
  if (name === 'call') { openCall(); return; } if (name === 'messe') { openMesse(); return; }
  closePanel(); closeItemMenu();
  AV.app = name;
  if (name === 'mail') { AV.mail = typeof arg === 'string' ? arg : null; if (AV.mail) markRead(AV.mail); }
  if (name === 'kalender' && arg && typeof arg === 'object') { if (arg.view) AV.view = arg.view; if (arg.day) AV.day = arg.day; }
  appEl.hidden = false; document.body.classList.add('in-app');
  renderApp(name, appEl);
  addLog('Anwendung (lokal)', APPNAMES[name] + ' geöffnet', true);
}
function closeApp() { appEl.hidden = true; appEl.innerHTML = ''; AV.app = null; document.body.classList.remove('in-app'); render(); }
function appHead(name, mid) {
  return '<header class="av-h"><h2>' + esc(APPNAMES[name]) + '</h2><div class="av-mid">' + (mid || '') + '</div><div class="av-r">' +
    '<button type="button" class="mini" data-av="split">Neben das Whiteboard</button>' +
    '<button type="button" class="ico-btn" data-av="close" aria-label="Zurück zum Whiteboard"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></header>';
}
function renderApp(name, host) {
  host = host || appEl; var inSplit = host !== appEl;
  var h = name === 'kalender' ? calApp() : name === 'mail' ? mailApp() : name === 'aufgaben' ? tasksApp() : name === 'linkedin' ? linkedinApp() : '<p class="muted">Diese Anwendung öffnet sich in der Seitenleiste.</p>';
  host.innerHTML = (inSplit ? '' : appHead(name, name === 'kalender' ? calNav() : name === 'mail' ? mailNav() : '')) + (inSplit && name === 'kalender' ? '<div class="av-h sm">' + calNav() + '</div>' : '') + '<div class="av-b av-' + name + '">' + h + '</div>';
  host._app = name;
}
function rerenderApps() { if (AV.app && !appEl.hidden) renderApp(AV.app, appEl); if (SP && SP.kind === 'app') renderApp(SP.app, $('#p2In')); }

/* Kalender */
function calNav() {
  var lbl = AV.view === 'monat' ? new Date(AV.day + 'T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }) : AV.view === 'woche' ? 'KW ' + kw(new Date(AV.day + 'T12:00:00')) : new Date(AV.day + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  return '<div class="seg av-seg">' + [['tag', 'Tag'], ['woche', 'Woche'], ['monat', 'Monat']].map(function (v) { return '<button type="button" data-cv="' + v[0] + '" class="' + (AV.view === v[0] ? 'is-on' : '') + '">' + v[1] + '</button>'; }).join('') + '</div>' +
    '<button type="button" class="mini" data-cnav="-1" aria-label="Zurück">‹</button><button type="button" class="mini" data-cnav="0">Heute</button><button type="button" class="mini" data-cnav="1" aria-label="Weiter">›</button><span class="av-lbl">' + esc(lbl) + '</span><button type="button" class="mini dark" data-cnew="1">Neuer Termin</button>';
}
function weekDays(iso) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); var out = []; for (var i = 0; i < 7; i++) { out.push(isoDay(d)); d.setDate(d.getDate() + 1); } return out; }
function evBtn(e, day) { return '<button type="button" class="ev" data-evid="' + e.id + '" data-evday="' + day + '"><b>' + e.time + '</b> ' + esc(e.t) + (e.who ? '<small>' + esc(e.who) + '</small>' : '') + (e.rep ? '<small>wiederkehrend</small>' : '') + '</button>'; }
function calApp() {
  if (AV.view === 'monat') {
    var d0 = new Date(AV.day + 'T12:00:00'); d0.setDate(1); var start = (d0.getDay() + 6) % 7, days = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate(), h = '<div class="mgrid">' + ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(function (x) { return '<i>' + x + '</i>'; }).join('');
    for (var i = 0; i < start; i++) h += '<div class="mc empty"></div>';
    for (var dd = 1; dd <= days; dd++) { var iso = isoDay(new Date(d0.getFullYear(), d0.getMonth(), dd)), ev = eventsOn(iso); h += '<div class="mc' + (iso === isoDay() ? ' now' : '') + '" data-cday="' + iso + '"><span class="mc-d">' + dd + '</span>' + ev.slice(0, 3).map(function (e) { return '<span class="mc-e" data-evid="' + e.id + '" data-evday="' + iso + '">' + e.time + ' ' + esc(e.t) + '</span>'; }).join('') + (ev.length > 3 ? '<span class="mc-more">+' + (ev.length - 3) + '</span>' : '') + '</div>'; }
    return h + '</div>';
  }
  if (AV.view === 'woche') return '<div class="wgrid">' + weekDays(AV.day).map(function (d) { var ev = eventsOn(d), tk = openTasks().filter(function (x) { return x.t.due === d; }); return '<div class="wc' + (d === isoDay() ? ' now' : '') + '"><button type="button" class="wc-h" data-cday="' + d + '">' + new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric' }) + '</button>' + ev.map(function (e) { return evBtn(e, d); }).join('') + tk.map(function (x) { return '<span class="tk">☐ ' + esc(x.t.t) + '</span>'; }).join('') + '<button type="button" class="wc-add" data-cnew="' + d + '">+</button></div>'; }).join('') + '</div>';
  var ev2 = eventsOn(AV.day), slots = freeSlots(AV.day, S.settings.workStart || 8, S.settings.workEnd || 19), tk2 = openTasks().filter(function (x) { return x.t.due === AV.day; });
  return '<div class="dayv"><div class="dv-col">' + (ev2.length ? ev2.map(function (e) { return evBtn(e, AV.day); }).join('') : '<p class="muted">Keine Termine.</p>') + '<button type="button" class="btn btn-ghost btn-s" data-cnew="' + AV.day + '">Termin an diesem Tag</button></div>' +
    '<div class="dv-side"><h4>Frei</h4>' + (slots.length ? slots.map(function (s) { return '<p>' + hm(s[0]) + '–' + hm(s[1]) + '</p>'; }).join('') : '<p class="muted">Keine Lücke über 45 Minuten.</p>') + '<h4>Fällig</h4>' + (tk2.length ? tk2.map(function (x) { return '<p>☐ ' + esc(x.t.t) + '</p>'; }).join('') : '<p class="muted">Nichts.</p>') + '<button type="button" class="btn btn-ghost btn-s" data-cplan="1">Plan für diesen Tag</button></div></div>';
}
function eventDialog(e, day) {
  var isNew = !e; e = e || { day: day || AV.day, time: '10:00', t: '' };
  var opts = '<option value="">Niemand</option>' + S.contacts.map(function (c) { return '<option' + (e.who === c.name ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('');
  var btns = [{ label: 'Abbrechen', value: null }].concat(isNew ? [] : [{ label: 'Löschen', value: 'del' }]).concat([{ label: isNew ? 'Eintragen' : 'Speichern', value: 'ok', dark: true }]);
  dialog(isNew ? 'Neuer Termin' : 'Termin', '<label class="field">Was<input name="t" value="' + esc(e.t) + '" placeholder="z. B. Call mit Nordwerk"></label><div class="f2"><label class="field">Tag<input type="date" name="day" value="' + esc(e.day) + '"></label><label class="field">Uhrzeit<input type="time" name="time" value="' + esc(e.time) + '"></label></div><label class="field">Mit<select name="who">' + opts + '</select></label>' + (e.rep ? '<p class="fine">Wiederkehrender Termin: Änderungen gelten für alle.</p>' : ''), btns).then(function (r) {
    if (!r) return;
    if (r.v === 'del') { S.events = S.events.filter(function (x) { return x !== e; }); save(); render(); rerenderApps(); toast('Termin gelöscht.', { act: undo }); return; }
    if (!r.f.t.trim()) { toast('Bitte sag, worum es geht.'); return; }
    e.t = r.f.t.trim(); e.day = r.f.day || e.day; e.time = r.f.time || e.time; e.who = r.f.who || undefined;
    if (isNew) { e.id = uid(); S.events.push(e); }
    save(); render(); rerenderApps(); toast(isNew ? 'Termin eingetragen.' : 'Termin gespeichert.', { act: undo });
  });
}
/* Mail */
function mailNav() { return '<button type="button" class="mini dark" data-mnew="1">Neue Mail</button>' + (S.mailAccount ? '<span class="av-lbl">' + esc(S.mailAccount) + ' · simuliert</span>' : '<button type="button" class="mini" data-mconn="1">Postfach verbinden</button><span class="av-lbl">Beispiel-Postfach</span>'); }
function markRead(id) { var m = (S.mail || []).find(function (x) { return x.id === id; }); if (m && !m.read) { m.read = true; save(true); } }
function mailApp() {
  seedMail();
  var boxes = [['in', 'Posteingang'], ['star', 'Wichtig'], ['sent', 'Gesendet'], ['draft', 'Entwürfe']];
  var list = S.mail.filter(function (m) { return AV.box === 'star' ? m.star : m.box === AV.box; }).sort(function (a, b) { return b.at - a.at; });
  var cur = S.mail.find(function (m) { return m.id === AV.mail; });
  return '<div class="mail3' + (cur ? ' reading' : '') + '"><nav class="m-box">' + boxes.map(function (b) { var n = S.mail.filter(function (m) { return (b[0] === 'star' ? m.star : m.box === b[0]) && !m.read; }).length; return '<button type="button" data-mbox="' + b[0] + '" class="' + (AV.box === b[0] ? 'is-on' : '') + '">' + b[1] + (n ? '<small>' + n + '</small>' : '') + '</button>'; }).join('') + '</nav>' +
    '<div class="m-list">' + (list.length ? list.map(function (m) { return '<button type="button" class="m-it' + (m.read ? '' : ' unread') + (cur === m ? ' is-on' : '') + '" data-mopen="' + m.id + '"><b>' + esc(m.box === 'sent' || m.box === 'draft' ? 'An ' + m.to : m.from) + '</b><span>' + esc(m.sub) + '</span><small>' + new Date(m.at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + '</small></button>'; }).join('') : '<p class="muted">Leer.</p>') + '</div>' +
    '<article class="m-read">' + (cur ? '<button type="button" class="back" data-mback="1">Liste</button><h3>' + esc(cur.sub) + '</h3><p class="fine">' + esc(cur.box === 'in' ? cur.from + ' · ' + cur.addr : 'An ' + cur.to) + ' · ' + new Date(cur.at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) + '</p><div class="m-body">' + esc(cur.body).replace(/\n/g, '<br>') + '</div>' +
      '<div class="acts">' + (cur.box === 'in' ? '<button type="button" data-mact="reply">Antworten</button>' : '') + (cur.box === 'draft' ? '<button type="button" data-mact="send">Senden …</button>' : '') + '<button type="button" data-mact="task">Als Aufgabe</button><button type="button" data-mact="note">Aufs Whiteboard</button><button type="button" data-mact="meet">Termin daraus</button>' + (S.contacts.some(function (c) { return c.name === cur.from; }) ? '<button type="button" data-mact="contact">Kontakt</button>' : '') + '<button type="button" data-mact="star">' + (cur.star ? 'Nicht mehr wichtig' : 'Wichtig') + '</button></div>' : '<p class="muted m-empty">Wähle eine Nachricht.</p>') + '</article></div>' +
    '<p class="fine av-note">Testversion: Beispiel-Mails, kein echtes Postfach. Gesendet wird nur über die Schleuse, und auch dann nur simuliert.</p>';
}
function composeMail(pre) {
  pre = pre || {};
  dialog(pre.title || 'Neue Mail', '<label class="field">An<input name="to" value="' + esc(pre.to || '') + '" placeholder="Name oder E-Mail"></label><label class="field">Betreff<input name="sub" value="' + esc(pre.sub || '') + '"></label><label class="field"><textarea name="body" rows="8">' + esc(pre.body || '') + '</textarea></label>', [{ label: 'Abbrechen', value: null }, { label: 'Als Entwurf', value: 'draft' }, { label: 'Senden …', value: 'send', dark: true }]).then(function (r) {
    if (!r) return; var m = { id: uid(), to: r.f.to, sub: r.f.sub || '(ohne Betreff)', body: r.f.body, at: Date.now(), read: true, box: 'draft' };
    S.mail.push(m); save();
    if (r.v === 'send') sendMail(m); else { toast('Entwurf gespeichert.', { act: undo }); rerenderApps(); }
  });
}
function sendMail(m) {
  openGate({ title: 'E-Mail an ' + (m.to || '?'), what: 'E-Mail „' + m.sub + '“: ' + String(m.body || '').slice(0, 90).replace(/\n/g, ' ') + ' …', dest: 'E-Mail' + (S.mailAccount ? ' (' + S.mailAccount + ')' : ''), who: m.to || 'Empfänger', notIn: 'Keine Anhänge, keine Notizen, keine anderen Mails.', okMsg: 'Freigegeben und protokolliert. (Testversion: nichts gesendet)', onYes: function () { m.box = 'sent'; m.at = Date.now(); var c = contactByName(m.to || ''); if (c) { c.last = isoDay(); c.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: 'E-Mail: ' + m.sub }); } save(); rerenderApps(); } });
  setTimeout(rerenderApps, 50);
}
function connectMail(name) {
  openGate({ title: name + ' verbinden', what: 'Lesezugriff auf dein Postfach bei ' + name + ' (Betreff, Absender, Text)', dest: 'Integration ' + name, who: name, notIn: 'ORDO schickt nichts an ' + name + ', außer du gibst jede Mail einzeln in der Schleuse frei.', okMsg: name + ' verbunden (Testversion: Beispiel-Postfach).', onYes: function () { S.mailAccount = name; S.integrations[name] = true; save(); render(); rerenderApps(); } });
}
/* Aufgaben */
function tasksApp() {
  var t = isoDay(), wk = isoDay(addDays(7)), all = allTasks(), g = [['Überfällig', function (x) { return !x.t.d && x.t.due && x.t.due < t; }], ['Heute', function (x) { return !x.t.d && x.t.due === t; }], ['Diese Woche', function (x) { return !x.t.d && x.t.due > t && x.t.due <= wk; }], ['Später', function (x) { return !x.t.d && x.t.due > wk; }], ['Ohne Datum', function (x) { return !x.t.d && !x.t.due; }], ['Erledigt', function (x) { return x.t.d; }]];
  return '<form class="field ta-add" data-tadd="1"><input name="t" placeholder="Neue Aufgabe, z. B. „Angebot prüfen bis Freitag“" aria-label="Neue Aufgabe"></form>' +
    g.map(function (grp) { var xs = all.filter(grp[1]); if (!xs.length) return ''; return '<div class="sec"><h4>' + grp[0] + ' · ' + xs.length + '</h4>' + xs.map(function (x) { return '<div class="ta"><label class="task' + (x.t.d ? ' done' : '') + '"><input type="checkbox" data-tck="' + x.t.id + '"' + (x.t.d ? ' checked' : '') + '><span>' + esc(x.t.t) + (x.t.who ? ' <i class="who">→ ' + esc(x.t.who) + '</i>' : '') + '</span></label><input type="date" class="inline" data-tdue="' + x.t.id + '" value="' + esc(x.t.due || '') + '" aria-label="Fällig"><button type="button" class="mini" data-tdel="' + x.t.id + '" aria-label="Löschen">×</button></div>'; }).join('') + '</div>'; }).join('');
}
function taskById(id) { return allTasks().find(function (x) { return x.t.id === id; }); }
/* LinkedIn (für Einrichtung und Splitscreen, simuliert) */
var LI_DEMO = { name: 'Lena Hartmann', head: 'Geschäftsführung · Beispiel GmbH', ort: 'Hamburg', link: 'linkedin.com/in/lena-hartmann-beispiel', about: 'Baue Teams und Prozesse für den Mittelstand. Messen, Einkauf, Digitalisierung.', mail: 'lena@beispiel.example' };
function linkedinApp() {
  var p = LI_DEMO;
  return '<div class="li-prof"><p class="eyebrow">LinkedIn · Beispielprofil</p><div class="li-av">' + esc(initials(p.name)) + '</div><h3>' + esc(p.name) + '</h3><p>' + esc(p.head) + '</p><p class="muted">' + esc(p.ort) + ' · ' + esc(p.link) + '</p><div class="li-about">' + esc(p.about) + '</div>' +
    '<button type="button" class="btn btn-dark btn-s" data-liimp="1">Daten in meine Karte übernehmen</button><p class="fine">Testversion: Es wird keine echte LinkedIn-Seite geöffnet und nichts abgerufen. Das Profil ist ein Beispiel.</p></div>';
}
function importLinkedIn() {
  var p = LI_DEMO, f = S.card.fields, set = function (k, v, lvl) { var x = f.find(function (y) { return y.k === k; }); if (x) x.v = v; else f.push({ k: k, v: v, lvl: lvl }); };
  S.card.name = p.name; set('Rolle', p.head, 1); set('LinkedIn', p.link, 1); set('Ort', p.ort, 1); set('Über mich', p.about, 2);
  save(); refreshPanel('card'); addLog('LinkedIn (hereingeholt)', 'Profil in Karte übernommen', true);
  toast('Übernommen: Name, Rolle, Ort, LinkedIn und „Über mich“. Wer was sieht, legst du in deiner Karte fest.', { act: undo, ms: 8000 });
}

/* Klicks in Apps (Vollbild und Splitscreen) */
function appClick(e) {
  var t = e.target, b, host = t.closest('#appview, #p2In'); if (!host) return;
  if ((b = t.closest('[data-av]'))) { var a = b.getAttribute('data-av'); if (a === 'close') closeApp(); if (a === 'split') { var nm = AV.app; closeApp(); openSplit({ kind: 'app', app: nm }); } return; }
  if ((b = t.closest('[data-cv]'))) { AV.view = b.getAttribute('data-cv'); rerenderApps(); return; }
  if ((b = t.closest('[data-cnav]'))) { var n = +b.getAttribute('data-cnav'), d = new Date(AV.day + 'T12:00:00'); if (!n) AV.day = isoDay(); else { if (AV.view === 'monat') d.setMonth(d.getMonth() + n); else d.setDate(d.getDate() + n * (AV.view === 'woche' ? 7 : 1)); AV.day = isoDay(d); } rerenderApps(); return; }
  if ((b = t.closest('[data-evid]'))) { var ev = S.events.find(function (x) { return x.id === b.getAttribute('data-evid'); }); if (ev) eventDialog(ev, b.getAttribute('data-evday')); return; }
  if ((b = t.closest('[data-cnew]'))) { var dd = b.getAttribute('data-cnew'); eventDialog(null, dd && dd !== '1' ? dd : AV.day); return; }
  if ((b = t.closest('[data-cday]'))) { AV.day = b.getAttribute('data-cday'); AV.view = 'tag'; rerenderApps(); return; }
  if ((b = t.closest('[data-cplan]'))) { planDay(AV.day); return; }
  if ((b = t.closest('[data-mbox]'))) { AV.box = b.getAttribute('data-mbox'); AV.mail = null; rerenderApps(); return; }
  if ((b = t.closest('[data-mopen]'))) { AV.mail = b.getAttribute('data-mopen'); markRead(AV.mail); rerenderApps(); render(); return; }
  if ((b = t.closest('[data-mback]'))) { AV.mail = null; rerenderApps(); return; }
  if ((b = t.closest('[data-mnew]'))) { composeMail(); return; }
  if ((b = t.closest('[data-mconn]'))) { askChoice('Welches Postfach?', 'Der Zugang läuft über die Schleuse. Die Testversion zeigt danach Beispiel-Mails.', ['Gmail', 'Outlook', 'Apple Mail'].map(function (x) { return { label: x, run: function () { connectMail(x); } }; })); return; }
  if ((b = t.closest('[data-mact]'))) {
    var m = S.mail.find(function (x) { return x.id === AV.mail; }); if (!m) return; var a2 = b.getAttribute('data-mact');
    if (a2 === 'reply') composeMail({ title: 'Antwort', to: m.from, sub: 'Re: ' + m.sub.replace(/^Re:\s*/, ''), body: '\n\n\n— ' + m.from + ' schrieb:\n' + m.body.split('\n').map(function (l) { return '> ' + l; }).join('\n') });
    if (a2 === 'send') sendMail(m);
    if (a2 === 'task') { ai('aufgabe ' + m.sub.replace(/^Re:\s*/, '') + ' (' + m.from + ')'); }
    if (a2 === 'note') { var nn = placeNew({ id: uid(), type: 'sticky', color: 'paper', text: m.sub + '\n\n' + m.from + ': ' + m.body.slice(0, 220), created: Date.now() }, null, true); toast('Liegt auf dem Whiteboard.', { act: undo }); lastRef = { kind: 'item', id: nn.id, label: m.sub }; }
    if (a2 === 'meet') eventDialog({ t: m.sub.replace(/^Re:\s*/, ''), day: isoDay(addDays(1)), time: '10:00', who: S.contacts.some(function (c) { return c.name === m.from; }) ? m.from : undefined }) ;
    if (a2 === 'contact') { var c = S.contacts.find(function (x) { return x.name === m.from; }); if (c) openPanel('contacts', c.id); }
    if (a2 === 'star') { m.star = !m.star; save(); rerenderApps(); }
    return;
  }
  if ((b = t.closest('[data-tdel]'))) { var x0 = taskById(b.getAttribute('data-tdel')); if (x0) { x0.list.tasks.splice(x0.list.tasks.indexOf(x0.t), 1); save(); render(); rerenderApps(); toast('Aufgabe gelöscht.', { act: undo }); } return; }
  if ((b = t.closest('[data-liimp]'))) { importLinkedIn(); return; }
}
function appChange(e) {
  var t = e.target, x;
  if (t.matches('[data-tck]')) { x = taskById(t.getAttribute('data-tck')); if (x) { x.t.d = t.checked; x.t.doneAt = t.checked ? Date.now() : undefined; save(); render(); setTimeout(rerenderApps, 250); } }
  if (t.matches('[data-tdue]')) { x = taskById(t.getAttribute('data-tdue')); if (x) { x.t.due = t.value || undefined; save(); render(); rerenderApps(); } }
}
function appSubmit(e) { var f = e.target.closest('[data-tadd]'); if (!f) return; e.preventDefault(); var v = f.querySelector('input').value.trim(); if (v) { ai('aufgabe ' + v); rerenderApps(); } }
[appEl, pane2].forEach(function (h) { h.addEventListener('click', appClick); h.addEventListener('change', appChange); h.addEventListener('submit', appSubmit); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && AV.app && !appEl.hidden && $('#dlg').hidden && $('#gate').hidden) closeApp(); });
