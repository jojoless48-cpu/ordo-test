/* ORDO Testversion · Snipping-Tool (Ausschnitt) und Teamflächen
   - Ausschnitt: „:ausschnitt“ / „:snip“ (= Markieren) oder im Call „Ausschnitt teilen“. Neue Aktionen in der Leiste:
     „Im Call teilen“ und „Zur Teamfläche“.
   - Teamfläche: ein Bereich, den der Host mit anderen teilt. Mitglieder (ORDO-Nutzer) legen die Fläche auf ihr eigenes
     Whiteboard, Gäste kommen ohne Konto per Link/Code auf meet.html und sehen NUR diese Fläche. Alle arbeiten live mit.
   - Echtzeit in der Testversion: BroadcastChannel zwischen Browser-Tabs (Host-Tab muss offen sein, er ersetzt den Server).
     In der richtigen App: Server/Echtzeit-Dienst (z. B. WebSocket-Raum je Teamfläche). Nichts verlässt den Account ohne Schleuse. */
'use strict';

var TEAMCH = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ordo-team') : null;
var TEAMLIVE = {}; /* gid -> { code, name, ok (zugelassen), seen } */
function teamCode() { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = ''; for (var i = 0; i < 9; i++) s += a[Math.floor(Math.random() * a.length)]; return s.slice(0, 3) + '-' + s.slice(3, 6) + '-' + s.slice(6); }
function teamFrames() { return S.items.filter(function (i) { return i.type === 'frame' && i.team; }); }
function teamByCode(code) { code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return teamFrames().find(function (f) { return f.team.code.replace(/-/g, '') === code; }); }
function teamLink(f) { return new URL('meet.html?code=' + f.team.code, location.href.split('?')[0].split('#')[0]).href; }
function liveGuests(f) { return Object.keys(TEAMLIVE).filter(function (g) { return TEAMLIVE[g].code === f.team.code && TEAMLIVE[g].ok; }).map(function (g) { return TEAMLIVE[g]; }); }

/* ---------------- Ausschnitt → Bereich ---------------- */
function frameFromRect(R, ids, title) {
  var f = { id: uid(), type: 'frame', x: R.x, y: R.y + 36, w: Math.max(260, R.w), h: Math.max(180, R.h - 36), title: String(title).slice(0, 60), collapsed: false, pinned: true, grid: 'none', vis: 'Nur ich', created: Date.now() };
  (ids || []).forEach(function (id) { var it = byId(id); if (it && it.type !== 'frame') it.parent = f.id; });
  S.items.push(f); render(); settle(f); save(); return f;
}

