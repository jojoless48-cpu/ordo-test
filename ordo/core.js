/* ORDO Testversion · Kern
   Läuft komplett im Browser. Daten liegen nur in diesem Browser (localStorage). */
'use strict';

var KEY = 'ordo-test-v3';
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var uid = function () { return Math.random().toString(36).slice(2, 9); };
var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
function isoDay(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function addDays(n, d) { d = new Date(d || Date.now()); d.setDate(d.getDate() + n); return d; }
function fmtDay(iso) { var p = String(iso).split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
function fmtShort(iso) { var p = String(iso).split('-'); return p[2] + '.' + p[1] + '.'; }
function stamp(d) { d = d || new Date(); return d.toLocaleDateString('de-DE') + ' ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); }
function daysSince(iso) { return Math.floor((Date.now() - new Date(iso + 'T12:00:00').getTime()) / 864e5); }
function initials(n) { return String(n).replace(/^(Dr\.|Prof\.)\s*/, '').split(/\s+/).map(function (p) { return p[0] || ''; }).join('').slice(0, 2).toUpperCase(); }
function uniq(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- Daten ---------------- */
var COLORS = ['sand', 'sky', 'sage', 'lilac', 'rose', 'paper'];
var STICKERS = ['Erledigt', 'Wichtig', 'Idee', 'Offen', 'Warten'];
function seed() {
  var messe = uid(), meet = uid(), t = isoDay(), tasksId = uid();
  return {
    v: 3, role: null, brief: true, tut: false,
    view: { x: 0, y: 0, z: 1 },
    settings: { bg: '#F4F5F6', grid: 'dots', gridSize: 24, snap: false, dark: false, workStart: 8, workEnd: 19, digest: true },
    prefs: { calcAdv: false },
    startOverride: null,
    items: [
      { id: uid(), type: 'today', x: -440, y: -190, vis: 'Nur ich' },
      { id: tasksId, type: 'tasks', x: -150, y: -190, vis: 'Nur ich', tasks: [
        { id: uid(), t: 'Angebot Brandt GmbH nachfassen', d: false, due: t },
        { id: uid(), t: 'Übergabe für Urlaub vorbereiten', d: false, due: isoDay(addDays(3)) },
        { id: uid(), t: 'Reisekosten November', d: true }
      ] },
      { id: uid(), type: 'calc', x: 150, y: -190, vis: 'Nur ich' },
      { id: uid(), type: 'sticky', x: -440, y: 130, color: 'sand', text: 'Idee: Kontaktkarte als QR auf den Messestand drucken', vis: 'Nur ich' },
      { id: uid(), type: 'node', x: -110, y: 270, title: 'Recherche', vis: 'Nur ich', kids: [
        { label: 'Projekte', kids: [{ label: 'Markt Lagerlogistik', go: 'toast:Recherche läuft über eine verbundene KI, nur mit Freigabe. (Testversion)' }, { label: 'Wettbewerb', go: 'toast:Noch leer.' }] },
        { label: 'Neue Anfrage', go: 'cmd:' }
      ] },
      { id: uid(), type: 'node', x: 170, y: 270, title: 'Kunde Nordwerk', vis: 'Team', kids: [
        { label: 'Kontakte', kids: [{ label: 'Dr. Clara Vogt', go: 'contact:Dr. Clara Vogt' }, { label: 'Einkauf-Team', go: 'toast:Einkauf-Team Nordwerk: 3 Personen. (Beispiel)' }] },
        { label: 'Angebote', kids: [{ label: 'Angebot 2027 · Entwurf', go: 'panel:archive' }, { label: 'Angebot 2026', go: 'toast:Angenommen am 02.02.2026. (Beispiel)' }] },
        { label: 'Calls', kids: [{ label: '18.12. · Zusammenfassung', go: 'toast:Nordwerk will das Angebot im Januar besprechen. (Beispiel)' }, { label: 'Neuer Call', go: 'call:' }] },
        { label: 'Notizen', go: 'toast:Noch keine Notizen. Zieh eine Notiz hierher.' }
      ] },
      { id: uid(), type: 'node', x: 470, y: -40, title: 'Claude', vis: 'Nur ich', integ: 'Claude', kids: [
        { label: 'Projekte', kids: [{ label: 'ORDO Konzept', go: 'int:Claude · Projekt „ORDO Konzept“' }, { label: 'Messe-Texte', go: 'int:Claude · Projekt „Messe-Texte“' }] },
        { label: 'Neuer Chat', go: 'int:Claude · Neuer Chat' },
        { label: 'Library', go: 'int:Claude · Library' }
      ] },
      { id: messe, type: 'frame', x: 600, y: -300, w: 640, h: 430, title: 'Messe Brüssel 2026', collapsed: true, grid: 'lines', vis: 'Team', bg: '#F7F8FA' },
      { id: uid(), type: 'sticky', x: 632, y: -250, color: 'sky', text: 'Präsentation: Folien 1–12 fertig', vis: 'Team', parent: messe },
      { id: uid(), type: 'sticky', x: 878, y: -250, color: 'sage', text: 'Ziel: 20 neue Kontakte aus der Industrie', vis: 'Team', parent: messe },
      { id: uid(), type: 'contactsw', x: 632, y: -60, vis: 'Team', filter: { event: 'Messe Brüssel 2026' }, parent: messe },
      { id: uid(), type: 'text', x: 960, y: -40, text: 'Stand B12', vis: 'Team', parent: messe },
      { id: meet, type: 'frame', x: -520, y: 480, w: 560, h: 300, title: 'Team-Meeting 23.12.', collapsed: true, grid: 'none', vis: 'Team', event: 'ev-meet' },
      { id: uid(), type: 'sticky', x: -490, y: 530, color: 'lilac', text: 'Agenda: Q1-Plan, Urlaube, Messe-Rückblick', vis: 'Team', parent: meet },
      { id: uid(), type: 'sticky', x: -270, y: 530, color: 'sand', text: 'Anmerkung (Sara): Budget klären', vis: 'Team', parent: meet }
    ],
    links: [],
    strokes: [],
    events: [
      { id: uid(), day: t, time: '09:30', t: 'Wochenstart mit dem Team' },
      { id: uid(), day: t, time: '11:00', t: 'Call Brandt GmbH', who: 'Max Brandt' },
      { id: uid(), day: t, time: '15:00', t: 'Gespräch Produktdesign' },
      { id: 'ev-meet', day: isoDay(addDays(Math.max(1, 23 - new Date().getDate()))), time: '10:00', t: 'Team-Meeting', frame: 'Team-Meeting 23.12.' }
    ],
    contacts: [
      { id: uid(), name: 'Dr. Clara Vogt', firm: 'Nordwerk AG', role: 'Leitung Einkauf', branch: 'Industrie', kind: 'geschäftlich', event: 'Messe Brüssel 2026', date: '2026-03-14', where: 'Brüssel, Stand B12', email: 'c.vogt@nordwerk.example', phone: '+49 40 555 0101', link: 'linkedin.com/in/beispiel-vogt', tags: ['Kunde'], keep: 30, last: '2026-12-18', notes: [{ d: '14.03.2026', t: 'Interesse an Angebot für 40 Lizenzen.' }, { d: '18.12.2026', t: 'Call: Angebot im Januar besprechen.' }] },
      { id: uid(), name: 'Max Brandt', firm: 'Brandt GmbH', role: 'Geschäftsführer', branch: 'Handel', kind: 'geschäftlich', event: '', date: '2026-09-02', where: 'Hamburg, Netzwerkabend', email: 'max@brandt.example', phone: '+49 40 555 0202', link: '', tags: ['Interessent'], keep: 21, last: '2026-11-10', notes: [{ d: '02.09.2026', t: 'Kennengelernt beim Netzwerkabend. Sucht ein Tool für 12 Leute.' }] },
      { id: uid(), name: 'Jonas Winkler', firm: 'Winkler Technik', role: 'Vertrieb', branch: 'Industrie', kind: 'geschäftlich', event: 'Messe Brüssel 2026', date: '2026-03-15', where: 'Brüssel', email: 'jw@winkler.example', phone: '', link: 'linkedin.com/in/beispiel-winkler', tags: [], keep: 60, last: '2026-09-01', notes: [] },
      { id: uid(), name: 'Sara Kühn', firm: 'Beispiel GmbH', role: 'Personal', branch: 'Intern', kind: 'geschäftlich', event: '', date: '2025-05-01', where: 'Büro', email: 'sara@beispiel.example', phone: '', link: '', tags: ['Team'], keep: 0, last: isoDay(), notes: [] },
      { id: uid(), name: 'Tim Becker', firm: 'Beispiel GmbH', role: 'Entwicklung', branch: 'Intern', kind: 'geschäftlich', event: '', date: '2025-08-01', where: 'Büro', email: 'tim@beispiel.example', phone: '', link: '', tags: ['Team'], keep: 0, last: isoDay(), notes: [] },
      { id: uid(), name: 'Ali Demir', firm: 'Café Hafen', role: 'Inhaber', branch: 'Gastronomie', kind: 'geschäftlich', event: 'Gastro-Treff Hamburg', date: '2026-11-08', where: 'Hamburg', email: 'ali@cafe.example', phone: '', link: '', tags: [], keep: 30, last: '2026-11-08', notes: [{ d: '08.11.2026', t: 'Sucht digitale Speisekarte.' }] },
      { id: uid(), name: 'Mira Schulz', firm: '', role: '', branch: 'Privat', kind: 'privat', event: '', date: '2024-06-20', where: '', email: 'mira@mail.example', phone: '', link: '', tags: [], keep: 0, last: '2026-12-01', notes: [] }
    ],
    card: { name: 'Lena Hartmann', fields: [
      { k: 'Rolle', v: 'Geschäftsführung · Beispiel GmbH', lvl: 1 }, { k: 'LinkedIn', v: 'linkedin.com/in/beispiel', lvl: 1 },
      { k: 'E-Mail', v: 'lena@beispiel.example', lvl: 2 }, { k: 'Durchwahl', v: '+49 40 000000-12', lvl: 3 },
      { k: 'Kalender', v: 'Freie Termine sichtbar', lvl: 3 }, { k: 'Mobil', v: '+49 170 0000000', lvl: 4 }, { k: 'Adresse', v: 'Musterstraße 1, Hamburg', lvl: 4 }
    ] },
    log: [],
    inbox: [],
    muted: {},
    weights: {},
    reminders: [],
    guests: [],
    handovers: [],
    integrations: { Claude: true },
    archive: {
      folders: [
        { id: 'f1', name: 'Verträge', roles: ['Geschäftsführung'], four: true, files: [{ n: 'Vertrag Kessler.pdf', v: 3, keep: '2033' }, { n: 'Mietvertrag Büro.pdf', v: 1, keep: '2036' }] },
        { id: 'f2', name: 'Angebote', roles: ['Geschäftsführung', 'Mitarbeiter:in'], four: false, files: [{ n: 'Angebot Nordwerk 2027 (Entwurf).docx', v: 4, keep: '2033' }, { n: 'Angebot Brandt.docx', v: 2, keep: '2033' }] },
        { id: 'f3', name: 'Personal', roles: ['Geschäftsführung', 'Personal'], four: true, files: [{ n: 'Arbeitsverträge (12)', v: 1, keep: '2036' }] },
        { id: 'f4', name: 'Buchhaltung 2026', roles: ['Geschäftsführung', 'Buchhaltung'], four: false, files: [{ n: 'Belege Dezember (84)', v: 1, keep: '2036' }], temp: { who: 'Steuerkanzlei Wolf', until: '2027-01-31' } }
      ],
      requests: [{ id: 'r1', who: 'Tim Becker', folder: 'Verträge', why: 'Kündigungsfrist Kessler prüfen' }]
    }
  };
}

var S, undoStack = [], redoStack = [], lastSaved = '';
function loadState() {
  try { var raw = localStorage.getItem(KEY); S = raw ? JSON.parse(raw) : seed(); } catch (e) { S = seed(); }
  if (!S || S.v !== 3) S = seed();
  lastSaved = JSON.stringify(S);
}
var saveT, quotaWarned = false;
function save(noUndo) {
  clearTimeout(saveT);
  saveT = setTimeout(function () {
    var now = JSON.stringify(S);
    if (now === lastSaved) return;
    if (!noUndo) { undoStack.push(lastSaved); if (undoStack.length > 40) undoStack.shift(); redoStack = []; }
    lastSaved = now;
    try { localStorage.setItem(KEY, now); } catch (e) { if (!quotaWarned) { quotaWarned = true; toast('Der Speicher im Browser ist voll. Große Fotos oder Dateien löschen.'); } }
  }, 120);
}
function flushSave() { clearTimeout(saveT); var now = JSON.stringify(S); if (now !== lastSaved) { undoStack.push(lastSaved); redoStack = []; lastSaved = now; try { localStorage.setItem(KEY, now); } catch (e) {} } }
function undo() {
  flushSave();
  if (!undoStack.length) { toast('Nichts zum Rückgängigmachen.'); return; }
  redoStack.push(lastSaved); lastSaved = undoStack.pop(); S = JSON.parse(lastSaved);
  try { localStorage.setItem(KEY, lastSaved); } catch (e) {}
  sel = []; rs = {}; render(); renderBadge && renderBadge(); toast('Rückgängig.');
}
function redo() {
  flushSave();
  if (!redoStack.length) return;
  undoStack.push(lastSaved); lastSaved = redoStack.pop(); S = JSON.parse(lastSaved);
  try { localStorage.setItem(KEY, lastSaved); } catch (e) {}
  sel = []; render(); toast('Wiederholt.');
}
function addLog(dest, what, ok) { S.log.unshift({ t: stamp(), d: dest, what: String(what).slice(0, 80), ok: ok }); S.log = S.log.slice(0, 120); save(true); }

/* ---------------- Elemente, Ansicht ---------------- */
var board = $('#board'), world = $('#world'), itemsEl = $('#items'), linksLayer = $('#linksLayer'), inkLayer = $('#inkLayer');
var tool = 'select', sel = [], linkFirst = null, drag = null, penColor = '#1D2B38', penW = 2.4;
function byId(id) { return S.items.find(function (i) { return i.id === id; }); }
function itemEl(id) { return itemsEl.querySelector('[data-id="' + id + '"]'); }
function frameOf(it) { return it && it.parent ? byId(it.parent) : null; }
function isHidden(it) { var f = frameOf(it); return !!(f && f.collapsed); }

function applyView() {
  var v = S.view;
  world.style.transform = 'translate(' + v.x + 'px,' + v.y + 'px) scale(' + v.z + ')';
  var g = S.settings.grid, size = (S.settings.gridSize || 24) * v.z;
  while (size < 12) size *= 2;
  var dark = S.settings.dark, ln = dark ? 'rgba(220,228,236,.08)' : 'rgba(46,66,85,.10)', dt = dark ? 'rgba(220,228,236,.22)' : 'rgba(46,66,85,.30)';
  document.documentElement.style.setProperty('--board-bg', dark ? '#151B21' : S.settings.bg);
  if (g === 'dots') board.style.backgroundImage = 'radial-gradient(circle at 1.5px 1.5px, ' + dt + ' 1.25px, transparent 1.75px)';
  else if (g === 'lines') board.style.backgroundImage = 'linear-gradient(to bottom, ' + ln + ' 1px, transparent 1px)';
  else if (g === 'squares') board.style.backgroundImage = 'linear-gradient(to bottom, ' + ln + ' 1px, transparent 1px), linear-gradient(to right, ' + ln + ' 1px, transparent 1px)';
  else board.style.backgroundImage = 'none';
  board.style.backgroundSize = size + 'px ' + size + 'px';
  board.style.backgroundPosition = v.x + 'px ' + v.y + 'px';
  $('#zoomVal').textContent = Math.round(v.z * 100) + ' %';
}
function screenToWorld(sx, sy) { var r = board.getBoundingClientRect(); return { x: (sx - r.left - S.view.x) / S.view.z, y: (sy - r.top - S.view.y) / S.view.z }; }
function viewCenter() { var r = board.getBoundingClientRect(); return screenToWorld(r.left + r.width / 2, r.top + r.height / 2); }
function zoomAt(f, sx, sy) {
  var r = board.getBoundingClientRect();
  if (sx == null) { sx = r.left + r.width / 2; sy = r.top + r.height / 2; }
  var p = screenToWorld(sx, sy), nz = clamp(S.view.z * f, 0.15, 3);
  S.view.x = sx - r.left - p.x * nz; S.view.y = sy - r.top - p.y * nz; S.view.z = nz;
  applyView(); save(true);
}
var flyAnim, viewHist = [], noHist = false;
function goBack() { var v = viewHist.pop(); if (!v) { goHome(); return; } noHist = true; var r = board.getBoundingClientRect(); flyTo((r.width / 2 - v.x) / v.z, (r.height / 2 - 16 - v.y) / v.z, v.z); noHist = false; }
function flyTo(cx, cy, z) {
  if (!noHist) { viewHist.push({ x: S.view.x, y: S.view.y, z: S.view.z }); if (viewHist.length > 30) viewHist.shift(); }
  var r = board.getBoundingClientRect();
  z = z || 1;
  var tx = r.width / 2 - cx * z, ty = r.height / 2 - cy * z + 16, from = { x: S.view.x, y: S.view.y, z: S.view.z }, t0 = performance.now(), dur = reduceMotion ? 1 : 520;
  cancelAnimationFrame(flyAnim);
  (function step(t) {
    var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    S.view.x = from.x + (tx - from.x) * e; S.view.y = from.y + (ty - from.y) * e; S.view.z = from.z + (z - from.z) * e;
    applyView();
    if (k < 1) flyAnim = requestAnimationFrame(step); else save(true);
  })(t0);
}
function mobile() { return innerWidth < 720; }
function goHome() {
  if (typeof homeHook === 'function' && homeHook()) return;
  if (!mobile()) { flyTo(100, 70, 0.95); return; }
  // Handy: die lose liegenden Widgets lesbar und oben links bündig zeigen
  var bs = S.items.filter(function (i) { return !i.parent && i.type !== 'frame' && i.type !== 'node' && !isHidden(i); }).map(boxOf).filter(Boolean);
  if (!bs.length) { flyTo(-20, 70, 0.55); return; }
  var r = board.getBoundingClientRect(), x0 = Math.min.apply(0, bs.map(function (b) { return b.x; })), y0 = Math.min.apply(0, bs.map(function (b) { return b.y; })), x1 = Math.max.apply(0, bs.map(function (b) { return b.x + b.w; }));
  var z = clamp((r.width - 32) / (x1 - x0), 0.62, 0.9);
  flyTo(x0 + (r.width / 2 - 16) / z, y0 + (r.height / 2 + 16 - 96) / z, z);
}
function boxOf(it) {
  var el = itemEl(it.id); if (!el) return null;
  if (it.type === 'frame') {
    if (it.collapsed) { var t = el.querySelector('.frame-h'); return { x: it.x, y: it.y, w: (t ? t.offsetWidth : 160) + 8, h: t ? t.offsetHeight : 30 }; }
    return { x: it.x, y: it.y - 36, w: it.w, h: it.h + 36 };
  }
  return { x: it.x, y: it.y, w: el.offsetWidth || 200, h: el.offsetHeight || 80 };
}
function fitAll() {
  var bs = S.items.filter(function (i) { return !isHidden(i); }).map(boxOf).filter(Boolean);
  if (!bs.length) return goHome();
  var x0 = Math.min.apply(0, bs.map(function (b) { return b.x; })), y0 = Math.min.apply(0, bs.map(function (b) { return b.y; }));
  var x1 = Math.max.apply(0, bs.map(function (b) { return b.x + b.w; })), y1 = Math.max.apply(0, bs.map(function (b) { return b.y + b.h; }));
  var r = board.getBoundingClientRect(), z = clamp(Math.min((r.width - 120) / (x1 - x0), (r.height - 160) / (y1 - y0)), 0.15, 1.2);
  flyTo((x0 + x1) / 2, (y0 + y1) / 2, z);
}
function flyToItem(it) {
  if (!it) return;
  var f = frameOf(it);
  if (f && f.collapsed) { f.collapsed = false; render(); }
  if (it.type === 'frame') {
    if (it.collapsed) { it.collapsed = false; delete rs[it.id]; render(); }
    var r = board.getBoundingClientRect(), pad = mobile() ? 32 : 200, z = clamp(Math.min(r.width / (it.w + pad), (r.height - 150) / (it.h + pad)), 0.3, 1.2);
    flyTo(it.x + it.w / 2, it.y + it.h / 2, z);
  } else { var b = boxOf(it) || { x: it.x, y: it.y, w: 200, h: 100 }; flyTo(b.x + b.w / 2, b.y + b.h / 2, Math.max(S.view.z, mobile() ? 0.7 : 1)); }
  save(true);
}

/* ---------------- Rendern ---------------- */
var WNAMES = { week: 'Woche', link: 'Link', image: 'Foto', file: 'Datei', today: 'Heute', tasks: 'Aufgaben', calc: 'Taschenrechner', contactsw: 'Kontakte', focus: 'Fokus-Töne', timer: 'Timer' };
function headingOf(k) {
  var t = String(k.title || k.text || k.name || WNAMES[k.type] || 'Objekt').split('\n')[0];
  if (k.type === 'sticky' && t.indexOf(':') > 0 && t.indexOf(':') < 24) t = t.split(':')[0];
  t = t.trim();
  return t.length > 28 ? t.slice(0, 27) + '…' : t;
}
/* Findet der wiederkehrende Termin e an Tag d statt? Einfache Grundregel; serien.js ersetzt sie durch seriesHas (Rhythmen, Ausfälle, Ende) */
function repeatsOn(e, d) { return e.day <= d && (e.rep === 'd' || (e.rep === 'w' && e.wd === new Date(d + 'T12:00:00').getDay())); }
function eventsOn(d) { return S.events.filter(function (e) { return e.rep ? repeatsOn(e, d) : e.day === d; }).sort(function (a, b) { return a.time.localeCompare(b.time); }); }
function kw(d) { d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); var n = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - n); var y = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return Math.ceil(((d - y) / 864e5 + 1) / 7); }
function todayEvents() { return eventsOn(isoDay()); }
function contactList(f) {
  f = f || {};
  return S.contacts.filter(function (c) {
    return (!f.event || c.event === f.event) && (!f.kind || c.kind === f.kind) && (!f.branch || c.branch === f.branch) && (!f.firm || c.firm === f.firm) && (!f.tag || (c.tags || []).indexOf(f.tag) >= 0) &&
      (!f.since || c.date >= f.since);
  }).sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); });
}
function itemHTML(it) {
  var deco = '<button type="button" class="dot-btn" data-dot="1" aria-label="Optionen"><i></i></button><span class="vis">' + esc(it.vis || 'Nur ich') + '</span>' +
    (it.stk ? '<span class="stk">' + esc(it.stk) + '</span>' : '') + '<span class="rs" data-resize="1" aria-hidden="true"></span>';
  var w = it.w ? ' style="width:' + it.w + 'px"' : '';
  switch (it.type) {
    case 'sticky':
      return deco + '<div class="note n-' + esc(it.color || 'sand') + '" data-edit="text" style="' + (it.w ? 'width:' + it.w + 'px;' : '') + 'min-height:' + (it.h || 110) + 'px">' + esc(it.text) + '</div>';
    case 'link':
      return deco + '<button type="button" class="file lnk" data-link="1"' + w + '><span class="file-ext">↗</span><span class="file-n">' + esc(it.title || it.url) + '</span><span class="file-s">' + esc(String(it.url).replace(/^https?:\/\//, '').slice(0, 40)) + '</span></button>';
    case 'text':
      return deco + '<div class="txt" data-edit="text" style="font-size:' + (it.fs || 24) + 'px">' + esc(it.text) + '</div>';
    case 'image':
      return deco + '<figure class="img"' + w + '><img src="' + esc(it.src) + '" alt="' + esc(it.name || 'Foto') + '" draggable="false" width="1000" height="' + Math.round(1000 * (it.ar || 0.75)) + '">' + (it.ocr ? '<figcaption>' + esc(it.ocr.slice(0, 120)) + (it.ocr.length > 120 ? ' …' : '') + '</figcaption>' : '') + '</figure>';
    case 'file':
      return deco + '<button type="button" class="file" data-open="1"' + w + '><span class="file-ext">' + esc((String(it.name).split('.').pop() || 'datei').slice(0, 4).toUpperCase()) + '</span><span class="file-n">' + esc(it.name) + '</span><span class="file-s">' + fmtSize(it.size || 0) + (it.src ? '' : ' · nur Name gespeichert') + '</span></button>';
    case 'node':
      return deco + '<span class="node-t" data-edit="title" style="font-size:' + (it.fs || 16) + 'px">' + esc(it.title) + '</span><div class="radial"></div>';
    case 'frame':
      return '<div class="frame grid-' + esc(it.grid || 'none') + '" style="width:' + it.w + 'px;height:' + it.h + 'px' + (it.bg && !S.settings.dark ? ';background-color:' + esc(it.bg) : '') + '"><div class="frame-grab"></div><span class="frame-resize" data-resize="1" aria-hidden="true"></span></div>' +
        '<div class="frame-h"><div class="radial"></div><button type="button" class="frame-t" data-ftoggle="1" title="Klick: auf/zu · Doppelklick: fixieren">' + esc(it.title) + '</button>' +
        '<button type="button" class="dot-btn" data-dot="1" aria-label="Optionen"><i></i></button>' + (it.stk ? '<span class="stk">' + esc(it.stk) + '</span>' : '') + '</div>';
    case 'today':
      var ev = todayEvents(), rem = S.reminders.filter(function (r) { return !r.done && isoDay(new Date(r.at)) === isoDay(); });
      return deco + '<div class="card"' + w + '><div class="card-h">Heute<span class="muted">' + new Date().toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }) + '</span></div><div class="card-b">' +
        (ev.length ? ev.map(function (e) { return '<div class="row" data-ev="' + e.id + '"><span>' + e.time + '</span>' + esc(e.t) + (e.rep ? ' <i class="rep">↻</i>' : '') + '</div>'; }).join('') : '<p class="muted">Keine Termine.</p>') +
        rem.map(function (r) { return '<div class="row"><span>' + new Date(r.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + '</span>' + esc(r.t) + '</div>'; }).join('') + '</div></div>';
    case 'week':
      var ws0 = new Date(); ws0.setHours(12, 0, 0, 0);
      var wk = []; for (var di = 0; di < 7; di++) { var dd = new Date(ws0); dd.setDate(ws0.getDate() + di); wk.push(isoDay(dd)); }
      return deco + '<div class="card"' + w + '><div class="card-h">Nächste 7 Tage<span class="muted">KW ' + kw(new Date()) + '</span></div><div class="card-b">' +
        wk.map(function (d) { var evs = eventsOn(d), tsk = []; S.items.forEach(function (t) { if (t.type === 'tasks') t.tasks.forEach(function (x) { if (!x.d && x.due === d) tsk.push(x.t); }); });
          return '<div class="row wk' + (d === isoDay() ? ' today' : '') + '"><span>' + new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '') + ' ' + d.slice(8) + '</span><span class="wk-l">' + (evs.length || tsk.length ? evs.map(function (e) { return e.time + ' ' + esc(e.t); }).concat(tsk.map(function (x) { return '◦ ' + esc(x); })).slice(0, 3).join('<br>') : '<i class="muted">frei</i>') + '</span></div>'; }).join('') + '</div></div>';
    case 'tasks':
      var open = it.tasks.filter(function (t) { return !t.d; }).length;
      return deco + '<div class="card"' + w + '><div class="card-h">' + esc(it.title || 'Aufgaben') + '<span class="muted">' + open + ' offen</span></div><div class="card-b">' +
        it.tasks.map(function (t, i) { return '<label class="task' + (t.d ? ' done' : '') + '"><input type="checkbox" data-task="' + i + '"' + (t.d ? ' checked' : '') + '><span>' + esc(t.t) + (t.who ? ' <i class="who">→ ' + esc(t.who.split(' ')[0]) + '</i>' : '') + '</span>' + (t.due && !t.d ? '<em class="' + (t.due < isoDay() ? 'late' : '') + '">' + (t.due === isoDay() ? 'heute' : fmtShort(t.due)) + '</em>' : '') + '</label>'; }).join('') +
        '<input class="add-task" data-newtask="1" placeholder="Aufgabe hinzufügen …" aria-label="Aufgabe hinzufügen"></div></div>';
    case 'calc':
      var adv = it.adv != null ? it.adv : S.prefs.calcAdv, keys = (adv ? ['sin', 'cos', '√', 'x²', '(', ')', '%', 'π'] : []).concat(['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', 'C', '0', ',', '+', '=']);
      return deco + '<div class="card calc"' + w + '><div class="card-h">Rechner<button type="button" class="mini" data-calcadv="1">' + (adv ? 'Einfach' : 'Erweitert') + '</button></div><div class="card-b"><div class="calc-e">' + esc(it.expr ? it.expr.replace(/\*/g, '×').replace(/\//g, '÷') : '') + '</div><div class="calc-d">' + esc(it.disp || '0') + '</div><div class="calc-k">' +
        keys.map(function (k) { return '<button type="button" data-ck="' + k + '" class="' + (/^[÷×−+]$/.test(k) ? 'op' : k === '=' ? 'eq' : /[a-z√²()%π]/.test(k) ? 'fn' : '') + '">' + k + '</button>'; }).join('') + '</div></div></div>';
    case 'contactsw':
      var f = it.filter || {}, list = contactList(f);
      return deco + '<div class="card"' + w + '><div class="card-h">' + esc(it.title || 'Kontakte') + '<span class="muted">' + list.length + '</span></div><div class="card-b">' +
        (list.length ? list.slice(0, 6).map(function (c) { return '<div class="row link" data-contact="' + c.id + '"><span>' + initials(c.name) + '</span>' + esc(c.name) + '</div>'; }).join('') : '<p class="muted">Noch keine Kontakte.</p>') +
        (f.event ? '<p class="fine">Filter: ' + esc(f.event) + '</p>' : '') + '</div></div>';
    case 'timer':
      var left = timerLeft(it);
      return deco + '<div class="card"' + w + '><div class="card-h">Timer<span class="muted">' + (it.run ? 'läuft' : it.left === 0 ? 'fertig' : '') + '</span></div><div class="card-b"><div class="calc-d timer-d" data-timer="' + it.id + '">' + fmtTime(left) + '</div>' +
        '<div class="seg3">' + [5, 15, 25, 50].map(function (m) { return '<button type="button" data-tset="' + m + '"' + (it.min === m ? ' class="is-on"' : '') + '>' + m + '</button>'; }).join('') + '</div>' +
        '<div class="btn-row"><button type="button" class="btn btn-dark btn-s" data-trun="1">' + (it.run ? 'Pause' : 'Start') + '</button><button type="button" class="btn btn-ghost btn-s" data-treset="1">Zurück</button></div></div></div>';
    case 'focus':
      return deco + '<div class="card"' + w + '><div class="card-h">Fokus-Töne<span class="muted">' + (focusOn ? 'an' : '') + '</span></div><div class="card-b"><div class="seg3">' +
        [['rain', 'Regen'], ['brown', 'Rauschen'], ['cafe', 'Café']].map(function (x) { return '<button type="button" data-focus="' + x[0] + '"' + (focusOn === x[0] ? ' class="is-on"' : '') + '>' + x[1] + '</button>'; }).join('') +
        '</div><p class="fine">Wird im Browser erzeugt. Nichts wird geladen.</p></div></div>';
  }
  return '';
}
function fmtSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
function fmtTime(s) { s = Math.max(0, Math.round(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
function timerLeft(it) { var total = (it.min || 25) * 60; if (it.run) return Math.max(0, it.left - (Date.now() - it.run) / 1000); return it.left != null ? it.left : total; }

function render() {
  var order = S.items.filter(function (i) { return i.type === 'frame'; }).concat(S.items.filter(function (i) { return i.type !== 'frame'; }));
  itemsEl.innerHTML = order.map(function (it) {
    var cls = 'it k-' + it.type + (it.type === 'frame' ? ' frame-it' + (it.collapsed ? ' collapsed' : '') : '') + (isHidden(it) ? ' hidden-in-frame' : '') +
      (sel.indexOf(it.id) >= 0 ? ' selected' : '') + (it.pinned ? ' pinned' : '') + (it.locked ? ' locked' : '') + (linkFirst && linkFirst.id === it.id ? ' link-a' : '');
    return '<div class="' + cls + '" data-id="' + it.id + '" style="left:' + it.x + 'px;top:' + it.y + 'px">' + itemHTML(it) + '</div>';
  }).join('');
  renderLinks(); renderInk(); applyView(); renderRadials(true);
}
function renderOne(it) {
  var el = itemEl(it.id); if (!el) return render();
  el.innerHTML = itemHTML(it); renderRadials(true);
}
function center(it) { var b = boxOf(it) || { x: it.x, y: it.y, w: 0, h: 0 }; return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }
function renderLinks(extra) {
  var out = S.links.map(function (l) {
    var a = byId(l.a), b = byId(l.b);
    if (!a || !b || isHidden(a) || isHidden(b)) return '';
    return edgeLine(a, b, '');
  }).join('');
  if (extra) out += extra;
  linksLayer.innerHTML = out;
}
function edgeLine(a, b, cls) {
  var ba = boxOf(a), bb = boxOf(b); if (!ba || !bb) return '';
  var ca = { x: ba.x + ba.w / 2, y: ba.y + ba.h / 2 }, cb = { x: bb.x + bb.w / 2, y: bb.y + bb.h / 2 };
  var s0 = edgePoint(ca.x, ca.y, ba.w + 8, ba.h + 8, cb.x, cb.y), s1 = edgePoint(cb.x, cb.y, bb.w + 8, bb.h + 8, ca.x, ca.y);
  if (Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) < 12) return '';
  var mx = (s0[0] + s1[0]) / 2, my = (s0[1] + s1[1]) / 2 - Math.abs(s0[0] - s1[0]) * 0.06;
  return '<path' + (cls ? ' class="' + cls + '"' : '') + ' d="M' + (s0[0] + 5000).toFixed(1) + ' ' + (s0[1] + 5000).toFixed(1) + ' Q' + (mx + 5000).toFixed(1) + ' ' + (my + 5000).toFixed(1) + ' ' + (s1[0] + 5000).toFixed(1) + ' ' + (s1[1] + 5000).toFixed(1) + '"/>';
}
function renderInk() { inkLayer.innerHTML = S.strokes.map(function (s, i) { return '<path data-s="' + i + '" d="' + pathD(s.p || s) + '" style="stroke:' + (s.c || '#1D2B38') + ';stroke-width:' + (s.w || 2.4) + '"/>'; }).join(''); }
function pathD(pts) {
  if (pts.length < 3) return pts.map(function (p, i) { return (i ? 'L' : 'M') + (p[0] + 5000) + ' ' + (p[1] + 5000); }).join(' ');
  var d = 'M' + (pts[0][0] + 5000) + ' ' + (pts[0][1] + 5000);
  for (var i = 1; i < pts.length - 1; i++) { var mx = (pts[i][0] + pts[i + 1][0]) / 2 + 5000, my = (pts[i][1] + pts[i + 1][1]) / 2 + 5000; d += ' Q' + (pts[i][0] + 5000) + ' ' + (pts[i][1] + 5000) + ' ' + mx.toFixed(1) + ' ' + my.toFixed(1); }
  return d;
}

/* ---------------- Rückmeldung ---------------- */
var toastT, toastFn = null;
function toast(msg, opt) {
  opt = opt || {};
  var t = $('#toast'); $('#toastText').textContent = msg; t.hidden = false;
  var a = $('#toastAct'); toastFn = opt.act || null; a.hidden = !toastFn; a.textContent = opt.label || 'Rückgängig';
  if (typeof say === 'function' && speakBack) { say(msg); speakBack = false; }
  clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, opt.ms || (toastFn ? 6000 : Math.min(7000, 2600 + msg.length * 30)));
}
$('#toastAct').addEventListener('click', function () { var f = toastFn; $('#toast').hidden = true; if (f) f(); });
function hint(msg) { $('#hint').textContent = msg || ''; }
var speakBack = false;

/* ---------------- Dialoge (statt Browser-Fenster) ---------------- */
var dlgResolve = null;
function dialog(title, html, buttons) {
  return new Promise(function (res) {
    if (dlgResolve) dlgResolve(null);
    dlgResolve = res;
    $('#dlgTitle').textContent = title; $('#dlgBody').innerHTML = html || '';
    $('#dlgActs').innerHTML = buttons.map(function (b, i) { return '<button type="button" class="btn ' + (b.dark ? 'btn-dark' : 'btn-ghost') + '" data-dv="' + i + '">' + esc(b.label) + '</button>'; }).join('');
    $('#dlg').hidden = false;
    var inp = $('#dlgBody input, #dlgBody select');
    setTimeout(function () { (inp || $('#dlgActs .btn-dark') || $('#dlgActs button')).focus(); if (inp && inp.select) inp.select(); }, 20);
    $('#dlgActs').onclick = function (e) { var b = e.target.closest('[data-dv]'); if (!b) return; finish(buttons[+b.getAttribute('data-dv')].value); };
    $('#dlgBody').onkeydown = function (e) { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); var d = buttons.find(function (b) { return b.dark; }); finish(d ? d.value : null); } };
    function finish(v) {
      var vals = {}; $$('#dlgBody [name]').forEach(function (x) { if (x.type === 'radio' && !x.checked) return; vals[x.name] = x.type === 'checkbox' ? x.checked : x.value; });
      $('#dlg').hidden = true; var r = dlgResolve; dlgResolve = null; if (r) r(v === null ? null : { v: v, f: vals });
    }
  });
}
$('#dlg').addEventListener('click', function (e) { if (e.target.id === 'dlg' && dlgResolve) { $('#dlg').hidden = true; var r = dlgResolve; dlgResolve = null; r(null); } });
function askText(title, value, ph) {
  return dialog(title, '<label class="field"><input name="t" value="' + esc(value || '') + '" placeholder="' + esc(ph || '') + '"></label>', [{ label: 'Abbrechen', value: null }, { label: 'OK', value: 1, dark: true }])
    .then(function (r) { return r && r.f.t.trim() ? r.f.t.trim() : null; });
}
function confirmDlg(title, text, yes) {
  return dialog(title, '<p class="muted">' + esc(text) + '</p>', [{ label: 'Abbrechen', value: null }, { label: yes || 'OK', value: 1, dark: true }]).then(function (r) { return !!r; });
}

/* ---------------- Schleuse (alles nach außen) ---------------- */
var gateCb = null;
function openGate(o) {
  gateCb = o;
  $('#gateTitle').textContent = o.title || 'Das würde ORDO nach außen geben';
  $('#gateBody').innerHTML = (o.dests ? '<label class="field">Ziel<select id="gateDest">' + o.dests.map(function (d) { return '<option>' + esc(d) + '</option>'; }).join('') + '</select></label>' : '') +
    '<div class="gate-box"><div><b>Inhalt</b>' + esc(o.what) + '</div><div><b>Nicht enthalten</b>' + esc(o.notIn || 'Keine Kontakte, keine anderen Notizen, keine Dateien.') + '</div><div><b>Sichtbar für</b>' + esc(o.who || 'die Empfänger') + '</div>' + (o.until ? '<div><b>Gültig bis</b>' + esc(o.until) + '</div>' : '') + '</div>';
  $('#gate').hidden = false; setTimeout(function () { $('#gateNo').focus(); }, 20);
}
function closeGate(ok) {
  var o = gateCb; gateCb = null; if (!o) return;
  var dest = ($('#gateDest') || {}).value || o.dest || o.title || 'Freigabe';
  $('#gate').hidden = true;
  addLog(dest, o.what, ok);
  if (ok && o.onYes) o.onYes(dest);
  toast(ok ? (o.okMsg || 'Freigegeben und protokolliert. (Testversion: nichts gesendet)') : 'Nicht freigegeben. Nichts hat den Account verlassen.');
  if (typeof refreshPanel === 'function') refreshPanel('security');
}
$('#gateYes').addEventListener('click', function () { closeGate(true); });
$('#gateNo').addEventListener('click', function () { closeGate(false); });
$('#gate').addEventListener('click', function (e) { if (e.target.id === 'gate') closeGate(false); });
function shareItem(it, dest) {
  if (!it) { toast('Erst etwas auswählen.'); return; }
  openGate({ what: '„' + headingOf(it) + '“' + (it.type === 'frame' ? ' (nur der Bereich)' : ''), dests: dest ? [dest] : ['LinkedIn', 'E-Mail', 'Teams', 'Slack'], who: 'die Empfänger auf der gewählten Plattform', notIn: it.type === 'frame' ? 'Nur die Inhalte dieses Bereichs. Keine Kontaktdaten daraus.' : null });
}

/* ---------------- Mindmap: rundum, oben links beginnend, im Uhrzeigersinn ---------------- */
var rs = {}, swipe = null, swipeEnd = 0, clickT, hoverT, NS = 'http://www.w3.org/2000/svg';
function treeOf(it) {
  if (it.type === 'node') return it.kids || [];
  if (it.type === 'frame') {
    var kids = S.items.filter(function (k) { return k.parent === it.id; }).map(function (k) {
      var n = { label: headingOf(k), go: 'item:' + k.id };
      if (k.type === 'contactsw') n.kids = contactList(k.filter).slice(0, 6).map(function (c) { return { label: c.name, go: 'contact:' + c.name }; });
      if (k.type === 'tasks') n.kids = k.tasks.filter(function (t) { return !t.d; }).slice(0, 6).map(function (t) { return { label: t.t.length > 26 ? t.t.slice(0, 25) + '…' : t.t, go: 'item:' + k.id }; });
      if (n.kids && !n.kids.length) delete n.kids;
      return n;
    });
    if (it.summary) kids.push({ label: 'Zusammenfassung', go: 'toast:' + it.summary });
    return kids;
  }
  return [];
}
function nodeAt(it, key) { var list = treeOf(it), n = null; String(key).split('.').forEach(function (i) { n = list && list[+i]; list = n && n.kids; }); return n; }
function radialLayout(tree, path, fs) {
  var out = [], base = 112 * clamp((fs || 16) / 16, 0.8, 2);
  (function place(list, depth, ox, oy, ang, prefix) {
    var n = list.length; if (!n) return;
    var R = depth === 0 ? Math.max(base, n * 25) : base * (n > 1 ? 1.2 : 1), ai = path[depth];
    var hasActive = ai !== undefined && list[ai] && list[ai].kids && list[ai].kids.length;
    var spread = Math.min(190, (n - 1) * 64);
    list.forEach(function (k, i) {
      var a = depth === 0 ? -135 + i * 360 / n : (n === 1 ? ang : ang - spread / 2 + i * spread / (n - 1));
      var r = a * Math.PI / 180, x = ox + R * Math.cos(r) * 1.15, y = oy + R * Math.sin(r) * 0.8, key = prefix + i;
      out.push({ cnt: k.kids ? k.kids.length : 0, key: key, label: k.label, x: x, y: y, px: ox, py: oy, a: a, R: R, depth: depth, pkey: prefix ? prefix.slice(0, -1) : '', gone: hasActive && i !== ai, act: hasActive && i === ai, more: !!(k.kids && k.kids.length), ref: !!k.ref, ord: i });
      if (hasActive && i === ai) place(k.kids, depth + 1, x, y, a, key + '.');
    });
  })(tree, 0, 0, 0, -135, '');
  return out;
}
function renderRadials(instant) {
  board.classList.toggle('focusing', Object.keys(rs).some(function (id) { var o = byId(id); return o && !o.pinned && !(o.type === 'frame' && !o.collapsed) && treeOf(o).length; }));
  S.items.forEach(function (it) {
    var el = itemEl(it.id), host = el && el.querySelector('.radial');
    if (!host) return;
    var open = (rs[it.id] !== undefined || it.pinned) && !(it.type === 'frame' && !it.collapsed) && !isHidden(it);
    var list = open ? radialLayout(treeOf(it), rs[it.id] || it.rpath || [], it.fs) : [];
    el.classList.toggle('r-open', !!(open && list.length > 0));
    var svg = host.querySelector('svg');
    if (!svg) { svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'rlines'); host.appendChild(svg); }
    var seen = {};
    list.forEach(function (n) {
      seen[n.key] = 1;
      var b = host.querySelector('button[data-k="' + n.key + '"]'), l = svg.querySelector('path[data-k="' + n.key + '"]');
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.className = 'rk' + (instant ? ' noanim' : ''); b.setAttribute('data-k', n.key);
        b.style.setProperty('--i', n.ord); host.appendChild(b);
        l = document.createElementNS(NS, 'path'); l.setAttribute('data-k', n.key); l.setAttribute('pathLength', '1'); l.style.setProperty('--i', n.ord); if (instant) l.setAttribute('class', 'noanim'); svg.appendChild(l);
      }
      [b, l].forEach(function (x) { clearTimeout(x._t); x.classList.remove('bye'); x.classList.toggle('gone', !!n.gone); });
      b.textContent = n.label;
      b.style.setProperty('--x', n.x.toFixed(1) + 'px'); b.style.setProperty('--y', n.y.toFixed(1) + 'px');
      b.style.setProperty('--px', n.px.toFixed(1) + 'px'); b.style.setProperty('--py', n.py.toFixed(1) + 'px');
      b.classList.toggle('act', !!n.act); b.classList.toggle('more', !!n.more); b.classList.toggle('ref', !!n.ref); if (n.cnt) b.setAttribute('data-n', n.cnt); else b.removeAttribute('data-n');
    });
    if (list.length) { fitRadial(it, el, host, svg, list); if (!instant) keepVisible(list, it, el); }
    $$('[data-k]', host).forEach(function (x) {
      if (!seen[x.getAttribute('data-k')] && !x.classList.contains('bye')) { x.classList.add('bye'); x._t = setTimeout(function () { x.remove(); }, 230); }
    });
  });
}
function keepVisible(list, it, el) {
  var r = board.getBoundingClientRect(), top = r.top + 70, bot = r.bottom - (mobile() ? 80 : 20), left = r.left + (mobile() ? 10 : 70), right = r.right - 12;
  var host = el.querySelector('.radial'), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, hr = host.getBoundingClientRect();
  list.forEach(function (n) { if (n.gone) return; var b = host.querySelector('button[data-k="' + n.key + '"]'); if (!b) return; var x = hr.left + parseFloat(b.style.getPropertyValue('--x')) * S.view.z, y = hr.top + parseFloat(b.style.getPropertyValue('--y')) * S.view.z, w = b.offsetWidth * S.view.z / 2, h = b.offsetHeight * S.view.z / 2; x0 = Math.min(x0, x - w); x1 = Math.max(x1, x + w); y0 = Math.min(y0, y - h); y1 = Math.max(y1, y + h); });
  var dx = x0 < left ? left - x0 : x1 > right ? right - x1 : 0, dy = y0 < top ? top - y0 : y1 > bot ? bot - y1 : 0;
  if (!dx && !dy) return;
  if (swipe) { swipe.x += dx; swipe.y += dy; }
  var from = { x: S.view.x, y: S.view.y }, t0 = performance.now(), dur = reduceMotion ? 1 : 320;
  (function step(t) { var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); S.view.x = from.x + dx * e; S.view.y = from.y + dy * e; applyView(); if (k < 1) requestAnimationFrame(step); else save(true); })(t0);
}
/* Beschriftungen weichen allem aus; Linien enden am Rand der Schrift, nie darüber */
function edgePoint(cx, cy, w, h, tx, ty) {
  var dx = tx - cx, dy = ty - cy; if (!dx && !dy) return [cx, cy];
  var sx = (w / 2 + 6) / Math.abs(dx || 1e-9), sy = (h / 2 + 5) / Math.abs(dy || 1e-9), k = Math.min(sx, sy, 1);
  return [cx + dx * k, cy + dy * k];
}
function fitRadial(it, el, host, svg, list) {
  var anchor = it.type === 'frame' ? el.querySelector('.frame-t') : el.querySelector('.node-t');
  var aw = anchor ? anchor.offsetWidth : 120, ah = anchor ? anchor.offsetHeight : 28;
  var ox = it.x + (it.type === 'frame' ? (el.querySelector('.frame-h').offsetWidth / 2) : aw / 2), oy = it.y + (it.type === 'frame' ? el.querySelector('.frame-h').offsetHeight / 2 : ah / 2);
  var obs = S.items.filter(function (o) { return o.id !== it.id && !isHidden(o) && !(it.type === 'frame' && o.parent === it.id); }).map(boxOf).filter(Boolean)
    .map(function (b) { return { x: b.x - ox, y: b.y - oy, w: b.w, h: b.h }; });
  var placed = [{ x: -aw / 2, y: -ah / 2, w: aw, h: ah }], pos = { '': { x: 0, y: 0, w: aw, h: ah } };
  function hit(a, b) { return a.x < b.x + b.w + 8 && a.x + a.w + 8 > b.x && a.y < b.y + b.h + 6 && a.y + a.h + 6 > b.y; }
  list.forEach(function (n) {
    var b = host.querySelector('button[data-k="' + n.key + '"]'), l = svg.querySelector('path[data-k="' + n.key + '"]');
    if (!b) return;
    var w = b.offsetWidth || n.label.length * 7 + 20, h = b.offsetHeight || 26, par = pos[n.pkey] || pos[''];
    var best = null;
    if (!n.gone) {
      var mults = [1, 1.22, 1.45, 1.75, 2.1, 2.6], offs = [0, 14, -14, 28, -28, 42, -42, 60, -60];
      for (var m = 0; m < mults.length && !best; m++) for (var o = 0; o < offs.length; o++) {
        var a = (n.a + offs[o]) * Math.PI / 180, R = n.R * mults[m];
        var cx = par.x + R * Math.cos(a) * 1.15, cy = par.y + R * Math.sin(a) * 0.8;
        var box = { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
        if (!placed.some(function (q) { return hit(box, q); }) && !obs.some(function (q) { return hit(box, q); })) { best = { x: cx, y: cy }; break; }
      }
    }
    if (!best) best = { x: n.x - n.px + par.x, y: n.y - n.py + par.y };
    if (!n.gone) placed.push({ x: best.x - w / 2, y: best.y - h / 2, w: w, h: h });
    pos[n.key] = { x: best.x, y: best.y, w: w, h: h };
    b.style.setProperty('--x', best.x.toFixed(1) + 'px'); b.style.setProperty('--y', best.y.toFixed(1) + 'px');
    b.style.setProperty('--px', par.x.toFixed(1) + 'px'); b.style.setProperty('--py', par.y.toFixed(1) + 'px');
    var s0 = edgePoint(par.x, par.y, par.w, par.h, best.x, best.y), s1 = edgePoint(best.x, best.y, w, h, par.x, par.y);
    var mx = (s0[0] + s1[0]) / 2, my = (s0[1] + s1[1]) / 2, nx = -(s1[1] - s0[1]) * 0.12, ny = (s1[0] - s0[0]) * 0.12;
    l.setAttribute('d', 'M' + s0[0].toFixed(1) + ' ' + s0[1].toFixed(1) + ' Q' + (mx + nx).toFixed(1) + ' ' + (my + ny).toFixed(1) + ' ' + s1[0].toFixed(1) + ' ' + s1[1].toFixed(1));
  });
}
function activate(id, key) {
  var it = byId(id); if (!it) return;
  var path = key === '' ? [] : String(key).split('.').map(Number), list = treeOf(it), valid = [];
  for (var d = 0; d < path.length; d++) { var n = list[path[d]]; if (n && n.kids && n.kids.length) { valid.push(path[d]); list = n.kids; } else break; }
  var changed = false;
  Object.keys(rs).forEach(function (o) { if (o !== id) { var oi = byId(o); if (!oi || !oi.pinned) { delete rs[o]; changed = true; } } });
  if (!rs[id] || rs[id].join('.') !== valid.join('.')) { rs[id] = valid; changed = true; if (it.pinned) { it.rpath = valid; save(true); } }
  if (changed) renderRadials();
}
function togglePin(it) {
  it.pinned = !it.pinned;
  if (it.pinned) { if (it.type === 'frame') it.collapsed = false; else it.rpath = rs[it.id] || []; toast('Fixiert. Bleibt offen, bis du wieder doppelklickst.'); }
  else { if (it.type !== 'frame') rs[it.id] = it.rpath || []; delete it.rpath; toast('Gelöst. Schließt sich beim nächsten Klick daneben.'); }
  save(); render();}
function applyFrameState(f) {
  var el = itemEl(f.id); if (el) el.classList.toggle('collapsed', !!f.collapsed);
  S.items.forEach(function (k) { if (k.parent === f.id) { var ke = itemEl(k.id); if (ke) ke.classList.toggle('hidden-in-frame', f.collapsed); } });
  renderLinks();
}
/* Klick daneben schließt Offenes, außer Fixiertes */
document.addEventListener('pointerdown', function (e) {
  if (e.target.closest('.top, .dock, .panel, .call, .messe, .modal-bg, .zoom-val, .menu, .tour, .toast')) return;
  var itEl = e.target.closest('.it'), hit = itEl && itEl.getAttribute('data-id'), changed = false;
  Object.keys(rs).forEach(function (id) { var it = byId(id); if (id !== hit && (!it || !it.pinned)) { delete rs[id]; changed = true; } });
  var p = screenToWorld(e.clientX, e.clientY), fch = false;
  S.items.forEach(function (f) {
    if (f.type !== 'frame' || f.collapsed || f.pinned || f.id === hit || f.keepOpen) return;
    if (!(p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y - 44 && p.y <= f.y + f.h)) { f.collapsed = true; applyFrameState(f); fch = true; }
  });
  if (fch) save();
  if (changed || fch) renderRadials();
}, true);
itemsEl.addEventListener('pointerover', function (e) {
  if (e.pointerType !== 'mouse' || (tool !== 'select' && tool !== 'link') || (drag && drag.kind !== 'move')) return;
  var itEl = e.target.closest('.it'); if (!itEl) return;
  var id = itEl.getAttribute('data-id'), it = byId(id); if (!it) return;
  var rk = e.target.closest('.rk');
  clearTimeout(hoverT);
  if (rk) { activate(id, rk.getAttribute('data-k')); return; }
  if (e.target.closest('.node-t') || (it.type === 'frame' && it.collapsed && e.target.closest('.frame-t'))) {
    if (rs[id] !== undefined) activate(id, '');
    else hoverT = setTimeout(function () { activate(id, ''); }, 110);
  }
  showRel(it);
});
itemsEl.addEventListener('pointerout', function (e) {
  if (!e.relatedTarget || !e.target.closest('.it') || e.target.closest('.it') !== (e.relatedTarget.closest && e.relatedTarget.closest('.it'))) { clearTimeout(hoverT); clearTimeout(relT); if (relShown) { relShown = null; clearRel(); } }
});

/* ---------------- Automatische Verknüpfungen (beim Hovern sichtbar) ---------------- */
function textOf(it) {
  if (!it) return '';
  var t = [it.title, it.text, it.name, it.ocr].filter(Boolean).join(' ');
  if (it.type === 'tasks') t += ' ' + it.tasks.map(function (x) { return x.t; }).join(' ');
  if (it.type === 'node') (function walk(l) { (l || []).forEach(function (k) { t += ' ' + k.label; walk(k.kids); }); })(it.kids);
  return t.toLowerCase();
}
function keyWords(s) { return uniq(String(s).toLowerCase().replace(/[^a-zäöüß0-9 ]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 3 && ['gmbh', 'beispiel', 'neue', 'alle', 'für', 'nach', 'über', 'oder', 'eine', 'einen', 'der', 'die', 'das'].indexOf(w) < 0; })); }
function relations(it) {
  var out = [], tx = textOf(it), seenIds = {};
  function add(kind, ref, label, why) { var k = kind + ref; if (seenIds[k]) return; seenIds[k] = 1; out.push({ kind: kind, ref: ref, label: label, why: why }); }
  S.links.forEach(function (l) { var o = l.a === it.id ? l.b : l.b === it.id ? l.a : null; if (o && byId(o)) add('item', o, headingOf(byId(o)), 'verknüpft'); });
  S.items.forEach(function (n) { if (n.type !== 'node') return; (function walk(l, path) { (l || []).forEach(function (k) { if (k.ref === it.id) add('item', n.id, n.title + (path ? ' › ' + path : ''), 'hängt an Zweig'); walk(k.kids, (path ? path + ' › ' : '') + k.label); }); })(n.kids, ''); });
  if (it.att) S.items.forEach(function (n) { if (n.type === 'node' && it.att.indexOf(n.title) === 0) add('item', n.id, it.att, 'hängt an Zweig'); });
  S.contacts.forEach(function (c) {
    var last = c.name.split(' ').slice(-1)[0].toLowerCase(), firm = (c.firm || '').toLowerCase().replace(/ (gmbh|ag|technik)$/, '');
    if ((last.length > 3 && tx.indexOf(last) >= 0) || (firm.length > 3 && tx.indexOf(firm) >= 0) || (it.type === 'frame' && c.event === it.title)) add('contact', c.id, c.name, c.event === it.title ? 'Kontakt aus diesem Ereignis' : 'wird erwähnt');
  });
  var kw = keyWords(tx);
  if (kw.length) S.items.forEach(function (o) {
    if (o.id === it.id || o.parent === it.id || it.parent === o.id) return;
    var ot = textOf(o); if (!ot) return;
    var hit = kw.filter(function (w) { return ot.indexOf(w) >= 0; }).concat(keyWords(ot).filter(function (w) { return tx.indexOf(w) >= 0 && kw.indexOf(w) < 0; }));
    if (hit.length && (o.type === 'frame' || o.type === 'node' || hit.length > 1 || hit[0].length > 5)) add('item', o.id, headingOf(o), 'gleiches Thema: ' + hit.slice(0, 2).join(', '));
  });
  if (it.parent && byId(it.parent)) add('item', it.parent, byId(it.parent).title, 'liegt in diesem Bereich');
  return out.slice(0, 8);
}
var relT, relShown = null;
function clearRel() { $$('.it.is-rel').forEach(function (e) { e.classList.remove('is-rel'); }); }
function showRel(it) {
  if (relShown === it.id || drag) return;
  clearTimeout(relT);
  relT = setTimeout(function () {
    relShown = it.id;
    // Keine Linien quer über die Fläche: verwandte Objekte leuchten nur leise auf
    clearRel();
    relations(it).forEach(function (r) { if (r.kind !== 'item') return; var o = byId(r.ref); if (!o || isHidden(o)) return; var el = itemEl(o.id); if (el) el.classList.add('is-rel'); });
  }, 450);
}

