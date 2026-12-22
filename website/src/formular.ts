import { NEWSLETTER_SOURCE, NEWSLETTER_TIMEOUT, NEWSLETTER_URL } from './config';
import { setze, w } from './zustand';
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const ERFOLG: Record<string, [string, string]> = {
  confirm: ['Fast geschafft', 'Schau in dein Postfach und bestätige.'],
  saved: ['Du stehst auf der Liste.', 'Die Bestätigungsmail kommt, sobald unser Versand läuft.'],
  exists: ['Du bist schon dabei.', 'Diese Adresse steht schon auf der Liste.'],
};
// ANNAHME (vom Auftraggeber zu bestätigen), Text steht in index.html unter dem Formular:
// Das E-Mail-Abo ist jederzeit kündbar. Die 3 Gratismonate enden automatisch, wenn man nichts tut; keine automatische Verlängerung.
export function formular() {
  if (!document.getElementById('formular')) return; // Versand noch nicht eingerichtet
  const f = $<HTMLFormElement>('formular'), mail = $<HTMLInputElement>('mail'), ja = $<HTMLInputElement>('ja'), knopf = $<HTMLButtonElement>('senden'), m = $('meldung');
  const melde = (art: '' | 'fehler' | 'erfolg', titel = '', text = '') => {
    m.replaceChildren(); m.dataset.art = art; if (!art) return;
    if (art === 'erfolg') { const h = document.createElement('h3'); h.textContent = titel; m.append(h); }
    const p = document.createElement('p'); p.textContent = text; m.append(p);
  };
  const pruefe = (feld: HTMLInputElement, id: string, text: string) => { const e = $(id); e.textContent = text; e.hidden = !text; feld.setAttribute('aria-invalid', String(!!text)); return !text; };
  const mailText = () => { const v = mail.value.trim(); return !v ? 'Trag deine E-Mail-Adresse ein.' : /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(v) && mail.validity.typeMismatch === false ? '' : 'Diese Adresse ist nicht vollständig. Sie braucht ein @ und eine Endung wie .de.'; };
  const jaText = () => (ja.checked ? '' : 'Setz den Haken, sonst dürfen wir dir nichts schicken.');
  mail.addEventListener('input', () => { setze('mail', mail.value.trim()); if (mail.getAttribute('aria-invalid') === 'true') pruefe(mail, 'mail-fehler', mailText()); if (w.post === 'fehler') { setze('post', 'leer'); melde(''); } });
  ja.addEventListener('change', () => pruefe(ja, 'ja-fehler', jaText()));
  const scheitert = (text: string) => { setze('post', 'fehler'); melde('fehler', '', text); knopf.disabled = false; knopf.textContent = 'Noch einmal versuchen'; };
  addEventListener('ordo-karte-los', () => f.requestSubmit());
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); if (w.post === 'sendet') return;
    const a = pruefe(mail, 'mail-fehler', mailText()), b = pruefe(ja, 'ja-fehler', jaText()); if (!a || !b) { (a ? ja : mail).focus(); return; }
    if (!navigator.onLine) return scheitert('Du bist gerade offline. Deine Adresse ist noch nicht eingetragen. Versuch es noch einmal, wenn du wieder Netz hast.');
    melde(''); setze('mail', mail.value.trim()); setze('post', 'sendet'); knopf.disabled = true; knopf.textContent = 'Wird gesendet …';
    const halt = new AbortController(), uhr = setTimeout(() => halt.abort(), NEWSLETTER_TIMEOUT);
    try {
      const r = await fetch(NEWSLETTER_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'omit', signal: halt.signal, body: JSON.stringify({ email: mail.value.trim(), consent: true, source: NEWSLETTER_SOURCE, website: (f.elements.namedItem('website') as HTMLInputElement).value }) });
      if (r.status === 429) return scheitert('Das waren zu viele Versuche. Warte ein paar Minuten und versuch es noch einmal.');
      const status = r.ok ? ((await r.json()) as { status?: string }).status : undefined, text = status && Object.hasOwn(ERFOLG, status) ? ERFOLG[status] : undefined;
      if (!text) return scheitert('Das hat nicht geklappt. Deine Adresse ist nicht eingetragen. Versuch es später noch einmal.');
      setze('post', 'erfolg'); f.hidden = true; melde('erfolg', ...text); m.focus({ preventScroll: true });
    } catch { scheitert(navigator.onLine ? 'Wir erreichen unseren Server gerade nicht. Deine Adresse ist nicht eingetragen. Versuch es später noch einmal.' : 'Du bist gerade offline. Deine Adresse ist noch nicht eingetragen. Versuch es noch einmal, wenn du wieder Netz hast.'); }
    finally { clearTimeout(uhr); }
  });
}
