/* ORDO Testversion · Verbindungen (alle Konten) und zusammengeführte Apps, Teil 1:
   Kontenverwaltung, Herkunfts-Kennzeichen, Mail über alle Konten, Kalender über alle Kalender, Kontakte-Quellen.
   Teil 2 (hub2.js): Telefon, Nachrichten, Dateien.
   Echte Anbindung (OAuth, IMAP, CalDAV, CardDAV, Graph-API …) ist simuliert: Jedes verbundene Konto liefert Beispieldaten.
   Nichts verlässt den Account ohne Schleuse; Verbinden selbst läuft ebenfalls über die Schleuse. */
'use strict';

/* ---------------- Anbieter-Katalog ---------------- */
/* k: Kürzel im Kennzeichen, c: Farbton (Pastell, in hub.css), cat: Kategorien, die der Anbieter liefert */
var PROV = {
  ordo: { n: 'ORDO', k: 'OR', c: 'p0', cat: ['kontakte', 'kalender', 'dateien', 'nachrichten', 'telefon'] },
  gmail: { n: 'Gmail', k: 'G', c: 'p1', cat: ['mail'] },
  outlook: { n: 'Outlook', k: 'O', c: 'p2', cat: ['mail'] },
  icloudmail: { n: 'iCloud Mail', k: 'iC', c: 'p3', cat: ['mail'] },
  gmx: { n: 'GMX', k: 'GX', c: 'p4', cat: ['mail'] },
  webde: { n: 'WEB.DE', k: 'W', c: 'p5', cat: ['mail'] },
  imap: { n: 'Eigener Server (IMAP)', k: '@', c: 'p6', cat: ['mail'] },
  gcal: { n: 'Google Kalender', k: 'G', c: 'p1', cat: ['kalender'] },
  ocal: { n: 'Outlook Kalender', k: 'O', c: 'p2', cat: ['kalender'] },
  ical: { n: 'iCloud Kalender', k: 'iC', c: 'p3', cat: ['kalender'] },
  gcon: { n: 'Google Kontakte', k: 'G', c: 'p1', cat: ['kontakte'] },
  ocon: { n: 'Outlook Kontakte', k: 'O', c: 'p2', cat: ['kontakte'] },
  phone: { n: 'Handy-Adressbuch', k: 'H', c: 'p7', cat: ['kontakte'] },
  linkedin: { n: 'LinkedIn', k: 'in', c: 'p8', cat: ['kontakte', 'nachrichten'] },
  messe: { n: 'Messe-Modus', k: 'M', c: 'p9', cat: ['kontakte'] },
  vcard: { n: 'vCard-Import', k: 'vC', c: 'p6', cat: ['kontakte'] },
  mobil: { n: 'Handy', k: 'H', c: 'p7', cat: ['telefon'] },
  festnetz: { n: 'Festnetz Firma', k: 'F', c: 'p6', cat: ['telefon'] },
  teams: { n: 'Microsoft Teams', k: 'T', c: 'p2', cat: ['telefon', 'nachrichten'] },
  zoom: { n: 'Zoom', k: 'Z', c: 'p5', cat: ['telefon'] },
  whatsapp: { n: 'WhatsApp', k: 'WA', c: 'p9', cat: ['nachrichten'] },
  signal: { n: 'Signal', k: 'Si', c: 'p3', cat: ['nachrichten'] },
  slack: { n: 'Slack', k: 'S', c: 'p4', cat: ['nachrichten'] },
  sms: { n: 'SMS', k: 'SMS', c: 'p7', cat: ['nachrichten'] },
  gdrive: { n: 'Google Drive', k: 'G', c: 'p1', cat: ['dateien'] },
  onedrive: { n: 'OneDrive', k: 'O', c: 'p2', cat: ['dateien'] },
  dropbox: { n: 'Dropbox', k: 'D', c: 'p5', cat: ['dateien'] },
  icloud: { n: 'iCloud Drive', k: 'iC', c: 'p3', cat: ['dateien'] }
};
var HUBCATS = [['mail', 'Mail'], ['kalender', 'Kalender'], ['kontakte', 'Kontakte'], ['telefon', 'Telefon'], ['nachrichten', 'Nachrichten'], ['dateien', 'Dateien']];
APPNAMES.telefon = 'Telefon'; APPNAMES.nachrichten = 'Nachrichten'; APPNAMES.dateien = 'Dateien'; APPNAMES.verbindungen = 'Verbindungen';