/* ---------------- Überlappen verhindern ---------------- */
var GAP = 16;
function hits(a, b) { return a.x < b.x + b.w + 36 && a.x + a.w + 36 > b.x && a.y < b.y + b.h + 26 && a.y + a.h + 26 > b.y; }
function obstaclesFor(it, ignore, withParent) {
  ignore = ignore || [];
  return S.items.filter(function (o) {
    if (o.id === it.id || ignore.indexOf(o.id) >= 0 || isHidden(o)) return false;
    if (it.type === 'frame') return o.type === 'frame' || o.parent !== it.id;
    if (o.type === 'frame') return withParent || o.id !== it.parent;
    return true;
  }).map(boxOf).filter(Boolean);
}
function settle(it, ignore) {
  var b = boxOf(it); if (!b) return false;
  var obs = obstaclesFor(it, ignore);
  if (!obs.some(function (o) { return hits(b, o); })) return false;
  var obs2 = it.parent ? obstaclesFor(it, ignore, true) : obs;
  var best = null, inside = !!it.parent;
  for (var pass = 0; pass < 2 && !best; pass++, inside = false)
  for (var r = 1; r < 70 && !best; r++) {
    var cands = [], d = r * 12;
    for (var k = -r; k <= r; k++) { cands.push([k * 12, -d], [k * 12, d], [-d, k * 12], [d, k * 12]); }
    cands.sort(function (p, q) { return (p[0] * p[0] + p[1] * p[1]) - (q[0] * q[0] + q[1] * q[1]); });
    for (var i = 0; i < cands.length; i++) {
      var nb = { x: b.x + cands[i][0], y: b.y + cands[i][1], w: b.w, h: b.h };
      if (inside) { var f = byId(it.parent); if (f && !f.collapsed && (nb.x < f.x + 6 || nb.y < f.y + 6 || nb.x + nb.w > f.x + f.w - 6 || nb.y + nb.h > f.y + f.h - 6)) continue; }
      if (!(inside ? obs : obs2).some(function (o) { return hits(nb, o); })) { best = cands[i]; break; }
    }
  }
  if (!best) return false;
  moveItem(it, best[0], best[1], true);
  if (it.parent) { var pf = byId(it.parent), cc = center(it); if (pf && !(cc.x > pf.x && cc.x < pf.x + pf.w && cc.y > pf.y && cc.y < pf.y + pf.h)) it.parent = undefined; }
  return true;
}
function moveItem(it, dx, dy, animate) {
  var ids = [it.id];
  it.x = Math.round(it.x + dx); it.y = Math.round(it.y + dy);
  if (it.type === 'frame') S.items.forEach(function (k) { if (k.parent === it.id) { k.x = Math.round(k.x + dx); k.y = Math.round(k.y + dy); ids.push(k.id); } });
  ids.forEach(function (id) { var o = byId(id), el = itemEl(id); if (!el) return; if (animate && !reduceMotion) { el.classList.add('settling'); setTimeout(function () { el.classList.remove('settling'); }, 260); } el.style.left = o.x + 'px'; el.style.top = o.y + 'px'; });
  S.strokes.forEach(function (s) { if (it.type === 'frame' && s.f === it.id) s.p.forEach(function (p) { p[0] += dx; p[1] += dy; }); });
  renderLinks();
}
function snapPos(it) { if (!S.settings.snap) return; var g = S.settings.gridSize || 24; var nx = Math.round(it.x / g) * g, ny = Math.round(it.y / g) * g; if (nx !== it.x || ny !== it.y) moveItem(it, nx - it.x, ny - it.y); }
function placeNew(it, pt, noFly) {
  var c = pt || viewCenter();
  it.x = Math.round(c.x - (it.w || 200) / 2); it.y = Math.round(c.y - 60);
  if (!it.vis) it.vis = 'Nur ich';
  var f = S.items.find(function (fr) { return fr.type === 'frame' && !fr.collapsed && c.x > fr.x && c.x < fr.x + fr.w && c.y > fr.y && c.y < fr.y + fr.h; });
  if (f && it.type !== 'frame') it.parent = f.id;
  if (!it.created) it.created = Date.now();
  S.items.push(it); render(); settle(it); save();
  var ne = itemEl(it.id); if (ne && !reduceMotion) { ne.classList.add('born'); setTimeout(function () { ne.classList.remove('born'); }, 700); }
  return it;
}