/* ---------------- Teamfläche anlegen und verwalten ---------------- */
/* f.team = { code, wait (Gäste erst reinlassen), guestsEdit (Gäste dürfen mitschreiben), members: [{ id, name, kind: 'mitglied'|'gast', state: 'eingeladen'|'dabei', at }] } */
function makeTeam(f) {
  if (f.team) { teamDialog(f); return; }
  f.team = { code: teamCode(), wait: true, guestsEdit: true, members: [] }; f.vis = 'Team';
  save(); render(); addLog('Teamfläche (lokal)', 'Angelegt: ' + f.title, true);
  toast('„' + f.title + '“ ist jetzt eine Teamfläche. Lade Mitglieder oder Gäste ein.', { act: undo });
  teamDialog(f);
}
function teamDialog(f) {
  var t = f.team, live = liveGuests(f);
  var rows = t.members.map(function (m) { return '<li class="li"><span class="nm">' + esc(m.name) + '</span><span class="sub">' + (m.kind === 'gast' ? 'Gast per Link' : 'Mitglied') + ' · ' + (m.state === 'dabei' ? 'dabei' : 'eingeladen') + '</span><button type="button" class="mini" data-tmdel="' + m.id + '">Entfernen</button></li>'; }).join('') +
    live.filter(function (g) { return !t.members.some(function (m) { return m.name === g.name && m.kind === 'gast'; }); }).map(function (g) { return '<li class="li"><span class="nm">' + esc(g.name) + '</span><span class="sub">Gast · gerade online</span></li>'; }).join('');
  dialog('Teamfläche „' + f.title + '“', '<p class="muted">Alle Eingeladenen sehen nur diese Fläche, sonst nichts von deinem Whiteboard.</p>' +
    '<ul class="list">' + (rows || '<li class="empty">Noch niemand eingeladen.</li>') + '</ul>' +
    '<div class="btn-row"><button type="button" class="btn btn-ghost btn-s" data-tminv="mitglied">Mitglied einladen …</button><button type="button" class="btn btn-ghost btn-s" data-tminv="gast">Gast-Link …</button></div>' +
    '<label class="tgl"><input type="checkbox" data-tmset="wait"' + (t.wait ? ' checked' : '') + '> Gäste erst reinlassen (Wartebereich)</label><br><label class="tgl"><input type="checkbox" data-tmset="guestsEdit"' + (t.guestsEdit ? ' checked' : '') + '> Gäste dürfen mitschreiben</label>' +
    '<p class="fine">Code: <b class="mono">' + esc(t.code) + '</b> · ' + plural(live.length, 'Gast', 'Gäste') + ' online</p>',
    [{ label: 'Teamfläche auflösen', value: 'off' }, { label: 'Fertig', value: 'ok', dark: true }]).then(function (r) {
    if (r && r.v === 'off') confirmDlg('Teamfläche auflösen?', 'Alle Eingeladenen verlieren sofort den Zugriff. Die Fläche bleibt bei dir.', 'Auflösen').then(function (ok) { if (!ok) return; var code = t.code; delete f.team; f.vis = 'Nur ich'; teamSend({ t: 'closed', code: code }); Object.keys(TEAMLIVE).forEach(function (g) { if (TEAMLIVE[g].code === code) delete TEAMLIVE[g]; }); save(); render(); toast('Teamfläche aufgelöst.', { act: undo }); });
  });
  var body = $('#dlgBody');
  body.onclick = function (e) {
    var b = e.target.closest('[data-tminv],[data-tmdel]'); if (!b) return;
    if (b.dataset.tmdel) { t.members = t.members.filter(function (m) { return m.id !== b.dataset.tmdel; }); teamSend({ t: 'closed', code: t.code, only: b.dataset.tmdel }); save(); teamDialog(f); return; }
    if (b.dataset.tminv === 'mitglied') inviteMember(f); else inviteGuest(f);
  };
  body.onchange = function (e) { var k = e.target.dataset.tmset; if (k) { t[k] = e.target.checked; save(true); teamBroadcast(f); } };
}
/* Mitglied: ORDO-Nutzer aus den Kontakten. Er bekommt die Fläche als Einladung und legt sie auf sein Whiteboard (simuliert). */
function inviteMember(f) {
  askText('Wen einladen?', '', 'Name aus deinen Kontakten').then(function (q) {
    if (!q) return; var c = contactByName(q), name = c ? c.name : q.trim();
    openGate({ title: 'Teamfläche teilen', what: 'Teamfläche „' + f.title + '“ mit ' + plural(S.items.filter(function (i) { return i.parent === f.id; }).length, 'Objekt', 'Objekten') + ', live bearbeitbar', dest: 'ORDO-Team', who: name, notIn: 'Nichts außerhalb dieser Fläche: keine Kontakte, keine anderen Bereiche, kein Archiv.',
      okMsg: 'Einladung an ' + name + ' freigegeben. (Testversion: Annahme simuliert)',
      onYes: function () {
        var m = { id: uid(), name: name, kind: 'mitglied', state: 'eingeladen', at: isoDay() }; f.team.members.push(m); save(); render();
        setTimeout(function () { if (!f.team || f.team.members.indexOf(m) < 0) return; m.state = 'dabei'; save(true); render(); toast(name + ' hat die Teamfläche „' + f.title + '“ auf sein Whiteboard gelegt.'); }, 2500);
      } });
  });
}
/* Gast: ohne Konto, per Link oder Code auf meet.html, sieht nur diese Fläche */
function inviteGuest(f) {
  askText('Name des Gasts (optional)', '', 'z. B. Agentur Müller').then(function (name) {
    if (name == null) return; name = String(name).trim() || 'Gast';
    openGate({ title: 'Gast-Link für „' + f.title + '“', what: 'Link und Code, mit denen ' + name + ' ohne Konto nur diese Teamfläche öffnen kann', dest: 'Gast-Link', who: name + ' (jeder mit Link und Code)', until: 'bis du die Teamfläche auflöst oder den Gast entfernst', notIn: 'Nichts außerhalb dieser Fläche. ' + (f.team.wait ? 'Du lässt jeden Gast einzeln rein.' : 'Ohne Wartebereich.'),
      okMsg: 'Gast-Link erstellt.',
      onYes: function () {
        f.team.members.push({ id: uid(), name: name, kind: 'gast', state: 'eingeladen', at: isoDay() }); save();
        var link = teamLink(f);
        dialog('Gast-Link', '<p class="muted">Schick den Link oder den Code. Gäste öffnen ihn im Browser, ohne Anmeldung.</p><label class="field">Link<input readonly value="' + esc(link) + '" data-tmlink="1"></label><p>Code: <b class="mono">' + esc(f.team.code) + '</b></p><p class="fine">Testversion: Der Gast-Link funktioniert in einem zweiten Tab desselben Browsers, solange dieser Tab offen ist.</p>',
          [{ label: 'Gast-Seite öffnen', value: 'open' }, { label: 'Link kopieren', value: 'copy', dark: true }]).then(function (r) {
          if (r && r.v === 'copy') { try { navigator.clipboard.writeText(link); toast('Link kopiert.'); } catch (e) { toast('Kopieren nicht möglich, bitte markieren.'); } }
          if (r && r.v === 'open') window.open(link, '_blank');
        });
      } });
  });
}

