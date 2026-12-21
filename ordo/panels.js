/* ORDO Testversion · Seitenleiste, Meldungen, Archiv, Integrationen, Vorlagen */
'use strict';

var panelKind = null, panelArg = null, panelMode = null, cardLevel = 1;
var cFilter = { kind: '', event: '', branch: '', firm: '', tag: '', since: '', q: '' };
var meBtn = $('#meBtn'), meMenu = $('#meMenu');
meBtn.addEventListener('click', function () { meMenu.hidden = !meMenu.hidden; meBtn.setAttribute('aria-expanded', String(!meMenu.hidden)); });
document.addEventListener('pointerdown', function (e) { if (!meMenu.hidden && !e.target.closest('.me-wrap')) { meMenu.hidden = true; meBtn.setAttribute('aria-expanded', 'false'); } });
meMenu.addEventListener('click', function (e) {
  var b = e.target.closest('button'); if (!b) return;
  meMenu.hidden = true; meBtn.setAttribute('aria-expanded', 'false');
  if (b.dataset.panel) openPanel(b.dataset.panel);
  if (b.dataset.act === 'call') openCall();
  if (b.dataset.act === 'messe') openMesse();
});
$('#panelClose').addEventListener('click', closePanel);
function openPanel(kind, arg, mode) {
  panelKind = kind; panelArg = arg || null; panelMode = mode || null;
  $('#panel').hidden = false; renderPanel();
  $('#panelBody').scrollTop = 0;
}
function closePanel() { $('#panel').hidden = true; panelKind = null; }
function refreshPanel(kind) { if (!$('#panel').hidden && (!kind || panelKind === kind)) renderPanel(); }
function stagger(root) { $$('.li, .msg, .kv, .sec, .chips, .field, .lv', root).slice(0, 40).forEach(function (el, i) { el.style.setProperty('--d', (i * 18) + 'ms'); el.classList.add('in'); }); }

function renderPanel() {
  var body = $('#panelBody'), title = $('#panelTitle'), h = '';
  var titles = { contacts: 'Kontakte', card: 'Meine Karte', inbox: 'Meldungen', security: 'Sicherheit', settings: 'Einstellungen', archive: 'Firmenarchiv', integrations: 'Integrationen', templates: 'Vorlagen', help: 'Was ORDO kann' };
  title.textContent = titles[panelKind] || '';
  if (panelKind === 'contacts') h = panelMode === 'new' ? contactForm(panelArg || {}) : panelArg ? contactDetail(S.contacts.find(function (c) { return c.id === panelArg; })) : contactsList();
  else if (panelKind === 'card') h = cardPanel();
  else if (panelKind === 'inbox') h = inboxPanel();
  else if (panelKind === 'security') h = securityPanel();
  else if (panelKind === 'settings') h = settingsPanel();
  else if (panelKind === 'archive') h = archivePanel();
  else if (panelKind === 'integrations') h = integrationsPanel();
  else if (panelKind === 'templates') h = templatesPanel();
  else if (panelKind === 'help') h = helpPanel();
  body.innerHTML = h; stagger(body);
  if (panelKind === 'card') drawQR($('#qrBox'), cardVCard(cardLevel));
}