/* ---------------- Konten ---------------- */
/* Konto: { id, cat, prov, label (Adresse oder Name), on (in Ansichten sichtbar), at (verbunden seit) } */
function ensureAccounts() {
  if (S.accounts) return;
  var a = function (id, cat, prov, label) { return { id: id, cat: cat, prov: prov, label: label, on: true, at: isoDay() }; };
  S.accounts = [
    a('m1', 'mail', 'outlook', 'du@firma.example'), a('m2', 'mail', 'gmail', 'privat@gmail.example'), a('m3', 'mail', 'imap', 'info@firma.example'),
    a('k1', 'kalender', 'ocal', 'Firma'), a('k2', 'kalender', 'gcal', 'Privat'),
    a('c0', 'kontakte', 'ordo', 'ORDO'), a('c1', 'kontakte', 'gcon', 'privat@gmail.example'), a('c2', 'kontakte', 'ocon', 'du@firma.example'), a('c3', 'kontakte', 'phone', 'iPhone'), a('c4', 'kontakte', 'linkedin', 'LinkedIn'), a('c5', 'kontakte', 'messe', 'Messe-Modus'),
    a('t1', 'telefon', 'mobil', '+49 170 000 0001'), a('t2', 'telefon', 'festnetz', '+49 40 000 1000'), a('t3', 'telefon', 'teams', 'du@firma.example'),
    a('n1', 'nachrichten', 'whatsapp', '+49 170 000 0001'), a('n2', 'nachrichten', 'slack', 'firma.slack.example'), a('n3', 'nachrichten', 'teams', 'du@firma.example'), a('n4', 'nachrichten', 'sms', '+49 170 000 0001'), a('n5', 'nachrichten', 'linkedin', 'LinkedIn'),
    a('d0', 'dateien', 'ordo', 'Firmenarchiv'), a('d1', 'dateien', 'onedrive', 'du@firma.example'), a('d2', 'dateien', 'gdrive', 'privat@gmail.example'), a('d3', 'dateien', 'dropbox', 'Agentur-Ordner')
  ];
  if (S.mailAccount) S.accounts.forEach(function (x) { if (x.id === 'm1') x.prov = ({ Gmail: 'gmail', Outlook: 'outlook', 'Apple Mail': 'icloudmail' })[S.mailAccount] || 'outlook'; });
  save(true);
}
function accounts(cat, onlyOn) { ensureAccounts(); return S.accounts.filter(function (a) { return a.cat === cat && (!onlyOn || a.on); }); }
function accById(id) { ensureAccounts(); return S.accounts.find(function (a) { return a.id === id; }); }
function accName(a) { return a ? (PROV[a.prov] || {}).n + (a.label && a.label !== (PROV[a.prov] || {}).n ? ' · ' + a.label : '') : 'ORDO'; }
/* Herkunfts-Kennzeichen: kleines Pastell-Kästchen mit Kürzel; title nennt Anbieter und Konto */
function srcBadge(a, big) {
  if (typeof a === 'string') a = accById(a);
  var p = PROV[(a || {}).prov] || PROV.ordo;
  return '<i class="src ' + p.c + (big ? ' big' : '') + '" title="' + esc(accName(a)) + '" aria-label="aus ' + esc(accName(a)) + '">' + esc(p.k) + '</i>';
}
function chipRow(attr, cur, opts) {
  return '<div class="chips hub-f">' + [['', 'Alle']].concat(opts).map(function (o) { return '<button type="button" class="chip' + (cur === o[0] ? ' is-on' : '') + '" ' + attr + '="' + esc(o[0]) + '">' + (o[2] || '') + esc(o[1]) + '</button>'; }).join('') + '</div>';
}
/* Plattform-Filter (Anbieter) und Konto-Filter für eine Kategorie */
function provOpts(cat) { return uniq(accounts(cat, true).map(function (a) { return a.prov; })).map(function (p) { return [p, PROV[p].n, srcBadge(accounts(cat).find(function (a) { return a.prov === p; }))]; }); }
function accOpts(cat, prov) { return accounts(cat, true).filter(function (a) { return !prov || a.prov === prov; }).map(function (a) { return [a.id, a.label, srcBadge(a)]; }); }
function passes(a, prov, acc) { return a && a.on && (!prov || a.prov === prov) && (!acc || a.id === acc); }

