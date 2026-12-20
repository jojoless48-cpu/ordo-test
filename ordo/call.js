/* ORDO Testversion · Call: nur der Call ist sichtbar, alles andere hinter einem Punkt */
'use strict';

var CS = null, callIdle;
function openCall(contact) {
  closePanel(); closeItemMenu();
  var fr = contact ? null : (S.items.find(function (i) { return i.type === 'frame' && /meeting/i.test(i.title); }) || null);
  var people = contact ? [contact.name] : ['Max Brandt', 'Sara Kühn'];
  CS = { frame: fr, title: contact ? 'Call mit ' + contact.name : (fr ? fr.title : 'Call'), people: people, mic: true, cam: false, hand: false, tab: 'people', open: false,
    chat: [], notes: fr ? S.items.filter(function (i) { return i.parent === fr.id && i.type === 'sticky'; }).map(function (n) { return { who: 'vorbereitet', t: n.text }; }) : [],
    allowPins: true, requests: [], ai: null, consent: null, person: null, started: Date.now(), stream: null, unread: 0, waiting: [] };
  $('#call').hidden = false; document.body.classList.add('in-call');
  renderCall();
  addLog('Call', 'Gestartet: ' + CS.title, true);
  CS.timers = [
    setTimeout(function () { if (!CS) return; CS.requests.push({ id: 'ai', t: 'Tim Becker kann nicht teilnehmen und fragt, ob seine KI mithören und Notizen machen darf.', kind: 'ai' }); ping(); }, 2500),
    setTimeout(function () { if (!CS) return; CS.requests.push({ id: 'join', t: 'Jonas Winkler wartet im Vorraum.', kind: 'join' }); ping(); }, 6000),
    setTimeout(function () { if (!CS) return; CS.chat.push({ who: CS.people[0], t: 'Hallo zusammen, ich teile gleich die Preisliste.' }); if (!CS.open || CS.tab !== 'chat') CS.unread++; ping(); }, 4200),
    setTimeout(function () { if (!CS || !CS.allowPins) return; CS.notes.push({ who: CS.people[0], t: 'Preisliste bis Freitag schicken' }); ping(); }, 9000)
  ];
}
function ping() { if (!CS) return; renderCall(); var d = $('#callDot'); if (d) { d.classList.remove('ping'); void d.offsetWidth; d.classList.add('ping'); } }
function callTime() { var s = Math.floor((Date.now() - CS.started) / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
function renderCall() {
  if (!CS) return;
  var c = CS, aiOn = c.ai && c.ai.on;
  var tiles = ['Du'].concat(c.people).concat(aiOn ? ['KI-Vertretung von Tim'] : []);
  var stage = c.share && c.frame
    ? '<div class="share-stage"><p class="eyebrow">Geteilt · ' + esc(c.frame.title) + '</p><div class="share-grid">' + S.items.filter(function (i) { return i.parent === c.frame.id; }).map(function (i) { return '<div class="share-it">' + esc(headingOf(i)) + '</div>'; }).join('') + c.notes.filter(function (n) { return n.who !== 'vorbereitet'; }).map(function (n) { return '<div class="share-it pin"><small>' + esc(n.who) + '</small>' + esc(n.t) + '</div>'; }).join('') + '</div></div>'
    : '<div class="tiles t' + Math.min(tiles.length, 4) + '">' + tiles.map(function (n) { var me = n === 'Du'; return '<div class="tile' + (me && c.cam ? ' cam' : '') + (n.indexOf('KI') === 0 ? ' ai' : '') + '" data-who="' + esc(n) + '">' + (me && c.cam ? '<video id="selfVid" autoplay muted playsinline></video>' : '<span class="tile-n">' + esc(n.indexOf('KI') === 0 ? 'KI' : initials(n === 'Du' ? S.card.name : n)) + '</span>') + '<span class="tile-l">' + esc(n) + (me && !c.mic ? ' · stumm' : '') + (me && c.hand ? ' · Hand' : '') + '</span></div>'; }).join('') + '</div>';
  var badge = c.requests.length + c.unread;
  $('#call').innerHTML =
    '<div class="call-stage">' + stage + '</div>' +
    '<div class="call-head"><span>' + esc(c.title) + '</span><span class="ct" id="callT">' + callTime() + '</span>' + (aiOn ? '<span class="ai-note">KI-Vertretung hört mit</span>' : '') + '</div>' +
    '<button type="button" class="call-dot' + (badge ? ' has' : '') + '" id="callDot" aria-label="Übersicht" aria-expanded="' + c.open + '"><i></i></button>' +
    '<aside class="call-side' + (c.open ? ' open' : '') + '" id="callSide">' + callSide() + '</aside>' +
    '<div class="call-bar" id="callBar">' +
    '<button type="button" class="cb' + (c.mic ? '' : ' off') + '" data-c="mic">' + (c.mic ? 'Mikro an' : 'Stumm') + '</button>' +
    '<button type="button" class="cb' + (c.cam ? '' : ' off') + '" data-c="cam">' + (c.cam ? 'Kamera an' : 'Kamera aus') + '</button>' +
    (c.frame ? '<button type="button" class="cb' + (c.share ? ' on' : '') + '" data-c="share">' + (c.share ? 'Teilen beenden' : 'Bereich teilen') + '</button>' : '<button type="button" class="cb" data-c="pick">Bereich teilen</button>') +
    '<button type="button" class="cb' + (c.hand ? ' on' : '') + '" data-c="hand">Hand</button>' +
    '<button type="button" class="cb end" data-c="end">Beenden</button></div>';
  if (c.cam && c.stream) { var v = $('#selfVid'); if (v) v.srcObject = c.stream; }
  wakeBar();
}
function callSide() {
  var c = CS, tabs = [['people', 'Teilnehmende'], ['chat', 'Chat' + (c.unread ? ' ·' + c.unread : '')], ['req', 'Anfragen' + (c.requests.length ? ' ·' + c.requests.length : '')], ['pins', 'Mitmachen'], ['info', 'Info']];
  var h = '<div class="ctabs">' + tabs.map(function (t) { return '<button type="button" data-ctab="' + t[0] + '" class="' + (c.tab === t[0] ? 'is-on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><div class="cbody">';
  if (c.tab === 'people') {
    h += ['Du (Host)'].concat(c.people).concat(c.ai && c.ai.on ? ['KI-Vertretung von Tim'] : []).map(function (n) { return '<button type="button" class="pp" data-cp="' + esc(n) + '"><span>' + esc(n) + '</span>' + (n.indexOf('KI') === 0 ? '<small>hört im Auftrag, keine Kamerabilder</small>' : '') + '</button>'; }).join('');
    if (c.person) h += personCard(c.person);
    else h += '<p class="fine">Klick auf eine Person zeigt, was du über sie weißt. Nur du siehst das.</p>';
  } else if (c.tab === 'chat') {
    c.unread = 0;
    h += '<div class="chat">' + (c.chat.length ? c.chat.map(function (m) { return '<p class="cm' + (m.who === 'Du' ? ' me' : '') + '"><small>' + esc(m.who) + '</small>' + esc(m.t) + '</p>'; }).join('') : '<p class="fine">Noch keine Nachrichten.</p>') + '</div><form data-cchat="1" class="cform"><input name="m" placeholder="Nachricht an alle" aria-label="Nachricht"><button type="submit" class="mini">Senden</button></form>';
  } else if (c.tab === 'req') {
    h += c.requests.length ? c.requests.map(function (r) {
      if (r.kind === 'ai') return '<div class="req"><p>' + esc(r.t) + '</p><label class="check"><input type="checkbox" name="aiNotes" checked> Notizen</label><label class="check"><input type="checkbox" name="aiShots"> Screenshots vom geteilten Bereich</label><label class="check"><input type="checkbox" name="aiSum" checked> Zusammenfassung</label><div class="acts sm"><button type="button" data-creq="ai-yes">Erlauben</button><button type="button" data-creq="ai-no">Ablehnen</button></div></div>';
      return '<div class="req"><p>' + esc(r.t) + '</p><div class="acts sm"><button type="button" data-creq="join-yes">Reinlassen</button><button type="button" data-creq="join-no">Ablehnen</button></div></div>';
    }).join('') : '<p class="fine">Keine offenen Anfragen.</p>';
  } else if (c.tab === 'pins') {
    h += '<label class="check"><input type="checkbox" data-callow="1"' + (c.allowPins ? ' checked' : '') + '> Teilnehmende dürfen anpinnen</label>' +
      '<div class="pins">' + c.notes.map(function (n) { return '<p class="pin-n"><small>' + esc(n.who) + '</small>' + esc(n.t) + '</p>'; }).join('') + '</div><form data-cpin="1" class="cform"><input name="m" placeholder="Anmerkung anpinnen" aria-label="Anmerkung"><button type="submit" class="mini">Pinnen</button></form><p class="fine">Alles hier bleibt nach dem Call im Bereich erhalten.</p>';
  } else if (c.tab === 'info') {
    h += '<div class="kv"><span>Dauer</span><span>' + callTime() + '</span></div><div class="kv"><span>Verschlüsselung</span><span>Ende-zu-Ende (simuliert)</span></div>' +
      (c.ai ? '<div class="kv"><span>KI-Vertretung</span><span>' + (c.ai.on ? 'aktiv: ' + c.ai.scope.join(', ') : 'beendet') + '</span></div>' + (c.ai.on ? '<div class="acts sm"><button type="button" data-cobj="1">Ich widerspreche</button></div>' : '') : '') +
      '<div class="sec"><h4>Zusammenfassung</h4>' + (c.consent === null ? '<p class="fine">Nur wenn alle zustimmen. Heimliches Mitschneiden ist in Deutschland strafbar.</p><button type="button" class="btn btn-ghost btn-s" data-cconsent="1">Alle um Zustimmung bitten</button>' : c.consent.map(function (x) { return '<div class="kv"><span>' + esc(x.n) + '</span><span>' + (x.ok == null ? 'fragt …' : x.ok ? 'stimmt zu' : 'lehnt ab') + '</span></div>'; }).join('')) + '</div>';
  }
  return h + '</div>';
}
function personCard(name) {
  var c = S.contacts.find(function (x) { return x.name === name; });
  if (!c) return '<div class="prof"><p class="fine">Zu ' + esc(name) + ' gibt es noch keinen Kontakt.</p></div>';
  var enc = encounters(c).slice(-3).reverse();
  return '<div class="prof"><h4>' + esc(c.name) + '</h4><p class="fine">' + esc([c.role, c.firm].filter(Boolean).join(' · ')) + '</p><div class="kv"><span>Kennengelernt</span><span>' + fmtDay(c.date) + (c.event ? ' · ' + esc(c.event) : '') + '</span></div>' +
    (enc.length ? '<p class="eyebrow">Letzte Begegnungen</p>' + enc.map(function (n) { return '<p class="pin-n"><small>' + esc(n.d) + '</small>' + esc(n.t) + '</p>'; }).join('') : '') +
    '<form data-cpnote="' + c.id + '" class="cform"><input name="m" placeholder="Notiz zu ' + esc(c.name.split(' ').slice(-1)[0]) + '" aria-label="Notiz"><button type="submit" class="mini">Merken</button></form></div>';
}
function wakeBar() { var b = $('#callBar'); if (!b) return; b.classList.add('show'); $('#call').classList.add('awake'); clearTimeout(callIdle); callIdle = setTimeout(function () { if ($('#callBar')) $('#callBar').classList.remove('show'); $('#call').classList.remove('awake'); }, 2600); }
$('#call').addEventListener('pointermove', wakeBar);
$('#call').addEventListener('pointerdown', wakeBar);
setInterval(function () { if (CS) { var t = $('#callT'); if (t) t.textContent = callTime(); } }, 1000);
$('#call').addEventListener('pointerover', function (e) { if (!CS || CS.open || e.pointerType !== 'mouse') return; if (e.target.closest('#callDot')) { CS.open = true; renderCall(); } });
$('#call').addEventListener('click', function (e) {
  if (!CS) return;
  var b, c = CS;
  if (e.target.closest('#callDot')) { c.open = !c.open; renderCall(); return; }
  if (c.open && !e.target.closest('#callSide') && !e.target.closest('#callBar')) { c.open = false; renderCall(); return; }
  if ((b = e.target.closest('[data-ctab]'))) { c.tab = b.dataset.ctab; renderCall(); return; }
  if ((b = e.target.closest('[data-cp]'))) { var n = b.dataset.cp.replace(' (Host)', ''); c.person = n === 'Du' ? null : n; renderCall(); return; }
  if ((b = e.target.closest('[data-c]'))) {
    var a = b.dataset.c;
    if (a === 'mic') c.mic = !c.mic;
    if (a === 'hand') { c.hand = !c.hand; if (c.hand) setTimeout(function () { if (CS && CS.hand) { CS.chat.push({ who: CS.people[0], t: 'Du hast die Hand gehoben, sag gern was.' }); CS.unread++; ping(); } }, 1500); }
    if (a === 'share') c.share = !c.share;
    if (a === 'pick') { var frs = S.items.filter(function (i) { return i.type === 'frame'; }); dialog('Welchen Bereich teilen?', '<label class="field"><select name="f">' + frs.map(function (f) { return '<option value="' + f.id + '">' + esc(f.title) + '</option>'; }).join('') + '</select></label><p class="fine">Statt des Bildschirms siehst du nur diesen Ausschnitt. Live Hineingezogenes erscheint sofort.</p>', [{ label: 'Abbrechen', value: null }, { label: 'Teilen', value: 1, dark: true }]).then(function (r) { if (r && CS) { CS.frame = byId(r.f.f); CS.share = true; renderCall(); } }); return; }
    if (a === 'cam') {
      if (c.cam) { c.cam = false; if (c.stream) c.stream.getTracks().forEach(function (t) { t.stop(); }); c.stream = null; }
      else if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ video: true, audio: false }).then(function (s) { if (!CS) { s.getTracks().forEach(function (t) { t.stop(); }); return; } CS.stream = s; CS.cam = true; renderCall(); }).catch(function () { toast('Kamera nicht erlaubt oder nicht vorhanden. Das Bild bliebe nur auf deinem Gerät.'); });
        return;
      } else toast('Keine Kamera verfügbar.');
    }
    if (a === 'end') { endCall(); return; }
    renderCall(); return;
  }
  if ((b = e.target.closest('[data-creq]'))) {
    var v = b.dataset.creq;
    if (v === 'ai-yes') { var box = b.closest('.req'), scope = []; if (box.querySelector('[name=aiNotes]').checked) scope.push('Notizen'); if (box.querySelector('[name=aiShots]').checked) scope.push('Screenshots (ohne Kameras)'); if (box.querySelector('[name=aiSum]').checked) scope.push('Zusammenfassung'); c.ai = { on: true, scope: scope }; addLog('KI-Vertretung', 'Host erlaubt: ' + scope.join(', '), true); toast('Alle sehen jetzt: Die KI von Tim hört im Auftrag mit. Jeder kann widersprechen.'); }
    if (v === 'ai-no') addLog('KI-Vertretung', 'Host lehnt ab', false);
    if (v === 'join-yes') { c.people.push('Jonas Winkler'); addLog('Call', 'Jonas Winkler eingelassen', true); }
    c.requests = c.requests.filter(function (r) { return r.kind !== v.split('-')[0]; });
    renderCall(); return;
  }
  if (e.target.closest('[data-cobj]')) { c.ai.on = false; addLog('KI-Vertretung', 'Widerspruch, sofort beendet. Nichts gespeichert.', false); toast('Widersprochen. Die KI-Vertretung ist beendet, nichts wurde gespeichert.'); renderCall(); return; }
  if (e.target.closest('[data-cconsent]')) {
    c.consent = c.people.map(function (n) { return { n: n, ok: null }; }); renderCall();
    c.consent.forEach(function (x, i) { setTimeout(function () { if (!CS) return; x.ok = true; renderCall(); if (CS.consent.every(function (y) { return y.ok; })) toast('Alle haben zugestimmt. Am Ende entsteht eine Zusammenfassung, nur für Zustimmende.'); }, 900 + i * 900); });
    addLog('Call', 'Zustimmung zur Zusammenfassung angefragt', true); return;
  }
});
$('#call').addEventListener('change', function (e) { if (e.target.dataset.callow != null && CS) { CS.allowPins = e.target.checked; CS.chat.push({ who: 'ORDO', t: CS.allowPins ? 'Anpinnen ist wieder erlaubt.' : 'Anpinnen ist pausiert.' }); renderCall(); } });
$('#call').addEventListener('submit', function (e) {
  e.preventDefault(); if (!CS) return;
  var f = e.target, v = (f.m && f.m.value || '').trim(); if (!v) return;
  if (f.dataset.cchat) { CS.chat.push({ who: 'Du', t: v }); setTimeout(function () { if (CS) { CS.chat.push({ who: CS.people[CS.people.length > 1 ? 1 : 0], t: /\?$/.test(v) ? 'Gute Frage, schauen wir uns gleich an.' : 'Passt.' }); if (CS.tab !== 'chat' || !CS.open) CS.unread++; ping(); } }, 1600); }
  if (f.dataset.cpin) CS.notes.push({ who: 'Du', t: v });
  if (f.dataset.cpnote) { var c = S.contacts.find(function (x) { return x.id === f.dataset.cpnote; }); c.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: v + ' (im Call)' }); c.last = isoDay(); save(); CS.notes.push({ who: 'Du über ' + c.name, t: v }); toast('Beim Kontakt und im Call gemerkt.'); }
  renderCall();
  var inp = $('#call form input'); if (inp) inp.focus();
});
function endCall() {
  var c = CS; if (!c) return;
  (c.timers || []).forEach(clearTimeout);
  if (c.stream) c.stream.getTracks().forEach(function (t) { t.stop(); });
  var day = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  var f = c.frame && /meeting/i.test(c.frame.title) ? c.frame : null;
  if (!f) { f = { id: uid(), type: 'frame', w: 600, h: 360, title: 'Call ' + day + (c.people.length === 1 ? ' · ' + c.people[0] : ''), collapsed: true, grid: 'none', vis: 'Team' }; var cc = viewCenter(); f.x = Math.round(cc.x + 200); f.y = Math.round(cc.y + 200); S.items.push(f); render(); settle(f); }
  f.people = c.people.slice();
  var have = S.items.filter(function (i) { return i.parent === f.id && i.type === 'sticky'; }).map(function (i) { return i.text; });
  var x = f.x + 28, y = f.y + 40;
  c.notes.filter(function (n) { return n.who !== 'vorbereitet' && have.indexOf((n.who === 'Du' ? '' : 'Anmerkung (' + n.who + '): ') + n.t) < 0; }).forEach(function (n, i) {
    S.items.push({ id: uid(), type: 'sticky', parent: f.id, x: x + (i % 3) * 200, y: y + 150 + Math.floor(i / 3) * 140, w: 180, color: ['sand', 'sky', 'sage'][i % 3], text: (n.who === 'Du' ? '' : 'Anmerkung (' + n.who + '): ') + n.t, vis: 'Team' });
  });
  if (c.chat.length) S.items.push({ id: uid(), type: 'sticky', parent: f.id, x: f.x + f.w - 230, y: y, w: 200, color: 'paper', text: 'Chat:\n' + c.chat.slice(-6).map(function (m) { return m.who + ': ' + m.t; }).join('\n'), vis: 'Team' });
  var ok = c.consent && c.consent.every(function (z) { return z.ok; });
  if (ok || (c.ai && c.ai.on && c.ai.scope.indexOf('Zusammenfassung') >= 0 && ok)) f.summary = 'Call ' + day + ' mit ' + c.people.join(', ') + ' (' + callTime() + '). ' + (c.notes.length ? 'Punkte: ' + c.notes.map(function (n) { return n.t; }).slice(0, 4).join('; ') + '.' : '') + (c.chat.length ? ' ' + c.chat.length + ' Chat-Nachrichten.' : '');
  render(); S.items.filter(function (i) { return i.parent === f.id; }).forEach(function (i) { settle(i); });
  addLog('Call', 'Beendet: ' + c.title + (f.summary ? ' (mit Zusammenfassung)' : ''), true);
  CS = null; $('#call').hidden = true; $('#call').innerHTML = ''; document.body.classList.remove('in-call'); save();
  var first = S.contacts.find(function (x) { return x.name === c.people[0]; });
  toast('Call beendet. Alles liegt im Bereich „' + f.title + '“' + (f.summary ? ', mit Zusammenfassung.' : '.'), first ? { label: 'Notiz zu ' + first.name.split(' ').slice(-1)[0], ms: 9000, act: function () { askText('Notiz zu ' + first.name, '', 'Was war wichtig?').then(function (v) { if (v) { first.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: v + ' (nach dem Call)' }); first.last = isoDay(); save(); toast('Bei ' + first.name + ' gemerkt.'); } }); } } : { label: 'Ansehen', act: function () { flyToItem(f); } });
}
