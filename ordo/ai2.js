/* ORDO Testversion · KI-Erweiterung: natürliche Sätze, Rückfragen, Pläne, Zusammenfassungen, Vorschläge
   Alles lokal. Nichts verlässt den Account ohne die Schleuse. */
'use strict';

var lastEventRef = null;

/* ---------- kleine Helfer ---------- */
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
function wdName(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long' }); }
function dayWord(iso) { var t = isoDay(); return iso === t ? 'heute' : iso === isoDay(addDays(1)) ? 'morgen' : iso === isoDay(addDays(2)) ? 'übermorgen' : wdName(iso) + ', ' + fmtShort(iso); }
function allTasks() { var out = []; S.items.forEach(function (l) { if (l.type === 'tasks') l.tasks.forEach(function (t) { out.push({ t: t, list: l }); }); }); return out; }
function openTasks() { return allTasks().filter(function (x) { return !x.t.d; }); }
function taskByName(q, done) {
  q = cleanTerm(q).replace(/^(aufgabe|todo)\s+/i, '');
  var best = null, bs = 0;
  allTasks().forEach(function (x) { if (done != null && !!x.t.d !== done) return; var s = scoreText(x.t.t, q); if (s > bs) { bs = s; best = x; } });
  return bs > 25 ? best : null;
}
function eventByName(q) {
  q = cleanTerm(q).replace(/^(termin|meeting|call)\s+/i, '');
  if (/^(ihn|es|den|das|dieser|diesen)$/.test(q) && lastEventRef) return lastEventRef;
  var best = null, bs = 0;
  S.events.forEach(function (e) { var s = Math.max(scoreText(e.t, q), e.who ? scoreText(e.who, q) * 0.9 : 0); if (s > bs) { bs = s; best = e; } });
  return bs > 25 ? best : null;
}
function upcoming(days) {
  var out = [];
  for (var i = 0; i <= days; i++) { var d = isoDay(addDays(i)); eventsOn(d).forEach(function (e) { out.push({ d: d, e: e }); }); }
  var now = new Date().toTimeString().slice(0, 5);
  return out.filter(function (x) { return x.d !== isoDay() || x.e.time >= now; });
}
function evLine(x, withDay) { return (withDay ? dayWord(x.d) + ' ' : '') + x.e.time + ' ' + x.e.t + (x.e.who && x.e.t.indexOf(x.e.who.split(' ').slice(-1)[0]) < 0 ? ' (mit ' + x.e.who + ')' : ''); }

/* Rückfrage: kurze Auswahl statt Raten */
function askChoice(title, text, opts) {
  var btns = opts.map(function (o, i) { return { label: o.label, value: i + 1, dark: i === 0 }; }).concat([{ label: 'Abbrechen', value: null }]);
  return dialog(title, text ? '<p class="muted">' + esc(text) + '</p>' : '', btns).then(function (r) { if (r && opts[r.v - 1]) opts[r.v - 1].run(); });
}
/* Mehrdeutige Treffer: nachfragen */
function chooseRef(list, cb) {
  if (!list.length) return false;
  var a = list[0], b = list[1];
  if (b && b.label !== a.label && a.s - b.s < 6 && a.s < 95) {
    var opts = list.slice(0, 3).filter(function (x, i, arr) { return arr.findIndex(function (y) { return y.label === x.label; }) === i; });
    askChoice('Was meinst du?', 'Dazu passt mehr als eins.', opts.map(function (x) { return { label: x.label + ' · ' + x.sub, run: function () { cb(x); } }; }));
    return true;
  }
  cb(a); return true;
}

/* ---------- Tagesplanung ---------- */
function freeSlots(day, from, to) {
  var evs = eventsOn(day).map(function (e) { var p = e.time.split(':'); var s = +p[0] * 60 + +p[1]; return [s, s + 60]; });
  var slots = [], cur = from * 60;
  if (day === isoDay()) { var n = new Date(); cur = Math.max(cur, Math.ceil((n.getHours() * 60 + n.getMinutes()) / 30) * 30); }
  evs.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (e) { if (e[0] - cur >= 45) slots.push([cur, e[0]]); cur = Math.max(cur, e[1]); });
  if (to * 60 - cur >= 45) slots.push([cur, to * 60]);
  return slots;
}
function hm(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function dayPlan(day) {
  var ws = (S.settings.workStart || 8), we = (S.settings.workEnd || 19);
  var evs = eventsOn(day), tasks = openTasks().filter(function (x) { return !x.t.who && (!x.t.due || x.t.due <= day); })
    .sort(function (a, b) { return (a.t.due || '9999').localeCompare(b.t.due || '9999'); });
  var slots = freeSlots(day, Math.max(ws, 8), we), blocks = [];
  evs.forEach(function (e) { blocks.push({ s: e.time, t: e.t + (e.who ? ' · ' + e.who : '') }); });
  var ti = 0;
  slots.forEach(function (sl) { var cur = sl[0]; while (ti < tasks.length && cur + 45 <= sl[1]) { blocks.push({ s: hm(cur), t: tasks[ti].t.t + (tasks[ti].t.due && tasks[ti].t.due < day ? ' (überfällig)' : '') }); cur += 45; ti++; } });
  blocks.sort(function (a, b) { return a.s.localeCompare(b.s); });
  var rest = tasks.slice(ti).map(function (x) { return x.t.t; });
  return { blocks: blocks, rest: rest, free: slots.reduce(function (a, s) { return a + s[1] - s[0]; }, 0) };
}
function planDay(day) {
  var p = dayPlan(day);
  if (!p.blocks.length) { toast('Für ' + dayWord(day) + ' liegt nichts an. Freie Zeit.'); return; }
  var head = 'Plan für ' + dayWord(day) + (day === isoDay() || day === isoDay(addDays(1)) ? ', ' + fmtShort(day) : '');
  var txt = head + '\n\n' + p.blocks.map(function (b) { return b.s + '  ' + b.t; }).join('\n') + (p.rest.length ? '\n\nPasst nicht mehr rein: ' + p.rest.join(', ') : '');
  var note = placeNew({ id: uid(), type: 'sticky', color: 'paper', text: txt, created: Date.now() });
  lastRef = { kind: 'item', id: note.id, label: head };
  toast(head + ': ' + plural(p.blocks.length, 'Block', 'Blöcke') + ', Aufgaben in freie Lücken gelegt.' + (p.rest.length ? ' ' + p.rest.length + ' passen nicht mehr rein.' : ''), { act: undo, ms: 9000 });
}

/* ---------- Vorschläge: was jetzt? ---------- */
function suggestions() {
  var out = [], t = isoDay(), now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  var over = openTasks().filter(function (x) { return x.t.due && x.t.due < t; });
  var due = openTasks().filter(function (x) { return x.t.due === t; });
  var soon = todayEvents().filter(function (e) { var p = e.time.split(':'), m = +p[0] * 60 + +p[1]; return m >= nowM && m - nowM <= 90; });
  soon.forEach(function (e) { var c = e.who ? S.contacts.find(function (x) { return x.name === e.who; }) : null; out.push({ w: 9, l: e.time + ' ' + e.t + (c ? ' vorbereiten' : ''), sub: 'Gleich', run: function () { if (c) meetingPrep(c, e); else toast(e.t + ' um ' + e.time + ' Uhr.'); } }); });
  over.forEach(function (x) { out.push({ w: 8, l: x.t.t, sub: 'Überfällig', run: function () { flyToItem(x.list); } }); });
  due.forEach(function (x) { out.push({ w: 7, l: x.t.t, sub: 'Heute fällig', run: function () { flyToItem(x.list); } }); });
  S.inbox.filter(function (m) { return m.urgent && !m.read; }).slice(0, 1).forEach(function (m) { out.push({ w: 6, l: m.t, sub: 'Dringend', run: function () { openPanel('inbox'); } }); });
  upcomingBirthdays(3).forEach(function (b) { out.push({ w: 5, l: b.c.name + ' hat ' + (b.d === 0 ? 'heute' : b.d === 1 ? 'morgen' : 'in ' + b.d + ' Tagen') + ' Geburtstag', sub: 'Geburtstag', run: function () { openPanel('contacts', b.c.id); } }); });
  keepInTouch().slice(0, 1).forEach(function (c) { out.push({ w: 3, l: 'Bei ' + c.name + ' melden', sub: 'Seit ' + daysSince(c.last || c.date) + ' Tagen', run: function () { openPanel('contacts', c.id); } }); });
  return out.sort(function (a, b) { return b.w - a.w; });
}
function keepInTouch() { return S.contacts.filter(function (c) { return c.keep && daysSince(c.last || c.date) > c.keep; }).sort(function (a, b) { return (daysSince(b.last || b.date) - b.keep) - (daysSince(a.last || a.date) - a.keep); }); }
function nextAction() {
  var s = suggestions();
  if (!s.length) { toast('Nichts Dringendes. Gute Zeit für etwas, das sonst liegen bleibt.'); return; }
  var a = s[0];
  function d(x) { return String(x).replace(/\.+$/, ''); }
  toast('Als Nächstes: ' + d(a.l) + ' (' + a.sub.toLowerCase() + ').' + (s[1] ? ' Danach: ' + d(s[1].l) + '.' : ''), { label: 'Hin', act: a.run, ms: 10000 });
}

/* ---------- Call-Vorbereitung ---------- */
function meetingPrep(c, ev) {
  var notes = (c.notes || []).slice(-2).map(function (n) { return n.t; });
  var tasks = openTasks().filter(function (x) { var last = c.name.split(' ').slice(-1)[0]; return x.t.t.indexOf(last) >= 0 || (c.firm && x.t.t.indexOf(c.firm.split(' ')[0]) >= 0) || x.t.who === c.name; }).map(function (x) { return x.t.t; });
  var files = []; S.archive.folders.forEach(function (f) { f.files.forEach(function (fl) { if (c.firm && fl.n.indexOf(c.firm.split(' ')[0]) >= 0) files.push(fl.n); }); });
  var lines = [c.name + (c.role ? ', ' + c.role : '') + (c.firm ? ' bei ' + c.firm : '')];
  if (c.event || c.where) lines.push('Kennengelernt: ' + [c.event, c.where].filter(Boolean).join(', '));
  lines.push('Letzter Kontakt: vor ' + plural(daysSince(c.last || c.date), 'Tag', 'Tagen'));
  if (notes.length) lines.push('Zuletzt: ' + notes.join(' · '));
  if (tasks.length) lines.push('Offen: ' + tasks.join(', '));
  if (files.length) lines.push('Unterlagen: ' + files.join(', '));
  var txt = 'Vorbereitung ' + (ev ? ev.t : 'Gespräch mit ' + c.name) + '\n\n' + lines.join('\n');
  toast(lines.join(' · '), { ms: 14000, label: 'Als Notiz', act: function () { var n = placeNew({ id: uid(), type: 'sticky', color: 'sky', text: txt, created: Date.now() }); lastRef = { kind: 'item', id: n.id, label: 'Vorbereitung' }; } });
}

/* ---------- Zusammenfassungen ---------- */
function topWords(texts, n) {
  var cnt = {}; texts.forEach(function (t) { keyWords(t).forEach(function (w) { if (!/^\d/.test(w)) cnt[w] = (cnt[w] || 0) + 1; }); });
  return Object.keys(cnt).filter(function (w) { return cnt[w] > 1; }).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, n);
}
function summarizeNotes() {
  var ns = S.items.filter(function (i) { return i.type === 'sticky' && (i.text || '').trim(); });
  if (!ns.length) { toast('Es gibt noch keine Notizen.'); return; }
  var byF = {}; ns.forEach(function (n) { var f = n.parent ? (byId(n.parent) || {}).title || 'Fläche' : 'Fläche'; (byF[f] = byF[f] || []).push(n); });
  var parts = Object.keys(byF).map(function (f) { return f + ' (' + byF[f].length + ')'; });
  var tw = topWords(ns.map(function (n) { return n.text; }), 3);
  var withDate = ns.filter(function (n) { return parseWhen(n.text) && /\b(muss|bis|frist|fällig)\b/i.test(n.text); });
  var txt = plural(ns.length, 'Notiz', 'Notizen') + ': ' + parts.join(', ') + '.' + (tw.length ? ' Häufige Themen: ' + tw.join(', ') + '.' : '') + (withDate.length ? ' ' + plural(withDate.length, 'Notiz enthält', 'Notizen enthalten') + ' eine Frist.' : '');
  toast(txt, { ms: 12000, label: 'Alle zeigen', act: function () { showAllOf('sticky'); } });
}
function summarizeNode(n) {
  var br = (n.kids || []).map(function (k) { var c = (k.kids || []).length; return k.label + (c ? ' (' + c + ')' : ''); });
  var leaves = []; (function walk(l) { (l || []).forEach(function (k) { if (k.kids && k.kids.length) walk(k.kids); else leaves.push(k.label); }); })(n.kids);
  var rel = relations(n).filter(function (r) { return r.kind === 'contact'; }).map(function (r) { return r.label; });
  return n.title + ': ' + plural(br.length, 'Zweig', 'Zweige') + ' (' + br.join(', ') + ').' + (leaves.length ? ' Darin: ' + leaves.slice(0, 5).join(', ') + (leaves.length > 5 ? ' …' : '') + '.' : '') + (rel.length ? ' Personen: ' + uniq(rel).join(', ') + '.' : '');
}
function summarizeContact(c) {
  var its = S.items.filter(function (x) { return relations(x).some(function (y) { return y.kind === 'contact' && y.ref === c.id; }); }).map(headingOf);
  var evs = S.events.filter(function (e) { return e.who === c.name; }).map(function (e) { return e.t + ' ' + fmtShort(e.day); });
  return c.name + (c.firm ? ' (' + c.firm + ')' : '') + ': ' + plural((c.notes || []).length, 'Notiz', 'Notizen') + ', letzter Kontakt vor ' + plural(daysSince(c.last || c.date), 'Tag', 'Tagen') + '.' + (evs.length ? ' Termine: ' + evs.join(', ') + '.' : '') + (its.length ? ' Auf der Fläche: ' + its.slice(0, 4).join(', ') + '.' : '');
}
function doneToday() { var t0 = new Date(); t0.setHours(0, 0, 0, 0); return allTasks().filter(function (x) { return x.t.d && (x.t.doneAt || 0) >= t0.getTime(); }); }

