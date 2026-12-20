/* ORDO Testversion · Zusammengeführte Apps, Teil 2: Telefon, Nachrichten, Dateien.
   Alle Leitungen, Messenger und Cloud-Speicher erscheinen gemeinsam, jeder Eintrag mit Herkunfts-Kennzeichen (srcBadge aus hub.js).
   Anrufen, Senden und Teilen gehen nach außen und laufen deshalb immer über die Schleuse; in der Testversion nur simuliert. */
'use strict';

function hAgo(h) { return Date.now() - h * 3600000; }
function whenTxt(t) { var d = new Date(t), today = isoDay(); return isoDay(d) === today ? d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }); }
function cName(n) { var c = n && S.contacts.find(function (x) { return x.name === n; }); return c ? c.name : n; }

/* ---------------- Telefon ---------------- */
/* Anruf: { id, acc (Leitung), who, num, dir: 'in'|'out'|'missed', at, dur (Sekunden) } */
function seedCalls() {
  ensureAccounts(); if (S.calls) return;
  S.calls = [
    { id: uid(), acc: 't1', who: 'Max Brandt', num: '+49 40 555 0202', dir: 'missed', at: hAgo(2), dur: 0 },
    { id: uid(), acc: 't3', who: 'Dr. Clara Vogt', num: 'Teams', dir: 'in', at: hAgo(5), dur: 1260 },
    { id: uid(), acc: 't2', who: 'Steuerkanzlei Wolf', num: '+49 40 555 0909', dir: 'out', at: hAgo(26), dur: 340 },
    { id: uid(), acc: 't1', who: 'Lena Hartmann', num: '+49 170 555 0303', dir: 'in', at: hAgo(30), dur: 95 },
    { id: uid(), acc: 't2', who: '', num: '+49 89 555 0123', dir: 'missed', at: hAgo(50), dur: 0 }
  ];
  save(true);
}
AV.tacc = ''; AV.ttab = 'log'; AV.tnum = '';
window.phoneNav = function () { return '<button type="button" class="mini dark" data-tdial="1">Anrufen …</button><button type="button" class="mini" data-accadd="telefon">Leitung verbinden</button><span class="av-lbl">' + plural(accounts('telefon', true).length, 'Leitung', 'Leitungen') + ' · simuliert</span>'; };
window.phoneApp = function () {
  seedCalls();
  var tabs = [['log', 'Anrufliste'], ['missed', 'Verpasst'], ['fav', 'Favoriten'], ['pad', 'Tastenfeld']];
  var list = S.calls.filter(function (c) { return passes(accById(c.acc), '', AV.tacc) && (AV.ttab !== 'missed' || c.dir === 'missed'); }).sort(function (a, b) { return b.at - a.at; });
  var body;
  if (AV.ttab === 'pad') body = '<div class="pad"><input class="pad-n" data-tnum="1" value="' + esc(AV.tnum) + '" placeholder="Nummer" aria-label="Nummer">' + '<div class="pad-g">' + '123456789*0#'.split('').map(function (k) { return '<button type="button" data-tkey="' + k + '">' + k + '</button>'; }).join('') + '</div><button type="button" class="btn btn-dark" data-tcall="pad">Anrufen …</button></div>';
  else if (AV.ttab === 'fav') { var fav = S.contacts.filter(function (c) { return c.vip || c.phone; }).slice(0, 12); body = '<ul class="list">' + (fav.length ? fav.map(function (c) { return '<li class="li"><span class="nm">' + esc(c.name) + srcBadges(c) + '</span><span class="sub">' + esc(c.phone || 'keine Nummer') + '</span><button type="button" class="mini" data-tcall="c:' + c.id + '">Anrufen …</button></li>'; }).join('') : '<li class="empty">Keine Favoriten.</li>') + '</ul>'; }
  else body = '<ul class="list calls">' + (list.length ? list.map(function (c) { return '<li class="li call-it ' + c.dir + '">' + srcBadge(c.acc) + '<span class="nm">' + esc(c.who || c.num) + '</span><span class="sub">' + ({ in: 'Eingehend', out: 'Ausgehend', missed: 'Verpasst' })[c.dir] + (c.dur ? ' · ' + Math.round(c.dur / 60) + ' Min.' : '') + ' · ' + esc(accName(accById(c.acc))) + ' · ' + whenTxt(c.at) + '</span><button type="button" class="mini" data-tcall="l:' + c.id + '">Zurückrufen …</button>' + (c.who && !S.contacts.some(function (x) { return x.name === c.who; }) || !c.who ? '<button type="button" class="mini" data-tsave="' + c.id + '">Als Kontakt</button>' : '') + '</li>'; }).join('') : '<li class="empty">Keine Anrufe.</li>') + '</ul>';
  return '<div class="hub-bar">' + chipRow('data-tacc', AV.tacc, accOpts('telefon')) + '<div class="seg">' + tabs.map(function (x) { return '<button type="button" data-ttab="' + x[0] + '" class="' + (AV.ttab === x[0] ? 'is-on' : '') + '">' + x[1] + (x[0] === 'missed' ? ' <small>' + S.calls.filter(function (c) { return c.dir === 'missed'; }).length + '</small>' : '') + '</button>'; }).join('') + '</div></div>' + body +
    '<p class="fine av-note">Testversion: Anrufliste mit Beispieldaten. Ein Anruf geht nach außen und braucht deine Freigabe; gewählt wird nur simuliert.</p>';
};
/* Anrufen: Leitung wählen (Handy, Festnetz, Teams …), dann Schleuse, dann Eintrag in der Anrufliste */
function placeCall(who, num) {
  ensureAccounts(); var lines = accounts('telefon', true);
  if (!lines.length) { toast('Keine Leitung verbunden. In Verbindungen eine Leitung hinzufügen.'); return; }
  var go = function (a) {
    openGate({ title: 'Anruf: ' + (who || num), what: 'Anruf an ' + (who ? who + ' (' + (num || 'Nummer aus Kontakt') + ')' : num) + ' über ' + accName(a), dest: 'Telefon (' + accName(a) + ')', who: who || num, notIn: 'Keine Notizen, keine Kontaktdaten außer der Nummer.', okMsg: 'Anruf freigegeben. (Testversion: nicht gewählt)',
      onYes: function () { seedCalls(); S.calls.push({ id: uid(), acc: a.id, who: who || '', num: num || '', dir: 'out', at: Date.now(), dur: 0 }); var c = who && S.contacts.find(function (x) { return x.name === who; }); if (c) { c.last = isoDay(); c.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: 'Anruf über ' + PROV[a.prov].n }); } save(); rerenderApps(); } });
  };
  if (lines.length === 1) go(lines[0]); else askChoice('Über welche Leitung?', who || num, lines.map(function (a) { return { label: PROV[a.prov].n + ' · ' + a.label, run: function () { go(a); } }; }));
}

