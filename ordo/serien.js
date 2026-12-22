/* ORDO Testversion · Terminserien: einzelne Termine verschieben, ausfallen lassen, ab einem Tag ändern, Serie beenden.
   Datenfelder an einer Serie (S.events[], rep 'd' täglich | 'w' wöchentlich | 'm' monatlich):
     iv     Abstand (alle iv Tage / Wochen / Monate), fehlt = 1
     wd     Wochentag (0 = Sonntag) bei 'w'; wds[] mehrere Wochentage (z. B. [1, 3] = Montag und Mittwoch)
     md     Tag im Monat bei 'm' (1–31; gibt es ihn im Monat nicht, gilt der letzte Tag)
     day    erster Tag der Serie; bei iv > 1 zählt der Abstand ab dessen Woche bzw. Monat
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
function isoWeekStart(iso) { return dayShift(iso, -((isoWd(iso) + 6) % 7)); }
function monthsBetween(a, b) { return (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7); }
/* Tag md im Monat, k Monate nach iso (gibt es den Tag nicht, der letzte) */
function monthShift(iso, k, md) { var y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 + k, last = new Date(y, m + 1, 0).getDate(); return isoDay(new Date(y, m, Math.min(md, last), 12)); }
function seriesWds(e) { return e.wds && e.wds.length ? e.wds : [e.wd]; }
function monthDay(e) { return e.md || +e.day.slice(8); }
function seriesHas(e, d) {
  if (!e.rep || d < e.day || (e.until && d > e.until) || (e.ex || []).indexOf(d) >= 0) return false;
  var iv = e.iv || 1;
  if (e.rep === 'd') return dayDiff(e.day, d) % iv === 0;
  if (e.rep === 'w') return seriesWds(e).indexOf(isoWd(d)) >= 0 && (dayDiff(isoWeekStart(e.day), isoWeekStart(d)) / 7) % iv === 0;
  if (e.rep === 'm') {
    var mm = monthsBetween(e.day, d); return mm % iv === 0 && monthShift(e.day, mm, monthDay(e)) === d;
  }
  return false;
}
repeatsOn = seriesHas; // alle Ansichten lesen über eventsOn (core.js) und damit über diese Regel
/* Nächster Termin der Serie ab einem Tag (sonst ab jetzt); null, wenn keiner mehr kommt */
function seriesNext(e, from) {
  var d = from || isoDay(); if (d < e.day) d = e.day;
  if (!from && d === isoDay() && e.time < new Date().toTimeString().slice(0, 5)) d = dayShift(d, 1);
  for (var i = 0; i < 800; i++) { if (seriesHas(e, d)) return d; d = dayShift(d, 1); }
  return null;
}
var IV_WORD = ['', '', 'zwei', 'drei', 'vier', 'fünf', 'sechs'];
function ivWord(n) { return IV_WORD[n] || String(n); }
function wdList(w) {
  var l = w.slice().sort(function (a, b) { return (a + 6) % 7 - (b + 6) % 7; });
  if (l.join() === '1,2,3,4,5') return 'werktags';
  l = l.map(function (x) { return cap(WDAYS[x]); }); return l.length > 1 ? l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1] : l[0];
}
/* Rhythmus in Worten: „alle zwei Wochen Montag und Mittwoch“, „monatlich am 15.“ */
function seriesRhythm(e) {
  var iv = e.iv || 1;
  if (e.rep === 'd') return iv > 1 ? 'alle ' + ivWord(iv) + ' Tage' : 'täglich';
  if (e.rep === 'm') return (iv === 1 ? 'monatlich' : iv === 3 ? 'vierteljährlich' : 'alle ' + ivWord(iv) + ' Monate') + ' am ' + monthDay(e) + '.';
  var w = wdList(seriesWds(e));
  return iv > 1 ? 'alle ' + ivWord(iv) + ' Wochen ' + (w === 'werktags' ? w : 'am ' + w) : w === 'werktags' ? w : 'jeden ' + w;
}
function seriesRule(e) { return seriesRhythm(e) + ', ' + e.time + ' Uhr' + (e.until ? ', bis ' + fmtDay(e.until) : ''); }
/* Rhythmus setzen. r: { rep, iv, wds, md }; day: Bezugstag (für Wochentag bzw. Tag im Monat, wenn nicht angegeben) */
function seriesSetRhythm(e, r, day) {
  ['iv', 'wd', 'wds', 'md'].forEach(function (k) { delete e[k]; });
  e.rep = r.rep; if (r.iv > 1) e.iv = r.iv;
  if (r.rep === 'w') { var w = r.wds && r.wds.length ? r.wds.slice().sort() : [isoWd(day)]; e.wd = w.indexOf(isoWd(day)) >= 0 ? isoWd(day) : w[0]; if (w.length > 1) e.wds = w; }
  if (r.rep === 'm') e.md = r.md || +day.slice(8);
  if (e.iv || r.rep === 'm') e.day = day; // Abstand zählt ab hier
  return e;
}
function sameRhythm(e, r) { return e.rep === r.rep && (e.iv || 1) === (r.iv || 1) && (r.rep !== 'w' || !r.wds || String(seriesWds(e).slice().sort()) === String(r.wds.slice().sort())) && (r.rep !== 'm' || !r.md || r.md === monthDay(e)); }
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
  if ('rep' in p && !p.rep) { ['rep', 'wd', 'wds', 'iv', 'md', 'ex', 'until'].forEach(function (k) { delete e[k]; }); e.day = p.day || from; return e; }
  if (p.rep && !sameRhythm(e, p)) seriesSetRhythm(e, p, p.day || from);
  else if (e.rep !== 'd' && p.day && p.day !== from) {
    // Tag wechseln: Beginn, Wochentage bzw. Tag im Monat und Ausfalltage wandern mit
    var n = e.rep === 'w' ? dayDiff(from, p.day) % 7 : dayDiff(from, p.day), k = isoWd(p.day) - isoWd(from);
    if (e.rep === 'w') {
      var ws = dayShift(isoWeekStart(e.day), dayDiff(isoWeekStart(from), isoWeekStart(p.day))); e.day = dayShift(e.day, n);
      if (e.iv && isoWeekStart(e.day) !== ws) e.day = e.day < ws ? ws : dayShift(ws, 6); // Abstand zählt weiter ab derselben Woche
      e.wd = isoWd(p.day); if (e.wds) e.wds = e.wds.map(function (x) { return (x + k + 7) % 7; }).sort();
    } else { e.md = +p.day.slice(8); e.day = monthShift(e.day, monthsBetween(from, p.day), e.md); }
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
/* Rhythmus am Satzanfang erkennen (ohne Oberfläche). Gibt { rep, iv, wds, md, len } zurück, len = Länge des erkannten Teils.
   any: auch einfache Rhythmen („täglich“, „jeden Montag“), die beim Anlegen ai.js übernimmt */
var RH_WD = '(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)s?', RH_NUM = { zwei: 2, zweite: 2, drei: 3, dritte: 3, vier: 4, vierte: 4, 'fünf': 5, sechs: 6, 'zwölf': 12 };
function rhNum(w) { return +w || RH_NUM[w] || 0; }
function seriesParseRhythm(text, any) {
  var s = String(text).toLowerCase(), m, r = null, list = RH_WD + '(?:\\s*(?:,|und|&)\\s*' + RH_WD + ')*';
  function wds(str) { var l = []; (str.match(new RegExp(RH_WD, 'g')) || []).forEach(function (w) { var i = WDAYS.indexOf(w.replace(/s$/, '')); if (i >= 0 && l.indexOf(i) < 0) l.push(i); }); return l; }
  if ((m = s.match(/^(?:monatlich|jeden monat|einmal im monat|alle (\d+|zwei|drei|vier|sechs|zwölf) monate|(vierteljährlich|quartalsweise|jedes quartal))(?:\s+(?:am|zum)\s+(\d{1,2})\.(?!\d))?/)))
    r = { rep: 'm', iv: m[2] ? 3 : m[1] ? rhNum(m[1]) : 1, md: m[3] ? +m[3] : 0 };
  else if ((m = s.match(/^(?:jeden|an jedem)\s+(\d{1,2})\.(?!\d)(?:\s+(?:des monats|im monat))?/))) r = { rep: 'm', iv: 1, md: +m[1] };
  else if ((m = s.match(/^(?:jeden werktag|werktags|wochentags|(?:jeden\s+)?montags? bis freitags?)/))) r = { rep: 'w', iv: 1, wds: [1, 2, 3, 4, 5] };
  else if ((m = s.match(new RegExp('^(?:alle (\\d+|zwei|drei|vier) wochen|jede (zweite|dritte|vierte) woche|(zweiwöchentlich|vierzehntägig|alle 14 tage))(?:\\s+(?:am\\s+|immer\\s+)?(' + list + '))?')))) r = { rep: 'w', iv: m[3] ? 2 : rhNum(m[1] || m[2]), wds: m[4] ? wds(m[4]) : null };
  else if ((m = s.match(/^alle (\d+|zwei|drei|vier|fünf|sechs) tage/))) r = { rep: 'd', iv: rhNum(m[1]) };
  else if ((m = s.match(new RegExp('^(?:(?:jeden|jede|immer)\\s+)?(?:am\\s+)?(' + list + ')')))) {
    var pre = /^(jeden|jede|immer)\s/.test(s); r = { rep: 'w', iv: 1, wds: wds(m[1]), loose: !pre };
    if (!pre && !/^(am\s+)?\S+s\b/.test(m[0])) r = null; // „Montag und Mittwoch …“ ohne „jeden“ ist kein Rhythmus, „montags …“ schon
    else if (pre && r.wds.length < 2 && !any) r = null;     // „jeden Montag …“ legt ai.js an
  }
  else if (any && (m = s.match(/^(?:täglich|jeden tag)/))) r = { rep: 'd', iv: 1 };
  else if (any && (m = s.match(/^(?:wöchentlich|jede woche)/))) r = { rep: 'w', iv: 1, wds: null };
  if (!r || !(r.iv >= 1 && r.iv <= 12) || (r.md && r.md > 31)) return null;
  r.len = m[0].length; return r;
}
/* Erster Tag ab from, an dem der Rhythmus greift (für den Beginn einer neuen Serie) */
function rhythmStart(r, from) {
  var e = seriesSetRhythm({ day: from, time: '00:00' }, { rep: r.rep, wds: r.wds, md: r.md }, from);
  return seriesNext(e, from) || from;
}
function seriesApply(e, d, scope, p) { return scope === 'one' ? seriesDetach(e, d, p) : scope === 'from' ? seriesSplit(e, d, p) : seriesChange(e, d, p); }

/* Alle Ansichten (Kalender, Heute, Woche, Tagesplan, freie Zeiten, Erinnerungen) lesen über eventsOn */
var evBtnBase = evBtn;
evBtn = function (e, day) { return evBtnBase(e, day).replace(/<\/button>$/, (seriesOf(e) ? '<small>aus Serie gelöst</small>' : '') + '</button>'); };

/* ---------------- 2. Termin-Fenster ---------------- */
function eventsChanged(msg) { save(); render(); rerenderApps(); if (msg) toast(msg.replace(/\.\.(?=\s|$)/g, '.'), { act: undo }); }
/* Auswahl „Wiederholt“: Wert = rep + Abstand, z. B. 'w2' = alle zwei Wochen, 'm3' = vierteljährlich */
function rhythmOptions(e) {
  var cur = e.rep ? e.rep + ((e.iv || 1) > 1 ? e.iv : '') : '', l = [['', 'Nie'], ['d', 'Täglich'], ['w', 'Wöchentlich'], ['w2', 'Alle zwei Wochen'], ['m', 'Monatlich'], ['m3', 'Vierteljährlich']];
  if (cur && !l.some(function (o) { return o[0] === cur; })) l.push([cur, cap(seriesRhythm(e).replace(/\s+am\s.*$/, ''))]);
  return l.map(function (o) { return [o[0], o[1], o[0] === cur]; });
}
/* Formularwerte → Rhythmus { rep, iv, wds } oder null (keine Wiederholung) */
function rhythmFromForm(f) {
  var m = String(f.rep || '').match(/^([dwm])(\d*)$/); if (!m) return null;
  var r = { rep: m[1], iv: +m[2] || 1 };
  if (r.rep === 'w') r.wds = [0, 1, 2, 3, 4, 5, 6].filter(function (i) { return f['wd' + i] === true; });
  return r;
}
function eventForm(e, day, isNew) {
  var ser = !isNew && e.rep, src = !isNew && seriesOf(e), accs = accounts('kalender'), acc = e.acc || (isNew && AV.kacc) || (accs[0] || {}).id;
  function opt(v, l, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(l) + '</option>'; }
  var off = ser ? (e.ex || []).filter(function (x) { return x >= isoDay() && !S.events.some(function (y) { return y.sid === e.id && y.sday === x; }); }).slice(0, 6) : [];
  return '<label class="field">Was<input name="t" value="' + esc(e.t) + '" placeholder="z. B. Call mit Nordwerk"></label>' +
    '<div class="f2"><label class="field">Tag<input type="date" name="day" value="' + esc(day) + '"></label><label class="field">Uhrzeit<input type="time" name="time" value="' + esc(e.time) + '"></label></div>' +
    '<label class="field">Kalender<select name="acc" data-evacc="1">' + accs.map(function (a) { return opt(a.id, PROV[a.prov].n + ' · ' + a.label, a.id === acc); }).join('') + '</select></label>' +
    '<label class="field">Mit<select name="who">' + opt('', 'Niemand', !e.who) + S.contacts.map(function (c) { return opt(c.name, c.name, e.who === c.name); }).join('') + '</select></label>' +
    (ser ? '<label class="field">Gilt für<select name="scope" data-evscope="1">' + opt('one', 'Nur diesen Termin', true) + opt('from', 'Diesen und alle folgenden') + opt('all', 'Alle Termine der Serie') + '</select></label>' : '') +
    (src ? '' : '<div class="f2" data-evrep="1"' + (ser ? ' hidden' : '') + '><label class="field">Wiederholt<select name="rep">' + rhythmOptions(e).map(function (o) { return opt(o[0], o[1], o[2]); }).join('') + '</select></label><label class="field" data-evuntil="1"' + (e.rep ? '' : ' hidden') + '>Endet am<input type="date" name="until" value="' + esc(e.until || '') + '"></label></div>' +
      '<div class="field" data-evwds="1"' + (ser || e.rep !== 'w' ? ' hidden' : '') + '>An diesen Tagen<div class="chips ev-wds">' + [1, 2, 3, 4, 5, 6, 0].map(function (i) { var on = e.rep === 'w' ? seriesWds(e).indexOf(i) >= 0 : i === isoWd(day); return '<label class="chip ev-wd' + (on ? ' is-on' : '') + '"><input type="checkbox" name="wd' + i + '"' + (on ? ' checked' : '') + '>' + cap(WDAYS[i]).slice(0, 2) + '</label>'; }).join('') + '</div></div>') +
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
    var wd = $('[data-evwds]', body), rv = $('[name="rep"]', body);
    if (ev.target.name === 'rep' && un) un.hidden = !ev.target.value;
    if (wd && rv) wd.hidden = (rp && rp.hidden) || !/^w/.test(rv.value);
    if (/^wd\d$/.test(ev.target.name)) ev.target.parentNode.classList.toggle('is-on', ev.target.checked);
    var ch = $$('[data-evwds] input:checked', body);
    if (ev.target.name === 'day' && ev.target.value && ch.length <= 1) $$('[data-evwds] input', body).forEach(function (x) { x.checked = x.name === 'wd' + isoWd(ev.target.value); x.parentNode.classList.toggle('is-on', x.checked); }); // ein Wochentag wandert mit dem Tag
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
      setEventFields(e, p); e.day = p.day; var rh = rhythmFromForm(f);
      if (rh) { seriesSetRhythm(e, rh, e.day); if (f.until) e.until = f.until; if (!seriesNext(e, e.day)) { toast('Bis zum Ende gibt es keinen solchen Termin.'); return; } }
      if (isNew) { e.id = e.id || uid(); S.events.push(e); }
      eventsChanged(isNew ? 'Termin eingetragen.' : 'Termin gespeichert.'); return;
    }
    if (sc !== 'one') { var rr = rhythmFromForm(f); p.rep = rr ? rr.rep : ''; if (rr) { p.iv = rr.iv; p.wds = rr.wds; } p.until = f.until; if (f.rep && f.until && f.until < (sc === 'from' ? p.day : e.day)) { toast('Das Ende liegt vor dem ersten Termin.'); return; } }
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
/* Satz → neue Serie. Gibt true zurück, wenn der Satz eine Serie beschreibt */
function seriesFromSentence(raw) {
  var u = null, m = raw.match(/\s+bis\s+(?:zum\s+|am\s+)?(\d{1,2}\.\d{1,2}\.(?:\d{2,4})?)/i), s = m ? raw.replace(m[0], '') : raw;
  var r = seriesParseRhythm(s.trim()); if (!r) return false;
  var rest = s.trim().slice(r.len).replace(/^[\s,]+|^(um|immer)\s+/gi, '').trim(), w = parseWhen(rest);
  if (w && w.day !== isoDay()) w = null; // ein Tag im Rest wäre widersprüchlich: dann bleibt der Satz unverändert Titel
  if (r.loose && !(w && w.time)) return false; // „montags habe ich frei“ ohne Uhrzeit ist keine Serie
  var t = (w ? w.rest : rest).replace(/^(um|an|zum|zur)\s+/i, '').trim() || 'Termin';
  if (m) { u = parseWhen('am ' + m[1]); u = u && u.day; }
  var e = seriesSetRhythm({ id: uid(), t: cap(t), time: w && w.time || '09:00' }, r, isoDay());
  e.day = rhythmStart(r, isoDay()); if (r.rep === 'w' || r.rep === 'm') seriesSetRhythm(e, r, e.day);
  if (u) { if (u < e.day) { toast('Bis ' + fmtDay(u) + ' gibt es keinen solchen Termin.'); return true; } e.until = u; }
  S.events.push(e); lastEventRef = e;
  var nx = seriesNext(e);
  eventsChanged('Wiederkehrend eingetragen: ' + e.t + ', ' + seriesRule(e) + '.' + (nx ? ' Zuerst ' + dayWord(nx) + '.' : ''));
  return true;
}
function serienAi(raw, q) {
  var m, t, r, g, n0;
  if (/^(?:(?:zeig|zeige|welche|liste|was sind)\s+)?(?:mir\s+)?(?:meine\s+|alle\s+|die\s+)?(?:serien|terminserien|serientermine|wiederkehrenden?\s+termine)(?:\s+(?:habe|hab|gibt)\s+\S+)?$/.test(q)) {
    var l = S.events.filter(function (e) { return e.rep && seriesNext(e); });
    toast(l.length ? l.map(function (e) { return e.t + ' (' + seriesRule(e) + ')'; }).join(' · ') : 'Keine wiederkehrenden Termine. Sag z. B. „jeden Montag 9 Uhr Teamrunde“.', { ms: 11000 }); return true;
  }
  // Neue Serie mit Rhythmus: „alle zwei Wochen Dienstag 10 Uhr Jour fixe“, „monatlich am 15. Abrechnung“, „werktags 8:30 Standup“
  if (seriesFromSentence(raw)) return true;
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
  // Rhythmus ändern: „Stelle die Teamrunde auf alle zwei Wochen um“, „Mach den Sport montags und donnerstags“
  var lo = raw.toLowerCase().trim().replace(/[!?]+$/, '');
  if ((m = lo.match(/^(?:mach|mache|stell|stelle|ändere|ändre|setz|setze)\s+(.+?)\s+(?:auf\s+)?((?:alle|jede|jeden|monatlich|vierteljährlich|quartalsweise|zweiwöchentlich|vierzehntägig|wöchentlich|täglich|werktags|wochentags|(?:mon|diens|donners|frei|sams|sonn)tags|mittwochs)\b.*?)(?:\s+um)?$/)) && (g = seriesParseRhythm(m[2], true)) && g.len >= m[2].length - 1) {
    t = serTarget(m[1]); r = serFind({ name: t.name }); if (!r) return false;
    if (g.rep === 'w' && !g.wds && r.e.rep === 'w') g.wds = seriesWds(r.e); // „alle zwei Wochen“ behält die Wochentage
    seriesChange(r.e, seriesNext(r.e) || r.e.day, { rep: g.rep, iv: g.iv, wds: g.wds, md: g.md }); lastEventRef = r.e;
    eventsChanged('Rhythmus geändert: ' + r.e.t + ', ' + seriesRule(r.e) + '.'); return true;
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