/* ---------------- Kontakte ---------------- */
function contactsList() {
  var events = uniq(S.contacts.map(function (c) { return c.event; })), branches = uniq(S.contacts.map(function (c) { return c.branch; })), firms = uniq(S.contacts.map(function (c) { return c.firm; })), tags = uniq([].concat.apply([], S.contacts.map(function (c) { return c.tags || []; })));
  var f = Object.assign({}, cFilter), list = contactList(f).filter(function (c) { return !cFilter.src || typeof contactSrc !== 'function' || contactSrc(c).indexOf(cFilter.src) >= 0; }).filter(function (c) { return !cFilter.q || scoreText(c.name + ' ' + c.firm + ' ' + c.event + ' ' + c.branch + ' ' + (c.tags || []).join(' ') + ' ' + c.notes.map(function (n) { return n.t; }).join(' '), cFilter.q) > 20; });
  var active = ['kind', 'event', 'branch', 'firm', 'tag', 'since'].filter(function (k) { return cFilter[k]; }).length;
  function sel(name, label, opts) { return '<label class="fsel"><span>' + label + '</span><select data-cf="' + name + '"><option value="">alle</option>' + opts.map(function (o) { var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (cFilter[name] === v ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select></label>'; }
  return '<div class="field"><input id="cq" type="search" placeholder="Suchen in Namen, Firmen, Notizen …" value="' + esc(cFilter.q) + '" aria-label="Kontakte durchsuchen"></div>' +
    '<div class="chips">' + [['', 'Alle'], ['geschäftlich', 'Geschäftlich'], ['privat', 'Privat']].map(function (k) { return '<button type="button" class="chip' + (cFilter.kind === k[0] ? ' is-on' : '') + '" data-ckind="' + k[0] + '">' + k[1] + '</button>'; }).join('') +
    '<button type="button" class="chip chip-more' + (active > (cFilter.kind ? 1 : 0) ? ' is-on' : '') + '" data-cmore="1">Filter' + (active ? ' · ' + active : '') + '</button></div>' +
    (typeof contactSrcFilter === 'function' ? contactSrcFilter() : '') + '<div class="filters" id="cFilters"' + (panelMode === 'filters' ? '' : ' hidden') + '>' + sel('event', 'Ereignis', events) + sel('branch', 'Branche', branches) + sel('firm', 'Firma', firms) + sel('tag', 'Schlagwort', tags) +
    sel('since', 'Hinzugefügt', [[isoDay(addDays(-7)), 'letzte Woche'], [isoDay(addDays(-31)), 'letzter Monat'], [isoDay(addDays(-365)), 'letztes Jahr']]) +
    '<div class="btn-row"><button type="button" class="btn btn-ghost btn-s" data-csave="1">Als Widget aufs Whiteboard</button><button type="button" class="btn btn-ghost btn-s" data-creset="1">Zurücksetzen</button></div></div>' +
    '<ul class="list big">' + (list.length ? list.map(function (c) { var due = c.keep && daysSince(c.last || c.date) > c.keep; return '<li class="li" data-copen="' + c.id + '" tabindex="0"><span class="nm">' + esc(c.name) + (c.vip ? ' <i class="vip" title="Wichtig"></i>' : '') + (typeof srcBadges === 'function' ? srcBadges(c) : '') + '</span><span class="sub">' + esc([c.firm, c.event].filter(Boolean).join(' · ') || c.kind) + (due ? ' · <b>melden</b>' : '') + '</span></li>'; }).join('') : '<li class="empty">Keine Treffer.</li>') + '</ul>' +
    '<div class="btn-row"><button type="button" class="btn btn-dark" data-cnew="1">Kontakt hinzufügen</button><button type="button" class="btn btn-ghost" data-cscan="1">Visitenkarte scannen</button></div>' +
    '<p class="fine">' + list.length + ' von ' + S.contacts.length + '. Synchron mit Handy und E-Mail ist in der Testversion simuliert.</p>';
}
function encounters(c) {
  var out = c.notes.map(function (n) { return { d: n.d, t: n.t }; });
  S.events.filter(function (e) { return e.who === c.name; }).forEach(function (e) { out.push({ d: fmtDay(e.day) + ' ' + e.time, t: 'Termin: ' + e.t }); });
  S.items.forEach(function (it) { if (it.type === 'frame' && /^Call /.test(it.title) && (it.people || []).indexOf(c.name) >= 0) out.push({ d: it.title.replace(/^Call /, ''), t: 'Call · ' + (it.summary || 'ohne Zusammenfassung').slice(0, 90), go: it.id }); });
  return out;
}
function contactDetail(c) {
  if (!c) return '<p class="muted">Kontakt nicht gefunden.</p>';
  var rel = S.items.filter(function (it) { return relations(it).some(function (r) { return r.kind === 'contact' && r.ref === c.id; }); });
  var enc = encounters(c), due = c.keep && daysSince(c.last || c.date) > c.keep;
  return '<button type="button" class="back" data-cback="1">Alle Kontakte</button>' +
    '<div class="hero"><h3>' + esc(c.name) + '</h3><p>' + esc([c.role, c.firm].filter(Boolean).join(' · ') || c.kind) + '</p>' + (typeof srcBadges === 'function' ? '<p class="fine">Aus ' + srcBadges(c) + ' ' + esc(contactSrc(c).map(function (id) { return id === 'vcard' ? 'vCard-Import' : accName(accById(id)); }).join(', ')) + '</p>' : '') + '</div>' +
    '<div class="acts"><button type="button" data-cact="note">Notiz</button><button type="button" data-cact="call">Call</button><button type="button" data-cact="mail">E-Mail</button><button type="button" data-cact="meet">Termin</button><button type="button" data-cact="draft">Entwurf</button><button type="button" data-cact="prep">Vorbereiten</button><button type="button" data-cact="vip">' + (c.vip ? 'Nicht mehr wichtig' : 'Wichtig') + '</button><button type="button" data-cact="vcf">vCard</button></div>' +
    (due ? '<p class="nudge">Seit ' + daysSince(c.last || c.date) + ' Tagen kein Kontakt. Du wolltest dich alle ' + c.keep + ' Tage melden.</p>' : '') +
    '<div class="sec"><h4>Herkunft</h4><div class="kv"><span>Hinzugefügt</span><span>' + fmtDay(c.date) + '</span></div><div class="kv"><span>Ort</span><span>' + esc(c.where || '–') + '</span></div><div class="kv"><span>Ereignis</span><span>' + esc(c.event || '–') + '</span></div></div>' +
    '<div class="sec"><h4>Daten</h4>' + [['E-Mail', c.email], ['Telefon', c.phone], ['LinkedIn', c.link], ['Branche', c.branch], ['Art', c.kind]].map(function (x) { return '<div class="kv"><span>' + x[0] + '</span><span>' + esc(x[1] || '–') + '</span></div>'; }).join('') +
    '<div class="kv"><span>Geburtstag</span><span><input class="inline" data-cbday="1" value="' + (c.bday ? c.bday.split('-')[1] + '.' + c.bday.split('-')[0] + '.' : '') + '" placeholder="TT.MM."></span></div>' +
    '<div class="kv"><span>Schlagworte</span><span><input class="inline" data-ctags="1" value="' + esc((c.tags || []).join(', ')) + '" placeholder="z. B. Kunde"></span></div>' +
    '<div class="kv"><span>Melden alle</span><span><select class="inline" data-ckeep="1">' + [[0, 'nie'], [14, '14 Tage'], [30, '30 Tage'], [60, '60 Tage'], [90, '90 Tage']].map(function (o) { return '<option value="' + o[0] + '"' + (+c.keep === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></span></div></div>' +
    '<div class="sec"><h4>Begegnungen</h4>' + (enc.length ? enc.map(function (n) { return '<div class="note"' + (n.go ? ' data-cgo="' + n.go + '"' : '') + '><small>' + esc(n.d) + '</small>' + esc(n.t) + '</div>'; }).join('') : '<p class="muted">Noch keine.</p>') +
    '<form class="field" data-cnote="' + c.id + '"><input name="n" placeholder="Notiz hinzufügen und Enter" aria-label="Notiz hinzufügen"></form></div>' +
    (rel.length ? '<div class="sec"><h4>Auf dem Whiteboard</h4>' + rel.map(function (it) { return '<button type="button" class="linkrow" data-cgo="' + it.id + '">' + esc(headingOf(it)) + '</button>'; }).join('') + '</div>' : '') +
    (c.cardImg ? '<div class="sec"><h4>Visitenkarte</h4><img class="cardimg" src="' + esc(c.cardImg) + '" alt="Visitenkarte"></div>' : '') +
    '<div class="btn-row"><button type="button" class="btn btn-ghost btn-s" data-cedit="1">Bearbeiten</button><button type="button" class="btn btn-ghost btn-s danger" data-cdel="1">Löschen</button></div>';
}
function contactForm(pre) {
  var events = uniq(S.contacts.map(function (c) { return c.event; }).concat(S.items.filter(function (i) { return i.type === 'frame'; }).map(function (i) { return i.title; })));
  function fld(n, l, t) { return '<label class="field">' + l + '<input name="' + n + '"' + (t ? ' type="' + t + '"' : '') + ' value="' + esc(pre[n] || '') + '"></label>'; }
  return '<button type="button" class="back" data-cback="1">Zurück</button><h3 class="h3">' + (pre.id ? 'Bearbeiten' : pre.scan ? 'Von der Visitenkarte' : 'Neuer Kontakt') + '</h3>' + (pre.scan ? '<p class="muted">' + esc(pre.scan) + '</p>' : '') +
    '<form id="cform" data-cid="' + esc(pre.id || '') + '">' + fld('name', 'Name') + fld('firm', 'Firma') + fld('role', 'Rolle') + fld('email', 'E-Mail', 'email') + fld('phone', 'Telefon') + fld('link', 'LinkedIn oder Website') + fld('branch', 'Branche') +
    '<label class="field">Art<select name="kind"><option value="geschäftlich">Geschäftlich</option><option value="privat"' + (pre.kind === 'privat' ? ' selected' : '') + '>Privat</option></select></label>' +
    '<label class="field">Ereignis<input name="event" list="evlist" value="' + esc(pre.event || '') + '"><datalist id="evlist">' + events.map(function (e) { return '<option value="' + esc(e) + '">'; }).join('') + '</datalist></label>' + fld('where', 'Ort') +
    (pre.img ? '<input type="hidden" name="img" value="1">' : '') +
    '<div class="btn-row"><button class="btn btn-dark" type="submit">Speichern</button></div><p class="fine">Datum wird automatisch gesetzt. Gibt es die Person schon, schlage ich Zusammenführen vor.</p></form>';
}
var pendingCardImg = null;
$('#panelBody').addEventListener('click', function (e) {
  var t = e.target, b;
  if ((b = t.closest('[data-ckind]'))) { cFilter.kind = b.dataset.ckind; renderPanel(); }
  else if (t.closest('[data-cmore]')) { panelMode = panelMode === 'filters' ? null : 'filters'; renderPanel(); }
  else if (t.closest('[data-creset]')) { cFilter = { kind: '', event: '', branch: '', firm: '', tag: '', since: '', q: '' }; renderPanel(); }
  else if (t.closest('[data-csave]')) { var fl = { event: cFilter.event, kind: cFilter.kind, branch: cFilter.branch, firm: cFilter.firm, tag: cFilter.tag, since: cFilter.since }; placeNew({ id: uid(), type: 'contactsw', title: 'Kontakte' + (cFilter.event ? ' · ' + cFilter.event : cFilter.branch ? ' · ' + cFilter.branch : ''), filter: fl }); toast('Gespeicherte Ansicht liegt als Widget auf dem Whiteboard.', { act: undo }); }
  else if ((b = t.closest('[data-copen]'))) { panelArg = b.dataset.copen; panelMode = null; renderPanel(); }
  else if (t.closest('[data-cback]')) { panelArg = null; panelMode = null; renderPanel(); }
  else if (t.closest('[data-cnew]')) { panelMode = 'new'; panelArg = null; renderPanel(); }
  else if (t.closest('[data-cscan]')) $('#scanIn').click();
  else if ((b = t.closest('[data-cgo]'))) { var gi = byId(b.dataset.cgo); if (gi) runGo('item:' + gi.id); }
  else if ((b = t.closest('[data-cact]'))) {
    var c = S.contacts.find(function (x) { return x.id === panelArg; }); if (!c) return;
    var a = b.dataset.cact;
    if (a === 'note') { var inp = $('[data-cnote] input'); if (inp) inp.focus(); }
    if (a === 'call') openCall(c);
    if (a === 'mail') openGate({ title: 'E-Mail an ' + c.name, what: 'Neue E-Mail an ' + (c.email || c.name), dest: 'E-Mail', who: c.name, notIn: 'Keine Anhänge, keine Notizen über ' + c.name + '.', okMsg: 'E-Mail-Entwurf geöffnet und protokolliert. (Testversion: nichts gesendet)' });
    if (a === 'meet') cmdInput('termin mit ' + c.name + ' morgen um 10 ');
    if (a === 'draft') mailDraft(c);
    if (a === 'prep' && typeof meetingPrep === 'function') meetingPrep(c, S.events.find(function (y) { return y.who === c.name && y.day >= isoDay(); }));
    if (a === 'vcf') { var vc = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + c.name, c.firm ? 'ORG:' + c.firm : '', c.role ? 'TITLE:' + c.role : '', c.email ? 'EMAIL:' + c.email : '', c.phone ? 'TEL:' + c.phone : '', c.link ? 'URL:' + c.link : '', 'END:VCARD'].filter(Boolean).join('\n'), bl = new Blob([vc], { type: 'text/vcard' }), u2 = URL.createObjectURL(bl), a2 = document.createElement('a'); a2.href = u2; a2.download = c.name.replace(/[^\wäöüÄÖÜß -]/g, '') + '.vcf'; a2.click(); setTimeout(function () { URL.revokeObjectURL(u2); }, 2000); addLog('Download (eigenes Gerät)', 'vCard ' + c.name, true); }
    if (a === 'vip') { c.vip = !c.vip; save(); renderPanel(); toast(c.vip ? c.name + ' ist wichtig: Meldungen kommen sofort.' : 'Normal.'); }
  }
  else if (t.closest('[data-cedit]')) { var ce = S.contacts.find(function (x) { return x.id === panelArg; }); panelMode = 'new'; panelArg = ce; renderPanel(); }
  else if (t.closest('[data-cdel]')) { var cd = S.contacts.find(function (x) { return x.id === panelArg; }); confirmDlg(cd.name + ' löschen?', 'Der Kontakt verschwindet überall, auch aus Ereignissen.', 'Löschen').then(function (ok) { if (!ok) return; S.contacts = S.contacts.filter(function (x) { return x !== cd; }); save(); panelArg = null; renderPanel(); render(); toast('Kontakt gelöscht.', { act: undo }); }); }
  /* Karte */
  else if ((b = t.closest('[data-lvl]'))) { cardLevel = +b.dataset.lvl; renderPanel(); }
  /* Meldungen */
  else if ((b = t.closest('[data-mgo]'))) { var m = S.inbox.find(function (x) { return x.id === b.dataset.mgo; }); if (m) { m.read = true; save(); renderBadge(); if (m.go) runGo(m.go); } }
  else if ((b = t.closest('[data-mdone]'))) { S.inbox = S.inbox.filter(function (x) { return x.id !== b.dataset.mdone; }); save(); renderPanel(); renderBadge(); }
  else if ((b = t.closest('[data-msnooze]'))) { var mz = S.inbox.find(function (x) { return x.id === b.dataset.msnooze; }); mz.snooze = Date.now() + 3600e3; mz.read = false; save(); renderPanel(); renderBadge(); toast('Kommt in einer Stunde wieder.'); }
  else if ((b = t.closest('[data-mless]'))) { var ml = S.inbox.find(function (x) { return x.id === b.dataset.mless; }); S.weights[ml.type] = 'daily'; S.inbox = S.inbox.filter(function (x) { return x !== ml; }); save(); renderPanel(); renderBadge(); toast('Verstanden. Solche Meldungen kommen nur noch gesammelt.'); }
  else if ((b = t.closest('[data-mnever]'))) { var mn = S.inbox.find(function (x) { return x.id === b.dataset.mnever; }); S.muted[mn.type] = true; S.inbox = S.inbox.filter(function (x) { return x.type !== mn.type; }); save(); renderPanel(); renderBadge(); toast('Solche Meldungen kommen nie wieder. In den Einstellungen rückgängig machbar.'); }
  /* Sicherheit */
  else if ((b = t.closest('[data-grevoke]'))) { var g = S.guests.find(function (x) { return x.id === b.dataset.grevoke; }); g.revoked = true; addLog('Gast-Link', 'Widerrufen: ' + g.label, true); save(); renderPanel(); toast('Gast-Link widerrufen.'); }
  else if ((b = t.closest('[data-hend]'))) { var ho = S.handovers.find(function (x) { return x.id === b.dataset.hend; }); ho.ended = true; addLog('Übergabe', 'Beendet: ' + ho.label, true); save(); renderPanel(); }
  else if (t.closest('[data-export]')) { var blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }), u = URL.createObjectURL(blob), aa = document.createElement('a'); aa.href = u; aa.download = 'ordo-testdaten.json'; aa.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000); addLog('Download (eigenes Gerät)', 'Export aller Testdaten', true); }
  else if (t.closest('[data-lock]')) { confirmDlg('Dieses Gerät sperren?', 'In der echten App würde das Gerät aus der Ferne gesperrt. Hier passiert nichts.', 'Sperren (simuliert)').then(function (ok) { if (ok) { addLog('Fernsperre', 'Gerät „Laptop alt“ gesperrt (simuliert)', true); toast('Gesperrt (simuliert).'); renderPanel(); } }); }
  /* Einstellungen */
  else if ((b = t.closest('[data-bg]'))) { S.settings.bg = b.dataset.bg; S.settings.dark = false; applyTheme(); save(); renderPanel(); }
  else if ((b = t.closest('[data-grid]'))) { S.settings.grid = b.dataset.grid; save(); applyView(); renderPanel(); }
  else if ((b = t.closest('[data-gsz]'))) { S.settings.gridSize = +b.dataset.gsz; save(); applyView(); renderPanel(); }
  else if ((b = t.closest('[data-theme]'))) { S.settings.dark = b.dataset.theme === 'dark'; applyTheme(); save(); renderPanel(); }
  else if ((b = t.closest('[data-unmute]'))) { delete S.muted[b.dataset.unmute]; delete S.weights[b.dataset.unmute]; save(); renderPanel(); }
  else if (t.closest('[data-tour]')) { closePanel(); startTour(); }
  else if (t.closest('[data-reset]')) { confirmDlg('Alle Testdaten zurücksetzen?', 'Alles in diesem Browser wird auf den Anfang gesetzt.', 'Zurücksetzen').then(function (ok) { if (ok) { S = seed(); flushSave(); undoStack = []; closePanel(); render(); applyTheme(); boot(true); } }); }
  /* Archiv */
  else if ((b = t.closest('[data-aopen]'))) { openFolder(b.dataset.aopen); }
  else if ((b = t.closest('[data-areq]'))) { var fo = S.archive.folders.find(function (x) { return x.id === b.dataset.areq; }); addLog('Archiv', 'Zugriff angefragt: ' + fo.name, true); toast('Anfrage an die Archivbeauftragte geschickt (simuliert). Steht im Protokoll.'); }
  else if ((b = t.closest('[data-aok]')) || (b = t.closest('[data-ano]'))) { var rq = S.archive.requests.find(function (x) { return x.id === (b.dataset.aok || b.dataset.ano); }); S.archive.requests = S.archive.requests.filter(function (x) { return x !== rq; }); addLog('Archiv', (b.dataset.aok ? 'Erlaubt: ' : 'Abgelehnt: ') + rq.who + ' → ' + rq.folder, !!b.dataset.aok); save(); renderPanel(); toast(b.dataset.aok ? rq.who + ' darf „' + rq.folder + '“ jetzt sehen.' : 'Abgelehnt.'); }
  else if ((b = t.closest('[data-atemp]'))) { var tf = S.archive.folders.find(function (x) { return x.id === b.dataset.atemp; }); askText('Befristet freigeben an', '', 'z. B. Steuerkanzlei Wolf').then(function (who) { if (!who) return; openGate({ title: 'Befristete Freigabe', what: 'Ordner „' + tf.name + '“ (nur lesen)', dest: 'Freigabe an ' + who, who: who, until: fmtDay(isoDay(addDays(30))), onYes: function () { tf.temp = { who: who, until: isoDay(addDays(30)) }; save(); renderPanel(); } }); }); }
  else if ((b = t.closest('[data-atempx]'))) { var tx = S.archive.folders.find(function (x) { return x.id === b.dataset.atempx; }); addLog('Archiv', 'Freigabe beendet: ' + tx.temp.who + ' → ' + tx.name, true); delete tx.temp; save(); renderPanel(); }
  else if ((b = t.closest('[data-afile]'))) { var parts = b.dataset.afile.split('|'), ff = S.archive.folders.find(function (x) { return x.id === parts[0]; }).files[+parts[1]]; dialog(ff.n, '<div class="kv"><span>Version</span><span>' + ff.v + '</span></div><div class="kv"><span>Aufbewahren bis</span><span>' + ff.keep + '</span></div><div class="kv"><span>Verschlüsselt</span><span>mit dem Firmenschlüssel</span></div><p class="fine">Testversion: Die Datei selbst ist nur ein Beispiel.</p>', [{ label: 'Frühere Versionen', value: 'v' }, { label: 'Schließen', value: 1, dark: true }]).then(function (r) { if (r && r.v === 'v') toast('Versionen 1 bis ' + ff.v + ' liegen im Archiv. Wiederherstellen geht nur mit Rechten.'); }); addLog('Archiv', 'Geöffnet: ' + ff.n, true); }
  else if (t.closest('[data-aback]')) { panelArg = null; renderPanel(); }
  /* Integrationen */
  else if ((b = t.closest('[data-icon]'))) connectIntegration(b.dataset.icon);
  else if ((b = t.closest('[data-ioff]'))) { var nm = b.dataset.ioff; delete S.integrations[nm]; S.items = S.items.filter(function (x) { return x.integ !== nm; }); addLog('Integration', 'Getrennt: ' + nm, true); save(); render(); renderPanel(); toast(nm + ' getrennt. Alle Rechte entzogen.'); }
  /* Vorlagen */
  else if ((b = t.closest('[data-tpl]'))) insertTemplate(TEMPLATES[+b.dataset.tpl]);
  /* Hilfe */
  else if ((b = t.closest('[data-run]'))) { closePanel(); var cmd = b.dataset.run; if (/…$/.test(cmd)) cmdInput(cmd.replace(/…$/, '')); else ai(cmd); }
});
$('#panelBody').addEventListener('input', function (e) {
  if (e.target.id === 'cq') { cFilter.q = e.target.value; var pos = e.target.selectionStart; renderPanel(); var i = $('#cq'); i.focus(); i.setSelectionRange(pos, pos); }
});
$('#panelBody').addEventListener('change', function (e) {
  var t = e.target, c = S.contacts.find(function (x) { return x.id === panelArg; });
  if (t.dataset.cf) { cFilter[t.dataset.cf] = t.value; panelMode = 'filters'; renderPanel(); }
  if (t.dataset.ctags && c) { c.tags = t.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean); save(); }
  if (t.dataset.cbday && c) { var bm = t.value.match(/(\d{1,2})\.(\d{1,2})/); if (bm) { c.bday = bm[2].padStart(2, '0') + '-' + bm[1].padStart(2, '0'); save(); toast('Geburtstag gemerkt.'); } else if (!t.value.trim()) { delete c.bday; save(); } }
  if (t.dataset.ckeep && c) { c.keep = +t.value; save(); renderPanel(); }
  if (t.dataset.fl) { var fd = S.card.fields[+t.dataset.fl]; fd.lvl = +t.value; save(); renderPanel(); }
  if (t.id === 'workStart') { S.settings.workStart = +t.value; save(); }
  if (t.id === 'workEnd') { S.settings.workEnd = +t.value; save(); renderBadge(); toast('Ab ' + S.settings.workEnd + ' Uhr nur noch Dringendes.'); }
  if (t.id === 'snapT') { S.settings.snap = t.checked; save(); }
  if (t.id === 'digestT') { S.settings.digest = t.checked; save(); }
  if (t.id === 'calcT') { S.prefs.calcAdv = t.checked; S.items.forEach(function (x) { if (x.type === 'calc') delete x.adv; }); save(); render(); }
  if (t.id === 'roleSel') { S.role = t.value; save(); renderPanel(); toast('Rolle: ' + S.role + '. Archiv und Ansichten passen sich an.'); }
});
$('#panelBody').addEventListener('submit', function (e) {
  e.preventDefault();
  var f = e.target;
  if (f.id === 'cform') {
    var fd = new FormData(f), id = f.dataset.cid, c = id ? S.contacts.find(function (x) { return x.id === id; }) : { id: uid(), notes: [], date: isoDay(), last: isoDay(), tags: [], keep: 30 };
    ['name', 'firm', 'role', 'email', 'phone', 'link', 'branch', 'kind', 'event', 'where'].forEach(function (k) { c[k] = String(fd.get(k) || '').trim().slice(0, 160); });
    if (!c.name) { toast('Bitte einen Namen eintragen.'); return; }
    if (fd.get('img') && pendingCardImg) { c.cardImg = pendingCardImg; pendingCardImg = null; }
    if (!id) {
      var dup = S.contacts.find(function (x) { return lev(x.name.toLowerCase(), c.name.toLowerCase()) <= 2 || (c.email && x.email === c.email); });
      if (dup) {
        dialog('„' + dup.name + '“ gibt es schon', '<p class="muted">Soll ich die neuen Angaben dort ergänzen, statt einen zweiten Kontakt anzulegen?</p>', [{ label: 'Trotzdem neu', value: 'new' }, { label: 'Zusammenführen', value: 'merge', dark: true }]).then(function (r) {
          if (!r) return;
          if (r.v === 'merge') { Object.keys(c).forEach(function (k) { if (c[k] && !dup[k] && k !== 'id') dup[k] = c[k]; }); dup.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: 'Zusammengeführt' + (c.event ? ' (' + c.event + ')' : '') }); save(); panelMode = null; panelArg = dup.id; renderPanel(); toast('Zusammengeführt.'); }
          else { S.contacts.push(c); save(); panelMode = null; panelArg = c.id; renderPanel(); render(); }
        });
        return;
      }
      S.contacts.push(c);
    }
    save(); panelMode = null; panelArg = c.id; renderPanel(); render();
    toast(id ? 'Gespeichert.' : 'Kontakt gespeichert' + (c.event ? ', auch im Ereignis „' + c.event + '“.' : '.'), { act: undo });
  }
  var cn = f.dataset.cnote;
  if (cn) { var c2 = S.contacts.find(function (x) { return x.id === cn; }), v = f.n.value.trim(); if (v) { c2.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: v.slice(0, 500) }); c2.last = isoDay(); save(); renderPanel(); var w = parseWhen(v); if (w && /\b(bis|muss|schicken|anrufen|melden)\b/i.test(v)) toast('Darin steckt eine Frist. Aufgabe anlegen?', { label: 'Ja', act: function () { ai('aufgabe ' + v + ' (' + c2.name + ')'); } }); } }
});

