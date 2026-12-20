/* ORDO Testversion · Dateien, Texterkennung, Sprache, Messe-Modus, Einführung, Start */
'use strict';

var booted = false;

/* ---------------- Fotos und Dateien ---------------- */
function readImage(file, max, q) {
  return new Promise(function (res, rej) {
    var fr = new FileReader();
    fr.onload = function () { var img = new Image(); img.onload = function () { var k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res({ src: c.toDataURL('image/jpeg', q || 0.82), w: c.width, h: c.height }); }; img.onerror = rej; img.src = fr.result; };
    fr.onerror = rej; fr.readAsDataURL(file);
  });
}
function addFiles(files, cx, cy) {
  var list = Array.prototype.slice.call(files || []).slice(0, 12); if (!list.length) return;
  var vcf = list.filter(function (f) { return /\.vcf$/i.test(f.name) || /vcard/.test(f.type); }); list = list.filter(function (f) { return vcf.indexOf(f) < 0; });
  vcf.forEach(importVcf); if (!list.length) return;
  var pt = cx == null ? viewCenter() : screenToWorld(cx, cy);
  Promise.all(list.map(function (file, i) {
    var base = { id: uid(), name: file.name || 'Datei', size: file.size };
    if (/^image\/(png|jpe?g|gif|webp|bmp|heic)$/.test(file.type)) return readImage(file, 1200).then(function (r) { base.type = 'image'; base.src = r.src; base.w = Math.min(300, r.w); base.ar = r.h / r.w; return base; }).catch(function () { base.type = 'file'; return base; });
    return new Promise(function (res) { base.type = 'file'; base.mime = file.type; if (file.size > 1500000) return res(base); var fr = new FileReader(); fr.onload = function () { base.src = fr.result; res(base); }; fr.readAsDataURL(file); });
  })).then(function (items) {
    items.forEach(function (it, i) { placeNew(it, { x: pt.x + i * 30, y: pt.y + i * 30 }); });
    flushSave();
    toast(items.length === 1 ? '„' + items[0].name + '“ abgelegt.' + (items[0].type === 'image' ? ' Über den Punkt: Text erkennen oder als Visitenkarte lesen.' : '') : items.length + ' Dateien abgelegt.', { act: undo });
  });
}
function openFile(it) {
  if (!it.src) { toast('Von großen Dateien speichert die Testversion nur den Namen.'); return; }
  if (/^data:audio/.test(it.src)) { try { new Audio(it.src).play(); toast('Spielt die Sprachnotiz ab.'); } catch (e) {} return; }
  var a = document.createElement('a'); a.href = it.src; a.download = it.name; document.body.appendChild(a); a.click(); a.remove();
}
$('#attachBtn').addEventListener('click', function () { $('#fileIn').click(); });
$('#fileIn').addEventListener('change', function () { addFiles(this.files); this.value = ''; });
board.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) { e.preventDefault(); board.classList.add('dropping'); } });
board.addEventListener('dragleave', function (e) { if (e.target === board) board.classList.remove('dropping'); });
board.addEventListener('drop', function (e) { e.preventDefault(); board.classList.remove('dropping'); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files, e.clientX, e.clientY); });
document.addEventListener('paste', function (e) {
  if (e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]')) return;
  var fs = e.clipboardData && e.clipboardData.files;
  if (fs && fs.length) { e.preventDefault(); addFiles(fs); return; }
  var txt = e.clipboardData && e.clipboardData.getData('text');
  if (txt && /^https?:\/\/\S+$/.test(txt.trim())) { e.preventDefault(); var u = txt.trim(), host = u.replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0]; placeNew({ id: uid(), type: 'link', url: u, title: host }); toast('Link abgelegt. Klick öffnet ihn in einem neuen Tab.', { act: undo }); return; }
  if (txt && txt.trim()) { e.preventDefault(); placeNew({ id: uid(), type: 'sticky', color: 'paper', text: txt.trim().slice(0, 2000) }); toast('Als Notiz eingefügt.', { act: undo }); }
});