/* ---------------- Werkzeuge ---------------- */
function setTool(t) {
  tool = t; linkFirst = null;
  $$('.tool[data-tool]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-tool') === t); });
  board.className = 'board tool-' + t;
  $('#penPop').hidden = t !== 'pen';
  hint({ pen: 'Zeichnen. Stift auf dem Tablet schreibt immer, der Finger bewegt die Fläche.', erase: 'Über Striche fahren, um sie zu löschen', frame: 'Bereich aufziehen', link: 'Erst ein Objekt, dann ein zweites oder einen Zweig einer Mindmap anklicken', select: '' }[t]);
  $$('.link-a').forEach(function (x) { x.classList.remove('link-a'); });
}
$$('.tool[data-tool]').forEach(function (b) { b.addEventListener('click', function () { setTool(b.getAttribute('data-tool')); }); });
$('#penPop').addEventListener('click', function (e) {
  var b = e.target.closest('button'); if (!b) return;
  if (b.dataset.pc) { penColor = b.dataset.pc; $$('#penPop [data-pc]').forEach(function (x) { x.classList.toggle('is-on', x === b); }); }
  if (b.dataset.pw) { penW = +b.dataset.pw; $$('#penPop [data-pw]').forEach(function (x) { x.classList.toggle('is-on', x === b); }); }
});
function setSel(ids) {
  sel = ids.slice();
  $$('.it.selected').forEach(function (x) { if (sel.indexOf(x.getAttribute('data-id')) < 0) x.classList.remove('selected'); });
  sel.forEach(function (id) { var el = itemEl(id); if (el) el.classList.add('selected'); });
}