/* ---------- Mindmaps aus vorhandenen Inhalten ---------- */
function makeMap(title, kids, msg) {
  if (!kids.length) { toast('Dazu habe ich noch keine Inhalte gefunden.'); return null; }
  var nd = placeNew({ id: uid(), type: 'node', title: cap(title).slice(0, 40), kids: kids, created: Date.now() });
  rs[nd.id] = []; renderRadials(); flyToItem(nd); lastRef = { kind: 'item', id: nd.id, label: nd.title };
  toast(msg || ('Mindmap „' + nd.title + '“ mit ' + plural(kids.length, 'Zweig', 'Zweigen') + '.'), { act: undo });
  return nd;
}
function taskLeaf(x) { return { label: x.t.t.slice(0, 32), go: 'item:' + x.list.id }; }
function mapFromTasks() {
  var t = isoDay(), wk = isoDay(addDays(7)), o = openTasks(), g = { 'Überfällig': [], 'Heute': [], 'Diese Woche': [], 'Später': [], 'Ohne Datum': [] };
  o.forEach(function (x) { var d = x.t.due; (d ? d < t ? g['Überfällig'] : d === t ? g['Heute'] : d <= wk ? g['Diese Woche'] : g['Später'] : g['Ohne Datum']).push(taskLeaf(x)); });
  var kids = Object.keys(g).filter(function (k) { return g[k].length; }).map(function (k) { return { label: k, kids: g[k].slice(0, 6) }; });
  return makeMap('Aufgaben', kids, kids.length ? 'Mindmap „Aufgaben“: ' + plural(o.length, 'offene Aufgabe', 'offene Aufgaben') + ' nach Fälligkeit.' : null);
}
function mapFromContacts(filterFn, title) {
  var cs = S.contacts.filter(filterFn || function () { return true; }), g = {};
  cs.forEach(function (c) { var k = c.branch || 'Sonstige'; (g[k] = g[k] || []).push({ label: c.name, go: 'contact:' + c.name }); });
  var kids = Object.keys(g).sort(function (a, b) { return g[b].length - g[a].length; }).slice(0, 6).map(function (k) { return { label: k, kids: g[k].slice(0, 6) }; });
  return makeMap(title || 'Kontakte', kids, 'Mindmap „' + (title || 'Kontakte') + '“: ' + plural(cs.length, 'Kontakt', 'Kontakte') + ' nach Branche.');
}
function mapFromFrame(f) {
  var kids = S.items.filter(function (i) { return i.parent === f.id; }), g = {};
  function add(k, leaf) { (g[k] = g[k] || []).push(leaf); }
  kids.forEach(function (k) {
    if (k.type === 'sticky' || k.type === 'text') add('Notizen', { label: headingOf(k), go: 'item:' + k.id, ref: k.id });
    else if (k.type === 'tasks') k.tasks.filter(function (t) { return !t.d; }).forEach(function (t) { add('Offen', { label: t.t.slice(0, 32), go: 'item:' + k.id }); });
    else if (k.type === 'image' || k.type === 'file' || k.type === 'link') add('Dateien', { label: headingOf(k), go: 'item:' + k.id, ref: k.id });
  });
  S.contacts.filter(function (c) { return c.event === f.title; }).forEach(function (c) { add('Kontakte', { label: c.name, go: 'contact:' + c.name }); });
  S.events.filter(function (e) { return e.frame === f.title; }).forEach(function (e) { add('Termine', { label: e.t + ' · ' + fmtShort(e.day), go: 'toast:' + e.t + ', ' + fmtDay(e.day) + ', ' + e.time + ' Uhr' }); });
  var order = ['Kontakte', 'Notizen', 'Offen', 'Dateien', 'Termine'];
  var list = order.filter(function (k) { return g[k]; }).map(function (k) { return { label: k, kids: g[k].slice(0, 6) }; });
  return makeMap(f.title, list, 'Mindmap aus „' + f.title + '“: ' + list.map(function (k) { return k.label + ' ' + k.kids.length; }).join(', ') + '. Der Bereich bleibt, wie er ist.');
}
function mapFromNotes() {
  var ns = S.items.filter(function (i) { return i.type === 'sticky' && (i.text || '').trim(); }), g = {};
  ns.forEach(function (n) { var f = n.parent ? (byId(n.parent) || {}).title || 'Lose' : 'Lose'; (g[f] = g[f] || []).push({ label: headingOf(n), go: 'item:' + n.id, ref: n.id }); });
  var kids = Object.keys(g).slice(0, 6).map(function (k) { return { label: k, kids: g[k].slice(0, 6) }; });
  return makeMap('Notizen', kids, 'Mindmap „Notizen“: ' + plural(ns.length, 'Notiz', 'Notizen') + ', nach Bereich geordnet.');
}

