/* ORDO Testversion · interne KI (lokal, ohne Internet, ohne fremde KI) */
'use strict';

var lastRef = null; // zuletzt genanntes Objekt oder Kontakt
var NUMW = { ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10 };
var WDAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
var COLW = { gelb: 'sand', sand: 'sand', beige: 'sand', blau: 'sky', grün: 'sage', gruen: 'sage', lila: 'lilac', violett: 'lilac', rosa: 'rose', rot: 'rose', weiß: 'paper', weiss: 'paper' };

function lev(a, b) {
  if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
  var v0 = [], v1 = [], i, j; for (i = 0; i <= b.length; i++) v0[i] = i;
  for (i = 0; i < a.length; i++) { v1[0] = i + 1; for (j = 0; j < b.length; j++) v1[j + 1] = Math.min(v1[j] + 1, v0[j + 1] + 1, v0[j] + (a[i] === b[j] ? 0 : 1)); for (j = 0; j <= b.length; j++) v0[j] = v1[j]; }
  return v0[b.length];
}
var VOCAB = ['notiz', 'zettel', 'aufgabe', 'erinnere', 'termin', 'mindmap', 'bereich', 'zusammen', 'kontakte', 'kontakt', 'verknüpfe', 'teile', 'rechner', 'taschenrechner', 'timer', 'zeig', 'such', 'finde', 'lösch', 'öffne', 'räum', 'messe', 'call', 'meeting', 'vorlage', 'archiv', 'einstellungen', 'sicherheit', 'meldungen', 'integrationen', 'dunkel', 'hell', 'raster', 'hintergrund', 'fixier', 'klapp', 'übergib', 'gast', 'start', 'heute', 'morgen', 'hilfe', 'visitenkarte', 'karte', 'widget', 'sticker', 'markier', 'schieb', 'verschieb', 'benenne', 'fokus', 'rückgängig', 'rechne', 'berechne', 'schreib', 'schreibe', 'entwirf', 'plane', 'zeige', 'suche', 'finde', 'notizen', 'termine', 'kontakten', 'meine', 'mache', 'mach', 'bereite', 'vorbereiten', 'erledige', 'erledigt', 'hake', 'streiche', 'idee', 'exportiere', 'stoppe', 'schließe', 'danke', 'tschüss', 'welche', 'gute', 'guten', 'telefoniere', 'plan', 'fasse', 'zusammenfassung', 'wann', 'verpasst', 'ruf', 'rufe', 'anrufen', 'weihnachten', 'silvester', 'pausiere', 'reaktiviere', 'habe', 'hab', 'hilf', 'helfen', 'füge', 'setze', 'vereinbare', 'kompakt', 'kompakter', 'luftiger', 'größer', 'kleiner', 'kalender', 'anpassen', 'monatsansicht', 'wochenansicht', 'blende'];
function fixTypos(q) {
  var idx = -1;
  return q.split(/(\s+)/).map(function (w) {
    if (/\s/.test(w)) return w;
    idx++;
    if (w.length < 4 || /\d/.test(w) || (idx > 0 && w.length < 7)) return w;
    if (VOCAB.indexOf(w) >= 0 || VOCAB.some(function (v) { return w.indexOf(v) === 0 || (v.indexOf(w) === 0 && w.length > 4); })) return w;
    var best = null, bd = 9;
    VOCAB.forEach(function (v) { if (Math.abs(v.length - w.length) > 2) return; var d = lev(w, v); if (d < bd) { bd = d; best = v; } });
    return best && bd <= (w.length > 6 ? 2 : 1) ? best : w;
  }).join('');
}
function norm(q) { return String(q).toLowerCase().replace(/[„“"!?]/g, '').replace(/\s+/g, ' ').trim(); }

/* Datum und Uhrzeit aus Text */
function parseWhen(text) {
  var t = ' ' + String(text).toLowerCase() + ' ', day = null, time = null, rest = String(text), m, now = new Date();
  function cut(re) { rest = rest.replace(re, ' ').replace(/\s+/g, ' ').trim(); }
  if (/ übermorgen /.test(t)) { day = isoDay(addDays(2)); cut(/(^|\s)übermorgen(?=\s|$)/i); }
  else if (/\bmorgen\b/.test(t) && !/\bmorgens\b/.test(t)) { day = isoDay(addDays(1)); cut(/\bmorgen\b/i); }
  else if (/\bheute\b/.test(t)) { day = isoDay(); cut(/\bheute\b/i); }
  if ((m = t.match(/\bin (\d+|\w+|einer|einem|einer halben) (stunde|stunden|minute|minuten)\b/))) { var nn = +m[1] || NUMW[m[1]] || 1; if (/halben/.test(m[1])) nn = 30; var ms = /stund/.test(m[2]) && !/halben/.test(m[1]) ? nn * 3600e3 : nn * 60e3, at0 = new Date(Date.now() + ms); cut(new RegExp('\\bin ' + m[1] + ' ' + m[2] + '\\b', 'i')); rest = rest.replace(/^(an|daran|dass)\s+/i, '').trim(); return { day: isoDay(at0), time: at0.toTimeString().slice(0, 5), rest: rest }; }
  if (!day && (m = t.match(/\bin (\d+|\w+) (tag|tagen|woche|wochen)\b/))) { var n = +m[1] || NUMW[m[1]] || 1; day = isoDay(addDays(/woch/.test(m[2]) ? n * 7 : n)); cut(new RegExp('\\bin ' + m[1] + ' ' + m[2] + '\\b', 'i')); }
  if (!day && /\bnächste woche\b/.test(t)) { day = isoDay(addDays(7)); cut(/\bnächste woche\b/i); }
  if (!day && (m = t.match(/\b(am |bis |zum )?(\d{1,2})\.(\d{1,2})\.(\d{2,4})?/))) {
    var y = m[4] ? (+m[4] < 100 ? 2000 + +m[4] : +m[4]) : now.getFullYear(), dd = new Date(y, +m[3] - 1, +m[2]);
    if (!m[4] && dd < new Date(now.getFullYear(), now.getMonth(), now.getDate())) dd.setFullYear(y + 1);
    day = isoDay(dd); cut(new RegExp('\\b(am |bis |zum )?' + m[2] + '\\.' + m[3] + '\\.' + (m[4] || ''), 'i'));
  }
  if (!day) WDAYS.forEach(function (w, i) { if (!day && new RegExp('\\b(am |nächsten |kommenden )?' + w + '\\b').test(t)) { var diff = (i - now.getDay() + 7) % 7 || 7; day = isoDay(addDays(diff)); cut(new RegExp('\\b(am |bis |bis zum |zum |nächsten |kommenden )?' + w + '\\b', 'i')); } });
  if ((m = t.match(/\bum (\d{1,2})(?:[:.](\d{2}))?( uhr)?\b/)) || (m = t.match(/\b(\d{1,2})[:.](\d{2})( uhr)?\b/)) || (m = t.match(/\b(\d{1,2}) uhr\b/))) {
    time = String(m[1]).padStart(2, '0') + ':' + (m[2] || '00'); cut(new RegExp('\\b(um )?' + m[1] + '(?:[:.]' + (m[2] || '') + ')?( uhr)?\\b', 'i'));
  }
  if (/\b(früh|morgens)\b/.test(t) && !time) { time = '09:00'; cut(/\b(früh|morgens)\b/i); }
  if (/\babends\b/.test(t) && !time) { time = '18:00'; cut(/\babends\b/i); }
  if (!day && !time) return null;
  if (!day) day = isoDay();
  rest = rest.replace(/^(an|daran|dass|das|zu)\s+/i, '').replace(/\s+(an|um|am|bis|bis zum|zum)$/i, '').trim();
  return { day: day, time: time, rest: rest };
}

/* Natürliche Sprache auf feste Formen bringen */
function cleanTerm(t) {
  t = String(t || '').trim().replace(/[?.!]+$/, '');
  for (var i = 0; i < 3; i++) t = t.replace(/^(der|die|das|den|dem|des|meine[nmrs]?|mein|eine[nmrs]?|ein|alle|nach|zum|zur|von|vom)\s+/i, '');
  if (/\s/.test(t)) t = t.replace(/^(notiz|zettel|bereich|mindmap|widget|knoten|datei|foto|kontakt|termin)\s+/i, '');
  return t.trim();
}
function canon(raw) {
  var r = String(raw).trim(); r = /\d{1,2}\.\d{1,2}\.$/.test(r) ? r : r.replace(/[!.]+$/, ''); r = r.replace(/\?+$/, '');
  r = r.replace(/^(hey|hallo|hi)?\s*ordo[,:]?\s+/i, '').replace(/^bitte\s+/i, '').replace(/,?\s+bitte$/i, '');
  r = r.replace(/^(kannst|könntest|würdest) du( mir)?\s+/i, '').replace(/^(ich möchte|ich will|ich hätte gerne?|ich brauche)( gerne?)?\s+/i, '');
  r = r.replace(/\s+(machen|erstellen|anlegen|eintragen|hinzufügen|starten|öffnen|zeigen)$/i, function (x, v) { return /^(ich muss)/i.test(r) ? x : ''; });
  r = r.replace(/^(erstelle|erstell|mach|mache|lege|leg|füge|füg|schreib|schreibe|neue?n?)(\s+mir)?(\s+(eine?n?|neue[nrs]?))?\s+(notiz|zettel|haftnotiz)(\s+(an|hinzu))?\s*:?\s*/i, 'notiz: ');
  r = r.replace(/^schreib(e)?( mir)? auf,?( dass)?\s*/i, 'notiz: ').replace(/^notiere?( mir)?,?( dass)?\s*/i, 'notiz: ');
  r = r.replace(/^(erstelle|erstell|mach|mache|lege|leg|füge|füg|neue?n?)(\s+mir)?(\s+(eine?n?|neue[nrs]?))?\s+(aufgabe|todo)(\s+(an|hinzu))?\s*:?\s*/i, 'aufgabe ');
  r = r.replace(/^(plane|erstelle|erstell|mach|mache|lege|leg|trag|trage|neue?n?)(\s+mir)?(\s+(einen?|neuen))?\s+termin(\s+(ein|an))?\s*:?\s*/i, 'termin ');
  r = r.replace(/^(lege|leg|erstelle|erstell|mach|mache|zeichne)(\s+mir)?(\s+eine)?\s+mind\s?map(\s+an)?\s*(für|zu|über|zum|zur|von|aus)?\s*/i, 'mindmap zu ');
  r = r.replace(/(\d+(?:[.,]\d+)?)\s*prozent/gi, '$1%');
  r = r.replace(/^(was habe ich|was hab ich|was liegt|was steht)( heute| für heute)? (vor|an)$|^wie sieht (mein|der) tag aus$/i, 'was steht heute an');
  return r;
}

/* Finden: Objekte, Kontakte, Archiv, Termine */
function scoreText(hay, q) {
  hay = String(hay || '').toLowerCase(); q = String(q || '').toLowerCase().trim(); if (!q || !hay) return 0;
  if (hay === q) return 100; if (hay.indexOf(q) === 0) return 80; if (hay.indexOf(q) >= 0) return 60;
  var words = q.split(' ').filter(function (w) { return w.length > 2; }), hw = hay.split(/[^a-zäöüß0-9]+/), sc = 0;
  words.forEach(function (w) { if (hay.indexOf(w) >= 0) sc += 22; else if (hw.some(function (h) { return h.length > 3 && lev(h, w) <= (w.length > 6 ? 2 : 1); })) sc += 14; });
  return words.length ? sc / Math.max(1, words.length) * (words.length > 1 ? 1.4 : 1) : 0;
}
function findAll(q) {
  var out = []; q = cleanTerm(q).toLowerCase();
  if (/^(das|es|dort|da|ihn|sie|ihm|ihr)$/.test(q) && lastRef) return [lastRef];
  S.items.forEach(function (it) { var s = Math.max(scoreText(it.title || it.text || it.name, q), scoreText(textOf(it), q) * 0.7, scoreText(WNAMES[it.type], q) * 0.8); if (it.type === 'frame') s *= 1.2; else if (it.type === 'node') s *= 1.15; if (s > 18) out.push({ kind: 'item', id: it.id, label: headingOf(it), s: s, sub: it.type === 'frame' ? 'Bereich' : it.type === 'node' ? 'Mindmap' : WNAMES[it.type] || (it.type === 'sticky' ? 'Notiz' : 'Text') }); });
  S.contacts.forEach(function (c) { var s = Math.max(scoreText(c.name, q) * 1.1, scoreText(c.firm, q) * 0.9, scoreText(c.name.split(' ').slice(-1)[0], q) * 1.1); if (s > 18) out.push({ kind: 'contact', id: c.id, label: c.name, s: s, sub: c.firm || 'Kontakt' }); });
  S.archive.folders.forEach(function (f) { f.files.forEach(function (fl) { var s = scoreText(fl.n, q) * 0.85; if (s > 22) out.push({ kind: 'file', id: f.id, label: fl.n, s: s, sub: 'Archiv · ' + f.name }); }); });
  S.events.forEach(function (e) { var s = scoreText(e.t, q) * 0.8; if (s > 22) out.push({ kind: 'event', id: e.id, label: e.t, s: s, sub: 'Termin · ' + fmtShort(e.day) + ' ' + e.time }); });
  return out.sort(function (a, b) { return b.s - a.s; });
}
function findOne(q, kinds) { var r = findAll(q).filter(function (x) { return !kinds || kinds.indexOf(x.kind) >= 0; }); return r[0] || null; }
function itemByName(q) {
  var t = cleanTerm(q).toLowerCase(), ty = { notiz: 'sticky', zettel: 'sticky', idee: 'sticky', mindmap: 'node', bereich: 'frame', timer: 'timer' }[t];
  if (ty) { var lr = lastRef && lastRef.kind === 'item' ? byId(lastRef.id) : null; if (lr && lr.type === ty) return lr; var all = S.items.filter(function (i) { return i.type === ty; }); if (all.length) return all[all.length - 1]; }
  var r = findOne(q, ['item']); return r ? byId(r.id) : null;
}
function contactByName(q) { var r = findOne(q, ['contact']); return r ? S.contacts.find(function (c) { return c.id === r.id; }) : null; }
function openRef(r) {
  if (!r) return false;
  lastRef = r;
  if (r.kind === 'item') { runGo('item:' + r.id); return true; }
  if (r.kind === 'contact') { openPanel('contacts', r.id); return true; }
  if (r.kind === 'file') { openPanel('archive', r.id); return true; }
  if (r.kind === 'event') { var e = S.events.find(function (x) { return x.id === r.id; }); toast(e.t + ' · ' + fmtDay(e.day) + ', ' + e.time + ' Uhr'); return true; }
  return false;
}
function refName(r) { return r ? r.label : ''; }
function firstTasks() { var t = S.items.find(function (i) { return i.type === 'tasks'; }); if (!t) { t = placeNew({ id: uid(), type: 'tasks', tasks: [] }, null); } return t; }

/* Befehle, auch für die Vorschlagsliste */
var CMDS = [
  { l: 'Notiz schreiben', a: ['notiz', 'zettel', 'aufschreiben', 'merken'], run: function () { cmdInput('notiz: '); } },
  { l: 'Aufgabe anlegen', a: ['aufgabe', 'todo', 'to-do'], run: function () { cmdInput('aufgabe '); } },
  { l: 'Erinnerung', a: ['erinnere mich', 'erinnerung', 'wecker'], run: function () { cmdInput('erinnere mich morgen um 9 an '); } },
  { l: 'Termin eintragen', a: ['termin', 'kalender', 'meeting planen'], run: function () { cmdInput('termin '); } },
  { l: 'Mindmap erstellen', a: ['mindmap', 'map', 'knoten'], run: function () { cmdInput('mindmap zu '); } },
  { l: 'Was steht heute an?', a: ['heute', 'tag', 'überblick', 'briefing'], run: function () { ai('was steht heute an'); } },
  { l: 'Alles zeigen', a: ['übersicht', 'alles', 'zoom'], run: fitAll },
  { l: 'Zur Mitte', a: ['mitte', 'start', 'home'], run: goHome },
  { l: 'Aufräumen', a: ['aufräumen', 'ordnen', 'sortieren'], run: function () { ai('räum auf'); } },
  { l: 'Call starten', a: ['call', 'anruf', 'video', 'meeting'], run: function () { openCall(); } },
  { l: 'Messe-Modus', a: ['messe modus', 'qr', 'messe'], run: function () { openMesse(); } },
  { l: 'Visitenkarte scannen', a: ['visitenkarte', 'scannen', 'scan'], run: function () { $('#scanIn').click(); } },
  { l: 'Foto oder Datei hochladen', a: ['foto', 'datei', 'upload', 'bild'], run: function () { $('#fileIn').click(); } },
  { l: 'Kontakte', a: ['kontakte', 'adressbuch', 'personen'], run: function () { openPanel('contacts'); } },
  { l: 'Meine Kontaktkarte', a: ['karte', 'qr code', 'kontaktkarte'], run: function () { openPanel('card'); } },
  { l: 'Meldungen', a: ['meldungen', 'benachrichtigungen', 'inbox'], run: function () { openPanel('inbox'); } },
  { l: 'Firmenarchiv', a: ['archiv', 'dokumente', 'verträge'], run: function () { openPanel('archive'); } },
  { l: 'Integrationen', a: ['integrationen', 'apps', 'verbinden'], run: function () { openPanel('integrations'); } },
  { l: 'Vorlagen', a: ['vorlagen', 'template'], run: function () { openPanel('templates'); } },
  { l: 'Sicherheit und Protokoll', a: ['sicherheit', 'protokoll', 'log'], run: function () { openPanel('security'); } },
  { l: 'Einstellungen', a: ['einstellungen', 'optionen', 'design'], run: function () { openPanel('settings'); } },
  { l: 'Dunkler Modus', a: ['dunkel', 'dark', 'nacht'], run: function () { ai('dunkler modus'); } },
  { l: 'Wochenrückblick', a: ['woche', 'rückblick', 'bericht'], run: function () { weekReview(); } },
  { l: 'Zurück zur vorigen Ansicht', a: ['zurück', 'vorher'], run: function () { goBack(); } },
  { l: 'Timer 25 Minuten', a: ['timer', 'pomodoro', 'fokus'], run: function () { ai('timer 25 minuten'); } },
  { l: 'Rückgängig', a: ['rückgängig', 'undo', 'zurück'], run: undo },
  { l: 'Einführung ansehen', a: ['tutorial', 'einführung', 'hilfe', 'tour'], run: function () { startTour(); } },
  { l: 'Arbeitsplatz einrichten', a: ['einrichtung', 'setup', 'einrichten'], run: function () { startSetup(); } },
  { l: 'Splitscreen', a: ['split', 'nebeneinander', 'zwei'], run: function () { splitCmd(''); } },
  { l: 'Startscreen zeigen', a: ['startscreen', 'startseite'], run: function () { showStart(); } },
  { l: 'Widget hinzufügen', a: ['widget', 'widgets'], run: function () { openWidgetGallery(); } }
];
function cmdInput(v) { var c = $('#cmd'); c.value = v; c.focus(); c.setSelectionRange(v.length, v.length); showSugg(); }

/* ---------------- Hauptfunktion ---------------- */
function ai(input) {
  var raw = String(input).trim(); if (!raw) return;
  if (raw.charAt(0) === ':' && typeof colonRun === 'function') { colonRun(raw); return; }
  var parts = raw.split(/\s*(?:;|\bund dann\b|\bdanach\b|\banschließend\b)\s*/i).filter(Boolean);
  if (parts.length > 1) { var msgs = []; var orig = toast; toast = function (m) { msgs.push(m); }; try { parts.forEach(function (p) { aiOne(p); }); } finally { toast = orig; } toast(msgs.join(' · ')); return; }
  aiOne(raw);
}
function aiOne(raw) {
  raw = canon(raw);
  var q = fixTypos(norm(raw)), m, w, it, c, r;
  raw = raw.replace(/^\S+/, function (w0) { var f = fixTypos(w0.toLowerCase()); return f !== w0.toLowerCase() ? f : w0; });
  if (typeof aiPre === 'function' && aiPre(raw, q)) return;

  if (/^(hilfe|was kannst du|\?|befehle)$/.test(q)) { openPanel('help'); return; }
  if (/^(rückgängig|undo|mach das rückgängig)$/.test(q)) { undo(); return; }
  if (/^(wiederholen|redo)$/.test(q)) { redo(); return; }
  if (/(notfall|panik)[- ]?(knopf|button|schalter)|alle freigaben (einfrieren|sperren)/.test(q)) {
    addLog('ORDO-Team', 'Anfrage: ' + raw, true);
    toast('Sicherheitsfunktionen darf die KI nicht selbst einbauen. Ich habe die Anfrage an das ORDO-Team weitergeleitet (simuliert, steht im Protokoll).'); return;
  }
  if (/^(tutorial|einführung|tour)/.test(q)) { startTour(); return; }
  if (/^(hallo|hi|hey|moin|servus|guten (morgen|tag|abend))$/.test(q)) { var h0 = new Date().getHours(); toast((h0 < 11 ? 'Guten Morgen' : h0 < 18 ? 'Hallo' : 'Guten Abend') + '. ' + dayBrief(false)); return; }
  if (/^(zurück|geh zurück|vorherige ansicht)$/.test(q)) { goBack(); return; }
  if (/wochenrückblick|was habe ich (diese|in dieser) woche|wochenbericht|wie war (meine|die) woche/.test(q)) { weekReview(); return; }
  if ((m = q.match(/(?:schreib|schreibe|entwirf|verfasse)\s+(?:eine?n?\s+)?(?:(nachfass|follow-?up|danke|dankes)[- ]?)?(?:mail|e-mail|nachricht)\s+(?:an|für)\s+(.+)$/))) { c = contactByName(m[2]); if (!c) { toast('An wen? Ich finde „' + m[2] + '“ nicht.'); return; } mailDraft(c, m[1]); return; }
  if ((m = raw.match(/^(jeden|jede|jedes|täglich|wöchentlich|immer)\s*(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|tag|morgen|abend|woche)?s?\s+(.+)$/i))) {
    var wdN = m[2] ? WDAYS.indexOf(m[2].toLowerCase()) : -1, wr = parseWhen(m[3]) || { time: /abend/i.test(m[2] || '') ? '18:00' : '09:00', rest: m[3] };
    var daily = /täglich|tag|morgen|abend/i.test(m[1] + ' ' + (m[2] || '')) && wdN < 0;
    var evr = { id: uid(), day: isoDay(), time: wr.time || '09:00', t: (wr.rest || 'Termin').replace(/^(um|an)\s+/i, ''), rep: daily ? 'd' : 'w', wd: wdN >= 0 ? wdN : new Date().getDay() };
    S.events.push(evr); save(); render();
    toast('Wiederkehrend eingetragen: ' + (daily ? 'täglich' : 'jeden ' + WDAYS[evr.wd].charAt(0).toUpperCase() + WDAYS[evr.wd].slice(1)) + ' um ' + evr.time + ' Uhr, ' + evr.t + '.', { act: undo }); return;
  }
  if ((m = q.match(/geburtstag (?:von|vom)\s+(.+?)\s+(?:ist\s+)?(?:am\s+)?(\d{1,2})\.(\d{1,2})\.?/))) { c = contactByName(m[1]); if (!c) { toast('Wen meinst du?'); return; } c.bday = String(m[3]).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0'); save(); toast('Gemerkt: ' + c.name + ' hat am ' + m[2] + '.' + m[3] + '. Geburtstag. Ich erinnere dich vorher.'); return; }
  if (/wer hat (bald |als nächstes |heute )?geburtstag|nächste geburtstage|geburtstage/.test(q)) { var bl = upcomingBirthdays(60); toast(bl.length ? bl.map(function (x) { return x.c.name + ' ' + (x.d === 0 ? 'heute' : x.d === 1 ? 'morgen' : 'in ' + x.d + ' Tagen'); }).join(' · ') : 'In den nächsten 60 Tagen hat niemand Geburtstag. Sag z. B. „Geburtstag von Mira am 5.3.“.', { ms: 9000 }); return; }
  if (/bereich aus (der |den )?auswahl|auswahl (als|zu einem) bereich|gruppier/.test(q)) { if (sel.length < 2) { toast('Erst mehrere Objekte auswählen (Shift und ziehen).'); return; } groupToFrame(sel.slice()); return; }
  if ((m = q.match(/^(?:druck|drucke|drucken|pdf|als pdf|exportier|exportiere)\s+(.+?)(?:\s+als pdf)?$/))) { it = itemByName(m[1]); if (!it || it.type !== 'frame') { toast('Welchen Bereich? Zum Beispiel „drucke die Messe“.'); return; } printFrame(it); return; }

  // Mehrere Zettel aus Aufgaben
  if ((m = q.match(/(\d+|ein|eine|zwei|drei|vier|fünf|sechs)\s+(\w+\s+)?(zettel|notizen|haftnotizen)/))) {
    var n = +m[1] || NUMW[m[1]] || 1, col = (m[2] && COLW[m[2].trim().replace(/e[nr]?$/, '')]) || COLW[(m[2] || '').trim()] || 'sand';
    var src = /aufgabe/.test(q) ? S.items.filter(function (i) { return i.type === 'tasks'; }).reduce(function (a, t) { return a.concat(t.tasks.filter(function (x) { return !x.d && (!/heute/.test(q) || !x.due || x.due <= isoDay()); }).map(function (x) { return x.t; })); }, []) : [];
    var texts = [], rest = raw.replace(/^.*?(zettel|notizen|haftnotizen)\s*(mit|:)?\s*/i, '');
    if (!src.length && rest && !/aufgabe/.test(q)) src = rest.split(/\s*,\s*|\s+und\s+/);
    for (var i = 0; i < n; i++) texts.push(src[i] || 'Notiz ' + (i + 1));
    var cen = viewCenter(), made = [];
    texts.forEach(function (t, i) { made.push(placeNew({ id: uid(), type: 'sticky', color: col, text: t }, { x: cen.x + (i - (n - 1) / 2) * 230, y: cen.y })); });
    lastRef = { kind: 'item', id: made[0].id, label: headingOf(made[0]) };
    toast(n + ' Zettel erstellt' + (src.length ? ' aus deinen Aufgaben.' : '.'), { act: undo }); return;
  }
  // Notiz
  if ((m = raw.match(/^(?:neue[rn]?\s+)?(?:(\w+)\s+)?(?:notiz|zettel|haftnotiz)\s*:?\s*(.*)$/i)) || (m = raw.match(/^(?:schreib(?:e)? auf|merk dir)\s*:?\s*()(.*)$/i))) {
    var color = (m[1] && COLW[m[1].toLowerCase().replace(/e[nr]?$/, '')]) || 'sand', text = (m[2] || '').trim() || 'Neue Notiz';
    var target = null, tm = text.match(/^(.*)\s+(?:in|im|bei|zu)\s+(?:den |dem |der )?(?:bereich\s+)?(.+)$/i), tm2 = text.match(/^(?:in|im|in den|zum|zur)\s+(?:bereich\s+)?([^:]+?)\s*:\s*(.+)$/i);
    var tm3 = text.match(/^(?:an|für|zu|zum|zur)\s+([^:]+?)\s*:\s*(.+)$/i), attachTo = null;
    if (tm3) { var tn = itemByName(tm3[1]); if (tn && tn.type === 'node') { attachTo = tn; text = tm3[2]; tm = null; } else if (tn && tn.type === 'frame') { target = tn; text = tm3[2]; tm = null; } }
    if (tm2) { var tf2 = itemByName(tm2[1]); if (tf2 && tf2.type === 'frame') { target = tf2; text = tm2[2]; tm = null; } }
    if (tm) { var tf = itemByName(tm[2]); if (tf && tf.type === 'frame') { target = tf; text = tm[1]; } }
    var note = { id: uid(), type: 'sticky', color: color, text: text.slice(0, 1000) };
    if (target) { target.collapsed = false; render(); placeNew(note, { x: target.x + target.w / 2, y: target.y + target.h / 2 }); flyToItem(target); }
    else if (attachTo) { var ab = boxOf(attachTo) || { x: attachTo.x, y: attachTo.y, w: 160, h: 30 }; placeNew(note, { x: ab.x + ab.w + 200, y: ab.y + 60 }, true); attach(note.id, attachTo.id, ''); lastRef = { kind: 'item', id: note.id, label: headingOf(note) }; return; }
    else placeNew(note);
    lastRef = { kind: 'item', id: note.id, label: headingOf(note) };
    var hasTask = /\b(muss|bis|erledigen|anrufen|schicken|senden)\b/i.test(text) && parseWhen(text);
    toast('Notiz erstellt' + (target ? ' in „' + target.title + '“.' : '.') + (hasTask ? ' Darin steht eine Frist. Soll ich eine Aufgabe daraus machen?' : ''), hasTask ? { label: 'Aufgabe anlegen', act: function () { ai('aufgabe ' + text); } } : { act: undo }); return;
  }
  // Erinnerung
  if ((m = raw.match(/^erinnere? mich\s+(.*)$/i))) {
    var wh = parseWhen(m[1]) || { day: isoDay(addDays(1)), time: '09:00', rest: m[1] };
    var at = new Date(wh.day + 'T' + (wh.time || '09:00') + ':00');
    var txt = wh.rest.replace(/^(an|daran|dass)\s+/i, '') || 'Erinnerung';
    S.reminders.push({ id: uid(), t: txt, at: at.getTime(), done: false });
    var rtl = firstTasks(); rtl.tasks.push({ id: uid(), t: txt, d: false, due: wh.day }); save(); render(); settle(rtl);
    toast('Ich erinnere dich ' + (wh.day === isoDay() ? 'heute' : wh.day === isoDay(addDays(1)) ? 'morgen' : 'am ' + fmtDay(wh.day)) + ' um ' + (wh.time || '09:00') + ' Uhr: ' + txt, { act: undo }); return;
  }
  // Aufgabe
  if ((m = raw.match(/^(?:neue\s+)?(?:aufgabe|todo|to-do)(?![a-zäöü])\s*:?\s*(.+)$/i)) || (m = raw.match(/^ich muss\s+(.+)$/i))) {
    var wa = parseWhen(m[1]), tt = (wa ? wa.rest : m[1]).replace(/^(noch)\s+/i, '').trim(), who2 = null, fm = tt.match(/\s+(?:für|an)\s+([A-ZÄÖÜa-zäöüß.]+(?:\s+[A-ZÄÖÜ][a-zäöüß]+)?)$/);
    if (fm) { var pc = contactByName(fm[1]); if (pc) { who2 = pc.name; tt = tt.slice(0, fm.index).trim(); } }
    var tl = firstTasks(); tl.tasks.push({ id: uid(), t: tt.charAt(0).toUpperCase() + tt.slice(1), d: false, due: wa && wa.day, who: who2 }); save(); renderOne(tl); settle(tl);
    lastRef = { kind: 'item', id: tl.id, label: 'Aufgaben' };
    if (who2) addLog('Aufgabe delegiert (intern)', tt + ' → ' + who2, true);
    toast('Aufgabe angelegt' + (who2 ? ' für ' + who2 : '') + (wa ? ', fällig ' + (wa.day === isoDay() ? 'heute' : fmtDay(wa.day)) : '') + ': ' + tt + (who2 ? '. ' + who2.split(' ')[0] + ' sieht sie in ihrem ORDO (simuliert).' : ''), { act: undo }); return;
  }
  // Termin
  if ((m = raw.match(/^(?:neuer\s+)?termin\s*:?\s*(.+)$/i))) {
    var we = parseWhen(m[1]); if (!we) { toast('Wann? Zum Beispiel: „Termin Zahnarzt morgen um 10“.'); return; }
    var who = null, wm = we.rest.match(/\bmit\s+(.+)$/i); if (wm) { c = contactByName(wm[1]); if (c) who = c.name; }
    var et = we.rest.replace(/\bmit\s+.+$/i, '').replace(/^(am|um|für)\s+/i, '').trim();
    S.events.push({ id: uid(), day: we.day, time: we.time || '10:00', t: et || (who ? 'Termin mit ' + who : 'Termin'), who: who }); save(); render();
    var clash = S.events.filter(function (e) { return e.day === we.day && e.time === (we.time || '10:00'); }).length > 1;
    toast('Termin eingetragen: ' + (et || 'Termin') + ', ' + fmtDay(we.day) + ', ' + (we.time || '10:00') + ' Uhr' + (who ? ' mit ' + who : '') + (clash ? '. Achtung: Da ist schon ein anderer Termin.' : ''), { act: undo }); return;
  }
  // Mindmap
  if ((m = raw.match(/^(?:mach|erstell(?:e)?)?\s*(?:mir\s+)?(?:eine\s+)?mind\s?map\s+(?:zu|über|für|von)?\s*(.+?)(?:\s*(?:mit|:)\s*(.+))?$/i))) {
    var title = m[1].trim(), list = m[2] ? m[2].split(/\s*,\s*|\s+und\s+/).filter(Boolean) : null, kids;
    if (list) kids = list.map(function (x) { return { label: x.trim().slice(0, 40), go: 'toast:Leerer Zweig. Häng Notizen oder Widgets daran.' }; });
    else {
      var ref = findOne(title), base = ref && ref.kind === 'item' ? byId(ref.id) : null, rels = base ? relations(base) : [];
      var cs = S.contacts.filter(function (x) { return scoreText(x.name + ' ' + x.firm + ' ' + x.event, title) > 30; }).concat(rels.filter(function (x) { return x.kind === 'contact'; }).map(function (x) { return S.contacts.find(function (y) { return y.id === x.ref; }); })).filter(Boolean);
      var its = S.items.filter(function (x) { return x.type !== 'node' && scoreText(textOf(x), title) > 30; }).concat(rels.filter(function (x) { return x.kind === 'item'; }).map(function (x) { return byId(x.ref); })).filter(Boolean);
      kids = [];
      cs = cs.filter(function (x, i) { return cs.indexOf(x) === i; }); its = its.filter(function (x, i) { return its.indexOf(x) === i && x.type !== 'node'; });
      if (cs.length) kids.push({ label: 'Kontakte', kids: cs.slice(0, 6).map(function (x) { return { label: x.name, go: 'contact:' + x.name }; }) });
      if (its.length) kids.push({ label: 'Inhalte', kids: its.slice(0, 6).map(function (x) { return { label: headingOf(x), go: 'item:' + x.id, ref: x.id }; }) });
      var tasks = []; S.items.forEach(function (x) { if (x.type === 'tasks') x.tasks.forEach(function (t) { if (!t.d && scoreText(t.t, title) > 25) tasks.push({ label: t.t.slice(0, 30), go: 'item:' + x.id }); }); });
      if (tasks.length) kids.push({ label: 'Aufgaben', kids: tasks.slice(0, 6) });
      if (!kids.length) kids = ['Ziele', 'Ideen', 'Aufgaben', 'Notizen'].map(function (x) { return { label: x, go: 'toast:Leerer Zweig. Häng Notizen oder Widgets daran.' }; });
    }
    var nd = placeNew({ id: uid(), type: 'node', title: title.charAt(0).toUpperCase() + title.slice(1), kids: kids });
    rs[nd.id] = []; renderRadials(); flyToItem(nd); lastRef = { kind: 'item', id: nd.id, label: nd.title };
    toast('Mindmap „' + nd.title + '“ mit ' + kids.length + ' Zweigen' + (list ? '.' : ', zusammengestellt aus allem, was dazu passt.'), { act: undo }); return;
  }
  // Bereich
  if ((m = raw.match(/^(?:neuer|neuen|leg(?:e)? (?:einen )?)?\s*bereich\s+(?:für\s+)?(.+)$/i))) {
    var c0 = viewCenter(), f = { id: uid(), type: 'frame', w: 560, h: 340, title: m[1].trim().replace(/\s+an$/i, '').slice(0, 60), collapsed: false, pinned: true, grid: 'none', vis: 'Nur ich' };
    f.x = Math.round(c0.x - 280); f.y = Math.round(c0.y - 150); S.items.push(f); render(); settle(f); save(); flyToItem(f); lastRef = { kind: 'item', id: f.id, label: f.title };
    toast('Bereich „' + f.title + '“ angelegt.', { act: undo }); return;
  }
  // Zusammenfassen
  if ((m = q.match(/^(?:fass|fasse)\s+(?:mir\s+)?(.+?)\s+zusammen$/)) || (m = q.match(/^zusammenfassung\s+(?:von|zu|für)?\s*(.+)$/))) {
    if (/^(heute|den tag|alles|meinen tag)$/.test(m[1])) { toast(dayBrief(true), { ms: 12000 }); return; }
    it = itemByName(m[1].replace(/^(die|den|das)\s+/, ''));
    if (it && it.type === 'frame') { summarizeFrame(it, true); return; }
    if (it) { toast(headingOf(it) + ': ' + (textOf(it).slice(0, 200) || 'kein Text') + '. Verknüpft mit ' + (relations(it).map(function (x) { return x.label; }).join(', ') || 'nichts') + '.', { ms: 10000 }); return; }
    toast('Was soll ich zusammenfassen? Zum Beispiel „fass die Messe zusammen“.'); return;
  }
  // Tagesüberblick
  if (/(was steht|was ist) heute (an|los)|mein tag|tagesüberblick|briefing|was muss ich heute/.test(q)) { toast(dayBrief(false), { ms: 12000 }); return; }
  // Person
  if ((m = q.match(/^(?:wer ist|was weiß ich über|infos? (?:zu|über)|zeig mir)\s+(.+?)\??$/)) && (c = contactByName(m[1]))) {
    lastRef = { kind: 'contact', id: c.id, label: c.name };
    var lastNote = c.notes[c.notes.length - 1];
    toast(c.name + (c.role ? ', ' + c.role : '') + (c.firm ? ' bei ' + c.firm : '') + '. Kennengelernt ' + fmtDay(c.date) + (c.where ? ' in ' + c.where : '') + (c.event ? ' (' + c.event + ')' : '') + '.' + (lastNote ? ' Zuletzt: ' + lastNote.t : ''), { ms: 10000 });
    openPanel('contacts', c.id); return;
  }
  if ((m = q.match(/wann (?:habe ich|hab ich)\s+(.+?)\s+(?:kennengelernt|getroffen|gesehen)/)) && (c = contactByName(m[1]))) {
    toast(c.name + ': hinzugefügt am ' + fmtDay(c.date) + (c.where ? ', ' + c.where : '') + (c.event ? ', ' + c.event : '') + '. Letzter Kontakt vor ' + daysSince(c.last || c.date) + ' Tagen.'); lastRef = { kind: 'contact', id: c.id, label: c.name }; return;
  }
  // Kontakte filtern
  if ((m = q.match(/kontakte?\b.*?\b(?:von|aus|bei|vom|in)\s+(?:der\s+|dem\s+|den\s+)?(.+)$/))) {
    var term = m[1].replace(/^(der|dem|den)\s+/, ''), ev = uniq(S.contacts.map(function (x) { return x.event; })).find(function (e) { return scoreText(e, term) > 30; });
    var br = uniq(S.contacts.map(function (x) { return x.branch; })).find(function (b) { return scoreText(b, term) > 50; });
    var fi = uniq(S.contacts.map(function (x) { return x.firm; })).find(function (b) { return scoreText(b, term) > 50; });
    cFilter = { kind: '', event: ev || '', branch: ev ? '' : br || '', firm: ev || br ? '' : fi || '', q: ev || br || fi ? '' : term };
    openPanel('contacts'); return;
  }
  if ((m = q.match(/kontakt(?:e)?[- ]?widget\s*(?:für|von|zu)?\s*(.*)$/))) {
    var e2 = uniq(S.contacts.map(function (x) { return x.event; })).find(function (e) { return m[1] && scoreText(e, m[1]) > 30; });
    placeNew({ id: uid(), type: 'contactsw', title: e2 ? 'Kontakte · ' + e2 : 'Kontakte', filter: e2 ? { event: e2 } : {} }); toast('Kontakte-Widget abgelegt.', { act: undo }); return;
  }
  // Zusammenhänge
  if ((m = q.match(/^(?:was hängt (?:mit|an)|alles (?:zu|über)|zusammenhänge (?:von|zu))\s+(.+?)(?:\s+zusammen)?\??$/))) {
    r = findOne(m[1]); if (!r) { toast('Dazu finde ich nichts.'); return; }
    if (r.kind === 'contact') { c = S.contacts.find(function (x) { return x.id === r.id; }); var its2 = S.items.filter(function (x) { return relations(x).some(function (y) { return y.kind === 'contact' && y.ref === c.id; }); }); toast(c.name + ' hängt zusammen mit: ' + (its2.map(headingOf).join(', ') || 'noch nichts auf der Fläche') + (c.event ? '. Ereignis: ' + c.event : '') + '.', { ms: 9000 }); return; }
    if (r.kind === 'item') { it = byId(r.id); var rl = relations(it); flyToItem(it); setTimeout(function () { relShown = null; showRel(it); }, 600); toast(headingOf(it) + ' hängt zusammen mit: ' + (rl.map(function (x) { return x.label; }).join(', ') || 'nichts') + '.', { ms: 9000, label: 'Als Mindmap', act: function () { ai('mindmap zu ' + headingOf(it)); } }); return; }
  }
  // Verknüpfen
  if ((m = q.match(/^verknüpf(?:e)?\s+(.+?)\s+mit\s+(.+)$/))) {
    var a = itemByName(m[1]), b = itemByName(m[2]);
    if (!a || !b) { toast('Ich finde ' + (!a ? '„' + m[1] + '“' : '„' + m[2] + '“') + ' nicht.'); return; }
    linkItems(a.id, b.id); return;
  }
  // An Zweig hängen
  if ((m = q.match(/^häng(?:e)?\s+(.+?)\s+an\s+(.+)$/))) {
    var x1 = itemByName(m[1]), path = m[2].split(/\s*(?:›|>|\/)\s*/), nd2 = itemByName(path[0]);
    if (!x1 || !nd2 || nd2.type !== 'node') { toast('Sag es so: „häng die Notiz an Kunde Nordwerk › Angebote“.'); return; }
    var key = '', lst = nd2.kids || [];
    for (var pi = 1; pi < path.length; pi++) { var idx = lst.findIndex(function (k) { return scoreText(k.label, path[pi]) > 40; }); if (idx < 0) break; key = key ? key + '.' + idx : String(idx); lst = lst[idx].kids || []; }
    attach(x1.id, nd2.id, key); return;
  }
  // Sticker
  if ((m = q.match(/(?:kleb|klebe|markier|markiere)\s+(?:einen?\s+)?(?:„?(\w+)“?[- ]?sticker\s+auf\s+(.+)|(.+?)\s+als\s+(\w+))/))) {
    var name = m[1] || m[4], tgt = itemByName(m[2] || m[3]), stk = STICKERS.find(function (s) { return s.toLowerCase() === String(name).toLowerCase(); }) || (name.charAt(0).toUpperCase() + name.slice(1));
    if (!tgt) { toast('Worauf soll der Sticker?'); return; }
    tgt.stk = stk; save(); render(); flyToItem(tgt); toast('Sticker „' + stk + '“ auf ' + headingOf(tgt) + '.', { act: undo }); return;
  }
  // Verschieben
  if ((m = q.match(/^(?:schieb|schiebe|verschieb|verschiebe|leg|lege)\s+(.+?)\s+(nach rechts|nach links|nach oben|nach unten|in die mitte|zur mitte|in den bereich .+|nach .+|zu .+)$/))) {
    it = itemByName(m[1]); if (!it) { toast('Was soll ich verschieben?'); return; }
    var dir = m[2], d = { 'nach rechts': [260, 0], 'nach links': [-260, 0], 'nach oben': [0, -200], 'nach unten': [0, 200] }[dir];
    if (d) moveItem(it, d[0], d[1], true);
    else if (/mitte/.test(dir)) { var cc = viewCenter(), bb = boxOf(it); moveItem(it, cc.x - bb.x - bb.w / 2, cc.y - bb.y - bb.h / 2, true); }
    else { var fr = itemByName(dir.replace(/^(in den bereich|nach|zu)\s+/, '')); if (fr && fr.type === 'frame') { fr.collapsed = false; render(); it.parent = fr.id; var b2 = boxOf(it); moveItem(it, fr.x + 30 - b2.x, fr.y + 40 - b2.y, true); } }
    settle(it); save(); render(); toast('Verschoben.', { act: undo }); return;
  }
  // Aufräumen
  if (/^(räum auf|aufräumen|ordne|sortier(e)? (alles|die fläche))/.test(q)) { tidy(); return; }
  // Rahmen auf/zu/fixieren
  if ((m = q.match(/^(klapp|klappe)\s+(.+?)\s+(zu|auf)$/)) || (m = q.match(/^(fixier|fixiere|löse)\s+(.+)$/))) {
    it = itemByName(m[2]); if (!it) { toast('Ich finde „' + m[2] + '“ nicht.'); return; }
    if (/fixier/.test(m[1])) { if (!it.pinned) togglePin(it); return; }
    if (m[1] === 'löse') { if (it.pinned) togglePin(it); return; }
    if (it.type === 'frame') { if (m[3] === 'zu') { it.collapsed = true; save(); render(); } else flyToItem(it); } return;
  }
  // Startansicht
  if ((m = q.match(/^(.+?)\s+(?:morgen|übermorgen)\s+als\s+start(?:ansicht)?$/)) || (m = q.match(/^(?:zeig|zeige)\s+(?:mir\s+)?(?:morgen|übermorgen)\s+(?:beim öffnen\s+)?(.+?)(?:\s+als start(?:ansicht)?)?$/))) {
    it = itemByName(m[1].replace(/^(den|die|das)\s+/, '')); if (!it) { toast('Welcher Bereich?'); return; }
    var dd2 = /übermorgen/.test(q) ? isoDay(addDays(2)) : isoDay(addDays(1));
    S.startOverride = { id: it.id, date: dd2 }; save(); toast('Am ' + fmtDay(dd2) + ' öffnet ORDO direkt mit „' + headingOf(it) + '“. Danach wieder die Mitte.'); return;
  }
  // Gast-Link
  if ((m = q.match(/gast[- ]?link\s+(?:für|zu)\s+(.+?)(?:\s+(\d+)\s+tage?)?$/))) { it = itemByName(m[1]); if (!it) { toast('Für welchen Bereich?'); return; } guestLink(it, +m[2] || 7); return; }
  // Übergabe
  if ((m = q.match(/^übergib\s+(.+?)\s+(?:bis\s+(\S+)\s+)?an\s+(.+?)(?:\s+bis\s+(\S+))?$/))) {
    it = itemByName(m[1]); c = contactByName(m[3]);
    if (!it || !c) { toast('Sag es so: „übergib die Messe bis 31.12. an Sara“.'); return; }
    var until = parseWhen('am ' + (m[2] || m[4] || '')); handover(it, c, until ? until.day : isoDay(addDays(14))); return;
  }
  // Teilen
  if ((m = q.match(/^(?:teile|teil|poste|sende|schick|schicke)\s+(.+?)(?:\s+(?:auf|per|an|über|via)\s+(.+))?$/))) {
    it = itemByName(m[1]) || byId(sel[0]); var dest = m[2] ? (/mail/.test(m[2]) ? 'E-Mail' : /linked/.test(m[2]) ? 'LinkedIn' : /slack/.test(m[2]) ? 'Slack' : /teams/.test(m[2]) ? 'Teams' : m[2]) : null;
    shareItem(it, dest); return;
  }
  // Rechnen
  if ((r = smartCalc(q))) { toast(r, { ms: 9000, label: 'In den Rechner', act: function () { var cw = S.items.find(function (x) { return x.type === 'calc'; }); if (cw) { cw.disp = r.split('= ').pop(); save(); flyToItem(cw); renderOne(cw); } } }); return; }
  // Vorlieben
  if (/(immer|standardmäßig).*(erweitert|wissenschaft)/.test(q) && /rechner/.test(q)) { S.prefs.calcAdv = true; S.items.forEach(function (x) { if (x.type === 'calc') delete x.adv; }); save(); render(); toast('Gemerkt: Der Rechner öffnet ab jetzt immer erweitert.'); return; }
  if (/rechner/.test(q) && /einfach/.test(q) && /immer/.test(q)) { S.prefs.calcAdv = false; save(); render(); toast('Gemerkt: Rechner wieder einfach.'); return; }
  // Arbeitszeit
  if ((m = q.match(/ab (\d{1,2}) uhr/)) && /(ruhe|keine|nur dringend|feierabend|benachrichtigung|meldung)/.test(q)) { S.settings.workEnd = clamp(+m[1], 12, 23); save(); renderBadge(); toast('Ab ' + S.settings.workEnd + ' Uhr zeige ich nur noch Dringendes. Der Rest wartet bis morgen.'); return; }
  if ((m = q.match(/arbeitszeit\s+(?:von\s+)?(\d{1,2})\s*(?:bis|-)\s*(\d{1,2})/))) { S.settings.workStart = +m[1]; S.settings.workEnd = +m[2]; save(); toast('Arbeitszeit ' + m[1] + ' bis ' + m[2] + ' Uhr.'); return; }
  // Meldungs-Vorlieben
  if ((m = q.match(/(?:sag|gib) mir (?:immer )?bescheid,? wenn\s+(.+?)\s+(?:schreibt|antwortet|sich meldet)/))) { c = contactByName(m[1]); if (c) { c.vip = true; save(); toast('Gemerkt: Meldet sich ' + c.name + ', sage ich sofort Bescheid, auch nach Feierabend.'); return; } }
  if ((m = q.match(/(\w+)[- ]?meldungen\s+nur\s+(einmal|1 ?mal)\s+(?:am|pro)\s+tag/))) { S.weights[m[1]] = 'daily'; save(); toast('Gemerkt: ' + m[1] + '-Meldungen kommen gesammelt einmal am Tag.'); return; }
  // Aussehen
  if (/\b(dunk\w*|dark|nachtmodus)\b/.test(q) && /\b(modus|mode|design|an|ansicht|machen|dunkler|nachtmodus)\b/.test(q)) { S.settings.dark = true; applyTheme(); save(); toast('Dunkler Modus.'); return; }
  if (/\b(hell\w*|light)\b/.test(q) && /\b(modus|mode|design|wieder|mach|machen)\b/.test(q)) { S.settings.dark = false; applyTheme(); save(); toast('Heller Modus.'); return; }
  if ((m = q.match(/raster\s+(aus|kein|punkte|linien|kästchen|karos?)/))) { S.settings.grid = { aus: 'none', kein: 'none', punkte: 'dots', linien: 'lines', 'kästchen': 'squares', karo: 'squares', karos: 'squares' }[m[1]]; save(); applyView(); toast('Raster: ' + m[1] + '.'); return; }
  if ((m = q.match(/hintergrund\s+(weiß|grau|grün|blau|beige|sand|lila)/))) { S.settings.bg = { 'weiß': '#FBFBFA', grau: '#F4F5F6', 'grün': '#EFF3EF', blau: '#EEF2F6', beige: '#F5F2EC', sand: '#F5F2EC', lila: '#F2F0F5' }[m[1]]; save(); applyView(); toast('Hintergrund ' + m[1] + '.'); return; }
  // Timer, Fokus
  if ((m = q.match(/timer\s+(?:für\s+)?(\d+)\s*(?:min|minuten)?/))) { var tw = placeNew({ id: uid(), type: 'timer', min: +m[1], left: +m[1] * 60, run: Date.now() }); flyToItem(tw); toast('Timer läuft: ' + m[1] + ' Minuten.', { act: undo }); return; }
  if (/(fokus|konzentration)\s*(töne|musik|sound)?\s*(regen|rauschen|café|cafe)?/.test(q) && /(fokus|konzentr)/.test(q)) { var kind = /regen/.test(q) ? 'rain' : /caf/.test(q) ? 'cafe' : 'brown'; if (!S.items.some(function (x) { return x.type === 'focus'; })) placeNew({ id: uid(), type: 'focus' }); toggleFocus(kind); toast(focusOn ? 'Fokus-Töne an.' : 'Fokus-Töne aus.'); return; }
  // Call, Messe
  if ((m = q.match(/^(?:starte?|beginne)?\s*(?:einen\s+)?(?:call|anruf|videocall|meeting)(?:\s+(?:mit|starten))?\s*(.*)$/)) && /call|anruf|meeting/.test(q) && !/plan/.test(q)) { c = m[1] ? contactByName(m[1]) : null; openCall(c); return; }
  if (/messe[- ]?modus/.test(q)) { openMesse(); return; }
  if (/visitenkarte/.test(q) && /(scan|foto|lesen|einlesen)/.test(q)) { $('#scanIn').click(); return; }
  if (/(foto|bild|datei|dokument).*(hochladen|laden|einfügen|ablegen)|^(hochladen|upload)/.test(q)) { $('#fileIn').click(); return; }
  // Vorlagen, Integrationen
  if ((m = q.match(/^vorlage\s+(.+)$/))) { var tp = TEMPLATES.find(function (x) { return scoreText(x.n, m[1]) > 30; }); if (tp) { insertTemplate(tp); return; } openPanel('templates'); return; }
  if ((m = q.match(/^(?:verbinde|verbinden|integriere)\s+(.+)$/))) { connectIntegration(m[1]); return; }
  // Widgets
  if ((m = q.match(/^(?:mach|leg|lege|zeig|zeige)\s+(?:mir\s+)?(.+?)\s+als widget/)) || (m = q.match(/^widget\s+(.+)$/))) {
    var wn = m[1].replace(/^(den|die|das|ein|einen|eine)\s+/, ''), type = /woche/.test(wn) ? 'week' : /rechner/.test(wn) ? 'calc' : /aufgabe|todo/.test(wn) ? 'tasks' : /kontakt/.test(wn) ? 'contactsw' : /timer/.test(wn) ? 'timer' : /heute|kalender|termin/.test(wn) ? 'today' : /fokus|töne/.test(wn) ? 'focus' : null;
    if (type) { var wd = placeNew({ id: uid(), type: type, tasks: type === 'tasks' ? [] : undefined, min: 25, left: 1500 }); flyToItem(wd); toast(WNAMES[type] + ' liegt jetzt auf deiner Fläche.', { act: undo }); return; }
    r = findOne(wn); if (r && r.kind === 'item') { var src2 = byId(r.id), cen2 = viewCenter(); var view = placeNew({ id: uid(), type: 'node', title: headingOf(src2), kids: [{ label: 'Öffnen', go: 'item:' + src2.id, ref: src2.id }] }, cen2); toast('Verknüpfung zu „' + headingOf(src2) + '“ auf die Startseite gelegt (kein Duplikat).'); lastRef = { kind: 'item', id: view.id, label: view.title }; return; }
    toast('Dieses Widget kenne ich noch nicht.'); return;
  }
  // Löschen, Umbenennen
  if ((m = q.match(/^(?:lösch|lösche|entferne)\s+(.+)$/))) { it = itemByName(m[1]); if (!it) { toast('Was soll ich löschen?'); return; } confirmDlg('„' + headingOf(it) + '“ löschen?', 'Du kannst es danach mit Rückgängig wiederholen.', 'Löschen').then(function (ok) { if (ok) delItems([it.id]); }); return; }
  if ((m = raw.match(/^benenne\s+(.+?)\s+um\s+in\s+(.+)$/i))) { it = itemByName(m[1].toLowerCase()); if (!it) { toast('Was soll ich umbenennen?'); return; } if (it.title != null) it.title = m[2]; else it.text = m[2]; save(); render(); toast('Umbenannt in „' + m[2] + '“.', { act: undo }); return; }
  // Navigation
  if (/^(zeig alles|alles zeigen|übersicht|raus ?zoomen)$/.test(q)) { fitAll(); return; }
  if (/^(mitte|zur mitte|start|startseite|home|geh zur mitte)$/.test(q)) { goHome(); return; }
  if (/^zoom (rein|näher)/.test(q)) { zoomAt(1.4); return; }
  if (/^zoom (raus|weiter)/.test(q)) { zoomAt(1 / 1.4); return; }
  // Bereiche öffnen
  var panelMap = { kontakte: 'contacts', adressbuch: 'contacts', karte: 'card', kontaktkarte: 'card', meldungen: 'inbox', archiv: 'archive', firmenarchiv: 'archive', integrationen: 'integrations', vorlagen: 'templates', sicherheit: 'security', protokoll: 'security', einstellungen: 'settings' };
  w = q.replace(/^(öffne|zeig|zeige|zu den|zu|die|meine|mein)\s+/g, '').replace(/^(die|meine|mein)\s+/, '');
  if (panelMap[w]) { openPanel(panelMap[w]); return; }
  // Suchen
  if ((m = q.match(/^(?:zeige|zeig|öffne|suche|such|finde|wo ist|wo sind|geh zu|gehe zu|spring zu)(?:\s+mir)?(?:\s+(?:die|den|das|nach|alle))?\s+(.+)$/))) { r = findOne(m[1]); if (openRef(r)) { if (r.kind === 'item') toast('Gefunden: ' + r.label); return; } toast('Dazu habe ich nichts gefunden.'); return; }
  if (typeof aiLate === 'function' && aiLate(raw, q)) return;
  r = findOne(q);
  if (r && r.s > 40) { openRef(r); return; }
  var guess = CMDS.map(function (x) { var s = Math.max.apply(0, [x.l].concat(x.a).map(function (y) { return scoreText(y, q); })); return { x: x, s: s }; }).sort(function (a, b) { return b.s - a.s; })[0];
  if (guess && guess.s > 15) { toast('Meintest du „' + guess.x.l + '“?', { label: 'Ja', act: guess.x.run }); return; }
  if (r) { openRef(r); return; }
  toast('Das habe ich nicht verstanden. Tipp: „hilfe“ zeigt, was ich kann.');
}

/* Rechnen in Sprache */
function deParse(s) { return parseFloat(String(s).replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')); }
function fmtNum(v, d) { return v.toLocaleString('de-DE', { maximumFractionDigits: d == null ? 2 : d }); }
function smartCalc(q) {
  var m;
  if ((m = q.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:von|aus)\s*(\d+(?:[.,]\d+)*)/))) { var v = deParse(m[2]) * deParse(m[1]) / 100; return m[1] + ' % von ' + m[2] + ' = ' + fmtNum(v); }
  if ((m = q.match(/(\d+(?:[.,]\d+)?)\s*%\s*(rabatt|nachlass|skonto|abzug|aufschlag)\s*(?:auf|von|bei)\s*(\d+(?:[.,]\d+)*)/))) { var base = deParse(m[3]), pc = deParse(m[1]), up = m[2] === 'aufschlag', res = base * (up ? 1 + pc / 100 : 1 - pc / 100); return fmtNum(base) + (up ? ' + ' : ' − ') + m[1] + ' % = ' + fmtNum(res) + ' (' + (up ? 'Aufschlag ' : 'Ersparnis ') + fmtNum(Math.abs(res - base)) + ')'; }
  if ((m = q.match(/(\d+(?:[.,]\d+)*)\s*(?:€|euro)?\s*netto\s*(?:in|zu|=)?\s*brutto/)) || (m = q.match(/(\d+(?:[.,]\d+)*)\s*(?:€|euro)?\s*(?:plus|\+|mit)\s*(?:mwst|mehrwertsteuer|ust)/))) { var n = deParse(m[1]); return fmtNum(n) + ' € netto = ' + fmtNum(n * 1.19) + ' € brutto (19 % MwSt: ' + fmtNum(n * 0.19) + ' €)'; }
  if ((m = q.match(/(\d+(?:[.,]\d+)*)\s*(?:€|euro)?\s*brutto\s*(?:in|zu|=)?\s*netto/))) { var b = deParse(m[1]); return fmtNum(b) + ' € brutto = ' + fmtNum(b / 1.19) + ' € netto'; }
  if ((m = q.match(/wie viele tage (?:bis|noch bis)\s+(.+)$/))) { var w = parseWhen('am ' + m[1]) || parseWhen(m[1]); if (w) { var d = Math.ceil((new Date(w.day + 'T00:00:00') - new Date(isoDay() + 'T00:00:00')) / 864e5); return 'Noch ' + d + ' Tage bis ' + fmtDay(w.day) + '.'; } }
  if (/^(wie spät|wieviel uhr|wie viel uhr)/.test(q)) return 'Es ist ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr.';
  if (/^(welcher tag|welches datum|den wievielten)/.test(q)) return 'Heute ist ' + new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '.';
  var units = { km: ['m', 1000], m: ['cm', 100], kg: ['g', 1000], h: ['min', 60], stunden: ['minuten', 60], meilen: ['km', 1.60934], l: ['ml', 1000] };
  if ((m = q.match(/(\d+(?:[.,]\d+)?)\s*(km|m|kg|h|stunden|meilen|l)\s+(?:in|zu)\s+(m|cm|g|min|minuten|km|ml)\b/)) && units[m[2]] && units[m[2]][0] === m[3]) return m[1] + ' ' + m[2] + ' = ' + fmtNum(deParse(m[1]) * units[m[2]][1]) + ' ' + m[3];
  var ex = q.replace(/^(rechne|berechne|was ist|was sind|wieviel ist|wie viel ist|was kostet|was kosten|was macht|was ergibt|wie viel sind|wieviel sind)\s+/, '').replace(/\s*(€|euro)\b/g, '').replace(/mal|x/g, '*').replace(/geteilt durch|durch/g, '/').replace(/plus/g, '+').replace(/minus/g, '-').replace(/hoch\s*2|²/g, '^2').replace(/,/g, '.').replace(/\s+/g, '');
  if (/^[0-9+\-*/().%^]+$/.test(ex) && /[+\-*/^%]/.test(ex) && /\d/.test(ex)) {
    ex = ex.replace(/(\d+(?:\.\d+)?)\^2/g, '($1*$1)');
    var v2 = safeEval(ex); if (isFinite(v2)) return ex.replace(/\*/g, '×').replace(/\//g, '÷').replace(/\./g, ',') + ' = ' + fmtNum(v2, 6);
  }
  return null;
}

/* Überblick */
function dayBrief(full) {
  var ev = todayEvents(), now = new Date().toTimeString().slice(0, 5), next = ev.filter(function (e) { return e.time >= now; });
  var tasks = []; S.items.forEach(function (t) { if (t.type === 'tasks') t.tasks.forEach(function (x) { if (!x.d && x.due && x.due <= isoDay()) tasks.push(x.t); }); });
  var urgent = S.inbox.filter(function (m) { return m.urgent && !m.read; });
  var keep = S.contacts.filter(function (c) { return c.keep && daysSince(c.last || c.date) > c.keep; });
  var parts = [];
  parts.push(ev.length ? (next.length ? 'Als Nächstes: ' + next[0].time + ' ' + next[0].t + (next.length > 1 ? ' (+' + (next.length - 1) + ')' : '') : 'Alle ' + ev.length + ' Termine heute sind vorbei') : 'Heute keine Termine');
  parts.push(tasks.length ? tasks.length + ' fällige Aufgabe' + (tasks.length > 1 ? 'n' : '') + ': ' + tasks.slice(0, 2).join(', ') : 'Keine fälligen Aufgaben');
  if (urgent.length) parts.push('Nicht vergessen: ' + urgent[0].t);
  else if (keep.length && full) parts.push('Melde dich mal bei ' + keep[0].name);
  return parts.join(' · ') + '.';
}
function summarizeFrame(f, show) {
  var kids = S.items.filter(function (i) { return i.parent === f.id; }), cs = S.contacts.filter(function (c) { return c.event === f.title; });
  var notes = kids.filter(function (k) { return k.type === 'sticky'; }).map(function (k) { return k.text.split('\n')[0]; });
  var open = []; kids.forEach(function (k) { if (k.type === 'tasks') k.tasks.forEach(function (t) { if (!t.d) open.push(t.t); }); });
  var files = kids.filter(function (k) { return k.type === 'file' || k.type === 'image'; }).length;
  f.summary = f.title + ': ' + kids.length + ' Inhalte, ' + cs.length + ' Kontakte' + (cs.length ? ' (' + cs.slice(0, 3).map(function (c) { return c.name; }).join(', ') + (cs.length > 3 ? ' …' : '') + ')' : '') + (files ? ', ' + files + ' Dateien' : '') + '. ' +
    (notes.length ? 'Notizen: ' + notes.slice(0, 3).join(' · ') + '. ' : '') + (open.length ? 'Offen: ' + open.slice(0, 3).join(', ') + '.' : 'Nichts offen.');
  f.collapsed = true; f.pinned = false; delete rs[f.id]; save(); render();
  if (show) { flyToItem(f); f.collapsed = true; render(); setTimeout(function () { activate(f.id, ''); }, 650); toast(f.summary + ' Der Bereich ist jetzt ein Schriftzug, beim Darüberfahren siehst du alles.', { ms: 12000, act: undo }); }
}
function tidy() {
  var loose = S.items.filter(function (i) { return i.type !== 'frame' && !i.parent; });
  var order = { today: 0, tasks: 1, calc: 2, timer: 3, focus: 4, contactsw: 5, sticky: 6, text: 7, image: 8, file: 9, node: 10 };
  loose.sort(function (a, b) { return (order[a.type] || 0) - (order[b.type] || 0); });
  var c = viewCenter(), x = c.x - 560, y = c.y - 260, rowH = 0, x0 = x;
  loose.forEach(function (it) { var b = boxOf(it); if (!b) return; if (x + b.w > x0 + 1120) { x = x0; y += rowH + 40; rowH = 0; } moveItem(it, x - b.x, y - b.y, true); x += b.w + 40; rowH = Math.max(rowH, b.h); });
  loose.forEach(function (it) { settle(it); });
  save(); toast('Aufgeräumt: ' + loose.length + ' Objekte nach Art sortiert, nichts überlappt.', { act: undo });
}

/* ---------------- Vorschlagsliste (Befehlsleiste) ---------------- */
var suggIdx = -1, suggData = [];
function showSugg() {
  var q = norm($('#cmd').value), box = $('#sugg');
  if (q.charAt(0) === ':' && typeof colonSugg === 'function') {
    suggData = colonSugg(q);
  } else if (!q) {
    suggData = (typeof proactiveSugg === 'function' ? proactiveSugg() : []).concat([{ l: 'Was steht heute an?', sub: 'Befehl', run: function () { ai('was steht heute an'); } }, { l: 'Mindmap zu …', sub: 'Befehl', run: function () { cmdInput('mindmap zu '); } }, { l: 'Erinnere mich morgen um 9 an …', sub: 'Befehl', run: function () { cmdInput('erinnere mich morgen um 9 an '); } }, { l: 'Räum auf', sub: 'Befehl', run: function () { ai('räum auf'); } }, { l: 'Alles, was ich kann', sub: 'Hilfe', run: function () { openPanel('help'); } }]).slice(0, 6);
  } else {
    var res = findAll(q).slice(0, 5).map(function (r) { return { l: r.label, sub: r.sub, run: function () { openRef(r); } }; });
    var cm = CMDS.map(function (x) { var s = Math.max.apply(0, [x.l].concat(x.a).map(function (y) { return scoreText(y, q.split(' ')[0]) || scoreText(y, q); })); return { x: x, s: s }; }).filter(function (o) { return o.s > 30; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 3).map(function (o) { return { l: o.x.l, sub: 'Befehl', run: o.x.run }; });
    var calc = smartCalc(q); suggData = (calc ? [{ l: calc, sub: 'Ergebnis', run: function () { ai(q); } }] : []).concat(cm.length && cm[0] && !res.length ? cm.concat(res) : res.concat(cm));
    suggData.unshift({ l: '„' + $('#cmd').value.trim() + '“', sub: 'Ausführen ↵', run: function () { ai($('#cmd').value); }, me: true });
    suggData = suggData.slice(0, 7);
  }
  suggIdx = q ? 0 : -1;
  box.innerHTML = suggData.map(function (s, i) { return '<button type="button" role="option" class="sg' + (i === suggIdx ? ' is-on' : '') + (s.me ? ' sg-me' : '') + '" data-sg="' + i + '"><span>' + esc(s.l) + '</span><small>' + esc(s.sub) + '</small></button>'; }).join('');
  box.hidden = false;
}
function hideSugg() { $('#sugg').hidden = true; suggIdx = -1; }
var cmdEl = $('#cmd');
cmdEl.addEventListener('focus', showSugg);
cmdEl.addEventListener('input', showSugg);
cmdEl.addEventListener('blur', function () { setTimeout(hideSugg, 150); });
cmdEl.addEventListener('keydown', function (e) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!suggData.length) return; suggIdx = (suggIdx + (e.key === 'ArrowDown' ? 1 : -1) + suggData.length) % suggData.length; $$('#sugg .sg').forEach(function (b, i) { b.classList.toggle('is-on', i === suggIdx); }); }
  if (e.key === 'Escape') { cmdEl.value = ''; cmdEl.blur(); }
});
$('#sugg').addEventListener('pointerdown', function (e) { e.preventDefault(); var b = e.target.closest('[data-sg]'); if (!b) return; var s = suggData[+b.getAttribute('data-sg')]; var keep = s.run.toString().indexOf('cmdInput') >= 0; if (!keep) { cmdEl.value = ''; cmdEl.blur(); } s.run(); });
$('#cmdForm').addEventListener('submit', function (e) {
  e.preventDefault();
  var q = cmdEl.value.trim(), s = suggData[suggIdx];
  if (s && !s.me && suggIdx > 0) { cmdEl.value = ''; cmdEl.blur(); s.run(); return; }
  if (!q) return;
  cmdEl.value = ''; cmdEl.blur(); hideSugg(); ai(q);
});


/* Wochenrückblick, Mail-Entwurf, Geburtstage, Gruppieren, Drucken */
function weekStart() { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }
function weekReview() {
  var ws = weekStart(), done = [], open = 0;
  S.items.forEach(function (t) { if (t.type === 'tasks') t.tasks.forEach(function (x) { if (x.d && (x.doneAt || 0) >= ws) done.push(x.t); else if (!x.d) open++; }); });
  var newC = S.contacts.filter(function (c) { return new Date(c.date + 'T12:00:00').getTime() >= ws; });
  var calls = S.items.filter(function (i) { return i.type === 'frame' && /^Call /.test(i.title) && (i.created || 0) >= ws; });
  var made = S.items.filter(function (i) { return (i.created || 0) >= ws && i.type !== 'frame'; }).length;
  var evs = S.events.filter(function (e) { var t = new Date(e.day + 'T12:00:00').getTime(); return !e.rep && t >= ws && t < ws + 7 * 864e5; }).length;
  var txt = 'Diese Woche: ' + done.length + (done.length === 1 ? ' Aufgabe' : ' Aufgaben') + ' erledigt' + (done.length ? ' (' + done.slice(0, 3).join(', ') + (done.length > 3 ? ' …' : '') + ')' : '') + ', ' + open + ' offen. ' + newC.length + (newC.length === 1 ? ' neuer Kontakt' : ' neue Kontakte') + (newC.length ? ' (' + newC.slice(0, 3).map(function (c) { return c.name; }).join(', ') + ')' : '') + ', ' + calls.length + (calls.length === 1 ? ' Call, ' : ' Calls, ') + evs + (evs === 1 ? ' Termin, ' : ' Termine, ') + made + (made === 1 ? ' neuer Inhalt' : ' neue Inhalte') + ' auf dem Whiteboard.';
  toast(txt, { ms: 14000, label: 'Als Notiz', act: function () { placeNew({ id: uid(), type: 'sticky', color: 'paper', text: 'Wochenrückblick ' + new Date().toLocaleDateString('de-DE') + '\n\n' + txt.replace('Diese Woche: ', '') }); } });
}
function mailDraft(c, kind) {
  var first = c.name.replace(/^(Dr\.|Prof\.)\s*/, '').split(' ')[0], last = c.notes[c.notes.length - 1], ev = c.event;
  var formal = c.kind !== 'privat' && !/(Team)/.test((c.tags || []).join(' '));
  var hi = formal ? 'Guten Tag ' + (/^Dr\./.test(c.name) ? 'Frau Dr. ' + c.name.split(' ').slice(-1)[0] : c.name) + ',' : 'Hallo ' + first + ',';
  var body = /dank/.test(kind || '') ? 'vielen Dank für Ihre Zeit' + (ev ? ' auf der ' + ev : '') + '. Ich habe mich sehr über das Gespräch gefreut.' :
    'ich wollte kurz nachfassen' + (last ? ': ' + last.t.replace(/^Call:\s*/i, '').replace(/\.$/, '') + '.' : '.') + ' Passt Ihnen nächste Woche ein kurzer Termin?';
  if (!formal) body = body.replace(/Ihnen/g, 'dir').replace(/Ihre/g, 'deine').replace(/Ihr/g, 'dein');
  var text = hi + '\n\n' + body + '\n\nViele Grüße\n' + S.card.name;
  dialog('Entwurf an ' + c.name, '<p class="fine">Aus deinen Notizen zu ' + esc(first) + ' geschrieben. Bearbeite ihn frei.</p><label class="field"><textarea name="m" rows="9">' + esc(text) + '</textarea></label>', [{ label: 'Abbrechen', value: null }, { label: 'Als Notiz', value: 'note' }, { label: 'Senden …', value: 'send', dark: true }]).then(function (r) {
    if (!r) return;
    if (r.v === 'note') { placeNew({ id: uid(), type: 'sticky', color: 'paper', text: 'Entwurf an ' + c.name + ':\n\n' + r.f.m }); toast('Entwurf als Notiz abgelegt.', { act: undo }); return; }
    openGate({ title: 'E-Mail an ' + c.name, what: 'E-Mail: „' + r.f.m.slice(0, 80).replace(/\n/g, ' ') + ' …“', dest: 'E-Mail', who: c.name + (c.email ? ' (' + c.email + ')' : ''), notIn: 'Keine Anhänge, keine anderen Notizen.', okMsg: 'Freigegeben und protokolliert. (Testversion: nichts gesendet)', onYes: function () { c.last = isoDay(); c.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: 'E-Mail geschickt' }); save(); } });
  });
}
function upcomingBirthdays(days) {
  var now = new Date(); now.setHours(0, 0, 0, 0);
  return S.contacts.filter(function (c) { return c.bday; }).map(function (c) {
    var p = c.bday.split('-'), d = new Date(now.getFullYear(), +p[0] - 1, +p[1]); if (d < now) d.setFullYear(d.getFullYear() + 1);
    return { c: c, d: Math.round((d - now) / 864e5) };
  }).filter(function (x) { return x.d <= days; }).sort(function (a, b) { return a.d - b.d; });
}
function groupToFrame(ids) {
  var bs = ids.map(byId).filter(function (i) { return i && i.type !== 'frame'; }).map(boxOf).filter(Boolean);
  if (!bs.length) return;
  var x0 = Math.min.apply(0, bs.map(function (b) { return b.x; })) - 36, y0 = Math.min.apply(0, bs.map(function (b) { return b.y; })) - 44;
  var x1 = Math.max.apply(0, bs.map(function (b) { return b.x + b.w; })) + 36, y1 = Math.max.apply(0, bs.map(function (b) { return b.y + b.h; })) + 36;
  askText('Name für den Bereich', '', 'z. B. Kunde, Projekt, Ereignis').then(function (t) {
    if (!t) return;
    var f = { id: uid(), type: 'frame', x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0), title: t.slice(0, 60), collapsed: false, pinned: true, grid: 'none', vis: 'Nur ich', created: Date.now() };
    ids.forEach(function (id) { var it = byId(id); if (it && it.type !== 'frame') it.parent = f.id; });
    S.items.push(f); render(); settle(f); setSel([]); save();
    toast('Bereich „' + f.title + '“ mit ' + bs.length + ' Objekten.', { act: undo });
  });
}
function printFrame(f) {
  var kids = S.items.filter(function (i) { return i.parent === f.id; }), cs = S.contacts.filter(function (c) { return c.event === f.title; });
  var h = '<h1>' + esc(f.title) + '</h1><p class="pm">ORDO · ' + new Date().toLocaleDateString('de-DE') + '</p>' + (f.summary ? '<p><b>Zusammenfassung.</b> ' + esc(f.summary) + '</p>' : '');
  kids.forEach(function (k) {
    if (k.type === 'sticky' || k.type === 'text') h += '<div class="pi">' + esc(k.text).replace(/\n/g, '<br>') + '</div>';
    else if (k.type === 'tasks') h += '<div class="pi"><b>' + esc(k.title || 'Aufgaben') + '</b><ul>' + k.tasks.map(function (t) { return '<li>' + (t.d ? '☑ ' : '☐ ') + esc(t.t) + '</li>'; }).join('') + '</ul></div>';
    else if (k.type === 'image') h += '<div class="pi"><img src="' + esc(k.src) + '" alt=""></div>';
    else if (k.type === 'file') h += '<div class="pi">Datei: ' + esc(k.name) + '</div>';
    else if (k.type === 'contactsw') h += '<div class="pi"><b>Kontakte</b><ul>' + contactList(k.filter).map(function (c) { return '<li>' + esc(c.name) + (c.firm ? ', ' + esc(c.firm) : '') + '</li>'; }).join('') + '</ul></div>';
  });
  if (cs.length && !kids.some(function (k) { return k.type === 'contactsw'; })) h += '<div class="pi"><b>Kontakte</b><ul>' + cs.map(function (c) { return '<li>' + esc(c.name) + '</li>'; }).join('') + '</ul></div>';
  $('#print').innerHTML = h; addLog('Drucken (eigenes Gerät)', 'Bereich ' + f.title, true);
  setTimeout(function () { window.print(); }, 60);
}