/* ---------------- Kontaktkarte mit Stufen und echtem QR ---------------- */
var LV = ['Öffentlich', 'Vernetzt', 'Firma', 'Privat'];
function cardVCard(level) {
  var f = S.card.fields.filter(function (x) { return x.lvl <= level; }), v = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + S.card.name];
  f.forEach(function (x) { if (x.k === 'E-Mail') v.push('EMAIL:' + x.v); else if (/Mobil|Durchwahl/.test(x.k)) v.push('TEL:' + x.v); else if (x.k === 'Rolle') v.push('TITLE:' + x.v); else if (x.k === 'LinkedIn') v.push('URL:https://' + x.v); else if (x.k === 'Adresse') v.push('ADR:;;' + x.v); });
  v.push('END:VCARD'); return v.join('\n');
}
function cardPanel() {
  return '<p class="muted">Wer deinen Code scannt, sieht nur, was diese Stufe erlaubt.</p>' +
    '<div class="seg" role="tablist">' + LV.map(function (n, i) { return '<button type="button" role="tab" aria-selected="' + (cardLevel === i + 1) + '" class="' + (cardLevel === i + 1 ? 'is-on' : '') + '" data-lvl="' + (i + 1) + '">' + n + '</button>'; }).join('') + '</div>' +
    '<div class="qrwrap"><div id="qrBox" class="qr"></div><p class="fine">So sieht dich jemand der Stufe „' + LV[cardLevel - 1] + '“. Echter Code mit deinen Testdaten.</p></div>' +
    '<div class="sec"><div class="kv"><span>Name</span><span>' + esc(S.card.name) + '</span></div>' + S.card.fields.filter(function (f) { return f.lvl <= cardLevel; }).map(function (f) { return '<div class="kv"><span>' + esc(f.k) + '</span><span>' + esc(f.v) + '</span></div>'; }).join('') + '</div>' +
    '<div class="sec"><h4>Wer sieht welches Feld</h4>' + S.card.fields.map(function (f, i) { return '<div class="kv"><span>' + esc(f.k) + '</span><span><select class="inline" data-fl="' + i + '">' + LV.map(function (l, j) { return '<option value="' + (j + 1) + '"' + (f.lvl === j + 1 ? ' selected' : '') + '>ab ' + l + '</option>'; }).join('') + '</select></span></div>'; }).join('') + '</div>';
}
var qrLib = null;
function loadQR() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  if (qrLib) return qrLib;
  qrLib = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'ordo/qr.js'; s.onload = function () { res(window.qrcode); }; s.onerror = rej; document.head.appendChild(s); });
  return qrLib;
}
function drawQR(el, text) {
  if (!el) return;
  el.innerHTML = '<span class="qr-wait"></span>';
  loadQR().then(function (q) { var qr = q(0, 'M'); qr.addData(unescape(encodeURIComponent(text))); qr.make(); el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); })
    .catch(function () { el.innerHTML = '<p class="fine">QR-Code konnte nicht geladen werden (keine Verbindung).</p>'; });
}