/* ---------------- Zeiger ---------------- */
var touches = new Map(), pinch = null, lpT, lpOpen = 0;
document.addEventListener('click', function (e) { if (Date.now() - lpOpen < 800) { e.stopPropagation(); e.preventDefault(); lpOpen = 0; } }, true);
board.addEventListener('pointerdown', function (e) {
  if (e.button > 0 && e.pointerType === 'mouse') { if (e.button === 1) startPan(e); return; }
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      var pts = Array.from(touches.values()); drag = null; swipe = null; board.classList.remove('panning');
      pinch = { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), z: S.view.z, mx: (pts[0].x + pts[1].x) / 2, my: (pts[0].y + pts[1].y) / 2, vx: S.view.x, vy: S.view.y };
      return;
    }
  }
  var itEl = e.target.closest('.it');
  var interactive = e.target.closest('button, input, select, textarea, [contenteditable="true"], label');
  var p = screenToWorld(e.clientX, e.clientY);

  if (e.pointerType !== 'mouse' && tool === 'select' && itEl) {
    var tEl = e.target.closest('.node-t, .frame-t, .rk'), sid = itEl.getAttribute('data-id'), sit = byId(sid);
    if (tEl && sit && (sit.type === 'node' || sit.collapsed)) {
      swipe = { id: sid, start: tEl, wasOpen: rs[sid] !== undefined, x: e.clientX, y: e.clientY, t: Date.now() };
      activate(sid, tEl.classList.contains('rk') ? tEl.getAttribute('data-k') : '');
      return;
    }
  }
  var penMode = tool === 'pen' || (e.pointerType === 'pen' && tool === 'select' && !interactive);
  if (penMode) {
    var fr = S.items.find(function (f) { return f.type === 'frame' && !f.collapsed && p.x > f.x && p.x < f.x + f.w && p.y > f.y && p.y < f.y + f.h; });
    drag = { kind: 'pen', pts: [[p.x, p.y]], f: fr && fr.id }; board.setPointerCapture(e.pointerId); return;
  }
  if (tool === 'erase') { drag = { kind: 'erase' }; eraseAt(e); board.setPointerCapture(e.pointerId); return; }
  if (tool === 'frame') { drag = { kind: 'frame', x0: e.clientX, y0: e.clientY, p0: p }; board.setPointerCapture(e.pointerId); return; }
  if (tool === 'link') { linkClick(e, itEl); return; }

  if (itEl && !interactive) {
    var it = byId(itEl.getAttribute('data-id'));
    if (!it) return;
    if (it.type === 'frame' && !e.target.closest('.frame-grab, [data-resize]')) return;
    if (e.shiftKey) { setSel(sel.indexOf(it.id) >= 0 ? sel.filter(function (x) { return x !== it.id; }) : sel.concat(it.id)); return; }
    if (sel.indexOf(it.id) < 0) setSel([it.id]);
    if (e.pointerType !== 'mouse') { clearTimeout(lpT); lpT = setTimeout(function () { if (drag && drag.it === it && !drag.moved) { drag = null; lpOpen = Date.now(); var de = itemEl(it.id); openItemMenu(it, de.querySelector('.dot-btn') || de); if (navigator.vibrate) navigator.vibrate(8); } }, 520); }
    if (it.locked) { hint('Gesperrt. Entsperren über den Punkt.'); setTimeout(function () { hint(''); }, 1600); drag = { kind: 'locked', it: it, moved: false }; return; }
    if (e.target.closest('[data-resize]')) {
      var inner = itEl.querySelector('.note, .card, .img, .file, .txt, .node-t') || itEl;
      drag = { kind: 'resize', it: it, p0: p, w0: it.type === 'frame' ? it.w : (it.w || inner.offsetWidth), h0: it.type === 'frame' ? it.h : (it.h || inner.offsetHeight), fs0: it.fs || (it.type === 'text' ? 24 : 16), el: itEl };
    } else {
      var group = sel.map(byId).filter(Boolean), all = [];
      group.forEach(function (g) { all.push(g); if (g.type === 'frame') S.items.forEach(function (k) { if (k.parent === g.id && all.indexOf(k) < 0) all.push(k); }); });
      drag = { kind: 'move', it: it, p0: p, items: all.map(function (g) { return { it: g, x: g.x, y: g.y }; }), strokes: S.strokes.filter(function (s) { return group.some(function (g) { return g.type === 'frame' && s.f === g.id; }); }).map(function (s) { return { s: s, p: s.p.map(function (q) { return q.slice(); }) }; }), moved: false, el: itEl };
    }
    board.setPointerCapture(e.pointerId);
    return;
  }
  if (!itEl && !interactive) {
    if (e.shiftKey && e.pointerType === 'mouse') { drag = { kind: 'marquee', x0: e.clientX, y0: e.clientY }; board.setPointerCapture(e.pointerId); return; }
    setSel([]); closeAddMenu();
    startPan(e);
  }
});
function startPan(e) { drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: S.view.x, vy: S.view.y }; board.classList.add('panning'); board.setPointerCapture(e.pointerId); }
board.addEventListener('pointermove', function (e) {
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) {
    var pts = Array.from(touches.values()), d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
    var r = board.getBoundingClientRect(), nz = clamp(pinch.z * d / pinch.d, 0.15, 3), wx = (pinch.mx - r.left - pinch.vx) / pinch.z, wy = (pinch.my - r.top - pinch.vy) / pinch.z;
    S.view.z = nz; S.view.x = mx - r.left - wx * nz; S.view.y = my - r.top - wy * nz; applyView(); return;
  }
  if (swipe) {
    var el = document.elementFromPoint(e.clientX, e.clientY), rk = el && el.closest('.rk'), host = el && el.closest('.it');
    $$('.rk.hov').forEach(function (x) { if (x !== rk) x.classList.remove('hov'); });
    if (host && host.getAttribute('data-id') === swipe.id) {
      if (rk) { rk.classList.add('hov'); activate(swipe.id, rk.getAttribute('data-k')); }
      else if (el.closest('.node-t, .frame-t')) activate(swipe.id, '');
    }
    return;
  }
  if (!drag) return;
  var p = screenToWorld(e.clientX, e.clientY);
  if (drag.kind === 'pan') { S.view.x = drag.vx + e.clientX - drag.sx; S.view.y = drag.vy + e.clientY - drag.sy; applyView(); }
  else if (drag.kind === 'move') {
    var dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3 / S.view.z) return;
    if (!drag.moved) { drag.moved = true; document.body.classList.add('dragging'); }
    drag.items.forEach(function (m) { m.it.x = Math.round(m.x + dx); m.it.y = Math.round(m.y + dy); var el = itemEl(m.it.id); if (el) { el.style.left = m.it.x + 'px'; el.style.top = m.it.y + 'px'; } });
    drag.strokes.forEach(function (m) { m.s.p.forEach(function (q, i) { q[0] = m.p[i][0] + dx; q[1] = m.p[i][1] + dy; }); });
    if (drag.strokes.length) renderInk();
    renderLinks();
    if (drag.items.length === 1 && drag.it.type !== 'frame' && drag.it.type !== 'node') {
      var tgt = dropTarget(e, drag.el);
      $$('.drop').forEach(function (x) { if (!tgt || x !== tgt.el) x.classList.remove('drop'); });
      if (tgt) { tgt.el.classList.add('drop'); activate(tgt.id, tgt.key); }
    }
  }
  else if (drag.kind === 'resize') {
    var rdx = p.x - drag.p0.x, rdy = p.y - drag.p0.y, ri = drag.it, el2 = drag.el;
    if (ri.type === 'frame') { ri.w = Math.max(220, Math.round(drag.w0 + rdx)); ri.h = Math.max(140, Math.round(drag.h0 + rdy)); var fr = el2.querySelector('.frame'); fr.style.width = ri.w + 'px'; fr.style.height = ri.h + 'px'; }
    else if (ri.type === 'text' || ri.type === 'node') {
      ri.fs = Math.round(clamp(drag.fs0 * (drag.w0 + rdx) / drag.w0, 11, 120));
      el2.querySelector(ri.type === 'text' ? '.txt' : '.node-t').style.fontSize = ri.fs + 'px';
    } else {
      ri.w = Math.round(clamp(drag.w0 + rdx, 120, 1200));
      var inner = el2.querySelector('.note, .card, .img, .file'); if (inner) inner.style.width = ri.w + 'px';
      if (ri.type === 'sticky') { ri.h = Math.round(Math.max(60, drag.h0 + rdy)); inner.style.minHeight = ri.h + 'px'; }
    }
    hint(ri.type === 'text' || ri.type === 'node' ? 'Schrift ' + ri.fs + ' px' : ri.type === 'frame' ? ri.w + ' × ' + ri.h : 'Breite ' + ri.w + ' px');
  }
  else if (drag.kind === 'pen') {
    var last = drag.pts[drag.pts.length - 1];
    if (Math.hypot(p.x - last[0], p.y - last[1]) < 1.5 / S.view.z) return;
    drag.pts.push([p.x, p.y]);
    var tmp = inkLayer.querySelector('path.tmp');
    if (!tmp) { tmp = document.createElementNS(NS, 'path'); tmp.setAttribute('class', 'tmp'); tmp.style.stroke = penColor; tmp.style.strokeWidth = (e.pointerType === 'pen' && e.pressure ? penW * (0.6 + e.pressure) : penW); inkLayer.appendChild(tmp); }
    tmp.setAttribute('d', pathD(drag.pts));
  }
  else if (drag.kind === 'erase') eraseAt(e);
  else if (drag.kind === 'frame' || drag.kind === 'marquee') {
    var mq = $('#marquee'), r2 = board.getBoundingClientRect();
    mq.hidden = false; mq.className = 'marquee' + (drag.kind === 'frame' ? ' is-frame' : '');
    mq.style.left = (Math.min(drag.x0, e.clientX) - r2.left) + 'px'; mq.style.top = (Math.min(drag.y0, e.clientY) - r2.top) + 'px';
    mq.style.width = Math.abs(e.clientX - drag.x0) + 'px'; mq.style.height = Math.abs(e.clientY - drag.y0) + 'px';
    drag.x1 = e.clientX; drag.y1 = e.clientY;
  }
});
function endDrag(e) {
  if (e.pointerType === 'touch') { touches.delete(e.pointerId); if (touches.size < 2 && pinch) { pinch = null; save(true); return; } }
  if (swipe) {
    var sw = swipe; swipe = null; swipeEnd = Date.now();
    $$('.rk.hov').forEach(function (x) { x.classList.remove('hov'); });
    var el = document.elementFromPoint(e.clientX, e.clientY), rk = el && el.closest('.rk'), host = el && el.closest('.it'), it0 = byId(sw.id);
    var moved = Math.abs(e.clientX - sw.x) + Math.abs(e.clientY - sw.y) > 8;
    if (rk && host && host.getAttribute('data-id') === sw.id) {
      var n = nodeAt(it0, rk.getAttribute('data-k'));
      if (n && n.go && (!n.kids || !moved || rk === sw.start)) runGo(n.go);
    } else if (!moved && it0.type === 'frame' && sw.wasOpen && el && el.closest('.frame-t')) { delete rs[it0.id]; flyToItem(it0); }
    return;
  }
  clearTimeout(lpT);
  if (!drag) return;
  var d = drag; drag = null;
  if (d.kind === 'locked') return;
  board.classList.remove('panning'); document.body.classList.remove('dragging'); hint(tool === 'select' ? '' : $('#hint').textContent);
  if (d.kind === 'pan') { save(true); return; }
  if (d.kind === 'pen') {
    var tmp = inkLayer.querySelector('path.tmp'); if (tmp) tmp.remove();
    if (d.pts.length > 1) { S.strokes.push({ p: simplify(d.pts).map(function (q) { return [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]; }), c: penColor, w: penW, f: d.f }); renderInk(); save(); }
    return;
  }
  if (d.kind === 'erase') { save(); return; }
  if (d.kind === 'frame' || d.kind === 'marquee') {
    $('#marquee').hidden = true;
    if (d.x1 == null) return;
    var a = screenToWorld(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1)), b = screenToWorld(Math.max(d.x0, d.x1), Math.max(d.y0, d.y1));
    if (d.kind === 'marquee') {
      setSel(S.items.filter(function (it) { var bx = boxOf(it); return bx && !isHidden(it) && bx.x >= a.x && bx.y >= a.y && bx.x + bx.w <= b.x && bx.y + bx.h <= b.y; }).map(function (it) { return it.id; }));
      if (sel.length) toast(sel.length + ' ausgewählt. Ziehen bewegt alle, Entf löscht.');
      return;
    }
    if (b.x - a.x > 60 && b.y - a.y > 60) {
      askText('Name für diesen Bereich', '', 'z. B. Projekt, Messe, Meeting').then(function (title) {
        var f = { id: uid(), type: 'frame', x: Math.round(a.x), y: Math.round(a.y), w: Math.round(b.x - a.x), h: Math.round(b.y - a.y), title: (title || 'Neuer Bereich').slice(0, 60), collapsed: false, pinned: true, grid: 'none', vis: 'Nur ich' };
        S.items.forEach(function (it) { if (it.type !== 'frame' && !it.parent && it.x >= a.x && it.y >= a.y && it.x <= b.x && it.y <= b.y) it.parent = f.id; });
        S.items.push(f); setTool('select'); render(); settle(f); save();
        toast('Bereich „' + f.title + '“ angelegt und fixiert. Doppelklick auf den Namen löst ihn.');
      });
    }
    return;
  }
  if (d.kind === 'move') {
    if (!d.moved) return;
    if (d.items.length === 1 && d.it.type !== 'frame' && d.it.type !== 'node') {
      var dt = dropTarget(e, d.el); $$('.drop').forEach(function (x) { x.classList.remove('drop'); });
      if (dt) { d.it.x = d.items[0].x; d.it.y = d.items[0].y; attach(d.it.id, dt.id, dt.key); render(); save(); return; }
    }
    d.items.forEach(function (m) {
      var it = m.it; if (it.type === 'frame') return;
      if (d.items.some(function (o) { return o.it.type === 'frame' && it.parent === o.it.id; })) return;
      var c = center(it), inF = S.items.find(function (f) { return f.type === 'frame' && !f.collapsed && c.x > f.x && c.x < f.x + f.w && c.y > f.y && c.y < f.y + f.h; });
      var np = inF ? inF.id : undefined;
      if (np !== it.parent) { it.parent = np; if (np) toast('In „' + inF.title + '“ gelegt.'); }
    });
    var ids = d.items.map(function (m) { return m.it.id; }), tops = d.items.filter(function (m) { return !(m.it.parent && ids.indexOf(m.it.parent) >= 0); });
    tops.forEach(function (m) { snapPos(m.it); });
    var any = false; tops.forEach(function (m) { if (settle(m.it, ids.filter(function (x) { return x !== m.it.id; }))) any = true; });
    if (any && !S._toldSettle) { S._toldSettle = true; toast('Weggerückt, damit sich nichts überlappt.'); }
    save(); renderLinks(); return;
  }
  if (d.kind === 'resize') { hint(''); renderOne(d.it); settle(d.it); save(); }
}
board.addEventListener('pointerup', endDrag);
board.addEventListener('pointercancel', endDrag);
function simplify(pts) { if (pts.length < 4) return pts; var out = [pts[0]]; for (var i = 1; i < pts.length - 1; i++) { var l = out[out.length - 1]; if (Math.hypot(pts[i][0] - l[0], pts[i][1] - l[1]) > 2.2) out.push(pts[i]); } out.push(pts[pts.length - 1]); return out; }
function eraseAt(e) {
  var p = screenToWorld(e.clientX, e.clientY), r = 10 / S.view.z, before = S.strokes.length;
  S.strokes = S.strokes.filter(function (s) { return !(s.p || s).some(function (q) { return Math.hypot(q[0] - p.x, q[1] - p.y) < r; }); });
  if (S.strokes.length !== before) renderInk();
}
board.addEventListener('wheel', function (e) {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0022)), e.clientX, e.clientY);
  else if (!e.deltaX && Math.abs(e.deltaY) >= 50 && e.deltaMode === 0 && Number.isInteger(e.deltaY)) zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY);
  else { S.view.x -= e.deltaX; S.view.y -= e.deltaY; applyView(); save(true); }
}, { passive: false });
[board, $('#app'), document.body].forEach(function (el) { el.addEventListener('scroll', function () { if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; } }); });