function importVcf(file) {
  var fr = new FileReader();
  fr.onload = function () {
    var blocks = String(fr.result).split(/BEGIN:VCARD/i).slice(1), added = 0, merged = 0;
    blocks.forEach(function (bk) {
      function g(k) { var m = bk.match(new RegExp('^' + k + '[^:\\n]*:(.*)$', 'im')); return m ? m[1].trim() : ''; }
      var name = g('FN') || g('N').split(';').reverse().join(' ').trim(); if (!name) return;
      var c = { name: name, firm: g('ORG').replace(/;/g, ' ').trim(), role: g('TITLE'), email: g('EMAIL'), phone: g('TEL'), link: g('URL'), where: g('ADR').replace(/;+/g, ' ').trim() };
      var ex = S.contacts.find(function (x) { return x.name.toLowerCase() === name.toLowerCase() || (c.email && x.email === c.email); });
      if (ex) { Object.keys(c).forEach(function (k) { if (c[k] && !ex[k]) ex[k] = c[k]; }); merged++; return; }
      S.contacts.push(Object.assign({ id: uid(), branch: '', kind: 'geschäftlich', event: '', date: isoDay(), last: isoDay(), tags: ['Import'], keep: 0, notes: [] }, c)); added++;
    });
    save(); render(); refreshPanel('contacts');
    toast(added + ' Kontakte importiert' + (merged ? ', ' + merged + ' mit vorhandenen zusammengeführt' : '') + '. Alles blieb in deinem Browser.', { act: undo });
  };
  fr.readAsText(file);
}

/* ---------------- Texterkennung im Browser (Bild bleibt auf dem Gerät) ---------------- */
var tessP = null;
function loadTess() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tessP) return tessP;
  tessP = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.onload = function () { res(window.Tesseract); }; s.onerror = function () { tessP = null; rej(new Error('laden')); }; document.head.appendChild(s); });
  return tessP;
}
function ocr(src) {
  var go = function () {
    toast('Erkenne Text … (beim ersten Mal lädt das Lesemodell, ca. 10 MB)', { ms: 20000 });
    return loadTess().then(function (T) { return T.recognize(src, 'deu+eng'); }).then(function (r) { return (r && r.data && r.data.text || '').replace(/[ \t]+\n/g, '\n').trim(); });
  };
  if (S.ocrOk) return go();
  return dialog('Texterkennung einschalten?', '<p class="muted">Das Lesemodell wird einmalig aus dem Netz geladen. Dein Bild bleibt in diesem Browser und wird nirgendwohin geschickt.</p>', [{ label: 'Abbrechen', value: null }, { label: 'Einschalten', value: 1, dark: true }])
    .then(function (r) { if (!r) throw new Error('abgebrochen'); S.ocrOk = true; save(true); addLog('Lesemodell geladen (eingehend)', 'Texterkennung eingeschaltet', true); return go(); });
}
function ocrImage(it) {
  ocr(it.src).then(function (t) {
    it.ocr = t || ''; save(); renderOne(it); settle(it);
    if (!t) { toast('Kein Text erkannt.'); return; }
    var w = parseWhen(t);
    toast('Text erkannt und durchsuchbar.' + (w ? ' Darin steht ein Datum. Termin oder Aufgabe anlegen?' : ''), w ? { label: 'Aufgabe', act: function () { ai('aufgabe ' + t.split('\n')[0]); } } : {});
  }).catch(function (e) { if (e.message !== 'abgebrochen') toast('Texterkennung nicht möglich (keine Verbindung zum Lesemodell).'); });
}
function parseCard(t) {
  var lines = t.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l.length > 1; }), o = {};
  var em = t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/); if (em) o.email = em[0];
  var ph = t.match(/(\+?\d[\d\s/().-]{6,}\d)/); if (ph) o.phone = ph[1].replace(/\s+/g, ' ').trim();
  var web = t.match(/((?:https?:\/\/)?(?:www\.|linkedin\.com\/)[^\s]+)/i); if (web) o.link = web[1];
  lines.forEach(function (l) {
    if (!o.firm && /\b(GmbH|AG|UG|KG|e\.K\.|Ltd|Inc|SE|OHG|Group)\b/.test(l)) o.firm = l;
    if (!o.role && /(Geschäftsführ|Leiter|Leitung|Manager|CEO|CTO|Director|Head|Vertrieb|Sales|Einkauf|Inhaber|Berater|Engineer|Entwickl|Referent|Partner)/i.test(l)) o.role = l;
  });
  var nameLine = lines.find(function (l) { return /^[A-ZÄÖÜ][a-zäöüß.-]+(\s+[A-ZÄÖÜ][a-zäöüß.-]+){1,2}$/.test(l) && l !== o.firm && l !== o.role; });
  if (nameLine) o.name = (/^(Dr|Prof)/.test(lines[0]) ? lines[0].split(' ').slice(0, 1).join('') + ' ' : '') + nameLine;
  var adr = lines.find(function (l) { return /\b\d{5}\b/.test(l); }); if (adr) o.where = adr;
  return o;
}
function currentEvent() { if (messeEvent) return messeEvent; var f = S.items.find(function (i) { return i.type === 'frame' && !i.collapsed && /messe|treff|kongress|event/i.test(i.title); }); return f ? f.title : ''; }
function scanCard(src) {
  pendingCardImg = src;
  ocr(src).then(function (t) {
    var o = parseCard(t || ''); o.scan = t ? 'Bitte kurz prüfen. Erkannt aus dem Foto, alles lief in deinem Browser.' : 'Kein Text erkannt. Bitte von Hand ausfüllen.';
    o.event = currentEvent(); o.where = o.where || (o.event ? 'Messestand' : ''); o.img = 1;
    openPanel('contacts', o, 'new');
  }).catch(function (e) { if (e.message !== 'abgebrochen') { openPanel('contacts', { scan: 'Texterkennung nicht möglich. Bitte von Hand ausfüllen, das Foto hängt am Kontakt.', img: 1, event: currentEvent() }, 'new'); } });
}
function scanCardFromImage(it) { scanCard(it.src); }
$('#scanIn').addEventListener('change', function () { var f = this.files[0]; this.value = ''; if (!f) return; readImage(f, 1400, 0.85).then(function (r) { scanCard(r.src); }); });