/* ---------------- Meldungen: KI meldet sich von selbst ---------------- */
function quiet() { var h = new Date().getHours(); return h >= S.settings.workEnd || h < S.settings.workStart; }
function notify(o) {
  if (S.muted[o.type]) return;
  if (S.inbox.some(function (m) { return m.key === o.key; })) return;
  var vip = o.who && (S.contacts.find(function (c) { return c.name === o.who; }) || {}).vip;
  var m = { id: uid(), key: o.key, type: o.type, t: o.t, why: o.why, go: o.go, urgent: !!o.urgent || !!vip, read: false, at: Date.now(), digest: !o.urgent && !vip && S.weights[o.type] === 'daily' };
  S.inbox.unshift(m); S.inbox = S.inbox.slice(0, 60); save(true); renderBadge();
  if (o.now && (!quiet() || m.urgent) && !m.digest && booted) toast(o.t, { label: 'Ansehen', act: function () { m.read = true; save(true); renderBadge(); if (m.go) runGo(m.go); else openPanel('inbox'); } });
}
function engine() {
  var now = Date.now(), d = isoDay(), hm = new Date().toTimeString().slice(0, 5);
  S.reminders.forEach(function (r) { if (!r.done && r.at <= now) { r.done = true; notify({ key: 'rem' + r.id, type: 'erinnerung', t: 'Erinnerung: ' + r.t, why: 'Du hast mich gebeten, dich daran zu erinnern.', urgent: true, now: true }); beep(); } });
  var due = []; S.items.forEach(function (t) { if (t.type === 'tasks') t.tasks.forEach(function (x) { if (!x.d && x.due && x.due <= d) due.push(x.t); }); });
  if (due.length) notify({ key: 'due' + d, type: 'aufgaben', t: due.length + ' Aufgabe' + (due.length > 1 ? 'n' : '') + ' heute fällig: ' + due.slice(0, 2).join(', '), why: 'Weil das Fälligkeitsdatum heute oder vorbei ist.', go: 'item:' + (S.items.find(function (x) { return x.type === 'tasks'; }) || {}).id });
  todayEvents().forEach(function (e) { var mins = (new Date(d + 'T' + e.time + ':00') - now) / 60000; if (mins > 0 && mins <= 45) notify({ key: 'ev' + e.id + d, type: 'termine', t: 'In ' + Math.round(mins) + ' Min: ' + e.t + (e.who ? '. Kurzinfo zu ' + e.who + ' liegt bereit.' : ''), why: 'Kurz vor jedem Termin, mit dem Wichtigsten zur Person.', go: e.who ? 'contact:' + e.who : null, now: true }); });
  notify({ key: 'kessler', type: 'fristen', t: 'Kündigungsfrist Vertrag Kessler endet am 15.01.2027.', why: 'Fristen unter 30 Tagen melde ich immer, auch nach Feierabend.', go: 'panel:archive', urgent: true });
  S.contacts.forEach(function (c) { if (c.keep && daysSince(c.last || c.date) > c.keep) notify({ key: 'keep' + c.id + d.slice(0, 7), type: 'kontakte', t: 'Melde dich mal bei ' + c.name + ' (seit ' + daysSince(c.last || c.date) + ' Tagen kein Kontakt).', why: 'Du wolltest dich alle ' + c.keep + ' Tage melden.', go: 'contact:' + c.name }); });
  notify({ key: 'winkler-reply', type: 'nachrichten', who: 'Jonas Winkler', t: 'Jonas Winkler hat auf deine Nachricht geantwortet.', why: 'Weil er bei „Messe Brüssel 2026“ dabei war.', go: 'contact:Jonas Winkler' });
  upcomingBirthdays(3).forEach(function (x) { notify({ key: 'bday' + x.c.id + d.slice(0, 4) + (x.d === 0 ? 'h' : ''), type: 'geburtstage', t: x.d === 0 ? 'Heute hat ' + x.c.name + ' Geburtstag.' : x.c.name + ' hat ' + (x.d === 1 ? 'morgen' : 'in ' + x.d + ' Tagen') + ' Geburtstag.', why: 'Geburtstage melde ich drei Tage vorher und am Tag selbst.', go: 'contact:' + x.c.name, now: x.d === 0 }); });
  S.archive.requests.forEach(function (r) { notify({ key: 'req' + r.id, type: 'zugriff', t: r.who + ' möchte Zugriff auf „' + r.folder + '“.', why: 'Du bist Archivbeauftragte.', go: 'panel:archive' }); });
  S.handovers.forEach(function (h) { if (!h.ended && h.until < d) { h.ended = true; addLog('Übergabe', 'Automatisch beendet: ' + h.label, true); } });
  S.guests.forEach(function (g) { if (!g.revoked && g.until < d) { g.revoked = true; addLog('Gast-Link', 'Abgelaufen: ' + g.label, true); } });
  if (S.settings.digest && hm >= '12:00' && !S.inbox.some(function (m) { return m.key === 'digest' + d; })) { var dg = S.inbox.filter(function (m) { return m.digest && !m.read; }).length; if (dg) notify({ key: 'digest' + d, type: 'überblick', t: dg + ' gesammelte Meldungen für heute.', why: 'Weniger Wichtiges kommt gebündelt mittags.', go: 'panel:inbox' }); }
  save(true); renderBadge();
}
function renderBadge() {
  var q = quiet(), n = S.inbox.filter(function (m) { return !m.read && !m.digest && (!q || m.urgent) && !(m.snooze > Date.now()); }).length;
  $('#inboxBadge').hidden = !n; $('#inboxCount').textContent = n ? n : '';
}
function inboxPanel() {
  var q = quiet(), shown = S.inbox.filter(function (m) { return (!q || m.urgent) && !(m.snooze > Date.now()); }), urgent = shown.filter(function (m) { return m.urgent; }), normal = shown.filter(function (m) { return !m.urgent && !m.digest; }), dig = shown.filter(function (m) { return m.digest; });
  function row(m) { return '<div class="msg' + (m.read ? ' read' : '') + '"><button type="button" class="msg-t" data-mgo="' + m.id + '">' + esc(m.t) + '</button><p class="why">' + esc(m.why) + '</p><div class="acts sm"><button type="button" data-mdone="' + m.id + '">Erledigt</button><button type="button" data-msnooze="' + m.id + '">Später</button><button type="button" data-mless="' + m.id + '">Seltener</button><button type="button" data-mnever="' + m.id + '">Nie wieder</button></div></div>'; }
  S.inbox.forEach(function (m) { if (!q || m.urgent) m.read = true; }); save(true); setTimeout(renderBadge, 50);
  return (q ? '<p class="nudge">Feierabend. Ich zeige nur Dringendes, der Rest wartet bis ' + S.settings.workStart + ' Uhr.</p>' : '') +
    (urgent.length ? '<div class="sec"><h4>Dringend</h4>' + urgent.map(row).join('') + '</div>' : '') +
    (normal.length ? '<div class="sec"><h4>Neu</h4>' + normal.map(row).join('') + '</div>' : '') +
    (dig.length ? '<div class="sec"><h4>Gesammelt</h4>' + dig.map(row).join('') + '</div>' : '') +
    (!shown.length ? '<p class="empty">Alles ruhig.</p>' : '') +
    '<p class="fine">Meldungen bleiben in ORDO. Aufs Handy käme nur „Neue Meldung“ ohne Inhalt.</p>';
}