/* Verbinden: Anbieter wählen, Adresse angeben, Schleuse; danach liefert das Konto Beispieldaten */
function connectAccount(cat) {
  var list = Object.keys(PROV).filter(function (p) { return p !== 'ordo' && p !== 'messe' && p !== 'vcard' && PROV[p].cat.indexOf(cat) >= 0; });
  askChoice((HUBCATS.find(function (c) { return c[0] === cat; }) || [0, cat])[1] + ': Konto verbinden', 'Wähle den Dienst. Der Zugang läuft über die Schleuse.', list.map(function (p) { return { label: PROV[p].n, run: function () { connectProv(cat, p); } }; }));
}
function connectProv(cat, p) {
  /* Echte App: Verbindungen laufen über echte Anmeldung beim Anbieter (Etappe 2), keine Beispieldaten */
  if (S.real && typeof window.ordoConnect === 'function') { window.ordoConnect(cat, p); return; }
  if (S.real) { toast(PROV[p].n + ': Die echte Verbindung wird gerade gebaut. Bis dahin legt ORDO keine Beispieldaten an.'); return; }
  askText(PROV[p].n + ' verbinden', '', cat === 'mail' || cat === 'dateien' ? 'Adresse, z. B. name@beispiel.example' : 'Name oder Nummer des Kontos').then(function (label) {
    if (label == null) return; label = String(label).trim() || PROV[p].n;
    openGate({ title: PROV[p].n + ' verbinden', what: 'Lesezugriff auf ' + (HUBCATS.find(function (c) { return c[0] === cat; }) || [0, cat])[1] + ' bei ' + PROV[p].n + ' (' + label + ')', dest: 'Integration ' + PROV[p].n, who: PROV[p].n,
      notIn: 'ORDO schickt nichts an ' + PROV[p].n + ', außer du gibst es einzeln in der Schleuse frei.', okMsg: PROV[p].n + ' verbunden (Testversion: Beispieldaten).',
      onYes: function () { var a = { id: uid(), cat: cat, prov: p, label: label, on: true, at: isoDay() }; S.accounts.push(a); S.integrations[PROV[p].n] = true; seedAccount(a); save(); render(); rerenderApps(); } });
  });
}
function disconnectAccount(id) {
  var a = accById(id); if (!a) return;
  dialog('Verbindung trennen?', '<p class="muted">' + esc(accName(a)) + ' wird getrennt. Was ORDO von dort zeigt, verschwindet aus den Ansichten. Deine eigenen Notizen und Aufgaben bleiben.</p>', [{ label: 'Abbrechen', value: null }, { label: 'Trennen', value: 'x', dark: true }]).then(function (r) {
    if (!r) return; S.accounts = S.accounts.filter(function (x) { return x !== a; });
    ['mail', 'events', 'calls', 'chats', 'files'].forEach(function (k) { if (Array.isArray(S[k])) S[k] = S[k].filter(function (x) { return x.acc !== id; }); });
    S.contacts.forEach(function (c) { if (c.src) c.src = c.src.filter(function (s) { return s !== id; }); });
    addLog('Integration ' + (PROV[a.prov] || {}).n, 'Verbindung getrennt: ' + a.label, true); save(); render(); rerenderApps(); toast('Getrennt.', { act: undo });
  });
}
/* Beispieldaten für ein neu verbundenes Konto (in der richtigen App: echte Synchronisation) */
function seedAccount(a) {
  var now = Date.now(), d = function (h) { return now - h * 3600000; };
  if (a.cat === 'mail') { seedMail(); S.mail.push({ id: uid(), acc: a.id, from: 'Willkommen bei ' + PROV[a.prov].n, addr: 'service@' + a.prov + '.example', sub: 'Dein Postfach ist mit ORDO verbunden', body: 'Hallo,\n\nab jetzt siehst du die Mails von ' + a.label + ' zusammen mit allen anderen in ORDO.\n\nBeispielnachricht der Testversion.', at: d(1), read: false, box: 'in' }); }
  if (a.cat === 'kalender') S.events.push({ id: uid(), acc: a.id, t: 'Termin aus ' + PROV[a.prov].n, day: isoDay(addDays(2)), time: '09:30' });
  if (a.cat === 'kontakte') { var c = S.contacts[0]; if (c) { c.src = contactSrc(c).concat([a.id]); } }
  if (a.cat === 'nachrichten' && typeof seedChats === 'function') { seedChats(); S.chats.push({ id: uid(), acc: a.id, with: PROV[a.prov].n + ' Team', msgs: [{ me: false, t: 'Willkommen! Dein Konto ist mit ORDO verbunden.', at: d(1) }], read: false }); }
  if (a.cat === 'dateien' && typeof seedFiles === 'function') { seedFiles(); S.files.push({ id: uid(), acc: a.id, name: 'Erste Schritte.pdf', size: 182000, at: d(5), path: '/', kind: 'pdf', text: 'Beispieldatei aus ' + PROV[a.prov].n + '.' }); }
  if (a.cat === 'telefon' && typeof seedCalls === 'function') { seedCalls(); }
}

