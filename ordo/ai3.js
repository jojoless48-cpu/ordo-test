/* ORDO Testversion · KI kann alles, was man auch von Hand kann
   Ergänzt aiPre(): Werkzeuge, Apps, Splitscreen, Widgets, Startscreen, Geräte, Einstellungen,
   Objekte, Kontakte, Meldungen, Archiv, Integrationen, Call, Karte, Einrichtung. */
'use strict';

function clickIn(root, re) { var b = $$('button', typeof root === 'string' ? $(root) : root).find(function (x) { return re.test(x.textContent.trim()); }); if (b) { b.click(); return true; } return false; }
function widgetOf(word) {
  var t = String(word || '').toLowerCase().replace(/^(den|die|das|mein|meine|meinen|dem)\s+/, '').replace(/[- ]?widget$/, '');
  var ty = /^(kalender|termine|heute|woche)$/.test(t) ? ['today', 'week'] : /^(aufgaben|aufgabenliste|todos)$/.test(t) ? ['tasks'] : /^(mail|mails|e-?mail|postfach)$/.test(t) ? ['mail'] : /^kontakte$/.test(t) ? ['contactsw'] : /^(rechner|taschenrechner)$/.test(t) ? ['calc'] : /^timer$/.test(t) ? ['timer'] : /^(fokus|fokus-töne)$/.test(t) ? ['focus'] : null;
  if (!ty) return null;
  var lr = lastRef && lastRef.kind === 'item' ? byId(lastRef.id) : null;
  if (lr && ty.indexOf(lr.type) >= 0) return lr;
  return S.items.find(function (i) { return ty.indexOf(i.type) >= 0; }) || null;
}
function resizeStep(it, up) {
  if (it.type === 'text' || it.type === 'node') { it.fs = clamp(Math.round((it.fs || (it.type === 'text' ? 24 : 16)) * (up ? 1.25 : 0.8)), 11, 120); }
  else { var cur = it.w || (itemEl(it.id) && itemEl(it.id).querySelector('.card, .note, .img, .file') || {}).offsetWidth || 240; it.w = clamp(Math.round(cur * (up ? 1.25 : 0.8)), 140, 900); if (it.type === 'sticky') it.h = Math.round(it.w * 0.62); }
  save(); renderOne(it); settle(it);
}
function typeAndRun(cmd, after) {
  var c = $('#cmd'), i = 0; c.value = ''; c.classList.add('typing');
  (function step() { c.value = cmd.slice(0, ++i); if (i < cmd.length) setTimeout(step, reduceMotion ? 0 : 42); else setTimeout(function () { c.value = ''; c.classList.remove('typing'); ai(cmd); if (after) after(); }, 380); })();
}