/* ---------------- Echtzeit mit Gästen (BroadcastChannel) ---------------- */
function teamSend(m) { if (TEAMCH) TEAMCH.postMessage(m); }
function teamSnap(f) {
  return { title: f.title, w: f.w, h: f.h, edit: !!f.team.guestsEdit, members: f.team.members.filter(function (m) { return m.state === 'dabei'; }).map(function (m) { return m.name; }).concat(liveGuests(f).map(function (g) { return g.name + ' (Gast)'; })), host: S.card && S.card.name || 'Host',
    items: S.items.filter(function (i) { return i.parent === f.id && !isHidden(i); }).map(function (i) { var b = boxOf(i) || { w: 200, h: 80 }; return { id: i.id, type: i.type, x: i.x - f.x, y: i.y - f.y, w: b.w, h: b.h, text: i.type === 'sticky' || i.type === 'text' ? i.text : headingOf(i), color: i.color, tasks: i.type === 'tasks' ? (i.tasks || []).map(function (t) { return { t: t.t, d: !!t.d }; }) : null }; }) };
}
function teamBroadcast(f) { if (!f.team) return; Object.keys(TEAMLIVE).forEach(function (g) { var L = TEAMLIVE[g]; if (L.code === f.team.code && L.ok) teamSend({ t: 'snap', gid: g, snap: teamSnap(f) }); }); }
function teamBroadcastAll() { teamFrames().forEach(teamBroadcast); }
var teamSaveT; var save0team = save;
save = function (noUndo) { save0team(noUndo); clearTimeout(teamSaveT); teamSaveT = setTimeout(teamBroadcastAll, 120); };
function admit(gid, f) { var L = TEAMLIVE[gid]; if (!L) return; L.ok = true; addLog('Teamfläche', L.name + ' als Gast auf „' + f.title + '“', true); teamSend({ t: 'snap', gid: gid, snap: teamSnap(f) }); teamBroadcast(f); render(); }
if (TEAMCH) TEAMCH.onmessage = function (e) {
  var m = e.data || {}; if (!S || !m.t || m.t === 'snap' || m.t === 'wait' || m.t === 'deny' || m.t === 'closed') return;
  var L = TEAMLIVE[m.gid], f = teamByCode(m.code || (L && L.code));
  if (m.t === 'hello') {
    if (!f) { teamSend({ t: 'deny', gid: m.gid, why: 'Diesen Code gibt es nicht, oder die Teamfläche wurde aufgelöst.' }); return; }
    TEAMLIVE[m.gid] = { code: f.team.code, name: String(m.name || 'Gast').slice(0, 40), ok: false };
    if (!f.team.wait) { admit(m.gid, f); toast(TEAMLIVE[m.gid].name + ' ist als Gast auf „' + f.title + '“.'); return; }
    teamSend({ t: 'wait', gid: m.gid, title: f.title });
    toast(TEAMLIVE[m.gid].name + ' möchte als Gast auf „' + f.title + '“.', { label: 'Reinlassen', act: function () { admit(m.gid, f); }, ms: 20000 });
    return;
  }
  if (!L || !L.ok || !f) return;
  if (m.t === 'bye') { delete TEAMLIVE[m.gid]; teamBroadcast(f); render(); return; }
  if (!f.team.guestsEdit) return;
  if (m.t === 'add') { var n = { id: uid(), type: 'sticky', color: 'sky', text: String(m.text || '').slice(0, 1000) + '\n— ' + L.name, created: Date.now(), vis: 'Team' }; placeNew(n, { x: f.x + clamp(m.x || f.w / 2, 110, f.w - 110), y: f.y + clamp(m.y || f.h / 2, 70, f.h - 40) }, true); n.parent = f.id; save(true); }
  if (m.t === 'edit') { var it = byId(m.id); if (it && it.parent === f.id && it.type === 'sticky') { it.text = String(m.text).slice(0, 2000); renderOne(it); save(true); } }
  if (m.t === 'check') { var tl = byId(m.id); if (tl && tl.parent === f.id && tl.tasks && tl.tasks[m.i]) { tl.tasks[m.i].d = !!m.d; renderOne(tl); save(true); } }
  if (m.t === 'grow') { f.h += 240; render(); save(true); toast(L.name + ' hat die Teamfläche „' + f.title + '“ erweitert.'); }
};
window.addEventListener('beforeunload', function () { Object.keys(TEAMLIVE).forEach(function (g) { teamSend({ t: 'closed', code: TEAMLIVE[g].code }); }); });