/* Verknüpfen-Werkzeug: Objekt ↔ Objekt oder Objekt → Zweig */
function linkClick(e, itEl) {
  if (!itEl) return;
  var lid = itEl.getAttribute('data-id'), lrk = e.target.closest('.rk'), lit = byId(lid);
  var here = { id: lid, key: lrk ? lrk.getAttribute('data-k') : (lit.type === 'node' && e.target.closest('.node-t') ? '' : null) };
  if (!linkFirst) { linkFirst = here; itEl.classList.add('link-a'); hint(here.key !== null ? 'Jetzt die Notiz oder das Widget anklicken' : 'Jetzt einen Zweig oder ein zweites Objekt anklicken'); return; }
  var la = linkFirst; linkFirst = null; $$('.link-a').forEach(function (x) { x.classList.remove('link-a'); });
  if (la.key !== null && here.key === null) attach(here.id, la.id, la.key);
  else if (here.key !== null && la.key === null) attach(la.id, here.id, here.key);
  else if (la.id !== here.id) linkItems(la.id, here.id);
  hint('Fertig. Nächstes Paar wählen oder Esc.');
}
function linkItems(a, b) {
  if (S.links.some(function (l) { return (l.a === a && l.b === b) || (l.a === b && l.b === a); })) { toast('Ist schon verknüpft.'); return; }
  S.links.push({ a: a, b: b }); save(); renderLinks();
  toast('Verknüpft: ' + headingOf(byId(a)) + ' ↔ ' + headingOf(byId(b)), { act: function () { S.links = S.links.filter(function (l) { return !(l.a === a && l.b === b); }); save(); renderLinks(); } });
}
function dropTarget(e, self) {
  var els = document.elementsFromPoint(e.clientX, e.clientY);
  for (var i = 0; i < els.length; i++) {
    var el = els[i]; if (self && self.contains(el)) continue;
    var host = el.closest && el.closest('.it'); if (!host) continue;
    var h = byId(host.getAttribute('data-id')); if (!h || h.type !== 'node') continue;
    if (el.closest('.rk')) return { id: h.id, key: el.closest('.rk').getAttribute('data-k'), el: el.closest('.rk') };
    if (el.closest('.node-t')) return { id: h.id, key: '', el: el.closest('.node-t') };
  }
  return null;
}
function attach(itemId, nodeId, key) {
  var item = byId(itemId), node = byId(nodeId);
  if (!item || !node) return;
  if (node.type !== 'node') { linkItems(itemId, nodeId); return; }
  var target = key === '' || key == null ? null : nodeAt(node, key), names = [node.title];
  if (target) { var lst = node.kids; String(key).split('.').forEach(function (i) { var n = lst[+i]; names.push(n.label); lst = n.kids; }); }
  var list = target ? (target.kids = target.kids || []) : (node.kids = node.kids || []);
  if (list.some(function (k) { return k.ref === itemId; })) { toast('Hängt dort schon.'); return; }
  list.push({ label: headingOf(item), go: 'item:' + itemId, ref: itemId });
  item.att = names.join(' › ');
  save(); rs[nodeId] = key ? String(key).split('.').map(Number) : []; renderRadials();
  toast('Angehängt an ' + names.join(' › '), { act: function () { stripRefs(node.kids, itemId); delete item.att; save(); renderRadials(); } });
}
function stripRefs(list, id) { for (var i = (list || []).length - 1; i >= 0; i--) { if (list[i].ref === id) list.splice(i, 1); else if (list[i].kids) stripRefs(list[i].kids, id); } }

