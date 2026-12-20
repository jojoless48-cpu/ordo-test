/* ORDO Testversion · Kurzeinführung (interaktiv) und große Einrichtung mit der KI
   Übertragbar: Schritte sind Daten (TOUR2, SETUP); die Prüfungen sind kleine Funktionen. */
'use strict';

/* ================= Kurzeinführung: jeder Schritt zum Selbermachen ================= */
var T2 = { i: 0, timer: null, base: null };
var TOUR2 = [
  { t: 'Dein Whiteboard', x: 'Alles liegt auf einer unendlichen Fläche. Zieh sie ein Stück zur Seite, mit Maus oder Finger.', task: 'Fläche verschieben', el: function () { return null; }, pre: function () { T2.base = { x: S.view.x, y: S.view.y }; }, done: function () { return Math.abs(S.view.x - T2.base.x) + Math.abs(S.view.y - T2.base.y) > 40; } },
  { t: 'Frag ORDO', x: 'Hier schreibst oder sprichst du ganz normal: „was steht morgen an?“. Mit „:“ davor rufst du Werkzeuge auf. Tipp jetzt einen Doppelpunkt.', task: '„:“ eintippen', el: function () { return $('#cmdForm'); }, done: function () { return /^:/.test($('#cmd').value); } },
  { t: 'Mindmaps im Uhrzeigersinn', x: 'Fahr über „Kunde Nordwerk“ oder tippe darauf. Die Zweige öffnen sich oben links beginnend im Uhrzeigersinn.', task: 'Mindmap öffnen', el: function () { var n = S.items.find(function (i) { return i.title === 'Kunde Nordwerk'; }); return n && itemEl(n.id) && itemEl(n.id).querySelector('.node-t'); }, pre: function () { var n = S.items.find(function (i) { return i.title === 'Kunde Nordwerk'; }); if (n) flyToItem(n); }, done: function () { var n = S.items.find(function (i) { return i.title === 'Kunde Nordwerk'; }); return n && rs[n.id] !== undefined; } },
  { t: 'Listen schräg daneben', x: 'Fahr weiter auf „Kontakte“. Was darunter liegt, erscheint als Liste schräg unten daneben, Eintrag für Eintrag.', task: 'Zweig öffnen', el: function () { var n = S.items.find(function (i) { return i.title === 'Kunde Nordwerk'; }); return n && itemEl(n.id); }, done: function () { var n = S.items.find(function (i) { return i.title === 'Kunde Nordwerk'; }); return n && rs[n.id] && rs[n.id].length > 0; } },
  { t: 'Widgets öffnen sich komplett', x: 'Klick auf die Überschrift eines Widgets, zum Beispiel „Heute“. Der Kalender öffnet sich in voller Größe. Esc oder × bringt dich zurück.', task: 'Kalender öffnen', el: function () { var w = S.items.find(function (i) { return i.type === 'today'; }); return w && itemEl(w.id) && itemEl(w.id).querySelector('.card-h'); }, pre: function () { setSel([]); goHome(); }, done: function () { return AV.app === 'kalender'; }, after: function () { closeApp(); } },
  { t: 'Markieren', x: 'Tipp „:markieren“ und zieh einen Rahmen. Den Ausschnitt kannst du zum Bereich, Startscreen oder Handy-Screen machen.', task: 'Ausschnitt markieren', el: function () { return $('#cmdForm'); }, done: function () { return !$('#markBar').hidden; }, after: function () { hideMarkBar(); setTool('select'); setSel([]); } },
  { t: 'Splitscreen', x: 'Tipp „:split“. Zwei Stellen der Fläche liegen nebeneinander, tippen in die andere Hälfte wechselt dorthin. Die Trennlinie lässt sich ziehen.', task: 'Splitscreen öffnen', el: function () { return $('#cmdForm'); }, done: function () { return !!SP; }, after: function () { setTimeout(closeSplit, 900); } },
  { t: 'Alles andere', x: 'Kontakte, Karte, Call, Archiv und Einstellungen findest du oben rechts oder mit „:“. Nichts verlässt deinen Account ohne dein Ja in der Schleuse. Fenster lassen sich an der Kante größer ziehen.', el: function () { return $('#meBtn'); } },
  { t: 'Fertig. Oder richtig einrichten?', x: 'In der großen Einrichtung richtest du mit ORDO deinen ganzen Arbeitsplatz ein: Mail, Kalender, Profil, Geräte, Widgets. Dauer etwa 45 bis 60 Minuten, Pause jederzeit.', el: function () { return null; }, setupBtn: true }
];
function startTour() { T2.i = 0; $('#tour').hidden = false; $('#tour').classList.add('live'); document.body.classList.add('touring'); showTour(); }
function showTour() {
  clearInterval(T2.timer);
  var s = TOUR2[T2.i]; if (s.pre) s.pre();
  $('#tourStep').textContent = (T2.i + 1) + ' / ' + TOUR2.length; $('#tourTitle').textContent = s.t;
  $('#tourText').innerHTML = esc(s.x) + (s.task ? '<span class="tour-task" id="tourTask"><i></i>' + esc(s.task) + '</span>' : '') + (s.setupBtn ? '<button type="button" class="btn btn-ghost btn-s tour-setup" id="tourSetup">Große Einrichtung starten</button>' : '');
  $('#tourNext').textContent = T2.i === TOUR2.length - 1 ? 'Los geht’s' : s.task ? 'Überspringen' : 'Weiter';
  var sb = $('#tourSetup'); if (sb) sb.onclick = function () { endTour(); startSetup(); };
  setTimeout(placeTour, s.pre ? 640 : 30);
  if (s.task && s.done) T2.timer = setInterval(function () {
    if (!s.done()) return; clearInterval(T2.timer);
    var tt = $('#tourTask'); if (tt) tt.classList.add('ok'); $('#tourNext').textContent = 'Weiter';
    setTimeout(function () { if (TOUR2[T2.i] !== s) return; if (s.after) s.after(); T2.i++; showTour(); }, 900);
  }, 300);
}
function placeTour() {
  var s = TOUR2[T2.i], el = s.el && s.el(), spot = $('#tourSpot'), card = $('#tourCard'), r;
  if (el) { r = el.getBoundingClientRect(); spot.style.left = (r.left - 10) + 'px'; spot.style.top = (r.top - 8) + 'px'; spot.style.width = (r.width + 20) + 'px'; spot.style.height = (r.height + 16) + 'px'; spot.classList.remove('none'); }
  else { spot.classList.add('none'); r = null; }
  var cw = Math.min(340, innerWidth - 24), ch = card.offsetHeight || 200, left, top;
  if (!r) { left = innerWidth / 2 - cw / 2; top = mobile() ? innerHeight - ch - 90 : innerHeight - ch - 40; }
  else { var below = r.bottom + 18 + ch < innerHeight - 80; left = clamp(r.left + r.width / 2 - cw / 2, 12, innerWidth - cw - 12); top = below ? r.bottom + 18 : Math.max(12, r.top - ch - 18); }
  card.style.left = left + 'px'; card.style.top = top + 'px'; card.style.width = cw + 'px';
  card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
}
function endTour() { clearInterval(T2.timer); $('#tour').hidden = true; $('#tour').classList.remove('live'); document.body.classList.remove('touring'); S.tut = true; save(true); rs = {}; renderRadials(); setSel([]); if (SP) closeSplit(); if (AV.app) closeApp(); goHome(); }
(function () {
  var nx = $('#tourNext'), sk = $('#tourSkip'), n2 = nx.cloneNode(true), s2 = sk.cloneNode(true);
  nx.parentNode.replaceChild(n2, nx); sk.parentNode.replaceChild(s2, sk); s2.textContent = 'Beenden';
  n2.addEventListener('click', function () { var s = TOUR2[T2.i]; if (T2.i >= TOUR2.length - 1) { endTour(); toast('Viel Spaß. „hilfe“ oder „:“ zeigt alles, was ORDO kann.'); return; } if (s.after) s.after(); T2.i++; showTour(); });
  s2.addEventListener('click', endTour);
})();