var aiPre2 = aiPre;
aiPre = function (raw, q) { return aiPre3(raw, q) || aiPre2(raw, q); };
function aiPre3(raw, q) {
  var m, it, c, w;
  // Werkzeuge
  if (/^(ich (will|möchte) )?(malen|zeichnen|stift)( an)?$|^(mal|zeichne) (was|etwas)$/.test(q)) { setTool('pen'); toast('Malen. Kurz: „:malen“. „Fertig“ oder Esc beendet.'); return true; }
  if (/^(radieren|radierer|radiergummi)( an)?$/.test(q)) { setTool('erase'); return true; }
  if (/^(verknüpfen|verbinden)$/.test(q)) { setTool('link'); toast('Erst ein Objekt, dann ein zweites anklicken. Kurz: „:verknüpfen“.'); return true; }
  if (/^(markieren|auswählen|(einen |ein )?(bereich|ausschnitt) (markieren|auswählen)|markier(e)? (einen |ein )?(bereich|ausschnitt))$/.test(q)) { setTool('mark'); toast('Zieh einen Rahmen um den Ausschnitt. Kurz: „:markieren“.'); return true; }
  if (/^(werkzeug aus|fertig|normal|auswahlmodus)$/.test(q) && tool !== 'select') { setTool('select'); return true; }
  if (/(doppelpunkt|:)-?befehle|befehle mit doppelpunkt/.test(q)) { cmdInput(':'); return true; }

  // Apps komplett öffnen
  if ((m = q.match(/^(?:öffne|zeig\w*|geh zu|wechsel\w* zu)\s+(?:mir\s+)?(?:den |die |das |meine?n? )?(kalender|termine|mails?|e-?mails?|postfach|posteingang|aufgaben(?:liste)?|todos)(?:\s+(?:groß|komplett|ganz|im vollbild))?$/)) || (m = q.match(/^(kalender|mails?|postfach|posteingang)$/))) {
    var a = /kalender|termine/.test(m[1]) ? 'kalender' : /mail|post/.test(m[1]) ? 'mail' : 'aufgaben'; openApp(a); return true;
  }
  if ((m = q.match(/^(monatsansicht|wochenansicht|tagesansicht|kalender (?:als |in der )?(monat|woche|tag)(?:sansicht)?)$/))) { var v = /monat/.test(q) ? 'monat' : /woche/.test(q) ? 'woche' : 'tag'; openApp('kalender', { view: v, day: isoDay() }); return true; }
  if ((m = q.match(/^(?:neue|schreib\w*)\s+(?:eine\s+)?(?:mail|e-mail)(?:\s+an\s+(.+?))?$/)) && !/nachfass|danke/.test(q)) { c = m[1] ? contactByName(m[1]) : null; composeMail({ to: c ? c.name : (m[1] || '') }); return true; }
  if (/^(lies|zeig\w*)\s+(mir\s+)?(meine\s+)?(neuen |ungelesenen )?mails?$|^(gibt es )?neue mails$|^was steht in meinen mails$/.test(q)) {
    seedMail(); var un = S.mail.filter(function (x) { return x.box === 'in' && !x.read; });
    toast(un.length ? plural(un.length, 'ungelesene Mail', 'ungelesene Mails') + ': ' + un.slice(0, 3).map(function (x) { return x.from.replace(/^Dr\.\s*/, '') + ' – ' + x.sub; }).join(' · ') : 'Keine ungelesenen Mails.', { label: 'Öffnen', act: function () { openApp('mail'); }, ms: 11000 }); return true;
  }
  if (/^(schließ|schließe|beende)\w*\s+(den |die |das )?(kalender|mail|aufgaben|app|vollbild|ansicht)$/.test(q) && AV.app) { closeApp(); return true; }

  // Splitscreen
  if (/^(beende|schließ\w*|aus)\s*(den\s+)?(split\s?screen|splitscreen|geteilten bildschirm)|^(split\s?screen|split) (aus|beenden|schließen)$/.test(q)) { if (SP) closeSplit(); else toast('Es ist kein Splitscreen offen.'); return true; }
  if ((m = q.match(/(?:split\s?screen|geteilte[nr]? bildschirm|teile den bildschirm|zwei stellen|nebeneinander)(?:\s+(?:mit|für|von|und))?\s*(?:der |dem |den |die |das )?(.*)$/)) && !/^(teile|teil)\s+(?!den bildschirm)/.test(q)) { splitCmd(m[1]); return true; }
  if ((m = q.match(/^(?:öffne|zeig\w*)\s+(.+?)\s+(?:daneben|nebenan|im splitscreen|neben dem whiteboard)$/))) { splitCmd(m[1]); return true; }

  // Widgets
  if (/^(neues |ein |)widget( hinzufügen| anlegen| erstellen)?$|^widgets$|^widget-galerie$/.test(q)) { openWidgetGallery(); return true; }
  if ((m = q.match(/^(?:mach|mache|erstell\w*|leg\w*)\s+(?:mir\s+)?(?:ein\s+)?widget\s+(?:für|aus|zu|von)\s+(.+)$/)) || (m = q.match(/^widget\s+(?:für|aus|zu|von)\s+(.+)$/)) || (m = q.match(/^(?:mach|mache|leg\w*)\s+(?:mir\s+)?(.+?)\s+(?:als|zum|zu einem)\s+widget(?:\s+auf die startseite)?$/))) { widgetFor(cleanTerm(m[1])); return true; }
  if ((m = q.match(/^(?:pass|passe)\s+(?:den\s+|die\s+|das\s+)?(.+?)\s+an$/)) || (m = q.match(/^(.+?)\s+anpassen$/))) { w = widgetOf(m[1]) || itemByName(m[1]); if (w && WNAMES[w.type]) { openWidgetSettings(w); return true; } }
  if ((m = q.match(/(?:stell|stelle|schalte|zeig\w*)\s+(?:den\s+|im\s+)?kalender(?:-widget)?\s+(?:auf\s+)?(heute|tag|3 tage|drei tage|woche|monat)(?:\s+(?:an|um))?$/)) || (m = q.match(/^kalender(?:-widget)?\s+(?:auf\s+)?(heute|tag|3 tage|drei tage|woche|monat)$/))) {
    w = widgetOf('kalender') || placeNew({ id: uid(), type: 'today' }); w.opt = w.opt || {}; w.opt.view = { heute: 'heute', tag: 'heute', '3 tage': '3tage', 'drei tage': '3tage', woche: 'woche', monat: 'monat' }[m[1]]; if (w.type === 'week') w.type = 'today';
    save(); renderOne(w); settle(w); flyToItem(w); toast('Kalender-Widget zeigt jetzt: ' + m[1] + '.', { act: undo }); return true;
  }
  if ((m = q.match(/^(?:blende|zeig|zeige)\s+(?:die\s+)?erledigten?\s+(?:aufgaben\s+)?(aus|ein|an|wieder an)$/))) { w = widgetOf('aufgaben'); if (!w) { toast('Es gibt keine Aufgabenliste.'); return true; } w.opt = w.opt || {}; w.opt.hideDone = m[1] === 'aus'; save(); renderOne(w); toast(w.opt.hideDone ? 'Erledigte ausgeblendet.' : 'Erledigte werden wieder gezeigt.', { act: undo }); return true; }
  if ((m = q.match(/^(?:mach|mache)\s+(?:den\s+|die\s+|das\s+)?(.+?)\s+(größer|kleiner|breiter|schmaler)$/))) { it = widgetOf(m[1]) || itemByName(m[1]); if (!it || it.type === 'frame') { toast('Was soll ' + m[2] + ' werden?'); return true; } resizeStep(it, /größer|breiter/.test(m[2])); toast(headingOf(it) + ' ist jetzt ' + m[2] + '. An der Ecke ziehen geht auch.', { act: undo }); return true; }
  if ((m = q.match(/^(?:mach|mache|stell\w*)\s+(?:den\s+|die\s+|das\s+)?(.+?)\s+(getönt|dunkel|umriss|standard|schlicht)$/))) { it = widgetOf(m[1]); if (it) { it.opt = it.opt || {}; it.opt.style = { getönt: 'tint', dunkel: 'dark', umriss: 'line', standard: 'std', schlicht: 'line' }[m[2]]; save(); renderOne(it); toast('Darstellung geändert.', { act: undo }); return true; } }

  // Startscreen und Geräte
  if (/^(zeig\w*|öffne)\s+(mir\s+)?(den |meinen |die |meine )?(startscreen|startbildschirm|startseite|startansicht)$|^startscreen$/.test(q)) { showStart(); return true; }
  if (/(diese|aktuelle|jetzige) ansicht als (startscreen|startseite|startbildschirm)|das hier (als|ist mein) (startscreen|startseite)/.test(q)) { var r0 = board.getBoundingClientRect(), a0 = screenToWorld(r0.left, r0.top + 60), b0 = screenToWorld(r0.right, r0.bottom); S.home = { x: Math.round(a0.x), y: Math.round(a0.y), w: Math.round(b0.x - a0.x), h: Math.round(b0.y - a0.y) }; save(); toast('Diese Ansicht ist jetzt dein Startscreen.', { act: undo }); return true; }
  if (/(startscreen|startseite|startbildschirm) (festlegen|ändern|setzen|einstellen)|neuen startscreen/.test(q)) { setTool('mark'); toast('Zieh einen Rahmen um den Ausschnitt und wähle „Als Startscreen“.'); return true; }
  if ((m = q.match(/(?:erstell\w*|leg\w*|mach\w*|bau\w*)\s+(?:mir\s+)?(?:einen\s+)?(handy|smartphone|tablet|ipad)[- ]?(?:screen|bildschirm|ansicht)(?:\s+an)?$/))) { makeDeviceScreen(/handy|smart/.test(m[1]) ? 'phone' : 'tablet'); return true; }
  if ((m = q.match(/^(?:zeig\w*|öffne)\s+(?:mir\s+)?(?:den\s+)?(handy|smartphone|tablet|ipad)[- ]?(?:screen|bildschirm|ansicht)$/))) { showDevice(/handy|smart/.test(m[1]) ? 'phone' : 'tablet'); return true; }
  if ((m = q.match(/^ich arbeite (?:auch )?(?:am|auf dem|mit dem) (handy|smartphone|tablet|ipad)$/))) { showDevice(/handy|smart/.test(m[1]) ? 'phone' : 'tablet'); return true; }

  // Einrichtung
  if (/^(einrichtung|setup)( starten| fortsetzen| beginnen)?$|richte? (meinen |den )?(arbeitsplatz|workspace) ein|arbeitsplatz einrichten/.test(q)) { startSetup(); return true; }

  // Einstellungen
  if ((m = q.match(/(?:am |ans )?raster einrasten\s*(an|aus|ein)?$|^einrasten (an|aus)$/))) { S.settings.snap = (m[1] || m[2] || 'an') !== 'aus'; save(); refreshPanel('settings'); toast('Einrasten ' + (S.settings.snap ? 'an.' : 'aus.')); return true; }
  if ((m = q.match(/^(?:meine\s+)?rolle\s+(?:auf|ist|zu|ändern auf|wechseln zu)?\s*(geschäftsführung|personal|mitarbeiter(?::in|in)?|buchhaltung|laden|gastro|privat)/))) { S.role = { 'geschäftsführung': 'Geschäftsführung', personal: 'Personal', buchhaltung: 'Buchhaltung', laden: 'Laden / Gastro', gastro: 'Laden / Gastro', privat: 'Privat' }[m[1]] || 'Mitarbeiter:in'; save(); refreshPanel(); toast('Rolle: ' + S.role + '. Das Archiv zeigt jetzt die passenden Ordner.'); return true; }
  if ((m = q.match(/^(?:morgens\s+)?tagesstart\s+(an|aus)$/))) { S.brief = m[1] === 'an'; save(); toast('Tagesstart ' + m[1] + '.'); return true; }

  // Objekte
  if ((m = q.match(/^(sperre|sperr|entsperre|entsperr)\s+(.+)$/))) { it = itemByName(m[2]); if (!it) { toast('Was soll ich ' + (/^ent/.test(m[1]) ? 'entsperren' : 'sperren') + '?'); return true; } it.locked = !/^ent/.test(m[1]); save(); render(); toast(headingOf(it) + (it.locked ? ' gesperrt.' : ' entsperrt.'), { act: undo }); return true; }
  if ((m = q.match(/^(?:mach|mache|stell\w*)\s+(.+?)\s+(?:sichtbar\s+)?(?:für\s+)?(?:das\s+|die\s+)?(team|firma|nur mich|mich)(?:\s+sichtbar)?$/))) { it = itemByName(m[1]); if (it) { it.vis = m[2] === 'team' ? 'Team' : m[2] === 'firma' ? 'Firma' : 'Nur ich'; save(); renderOne(it); toast('Sichtbar: ' + it.vis + '. Nach außen geht dadurch nichts.', { act: undo }); return true; } }

  // Kontakte
  if ((m = q.match(/^(?:markier\w*)\s+(.+?)\s+als\s+(wichtig|unwichtig|vip)$/)) && (c = contactByName(m[1]))) { c.vip = m[2] !== 'unwichtig'; save(); refreshPanel('contacts'); toast(c.name + (c.vip ? ' ist wichtig. Meldet sie sich, sage ich sofort Bescheid.' : ' ist nicht mehr als wichtig markiert.'), { act: undo }); return true; }
  if ((m = q.match(/^(?:bei\s+)?(.+?)\s+alle\s+(\d+)\s+tage\s+melden$|^erinnere mich alle\s+(\d+)\s+tage an\s+(.+)$/))) { c = contactByName(m[1] || m[4]); if (c) { c.keep = +(m[2] || m[3]); save(); toast('Gemerkt: ' + c.name + ' alle ' + c.keep + ' Tage.', { act: undo }); return true; } }
  if ((m = q.match(/^(?:schlagwort|tag)\s+(.+?)\s+(?:zu|an|für)\s+(.+)$|^tagge\s+(.+?)\s+(?:als|mit)\s+(.+)$/))) { c = contactByName(m[2] || m[3]); if (c) { var tg = cap((m[1] || m[4]).trim()); c.tags = uniq((c.tags || []).concat([tg])); save(); toast(c.name + ': Schlagwort „' + tg + '“.', { act: undo }); return true; } }
  if ((m = raw.match(/^notiz\s+(?:zu|für|bei)\s+(.+?)\s*:\s*(.+)$/i)) && (c = contactByName(m[1]))) { c.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: m[2].trim() }); c.last = isoDay(); save(); refreshPanel('contacts'); toast('Bei ' + c.name + ' notiert.', { act: undo }); return true; }
  if ((m = q.match(/^(?:lösch\w*|entfern\w*)\s+(?:den\s+)?kontakt\s+(.+)$/))) { c = contactByName(m[1]); if (!c) { toast('Welchen Kontakt?'); return true; } confirmDlg(c.name + ' löschen?', 'Notizen und Begegnungen gehen mit. Rückgängig geht danach mit „rückgängig“.', 'Löschen').then(function (ok) { if (ok) { S.contacts = S.contacts.filter(function (x) { return x !== c; }); save(); refreshPanel('contacts'); toast('Kontakt gelöscht.', { act: undo }); } }); return true; }
  if ((m = q.match(/^(?:vcard|visitenkarte als datei)\s+(?:von|für)\s+(.+)$/)) && (c = contactByName(m[1]))) { openPanel('contacts', c.id); setTimeout(function () { var b = $('[data-cact="vcf"]'); if (b) b.click(); }, 50); return true; }

  // Meldungen, Archiv, Integrationen
  if (/^(markier\w* )?alle meldungen (als )?gelesen|^alles gelesen$/.test(q)) { S.inbox.forEach(function (x) { x.read = true; }); save(); renderBadge(); refreshPanel('inbox'); toast('Alle Meldungen gelesen.', { act: undo }); return true; }
  if ((m = q.match(/^(erlaube|genehmige|lehne)\s+(?:die\s+)?(?:anfrage\s+)?(?:von\s+)?(.*?)(?:\s+(?:den\s+)?zugriff)?(?:\s+ab)?$/)) && S.archive.requests && S.archive.requests.length) {
    openPanel('archive'); var yes = !/lehne/.test(m[1]); setTimeout(function () { if (!clickIn('#panelBody', yes ? /^Erlauben$/ : /^Ablehnen$/)) toast('Keine offene Anfrage gefunden.'); }, 40); return true;
  }
  if ((m = q.match(/^(?:trenne|trennen|entferne die verbindung zu)\s+(.+)$/))) { var k = Object.keys(S.integrations).find(function (x) { return scoreText(x, m[1]) > 50; }); if (k && S.integrations[k]) { delete S.integrations[k]; if (S.mailAccount === k) delete S.mailAccount; save(); refreshPanel('integrations'); render(); toast(k + ' getrennt. Es fließt nichts mehr herein.', { act: undo }); } else toast('„' + m[1] + '“ ist nicht verbunden.'); return true; }

  // Call
  if (typeof CS !== 'undefined' && CS) {
    var cb = function (k) { var b = $('#callBar [data-c="' + k + '"]'); if (b) b.click(); return !!b; };
    if (/^(mikro|mikrofon)\s+(aus|stumm)|^stumm( schalten)?$/.test(q)) { if (CS.mic) cb('mic'); toast('Stumm.'); return true; }
    if (/^(mikro|mikrofon)\s+(an|ein)$/.test(q)) { if (!CS.mic) cb('mic'); toast('Mikro an.'); return true; }
    if (/^kamera\s+(an|ein)$/.test(q)) { if (!CS.cam) cb('cam'); return true; }
    if (/^kamera\s+aus$/.test(q)) { if (CS.cam) cb('cam'); return true; }
    if (/^hand (heben|senken|hoch|runter)$/.test(q)) { cb('hand'); return true; }
    if (/^(bereich )?teilen( beenden)?$|^bildschirm teilen$/.test(q)) { cb('share') || cb('pick'); return true; }
    if (/^(call |anruf |meeting )?(beenden|auflegen)$|^leg auf$/.test(q)) { cb('end'); return true; }
    if ((m = raw.match(/^schreib\w*\s+(?:im|in den)\s+chat\s*:?\s+(.+)$/i))) { CS.chat.push({ who: 'Du', t: m[1] }); renderCall(); toast('Im Chat.'); return true; }
  }

  // Karte
  if ((m = q.match(/^(?:zeig\w*\s+)?(?:meine\s+)?karte\s+(?:auf\s+)?(?:stufe\s+)?(öffentlich|vernetzt|firma|privat)$/))) { cardLevel = { 'öffentlich': 1, vernetzt: 2, firma: 3, privat: 4 }[m[1]]; openPanel('card'); toast('Karte auf Stufe „' + cap(m[1]) + '“. So sieht dich jemand mit dieser Stufe.'); return true; }
  return false;
}