/* Doppelklick: fixieren, bearbeiten, neue Notiz */
board.addEventListener('dblclick', function (e) {
  if (tool !== 'select') return;
  var tg = document.elementFromPoint(e.clientX, e.clientY) || e.target;
  var ed = tg.closest('[data-edit]'), itEl = tg.closest('.it'), pinEl = tg.closest('.node-t, .frame-t');
  if (pinEl && itEl) { clearTimeout(clickT); togglePin(byId(itEl.getAttribute('data-id'))); return; }
  if (ed && itEl) { startEdit(ed, itEl.getAttribute('data-id')); return; }
  if (!itEl && !tg.closest('.dock, .top')) {
    var p = screenToWorld(e.clientX, e.clientY), s = { id: uid(), type: 'sticky', color: 'sand', text: '' };
    placeNew(s, { x: p.x + 100, y: p.y + 50 });
    var ne = itemEl(s.id); if (ne) startEdit(ne.querySelector('[data-edit]'), s.id);
  }
});
function startEdit(el, id) {
  var it = byId(id), field = el.getAttribute('data-edit');
  el.setAttribute('contenteditable', 'true'); el.focus();
  var range = document.createRange(); range.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(range);
  function done() {
    el.removeEventListener('blur', done);
    el.removeAttribute('contenteditable');
    var v = el.innerText.replace(/\n{3,}/g, '\n\n').trim().slice(0, 2000);
    if (!v && it.type === 'sticky') { S.items = S.items.filter(function (i) { return i.id !== id; }); render(); save(); return; }
    if (v) it[field] = v;
    save(); renderOne(it); settle(it);
    if (typeof afterEdit === 'function') afterEdit(it);
  }
  el.addEventListener('blur', done);
  el.addEventListener('keydown', function (k) { k.stopPropagation(); if (k.key === 'Escape' || (k.key === 'Enter' && (!k.shiftKey && it.type !== 'sticky' || k.metaKey || k.ctrlKey))) { k.preventDefault(); el.blur(); } });
}