function mapFromContact(c) {
  var last = c.name.split(' ').slice(-1)[0], firm0 = (c.firm || '').split(' ')[0], kids = [];
  var notes = (c.notes || []).slice(-6).map(function (n) { return { label: (n.d ? n.d.slice(0, 6) + ' ' : '') + n.t.slice(0, 28), go: 'contact:' + c.name }; });
  var evs = S.events.filter(function (e) { return e.who === c.name; }).map(function (e) { return { label: e.t.slice(0, 24) + ' · ' + fmtShort(e.day), go: 'toast:' + e.t + ', ' + fmtDay(e.day) + ', ' + e.time + ' Uhr' }; });
  var tks = openTasks().filter(function (x) { return x.t.t.indexOf(last) >= 0 || x.t.who === c.name || (firm0.length > 3 && x.t.t.indexOf(firm0) >= 0); }).map(taskLeaf);
  var docs = []; S.archive.folders.forEach(function (f) { f.files.forEach(function (fl) { if (firm0.length > 3 && fl.n.indexOf(firm0) >= 0) docs.push({ label: fl.n.slice(0, 30), go: 'panel:archive' }); }); });
  var its = S.items.filter(function (x) { return x.type !== 'node' && relations(x).some(function (y) { return y.kind === 'contact' && y.ref === c.id; }); }).map(function (x) { return { label: headingOf(x), go: 'item:' + x.id, ref: x.id }; });
  [['Notizen', notes], ['Termine', evs], ['Offen', tks], ['Unterlagen', docs], ['Auf der Fläche', its]].forEach(function (g) { if (g[1].length) kids.push({ label: g[0], kids: g[1].slice(0, 6) }); });
  if (!kids.length) kids.push({ label: 'Profil', go: 'contact:' + c.name });
  return makeMap(c.name, kids, 'Mindmap zu ' + c.name + ': ' + kids.map(function (k) { return k.label + (k.kids ? ' ' + k.kids.length : ''); }).join(', ') + '.');
}

/* ---------- Alle Objekte einer Art zeigen ---------- */
function showAllOf(type) {
  var its = S.items.filter(function (i) { return i.type === type || (type === 'widget' && WNAMES[i.type]); });
  if (!its.length) { toast('Davon gibt es noch nichts.'); return; }
  its.forEach(function (i) { var f = frameOf(i); if (f && f.collapsed) f.collapsed = false; if (i.type === 'frame' && i.collapsed && type !== 'frame') i.collapsed = false; });
  render();
  var bs = its.map(boxOf).filter(Boolean); if (!bs.length) return;
  var x0 = Math.min.apply(0, bs.map(function (b) { return b.x; })), y0 = Math.min.apply(0, bs.map(function (b) { return b.y; }));
  var x1 = Math.max.apply(0, bs.map(function (b) { return b.x + b.w; })), y1 = Math.max.apply(0, bs.map(function (b) { return b.y + b.h; }));
  var r = board.getBoundingClientRect(), z = clamp(Math.min((r.width - 120) / (x1 - x0 || 1), (r.height - 180) / (y1 - y0 || 1)), 0.2, 1.1);
  flyTo((x0 + x1) / 2, (y0 + y1) / 2, z);
  if (type !== 'frame') setSel(its.filter(function (i) { return i.type !== 'frame'; }).map(function (i) { return i.id; }));
  var name = { sticky: ['Notiz', 'Notizen'], frame: ['Bereich', 'Bereiche'], node: ['Mindmap', 'Mindmaps'], widget: ['Widget', 'Widgets'], image: ['Foto', 'Fotos'], file: ['Datei', 'Dateien'] }[type] || ['Objekt', 'Objekte'];
  toast(plural(its.length, name[0], name[1]) + (type !== 'frame' ? ', alle markiert.' : '.') + (its.length < 6 ? ' ' + its.map(headingOf).join(', ') + '.' : ''), { ms: 7000 });
}

/* ---------- Kontakt aus einem Satz ---------- */
function contactFromText(t) {
  var o = { name: '', firm: '', email: '', phone: '', role: '' }, m;
  if ((m = t.match(/[\w.+-]+@[\w-]+\.[\w.]+/))) { o.email = m[0]; t = t.replace(m[0], ' '); }
  if ((m = t.match(/\+?\d[\d \/-]{6,}\d/))) { o.phone = m[0].trim(); t = t.replace(m[0], ' '); }
  if ((m = t.match(/\s(?:von|bei|aus|vom|von der)\s+(.+?)(?:,|$)/i))) { o.firm = m[1].trim(); t = t.replace(m[0], ' '); }
  if ((m = t.match(/,\s*([A-ZÄÖÜ][\wäöüß -]+?)(?:,|$)/))) { if (!o.firm && /gmbh|ag|kg|ug|&|werk|technik|bau|haus/i.test(m[1])) { o.firm = m[1].trim(); t = t.replace(m[0], ' '); } }
  o.name = t.replace(/[,;:]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ');
  return o;
}
function addContactFromText(t) {
  var o = contactFromText(t);
  if (!o.name || o.name.length < 3) { cmdInput('neuer kontakt '); toast('Wie heißt die Person? Zum Beispiel „neuer Kontakt Peter Lang von Lang GmbH, peter@lang.de“.'); return; }
  var dup = S.contacts.find(function (c) { return c.name.toLowerCase() === o.name.toLowerCase() || (o.email && c.email === o.email); });
  if (dup) { toast(dup.name + ' gibt es schon. Ich öffne den Kontakt.'); openPanel('contacts', dup.id); return; }
  var ev = typeof messeEvent !== 'undefined' && messeEvent ? messeEvent : '';
  var c = { id: uid(), name: o.name.replace(/\b\w/g, function (x) { return x.toUpperCase(); }), firm: o.firm, role: o.role, branch: '', kind: 'geschäftlich', event: ev, date: isoDay(), where: ev ? 'Messe' : '', email: o.email, phone: o.phone, link: '', tags: [], keep: 0, last: isoDay(), notes: [] };
  S.contacts.push(c); save(); lastRef = { kind: 'contact', id: c.id, label: c.name };
  toast('Kontakt angelegt: ' + c.name + (c.firm ? ', ' + c.firm : '') + (c.email ? ', ' + c.email : '') + (c.phone ? ', ' + c.phone : '') + (ev ? ' (Ereignis: ' + ev + ')' : '') + '.', { label: 'Öffnen', act: function () { openPanel('contacts', c.id); } });
}

/* ---------- Export aller Kontakte (nur über die Schleuse) ---------- */
function exportContacts() {
  var n = S.contacts.length;
  openGate({ title: 'Kontakte als Datei speichern', what: plural(n, 'Kontakt', 'Kontakte') + ' als vCard-Datei (Name, Firma, Rolle, E-Mail, Telefon)', dest: 'Download (eigenes Gerät)', who: 'nur dieses Gerät', notIn: 'Keine Notizen, keine Gesprächsverläufe, keine Geburtstage.', okMsg: 'Gespeichert und protokolliert.', onYes: function () {
    var vc = S.contacts.map(function (c) { return ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + c.name, c.firm ? 'ORG:' + c.firm : '', c.role ? 'TITLE:' + c.role : '', c.email ? 'EMAIL:' + c.email : '', c.phone ? 'TEL:' + c.phone : '', 'END:VCARD'].filter(Boolean).join('\n'); }).join('\n');
    try { var u = URL.createObjectURL(new Blob([vc], { type: 'text/vcard' })), a = document.createElement('a'); a.href = u; a.download = 'ORDO Kontakte.vcf'; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000); } catch (e) {}
  } });
}

