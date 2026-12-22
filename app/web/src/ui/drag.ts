/* Ziehen in Listen, Faden und Kalender: Maus nach 4 px, Finger nach kurzem Halten (damit Wischen weiter blättert). Esc bricht ab. */
export interface Drag { move(e: PointerEvent): void; end(e: PointerEvent | null): void }
export function press<T>(root: HTMLElement, pick: (e: PointerEvent) => T | null, start: (t: T, e: PointerEvent) => Drag | null, hold = 260): void {
  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const t = pick(e); if (t === null) return;
    const x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === 'touch'; let d: Drag | null = null, last = e, timer = 0;
    const begin = () => { d = start(t, e); if (d) { document.documentElement.classList.add('zieht'); if (touch) navigator.vibrate?.(8); d.move(last); } else stop(); };
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return; last = m;
      if (d) { d.move(m); return; }
      const far = Math.hypot(m.clientX - x0, m.clientY - y0); if (touch) { if (far > 8) stop(); } else if (far > 4) begin();
    };
    const up = (m: PointerEvent) => { if (m.pointerId !== e.pointerId) return; const was = d; stop(); if (was) { swallow(); was.end(m); } };
    const cancel = () => { const was = d; stop(); if (was) { swallow(); was.end(null); } };
    const key = (k: KeyboardEvent) => { if (k.key === 'Escape' && d) { k.stopPropagation(); k.preventDefault(); cancel(); } };
    const block = (m: TouchEvent) => { if (d) m.preventDefault(); };
    const stop = () => { clearTimeout(timer); d = null; document.documentElement.classList.remove('zieht'); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key, true); root.removeEventListener('touchmove', block); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', key, true); root.addEventListener('touchmove', block, { passive: false });
    if (touch) timer = window.setTimeout(begin, hold);
  });
}
/** Der Klick, den der Browser nach dem Loslassen noch schickt, soll nichts öffnen */
function swallow(): void { const f = (e: Event) => { e.stopPropagation(); e.preventDefault(); }; addEventListener('click', f, { capture: true, once: true }); setTimeout(() => removeEventListener('click', f, true), 0); }