/* ---------------- Darstellung: Kennzeichen am Bereich ---------------- */
var itemHTML0team = itemHTML;
itemHTML = function (it) {
  var h = itemHTML0team(it); if (it.type !== 'frame' || !it.team) return h;
  var on = it.team.members.filter(function (m) { return m.state === 'dabei'; }).map(function (m) { return m.name; }).concat(liveGuests(it).map(function (g) { return g.name; }));
  return h.replace('<button type="button" class="dot-btn"', '<button type="button" class="team-b" data-teamopen="' + it.id + '" title="Teamfläche verwalten">Team' + (on.length ? ' · ' + on.slice(0, 3).map(function (n) { return '<i class="av">' + esc(initials(n)) + '</i>'; }).join('') : '') + '</button><button type="button" class="dot-btn"');
};
document.addEventListener('click', function (e) { var b = e.target.closest('[data-teamopen]'); if (!b) return; e.stopPropagation(); e.preventDefault(); var f = byId(b.getAttribute('data-teamopen')); if (f) teamDialog(f); }, true);

/* Punkt-Menü eines Bereichs: „Zur Teamfläche machen“ */
var openItemMenu0team = openItemMenu;
openItemMenu = function (it, btn) { openItemMenu0team(it, btn); if (it.type === 'frame') $('#itemMenu').insertAdjacentHTML('afterbegin', '<button type="button" data-im="t-team">' + (it.team ? 'Teamfläche verwalten …' : 'Zur Teamfläche machen') + '</button>'); };
$('#itemMenu').addEventListener('click', function (e) { var b = e.target.closest('[data-im="t-team"]'); if (!b || !imItem) return; e.stopImmediatePropagation(); var it = imItem; closeItemMenu(); makeTeam(it); }, true);

