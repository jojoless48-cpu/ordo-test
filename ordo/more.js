/* ORDO Testversion · Präsentieren und Aufgaben aus Calls
   Läuft nur lokal. Nichts verlässt den Account. */
'use strict';

/* ---------------- Präsentieren: Bereiche nacheinander, ohne Oberfläche ---------------- */
var PR = null;
function presentFrames() { return S.items.filter(function (i) { return i.type === 'frame'; }).sort(function (a, b) { return Math.abs(a.y - b.y) > 120 ? a.y - b.y : a.x - b.x; }); }
function startPresent(first) {
  var fs = presentFrames();
  if (!fs.length) { toast('Zum Präsentieren braucht es mindestens einen Bereich. Zum Beispiel „bereich Projekt“.'); return; }
  closePanel(); closeItemMenu(); setSel([]);
  PR = { list: fs, i: Math.max(0, first ? fs.indexOf(first) : 0), was: fs.map(function (f) { return f.collapsed; }), view: { x: S.view.x, y: S.view.y, z: S.view.z } };
  var bar = $('#pres');
  if (!bar) { bar = document.createElement('div'); bar.id = 'pres'; bar.className = 'pres'; $('#app').appendChild(bar); }
  bar.hidden = false;
  document.body.classList.add('presenting');
  presentGo(0);
  addLog('Präsentieren (eigenes Gerät)', fs.length + ' Bereiche', true);
}
function presentGo(d) {
  if (!PR) return;
  PR.i = clamp(PR.i + d, 0, PR.list.length - 1);
  var f = PR.list[PR.i]; if (!byId(f.id)) { endPresent(); return; }
  if (f.collapsed) { f.collapsed = false; delete rs[f.id]; render(); }
  var r = board.getBoundingClientRect(), z = clamp(Math.min((r.width - 64) / (f.w + 40), (r.height - 110) / (f.h + 76)), 0.25, 1.6);
  noHist = true; flyTo(f.x + f.w / 2, f.y + f.h / 2 - 18 - 30 / z, z); noHist = false;
  $$('.it.pres-on').forEach(function (e) { e.classList.remove('pres-on'); });
  [f].concat(S.items.filter(function (i) { return i.parent === f.id; })).forEach(function (i) { var el = itemEl(i.id); if (el) el.classList.add('pres-on'); });
  $('#pres').innerHTML = '<button type="button" data-pr="-1" aria-label="Vorheriger Bereich"' + (PR.i ? '' : ' disabled') + '>‹</button><span>' + esc(f.title) + '<small>' + (PR.i + 1) + ' / ' + PR.list.length + '</small></span><button type="button" data-pr="1" aria-label="Nächster Bereich"' + (PR.i < PR.list.length - 1 ? '' : ' disabled') + '>›</button><button type="button" data-pr="end" class="pr-end">Ende</button>';
}
function endPresent() {
  if (!PR) return;
  PR.list.forEach(function (f, i) { if (byId(f.id)) f.collapsed = PR.was[i]; });
  var v = PR.view; PR = null;
  document.body.classList.remove('presenting'); $('#pres').hidden = true; $$('.it.pres-on').forEach(function (e) { e.classList.remove('pres-on'); });
  render(); save(true);
  var r = board.getBoundingClientRect(); noHist = true; flyTo((r.width / 2 - v.x) / v.z, (r.height / 2 - 16 - v.y) / v.z, v.z); noHist = false;
}
document.addEventListener('click', function (e) { var b = e.target.closest('[data-pr]'); if (!b) return; var v = b.getAttribute('data-pr'); if (v === 'end') endPresent(); else presentGo(+v); });
document.addEventListener('keydown', function (e) {
  if (!PR) return;
  var k = e.key;
  if (k === 'Escape') { endPresent(); }
  else if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ') { presentGo(1); }
  else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') { presentGo(-1); }
  else return;
  e.preventDefault(); e.stopPropagation();
}, true);

/* ---------------- Aufgaben aus dem Call vorschlagen ---------------- */
var ACTION_RE = /\b(muss|müssen|soll|sollen|bis|schick\w*|send\w*|klär\w*|prüf\w*|vorbereit\w*|nachfass\w*|anruf\w*|ruft? .* an|meld\w*|termin|angebot|liefer\w*|aufgabe|todo)\b/i;
function callActions(notes) {
  return notes.filter(function (n) { return n.who !== 'vorbereitet' && ACTION_RE.test(n.t) && n.t.length < 160; }).map(function (n) {
    var w = parseWhen(n.t), t = (w ? w.rest : n.t).replace(/^(wir|ich|du)\s+(müssen|muss|sollen|soll)\s+/i, '').replace(/\s+(machen|erledigen)$/i, '').trim();
    return { t: cap(t.replace(/[.!]+$/, '')), due: w ? w.day : null, who: n.who !== 'Du' ? n.who : null };
  }).slice(0, 6);
}
if (typeof endCall === 'function') {
  var endCall0 = endCall;
  endCall = function () {
    var notes = CS ? CS.notes.slice() : [], title = CS ? CS.title : '';
    endCall0();
    var acts = callActions(notes);
    if (!acts.length) return;
    setTimeout(function () {
      dialog('Aufgaben aus dem Call?', '<p class="muted">Diese Punkte klingen nach Aufgaben. Nur angehakte werden übernommen, nur bei dir.</p>' + acts.map(function (a, i) { return '<label class="check"><input type="checkbox" name="a' + i + '" checked> ' + esc(a.t) + (a.due ? ' <small class="fine">· ' + fmtShort(a.due) + '</small>' : '') + '</label>'; }).join(''), [{ label: 'Nicht jetzt', value: null }, { label: 'Übernehmen', value: 1, dark: true }]).then(function (r) {
        if (!r) return;
        var tl = firstTasks(), n = 0;
        acts.forEach(function (a, i) { if (r.f['a' + i]) { tl.tasks.push({ id: uid(), t: a.t, d: false, due: a.due, src: title }); n++; } });
        if (!n) return;
        save(); renderOne(tl); settle(tl); toast(plural(n, 'Aufgabe', 'Aufgaben') + ' aus dem Call übernommen.', { act: undo });
      });
    }, 700);
  };
}

/* ---------------- Nach der Messe: Nachfassen nicht vergessen ---------------- */
$('#messe').addEventListener('click', function (e) {
  if (!e.target.closest('[data-mx]')) return;
  var fresh = S.contacts.filter(function (c) { return c.date === isoDay() && c.event && !c.fu; });
  if (!fresh.length) return;
  fresh.forEach(function (c) { c.fu = 1; }); save(true);
  setTimeout(function () {
    toast(plural(fresh.length, 'neuer Kontakt', 'neue Kontakte') + ' von heute. Morgen um 9 ans Nachfassen erinnern?', { label: 'Erinnern', ms: 9000, act: function () {
      var day = isoDay(addDays(1)), txt = 'Messe-Kontakte nachfassen: ' + fresh.map(function (c) { return c.name; }).slice(0, 4).join(', ') + (fresh.length > 4 ? ' …' : '');
      S.reminders.push({ id: uid(), t: txt, at: new Date(day + 'T09:00:00').getTime(), done: false });
      var tl = firstTasks(); tl.tasks.push({ id: uid(), t: txt, d: false, due: day }); save(); render(); settle(tl);
      toast('Morgen um 9 erinnere ich dich. Die Aufgabe steht in deiner Liste.', { act: undo });
    } });
  }, 350);
});