/* ---------------- Verbindungen-App ---------------- */
function connApp() {
  ensureAccounts();
  return '<p class="muted">Alle Dienste, die ORDO liest. Jede App zeigt alles zusammen und kennzeichnet, woher es kommt. Ausgeblendete Konten bleiben verbunden, erscheinen aber nicht in den Ansichten.</p>' +
    HUBCATS.map(function (c) {
      return '<section class="conn" data-conncat="' + c[0] + '"><h3>' + c[1] + '<button type="button" class="mini" data-hopen="' + (c[0] === 'kontakte' ? 'kontakte' : c[0]) + '">öffnen</button></h3><ul class="list">' + accounts(c[0]).map(function (a) {
        return '<li class="li conn-it">' + srcBadge(a, true) + '<span class="nm">' + esc(PROV[a.prov].n) + '</span><span class="sub">' + esc(a.label) + ' · seit ' + fmtDay(a.at) + '</span>' +
          '<label class="tgl"><input type="checkbox" data-accon="' + a.id + '"' + (a.on ? ' checked' : '') + '> sichtbar</label>' + (a.prov === 'ordo' || a.prov === 'messe' ? '' : '<button type="button" class="mini" data-accoff="' + a.id + '">Trennen</button>') + '</li>';
      }).join('') + '</ul><button type="button" class="btn btn-ghost btn-s" data-accadd="' + c[0] + '">Konto verbinden</button></section>';
    }).join('') +
    '<p class="fine av-note">Testversion: Verbindungen und Daten sind nachgestellt. Lesen ja, senden nur nach Freigabe in der Schleuse.</p>';
}