/* ---------------- Nachrichten ---------------- */
/* Unterhaltung: { id, acc (Plattform-Konto), with, msgs: [{ me, t, at }], read } */
function seedChats() {
  ensureAccounts(); if (S.chats) return;
  S.chats = [
    { id: uid(), acc: 'n1', with: 'Lena Hartmann', read: false, msgs: [{ me: false, t: 'Steht Freitag noch?', at: hAgo(1) }] },
    { id: uid(), acc: 'n2', with: '#vertrieb', read: false, msgs: [{ me: false, t: 'Jonas: Angebot Nordwerk ist raus, Rückmeldung bis Mittwoch.', at: hAgo(3) }, { me: false, t: 'Mara: Super, danke!', at: hAgo(2.5) }] },
    { id: uid(), acc: 'n3', with: 'Dr. Clara Vogt', read: true, msgs: [{ me: false, t: 'Danke für den Call heute.', at: hAgo(6) }, { me: true, t: 'Gern, Unterlagen kommen per Mail.', at: hAgo(5.8) }] },
    { id: uid(), acc: 'n4', with: 'Max Brandt', read: true, msgs: [{ me: false, t: 'Rufe später zurück.', at: hAgo(20) }] },
    { id: uid(), acc: 'n5', with: 'Sven Kühn', read: false, msgs: [{ me: false, t: 'Hallo, wir haben Interesse an einer Demo für unser Team.', at: hAgo(28) }] }
  ];
  save(true);
}
AV.nplat = ''; AV.nacc = ''; AV.chat = null; AV.nq = '';
function chatLast(c) { return c.msgs[c.msgs.length - 1] || { t: '', at: 0 }; }
window.chatNav = function () { return '<button type="button" class="mini dark" data-nnew="1">Neue Nachricht</button><button type="button" class="mini" data-accadd="nachrichten">Dienst verbinden</button><span class="av-lbl">' + plural(accounts('nachrichten', true).length, 'Dienst', 'Dienste') + ' · simuliert</span>'; };
window.chatApp = function () {
  seedChats();
  var list = S.chats.filter(function (c) { return passes(accById(c.acc), AV.nplat, AV.nacc) && (!AV.nq || scoreText(c.with + ' ' + c.msgs.map(function (m) { return m.t; }).join(' '), AV.nq) > 20); }).sort(function (a, b) { return chatLast(b).at - chatLast(a).at; });
  var cur = S.chats.find(function (c) { return c.id === AV.chat; });
  return '<div class="hub-bar"><input type="search" class="hub-q" data-nq="1" placeholder="Alle Nachrichten durchsuchen …" value="' + esc(AV.nq) + '" aria-label="Nachrichten durchsuchen">' + chipRow('data-nplat', AV.nplat, provOpts('nachrichten')) + '</div>' +
    '<div class="chat2' + (cur ? ' reading' : '') + '"><div class="m-list">' + (list.length ? list.map(function (c) { return '<button type="button" class="m-it' + (c.read ? '' : ' unread') + (cur === c ? ' is-on' : '') + '" data-nopen="' + c.id + '">' + srcBadge(c.acc) + '<b>' + esc(c.with) + '</b><span>' + esc(chatLast(c).t) + '</span><small>' + whenTxt(chatLast(c).at) + '</small></button>'; }).join('') : '<p class="muted">Keine Unterhaltungen.</p>') + '</div>' +
    '<article class="m-read">' + (cur ? '<button type="button" class="back" data-nback="1">Liste</button><h3>' + esc(cur.with) + '</h3><p class="fine">' + srcBadge(cur.acc) + ' ' + esc(accName(accById(cur.acc))) + '</p><div class="thread">' + cur.msgs.map(function (m) { return '<p class="msg' + (m.me ? ' me' : '') + '">' + esc(m.t) + '<small>' + whenTxt(m.at) + '</small></p>'; }).join('') + '</div>' +
      '<form class="reply" data-nsend="' + cur.id + '"><input name="t" placeholder="Antwort über ' + esc(PROV[(accById(cur.acc) || {}).prov || 'ordo'].n) + ' …" aria-label="Antwort"><button type="submit" class="mini dark">Senden …</button></form><div class="acts"><button type="button" data-nact="task">Als Aufgabe</button><button type="button" data-nact="note">Aufs Whiteboard</button>' + (S.contacts.some(function (x) { return x.name === cur.with; }) ? '<button type="button" data-nact="contact">Kontakt</button>' : '') + '</div>' : '<p class="muted m-empty">Wähle eine Unterhaltung.</p>') + '</article></div>' +
    '<p class="fine av-note">Testversion: Beispiel-Unterhaltungen. Jede Antwort geht erst nach Freigabe in der Schleuse raus, und auch dann nur simuliert.</p>';
};
function sendChat(c, text) {
  var a = accById(c.acc);
  openGate({ title: PROV[a.prov].n + ' an ' + c.with, what: 'Nachricht: ' + text.slice(0, 120), dest: PROV[a.prov].n + ' (' + a.label + ')', who: c.with, notIn: 'Nur dieser Text. Keine Anhänge, keine anderen Nachrichten.', okMsg: 'Freigegeben und protokolliert. (Testversion: nichts gesendet)',
    onYes: function () { c.msgs.push({ me: true, t: text, at: Date.now() }); c.read = true; var k = S.contacts.find(function (x) { return x.name === c.with; }); if (k) k.last = isoDay(); save(); rerenderApps(); } });
}
function newChat() {
  ensureAccounts(); var svc = accounts('nachrichten', true);
  if (!svc.length) { toast('Kein Dienst verbunden.'); return; }
  dialog('Neue Nachricht', '<label class="field">Über<select name="acc">' + svc.map(function (a) { return '<option value="' + a.id + '">' + esc(PROV[a.prov].n + ' · ' + a.label) + '</option>'; }).join('') + '</select></label><label class="field">An<input name="with" list="hubPeople" placeholder="Name"></label><datalist id="hubPeople">' + S.contacts.map(function (c) { return '<option value="' + esc(c.name) + '">'; }).join('') + '</datalist><label class="field"><textarea name="t" rows="4"></textarea></label>', [{ label: 'Abbrechen', value: null }, { label: 'Senden …', value: 'ok', dark: true }]).then(function (r) {
    if (!r || !r.f.with.trim() || !r.f.t.trim()) return; seedChats();
    var c = S.chats.find(function (x) { return x.acc === r.f.acc && x.with === r.f.with.trim(); }) || { id: uid(), acc: r.f.acc, with: r.f.with.trim(), msgs: [], read: true };
    if (S.chats.indexOf(c) < 0) S.chats.push(c); AV.chat = c.id; save(true); sendChat(c, r.f.t.trim());
  });
}