/* ---------------- Sicherheit ---------------- */
function securityPanel() {
  var g = S.guests.filter(function (x) { return !x.revoked; }), ho = S.handovers.filter(function (x) { return !x.ended; });
  return '<p class="muted">Nichts verlässt deinen Account ohne dein Ja. Alles nach außen läuft durch die Schleuse und steht hier.</p>' +
    '<div class="sec"><h4>Gast-Links</h4>' + (g.length ? g.map(function (x) { return '<div class="kv"><span>' + esc(x.label) + '<br><small>' + (x.mode === 'edit' ? 'mitarbeiten' : 'nur ansehen') + ' · bis ' + fmtDay(x.until) + '</small></span><span><button type="button" class="mini" data-grevoke="' + x.id + '">Widerrufen</button></span></div>'; }).join('') : '<p class="muted">Keine aktiven.</p>') + '</div>' +
    '<div class="sec"><h4>Übergaben</h4>' + (ho.length ? ho.map(function (x) { return '<div class="kv"><span>' + esc(x.label) + '<br><small>bis ' + fmtDay(x.until) + ', endet automatisch</small></span><span><button type="button" class="mini" data-hend="' + x.id + '">Beenden</button></span></div>'; }).join('') : '<p class="muted">Keine aktiven.</p>') + '</div>' +
    '<div class="sec"><h4>Geräte</h4><div class="kv"><span>Dieser Browser</span><span>aktiv</span></div><div class="kv"><span>Laptop alt</span><span><button type="button" class="mini" data-lock="1">Sperren</button></span></div></div>' +
    '<div class="sec"><h4>Protokoll</h4><ul class="list log">' + (S.log.length ? S.log.slice(0, 40).map(function (l) { return '<li><small>' + esc(l.t) + ' · ' + esc(l.d) + ' · ' + (l.ok ? 'ja' : 'nein') + '</small>' + esc(l.what) + '</li>'; }).join('') : '<li class="empty">Noch nichts.</li>') + '</ul></div>' +
    '<div class="sec"><h4>Diese Testversion</h4><div class="kv"><span>Speicherort</span><span>nur dieser Browser</span></div><div class="kv"><span>KI</span><span>lokal, ohne Internet</span></div><div class="kv"><span>Senden nach außen</span><span>simuliert</span></div></div>' +
    '<div class="btn-row"><button type="button" class="btn btn-ghost btn-s" data-export="1">Meine Daten herunterladen</button></div>' +
    '<p class="fine">Sicherheitsfunktionen (z. B. ein Notfall-Knopf) kann die KI nicht selbst einbauen. Das gibt nur das ORDO-Team frei.</p>';
}
function guestLink(it, days) {
  dialog('Gast-Link für „' + headingOf(it) + '“', '<label class="field">Gast darf<select name="mode"><option value="view">nur ansehen</option><option value="edit">mitarbeiten</option></select></label><label class="field">Gültig für<select name="days">' + [1, 7, 14, 30].map(function (d) { return '<option value="' + d + '"' + (d === (days || 7) ? ' selected' : '') + '>' + d + (d === 1 ? ' Tag' : ' Tage') + '</option>'; }).join('') + '</select></label>', [{ label: 'Abbrechen', value: null }, { label: 'Weiter', value: 1, dark: true }]).then(function (r) {
    if (!r) return;
    var until = isoDay(addDays(+r.f.days));
    openGate({ title: 'Gast-Link erstellen', what: 'Nur der Bereich „' + headingOf(it) + '“ (' + (r.f.mode === 'edit' ? 'mitarbeiten' : 'nur ansehen') + ')', dest: 'Gast-Link', who: 'jeder mit dem Link', until: fmtDay(until), notIn: 'Alles außerhalb dieses Bereichs, deine Kontakte, das Archiv.',
      onYes: function () { S.guests.push({ id: uid(), item: it.id, label: headingOf(it), mode: r.f.mode, until: until }); save(); }, okMsg: 'Gast-Link erstellt (Testversion: ordo.app/g/' + uid() + '). Widerrufen unter Sicherheit.' });
  });
}
function handover(it, c, until) {
  function go(person, day) {
    openGate({ title: 'Übergabe an ' + person.name, what: 'Bereich „' + headingOf(it) + '“ mit kurzer Zusammenfassung', dest: 'Übergabe', who: person.name + ' (intern)', until: fmtDay(day), notIn: 'Andere Bereiche, private Notizen.',
      onYes: function () { S.handovers.push({ id: uid(), item: it.id, label: headingOf(it) + ' → ' + person.name, until: day }); if (it.type === 'frame') summarizeFrame(it, false); save(); }, okMsg: 'Übergeben bis ' + fmtDay(day) + '. Endet automatisch und steht im Protokoll.' });
  }
  if (c) return go(c, until);
  var team = S.contacts.filter(function (x) { return (x.tags || []).indexOf('Team') >= 0; });
  dialog('„' + headingOf(it) + '“ übergeben', '<label class="field">An<select name="who">' + team.map(function (x) { return '<option>' + esc(x.name) + '</option>'; }).join('') + '</select></label><label class="field">Bis<input name="until" type="date" value="' + isoDay(addDays(14)) + '"></label>', [{ label: 'Abbrechen', value: null }, { label: 'Weiter', value: 1, dark: true }])
    .then(function (r) { if (r) go(S.contacts.find(function (x) { return x.name === r.f.who; }), r.f.until || isoDay(addDays(14))); });
}