/* ---------------- Mail über alle Konten ---------------- */
var seedMail0 = seedMail;
seedMail = function () {
  seedMail0(); ensureAccounts();
  if (S.real || S.mail.some(function (m) { return m.acc; })) return;
  S.mail.forEach(function (m) { m.acc = /privat|winkler/i.test(m.addr + m.from) ? 'm2' : 'm1'; });
  var d = function (n, h) { var x = addDays(-n); x.setHours(h, 40, 0, 0); return x.getTime(); };
  S.mail.push(
    { id: uid(), acc: 'm3', from: 'Website-Formular', addr: 'formular@firma.example', sub: 'Neue Anfrage: Demo für 30 Mitarbeitende', body: 'Name: Sven Kühn\nFirma: Kühn Logistik\nNachricht: Wir suchen eine Lösung für Planung und Kontakte. Bitte melden Sie sich.', at: d(0, 7), read: false, box: 'in' },
    { id: uid(), acc: 'm2', from: 'Lena Hartmann', addr: 'lena@beispiel.example', sub: 'Abendessen am Freitag?', body: 'Hey,\n\nhast du Freitag Zeit? 19 Uhr beim Italiener?\n\nLena', at: d(1, 20), read: false, box: 'in' },
    { id: uid(), acc: 'm1', to: 'Dr. Clara Vogt', addr: 'c.vogt@nordwerk.example', sub: 'Unterlagen Angebot 2027', body: 'Guten Tag Frau Vogt,\n\nanbei wie besprochen die Unterlagen.\n\nViele Grüße', at: d(3, 9), read: true, box: 'sent' }
  );
  save(true);
};
AV.mplat = ''; AV.macc = ''; AV.mq = '';
mailNav = function () { return '<button type="button" class="mini dark" data-mnew="1">Neue Mail</button><button type="button" class="mini" data-accadd="mail">Postfach verbinden</button><span class="av-lbl">' + plural(accounts('mail', true).length, 'Postfach', 'Postfächer') + ' · simuliert</span>'; };
function mailVisible(m) { var a = accById(m.acc || 'm1'); return passes(a, AV.mplat, AV.macc) && (!AV.mq || scoreText(m.from + ' ' + (m.to || '') + ' ' + m.sub + ' ' + m.body, AV.mq) > 20); }
mailApp = function () {
  seedMail();
  var boxes = [['in', 'Posteingang'], ['star', 'Wichtig'], ['sent', 'Gesendet'], ['draft', 'Entwürfe']];
  var vis = S.mail.filter(mailVisible), list = vis.filter(function (m) { return AV.box === 'star' ? m.star : m.box === AV.box; }).sort(function (a, b) { return b.at - a.at; });
  var cur = S.mail.find(function (m) { return m.id === AV.mail; }), ca = cur && accById(cur.acc || 'm1');
  return '<div class="hub-bar"><input type="search" class="hub-q" data-mq="1" placeholder="Alle Postfächer durchsuchen …" value="' + esc(AV.mq) + '" aria-label="Mails durchsuchen">' +
    chipRow('data-mplat', AV.mplat, provOpts('mail')) + chipRow('data-macc', AV.macc, accOpts('mail', AV.mplat)) + '</div>' +
    '<div class="mail3' + (cur ? ' reading' : '') + '"><nav class="m-box">' + boxes.map(function (b) { var n = vis.filter(function (m) { return (b[0] === 'star' ? m.star : m.box === b[0]) && !m.read; }).length; return '<button type="button" data-mbox="' + b[0] + '" class="' + (AV.box === b[0] ? 'is-on' : '') + '">' + b[1] + (n ? '<small>' + n + '</small>' : '') + '</button>'; }).join('') + '</nav>' +
    '<div class="m-list">' + (list.length ? list.map(function (m) { return '<button type="button" class="m-it' + (m.read ? '' : ' unread') + (cur === m ? ' is-on' : '') + '" data-mopen="' + m.id + '">' + srcBadge(m.acc || 'm1') + '<b>' + esc(m.box === 'sent' || m.box === 'draft' ? 'An ' + m.to : m.from) + '</b><span>' + esc(m.sub) + '</span><small>' + new Date(m.at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + '</small></button>'; }).join('') : '<p class="muted">Leer.</p>') + '</div>' +
    '<article class="m-read">' + (cur ? '<button type="button" class="back" data-mback="1">Liste</button><h3>' + esc(cur.sub) + '</h3><p class="fine">' + srcBadge(ca) + ' ' + esc(accName(ca)) + ' · ' + esc(cur.box === 'in' ? cur.from + ' · ' + cur.addr : 'An ' + cur.to) + ' · ' + new Date(cur.at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) + '</p><div class="m-body">' + esc(cur.body).replace(/\n/g, '<br>') + '</div>' +
      '<div class="acts">' + (cur.box === 'in' ? '<button type="button" data-mact="reply">Antworten</button><button type="button" data-mact="fwd">Weiterleiten</button>' : '') + (cur.box === 'draft' ? '<button type="button" data-mact="send">Senden …</button>' : '') + '<button type="button" data-mact="task">Als Aufgabe</button><button type="button" data-mact="note">Aufs Whiteboard</button><button type="button" data-mact="meet">Termin daraus</button>' + (S.contacts.some(function (c) { return c.name === cur.from; }) ? '<button type="button" data-mact="contact">Kontakt</button>' : '') + '<button type="button" data-mact="star">' + (cur.star ? 'Nicht mehr wichtig' : 'Wichtig') + '</button><button type="button" data-mact="del">Löschen</button></div>' : '<p class="muted m-empty">Wähle eine Nachricht.</p>') + '</article></div>' +
    '<p class="fine av-note">Testversion: Beispiel-Mails aus ' + plural(accounts('mail', true).length, 'verbundenem Postfach', 'verbundenen Postfächern') + ', kein echtes Postfach. Gesendet wird nur über die Schleuse, und auch dann nur simuliert.</p>';
};
/* Schreiben: „Von“ wählt eines der verbundenen Postfächer; Antworten gehen standardmäßig vom empfangenden Postfach */
composeMail = function (pre) {
  pre = pre || {}; seedMail();
  var from = pre.acc || (AV.macc && accById(AV.macc) && accById(AV.macc).cat === 'mail' ? AV.macc : (accounts('mail', true)[0] || {}).id);
  var opts = accounts('mail').map(function (a) { return '<option value="' + a.id + '"' + (a.id === from ? ' selected' : '') + '>' + esc(PROV[a.prov].n + ' · ' + a.label) + '</option>'; }).join('');
  dialog(pre.title || 'Neue Mail', '<label class="field">Von<select name="acc">' + opts + '</select></label><label class="field">An<input name="to" value="' + esc(pre.to || '') + '" placeholder="Name oder E-Mail"></label><label class="field">Betreff<input name="sub" value="' + esc(pre.sub || '') + '"></label><label class="field"><textarea name="body" rows="8">' + esc(pre.body || '') + '</textarea></label>', [{ label: 'Abbrechen', value: null }, { label: 'Als Entwurf', value: 'draft' }, { label: 'Senden …', value: 'send', dark: true }]).then(function (r) {
    if (!r) return; var m = { id: uid(), acc: r.f.acc || from, to: r.f.to, sub: r.f.sub || '(ohne Betreff)', body: r.f.body, at: Date.now(), read: true, box: 'draft' };
    S.mail.push(m); save();
    if (r.v === 'send') sendMail(m); else { toast('Entwurf gespeichert.', { act: undo }); rerenderApps(); }
  });
};
sendMail = function (m) {
  var a = accById(m.acc || 'm1');
  openGate({ title: 'E-Mail an ' + (m.to || '?'), what: 'E-Mail „' + m.sub + '“: ' + String(m.body || '').slice(0, 90).replace(/\n/g, ' ') + ' …', dest: 'E-Mail (' + accName(a) + ')', who: m.to || 'Empfänger', notIn: 'Keine Anhänge, keine Notizen, keine anderen Mails. Absender: ' + accName(a) + '.', okMsg: 'Freigegeben und protokolliert. (Testversion: nichts gesendet)', onYes: function () { m.box = 'sent'; m.at = Date.now(); var c = contactByName(m.to || ''); if (c) { c.last = isoDay(); c.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: 'E-Mail: ' + m.sub }); } save(); rerenderApps(); } });
  setTimeout(rerenderApps, 50);
};
connectMail = function (name) { var p = ({ Gmail: 'gmail', Outlook: 'outlook', 'Apple Mail': 'icloudmail' })[name] || 'imap'; connectProv('mail', p); };