/* ---------------- Dateien ---------------- */
/* Datei: { id, acc (Speicher), name, kind, size, at, path, text (Vorschau) }; Firmenarchiv-Dateien kommen live dazu */
function seedFiles() {
  ensureAccounts(); if (S.files) return;
  S.files = [
    { id: uid(), acc: 'd1', name: 'Angebot Nordwerk 2027.docx', kind: 'doc', size: 84000, at: hAgo(4), path: '/Vertrieb', text: 'Angebot für Nordwerk, Laufzeit 2027, 12 Arbeitsplätze.' },
    { id: uid(), acc: 'd1', name: 'Umsatz 2026.xlsx', kind: 'sheet', size: 52000, at: hAgo(30), path: '/Finanzen', text: 'Umsatz nach Monaten, Januar bis Dezember 2026.' },
    { id: uid(), acc: 'd2', name: 'Reiseplan Brüssel.pdf', kind: 'pdf', size: 230000, at: hAgo(80), path: '/Messe', text: 'Flug, Hotel und Standplan für die Messe Brüssel.' },
    { id: uid(), acc: 'd3', name: 'Logo final.png', kind: 'img', size: 410000, at: hAgo(120), path: '/Marke', text: 'Logo-Datei der Agentur.' },
    { id: uid(), acc: 'd2', name: 'Messe-Fotos.zip', kind: 'zip', size: 18400000, at: hAgo(150), path: '/Messe', text: '48 Fotos vom Stand.' }
  ];
  save(true);
}
AV.fplat = ''; AV.fq = ''; AV.file = null;
function allFiles() {
  seedFiles(); var out = S.files.slice();
  (S.archive && S.archive.folders || []).forEach(function (f) { (f.files || []).forEach(function (x) { out.push({ id: 'ar:' + f.id + ':' + (x.n || x.name), acc: 'd0', name: x.n || x.name || String(x), kind: 'doc', size: x.size || 0, at: x.at || Date.now(), path: '/' + f.name, text: 'Datei im Firmenarchiv, Ordner ' + f.name + '.', archive: true }); }); });
  return out;
}
function fmtSize(b) { return !b ? '' : b > 1e6 ? (b / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1000)) + ' KB'; }
window.filesNav = function () { return '<button type="button" class="mini" data-accadd="dateien">Speicher verbinden</button><span class="av-lbl">' + plural(accounts('dateien', true).length, 'Speicher', 'Speicher') + ' · simuliert</span>'; };
window.filesApp = function () {
  var list = allFiles().filter(function (f) { return passes(accById(f.acc), AV.fplat, '') && (!AV.fq || scoreText(f.name + ' ' + f.path + ' ' + f.text, AV.fq) > 20); }).sort(function (a, b) { return b.at - a.at; });
  var cur = allFiles().find(function (f) { return f.id === AV.file; });
  return '<div class="hub-bar"><input type="search" class="hub-q" data-fq="1" placeholder="Alle Speicher durchsuchen …" value="' + esc(AV.fq) + '" aria-label="Dateien durchsuchen">' + chipRow('data-fplat', AV.fplat, provOpts('dateien')) + '</div>' +
    '<div class="files2"><ul class="list">' + (list.length ? list.map(function (f) { return '<li class="li file-it' + (cur && cur.id === f.id ? ' is-on' : '') + '" data-fopen="' + esc(f.id) + '" tabindex="0">' + srcBadge(f.acc) + '<span class="nm">' + esc(f.name) + '</span><span class="sub">' + esc(f.path) + ' · ' + esc(accName(accById(f.acc))) + (f.size ? ' · ' + fmtSize(f.size) : '') + ' · ' + whenTxt(f.at) + '</span></li>'; }).join('') : '<li class="empty">Keine Dateien.</li>') + '</ul>' +
    (cur ? '<article class="m-read"><h3>' + esc(cur.name) + '</h3><p class="fine">' + srcBadge(cur.acc) + ' ' + esc(accName(accById(cur.acc)) + ' · ' + cur.path) + '</p><p>' + esc(cur.text) + '</p><div class="acts"><button type="button" data-fact="board">Aufs Whiteboard</button>' + (cur.archive ? '' : '<button type="button" data-fact="archive">Ins Firmenarchiv</button>') + '<button type="button" data-fact="share">Teilen …</button></div></article>' : '') + '</div>' +
    '<p class="fine av-note">Testversion: Beispieldateien, keine echten Speicher. Teilen geht nur über die Schleuse.</p>';
};
function fileAct(a, f) {
  if (a === 'board') { var it = placeNew({ id: uid(), type: 'file', name: f.name, size: f.size, created: Date.now() }, null, true); lastRef = { kind: 'item', id: it.id, label: f.name }; toast('„' + f.name + '“ liegt auf dem Whiteboard (Verknüpfung, Original bleibt in ' + PROV[accById(f.acc).prov].n + ').', { act: undo }); }
  if (a === 'archive') { var folders = S.archive.folders; if (!folders.length) { toast('Im Firmenarchiv gibt es noch keinen Ordner.'); return; } askChoice('In welchen Ordner?', f.name, folders.slice(0, 6).map(function (fo) { return { label: fo.name, run: function () { fo.files = fo.files || []; fo.files.push({ n: f.name, v: 1, keep: String(new Date().getFullYear() + 10) }); save(); rerenderApps(); toast('Kopie liegt im Firmenarchiv unter ' + fo.name + '.', { act: undo }); } }; })); }
  if (a === 'share') askText('Mit wem teilen?', '', 'Name oder E-Mail').then(function (who) { if (!who) return; openGate({ title: 'Datei teilen', what: 'Datei „' + f.name + '“ (' + fmtSize(f.size) + ')', dest: 'Freigabe-Link (' + accName(accById(f.acc)) + ')', who: who, until: fmtDay(isoDay(addDays(14))), notIn: 'Nur diese Datei, keine anderen aus ' + f.path + '.', okMsg: 'Freigegeben und protokolliert. (Testversion: kein Link erzeugt)' }); });
}