/* Tastatur */
document.addEventListener('keydown', function (e) {
  var typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
  var mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#cmd').focus(); $('#cmd').select(); return; }
  if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); $('#cmd').focus(); return; }
  if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); goBack(); return; }
  if (typing) return;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (mod && e.key.toLowerCase() === 'd' && sel.length) { e.preventDefault(); duplicate(sel); return; }
  if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); setSel(S.items.filter(function (i) { return !isHidden(i); }).map(function (i) { return i.id; })); return; }
  if (e.key === 'Escape') { if (typeof closePanel === 'function') closePanel(); closeItemMenu(); closeAddMenu(); setTool('select'); setSel([]); rs = {}; renderRadials(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) { delItems(sel.slice()); return; }
  if (e.key === 'Enter' && sel.length === 1) { var edEl = itemEl(sel[0]) && itemEl(sel[0]).querySelector('[data-edit]'); if (edEl) { e.preventDefault(); startEdit(edEl, sel[0]); return; } }
  if (e.key === '+' || e.key === '=') { zoomAt(1.15); return; }
  if (e.key === '-') { zoomAt(1 / 1.15); return; }
  if (e.shiftKey && e.key === '!') { fitAll(); return; }
  if (e.shiftKey && (e.code === 'Digit1')) { fitAll(); return; }
  if (e.shiftKey && (e.code === 'Digit0')) { zoomAt(1 / S.view.z); return; }
  if (sel.length && e.key.indexOf('Arrow') === 0) {
    e.preventDefault(); var st = e.shiftKey ? 24 : 4, dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
    sel.map(byId).forEach(function (it) { moveItem(it, dx, dy); }); save(); return;
  }
  var map = { v: 'select', p: 'pen', e: 'erase', f: 'frame', l: 'link' };
  if (!mod && map[e.key.toLowerCase()]) { setTool(map[e.key.toLowerCase()]); return; }
  if (!mod && e.key.toLowerCase() === 'n') { openAddMenu(); return; }
  if (!mod && e.key === '?') { if (typeof startTour === 'function') startTour(); }
});
function duplicate(ids) {
  var made = [];
  ids.map(byId).filter(Boolean).forEach(function (it) {
    if (it.type === 'frame') return;
    var c = JSON.parse(JSON.stringify(it)); c.id = uid(); c.x += 30; c.y += 30; delete c.pinned; delete c.att;
    S.items.push(c); made.push(c);
  });
  render(); made.forEach(function (c) { settle(c); }); setSel(made.map(function (c) { return c.id; })); save();
  toast(made.length + ' dupliziert.');
}
function delItems(ids) {
  var n = 0;
  ids.forEach(function (id) {
    var it = byId(id); if (!it) return; n++;
    if (it.type === 'frame') S.items.forEach(function (k) { if (k.parent === it.id) k.parent = undefined; });
    S.items = S.items.filter(function (i) { return i.id !== id; });
    S.links = S.links.filter(function (l) { return l.a !== id && l.b !== id; });
    S.items.forEach(function (nd) { if (nd.type === 'node') stripRefs(nd.kids, id); });
    delete rs[id];
  });
  sel = []; save(); render();
  toast(n === 1 ? 'Gelöscht.' : n + ' gelöscht.', { act: undo });
}

