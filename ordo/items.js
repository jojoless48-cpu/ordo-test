/* ORDO Testversion · Widgets, Hinzufügen, Punkt-Menü */
'use strict';

/* Rechner */
function calcKey(it, k) {
  var e = it.expr || '';
  if (k === 'C') { e = ''; it.disp = '0'; }
  else if (k === '=') { var v = safeEval(e || '0'); if (isFinite(v)) { v = Math.round(v * 1e10) / 1e10; it.hist = (it.hist || []).concat(e + ' = ' + v).slice(-5); e = String(v); it.disp = deNum(v); } else { e = ''; it.disp = 'Fehler'; } }
  else if (['sin', 'cos', '√', 'x²'].indexOf(k) >= 0) { var x = safeEval(e || '0'); x = k === 'sin' ? Math.sin(x * Math.PI / 180) : k === 'cos' ? Math.cos(x * Math.PI / 180) : k === '√' ? Math.sqrt(x) : x * x; x = Math.round(x * 1e10) / 1e10; e = String(x); it.disp = deNum(x); }
  else if (k === 'π') { e += String(Math.PI).slice(0, 10); it.disp = e.replace(/\./g, ','); }
  else { if (e.length > 30) return; e += { '÷': '/', '×': '*', '−': '-', ',': '.' }[k] || k; it.disp = e.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/\./g, ','); }
  it.expr = e; save();
  var el = itemEl(it.id); if (el) { el.querySelector('.calc-d').textContent = it.disp; el.querySelector('.calc-e').textContent = (k === '=' && it.hist) ? it.hist[it.hist.length - 1].split(' = ')[0].replace(/\*/g, '×').replace(/\//g, '÷') + ' =' : ''; }
}
function deNum(v) { return String(v).replace('.', ','); }
function safeEval(s) {
  s = String(s).replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
  if (!/^[0-9+\-*/(). ]+$/.test(s)) return NaN;
  var toks = s.match(/(\d+\.?\d*|\.\d+|[+\-*/()])/g) || [], out = [], ops = [], prec = { '+': 1, '-': 1, '*': 2, '/': 2, 'u': 3 }, prev = null;
  for (var i = 0; i < toks.length; i++) {
    var t = toks[i];
    if (t === '(') ops.push(t);
    else if (t === ')') { while (ops.length && ops[ops.length - 1] !== '(') out.push(ops.pop()); ops.pop(); }
    else if (/[+\-*/]/.test(t)) {
      if (prev === null || /[+\-*/(]/.test(prev)) { if (t === '-') { ops.push('u'); prev = t; continue; } if (t === '+') { prev = t; continue; } return NaN; }
      while (ops.length && ops[ops.length - 1] !== '(' && prec[ops[ops.length - 1]] >= prec[t]) out.push(ops.pop());
      ops.push(t);
    } else out.push(parseFloat(t));
    prev = t;
  }
  while (ops.length) out.push(ops.pop());
  var st = [];
  for (var j = 0; j < out.length; j++) {
    var o = out[j];
    if (typeof o === 'number') st.push(o);
    else if (o === 'u') st.push(-st.pop());
    else if (o === '(') return NaN;
    else { var b = st.pop(), a = st.pop(); if (a == null || b == null) return NaN; st.push(o === '+' ? a + b : o === '-' ? a - b : o === '*' ? a * b : a / b); }
  }
  return st.length === 1 ? st[0] : NaN;
}

/* Fokus-Töne: im Browser erzeugt */
var focusOn = false, actx, focusNodes = [];
function toggleFocus(kind) {
  try {
    focusNodes.forEach(function (n) { try { n.stop(); } catch (e) {} }); focusNodes = [];
    if (focusOn === kind) { focusOn = false; }
    else {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var len = actx.sampleRate * 3, buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0), last = 0;
      for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = kind === 'rain' ? w * 0.35 : last * 3.5; }
      var src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
      var flt = actx.createBiquadFilter(); flt.type = kind === 'rain' ? 'highpass' : 'lowpass'; flt.frequency.value = kind === 'rain' ? 900 : kind === 'cafe' ? 700 : 400;
      var g = actx.createGain(); g.gain.value = kind === 'rain' ? 0.06 : 0.12;
      src.connect(flt); flt.connect(g); g.connect(actx.destination); src.start(); focusNodes.push(src);
      if (kind === 'cafe') { var o = actx.createOscillator(), og = actx.createGain(); o.frequency.value = 180; og.gain.value = 0.004; o.connect(og); og.connect(actx.destination); o.start(); focusNodes.push(o); }
      focusOn = kind;
    }
  } catch (e) { toast('Töne werden von diesem Browser nicht unterstützt.'); }
  S.items.filter(function (i) { return i.type === 'focus'; }).forEach(renderOne);
}
function beep() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); [0, 0.25].forEach(function (t) { var o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 660; g.gain.setValueAtTime(0.0001, actx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.08, actx.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t + 0.2); o.connect(g); g.connect(actx.destination); o.start(actx.currentTime + t); o.stop(actx.currentTime + t + 0.22); }); } catch (e) {} }
setInterval(function () {
  S.items.forEach(function (it) {
    if (it.type !== 'timer' || !it.run) return;
    var l = timerLeft(it), d = $('[data-timer="' + it.id + '"]'); if (d) d.textContent = fmtTime(l);
    if (l <= 0) { it.run = 0; it.left = 0; save(); renderOne(it); beep(); toast('Timer fertig.'); }
  });
}, 500);