/* ---------- Feiertage und Tage bis ---------- */
function easter(y) { var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da); }
function namedDay(w) {
  var now = new Date(), y = now.getFullYear(), d = null; now.setHours(0, 0, 0, 0);
  function nx(mo, da) { var x = new Date(y, mo, da); if (x < now) x = new Date(y + 1, mo, da); return x; }
  if (/weihnacht|heiligabend/.test(w)) d = nx(11, 24);
  else if (/silvester/.test(w)) d = nx(11, 31);
  else if (/neujahr/.test(w)) d = nx(0, 1);
  else if (/ostern/.test(w)) { d = easter(y); if (d < now) d = easter(y + 1); }
  else if (/feierabend/.test(w)) return 'fa';
  else if (/wochenende/.test(w)) { var dd = (6 - now.getDay() + 7) % 7; d = addDays(dd); d.setHours(0, 0, 0, 0); }
  return d;
}

/* ---------- Haupt-Erweiterung: läuft vor den festen Befehlen ---------- */
function aiPre(raw, q) {
  var m, c, it, x, e, h = new Date().getHours();
  var creating = /^(notiz|zettel|aufgabe|todo|termin |idee|erinnere|ich muss|merk|neue? |schreib|jeden|täglich)/.test(q);
  // Höflichkeit
  if (/^(guten (morgen|tag|abend)|hallo|hi|hey|moin|servus|na)( ordo)?$/.test(q)) { var gm = q.match(/^guten (morgen|tag|abend)/), mo = q.match(/^(moin|servus)/); toast((gm ? 'Guten ' + cap(gm[1]) + '. ' : mo ? cap(mo[1]) + '. ' : h < 5 ? 'Noch wach? ' : h < 11 ? 'Guten Morgen. ' : h < 18 ? 'Hallo. ' : 'Guten Abend. ') + dayBrief(false)); return true; }
  if (/^(gute nacht|feierabend|tschüss|bis morgen|ciao|tagesabschluss|mach feierabend)$/.test(q)) {
    var tm = upcoming(1).filter(function (y) { return y.d !== isoDay(); })[0], dn0 = doneToday(), op0 = openTasks().filter(function (y) { return y.t.due && y.t.due <= isoDay(); });
    var sum = (dn0.length ? 'Heute erledigt: ' + plural(dn0.length, 'Aufgabe', 'Aufgaben') + '.' : 'Heute nichts abgehakt.') + (op0.length ? ' Offen geblieben: ' + op0.map(function (y) { return y.t.t; }).slice(0, 2).join(', ') + '.' : '') + (tm ? ' Morgen als Erstes: ' + tm.e.time + ' ' + tm.e.t + '.' : ' Morgen ist nichts eingetragen.');
    toast((/nacht/.test(q) ? 'Gute Nacht. ' : /tschüss|ciao|bis morgen/.test(q) ? 'Bis morgen. ' : 'Schönen Feierabend. ') + sum, { ms: 11000, label: 'Als Notiz', act: function () { placeNew({ id: uid(), type: 'sticky', color: 'paper', text: 'Tagesabschluss ' + fmtShort(isoDay()) + '\n\n' + sum.replace(/\. /g, '.\n'), created: Date.now() }); } });
    return true;
  }
  if (/^(helfen|hilf mir|hilfe bitte|tipp|tipps|was geht|was kann ich (hier )?(machen|tun))$/.test(q)) { openPanel('help'); return true; }
  if (/^(hab|habe) ich heute( noch)? (was|etwas|termine|zeit|was vor)$|^(ist|steht) heute (noch )?(was|etwas)( an)?$/.test(q)) { var rem = upcoming(0); toast(rem.length ? 'Heute noch: ' + rem.map(function (y) { return y.e.time + ' ' + y.e.t; }).join(' · ') + '.' : 'Heute steht nichts mehr an.' + (openTasks().filter(function (y) { return y.t.due && y.t.due <= isoDay(); }).length ? ' Aber es gibt fällige Aufgaben.' : '')); return true; }
  if ((m = q.match(/^(?:was ist mit|wie steht es um|wie läuft es mit|news von|was gibt'?s von)\s+(.+)$/)) && (c = contactByName(m[1]))) { toast(summarizeContact(c), { ms: 12000, label: 'Öffnen', act: function () { openPanel('contacts', c.id); } }); lastRef = { kind: 'contact', id: c.id, label: c.name }; return true; }
  if ((m = q.match(/wann (?:war|hatte ich) (?:das |den |die )?letzten? (?:gespräch|kontakt|call|treffen|austausch) mit\s+(.+)$/)) && (c = contactByName(m[1]))) { var ln = (c.notes || [])[c.notes.length - 1]; toast('Letzter Kontakt mit ' + c.name + ': vor ' + plural(daysSince(c.last || c.date), 'Tag', 'Tagen') + (ln ? ' (' + ln.d + ': ' + ln.t + ')' : '') + '.'); return true; }
  if ((m = q.match(/^wie viele (kontakte|notizen|aufgaben|termine|bereiche|mindmaps|dateien|fotos|meldungen)\b/))) {
    var cn = { kontakte: [S.contacts.length, 'Kontakt', 'Kontakte'], notizen: [S.items.filter(function (i) { return i.type === 'sticky'; }).length, 'Notiz', 'Notizen'], aufgaben: [openTasks().length, 'offene Aufgabe', 'offene Aufgaben'], termine: [upcoming(30).length, 'Termin in den nächsten 30 Tagen', 'Termine in den nächsten 30 Tagen'], bereiche: [S.items.filter(function (i) { return i.type === 'frame'; }).length, 'Bereich', 'Bereiche'], mindmaps: [S.items.filter(function (i) { return i.type === 'node'; }).length, 'Mindmap', 'Mindmaps'], dateien: [S.items.filter(function (i) { return i.type === 'file'; }).length, 'Datei', 'Dateien'], fotos: [S.items.filter(function (i) { return i.type === 'image'; }).length, 'Foto', 'Fotos'], meldungen: [S.inbox.filter(function (x) { return !x.read; }).length, 'ungelesene Meldung', 'ungelesene Meldungen'] }[m[1]];
    toast(plural(cn[0], cn[1], cn[2]) + '.'); return true;
  }
  if ((m = q.match(/^welche kontakte sind (privat|geschäftlich|wichtig)/))) { if (m[1] === 'wichtig') { var vips = S.contacts.filter(function (y) { return y.vip; }); toast(vips.length ? 'Wichtig: ' + vips.map(function (y) { return y.name; }).join(', ') + '.' : 'Noch niemand ist als wichtig markiert.'); return true; } cFilter = { kind: m[1], event: '', branch: '', firm: '', tag: '', since: '', q: '' }; openPanel('contacts'); return true; }
  if (/^(starte?|beginne|neues?|mach)\s+(mir\s+)?(ein|einen|eine)?\s*(call|meeting|videocall|anruf|videokonferenz)( starten)?$/.test(q)) { openCall(); return true; }
  if (/^(zeig|zeige|öffne)\w*\s+(mir\s+)?(meine\s+)?(visitenkarte|kontaktkarte|karte|qr-?code)$/.test(q)) { openPanel('card'); return true; }
  if ((m = q.match(/^wo (?:ist|sind) (?:meine |mein |der |die |das )?(aufgabenliste|aufgaben|todos|todo-liste|kalender|heute|rechner|taschenrechner|timer|woche|kontakte-widget)\b/))) { var wt = { aufgabenliste: 'tasks', aufgaben: 'tasks', todos: 'tasks', 'todo-liste': 'tasks', kalender: 'today', heute: 'today', rechner: 'calc', taschenrechner: 'calc', timer: 'timer', woche: 'week', 'kontakte-widget': 'contactsw' }[m[1]], wi = S.items.find(function (i) { return i.type === wt; }); if (wi) { flyToItem(wi); toast('Hier.'); } else toast(WNAMES[wt] + ' liegt nicht auf der Fläche.', { label: 'Hinlegen', act: function () { var n = placeNew({ id: uid(), type: wt, tasks: wt === 'tasks' ? [] : undefined }); flyToItem(n); } }); return true; }
  if ((m = q.match(/^(?:füge|füg|setz|setze|schreib|schreibe|pack|packe)\s+(.+?)\s+(?:zu den|auf die|in die|zur)\s+(?:aufgaben|aufgabenliste|todo-?liste|todos|liste)(?:\s+hinzu|\s+dazu)?$/))) { ai('aufgabe ' + raw.replace(/^\S+\s+/, '').replace(/\s+(zu den|auf die|in die|zur)\s+.*$/i, '')); return true; }
  if ((m = q.match(/^(?:plane|planen|vereinbare|vereinbaren|mach|mache|leg|lege|trag|trage)\s+(?:mir\s+)?(?:ein|einen|eine)\s+(meeting|treffen|besprechung|call|termin|gespräch)\s+(.+)$/)) && parseWhen(m[2])) { ai('termin ' + (m[1] === 'termin' ? '' : cap(m[1]) + ' ') + raw.replace(/^.*?\b(meeting|treffen|besprechung|call|termin|gespräch)\s+/i, '')); return true; }
  if ((m = q.match(/^(?:aufgaben|todos)\s+(?:für|von|bis)\s+(heute|morgen|übermorgen|diese woche)$/))) { var tday = m[1] === 'heute' ? isoDay() : m[1] === 'morgen' ? isoDay(addDays(1)) : m[1] === 'übermorgen' ? isoDay(addDays(2)) : isoDay(addDays(7)), tl2 = openTasks().filter(function (y) { return y.t.due && (m[1] === 'diese woche' ? y.t.due <= tday : y.t.due === tday); }); toast(tl2.length ? cap(m[1]) + ': ' + tl2.map(function (y) { return y.t.t; }).join(', ') + '.' : 'Für ' + m[1] + ' ist keine Aufgabe fällig.'); return true; }
  if (/^(was ist neu|was gibt es neues|neues)$/.test(q)) { inboxDigest(); return true; }
  if (/^(danke|vielen dank|danke schön|danke dir|super|perfekt|top|cool)$/.test(q)) { toast('Gern.'); return true; }
  if (/^(wie geht'?s|wie geht es dir|alles gut)$/.test(q)) { toast('Gut, danke. Ich laufe hier nur bei dir im Browser. Was steht an?'); return true; }
  if (/^(wer bist du|was bist du)$/.test(q)) { toast('Ich bin die eingebaute ORDO-Hilfe. Ich arbeite nur auf diesem Gerät, ohne Internet, und gebe nichts ohne Schleuse weiter.'); return true; }

  if (/^(dunkel|dunkler|nachtmodus|dark mode|dark)$/.test(q)) { S.settings.dark = true; applyTheme(); save(); toast('Dunkler Modus.', { label: 'Hell', act: function () { S.settings.dark = false; applyTheme(); save(); } }); return true; }
  if (/^(hell|heller|light mode|tagmodus)$/.test(q)) { S.settings.dark = false; applyTheme(); save(); toast('Heller Modus.'); return true; }
  if (/^(neuer|neuen|kontakt anlegen|neuer kontakt anlegen)( kontakt)?$/.test(q) && /kontakt/.test(q)) { openPanel('contacts', {}, 'new'); return true; }
  if ((m = q.match(/^wann (?:ist|war|habe ich|hab ich) (?:der |die |das |mein |meine |den )?(?!weihnacht|heiligabend|silvester|neujahr|ostern|feierabend|wochenende)(.+?)(?: termin)?$/)) && (e = eventByName(m[1]))) {
    lastEventRef = e; var nxo = upcoming(60).find(function (y) { return y.e === e; });
    toast(e.t + ': ' + (nxo ? dayWord(nxo.d) + ', ' + e.time + ' Uhr' : fmtDay(e.day) + ', ' + e.time + ' Uhr') + (e.who ? ', mit ' + e.who : '') + (e.rep ? ' (wiederkehrend)' : '') + '.'); return true;
  }

  // Bezug auf das zuletzt Genannte
  var refIt = lastRef && lastRef.kind === 'item' ? byId(lastRef.id) : null, refTxt = refIt ? (refIt.type === 'tasks' && refIt.tasks.length ? refIt.tasks[refIt.tasks.length - 1].t : String(refIt.text || refIt.title || refIt.name || '').split('\n')[0]) : lastRef ? lastRef.label : '';
  if (/^(aufgabe (daraus|davon)|mach(e)?( mir)? daraus eine aufgabe|daraus eine aufgabe( machen)?)$/.test(q)) { if (!refTxt) { toast('Woraus? Nenn zuerst eine Notiz.'); return true; } ai('aufgabe ' + refTxt); return true; }
  if ((m = raw.match(/^erinnere? mich (?:daran|darüber)\s+(.+)$/i)) && refTxt) { ai('erinnere mich ' + m[1] + ' an ' + refTxt); return true; }
  if (/^(wer|was) ist (das|die|der|er|sie)$/.test(q)) { c = lastRef && lastRef.kind === 'contact' ? S.contacts.find(function (y) { return y.id === lastRef.id; }) : null; if (c) { toast(summarizeContact(c)); return true; } toast(lastRef ? 'Zuletzt ging es um „' + lastRef.label + '“.' : 'Wen meinst du? Nenn einen Namen, dann weiß ich, worum es geht.'); return true; }
  if (/^(wochenende|bis zum wochenende)$/.test(q)) { q = 'wie lange bis wochenende'; }
  if ((m = q.match(/^(?:kleb|klebe|markier|markiere)\s+(?:einen?\s+|den\s+)?(erledigt|wichtig|idee|offen|warten)(?:[- ]?sticker)?\s+auf\s+(.+)$/))) {
    it = itemByName(m[2]); if (!it) { toast('Worauf soll der Sticker?'); return true; }
    it.stk = cap(m[1]); save(); render(); lastRef = { kind: 'item', id: it.id, label: headingOf(it) }; toast('Sticker „' + it.stk + '“ auf ' + headingOf(it) + '.', { act: undo }); return true;
  }
  if ((m = q.match(/^(?:färbe|färb|mach|mache)\s+(.+?)\s+(gelb|blau|grün|gruen|lila|violett|rosa|rot|weiß|weiss|beige|sand)$/))) {
    it = itemByName(m[1]); if (it && it.type === 'sticky') { it.color = COLW[m[2]]; save(); renderOne(it); lastRef = { kind: 'item', id: it.id, label: headingOf(it) }; toast('Farbe geändert.', { act: undo }); return true; }
    if (it) { toast('Farben gibt es nur für Notizen.'); return true; }
  }
  if ((m = q.match(/^(?:kopier|kopiere|dupliziere|duplizier|verdoppel|verdopple)\s+(.+)$/))) {
    it = itemByName(m[1]); if (!it) { toast('Was soll ich kopieren?'); return true; }
    if (it.type === 'frame') { toast('Bereiche kopiere ich nicht, nur einzelne Objekte darin.'); return true; }
    duplicate([it.id]); toast('Kopie von „' + headingOf(it) + '“ liegt daneben.', { act: undo }); return true;
  }
  if ((m = q.match(/^(?:füge|füg)\s+(?:der\s+|zur\s+)?(?:mindmap\s+)?(.+?)\s+(?:einen?\s+)?(?:neuen?\s+)?(?:zweig|ast)\s+(.+?)\s+(?:hinzu|an)$/)) || (m = q.match(/^(?:neuer|neuen)\s+(?:zweig|ast)\s+(.+?)\s+(?:an|für|in)\s+(?:der\s+|die\s+)?(?:mindmap\s+)?(.+)$/)) && (m = [m[0], m[2], m[1]])) {
    var nd0 = itemByName(m[1]); if (!nd0 || nd0.type !== 'node') { toast('Welche Mindmap? „' + m[1] + '“ finde ich nicht.'); return true; }
    var lb = raw.match(new RegExp('(?:zweig|ast)\\s+(.+?)\\s+(?:hinzu|an|für|in)\\b', 'i')); lb = lb ? lb[1] : m[2];
    nd0.kids = nd0.kids || []; nd0.kids.push({ label: cap(lb).slice(0, 40), go: 'toast:Leerer Zweig. Häng Notizen oder Widgets daran.' }); save(); rs[nd0.id] = []; renderOne(nd0); renderRadials();
    toast('Zweig „' + cap(lb) + '“ an ' + nd0.title + '.', { act: undo }); return true;
  }

  // Was jetzt?
  if (/(was (soll|sollte|kann) ich (als nächstes|jetzt|zuerst)|was (ist|wäre) (jetzt |heute )?(wichtig|dringend)|womit (soll ich )?anfangen|was zuerst|was ist dran|prioritäten)/.test(q)) { nextAction(); return true; }

  // Termine abfragen
  if (!creating && /^(welche|was|wann|hab|habe|zeig|wie|gibt|termine\b|kalender|agenda|und)/.test(q) && /(termine?|was steht|was ist|was liegt|kalender|agenda|was hab ich|was habe ich|hab ich|habe ich)/.test(q) && /(morgen|übermorgen|woche|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|nächste[nr]? termin|als nächstes|demnächst)/.test(q) && !/(erinner|trag|leg|neu|plane|erstell|verschieb|lösch|absag|jeden|um \d|gemacht|erledigt|geschafft|rückblick|war )/.test(q)) {
    if (/nächste[nr]? termin|als nächstes|demnächst/.test(q)) { var nx = upcoming(30)[0]; if (!nx) { toast('In den nächsten 30 Tagen ist kein Termin eingetragen.'); return true; } lastEventRef = nx.e; toast('Nächster Termin: ' + evLine(nx, true) + '.'); return true; }
    if (/woche/.test(q)) { var wl = upcoming(/nächste woche/.test(q) ? 13 : 6 - ((new Date().getDay() + 6) % 7)); if (/nächste woche/.test(q)) wl = wl.filter(function (y) { return y.d >= isoDay(addDays(7 - ((new Date().getDay() + 6) % 7))); }); toast(wl.length ? plural(wl.length, 'Termin', 'Termine') + ': ' + wl.slice(0, 6).map(function (y) { return evLine(y, true); }).join(' · ') + (wl.length > 6 ? ' …' : '') : 'Keine Termine ' + (/nächste/.test(q) ? 'nächste Woche.' : 'mehr diese Woche.'), { ms: 12000 }); return true; }
    var pw = parseWhen(q); if (pw) { var de = eventsOn(pw.day), dt = openTasks().filter(function (y) { return y.t.due === pw.day; }); toast(cap(dayWord(pw.day)) + ': ' + (de.length ? de.map(function (y) { return y.time + ' ' + y.t; }).join(' · ') : 'keine Termine') + (dt.length ? '. Fällig: ' + dt.map(function (y) { return y.t.t; }).join(', ') : '') + '.', { ms: 11000, label: 'Plan machen', act: function () { planDay(pw.day); } }); return true; }
  }

  // Plan für den Tag
  if ((m = q.match(/(?:plan|tagesplan|zeitplan|plane|planen|strukturier)\w*\s+(?:mir\s+)?(?:einen\s+)?(?:plan\s+)?(?:für\s+)?(?:meinen\s+|den\s+)?(heute|morgen|übermorgen|tag|montag|dienstag|mittwoch|donnerstag|freitag)?/)) && /(plan|plane|planen|strukturier)/.test(q) && /(tag|heute|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag)/.test(q) && !/termin|mit /.test(q)) {
    var pd = /übermorgen/.test(q) ? isoDay(addDays(2)) : /morgen/.test(q) ? isoDay(addDays(1)) : (parseWhen(q) || { day: isoDay() }).day; planDay(pd); return true;
  }

  // Aufgaben abfragen und erledigen
  if (/(wie viele|welche|zeig\w*|was sind|liste)\s.*(offene[n]? )?aufgaben|^(offene |meine )?aufgaben\??$|was ist (noch )?offen|was muss ich noch/.test(q) && !/^aufgabe /.test(q)) {
    var ot = openTasks(), od = ot.filter(function (y) { return y.t.due && y.t.due < isoDay(); }).length;
    if (!ot.length) { toast('Keine offenen Aufgaben.'); return true; }
    var ord = ot.slice().sort(function (a, b) { return (a.t.due || '9999').localeCompare(b.t.due || '9999'); });
    toast(plural(ot.length, 'offene Aufgabe', 'offene Aufgaben') + (od ? ', ' + od + ' überfällig' : '') + ': ' + ord.slice(0, 4).map(function (y) { return y.t.t + (y.t.due ? ' (' + dayWord(y.t.due) + ')' : ''); }).join(' · ') + (ot.length > 4 ? ' …' : ''), { ms: 11000, label: 'Zeigen', act: function () { flyToItem(ord[0].list); } });
    return true;
  }
  if (/was (habe|hab) ich heute (erledigt|geschafft|gemacht)|heute erledigt/.test(q)) { var dn = doneToday(); toast(dn.length ? 'Heute erledigt: ' + dn.map(function (y) { return y.t.t; }).join(', ') + '.' : 'Heute ist noch nichts abgehakt.'); return true; }
  var sfx = false;
  if (!creating && ((m = q.match(/^(?:erledige|erledigt|hake|hak|streiche|markiere)\s+(.+?)(?:\s+(?:ab|als erledigt|durch))?$/)) || ((m = q.match(/^(.+?)\s+(?:ist|sind)?\s*(?:erledigt|abgehakt|done)$/)) && (sfx = true)))) {
    var tk = taskByName(m[1].replace(/^(die aufgabe|aufgabe)\s+/, ''), false);
    if (!tk) { var tk2 = taskByName(m[1], true); if (tk2) { toast('„' + tk2.t.t + '“ ist schon erledigt.'); return true; } if (sfx || /^(markiere|streiche)/.test(q)) return false; toast('Welche Aufgabe? „' + m[1] + '“ finde ich nicht.'); return true; }
    tk.t.d = true; tk.t.doneAt = Date.now(); save(); renderOne(tk.list);
    var left = openTasks().length; toast('Erledigt: ' + tk.t.t + '. ' + (left ? 'Noch ' + left + ' offen.' : 'Alles erledigt.'), { act: undo }); return true;
  }
  if ((m = q.match(/^(?:öffne|reaktiviere)\s+(?:die aufgabe\s+)?(.+?)\s+wieder$/))) { var tr = taskByName(m[1], true); if (tr) { tr.t.d = false; delete tr.t.doneAt; save(); renderOne(tr.list); toast('Wieder offen: ' + tr.t.t + '.', { act: undo }); return true; } }

  // Termine ändern
  if (!creating && (m = q.match(/^(?:verschieb|verschiebe)\s+(?:den|das)\s+(?:termin|meeting|call)\s+(.+?)\s+(?:auf|nach)\s+/)) && !eventByName(m[1])) { toast('Welchen Termin? „' + m[1] + '“ finde ich nicht.'); return true; }
  if (!creating && (m = q.match(/^(?:verschieb|verschiebe|leg|lege)\s+(?:den\s+|das\s+)?(?:termin|meeting|call)?\s*(.+?)\s+(?:auf|nach|zu)\s+(.+)$/)) && (e = eventByName(m[1]))) {
    var nw = parseWhen(m[2].replace(/^den\s+/, 'am ')) || parseWhen('am ' + m[2]); if (!nw) { toast('Auf wann? Zum Beispiel „auf Donnerstag 14 Uhr“.'); return true; }
    if (e.rep) { toast('„' + e.t + '“ wiederholt sich. Einzelne Termine einer Serie kann die Testversion noch nicht verschieben.'); return true; }
    e.day = nw.day; if (nw.time) e.time = nw.time; save(); render(); lastEventRef = e;
    var cl = eventsOn(e.day).filter(function (y) { return y !== e && y.time === e.time; });
    toast('Verschoben: ' + e.t + ' auf ' + dayWord(e.day) + ', ' + e.time + ' Uhr.' + (cl.length ? ' Achtung: Da ist schon „' + cl[0].t + '“.' : ''), { act: undo }); return true;
  }
  if ((m = q.match(/^(?:lösch|lösche|entferne|streiche|sag|sage)\s+(?:den\s+)?(?:termin|meeting)\s+(.+?)(?:\s+ab)?$/)) || (m = q.match(/^(?:sag|sage)\s+(?:den\s+)?(.+?)\s+ab$/))) {
    e = eventByName(m[1]); if (!e) { toast('Welchen Termin? „' + m[1] + '“ finde ich nicht.'); return true; }
    confirmDlg('„' + e.t + '“ löschen?', fmtDay(e.day) + ', ' + e.time + ' Uhr' + (e.rep ? ' · wiederkehrend, alle Wiederholungen' : '') + '. Teilnehmer werden nicht benachrichtigt.', 'Löschen').then(function (ok) { if (!ok) return; S.events = S.events.filter(function (y) { return y !== e; }); save(); render(); toast('Termin gelöscht.', { act: undo }); });
    return true;
  }

  // Ideen
  if ((m = raw.match(/^(?:neue\s+)?idee\s*:?\s+(.+)$/i))) { var idn = placeNew({ id: uid(), type: 'sticky', color: 'lilac', text: m[1].trim(), stk: 'Idee', created: Date.now() }); lastRef = { kind: 'item', id: idn.id, label: headingOf(idn) }; toast('Idee notiert.', { act: undo }); return true; }

  // Mindmaps aus Inhalten
  if (/^(?:mindmap|mind map)(?:\s+zu)?\s*$/.test(q) || /^(?:erstelle?|mach|mache|zeichne)\s+(?:mir\s+)?(?:eine\s+)?mind ?map$/.test(q)) {
    askChoice('Mindmap worüber?', 'Ich kann sie aus deinen Inhalten bauen oder leer anlegen.', [
      { label: 'Aufgaben', run: mapFromTasks }, { label: 'Kontakte', run: function () { mapFromContacts(); } }, { label: 'Eigenes Thema …', run: function () { askText('Thema der Mindmap', '', 'z. B. Produktstart').then(function (t) { if (t) ai('mindmap zu ' + t); }); } }
    ]); return true;
  }
 if ((m = q.match(/^mindmap\s+(?:(?:zu|aus|von|über|für)\s+)?(?:den |der |dem |meinen |meine |allen |alle )?(.+?)$/))) {
    var topic = m[1].replace(/\s+mit\s+.*$/, '');
    if (/ mit /.test(m[1])) return false;
    if (/^(aufgaben|todos|to-dos|offenen aufgaben)$/.test(topic)) { mapFromTasks(); return true; }
    if (/^kontakte(n)?$/.test(topic)) { mapFromContacts(); return true; }
    if (/^(notizen|zetteln?)$/.test(topic)) { mapFromNotes(); return true; }
    if ((m = topic.match(/^kontakte(?:n)? (?:von|aus|der|vom) (?:der |dem )?(.+)$/))) { var tm2 = m[1]; mapFromContacts(function (y) { return scoreText(y.event + ' ' + y.firm + ' ' + y.branch, tm2) > 30; }, 'Kontakte ' + cap(tm2)); return true; }
    var fr = itemByName(topic); if (fr && fr.type === 'frame') { mapFromFrame(fr); return true; }
    var pc0 = contactByName(topic); if (pc0 && scoreText(pc0.name, topic) >= 60) { mapFromContact(pc0); return true; }
  }

  // Zusammenfassen
  if ((m = q.match(/^(?:fass|fasse)\s+(?:mir\s+)?(.+?)\s+zusammen$/)) || (m = q.match(/^zusammenfassung\s+(?:von|zu|für|der|des)?\s*(.+)$/))) {
    var st = m[1].replace(/^(die|den|das|meine|meinen|alle)\s+/, '');
    if (/^(notizen|zettel)$/.test(st)) { summarizeNotes(); return true; }
    if (/^(woche|die woche|diese woche)$/.test(st)) { weekReview(); return true; }
    if (/^(aufgaben)$/.test(st)) { return aiPre(raw, 'welche aufgaben'); }
    if (/^(meldungen|nachrichten|inbox)$/.test(st)) { inboxDigest(); return true; }
    it = itemByName(st); c = contactByName(st);
    if (c && (!it || scoreText(c.name, st) >= scoreText(headingOf(it), st))) { toast(summarizeContact(c), { ms: 12000, label: 'Öffnen', act: function () { openPanel('contacts', c.id); } }); return true; }
    if (it && it.type === 'node') { var sn = summarizeNode(it); toast(sn, { ms: 12000, label: 'Als Notiz', act: function () { placeNew({ id: uid(), type: 'sticky', color: 'paper', text: 'Zusammenfassung ' + sn }); } }); return true; }
    if (it && it.type === 'tasks') return aiPre(raw, 'welche aufgaben');
    return false;
  }

  // Meldungen
  if (/(was (hab|habe) ich verpasst|gibt es (was|etwas) neues|was gibt'?s neues|neue meldungen|ungelesene?|neuigkeiten)/.test(q)) { inboxDigest(); return true; }

  // Kontakte: pflegen, anlegen, anrufen, Firma
  if (/(wen|bei wem) (sollte|müsste|könnte) ich (mal )?(wieder |mich )?(anrufen|melden|kontaktieren|schreiben)|wen hab ich lange nicht|kontakte pflegen/.test(q)) {
    var kt = keepInTouch(); if (!kt.length) { toast('Alle Kontakte, die du pflegen willst, sind aktuell.'); return true; }
    toast(kt.slice(0, 3).map(function (y) { return y.name + ' (seit ' + daysSince(y.last || y.date) + ' Tagen)'; }).join(' · '), { label: 'Öffnen', act: function () { openPanel('contacts', kt[0].id); }, ms: 10000 }); return true;
  }
  if ((m = raw.match(/^(?:neuer|neuen|lege?|erstelle?|füge?)\s*(?:einen\s+)?(?:neuen\s+)?kontakt(?:\s+(?:an|hinzu))?\s*:?\s+(.+)$/i)) || (m = raw.match(/^kontakt (?:anlegen|hinzufügen)\s*:?\s+(.+)$/i))) { addContactFromText(m[1]); return true; }
  if (!creating && (m = q.match(/^(?:ruf|rufe)\s+(.+?)\s+an$|^(?:telefonier\w*|videocall)\s+mit\s+(.+)$|^((?:\S+\s?){1,3})\s+anrufen$/)) && !(m[3] && /^(lösch|entfern|zeig|such|find|schieb|verschieb|notiz|aufgabe|benenn|teil|schick)/.test(m[3]))) { c = contactByName(m[1] || m[2] || m[3]); if (c) { openCall(c); return true; } if (m[3]) return false; toast('Wen soll ich anrufen? „' + (m[1] || m[2] || m[3]) + '“ finde ich nicht.'); return true; }
  if ((m = q.match(/^wer (?:arbeitet|ist) (?:bei|von|aus)\s+(.+?)$|^(?:kontakte|leute|personen) (?:bei|von)\s+(?:der\s+)?(.+?)$/))) {
    var fq = m[1] || m[2], ppl = S.contacts.filter(function (y) { return y.firm && scoreText(y.firm, fq) > 40; });
    if (!ppl.length) return false;
    toast(ppl[0].firm + ': ' + ppl.map(function (y) { return y.name + (y.role ? ' (' + y.role + ')' : ''); }).join(', ') + '.', { label: 'Öffnen', act: function () { openPanel('contacts', ppl[0].id); } }); return true;
  }
  if ((m = q.match(/(?:ich (?:habe|hab) (?:gleich|bald|heute|morgen)? ?(?:ein |einen )?(?:meeting|call|termin|gespräch|treffen) mit|bereite?\s+(?:mich\s+)?(?:auf\s+)?(?:den |das |die )?(?:call|meeting|gespräch|termin|treffen)\s+mit)\s+(.+?)(?:\s+vor)?$/))) {
    c = contactByName(m[1]); if (!c) { toast('Mit wem? „' + m[1] + '“ finde ich nicht in deinen Kontakten.'); return true; }
    meetingPrep(c, S.events.find(function (y) { return y.who === c.name && y.day >= isoDay(); })); return true;
  }

  // Massenlöschung: immer nachfragen
  if (/^(lösch|lösche|entferne)\s+(alles|alle objekte|das ganze board|die ganze fläche)$/.test(q)) {
    askChoice('Alles löschen?', 'Das mache ich nicht auf einen Satz hin. Was genau soll weg?', [
      { label: 'Erledigte Aufgaben', run: function () { var n = 0; S.items.forEach(function (l) { if (l.type === 'tasks') { var b = l.tasks.length; l.tasks = l.tasks.filter(function (t) { return !t.d; }); n += b - l.tasks.length; } }); save(); render(); toast(plural(n, 'erledigte Aufgabe', 'erledigte Aufgaben') + ' entfernt.', { act: undo }); } },
      { label: 'Leere Notizen', run: function () { var ids = S.items.filter(function (i) { return i.type === 'sticky' && !(i.text || '').trim(); }).map(function (i) { return i.id; }); if (ids.length) delItems(ids); toast(ids.length ? plural(ids.length, 'leere Notiz', 'leere Notizen') + ' entfernt.' : 'Keine leeren Notizen.', { act: undo }); } }
    ]); return true;
  }
  if ((m = q.match(/^(?:lösch|lösche|entferne)\s+(?:alle\s+)?(erledigten aufgaben|erledigte aufgaben)$/))) { var nn = 0; S.items.forEach(function (l) { if (l.type === 'tasks') { var b2 = l.tasks.length; l.tasks = l.tasks.filter(function (t) { return !t.d; }); nn += b2 - l.tasks.length; } }); save(); render(); toast(plural(nn, 'erledigte Aufgabe', 'erledigte Aufgaben') + ' entfernt.', { act: undo }); return true; }

  // Alle einer Art zeigen
  if ((m = q.match(/^(?:zeig|zeige|wo sind|liste)\s+(?:mir\s+)?(?:alle\s+|meine\s+)(notizen|zettel|bereiche|mindmaps|widgets|fotos|bilder|dateien)$/))) {
    showAllOf({ notizen: 'sticky', zettel: 'sticky', bereiche: 'frame', mindmaps: 'node', widgets: 'widget', fotos: 'image', bilder: 'image', dateien: 'file' }[m[1]]); return true;
  }

  // Export
  if (/^(exportier|exportiere|speichere|sichere|lade)\w*\s+(meine |alle )?kontakte/.test(q)) { exportContacts(); return true; }

  // Timer und Töne
  if (/(stopp|stoppe|stop|halt|pausier|pausiere|beende)\w*\s+(den\s+)?timer|timer\s+(stopp|stoppen|anhalten|aus|pausieren)/.test(q)) {
    var tms = S.items.filter(function (y) { return y.type === 'timer' && y.run; }); if (!tms.length) { toast('Es läuft kein Timer.'); return true; }
    tms.forEach(function (y) { y.left = timerLeft(y); y.run = null; renderOne(y); }); save(); toast('Timer angehalten bei ' + fmtTime(Math.round(tms[0].left)) + '.'); return true;
  }
  if (/^(starte?|stell|stelle|mach|neuer?)\s+(mir\s+)?(einen\s+)?timer$|^timer( starten)?$|^pomodoro$/.test(q)) { var tw0 = placeNew({ id: uid(), type: 'timer', min: 25, left: 1500, run: Date.now() }); flyToItem(tw0); toast('Timer läuft: 25 Minuten. Sag „Timer 10 Minuten“ für eine andere Dauer.', { act: undo }); return true; }
  if (/(fokus|konzentration|musik|töne|rauschen|regen)/.test(q) && /\b(aus|stopp|stoppe|stop|ausschalten|beenden|leiser)\b/.test(q)) { if (focusOn) toggleFocus(focusOn); toast('Fokus-Töne aus.'); return true; }

  // Widgets schließen
  if ((m = q.match(/^(?:schließ|schließe|entferne|weg mit)\s+(?:den |die |das )?(.+?)(?:\s+weg)?$/)) || (m = q.match(/^(.+?)\s+(?:schließen|ausblenden|wegmachen)$/))) {
    if ($('#panel') && !$('#panel').hidden && /^(panel|seitenleiste|fenster|das|es)$/.test(m[1])) { closePanel(); return true; }
    it = itemByName(m[1]); if (it && WNAMES[it.type]) { delItems([it.id]); toast(headingOf(it) + ' von der Fläche genommen.', { act: undo }); return true; }
  }

  // Übersichtlicher
  if (/(übersichtlicher|ordentlicher|aufgeräumter|zu voll|chaos|unordnung)/.test(q)) { tidy(); return true; }

  // Archiv
  if ((m = q.match(/^(?:archiv durchsuchen nach|im archiv (?:nach|suchen)?|such\w* im archiv nach|wo ist (?:der|die|das) (vertrag|angebot|rechnung|beleg)\w*(?: mit| von| für)?)\s*(.*)$/))) {
    var aq = ((m[1] || '') + ' ' + (m[2] || '')).trim(), hitsA = [];
    S.archive.folders.forEach(function (f) { f.files.forEach(function (fl) { var s = scoreText(fl.n, aq); if (s > 12) hitsA.push({ f: f, n: fl.n, s: s }); }); });
    hitsA.sort(function (a, b) { return b.s - a.s; });
    if (!hitsA.length) { toast('Im Archiv finde ich dazu nichts.'); return true; }
    var full = hitsA[0].s >= 40;
    toast((full ? 'Gefunden: ' : 'Nichts genau so. Ähnlich: ') + hitsA.slice(0, 3).map(function (y) { return y.n + ' (' + y.f.name + ')'; }).join(', ') + '.', { label: 'Öffnen', act: function () { openPanel('archive', hitsA[0].f.id); }, ms: 10000 }); return true;
  }

  // Messe
  if (/^ich bin (auf|bei) (der |einer )?(messe|konferenz|kongress|event)/.test(q)) { askChoice('Messe-Modus starten?', 'Dann liegt deine Kontaktkarte als QR bereit, und neue Kontakte bekommen das Ereignis automatisch.', [{ label: 'Messe-Modus starten', run: openMesse }]); return true; }

  // Präsentieren
  if ((m = q.match(/^(?:präsentier\w*|zeig\w* als präsentation|präsentation(?:smodus)?(?: starten)?|vortragen)\s*(?:von\s+|die\s+|den\s+|das\s+)?(.*)$/)) && typeof startPresent === 'function') {
    var pf = m[1] ? itemByName(m[1]) : null; startPresent(pf && pf.type === 'frame' ? pf : null); return true;
  }

  // Tage bis
  if ((m = q.match(/^(?:wie (?:lange|viele tage) (?:noch )?bis|wann ist)\s+(?:zum |zur |an |zu )?(weihnachten|heiligabend|silvester|neujahr|ostern|feierabend|wochenende)/))) {
    var nd = namedDay(m[1]);
    if (nd === 'fa') { var we2 = S.settings.workEnd || 19, nm = new Date(), left2 = we2 * 60 - (nm.getHours() * 60 + nm.getMinutes()); toast(left2 > 0 ? 'Noch ' + Math.floor(left2 / 60) + ' h ' + (left2 % 60) + ' min bis Feierabend (' + we2 + ' Uhr).' : 'Feierabend war schon um ' + we2 + ' Uhr.'); return true; }
    var dd = Math.round((nd - new Date(new Date().setHours(0, 0, 0, 0))) / 864e5);
    toast(dd === 0 ? cap(m[1]) + ' ist heute.' : 'Noch ' + plural(dd, 'Tag', 'Tage') + ' bis ' + cap(m[1]) + ' (' + nd.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + ').'); return true;
  }
  return false;
}

/* Wird kurz vor „nicht verstanden“ gefragt */
function aiLate(raw, q) {
  var words = q.split(' ');
  if (/^(termin|termine)$/.test(q)) { cmdInput('termin '); toast('Wann und worum geht es? Zum Beispiel „Termin Zahnarzt morgen um 10“.'); return true; }
  if (/^(erinnere mich|erinnerung)$/.test(q)) { cmdInput('erinnere mich morgen um 9 an '); toast('Woran soll ich dich erinnern, und wann?'); return true; }
  if (/^(aufgabe|todo)$/.test(q)) { cmdInput('aufgabe '); toast('Was ist zu tun? Mit „morgen“ oder „bis Freitag“ bekommt sie eine Frist.'); return true; }
  if (/^(notiz|zettel)$/.test(q)) { ai('notiz: '); return true; }
  if (/^(mach|tu|mach was|irgendwas|los)$/.test(q)) { nextAction(); return true; }
  var pw = parseWhen(raw);
  if (pw && pw.time && pw.rest && pw.rest.split(' ').length <= 5 && !/[?]/.test(raw)) {
    var who = contactByName(pw.rest), whoOk = who && scoreText(who.name, pw.rest) >= 60;
    ai('termin ' + (whoOk ? 'mit ' + pw.rest + ' ' : pw.rest + ' ') + (pw.day === isoDay() ? 'heute' : 'am ' + fmtShort(pw.day)) + ' um ' + pw.time); return true;
  }
  if (words.length <= 2) {
    var list = findAll(q);
    if (list.length) return chooseRef(list, function (r) { openRef(r); if (r.kind === 'item') toast('Gefunden: ' + r.label); });
  }
  return false;
}

/* Meldungen in einem Satz */
function inboxDigest() {
  var un = S.inbox.filter(function (m) { return !m.read; });
  if (!un.length) { toast('Nichts Neues. Alle Meldungen sind gelesen.'); return; }
  var ur = un.filter(function (m) { return m.urgent; });
  toast(plural(un.length, 'neue Meldung', 'neue Meldungen') + (ur.length ? ', ' + ur.length + ' dringend' : '') + ': ' + un.slice(0, 3).map(function (m) { return m.t; }).join(' · ') + (un.length > 3 ? ' …' : ''), { label: 'Öffnen', act: function () { openPanel('inbox'); }, ms: 11000 });
}

/* Proaktive Vorschläge in der leeren Befehlsleiste */
function proactiveSugg() {
  return suggestions().slice(0, 3).map(function (s) { return { l: s.l, sub: s.sub, run: s.run }; });
}