/* ---------------- Kalender über alle Kalender ---------------- */
AV.kacc = '';
function evAcc(e) { return e.acc || 'k1'; }
var eventsOn0 = eventsOn;
eventsOn = function (d) {
  var l = eventsOn0(d); if (!S.accounts) return l;
  var calOpen = AV.app === 'kalender' || (typeof SP !== 'undefined' && SP && SP.kind === 'app' && SP.app === 'kalender');
  return l.filter(function (e) { var a = accById(evAcc(e)); if (!a) return true; if (!a.on) return false; return !calOpen || !AV.kacc || a.id === AV.kacc; });
};
var evBtn0 = evBtn;
evBtn = function (e, day) { return evBtn0(e, day).replace('<b>', srcBadge(evAcc(e)) + '<b>'); };
var calNav0 = calNav;
calNav = function () { return calNav0() + '<span class="hub-inl">' + chipRow('data-kacc', AV.kacc, accounts('kalender', true).map(function (a) { return [a.id, a.label, srcBadge(a)]; })).replace(/^<div class="chips hub-f">|<\/div>$/g, '') + '</span>'; };
var eventDialog0 = eventDialog;
eventDialog = function (e, day) {
  ensureAccounts(); eventDialog0(e, day);
  var cur = e && e.acc || AV.kacc || (accounts('kalender', true)[0] || {}).id, f = $('#dlgBody .f2');
  if (f) f.insertAdjacentHTML('afterend', '<label class="field">Kalender<select name="acc" data-evacc="1">' + accounts('kalender').map(function (a) { return '<option value="' + a.id + '"' + (a.id === cur ? ' selected' : '') + '>' + esc(PROV[a.prov].n + ' · ' + a.label) + '</option>'; }).join('') + '</select></label>');
  var n0 = S.events.length, btn = $('#dlgActs');
  if (btn) btn.addEventListener('click', function () {
    var v = ($('[data-evacc]') || {}).value; if (!v) return;
    setTimeout(function () { var x = e && S.events.indexOf(e) >= 0 ? e : !e && S.events.length > n0 ? S.events[S.events.length - 1] : null; if (x) { x.acc = v; save(true); rerenderApps(); render(); } }, 0);
  }, { once: true, capture: true });
};

