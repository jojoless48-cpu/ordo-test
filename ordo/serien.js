/* ORDO Testversion · Terminserien: einzelne Termine verschieben, ausfallen lassen, ab einem Tag ändern, Serie beenden.
   Datenfelder an einer Serie (S.events[], rep 'd' | 'w'):
     ex[]   Tage (ISO), an denen die Serie nicht stattfindet
     until  letzter möglicher Tag der Serie (ISO, einschließlich)
   Datenfelder an einem herausgelösten Termin: sid (ID der Serie), sday (ursprünglicher Tag in der Serie)
   Aufbau: 1. Regeln (ohne Oberfläche), 2. Termin-Fenster (ersetzt eventDialog aus apps.js/hub.js), 3. Sätze für die KI. */
'use strict';

/* ---------------- 1. Regeln ---------------- */
function dayShift(iso, n) { return isoDay(addDays(n, iso + 'T12:00:00')); }
function dayDiff(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
function isoWd(iso) { return new Date(iso + 'T12:00:00').getDay(); }
/* Findet die Serie e an Tag d statt? */
function seriesHas(e, d) {
  if (!e.rep || d < e.day || (e.until && d > e.until) || (e.ex || []).indexOf(d) >= 0) return false;
  return e.rep === 'd' || isoWd(d) === e.wd;
}
/* Nächster Termin der Serie ab einem Tag (sonst ab jetzt); null, wenn keiner mehr kommt */
function seriesNext(e, from) {
  var d = from || isoDay(); if (d < e.day) d = e.day;
  if (!from && d === isoDay() && e.time < new Date().toTimeString().slice(0, 5)) d = dayShift(d, 1);
  for (var i = 0; i < 400; i++) { if (seriesHas(e, d)) return d; d = dayShift(d, 1); }
  return null;
}
function seriesRule(e) {
  return (e.rep === 'd' ? 'täglich' : 'jeden ' + cap(WDAYS[e.wd])) + ', ' + e.time + ' Uhr' + (e.until ? ', bis ' + fmtDay(e.until) : '');
}
function seriesOf(e) { return e.sid ? S.events.find(function (x) { return x.id === e.sid && x.rep; }) || null : null; }
function setEventFields(e, p) { ['t', 'time', 'who', 'acc'].forEach(function (k) { if (k in p) { if (p[k]) e[k] = p[k]; else if (k !== 't' && k !== 'time') delete e[k]; } }); }

/* Ein Termin fällt aus */
function seriesSkip(e, d) { e.ex = e.ex || []; if (e.ex.indexOf(d) < 0) e.ex.push(d); e.ex.sort(); }
/* Ausgefallenen oder verschobenen Termin zurück in die Serie holen */
function seriesRestore(e, d) {
  e.ex = (e.ex || []).filter(function (x) { return x !== d; }); if (!e.ex.length) delete e.ex;
  S.events = S.events.filter(function (x) { return !(x.sid === e.id && x.sday === d); });
}
/* Nur diesen Termin ändern: er wird aus der Serie gelöst und ist danach ein eigener Termin */
function seriesDetach(e, d, p) {
  var one = { id: uid(), day: p.day || d, time: e.time, t: e.t, sid: e.id, sday: d };
  ['who', 'acc', 'frame'].forEach(function (k) { if (e[k]) one[k] = e[k]; });
  setEventFields(one, p); seriesSkip(e, d); S.events.push(one); return one;
}
/* Alle Termine der Serie ändern. from: Tag, von dem aus verschoben wurde */
function seriesChange(e, from, p) {
  setEventFields(e, p);
  if ('rep' in p && !p.rep) { ['rep', 'wd', 'ex', 'until'].forEach(function (k) { delete e[k]; }); e.day = p.day || from; return e; }
  if (p.rep === 'w' && e.rep === 'd') { e.rep = 'w'; e.wd = isoWd(p.day || from); }
  else if (p.rep === 'd' && e.rep === 'w') { e.rep = 'd'; delete e.wd; }
  else if (e.rep === 'w' && p.day && p.day !== from) {
    // Wochentag wechseln: Beginn und Ausfalltage wandern mit
    var n = dayDiff(from, p.day) % 7; e.day = dayShift(e.day, n); e.wd = isoWd(p.day);
    if (e.ex) e.ex = e.ex.map(function (x) { return dayShift(x, n); });
    S.events.forEach(function (x) { if (x.sid === e.id) x.sday = dayShift(x.sday, n); });
  }
  if ('until' in p) { if (p.until) e.until = p.until; else delete e.until; }
  return e;
}
/* Diesen und alle folgenden ändern: Die alte Serie endet am Vortag, ab hier läuft eine neue */
function seriesSplit(e, d, p) {
  if (seriesNext(e, e.day) === d) return seriesChange(e, d, p);
  var neu = JSON.parse(JSON.stringify(e)); neu.id = uid(); neu.day = d;
  if (e.ex) { neu.ex = e.ex.filter(function (x) { return x >= d; }); e.ex = e.ex.filter(function (x) { return x < d; }); if (!neu.ex.length) delete neu.ex; if (!e.ex.length) delete e.ex; }
  S.events.forEach(function (x) { if (x.sid === e.id && x.sday >= d) x.sid = neu.id; });
  e.until = dayShift(d, -1); S.events.push(neu); seriesChange(neu, d, p);
  if (neu.rep === 'd' && p.day && p.day > d) neu.day = p.day;
  return neu;
}
/* Löschen. scope: 'one' nur dieser, 'from' dieser und alle folgenden, 'all' die ganze Serie samt herausgelöster Termine */
function seriesDelete(e, d, scope) {
  if (scope === 'one') { seriesSkip(e, d); return; }
  var all = scope === 'all' || seriesNext(e, e.day) === d;
  S.events = S.events.filter(function (x) { return !(all && x === e) && !(x.sid === e.id && (all || x.sday >= d)); });
  if (!all) e.until = dayShift(d, -1);
}
function seriesApply(e, d, scope, p) { return scope === 'one' ? seriesDetach(e, d, p) : scope === 'from' ? seriesSplit(e, d, p) : seriesChange(e, d, p); }

/* Alle Ansichten (Kalender, Heute, Woche, Tagesplan, freie Zeiten, Erinnerungen) lesen über eventsOn */
var eventsOnBase = eventsOn;
eventsOn = function (d) { return eventsOnBase(d).filter(function (e) { return !e.rep || seriesHas(e, d); }); };
var evBtnBase = evBtn;
evBtn = function (e, day) { return evBtnBase(e, day).replace(/<\/button>$/, (seriesOf(e) ? '<small>aus Serie gelöst</small>' : '') + '</button>'); };

/* ---------------- 2. Termin-Fenster ---------------- */
function eventsChanged(msg) { save(); render(); rerenderApps(); if (msg) toast(msg.replace(/\.\.(?=\s|$)/g, '.'), { act: undo }); }
function eventForm(e, day, isNew) {
  var ser = !isNew && e.rep, src = !isNew && seriesOf(e), accs = accounts('kalender'), acc = e.acc || (isNew && AV.kacc) || (accs[0] || {}).id;
  function opt(v, l, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(l) + '</option>'; }
  var off = ser ? (e.ex || []).filter(function (x) { return x >= isoDay() && !S.events.some(function (y) { return y.sid === e.id && y.sday === x; }); }).slice(0, 6) : [];
  return '<label class="field">Was<input name="t" value="' + esc(e.t) + '" placeholder="z. B. Call mit Nordwerk"></label>' +
    '<div class="f2"><label class="field">Tag<input type="date" name="day" value="' + esc(day) + '"></label><label class="field">Uhrzeit<input type="time" name="time" value="' + esc(e.time) + '"></label></div>' +
    '<label class="field">Kalender<select name="acc" data-evacc="1">' + accs.map(function (a) { return opt(a.id, PROV[a.prov].n + ' · ' + a.label, a.id === acc); }).join('') + '</select></label>' +
    '<label class="field">Mit<select name="who">' + opt('', 'Niemand', !e.who) + S.contacts.map(function (c) { return opt(c.name, c.name, e.who === c.name); }).join('') + '</select></label>' +
    (ser ? '<label class="field">Gilt für<select name="scope" data-evscope="1">' + opt('one', 'Nur diesen Termin', true) + opt('from', 'Diesen und alle folgenden') + opt('all', 'Alle Termine der Serie') + '</select></label>' : '') +
    (src ? '' : '<div class="f2" data-evrep="1"' + (ser ? ' hidden' : '') + '><label class="field">Wiederholt<select name="rep">' + opt('', 'Nie', !e.rep) + opt('d', 'Täglich', e.rep === 'd') + opt('w', 'Wöchentlich', e.rep === 'w') + '</select></label><label class="field" data-evuntil="1"' + (e.rep ? '' : ' hidden') + '>Endet am<input type="date" name="until" value="' + esc(e.until || '') + '"></label></div>') +
    (ser ? '<p class="fine">' + esc(cap(seriesRule(e))) + '</p>' : src ? '<p class="fine">Aus der Serie gelöst, ursprünglich ' + esc(fmtDay(e.sday)) + '. ' + esc(cap(seriesRule(src))) + '.</p>' : '') +
    (off.length ? '<div class="field" data-evoff="1">Fällt aus, antippen holt zurück<div class="chips">' + off.map(function (x) { return '<button type="button" class="chip" data-evback="' + x + '">' + fmtShort(x) + '</button>'; }).join('') + '</div></div>' : '');
}
eventDialog = function (e, day) {
  ensureAccounts();
  var isNew = !e || S.events.indexOf(e) < 0; e = e || { day: day || AV.day, time: '10:00', t: '' };
  var ser = !isNew && !!e.rep, src = !isNew && seriesOf(e), d = ser ? (day && seriesHas(e, day) ? day : seriesNext(e) || e.day) : e.day;
  var btns = [{ label: 'Abbrechen', value: null }].concat(isNew ? [] : [{ label: 'Löschen', value: 'del' }]).concat(src ? [{ label: 'Zurück in die Serie', value: 'back' }] : []).concat([{ label: isNew ? 'Eintragen' : 'Speichern', value: 'ok', dark: true }]);
  var pr = dialog(isNew ? 'Neuer Termin' : ser ? 'Serientermin' : 'Termin', eventForm(e, d, isNew), btns), body = $('#dlgBody');
  body.onchange = function (ev) {
    var rp = $('[data-evrep]', body), un = $('[data-evuntil]', body);
    if (ev.target.name === 'scope' && rp) rp.hidden = ev.target.value === 'one';
    if (ev.target.name === 'rep' && un) un.hidden = !ev.target.value;
  };
  body.onclick = function (ev) {
    var b = ev.target.closest('[data-evback]'); if (!b) return;
    seriesRestore(e, b.getAttribute('data-evback')); b.remove(); if (!$('[data-evback]', body)) $('[data-evoff]', body).remove();
    eventsChanged('Findet wieder statt: ' + e.t + ', ' + fmtShort(b.getAttribute('data-evback')));
  };
  pr.then(function (r) {
    body.onchange = body.onclick = null; if (!r) return;
    var f = r.f, sc = f.scope || 'one';
    if (r.v === 'del') {
      if (!ser) { S.events = S.events.filter(function (x) { return x !== e; }); eventsChanged('Termin gelöscht.'); return; }
      seriesDelete(e, d, sc); eventsChanged(sc === 'one' ? 'Fällt aus: ' + e.t + ', ' + dayWord(d) + '.' : sc === 'from' ? 'Serie beendet, letzter möglicher Tag ' + fmtDay(dayShift(d, -1)) + '.' : 'Serie gelöscht.'); return;
    }
    if (r.v === 'back') { seriesRestore(src, e.sday); eventsChanged('Wieder in der Serie: ' + src.t + ', ' + dayWord(e.sday) + ', ' + src.time + ' Uhr.'); return; }
    if (!f.t.trim()) { toast('Bitte sag, worum es geht.'); return; }
    var p = { t: f.t.trim(), day: f.day || d, time: f.time || e.time, who: f.who || '', acc: f.acc || e.acc || '' };
    if (!ser) {
      if (f.rep && f.until && f.until < p.day) { toast('Das Ende liegt vor dem ersten Termin.'); return; }
      setEventFields(e, p); e.day = p.day;
      if (f.rep) { e.rep = f.rep; if (f.rep === 'w') e.wd = isoWd(e.day); if (f.until) e.until = f.until; }
      if (isNew) { e.id = e.id || uid(); S.events.push(e); }
      eventsChanged(isNew ? 'Termin eingetragen.' : 'Termin gespeichert.'); return;
    }
    if (sc !== 'one') { p.rep = f.rep; p.until = f.until; if (f.rep && f.until && f.until < (sc === 'from' ? p.day : e.day)) { toast('Das Ende liegt vor dem ersten Termin.'); return; } }
    else if (p.t === e.t && p.day === d && p.time === e.time && p.who === (e.who || '') && p.acc === (e.acc || evAcc(e))) return;
    seriesApply(e, d, sc, p);
    eventsChanged(sc === 'one' ? 'Nur dieser Termin geändert: ' + p.t + ', ' + dayWord(p.day) + ', ' + p.time + ' Uhr.' : sc === 'from' ? 'Geändert ab ' + dayWord(p.day) + '.' : 'Alle Termine der Serie geändert.');
  });
};

/* ---------------- 3. Sätze für die KI ---------------- */
VOCAB.push('beende', 'verlege'); // sonst „korrigiert“ fixTypos sie zu „blende“ und „vorlage“
var SER_DAY = /heute|übermorgen|\bmorgen\b|\btag(e|en)?\b|woche|(mon|diens|donners|frei|sams|sonn)tag|mittwoch|\d{1,2}\.\d{1,2}\./;
/* „dem Standup am Montag“ → { name, day, scope } */
function serTarget(s) {
  var scope = /\b(alle|jeden|jedes|immer|dauerhaft|ganze|komplette|serie|terminserie)\b/.test(s) ? 'all' : /\bab\b/.test(s) ? 'from' : null, w, day = null;
  s = s.replace(/\b(alle|jeden|jedes|immer|dauerhaft|ganze|komplette|serie|terminserie)\b/g, ' ').replace(/\bab\b/g, 'am').replace(/\bvom\b/g, 'am').replace(/\s+/g, ' ').trim();
  if (SER_DAY.test(s)) { w = parseWhen(s); if (w) { s = w.rest; day = w.day; } }
  s = cleanTerm(s.replace(/\s+(am|den|dem|von|um)$/, '')).replace(/^(termine?|meeting|call)\s+/i, '');
  return { name: s, day: day, scope: scope };
}
/* Passenden Termin suchen; mit Tag zuerst an genau diesem Tag */
function serFind(t) {
  function best(list) { var b = null, bs = 0; list.forEach(function (e) { var s = Math.max(scoreText(e.t, t.name), e.who ? scoreText(e.who, t.name) * 0.9 : 0); if (s > bs) { bs = s; b = e; } }); return bs > 25 ? b : null; }
  var e = t.day && best(eventsOn(t.day)); if (e) return { e: e, d: t.day };
  e = /^(ihn|es|den|das|dieser|diesen)$/.test(t.name) && lastEventRef && S.events.indexOf(lastEventRef) >= 0 ? lastEventRef : best(S.events.filter(function (x) { return x.rep; })) || null;
  var any = eventByName(t.name); if (e && any && !any.rep && !any.sid && scoreText(any.t, t.name) > scoreText(e.t, t.name)) e = null;
  if (!e || !e.rep) return null;
  return { e: e, d: !t.day || t.scope === 'from' ? seriesNext(e, t.day) : null, miss: t.day };
}
function serAsk(r, verb, cb) {
  askChoice('Welche Termine ' + verb + '?', '„' + r.e.t + '“ wiederholt sich: ' + seriesRule(r.e) + '.', [['one', 'Nur ' + dayWord(r.d)], ['from', 'Ab ' + dayWord(r.d)], ['all', 'Alle']].map(function (o) { return { label: o[1], run: function () { cb(o[0]); } }; }));
}
/* Ziel „auf Dienstag 10 Uhr“: ohne Tag bleibt der Tag, ein bloßer Wochentag meint die Woche des Termins */
function serGoal(s, d) {
  var w = parseWhen(s.replace(/^den\s+/, 'am ')) || parseWhen('am ' + s); if (!w) return null;
  if (!SER_DAY.test(s) && !/stunde|minute/.test(s)) return { day: d, time: w.time };
  var m = s.match(/^(?:den |am )?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/);
  if (m) { w.day = weekDays(d)[(WDAYS.indexOf(m[1]) + 6) % 7]; if (w.day < isoDay()) w.day = dayShift(w.day, 7); }
  return { day: w.day, time: w.time };
}
function serMove(r, scope, g) {
  var p = { day: g.day, time: g.time || r.e.time }, daily = r.e.rep === 'd' && scope === 'all' && g.day !== r.d, e = seriesApply(r.e, r.d, scope, p); lastEventRef = e;
  var cl = eventsOn(g.day).filter(function (y) { return y !== e && y.time === e.time; });
  eventsChanged((scope === 'one' ? 'Verschoben: ' + e.t + ' auf ' + dayWord(g.day) + ', ' + e.time + ' Uhr. Die Serie bleibt.' : (scope === 'from' ? 'Ab ' + dayWord(g.day) : 'Alle Termine') + ' verschoben: ' + e.t + ', ' + seriesRule(e) + '.') + (daily ? ' Tägliche Serien behalten ihre Tage.' : '') + (cl.length ? ' Achtung: Da ist schon „' + cl[0].t + '“.' : ''));
}
function serDrop(r, scope) {
  if (scope === 'all') { confirmDlg('Serie „' + r.e.t + '“ löschen?', cap(seriesRule(r.e)) + '. Alle Termine der Serie. Teilnehmer werden nicht benachrichtigt.', 'Löschen').then(function (ok) { if (!ok) return; seriesDelete(r.e, r.d, 'all'); eventsChanged('Serie gelöscht.'); }); return; }
  seriesDelete(r.e, r.d, scope); lastEventRef = r.e;
  eventsChanged(scope === 'one' ? 'Fällt aus: ' + r.e.t + ', ' + dayWord(r.d) + '. Die Serie bleibt.' + (r.e.who ? ' ' + r.e.who + ' wird nicht benachrichtigt.' : '') : 'Serie beendet: ' + r.e.t + ', ab ' + dayWord(r.d) + ' nicht mehr.');
}
function serMiss(r) { toast(r.miss ? cap(dayWord(r.miss)) + ' gibt es keinen Termin „' + r.e.t + '“. Die Serie läuft ' + seriesRule(r.e) + '.' : '„' + r.e.t + '“ hat keine weiteren Termine.'); return true; }
function serienAi(raw, q) {
  var m, t, r, g, n0;
  if (/^(?:(?:zeig|zeige|welche|liste|was sind)\s+)?(?:mir\s+)?(?:meine\s+|alle\s+|die\s+)?(?:serien|terminserien|serientermine|wiederkehrenden?\s+termine)(?:\s+(?:habe|hab|gibt)\s+\S+)?$/.test(q)) {
    var l = S.events.filter(function (e) { return e.rep && seriesNext(e); });
    toast(l.length ? l.map(function (e) { return e.t + ' (' + seriesRule(e) + ')'; }).join(' · ') : 'Keine wiederkehrenden Termine. Sag z. B. „jeden Montag 9 Uhr Teamrunde“.', { ms: 11000 }); return true;
  }
  // „jeden Montag 9 Uhr Teamrunde bis 31.3.“
  if (/^(jeden|jede|jedes|täglich|wöchentlich|immer)\b/.test(q) && (m = raw.match(/\s+bis\s+(?:zum\s+|am\s+)?(\d{1,2}\.\d{1,2}\.(?:\d{2,4})?)/i))) {
    g = parseWhen('am ' + m[1]); n0 = S.events.length; aiOne(raw.replace(m[0], ''));
    if (S.events.length > n0) { var ne = S.events[S.events.length - 1]; ne.until = g.day; if (!seriesNext(ne, ne.day)) { S.events.pop(); save(); render(); toast('Bis ' + fmtDay(g.day) + ' gibt es keinen solchen Termin.'); } else eventsChanged('Wiederkehrend eingetragen: ' + ne.t + ', ' + seriesRule(ne) + '.'); }
    return true;
  }
  if (!S.events.some(function (e) { return e.rep || e.sid; }) || /\b(notiz|zettel|aufgabe|aufgaben|kontakt|bereich|mindmap|widget|datei|foto|timer)\b/.test(q)) return false;
  // Findet doch statt
  if ((m = q.match(/^(.+?)\s+findet\s+(.*?)\s*(?:doch|trotzdem|wieder)\s*(.*?)\s*statt$/))) {
    t = serTarget(m[1] + ' ' + m[2] + ' ' + m[3]); if (!t.day) return false;
    var se = S.events.filter(function (e) { return e.rep && (e.ex || []).indexOf(t.day) >= 0 && scoreText(e.t, t.name) > 25; })[0]; if (!se) return false;
    seriesRestore(se, t.day); eventsChanged('Findet wieder statt: ' + se.t + ', ' + dayWord(t.day) + ', ' + se.time + ' Uhr.'); return true;
  }
  // Serie beenden
  if ((m = q.match(/^(?:beende|stoppe)\s+(?:die\s+)?(?:termin)?serie\s+(.+)$/)) || (m = q.match(/^(.+?\s+endet\s+.+)$/))) {
    t = serTarget(m[1].replace(/\s+endet\s+/, ' ')); r = serFind({ name: t.name }); if (!r) return false;
    var u = t.day || isoDay(); if (u < r.e.day) { toast('Das Ende liegt vor dem ersten Termin.'); return true; }
    r.e.until = u; eventsChanged('Serie endet: ' + r.e.t + ', ' + seriesRule(r.e) + '.'); return true;
  }
  // Verschieben
  if ((m = q.match(/^(?:verschieb|verschiebe|verleg|verlege|leg|lege)\s+(.+)\s+(?:auf|nach)\s+(.+)$/))) {
    t = serTarget(m[1]); if (/\b(immer|dauerhaft)\b/.test(m[2])) t.scope = 'all'; r = serFind(t); if (!r) return false; if (r.d === null) return serMiss(r);
    g = serGoal(m[2].replace(/\b(immer|dauerhaft)\b/g, '').trim(), r.d); if (!g) { toast('Auf wann? Zum Beispiel „auf Donnerstag 14 Uhr“.'); return true; }
    if (!r.e.rep) { r.e.day = g.day; if (g.time) r.e.time = g.time; lastEventRef = r.e; var cl = eventsOn(g.day).filter(function (y) { return y !== r.e && y.time === r.e.time; }); eventsChanged('Verschoben: ' + r.e.t + ' auf ' + dayWord(g.day) + ', ' + r.e.time + ' Uhr.' + (cl.length ? ' Achtung: Da ist schon „' + cl[0].t + '“.' : '')); return true; }
    if (t.scope || t.day) serMove(r, t.scope || 'one', g); else serAsk(r, 'verschieben', function (sc) { serMove(r, sc, g); });
    return true;
  }
  // Ausfallen lassen und löschen
  if ((m = q.match(/^(.+?)\s+f(?:ällt|allen)\s+(.*?)\s*aus$/)) || (m = q.match(/^(?:lass|lasse)\s+(.+?)\s+ausfallen$/)) || (m = q.match(/^(?:sag|sage)\s+(.+?)\s+ab$/)) || (m = q.match(/^(?:lösch|lösche|entferne|streiche)\s+(.*\b(?:termine?|meeting|serie|alle)\b.*)$/))) {
    t = serTarget(m[1] + (m[2] ? ' ' + m[2] : '')); r = serFind(t); if (!r) return false; if (r.d === null) return serMiss(r);
    if (!r.e.rep) { confirmDlg('„' + r.e.t + '“ löschen?', fmtDay(r.e.day) + ', ' + r.e.time + ' Uhr. Teilnehmer werden nicht benachrichtigt.', 'Löschen').then(function (ok) { if (!ok) return; S.events = S.events.filter(function (x) { return x !== r.e; }); eventsChanged('Termin gelöscht.'); }); return true; }
    if (t.scope || t.day) serDrop(r, t.scope || 'one'); else serAsk(r, 'ausfallen lassen', function (sc) { serDrop(r, sc); });
    return true;
  }
  return false;
}
var aiPreBase = aiPre;
aiPre = function (raw, q) { return serienAi(raw, q) || aiPreBase(raw, q); };