/* ---------------- Hinzufügen ---------------- */
var addBtn = $('#addBtn'), addMenu = $('#addMenu');
function openAddMenu() { addMenu.hidden = false; addBtn.setAttribute('aria-expanded', 'true'); }
function closeAddMenu() { addMenu.hidden = true; addBtn.setAttribute('aria-expanded', 'false'); }
addBtn.addEventListener('click', function () { if (addMenu.hidden) openAddMenu(); else closeAddMenu(); });
addMenu.addEventListener('click', function (e) {
  var b = e.target.closest('[data-add]'); if (!b) return;
  closeAddMenu();
  var k = b.getAttribute('data-add');
  if (k === 'upload') { $('#fileIn').click(); return; }
  var it = { id: uid(), type: k };
  if (k === 'sticky') { it.color = 'sand'; it.text = 'Neue Notiz'; }
  else if (k === 'text') it.text = 'Überschrift';
  else if (k === 'node') { it.title = 'Neue Mindmap'; it.kids = [{ label: 'Erster Zweig', go: 'toast:Leerer Zweig. Häng Notizen oder Widgets daran.' }]; }
  else if (k === 'tasks') it.tasks = [];
  else if (k === 'timer') { it.min = 25; it.left = 1500; }
  placeNew(it); setSel([it.id]);
  if (k === 'sticky' || k === 'text' || k === 'node') { var el = itemEl(it.id); if (el) startEdit(el.querySelector('[data-edit]'), it.id); }
});
document.addEventListener('pointerdown', function (e) { if (!addMenu.hidden && !e.target.closest('.add-wrap')) closeAddMenu(); });
$('#zoomVal').addEventListener('click', function () { zoomAt(1 / S.view.z); });
$('#homeBtn').addEventListener('click', goHome);

/* ---------------- Ziele aus Mindmaps ---------------- */
function runGo(go) {
  var i = go.indexOf(':'), kind = go.slice(0, i), arg = go.slice(i + 1);
  if (kind === 'contact') { var c = S.contacts.find(function (x) { return x.name === arg; }); openPanel('contacts', c && c.id); }
  else if (kind === 'toast') toast(arg);
  else if (kind === 'cmd') { $('#cmd').value = arg; $('#cmd').focus(); }
  else if (kind === 'call') openCall();
  else if (kind === 'panel') openPanel(arg);
  else if (kind === 'int') toast(arg + ': würde in der verbundenen App geöffnet. In der Testversion simuliert.');
  else if (kind === 'item') { var ti = byId(arg); if (!ti) { toast('Das gibt es nicht mehr.'); return; } setSel([ti.id]); flyToItem(ti); setTimeout(function () { setSel([ti.id]); var el = itemEl(ti.id); if (el) { el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 900); } }, 560); }
  else if (kind === 'frame') { var f = S.items.find(function (x) { return x.title === arg; }); if (f) flyToItem(f); }
}