/* ---------------- Kontakte: Quellen ---------------- */
/* c.src: Liste von Konto-IDs, aus denen der Kontakt stammt; ohne Angabe wird sie aus den vorhandenen Feldern abgeleitet */
function contactSrc(c) {
  ensureAccounts(); if (c.src) return c.src;
  var s = ['c0']; if (c.event) s.push('c5'); if ((c.tags || []).indexOf('Import') >= 0) s.push('vcard');
  if (c.email && /\.example$/.test(c.email) && c.kind !== 'privat') s.push('c2'); if (c.kind === 'privat') s.push('c1'); if (c.phone) s.push('c3'); if (c.link) s.push('c4');
  return s;
}
function srcBadges(c) { return '<span class="srcs">' + contactSrc(c).map(function (id) { return id === 'vcard' ? '<i class="src p6" title="vCard-Import">vC</i>' : accById(id) && accById(id).on ? srcBadge(id) : ''; }).join('') + '</span>'; }
cFilter.src = '';
function contactSrcFilter() { return chipRow('data-csrc', cFilter.src, accounts('kontakte', true).map(function (a) { return [a.id, PROV[a.prov].n, srcBadge(a)]; })); }

/* ---------------- Apps einhängen ---------------- */
var renderApp0 = renderApp;
renderApp = function (name, host) {
  var own = { verbindungen: connApp, telefon: window.phoneApp, nachrichten: window.chatApp, dateien: window.filesApp }[name];
  if (!own) return renderApp0(name, host);
  host = host || appEl; var inSplit = host !== appEl, nav = { telefon: window.phoneNav, nachrichten: window.chatNav, dateien: window.filesNav }[name];
  host.innerHTML = (inSplit ? '' : appHead(name, nav ? nav() : '')) + '<div class="av-b av-' + name + '">' + own() + '</div>';
  host._app = name;
};
GALLERY.splice(GALLERY.length - 1, 0, ['app:telefon', 'Telefon'], ['app:nachrichten', 'Nachrichten'], ['app:dateien', 'Dateien'], ['app:verbindungen', 'Verbindungen']);
[['telefon', ['anrufe', 'anrufen', 'phone'], 'Telefon öffnen'], ['nachrichten', ['chats', 'whatsapp', 'slack', 'messenger'], 'Nachrichten öffnen'], ['dateien', ['files', 'drive', 'cloud'], 'Dateien öffnen'], ['verbindungen', ['konten', 'accounts', 'integrationen'], 'Verbindungen öffnen']].forEach(function (c) {
  if (!COLON.some(function (x) { return x[0] === c[0]; })) COLON.push([c[0], c[1], c[2], function () { openApp(c[0]); }]);
});