/* ---------------- Einstellungen ---------------- */
function applyTheme() { document.documentElement.classList.toggle('dark', !!S.settings.dark); applyView(); }
function settingsPanel() {
  var bgs = ['#F4F5F6', '#FBFBFA', '#F5F2EC', '#EFF3EF', '#EEF2F6', '#F2F0F5'], muted = Object.keys(S.muted).concat(Object.keys(S.weights));
  var used = 0; try { used = (localStorage.getItem(KEY) || '').length; } catch (e) {}
  return '<div class="sec"><h4>Aussehen</h4><div class="seg seg2"><button type="button" data-theme="light" class="' + (!S.settings.dark ? 'is-on' : '') + '">Hell</button><button type="button" data-theme="dark" class="' + (S.settings.dark ? 'is-on' : '') + '">Dunkel</button></div>' +
    '<div class="swatches">' + bgs.map(function (c) { return '<button type="button" class="sw' + (S.settings.bg === c && !S.settings.dark ? ' is-on' : '') + '" style="background:' + c + '" data-bg="' + c + '" aria-label="Hintergrund"></button>'; }).join('') + '</div></div>' +
    '<div class="sec"><h4>Raster</h4><div class="chips">' + [['none', 'Kein'], ['dots', 'Punkte'], ['lines', 'Linien'], ['squares', 'Kästchen']].map(function (g) { return '<button type="button" class="chip' + (S.settings.grid === g[0] ? ' is-on' : '') + '" data-grid="' + g[0] + '">' + g[1] + '</button>'; }).join('') + '</div>' +
    '<div class="chips">' + [[16, 'Klein'], [24, 'Mittel'], [40, 'Groß']].map(function (g) { return '<button type="button" class="chip' + (S.settings.gridSize === g[0] ? ' is-on' : '') + '" data-gsz="' + g[0] + '">' + g[1] + '</button>'; }).join('') + '</div>' +
    '<label class="check"><input type="checkbox" id="snapT"' + (S.settings.snap ? ' checked' : '') + '> Am Raster einrasten</label></div>' +
    '<div class="sec"><h4>Arbeitszeit</h4><div class="row2"><label class="field">Von<select id="workStart">' + [6, 7, 8, 9, 10].map(function (h) { return '<option value="' + h + '"' + (S.settings.workStart === h ? ' selected' : '') + '>' + h + ' Uhr</option>'; }).join('') + '</select></label><label class="field">Bis<select id="workEnd">' + [16, 17, 18, 19, 20, 21, 22].map(function (h) { return '<option value="' + h + '"' + (S.settings.workEnd === h ? ' selected' : '') + '>' + h + ' Uhr</option>'; }).join('') + '</select></label></div>' +
    '<label class="check"><input type="checkbox" id="digestT"' + (S.settings.digest ? ' checked' : '') + '> Weniger Wichtiges mittags gesammelt</label>' +
    (muted.length ? '<p class="fine">Stumm oder gesammelt: ' + muted.map(function (m) { return '<button type="button" class="mini" data-unmute="' + esc(m) + '">' + esc(m) + ' ×</button>'; }).join(' ') + '</p>' : '') + '</div>' +
    '<div class="sec"><h4>Gelernt</h4><label class="check"><input type="checkbox" id="calcT"' + (S.prefs.calcAdv ? ' checked' : '') + '> Rechner immer erweitert</label></div>' +
    '<div class="sec"><h4>Rolle</h4><label class="field"><select id="roleSel">' + ['Geschäftsführung', 'Personal', 'Mitarbeiter:in', 'Buchhaltung', 'Laden / Gastro', 'Privat'].map(function (r) { return '<option' + (S.role === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></label></div>' +
    '<div class="sec"><h4>Tastatur</h4><p class="fine">⌘K fragen · V auswählen · P Stift · E Radierer · F Bereich · L verknüpfen · N hinzufügen · ⌘Z rückgängig · ⌘D duplizieren · Shift+Ziehen mehrere wählen · Shift+1 alles zeigen · Pfeile verschieben · Enter umbenennen · Doppelklick fixieren</p></div>' +
    '<div class="btn-row"><button type="button" class="btn btn-ghost btn-s" data-tour="1">Einführung nochmal</button><button type="button" class="btn btn-ghost btn-s danger" data-reset="1">Testdaten zurücksetzen</button></div>' +
    '<p class="fine">Belegt im Browser: ' + fmtSize(used) + '.</p>';
}

/* ---------------- Firmenarchiv ---------------- */
function canSee(f) { return f.roles.indexOf(S.role) >= 0; }
function archivePanel() {
  if (panelArg) { var f = S.archive.folders.find(function (x) { return x.id === panelArg; }); if (f && f.open) return folderView(f); panelArg = null; }
  var boss = S.role === 'Geschäftsführung';
  return '<p class="muted">Eigenes, getrennt verschlüsseltes Archiv der Firma. Du siehst als „' + esc(S.role || '–') + '“ nur deine Ordner.</p>' +
    '<ul class="list big">' + S.archive.folders.map(function (f) { var ok = canSee(f); return '<li class="li' + (ok ? '' : ' locked') + '" ' + (ok ? 'data-aopen="' + f.id + '"' : '') + '><span class="nm">' + esc(f.name) + '</span><span class="sub">' + (ok ? f.files.length + ' Einträge' + (f.four ? ' · Vier-Augen' : '') + (f.temp ? ' · freigegeben an ' + esc(f.temp.who) : '') : 'gesperrt · <button type="button" class="mini" data-areq="' + f.id + '">Zugriff anfragen</button>') + '</span></li>'; }).join('') + '</ul>' +
    (boss && S.archive.requests.length ? '<div class="sec"><h4>Anfragen</h4>' + S.archive.requests.map(function (r) { return '<div class="msg"><p>' + esc(r.who) + ' möchte „' + esc(r.folder) + '“ sehen</p><p class="why">' + esc(r.why) + '</p><div class="acts sm"><button type="button" data-aok="' + r.id + '">Erlauben</button><button type="button" data-ano="' + r.id + '">Ablehnen</button></div></div>'; }).join('') + '</div>' : '') +
    '<p class="fine">Jeder Zugriff und jede Rechteänderung steht im Protokoll, auch die der Beauftragten.</p>';
}
function openFolder(id) {
  var f = S.archive.folders.find(function (x) { return x.id === id; });
  if (f.four && !f.open) {
    toast('Vier-Augen-Ordner: Zweite Freigabe bei Sara angefragt …');
    addLog('Archiv', 'Vier-Augen-Freigabe angefragt: ' + f.name, true);
    setTimeout(function () { f.open = true; addLog('Archiv', 'Vier-Augen-Freigabe erteilt (Sara, simuliert): ' + f.name, true); panelArg = id; if (panelKind === 'archive') renderPanel(); toast('Sara hat freigegeben (simuliert).'); setTimeout(function () { f.open = false; }, 120000); }, 1400);
    return;
  }
  f.open = true; addLog('Archiv', 'Ordner geöffnet: ' + f.name, true); panelArg = id; renderPanel();
}
function folderView(f) {
  return '<button type="button" class="back" data-aback="1">Archiv</button><div class="hero"><h3>' + esc(f.name) + '</h3><p>Sichtbar für: ' + esc(f.roles.join(', ')) + (f.four ? ' · Vier-Augen-Prinzip' : '') + '</p></div>' +
    '<ul class="list">' + f.files.map(function (x, i) { return '<li class="li" data-afile="' + f.id + '|' + i + '"><span class="nm">' + esc(x.n) + '</span><span class="sub">Version ' + x.v + ' · aufbewahren bis ' + x.keep + '</span></li>'; }).join('') + '</ul>' +
    '<div class="sec"><h4>Befristete Freigabe</h4>' + (f.temp ? '<div class="kv"><span>' + esc(f.temp.who) + '<br><small>bis ' + fmtDay(f.temp.until) + '</small></span><span><button type="button" class="mini" data-atempx="' + f.id + '">Beenden</button></span></div>' : '<button type="button" class="btn btn-ghost btn-s" data-atemp="' + f.id + '">Befristet freigeben …</button>') + '</div>';
}

/* ---------------- Integrationen ---------------- */
var INTEG = [
  ['KI', 'Claude', ['Projekte', 'Neuer Chat', 'Library']], ['KI', 'ChatGPT', ['Chats', 'Projekte', 'Neuer Chat']], ['KI', 'Gemini', ['Chats', 'Neuer Chat']],
  ['Kommunikation', 'Gmail', ['Posteingang', 'Wichtig', 'Entwürfe']], ['Kommunikation', 'Outlook', ['Posteingang', 'Kalender']], ['Kommunikation', 'Slack', ['Kanäle', 'Direktnachrichten']], ['Kommunikation', 'Microsoft Teams', ['Chats', 'Teams']], ['Kommunikation', 'WhatsApp Business', ['Chats']],
  ['Kalender', 'Google Kalender', ['Heute', 'Diese Woche']], ['Dateien', 'Google Drive', ['Zuletzt', 'Geteilt']], ['Dateien', 'OneDrive', ['Zuletzt']], ['Dateien', 'Dropbox', ['Zuletzt']],
  ['Design', 'Canva', ['Präsentationen', 'Designs']], ['Design', 'Figma', ['Dateien']], ['Projekte', 'Notion', ['Seiten', 'Datenbanken']], ['Projekte', 'Asana', ['Meine Aufgaben', 'Projekte']], ['Projekte', 'Jira', ['Tickets']],
  ['Kontakte', 'LinkedIn', ['Profil', 'Beitrag entwerfen']], ['Kontakte', 'HubSpot', ['Kontakte', 'Deals']], ['Kasse', 'SumUp', ['Umsatz heute', 'Kassenabschluss']], ['Kasse', 'ready2order', ['Umsatz heute', 'Belege']],
  ['Buchhaltung', 'DATEV', ['Belege', 'Auswertungen']], ['Buchhaltung', 'lexoffice', ['Rechnungen', 'Belege']], ['Handy', 'Apple Kontakte', ['Synchron']], ['Handy', 'Android Kontakte', ['Synchron']]
];
function integrationsPanel() {
  var cats = uniq(INTEG.map(function (x) { return x[0]; }));
  return '<p class="muted">Integrationen dürfen Informationen hereinholen, aber nie ungefragt etwas herausgeben. Jede erscheint als Mindmap auf dem Whiteboard.</p>' +
    cats.map(function (c) { return '<div class="sec"><h4>' + c + '</h4>' + INTEG.filter(function (x) { return x[0] === c; }).map(function (x) { var on = S.integrations[x[1]]; return '<div class="kv"><span>' + esc(x[1]) + '</span><span>' + (on ? '<button type="button" class="mini" data-ioff="' + esc(x[1]) + '">Trennen</button>' : '<button type="button" class="mini" data-icon="' + esc(x[1]) + '">Verbinden</button>') + '</span></div>'; }).join('') + '</div>'; }).join('') +
    '<p class="fine">In der Testversion simuliert. Die vollständige Liste mit rund 200 Apps steht in ORDO-Integrationen.md.</p>';
}
function connectIntegration(name) {
  var x = INTEG.find(function (i) { return scoreText(i[1], name) > 50; });
  if (!x) { toast('„' + name + '“ kenne ich noch nicht. Integrationen siehst du im Menü.'); return; }
  if (S.integrations[x[1]]) { toast(x[1] + ' ist schon verbunden.'); return; }
  openGate({ title: x[1] + ' verbinden', what: 'Lesezugriff für ' + x[1] + ': ' + x[2].join(', '), dest: 'Integration ' + x[1], who: x[1], notIn: 'ORDO gibt ' + x[1] + ' keine Daten, außer du bestätigst es jedes Mal einzeln.', okMsg: x[1] + ' verbunden (simuliert). Die Mindmap liegt auf dem Whiteboard.',
    onYes: function () { S.integrations[x[1]] = true; var nd = placeNew({ id: uid(), type: 'node', title: x[1], integ: x[1], kids: x[2].map(function (k) { return { label: k, go: 'int:' + x[1] + ' · ' + k }; }) }); flyToItem(nd); refreshPanel('integrations'); } });
}

/* ---------------- Vorlagen ---------------- */
var TEMPLATES = [
  { n: 'Messe', d: 'Präsentation, QR, Ziele, Kontakte des Ereignisses', w: 640, h: 420, items: [['sticky', 'Präsentation: Link hier ablegen', 'sky'], ['sticky', 'Ziele: Anzahl neuer Kontakte, Termine', 'sage'], ['contactsw', 'Kontakte'], ['tasks', 'Vorher erledigen', ['Stand buchen', 'Flyer drucken', 'QR-Code testen']]] },
  { n: 'Team-Meeting', d: 'Agenda, Mitmach-Feld, Beschlüsse, Aufgaben', w: 620, h: 380, items: [['sticky', 'Agenda:\n1. Rückblick\n2. Planung\n3. Sonstiges', 'lilac'], ['sticky', 'Beschlüsse:', 'sand'], ['tasks', 'Aufgaben aus dem Meeting', []]] },
  { n: 'Bewerbungsgespräch', d: 'Fragen, Eindruck, Entscheidung (EU-KI-Verordnung beachten)', w: 600, h: 360, items: [['sticky', 'Fragen:\n– Motivation\n– Erfahrung\n– Erwartungen', 'sky'], ['sticky', 'Eindruck:', 'sand'], ['sticky', 'Entscheidung und Begründung:', 'rose']] },
  { n: 'Projektstart', d: 'Ziel, Beteiligte, Meilensteine, Risiken', w: 660, h: 400, items: [['text', 'Ziel'], ['sticky', 'Beteiligte:', 'sage'], ['tasks', 'Meilensteine', ['Kick-off', 'Erster Entwurf', 'Abnahme']], ['sticky', 'Risiken:', 'rose']] },
  { n: 'Kassenabschluss', d: 'Umsatz, Belege, Differenzen (mit Kassen-Integration)', w: 560, h: 340, items: [['calc'], ['tasks', 'Abschluss', ['Bargeld zählen', 'Belege prüfen', 'Abschluss buchen']], ['sticky', 'Differenzen:', 'sand']] },
  { n: 'Kundentermin', d: 'Vorbereitung, Gesprächsnotizen, nächste Schritte', w: 600, h: 360, items: [['sticky', 'Vorbereitung:', 'sky'], ['sticky', 'Notizen aus dem Gespräch:', 'sand'], ['tasks', 'Nächste Schritte', []]] }
];
function templatesPanel() { return '<p class="muted">Fertige Bereiche zum Hineinziehen. Alles darin lässt sich ändern.</p><ul class="list big">' + TEMPLATES.map(function (t, i) { return '<li class="li" data-tpl="' + i + '"><span class="nm">' + t.n + '</span><span class="sub">' + t.d + '</span></li>'; }).join('') + '</ul>'; }
function insertTemplate(t) {
  var c = viewCenter(), f = { id: uid(), type: 'frame', x: Math.round(c.x - t.w / 2), y: Math.round(c.y - t.h / 2), w: t.w, h: t.h, title: t.n + ' ' + new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }), collapsed: false, pinned: true, grid: 'none', vis: 'Nur ich' };
  S.items.push(f); render(); settle(f);
  var x = f.x + 28, y = f.y + 40, rowH = 0;
  t.items.forEach(function (d) {
    var it = { id: uid(), type: d[0], parent: f.id, vis: 'Nur ich' };
    if (d[0] === 'sticky') { it.text = d[1]; it.color = d[2]; it.w = 190; }
    if (d[0] === 'text') it.text = d[1];
    if (d[0] === 'tasks') { it.title = d[1]; it.tasks = (d[2] || []).map(function (x) { return { id: uid(), t: x, d: false }; }); it.w = 240; }
    if (d[0] === 'contactsw') it.filter = { event: f.title };
    if (d[0] === 'calc') it.w = 230;
    S.items.push(it); render();
    var b = boxOf(it); if (x + b.w > f.x + f.w - 20) { x = f.x + 28; y += rowH + 24; rowH = 0; }
    it.x = x; it.y = y; x += b.w + 24; rowH = Math.max(rowH, b.h);
  });
  render(); closePanel(); flyToItem(f); save();
  toast('Vorlage „' + t.n + '“ eingefügt.', { act: undo });
}

/* ---------------- Hilfe ---------------- */
function helpPanel() {
  var g = [
    ['Mit „:“', [':malen', ':verknüpfen', ':markieren', ':widget', ':split', ':start', ':handy', ':kalender', ':mail', ':einrichtung']],
    ['Fläche und Apps', ['öffne den Kalender', 'splitscreen mit kalender', 'stell den kalender auf monat', 'widget für Clara', 'mach den kalender größer', 'zeig mir den startscreen', 'erstelle einen handy-screen', 'neue mail an Brandt', 'richte meinen arbeitsplatz ein']],
    ['Neu', ['was soll ich als Nächstes tun?', 'plane meinen Tag', 'hab ich morgen Termine?', 'verschieb den Termin Friseur auf Donnerstag', 'jeden Montag 9 Uhr Teamrunde bis 31.3.', 'Teamrunde am Montag fällt aus', 'erledige Angebot Brandt', 'bereite den Call mit Brandt vor', 'mindmap aus der Messe', 'mindmap aus meinen Aufgaben', 'was hab ich verpasst?', 'wen sollte ich mal wieder anrufen?', 'neuer Kontakt Peter Lang von Lang GmbH']],
    ['Ebenfalls', ['wochenrückblick', 'schreib eine Nachfass-Mail an Brandt', 'jeden Montag um 9 Teammeeting', 'Geburtstag von Mira am 5.3.', 'aufgabe Angebot prüfen für Sara', 'erinnere mich in 2 Stunden an den Anruf', 'drucke die Messe', 'zurück']],
    ['Notieren', ['notiz: Angebot bis Freitag schicken', 'mach drei gelbe Zettel mit meinen Aufgaben für heute', 'aufgabe Rechnung prüfen bis morgen', 'erinnere mich morgen um 9 an das Angebot', 'termin Zahnarzt am 3.1. um 10']],
    ['Ordnen', ['mindmap zu Nordwerk', 'mindmap Urlaub: Strand, Packliste, Budget', 'räum auf', 'bereich Kunde Wolf', 'häng die Notiz an Kunde Nordwerk › Angebote', 'verknüpfe Idee mit Messe', 'kleb Erledigt-Sticker auf Messe']],
    ['Finden', ['was steht heute an', 'wer ist Winkler', 'wann habe ich Brandt kennengelernt', 'kontakte von der Messe', 'was hängt mit Nordwerk zusammen', 'zeig alles']],
    ['Bereiche', ['fass die Messe zusammen', 'fasse meine Notizen zusammen', 'zeig mir alle Mindmaps', 'Messe morgen als Start', 'gast-link für Messe 7 tage', 'übergib Messe bis 31.12. an Sara']],
    ['Rechnen', ['19% von 2400', '2400 netto in brutto', 'wie viele tage bis 31.12.', '12 km in m']],
    ['Einstellen', ['ab 19 uhr keine meldungen', 'zeig mir immer den erweiterten Rechner', 'sag mir bescheid wenn Winkler schreibt', 'dunkler modus', 'raster kästchen', 'timer 25 minuten', 'fokus regen']]
  ];
  return '<p class="muted">Schreib oder sprich ganz normal. Mehrere Befehle gehen mit „und dann“. „Das“ meint das zuletzt Genannte. Wenn etwas unklar ist, frage ich nach, statt zu raten. Mit „:“ davor rufst du Werkzeuge auf, statt etwas zu suchen.</p>' +
    g.map(function (x) { return '<div class="sec"><h4>' + x[0] + '</h4>' + x[1].map(function (c) { return '<button type="button" class="linkrow" data-run="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>'; }).join('') +
    '<p class="fine">Die KI arbeitet nur mit deinen Daten in ORDO, ohne Internet und ohne fremde KI.</p>';
}