/* ================= Große Einrichtung mit der KI ================= */
function SU() { if (!S.setup || !S.setup.a) S.setup = { i: 0, a: {} }; return S.setup; }
var coach = document.createElement('aside'); coach.className = 'coach'; coach.id = 'coach'; coach.hidden = true; coach.setAttribute('aria-label', 'Einrichtung'); $('#app').appendChild(coach);
var CW = { timer: null, base: {} };
function cnt(type) { return S.items.filter(function (i) { return !type || i.type === type || (type === 'widget' && WNAMES[i.type]); }).length; }
function hasDev(d) { return (SU().a.devices || []).indexOf(d) >= 0; }
var SETUP = [
  { c: 'Start', t: 'Wir richten deinen Arbeitsplatz ein', x: 'Ich frage dich Schritt für Schritt und baue alles direkt auf deiner Fläche. Etwa 45 bis 60 Minuten. „Pause“ hält an, „:einrichtung“ macht später genau hier weiter.', opts: [['Los geht’s', 'next']] },
  { c: 'Start', t: 'Wie heißt du, und wo arbeitest du?', form: [['name', 'Dein Name', function () { return S.card.name; }], ['firm', 'Rolle und Firma', function () { var r = S.card.fields.find(function (f) { return f.k === 'Rolle'; }); return r ? r.v : ''; }]], save: function (f) { if (f.name) S.card.name = f.name; if (f.firm) { var r = S.card.fields.find(function (x) { return x.k === 'Rolle'; }); if (r) r.v = f.firm; } } },
  { c: 'Geräte', t: 'Auf welchen Geräten willst du arbeiten?', x: 'Mehrere gehen. Für Handy und Tablet lege ich eigene Screens auf der Fläche an.', multi: ['Computer', 'Laptop', 'Handy', 'Tablet'], key: 'devices' },
  { c: 'Geräte', t: 'Handy-Screen anlegen?', when: function () { return hasDev('Handy'); }, x: 'Ich lege woanders auf dem Whiteboard einen „Handy“-Screen an. Genau der erscheint, wenn du ORDO auf dem Handy öffnest.', opts: [['Ja, anlegen', function () { typeAndRun(':handy', function () { makeDeviceScreen('phone', true); var f = deviceFrame('phone'); if (f) flyToItem(f); }); CW.next(1600); }], ['Nein', 'next']] },
  { c: 'Geräte', t: 'Tablet-Screen anlegen?', when: function () { return hasDev('Tablet'); }, x: 'Auch fürs Tablet ein eigener Ausschnitt, etwas breiter, mit Kalender und Mail.', opts: [['Ja, anlegen', function () { makeDeviceScreen('tablet', true); var f = deviceFrame('tablet'); if (f) flyToItem(f); CW.next(1200); }], ['Nein', 'next']] },
  { c: 'Geräte', t: 'Zieh etwas in deinen Handy-Screen', when: function () { return !!deviceFrame('phone'); }, x: 'Zieh eine Notiz oder ein Widget in den Rahmen „Handy“. Was dort liegt, siehst du unterwegs.', task: 'Etwas in den Handy-Screen ziehen', pre: function () { CW.base.ph = S.items.filter(function (i) { return i.parent === DEV().phone; }).length; }, done: function () { return S.items.filter(function (i) { return i.parent === DEV().phone; }).length > CW.base.ph; } },
  { c: 'Startscreen', t: 'Das ist dein Startscreen', x: 'Ich zeige ihn dir. Mit „:markieren“ und „Als Startscreen“ legst du jederzeit einen anderen fest. „:start“ zeigt ihn.', auto: function () { typeAndRun(':start'); }, opts: [['Aktuelle Ansicht als Startscreen', function () { ai('aktuelle ansicht als startscreen'); CW.next(600); }], ['Passt so', 'next']] },
  { c: 'E-Mail', t: 'Welche App nutzt du für E-Mails?', x: 'Die Verbindung läuft über die Schleuse. In der Testversion siehst du danach Beispiel-Mails.', opts: [['Gmail', function () { CW.mail('Gmail'); }], ['Outlook', function () { CW.mail('Outlook'); }], ['Apple Mail', function () { CW.mail('Apple Mail'); }], ['Keine', 'next']] },
  { c: 'E-Mail', t: 'Öffne dein Postfach', when: function () { return S.items.some(function (i) { return i.type === 'mail'; }); }, x: 'Klick auf die Überschrift des Mail-Widgets. Die Mail-App öffnet sich komplett. × oder Esc bringt dich zurück.', task: 'Mail öffnen', done: function () { return AV.app === 'mail'; } },
  { c: 'Kalender', t: 'Welchen Kalender nutzt du?', x: 'Termine aus ORDO und dem verbundenen Kalender liegen zusammen. Die Verbindung ist in der Testversion simuliert.', opts: [['Google', function () { CW.cal('Google Kalender'); }], ['Outlook', function () { CW.cal('Outlook Kalender'); }], ['Apple', function () { CW.cal('iCloud Kalender'); }], ['Nur ORDO', function () { CW.cal(''); }]] },
  { c: 'Kalender', t: 'Sag mir einen Termin', x: 'Ganz normal, zum Beispiel „Morgen 10 Uhr Team-Call“. Ich trage ihn ein.', form: [['ev', 'Termin', function () { return ''; }]], save: function (f) { if (f.ev) ai(/termin/i.test(f.ev) ? f.ev : 'termin ' + f.ev); } },
  { c: 'Kalender', t: 'Monat, Woche oder Tag', x: 'Ich öffne den Kalender für dich. Achte auf den Befehl in der Zeile oben.', auto: function () { typeAndRun(':kalender'); }, opts: [['Weiter', function () { if (AV.app) closeApp(); CW.next(); }]] },
  { c: 'Profil', t: 'Wir erstellen jetzt dein öffentliches Profil', x: 'Ich öffne links LinkedIn und rechts deine Karte. So kannst du alles direkt übertragen.', auto: function () { typeAndRun(':split linkedin', function () { if (SP) { SP.boardFirst = false; layoutSplit(); } if (!mobile()) openPanel('card'); }); }, opts: [['Weiter', 'next']] },
  { c: 'Profil', t: 'Hier ist dein LinkedIn-Profil zum Übertragen der Daten', x: 'Soll ich das für dich übernehmen? Name, Rolle, Ort, Link und „Über mich“ landen in deiner Karte. Testversion: Beispielprofil, nichts wird abgerufen.', opts: [['Ja, übernimm das', function () { if (!SP) openSplit({ kind: 'app', app: 'linkedin' }); importLinkedIn(); if (!mobile()) openPanel('card'); CW.next(1400); }], ['Nein, mache ich selbst', 'next']] },
  { c: 'Profil', t: 'Wer sieht was?', x: 'Deine Karte hat vier Stufen. Wer deinen QR-Code scannt, sieht nur, was seine Stufe erlaubt. Welche Stufe zeigst du auf Messen?', opts: [['Öffentlich', function () { cardLevel = 1; CW.prof(); }], ['Vernetzt', function () { cardLevel = 2; CW.prof(); }], ['Firma', function () { cardLevel = 3; CW.prof(); }]] },
  { c: 'Kontakte', t: 'Deine Kontakte', x: 'Hast du Kontakte als vCard-Datei? Oder legen wir den ersten per Satz an?', opts: [['vCard-Datei wählen', function () { $('#fileIn').click(); CW.next(); }], ['Visitenkarte scannen', function () { $('#scanIn').click(); CW.next(); }], ['Per Satz', 'next'], ['Später', function () { CW.skip(2); }]] },
  { c: 'Kontakte', t: 'Leg einen Kontakt per Satz an', x: 'Zum Beispiel „Peter Lang von Lang GmbH, peter@lang.de“.', form: [['k', 'Kontakt', function () { return ''; }]], save: function (f) { if (f.k) ai('neuer kontakt ' + f.k); } },
  { c: 'Befehle mit „:“', t: ':malen', x: 'Werkzeuge rufst du mit Doppelpunkt auf, damit ORDO weiß, dass du nichts suchst. Ich starte „:malen“. Zeichne einen Strich.', auto: function () { typeAndRun(':malen'); }, task: 'Einen Strich zeichnen', pre: function () { CW.base.st = S.strokes.length; }, done: function () { return S.strokes.length > CW.base.st; } },
  { c: 'Befehle mit „:“', t: ':radieren', x: 'Jetzt du: Tipp „:radieren“ und fahr über deinen Strich.', task: 'Strich wegradieren', pre: function () { CW.base.st2 = S.strokes.length; }, done: function () { return S.strokes.length < CW.base.st2; } },
  { c: 'Befehle mit „:“', t: ':verknüpfen', x: 'Tipp „:verknüpfen“, klick erst eine Notiz, dann ein Widget. ORDO merkt sich den Zusammenhang.', task: 'Zwei Dinge verknüpfen', pre: function () { CW.base.ln = S.links.length; }, done: function () { return S.links.length > CW.base.ln; } },
  { c: 'Befehle mit „:“', t: ':markieren', x: 'Tipp „:markieren“ und zieh einen Rahmen. Danach siehst du, was du mit dem Ausschnitt machen kannst.', task: 'Ausschnitt markieren', done: function () { return !$('#markBar').hidden; }, post: function () { hideMarkBar(); setTool('select'); } },
  { c: 'Widgets', t: 'Zu allem ein Widget', x: 'Tipp „:widget“ und such dir eins aus. Zu jedem Objekt, Kontakt oder Ordner gibt es auch eins: „Widget für Clara“.', task: 'Ein Widget hinzufügen', pre: function () { CW.base.w = cnt('widget'); }, done: function () { return cnt('widget') > CW.base.w; } },
  { c: 'Widgets', t: 'Widget anpassen', x: 'Über den Punkt neben dem Widget: „Widget anpassen“. Titel, Größe, Darstellung, Inhalt. Oder sag es: „stell den Kalender auf Monat“.', opts: [['Zeig es mir', function () { var w = S.items.filter(function (i) { return WNAMES[i.type]; }).pop(); if (w) { flyToItem(w); openWidgetSettings(w); } CW.next(); }], ['Kann ich schon', 'next']] },
  { c: 'Widgets', t: 'Größer und kleiner', x: 'Jedes Widget und jedes Fenster lässt sich ziehen: Widgets an der Ecke unten rechts, Seitenleisten an der Kante, die Trennlinie im Splitscreen.', task: 'Ein Widget größer ziehen', pre: function () { CW.base.ws = JSON.stringify(S.items.map(function (i) { return [i.w, i.h]; })); }, done: function () { return JSON.stringify(S.items.map(function (i) { return [i.w, i.h]; })) !== CW.base.ws; } },
  { c: 'Mindmaps', t: 'Deine erste Mindmap', x: 'Sag ein Thema. Ich baue sie aus dem, was schon da ist.', form: [['mm', 'Thema', function () { return ''; }]], save: function (f) { if (f.mm) ai('mindmap zu ' + f.mm); } },
  { c: 'Splitscreen', t: 'Zwei Stellen gleichzeitig', x: 'Tipp „:split“. Dann tipp in die andere Hälfte, um dort zu arbeiten. „:split“ nochmal schließt ihn.', task: 'Splitscreen öffnen', done: function () { return !!SP; } },
  { c: 'Schleuse', t: 'Nichts geht ohne dein Ja hinaus', x: 'Ich zeige dir die Schleuse an einer Notiz. Lies, was hinausginge, und entscheide.', auto: function () { if (SP) closeSplit(); var n = S.items.find(function (i) { return i.type === 'sticky'; }); if (n) shareItem(n); }, task: 'In der Schleuse entscheiden', pre: function () { CW.base.lg = S.log.length; }, done: function () { return $('#gate').hidden && S.log.length > CW.base.lg; } },
  { c: 'Meldungen', t: 'Wann bist du erreichbar?', x: 'Außerhalb der Arbeitszeit zeige ich nur Dringendes.', form: [['ws', 'Beginn (Uhr)', function () { return S.settings.workStart; }], ['we', 'Ende (Uhr)', function () { return S.settings.workEnd; }]], save: function (f) { if (+f.ws) S.settings.workStart = clamp(+f.ws, 0, 23); if (+f.we) S.settings.workEnd = clamp(+f.we, 1, 24); } },
  { c: 'Meldungen', t: 'Wen willst du immer sofort hören?', x: 'Diese Person meldet ORDO auch nach Feierabend.', form: [['vip', 'Name', function () { return ''; }]], save: function (f) { var c = f.vip && contactByName(f.vip); if (c) { c.vip = true; toast(c.name + ' ist jetzt wichtig.'); } } },
  { c: 'KI', t: 'Frag mich etwas', x: 'Zum Beispiel „Was soll ich als Nächstes tun?“ oder „Plane meinen Tag“.', form: [['q', 'Frage', function () { return 'Was soll ich als Nächstes tun?'; }]], save: function (f) { if (f.q) setTimeout(function () { ai(f.q); }, 300); } },
  { c: 'Fertig', t: 'Dein Arbeitsplatz steht', x: '', fin: true, opts: [['Zum Startscreen', function () { endSetup(true); }]] }
];
function visibleSteps() { return SETUP.filter(function (s) { return !s.when || s.when(); }); }
function startSetup() {
  if ($('#tour') && !$('#tour').hidden) endTour();
  if (SU().done) S.setup = { i: 0, a: SU().a || {} };
  coach.hidden = false; document.body.classList.add('coaching'); showSetup();
  addLog('Einrichtung (lokal)', 'Gestartet bei Schritt ' + (SU().i + 1), true);
}
function endSetup(done) { clearInterval(CW.timer); coach.hidden = true; document.body.classList.remove('coaching'); if (done) { SU().done = true; goHome(); toast('Einrichtung abgeschlossen. „:“ zeigt jederzeit alle Werkzeuge.'); } else toast('Pausiert. „:einrichtung“ macht genau hier weiter.'); save(true); }
CW.next = function (delay) { clearInterval(CW.timer); var cur = SETUP[SU().i], s = cur && cur.post; if (s) s(); setTimeout(function () { do { SU().i++; } while (SU().i < SETUP.length && SETUP[SU().i].when && !SETUP[SU().i].when()); if (SU().i >= SETUP.length) SU().i = SETUP.length - 1; save(true); showSetup(); }, delay || 0); };
CW.skip = function (n) { SU().i = Math.min(SETUP.length - 1, SU().i + n); save(true); showSetup(); };
CW.mail = function (name) { SU().a.mail = name; openGate({ title: name + ' verbinden', what: 'Lesezugriff auf dein Postfach bei ' + name + ' (Betreff, Absender, Text)', dest: 'Integration ' + name, who: name, notIn: 'ORDO schickt nichts an ' + name + ', außer du gibst jede Mail einzeln frei.', okMsg: name + ' verbunden (Testversion: Beispiel-Postfach).', onYes: function () { S.mailAccount = name; S.integrations[name] = true; if (!S.items.some(function (i) { return i.type === 'mail'; })) addWidget('mail', S.home ? { x: S.home.x + S.home.w / 2, y: S.home.y + S.home.h / 2 } : null); save(); CW.next(700); } }); };
CW.cal = function (name) { SU().a.cal = name; if (name) S.integrations[name] = true; var w = S.items.find(function (i) { return i.type === 'today'; }); if (!w) w = addWidget('today'); else { w.opt = w.opt || {}; w.opt.view = 'woche'; renderOne(w); settle(w); } save(); toast(name ? name + ' verbunden (simuliert). Dein Kalender-Widget zeigt die Woche.' : 'Alles bleibt in ORDO. Dein Kalender-Widget zeigt die Woche.'); CW.next(900); };
CW.prof = function () { refreshPanel('card'); if (SP) closeSplit(); toast('Auf Messen zeigst du Stufe ' + ['', 'Öffentlich', 'Vernetzt', 'Firma'][cardLevel] + '.'); CW.next(700); };
function showSetup() {
  clearInterval(CW.timer);
  var s = SETUP[SU().i], vis = visibleSteps(), idx = vis.indexOf(s), chs = uniq(SETUP.map(function (x) { return x.c; })), ci = chs.indexOf(s.c);
  if (s.pre) s.pre();
  var h = '<div class="co-top"><span class="eyebrow">Kapitel ' + (ci + 1) + ' von ' + chs.length + ' · ' + esc(s.c) + '</span><button type="button" class="mini" data-co="pause">Pause</button></div><div class="co-bar"><i style="width:' + Math.round((idx + 1) / vis.length * 100) + '%"></i></div>' +
    '<h3>' + esc(s.t) + '</h3>' + (s.x ? '<p>' + esc(s.x) + '</p>' : '');
  if (s.fin) h += '<ul class="co-sum">' + setupSummary().map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  if (s.multi) h += '<div class="chips co-multi">' + s.multi.map(function (o) { return '<button type="button" class="chip' + ((SU().a[s.key] || []).indexOf(o) >= 0 ? ' is-on' : '') + '" data-cm="' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div>';
  if (s.form) h += '<form class="co-form" data-cf="1">' + s.form.map(function (f) { return '<label class="field">' + esc(f[1]) + '<input name="' + f[0] + '" value="' + esc(f[2]() == null ? '' : f[2]()) + '"></label>'; }).join('') + '</form>';
  if (s.task) h += '<p class="tour-task" id="coTask"><i></i>' + esc(s.task) + '</p>';
  var acts = s.opts ? s.opts.map(function (o, i) { return '<button type="button" class="btn ' + (i === 0 ? 'btn-dark' : 'btn-ghost') + ' btn-s" data-co="o' + i + '">' + esc(o[0]) + '</button>'; }).join('') : '';
  if (s.form || s.multi) acts = '<button type="button" class="btn btn-dark btn-s" data-co="save">Weiter</button>';
  if (s.task) acts = '<button type="button" class="btn btn-ghost btn-s" data-co="next">Überspringen</button>';
  h += '<div class="co-acts">' + (SU().i > 0 && !s.fin ? '<button type="button" class="btn btn-ghost btn-s" data-co="back">Zurück</button>' : '<span></span>') + '<div>' + acts + '</div></div>';
  coach.innerHTML = h; coach.classList.remove('pop'); void coach.offsetWidth; coach.classList.add('pop');
  if (UI().coachw && !mobile()) coach.style.width = UI().coachw + 'px';
  coach._grip = 0; gripLater('#coach', 'l', 'coachw', 280);
  if (s.auto) setTimeout(s.auto, 500);
  if (s.task && s.done) CW.timer = setInterval(function () { if (!s.done()) return; clearInterval(CW.timer); var t = $('#coTask'); if (t) t.classList.add('ok'); CW.next(1000); }, 350);
}
function setupSummary() {
  var a = SU().a, out = [];
  out.push('Name und Rolle: ' + S.card.name);
  if (a.devices && a.devices.length) out.push('Geräte: ' + a.devices.join(', ') + (deviceFrame('phone') ? ' · Handy-Screen angelegt' : '') + (deviceFrame('tablet') ? ' · Tablet-Screen angelegt' : ''));
  out.push(S.home ? 'Eigener Startscreen festgelegt' : 'Startscreen: Standard');
  out.push('Mail: ' + (S.mailAccount || 'nicht verbunden'));
  out.push('Kalender: ' + (a.cal || 'nur ORDO'));
  out.push('Kontakte: ' + S.contacts.length + ', Widgets: ' + cnt('widget') + ', Mindmaps: ' + cnt('node'));
  out.push('Arbeitszeit: ' + S.settings.workStart + ' bis ' + S.settings.workEnd + ' Uhr');
  return out;
}
coach.addEventListener('click', function (e) {
  var b = e.target.closest('[data-co], [data-cm]'); if (!b) return;
  var s = SETUP[SU().i];
  if (b.hasAttribute('data-cm')) { var v = b.getAttribute('data-cm'), arr = SU().a[s.key] = SU().a[s.key] || []; var k = arr.indexOf(v); if (k >= 0) arr.splice(k, 1); else arr.push(v); b.classList.toggle('is-on'); save(true); return; }
  var a = b.getAttribute('data-co');
  if (a === 'pause') { endSetup(false); return; }
  if (a === 'back') { clearInterval(CW.timer); do { SU().i--; } while (SU().i > 0 && SETUP[SU().i].when && !SETUP[SU().i].when()); showSetup(); return; }
  if (a === 'next') { CW.next(); return; }
  if (a === 'save') { var f = {}; $$('input', coach).forEach(function (x) { f[x.name] = x.value.trim(); }); if (s.save) s.save(f); save(); CW.next(s.form && /ev|mm|k|q/.test(s.form[0][0]) ? 900 : 0); return; }
  if (a.charAt(0) === 'o') { var o = s.opts[+a.slice(1)]; if (o[1] === 'next') CW.next(); else o[1](); }
});
coach.addEventListener('submit', function (e) { e.preventDefault(); var b = coach.querySelector('[data-co="save"]'); if (b) b.click(); });