/* ---------------- Klicks ---------------- */
function hub2Click(e) {
  var t = e.target, b;
  if ((b = t.closest('[data-ttab]'))) { AV.ttab = b.getAttribute('data-ttab'); rerenderApps(); return; }
  if ((b = t.closest('[data-tacc]'))) { AV.tacc = b.getAttribute('data-tacc'); rerenderApps(); return; }
  if ((b = t.closest('[data-tkey]'))) { AV.tnum += b.getAttribute('data-tkey'); var n = $('[data-tnum]'); if (n) n.value = AV.tnum; return; }
  if ((b = t.closest('[data-tdial]'))) { askText('Wen anrufen?', '', 'Name oder Nummer').then(function (q) { if (!q) return; var c = contactByName(q); if (c && /[a-z]/i.test(q)) placeCall(c.name, c.phone); else placeCall('', q); }); return; }
  if ((b = t.closest('[data-tcall]'))) {
    var v = b.getAttribute('data-tcall');
    if (v === 'pad') { var num = (($('[data-tnum]') || {}).value || AV.tnum).trim(); if (!num) { toast('Bitte eine Nummer eingeben.'); return; } placeCall('', num); }
    else if (v.indexOf('c:') === 0) { var c2 = S.contacts.find(function (x) { return x.id === v.slice(2); }); if (c2) placeCall(c2.name, c2.phone); }
    else { var l = S.calls.find(function (x) { return x.id === v.slice(2); }); if (l) placeCall(l.who, l.num); }
    return;
  }
  if ((b = t.closest('[data-tsave]'))) { var cl = S.calls.find(function (x) { return x.id === b.getAttribute('data-tsave'); }); if (cl) askText('Name des Kontakts', cl.who, 'Name').then(function (nm) { if (!nm) return; S.contacts.push({ id: uid(), name: nm.trim(), firm: '', role: '', branch: '', kind: 'geschäftlich', event: '', date: isoDay(), where: 'Anruf (' + PROV[accById(cl.acc).prov].n + ')', email: '', phone: cl.num, link: '', tags: [], keep: 0, last: isoDay(), notes: [], src: ['c0', cl.acc === 't1' ? 'c3' : 'c2'] }); cl.who = nm.trim(); save(); rerenderApps(); toast('Kontakt angelegt.', { act: undo }); }); return; }
  if ((b = t.closest('[data-nplat]'))) { AV.nplat = b.getAttribute('data-nplat'); AV.chat = null; rerenderApps(); return; }
  if ((b = t.closest('[data-nopen]'))) { AV.chat = b.getAttribute('data-nopen'); var ch = S.chats.find(function (x) { return x.id === AV.chat; }); if (ch && !ch.read) { ch.read = true; save(true); } rerenderApps(); return; }
  if ((b = t.closest('[data-nback]'))) { AV.chat = null; rerenderApps(); return; }
  if ((b = t.closest('[data-nnew]'))) { newChat(); return; }
  if ((b = t.closest('[data-nact]'))) { var c3 = S.chats.find(function (x) { return x.id === AV.chat; }); if (!c3) return; var a3 = b.getAttribute('data-nact'), lt = chatLast(c3).t;
    if (a3 === 'task') ai('aufgabe ' + c3.with + ': ' + lt.slice(0, 60));
    if (a3 === 'note') { var nn = placeNew({ id: uid(), type: 'sticky', color: 'paper', text: c3.with + ' (' + PROV[accById(c3.acc).prov].n + ')\n\n' + lt, created: Date.now() }, null, true); lastRef = { kind: 'item', id: nn.id, label: c3.with }; toast('Liegt auf dem Whiteboard.', { act: undo }); }
    if (a3 === 'contact') { var k = S.contacts.find(function (x) { return x.name === c3.with; }); if (k) openPanel('contacts', k.id); }
    return; }
  if ((b = t.closest('[data-fplat]'))) { AV.fplat = b.getAttribute('data-fplat'); AV.file = null; rerenderApps(); return; }
  if ((b = t.closest('[data-fopen]'))) { AV.file = b.getAttribute('data-fopen'); rerenderApps(); return; }
  if ((b = t.closest('[data-fact]'))) { var f = allFiles().find(function (x) { return x.id === AV.file; }); if (f) fileAct(b.getAttribute('data-fact'), f); return; }
}
function hub2Submit(e) { var f = e.target.closest('[data-nsend]'); if (!f) return; e.preventDefault(); var c = S.chats.find(function (x) { return x.id === f.getAttribute('data-nsend'); }), v = f.querySelector('input').value.trim(); if (c && v) sendChat(c, v); }
function hub2Input(e) {
  var t = e.target, k = t.matches('[data-nq]') ? 'nq' : t.matches('[data-fq]') ? 'fq' : t.matches('[data-tnum]') ? 'tnum' : null; if (!k) return;
  AV[k] = t.value; if (k === 'tnum') return; var sel = k === 'nq' ? '[data-nq]' : '[data-fq]';
  clearTimeout(hub2Input.tm); hub2Input.tm = setTimeout(function () { rerenderApps(); var q = document.querySelector(sel); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250);
}
[appEl, pane2].forEach(function (h) { h.addEventListener('click', hub2Click); h.addEventListener('submit', hub2Submit); h.addEventListener('input', hub2Input); });
