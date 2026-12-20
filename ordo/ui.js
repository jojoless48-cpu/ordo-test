/* ORDO Testversion · Leichter verschieben und jedes Fenster an allen Kanten aufziehen.
   1. Verschieben: Objekte lassen sich auch an Knöpfen, Beschriftungen und Listen greifen (Kalender, Aufgaben, Rechner,
      Bereichs-Titel …). Unter 6 px Bewegung bleibt es ein Klick, darüber wird verschoben und der Klick unterdrückt.
   2. Größere, gut treffbare Anfasser zum Größerziehen von Objekten (auch am Handy).
   3. Jedes Fenster (Dialoge wie Kontakt, Termin, Mail schreiben, Schleuse; Seitenleiste; Call-Seite; Einrichtung)
      lässt sich an allen Kanten und Ecken aufziehen. Die Größe der Dialoge merkt sich ORDO. */
'use strict';

/* ---------------- 1. Greifen an Knöpfen und Beschriftungen ---------------- */
var uiPend = null, uiNoClickUntil = 0;
board.addEventListener('pointerdown', function (e) {
  uiPend = null;
  if (tool !== 'select' || (e.button > 0 && e.pointerType === 'mouse') || e.shiftKey) return;
  var itEl = e.target.closest('.it'); if (!itEl) return;
  var hard = e.target.closest('button, label, a, [data-ev], .ev, li, .card-h, .card-b, .frame-t');
  if (!hard || e.target.closest('input, textarea, select, [contenteditable="true"], [data-resize]')) return;
  if (e.pointerType !== 'mouse' && e.target.closest('.node-t, .rk')) return; // Mindmap-Wischen am Handy bleibt
  var it = byId(itEl.getAttribute('data-id')); if (!it || it.locked) return;
  uiPend = { x: e.clientX, y: e.clientY, it: it, el: itEl, pid: e.pointerId };
}, true);
document.addEventListener('pointermove', function (e) {
  if (!uiPend || e.pointerId !== uiPend.pid || drag) return;
  if (Math.hypot(e.clientX - uiPend.x, e.clientY - uiPend.y) < 6) return;
  var it = uiPend.it, itEl = uiPend.el, p = screenToWorld(uiPend.x, uiPend.y); uiPend = null;
  if (sel.indexOf(it.id) < 0) setSel([it.id]);
  var group = sel.map(byId).filter(Boolean), all = [];
  group.forEach(function (g) { all.push(g); if (g.type === 'frame') S.items.forEach(function (k) { if (k.parent === g.id && all.indexOf(k) < 0) all.push(k); }); });
  drag = { kind: 'move', it: it, p0: p, items: all.map(function (g) { return { it: g, x: g.x, y: g.y }; }), strokes: S.strokes.filter(function (s) { return group.some(function (g) { return g.type === 'frame' && s.f === g.id; }); }).map(function (s) { return { s: s, p: s.p.map(function (q) { return q.slice(); }) }; }), moved: false, el: itEl };
  try { board.setPointerCapture(e.pointerId); } catch (er) {}
  uiNoClickUntil = Date.now() + 600;
}, true);
document.addEventListener('pointerup', function () { uiPend = null; }, true);
document.addEventListener('click', function (e) { if (Date.now() < uiNoClickUntil && e.target.closest && e.target.closest('#board')) { uiNoClickUntil = 0; e.stopPropagation(); e.preventDefault(); } }, true);

/* ---------------- 3. Fenster an allen Kanten aufziehen ---------------- */
/* edges: n, s, e, w, ne, nw, se, sw. centered: Fenster ist mittig ausgerichtet (Breite/Höhe wachsen nach beiden Seiten). */
function gripsAll(el, key, o) {
  if (!el || el._grips) return; el._grips = 1; o = o || {};
  var edges = o.edges || ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
  if (key && UI()[key]) { var z = UI()[key]; if (z.w) { el.style.width = z.w + 'px'; el.style.maxWidth = 'none'; } if (z.h) { el.style.height = z.h + 'px'; el.style.maxHeight = 'none'; } }
  edges.forEach(function (d) {
    var g = document.createElement('span'); g.className = 'grip2 g2-' + d; g.setAttribute('aria-hidden', 'true'); el.appendChild(g);
    g.addEventListener('pointerdown', function (e) {
      if (mobile() && o.desktopOnly) return;
      e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId);
      var r = el.getBoundingClientRect(), s = { x: e.clientX, y: e.clientY, w: r.width, h: r.height }, k = o.centered ? 2 : 1;
      document.body.classList.add('resizing');
      function mv(ev) {
        var dx = ev.clientX - s.x, dy = ev.clientY - s.y, w = s.w, h = s.h;
        if (d.indexOf('e') >= 0) w = s.w + dx * k; if (d.indexOf('w') >= 0) w = s.w - dx * k;
        if (d.indexOf('s') >= 0) h = s.h + dy * k; if (d.indexOf('n') >= 0) h = s.h - dy * k;
        if (d !== 'n' && d !== 's') { el.style.width = clamp(w, o.minW || 260, innerWidth - 16) + 'px'; el.style.maxWidth = 'none'; }
        if (d !== 'e' && d !== 'w' && !o.noH) { el.style.height = clamp(h, o.minH || 140, innerHeight - 16) + 'px'; el.style.maxHeight = 'none'; }
        if (o.onSize) o.onSize(el);
      }
      function up() { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); document.body.classList.remove('resizing'); if (key) { UI()[key] = { w: Math.round(el.offsetWidth), h: o.noH ? 0 : Math.round(el.offsetHeight) }; save(true); } }
      g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
    });
  });
}
function uiGrips() {
  $$('.modal').forEach(function (m) { var bg = m.closest('.modal-bg'); gripsAll(m, bg && bg.id ? 'win-' + bg.id : null, { centered: true, minW: 280, minH: 160 }); });
  var pnl = $('#panel'); if (pnl) gripsAll(pnl, null, { edges: ['w', 'nw', 'sw'], noH: true, minW: 300, desktopOnly: true, onSize: function () { pnl.classList.remove('max'); UI().pw = pnl.offsetWidth; document.documentElement.style.setProperty('--pw', pnl.offsetWidth + 'px'); } });
  ['#callSide', '#coach'].forEach(function (s) { var el = $(s); if (el) gripsAll(el, null, { edges: ['w'], noH: true, minW: 280 }); });
  var p2 = $('#pane2'); if (p2) p2._grips = 1; // Splitscreen hat schon den Trenner
}
uiGrips();
new MutationObserver(function () { uiGrips(); }).observe($('#app'), { childList: true, subtree: true });
/* Doppelklick auf einen Anfasser: Größe zurücksetzen */
document.addEventListener('dblclick', function (e) { var g = e.target.closest('.grip2'); if (!g) return; var el = g.parentNode; el.style.width = el.style.height = el.style.maxWidth = el.style.maxHeight = ''; var bg = el.closest('.modal-bg'); if (bg && UI()['win-' + bg.id]) { delete UI()['win-' + bg.id]; save(true); } });