/* ---------------- Punkt-Menü pro Objekt ---------------- */
var imenu = $('#itemMenu'), imItem = null;
function openItemMenu(it, btn) {
  imItem = it; if (sel.indexOf(it.id) < 0) setSel([it.id]);
  var o = [];
  if (it.type === 'sticky') o.push('<div class="im-row">' + COLORS.map(function (c) { return '<button type="button" class="sw n-' + c + (it.color === c ? ' is-on' : '') + '" data-im="color:' + c + '" aria-label="Farbe ' + c + '"></button>'; }).join('') + '</div>');
  if (it.type === 'frame') { o.push(['start', 'Morgen als Start']); o.push(['grid', 'Raster: ' + { none: 'aus', dots: 'Punkte', lines: 'Kästchen' }[it.grid || 'none']]); o.push(['bg', 'Hintergrund ändern']); o.push(['guest', 'Gast-Link …']); o.push(['handover', 'Übergeben an …']); o.push(['summary', 'Zusammenfassen']); }
  if (it.type === 'frame' || it.type === 'node') { o.push(['pin', it.pinned ? 'Lösen' : 'Fixieren']); o.push(['rename', 'Umbenennen']); }
  if (it.type === 'node') o.push(['branch', 'Zweig hinzufügen']);
  if (it.type === 'image') o.push(['ocr', it.ocr ? 'Text neu erkennen' : 'Text erkennen']);
  if (it.type === 'image') o.push(['card', 'Als Visitenkarte lesen']);
  if (it.type !== 'frame' && it.type !== 'node') o.push(['attach', it.att ? 'Hängt an ' + it.att : 'An Zweig hängen']);
  if (it.type !== 'frame') o.push(['size', 'Größe: S · M · L']);
  if (sel.length > 1) o.push(['group', sel.length + ' ausgewählte als Bereich']);
  if (it.type === 'frame') o.push(['print', 'Drucken oder PDF']);
  o.push(['lock', it.locked ? 'Entsperren' : 'Sperren (nicht verschiebbar)']);
  var rel = relations(it);
  if (rel.length) o.push('<p class="im-h">Verknüpft</p>' + rel.slice(0, 5).map(function (r, i) { return '<button type="button" data-im="rel:' + i + '" title="' + esc(r.why) + '"><span>' + esc(r.label) + '</span><small>' + esc(r.why.split(':')[0]) + '</small></button>'; }).join(''));
  o.push('<div class="im-row im-stk">' + STICKERS.map(function (s) { return '<button type="button" class="stk-b' + (it.stk === s ? ' is-on' : '') + '" data-im="stk:' + s + '">' + s + '</button>'; }).join('') + '</div>');
  o.push(['vis', 'Sichtbar: ' + (it.vis || 'Nur ich')]);
  if (it.type !== 'frame') o.push(['dup', 'Duplizieren']);
  o.push(['share', 'Teilen …']);
  o.push(['del', 'Löschen']);
  imenu.innerHTML = o.map(function (x) { return typeof x === 'string' ? x : '<button type="button" data-im="' + x[0] + '"' + (x[0] === 'del' ? ' class="danger"' : '') + '>' + esc(x[1]) + '</button>'; }).join('');
  imenu._rel = rel;
  imenu.hidden = false;
  var r = btn.getBoundingClientRect(), w = imenu.offsetWidth, h = imenu.offsetHeight;
  imenu.style.left = clamp(r.right + 6, 8, innerWidth - w - 8) + 'px';
  imenu.style.top = clamp(r.top - 4, 8, innerHeight - h - 8) + 'px';
}
function closeItemMenu() { imenu.hidden = true; imItem = null; }
document.addEventListener('pointerdown', function (e) { if (!imenu.hidden && !e.target.closest('#itemMenu, [data-dot]')) closeItemMenu(); });
imenu.addEventListener('click', function (e) {
  var b = e.target.closest('[data-im]'); if (!b || !imItem) return;
  var it = imItem, a = b.getAttribute('data-im');
  if (a === 'size') {
    var cur = it.type === 'text' ? (it.fs || 24) : it.type === 'node' ? (it.fs || 16) : (it.w || 0);
    var steps = it.type === 'text' ? [18, 28, 44] : it.type === 'node' ? [14, 18, 26] : it.type === 'sticky' ? [160, 220, 320] : [220, 280, 380];
    var nxt = steps.find(function (s) { return s > cur; }) || steps[0];
    if (it.type === 'text' || it.type === 'node') it.fs = nxt; else { it.w = nxt; if (it.type === 'sticky') it.h = Math.round(nxt * 0.62); }
    renderOne(it); settle(it); save(); b.textContent = 'Größe: ' + (['S', 'M', 'L'][steps.indexOf(nxt)]) + ' (nochmal klicken)'; return;
  }
  closeItemMenu();
  if (a.indexOf('color:') === 0) { it.color = a.slice(6); save(); renderOne(it); }
  else if (a.indexOf('stk:') === 0) { var s = a.slice(4); it.stk = it.stk === s ? undefined : s; save(); renderOne(it); if (it.type === 'frame') render(); }
  else if (a.indexOf('rel:') === 0) { var rr = imenu._rel[+a.slice(4)]; if (rr.kind === 'contact') openPanel('contacts', rr.ref); else runGo('item:' + rr.ref); }
  else if (a === 'start') { S.startOverride = { id: it.id, date: isoDay(addDays(1)) }; save(); toast('Morgen startet ORDO in „' + it.title + '“. Übermorgen wieder in der Mitte.'); }
  else if (a === 'grid') { var g = ['none', 'dots', 'lines']; it.grid = g[(g.indexOf(it.grid || 'none') + 1) % 3]; save(); render(); }
  else if (a === 'bg') { var bgs = ['#F7F8FA', '#F6F3EC', '#EEF3F0', '#EEF1F6', '#F3EFF5', '']; it.bg = bgs[(bgs.indexOf(it.bg || '') + 1) % bgs.length] || undefined; save(); render(); }
  else if (a === 'pin') togglePin(it);
  else if (a === 'rename') askText('Neuer Name', it.title).then(function (v) { if (v) { it.title = v.slice(0, 60); save(); render(); } });
  else if (a === 'branch') askText('Name des Zweigs', '', 'z. B. Rechnungen').then(function (v) { if (v) { (it.kids = it.kids || []).push({ label: v.slice(0, 40), go: 'toast:Leerer Zweig. Häng Notizen oder Widgets daran.' }); rs[it.id] = []; save(); render(); } });
  else if (a === 'attach') { setTool('link'); linkFirst = { id: it.id, key: null }; var ae = itemEl(it.id); if (ae) ae.classList.add('link-a'); hint('Mit der Maus über eine Mindmap fahren und den Zweig anklicken'); }
  else if (a === 'vis') { var vs = ['Nur ich', 'Team', 'Firma']; it.vis = vs[(vs.indexOf(it.vis || 'Nur ich') + 1) % vs.length]; save(); renderOne(it); toast('Sichtbar: ' + it.vis); }
  else if (a === 'dup') duplicate([it.id]);
  else if (a === 'share') shareItem(it);
  else if (a === 'del') delItems([it.id]);
  else if (a === 'guest') guestLink(it);
  else if (a === 'handover') handover(it);
  else if (a === 'summary') summarizeFrame(it, true);
  else if (a === 'ocr') ocrImage(it);
  else if (a === 'card') scanCardFromImage(it);
  else if (a === 'group') groupToFrame(sel.slice());
  else if (a === 'print') printFrame(it);
  else if (a === 'lock') { it.locked = !it.locked; save(); render(); toast(it.locked ? 'Gesperrt. Lässt sich nicht mehr aus Versehen verschieben.' : 'Entsperrt.'); }
});