/* ---------------- Sprache: Befehle und Sprachnotizen ---------------- */
var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, voiceOn = false, holdT = null, mediaRec = null, holding = false;
function say(text) { if (!window.speechSynthesis) return; try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = 1.05; speechSynthesis.speak(u); } catch (e) {} }
function startVoice() {
  if (!SR) { toast('Dieser Browser kann keine Sprache erkennen. Chrome, Edge oder Safari nutzen.'); return; }
  if (voiceOn && rec) { rec.stop(); return; }
  var go = function () {
    rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true;
    var finalText = '';
    rec.onstart = function () { voiceOn = true; document.body.classList.add('listening'); $('#cmd').placeholder = 'Ich höre zu …'; };
    rec.onresult = function (ev) { var txt = ''; for (var i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript; $('#cmd').value = txt; if (ev.results[ev.results.length - 1].isFinal) finalText = txt; };
    rec.onerror = function (ev) { if (ev.error === 'not-allowed') toast('Mikrofon ist nicht erlaubt.'); };
    rec.onend = function () { voiceOn = false; document.body.classList.remove('listening'); $('#cmd').placeholder = 'Frag ORDO …'; var q = (finalText || $('#cmd').value).trim(); $('#cmd').value = ''; if (q) { speakBack = true; ai(q); } };
    rec.start();
  };
  if (S.voiceOk) return go();
  dialog('Sprache in der Testversion', '<p class="muted">Dein Browser wandelt Sprache in Text um. Bei Chrome und Edge läuft das über Google bzw. Microsoft. In ORDO passiert das später lokal. Sprachnotizen (Taste gedrückt halten) bleiben immer auf deinem Gerät.</p>', [{ label: 'Abbrechen', value: null }, { label: 'Trotzdem nutzen', value: 1, dark: true }])
    .then(function (r) { if (!r) return; S.voiceOk = true; save(true); addLog('Spracherkennung des Browsers', 'Einwilligung für die Testversion', true); go(); });
}
function noteTarget() {
  if (panelKind === 'contacts' && panelArg && typeof panelArg === 'string') return { contact: S.contacts.find(function (c) { return c.id === panelArg; }) };
  if (sel.length === 1) return { item: byId(sel[0]) };
  var f = S.items.find(function (i) { return i.type === 'frame' && !i.collapsed; }); return f ? { frame: f } : {};
}
function startVoiceNote() {
  if (!navigator.mediaDevices || !window.MediaRecorder) { toast('Aufnehmen geht in diesem Browser nicht.'); return; }
  navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
    var chunks = [], t0 = Date.now(); mediaRec = new MediaRecorder(stream);
    mediaRec.ondataavailable = function (e) { chunks.push(e.data); };
    mediaRec.onstop = function () {
      stream.getTracks().forEach(function (t) { t.stop(); }); document.body.classList.remove('recording');
      var secs = Math.round((Date.now() - t0) / 1000); if (secs < 1) { toast('Zu kurz. Gedrückt halten und sprechen.'); return; }
      var blob = new Blob(chunks, { type: mediaRec.mimeType || 'audio/webm' }), fr = new FileReader();
      fr.onload = function () {
        var tg = noteTarget(), name = 'Sprachnotiz ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' (' + secs + ' s).webm';
        var it = { id: uid(), type: 'file', name: name, size: blob.size, mime: blob.type, src: fr.result };
        if (tg.contact) { tg.contact.notes.push({ d: new Date().toLocaleDateString('de-DE'), t: 'Sprachnotiz, ' + secs + ' s' }); tg.contact.voice = (tg.contact.voice || []).concat(it.id); }
        var pt = tg.frame ? { x: tg.frame.x + tg.frame.w / 2, y: tg.frame.y + tg.frame.h / 2 } : tg.item ? center(tg.item) : null;
        placeNew(it, pt ? { x: pt.x + 60, y: pt.y + 90 } : null);
        if (tg.item && tg.item.type === 'node') attach(it.id, tg.item.id, '');
        toast('Sprachnotiz gespeichert' + (tg.contact ? ' bei ' + tg.contact.name : tg.frame ? ' in „' + tg.frame.title + '“' : '') + '. Sie bleibt auf deinem Gerät.', { act: undo });
        refreshPanel('contacts');
      };
      fr.readAsDataURL(blob);
    };
    mediaRec.start(); document.body.classList.add('recording'); toast('Aufnahme läuft. Loslassen zum Speichern.', { ms: 60000 });
    if (!holding) mediaRec.stop();
  }).catch(function () { toast('Mikrofon ist nicht erlaubt.'); });
}
var mic = $('#micBtn');
mic.addEventListener('pointerdown', function (e) { holding = true; holdT = setTimeout(function () { holdT = null; startVoiceNote(); }, 420); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { mic.addEventListener(ev, function () { holding = false; if (holdT) { clearTimeout(holdT); holdT = null; if (ev === 'pointerup') startVoice(); } else if (mediaRec && mediaRec.state === 'recording') mediaRec.stop(); }); });
mic.addEventListener('click', function (e) { e.preventDefault(); });

/* ---------------- Messe-Modus: nur ein Ausschnitt, QR groß vorne ---------------- */
var messeEvent = '';
function openMesse() {
  var frames = S.items.filter(function (i) { return i.type === 'frame'; });
  messeEvent = messeEvent || (frames.find(function (f) { return /messe/i.test(f.title); }) || frames[0] || {}).title || '';
  var f = frames.find(function (x) { return x.title === messeEvent; });
  var prep = f ? S.items.filter(function (i) { return i.parent === f.id; }) : [];
  var added = S.contacts.filter(function (c) { return c.event === messeEvent && c.date === isoDay(); });
  $('#messe').innerHTML = '<div class="messe-in"><div class="messe-top"><label class="fsel"><span>Ereignis</span><select id="mEv">' + frames.map(function (x) { return '<option' + (x.title === messeEvent ? ' selected' : '') + '>' + esc(x.title) + '</option>'; }).join('') + '</select></label><button type="button" class="btn btn-ghost btn-s" data-mx="1">Zurück zum Whiteboard</button></div>' +
    '<div class="messe-grid"><div class="messe-qr"><div id="mQR" class="qr big"></div><p class="eyebrow">' + esc(S.card.name) + '</p><p class="fine">Stufe „Öffentlich“. Scannen statt Visitenkarte.</p></div>' +
    '<div class="messe-side"><form id="mForm"><p class="eyebrow">Neuer Kontakt</p><label class="field"><input name="name" placeholder="Name" required></label><label class="field"><input name="firm" placeholder="Firma"></label><label class="field"><input name="note" placeholder="Worum ging es?"></label><div class="btn-row"><button class="btn btn-dark" type="submit">Speichern</button><button type="button" class="btn btn-ghost" data-mscan="1">Visitenkarte scannen</button></div></form>' +
    '<p class="fine">Datum, Ort und „' + esc(messeEvent) + '“ werden automatisch eingetragen. Sprachnotiz: Mikrofon oben gedrückt halten.</p>' +
    (added.length ? '<p class="eyebrow">Heute ' + added.length + ' neu</p>' + added.map(function (c) { return '<p class="pin-n">' + esc(c.name) + (c.firm ? ' · ' + esc(c.firm) : '') + '</p>'; }).join('') : '') +
    (prep.length ? '<p class="eyebrow">Vorbereitet</p>' + prep.map(function (i) { return '<button type="button" class="linkrow" data-mgo="' + i.id + '">' + esc(headingOf(i)) + '</button>'; }).join('') : '') + '</div></div></div>';
  $('#messe').hidden = false;
  drawQR($('#mQR'), cardVCard(1));
}
$('#messe').addEventListener('click', function (e) {
  if (e.target.closest('[data-mx]')) { $('#messe').hidden = true; messeEvent = ''; return; }
  if (e.target.closest('[data-mscan]')) { $('#scanIn').click(); return; }
  var g = e.target.closest('[data-mgo]'); if (g) { $('#messe').hidden = true; runGo('item:' + g.dataset.mgo); }
});
$('#messe').addEventListener('change', function (e) { if (e.target.id === 'mEv') { messeEvent = e.target.value; openMesse(); } });
$('#messe').addEventListener('submit', function (e) {
  e.preventDefault(); var fd = new FormData(e.target), n = String(fd.get('name') || '').trim(); if (!n) return;
  var c = { id: uid(), name: n, firm: String(fd.get('firm') || '').trim(), role: '', branch: '', kind: 'geschäftlich', event: messeEvent, date: isoDay(), last: isoDay(), where: 'Messestand', email: '', phone: '', link: '', tags: [], keep: 30, notes: fd.get('note') ? [{ d: new Date().toLocaleDateString('de-DE'), t: String(fd.get('note')) }] : [] };
  S.contacts.push(c); save(); render(); openMesse(); toast(n + ' gespeichert, in „Alle Kontakte“ und in „' + messeEvent + '“.', { act: undo });
});

/* Aus Notizen Aufgaben vorschlagen */
function afterEdit(it) {
  if (it.type !== 'sticky') return;
  var w = parseWhen(it.text);
  if (w && /\b(muss|bis|schicken|senden|anrufen|erledigen|melden|abgeben|zahlen)\b/i.test(it.text) && !it.taskAsked) {
    it.taskAsked = true; save(true);
    toast('In der Notiz steht eine Frist (' + (w.day === isoDay() ? 'heute' : fmtDay(w.day)) + '). Aufgabe anlegen?', { label: 'Ja', act: function () { var tl = firstTasks(); tl.tasks.push({ id: uid(), t: w.rest.split('\n')[0].slice(0, 120), d: false, due: w.day }); save(); renderOne(tl); toast('Aufgabe angelegt.'); } });
  }
}

/* ---------------- Einführung ---------------- */
var TOUR = [
  { t: 'Dein Whiteboard', x: 'Alles liegt auf einer unendlichen Fläche. Ziehen bewegt, Mausrad oder zwei Finger zoomen. Die Mitte ist deine Startseite.', el: function () { return null; } },
  { t: 'Frag ORDO', x: 'Schreib oder sprich ganz normal: „was steht morgen an?“, „mindmap aus der Messe“, „plane meinen Tag“. Ist etwas unklar, fragt ORDO nach. Gedrückt halten am Mikrofon nimmt eine Sprachnotiz auf.', el: function () { return $('#cmdForm'); } },
  { t: 'Mindmaps ohne Klicken', x: 'Fahr über einen Titel. Die Zweige erscheinen oben links und dann im Uhrzeigersinn. Einfach weiterfahren, die anderen Zweige schließen sich.', el: function () { var n = S.items.find(function (i) { return i.title === 'Kunde Nordwerk'; }); return n && itemEl(n.id) && itemEl(n.id).querySelector('.node-t'); }, pre: function () { var n = S.items.find(function (i) { return i.title === 'Kunde Nordwerk'; }); if (n) { flyToItem(n); setTimeout(function () { activate(n.id, ''); }, 600); } } },
  { t: 'Bereiche', x: 'Ein Bereich klappt zu einem Schriftzug zusammen, sobald du woanders klickst. Klick öffnet ihn, Doppelklick fixiert ihn.', el: function () { var f = S.items.find(function (i) { return i.type === 'frame'; }); return f && itemEl(f.id) && itemEl(f.id).querySelector('.frame-t'); }, pre: function () { rs = {}; renderRadials(); var f = S.items.find(function (i) { return i.type === 'frame'; }); if (f) flyTo(f.x + 80, f.y + 20, 1); } },
  { t: 'Der Punkt', x: 'Neben jedem Objekt sitzt beim Darüberfahren ein Punkt. Dahinter: Sticker, an einen Zweig hängen, Größe, Teilen und was damit verknüpft ist.', el: function () { var s = S.items.find(function (i) { return i.type === 'sticky' && !i.parent; }); return s && itemEl(s.id) && itemEl(s.id).querySelector('.dot-btn'); }, pre: function () { var s = S.items.find(function (i) { return i.type === 'sticky' && !i.parent; }); if (s) { flyToItem(s); setTimeout(function () { setSel([s.id]); }, 560); } } },
  { t: 'Werkzeuge', x: 'Stift, Radierer, Bereich aufziehen, Verknüpfen und Hinzufügen. Losgelassenes rückt automatisch so, dass nichts überlappt.', el: function () { return $('.dock'); }, pre: function () { setSel([]); goHome(); } },
  { t: 'Alles andere', x: 'Kontakte, Karte, Call, Archiv und Einstellungen. Nichts verlässt deinen Account ohne dein Ja. Mit „?“ kommst du jederzeit hierher zurück.', el: function () { return $('#meBtn'); } }
];
var tourI = 0;
function startTour() { tourI = 0; $('#tour').hidden = false; document.body.classList.add('touring'); showTour(); }
function showTour() {
  var s = TOUR[tourI]; if (s.pre) s.pre();
  $('#tourStep').textContent = (tourI + 1) + ' / ' + TOUR.length; $('#tourTitle').textContent = s.t; $('#tourText').textContent = s.x;
  $('#tourNext').textContent = tourI === TOUR.length - 1 ? 'Los geht’s' : 'Weiter';
  setTimeout(function () {
    var el = s.el(), spot = $('#tourSpot'), card = $('#tourCard'), r;
    if (el) { r = el.getBoundingClientRect(); spot.style.left = (r.left - 10) + 'px'; spot.style.top = (r.top - 8) + 'px'; spot.style.width = (r.width + 20) + 'px'; spot.style.height = (r.height + 16) + 'px'; spot.classList.remove('none'); }
    else { spot.classList.add('none'); r = { left: innerWidth / 2, top: innerHeight / 2 - 60, width: 0, height: 0, bottom: innerHeight / 2 - 60, right: innerWidth / 2 }; }
    var cw = Math.min(340, innerWidth - 24), ch = card.offsetHeight || 180, below = r.bottom + 18 + ch < innerHeight, left = clamp(r.left + r.width / 2 - cw / 2, 12, innerWidth - cw - 12);
    if (!el) { left = innerWidth / 2 - cw / 2; card.style.top = (innerHeight / 2 - ch / 2) + 'px'; }
    else card.style.top = (below ? r.bottom + 18 : Math.max(12, r.top - ch - 18)) + 'px';
    card.style.left = left + 'px'; card.style.width = cw + 'px';
    card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
  }, s.pre ? 640 : 30);
}
function endTour() { $('#tour').hidden = true; document.body.classList.remove('touring'); S.tut = true; save(true); rs = {}; renderRadials(); setSel([]); goHome(); }
$('#tourNext').addEventListener('click', function () { if (tourI >= TOUR.length - 1) { endTour(); toast('Viel Spaß. „hilfe“ zeigt alles, was ORDO kann.'); return; } tourI++; showTour(); });
$('#tourSkip').addEventListener('click', endTour);

/* ---------------- Einrichtung ---------------- */
var obRole = null;
function onboard() { $('#onboard').hidden = false; obRole = null; $$('#obRoles button').forEach(function (b) { b.classList.remove('is-on'); }); $('#obGo').disabled = true; }
$('#obRoles').addEventListener('click', function (e) { var b = e.target.closest('[data-role]'); if (!b) return; obRole = b.dataset.role; $$('#obRoles button').forEach(function (x) { x.classList.toggle('is-on', x === b); }); $('#obGo').disabled = false; });
$('#obGo').addEventListener('click', function () {
  S.role = obRole; S.brief = $('#obBrief').checked;
  var add = [];
  if (obRole === 'Personal') add.push({ type: 'node', title: 'Recruiting', vis: 'Team', kids: [{ label: 'Bewerbungen', kids: [{ label: 'Lea Hoffmann', go: 'toast:Bewerbung als Werkstudentin (Beispiel).' }, { label: 'Kai Yilmaz', go: 'toast:Bewerbung Vertrieb (Beispiel).' }] }, { label: 'Onboarding', go: 'toast:Onboarding-Liste (Beispiel).' }] });
  if (obRole === 'Laden / Gastro') add.push({ type: 'node', title: 'Kasse', vis: 'Team', kids: [{ label: 'Umsatz heute', go: 'toast:1.284 € (Beispiel, Kassen-Integration simuliert).' }, { label: 'Kassenabschluss', go: 'toast:Um 22 Uhr. Vorlage unter Vorlagen.' }] });
  if (obRole === 'Buchhaltung') add.push({ type: 'tasks', title: 'Buchhaltung', tasks: [{ id: uid(), t: 'Belege Dezember prüfen', d: false, due: isoDay(addDays(2)) }, { id: uid(), t: 'Umsatzsteuer-Voranmeldung', d: false, due: isoDay(addDays(5)) }] });
  if (obRole === 'Mitarbeiter:in') add.push({ type: 'sticky', color: 'sky', text: 'Meine Woche: Angebot Nordwerk unterstützen' });
  $('#onboard').hidden = true; render();
  add.forEach(function (a, i) { a.id = uid(); placeNew(a, { x: 520, y: 330 + i * 160 }); });
  save(); goHome();
  setTimeout(function () { startTour(); }, 600);
});

/* ---------------- Start ---------------- */
function boot(fresh) {
  if (!fresh) loadState();
  applyTheme(); render(); renderBadge();
  var r0 = board.getBoundingClientRect();
  if (S.view.x === 0 && S.view.y === 0) { S.view.z = mobile() ? 0.5 : 0.95; S.view.x = r0.width / 2 - (mobile() ? -20 : 100) * S.view.z; S.view.y = r0.height / 2 - 54 * S.view.z; applyView(); }
  if (S.startOverride && S.startOverride.date === isoDay()) { var f0 = byId(S.startOverride.id); if (f0) setTimeout(function () { flyToItem(f0); toast('Heute startest du in „' + headingOf(f0) + '“. Herauszoomen geht jederzeit.'); }, 80); }
  else if (S.startOverride && S.startOverride.date < isoDay()) { S.startOverride = null; save(true); }
  if (!S.role) onboard();
  else if (!S.tut) setTimeout(function () { startTour(); }, 500);
  else if (S.brief && S.lastBrief !== isoDay()) { S.lastBrief = isoDay(); save(true); setTimeout(function () { toast(dayBrief(false), { ms: 9000 }); }, 700); }
  engine(); booted = true;
}
setInterval(function () { if (booted) engine(); }, 60000);
window.addEventListener('resize', function () { applyView(); });
boot();