/* ---------------- Ausschnitt-Leiste: neue Aktionen ---------------- */
var showMarkBar0 = showMarkBar;
showMarkBar = function (sx, sy, n) {
  showMarkBar0(sx, sy, n);
  markBar.querySelector('.mb-n').insertAdjacentHTML('afterend', '<button type="button" data-mk="callshare">' + (CS ? 'Im Call teilen' : 'In Call teilen …') + '</button><button type="button" data-mk="team">Zur Teamfläche</button>');
  var w = markBar.offsetWidth; markBar.style.left = clamp(sx - w, 10, innerWidth - w - 10) + 'px';
};
markBar.addEventListener('click', function (e) {
  var b = e.target.closest('[data-mk="callshare"],[data-mk="team"]'); if (!b || !markRect) return; e.stopImmediatePropagation();
  var a = b.getAttribute('data-mk'), R = markRect, ids = sel.slice(); hideMarkBar(); setTool('select');
  if (a === 'team') { askText('Name der Teamfläche', '', 'z. B. Projekt Nordwerk').then(function (t) { if (!t) return; makeTeam(frameFromRect(R, ids, t)); }); return; }
  shareSnipInCall(R, ids);
}, true);
function shareSnipInCall(R, ids) {
  var go = function () {
    var f = frameFromRect(R, ids, 'Geteilt ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
    if (!CS) (window.openCallSim || openCall)(); CS.frame = f; CS.share = true; $('#call').hidden = false; document.body.classList.add('in-call'); renderCall();
    toast('Ausschnitt wird im Call geteilt. Die Teilnehmenden sehen nur diesen Ausschnitt.');
  };
  openGate({ title: 'Ausschnitt im Call teilen', what: 'Ausschnitt mit ' + plural(ids.length, 'Objekt', 'Objekten') + (ids.length ? ': ' + ids.map(byId).filter(Boolean).slice(0, 4).map(headingOf).join(', ') : ''), dest: 'Call', who: CS ? CS.people.join(', ') : 'die Teilnehmenden des Calls', notIn: 'Nur dieser Ausschnitt, solange du teilst. Nichts außerhalb.', okMsg: 'Freigegeben.', onYes: go });
}

/* Im Call: „Ausschnitt teilen“ blendet den Call aus, man zieht einen Ausschnitt auf, „Im Call teilen“ bringt ihn zurück */
var renderCall0team = renderCall;
renderCall = function () { renderCall0team(); var bar = $('#callBar'); if (bar && !bar.querySelector('[data-c="snip"]')) bar.insertAdjacentHTML('afterbegin', '<button type="button" class="cb" data-c="snip">Ausschnitt teilen</button>'); };
$('#call').addEventListener('click', function (e) {
  var b = e.target.closest('[data-c="snip"]'); if (!b) return; e.stopImmediatePropagation();
  $('#call').hidden = true; document.body.classList.remove('in-call'); setTool('mark');
  toast('Zieh den Ausschnitt auf, den du teilen willst. Dann „Im Call teilen“.', { label: 'Zurück zum Call', act: function () { setTool('select'); $('#call').hidden = false; document.body.classList.add('in-call'); }, ms: 15000 });
}, true);

/* „:“-Befehle */
[['ausschneiden', ['snip', 'snipping', 'screenshot'], 'Ausschnitt aufziehen (teilen, Teamfläche, Startscreen …)', function () { setTool('mark'); }],
 ['teamflaeche', ['team', 'teamfläche', 'teams-fläche'], 'Teamflächen verwalten', function () { var fs = teamFrames(); if (!fs.length) { toast('Noch keine Teamfläche. Zieh mit „:ausschneiden“ einen Ausschnitt auf und wähle „Zur Teamfläche“.'); setTool('mark'); return; } if (fs.length === 1) { flyToItem(fs[0]); teamDialog(fs[0]); return; } askChoice('Welche Teamfläche?', '', fs.map(function (f) { return { label: f.title, run: function () { flyToItem(f); teamDialog(f); } }; })); }]
].forEach(function (c) { if (!COLON.some(function (x) { return x[0] === c[0]; })) COLON.push(c); });
