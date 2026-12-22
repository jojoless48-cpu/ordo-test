/** Erkennt das System und bietet die passende Datei an. Am Handy gibt es noch kein Programm, das steht dann ehrlich da. */
const VON = 'https://github.com/jojoless48-cpu/ordo-test/releases/latest/download/', DATEI = { windows: ['Windows', 'ORDO-Windows.exe'], mac: ['Mac', 'ORDO-Mac.dmg'], linux: ['Linux', 'ORDO-Linux.AppImage'] } as const;
export type System = keyof typeof DATEI;
export function system(): System | null { const u = navigator.userAgent; if (/Android|iPhone|iPad|iPod|Mobile/i.test(u) || (/Mac/.test(u) && navigator.maxTouchPoints > 1)) return null; return /Windows/.test(u) ? 'windows' : /Mac/.test(u) ? 'mac' : /Linux|X11/.test(u) ? 'linux' : null; }
export function ladeKnopf(k: HTMLAnchorElement | null) { const s = system(); if (k && s && s !== 'mac') k.textContent = `Für ${DATEI[s][0]} herunterladen`; }
export function ladeSeite() {
  const s = system(), h = document.getElementById('handy'), liste = document.getElementById('dateien'); if (!liste || !h) return; h.hidden = s !== null;
  for (const a of liste.querySelectorAll<HTMLAnchorElement>('a[data-system]')) { const x = a.dataset.system as System; a.href = VON + DATEI[x][1]; a.classList.toggle('zwei', x !== s); }
  if (s) { const li = liste.querySelector(`[data-system=${s}]`)!.closest('li')!; liste.prepend(li); const d = li.querySelector('details'); if (d) d.open = true; }
}