function hubClick(e) {
  var t = e.target, b;
  if ((b = t.closest('[data-accadd]'))) { e.stopPropagation(); connectAccount(b.getAttribute('data-accadd')); return; }
  if ((b = t.closest('[data-accoff]'))) { disconnectAccount(b.getAttribute('data-accoff')); return; }
  if ((b = t.closest('[data-hopen]'))) { openApp(b.getAttribute('data-hopen')); return; }
  if ((b = t.closest('[data-mplat]'))) { AV.mplat = b.getAttribute('data-mplat'); AV.macc = ''; AV.mail = null; rerenderApps(); return; }
  if ((b = t.closest('[data-macc]'))) { AV.macc = b.getAttribute('data-macc'); AV.mail = null; rerenderApps(); return; }
  if ((b = t.closest('[data-kacc]'))) { AV.kacc = b.getAttribute('data-kacc'); rerenderApps(); return; }
  if ((b = t.closest('[data-mact="fwd"]'))) { var m = S.mail.find(function (x) { return x.id === AV.mail; }); if (m) composeMail({ title: 'Weiterleiten', acc: m.acc, sub: 'Fwd: ' + m.sub, body: '\n\n\n— Weitergeleitet, von ' + m.from + ':\n' + m.body }); return; }
  if ((b = t.closest('[data-mact="del"]'))) { var m2 = S.mail.find(function (x) { return x.id === AV.mail; }); if (m2) { S.mail.splice(S.mail.indexOf(m2), 1); AV.mail = null; save(); rerenderApps(); render(); toast('Mail gelöscht (nur in ORDO).', { act: undo }); } return; }
  if ((b = t.closest('[data-mact="reply"]'))) { var m3 = S.mail.find(function (x) { return x.id === AV.mail; }); if (m3) { e.stopPropagation(); composeMail({ title: 'Antwort', acc: m3.acc, to: m3.from, sub: 'Re: ' + m3.sub.replace(/^Re:\s*/, ''), body: '\n\n\n— ' + m3.from + ' schrieb:\n' + m3.body.split('\n').map(function (l) { return '> ' + l; }).join('\n') }); } return; }
}
function hubChange(e) {
  var t = e.target;
  if (t.matches('[data-accon]')) { var a = accById(t.getAttribute('data-accon')); if (a) { a.on = t.checked; save(); render(); rerenderApps(); refreshPanel('contacts'); } }
}
function hubInput(e) { var t = e.target; if (t.matches('[data-mq]')) { AV.mq = t.value; clearTimeout(hubInput.tm); hubInput.tm = setTimeout(function () { rerenderApps(); var q = document.querySelector('[data-mq]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); } }
[appEl, pane2].forEach(function (h) { h.addEventListener('click', hubClick, true); h.addEventListener('change', hubChange); h.addEventListener('input', hubInput); });
$('#panel').addEventListener('click', function (e) { var b = e.target.closest('[data-csrc]'); if (!b) return; cFilter.src = b.getAttribute('data-csrc'); renderPanel(); });