/* Klicks in Objekten */
itemsEl.addEventListener('click', function (e) {
  var itEl = e.target.closest('.it'); if (!itEl) return;
  var it = byId(itEl.getAttribute('data-id')); if (!it) return;
  var t;
  if (tool !== 'select') return;
  if ((t = e.target.closest('[data-dot]'))) { openItemMenu(it, t); return; }
  if ((t = e.target.closest('.rk'))) {
    if (Date.now() - swipeEnd < 500) return;
    var rn = nodeAt(it, t.getAttribute('data-k'));
    if (rn && rn.go) runGo(rn.go); else activate(it.id, t.getAttribute('data-k'));
    return;
  }
  if (e.target.closest('[data-ftoggle]')) {
    if (Date.now() - swipeEnd < 500) return;
    clearTimeout(clickT);
    clickT = setTimeout(function () { if (it.collapsed) { delete rs[it.id]; flyToItem(it); } else { it.collapsed = true; applyFrameState(it); renderRadials(); save(); } }, 230);
    return;
  }
  if ((t = e.target.closest('[data-calcadv]'))) { it.adv = !(it.adv != null ? it.adv : S.prefs.calcAdv); save(); renderOne(it); return; }
  if ((t = e.target.closest('[data-ck]'))) { calcKey(it, t.getAttribute('data-ck')); return; }
  if ((t = e.target.closest('[data-contact]'))) { openPanel('contacts', t.getAttribute('data-contact')); return; }
  if ((t = e.target.closest('[data-ev]'))) { var ev = S.events.find(function (x) { return x.id === t.getAttribute('data-ev'); }); if (ev && ev.who) openPanel('contacts', (S.contacts.find(function (c) { return c.name === ev.who; }) || {}).id); else if (ev && ev.frame) { var fr = S.items.find(function (x) { return x.title === ev.frame; }); if (fr) flyToItem(fr); } else if (ev) toast(ev.time + ' · ' + ev.t); return; }
  if ((t = e.target.closest('[data-focus]'))) { toggleFocus(t.getAttribute('data-focus')); return; }
  if ((t = e.target.closest('[data-tset]'))) { it.min = +t.getAttribute('data-tset'); it.left = it.min * 60; it.run = 0; save(); renderOne(it); return; }
  if (e.target.closest('[data-trun]')) { if (it.run) { it.left = timerLeft(it); it.run = 0; } else { if (!it.left) it.left = (it.min || 25) * 60; it.run = Date.now(); } save(); renderOne(it); return; }
  if (e.target.closest('[data-treset]')) { it.run = 0; it.left = (it.min || 25) * 60; save(); renderOne(it); return; }
  if (e.target.closest('[data-open]') && it.type === 'file') { openFile(it); return; }
  if (e.target.closest('[data-link]') && it.type === 'link') { window.open(it.url, '_blank', 'noopener'); return; }
});
itemsEl.addEventListener('change', function (e) {
  var itEl = e.target.closest('.it'), it = itEl && byId(itEl.getAttribute('data-id'));
  if (it && e.target.matches('[data-task]')) {
    var tk = it.tasks[+e.target.getAttribute('data-task')]; tk.d = e.target.checked; tk.doneAt = tk.d ? Date.now() : undefined; save(); renderOne(it);
    if (tk.d) toast('Erledigt: ' + tk.t, { act: function () { tk.d = false; save(); renderOne(it); } });
  }
});
itemsEl.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && e.target.matches('[data-newtask]') && e.target.value.trim()) {
    var it = byId(e.target.closest('.it').getAttribute('data-id')), v = e.target.value.trim(), due = typeof parseWhen === 'function' ? parseWhen(v) : null;
    it.tasks.push({ id: uid(), t: (due ? due.rest : v).slice(0, 140), d: false, due: due && due.day }); save(); renderOne(it); settle(it);
    var inp = itemEl(it.id).querySelector('[data-newtask]'); if (inp) inp.focus();
  }
});
