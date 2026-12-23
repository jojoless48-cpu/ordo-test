/* Post, Kalender und Kontakte direkt beim Anbieter, ohne Server dazwischen. Läuft im Hauptprogramm.
   Zugangsdaten kommen bei jedem Aufruf aus dem entsperrten Tresor und werden hier nie gespeichert oder protokolliert.
   Verbindungen nur verschlüsselt (TLS ab 1.2, gültiges Zertifikat). HTML wird zu Text; nichts wird aus Briefen nachgeladen. */
import { ImapFlow } from 'imapflow'; import nodemailer from 'nodemailer'; import { simpleParser, type AddressObject } from 'mailparser'; import { DAVClient } from 'tsdav'; import ICAL from 'ical.js'; import { convert } from 'html-to-text';
import { resolveMx, resolveSrv } from 'node:dns/promises'; import { readFileSync } from 'node:fs';

export interface Server { host: string; port: number; tls: boolean }
export interface Konto { mail: string; benutzer: string; passwort: string; name?: string; imap?: Server; smtp?: Server; dav?: { kalender?: string; kontakte?: string }; ics?: string }
export interface Adresse { n: string; a: string }
export interface Brief { ordner: 'ein' | 'aus'; uid: number; mid: string; bezug: string[]; von: Adresse; an: Adresse[]; kopie: Adresse[]; antwortAn?: string; wann: number; betreff: string; text: string; neu: boolean; rund: boolean; anh: { n: string; g: number }[] }
type Vorlage = { imap: Server; smtp: Server; dav?: Konto['dav']; hilfe?: { text: string; link: string } };
const ssl = (host: string, port = 993): Server => ({ host, port, tls: true }), start = (host: string, port = 587): Server => ({ host, port, tls: false });
const APPLE = { text: 'Apple verlangt ein eigenes Passwort für andere Programme. Erstelle bei Apple unter „Anmeldung und Sicherheit“ ein app-spezifisches Passwort und setz es hier ein.', link: 'https://account.apple.com' }, GOOGLE = { text: 'Google verlangt ein eigenes Passwort für andere Programme. Dafür muss die Bestätigung in zwei Schritten an sein. Erstelle ein App-Passwort und setz es hier ein.', link: 'https://myaccount.google.com/apppasswords' };
const GMX = { text: 'Erlaube zuerst im Browser unter E-Mail, Einstellungen, „POP3/IMAP Abruf“ den Zugriff. Bei Anmeldung in zwei Schritten brauchst du ein anwendungsspezifisches Passwort.', link: 'https://www.gmx.net' };
export const VORLAGEN: Record<string, Vorlage> = {
  gmail: { imap: ssl('imap.gmail.com'), smtp: ssl('smtp.gmail.com', 465), hilfe: GOOGLE }, icloud: { imap: ssl('imap.mail.me.com'), smtp: start('smtp.mail.me.com'), dav: { kalender: 'https://caldav.icloud.com', kontakte: 'https://contacts.icloud.com' }, hilfe: APPLE },
  gmx: { imap: ssl('imap.gmx.net'), smtp: ssl('mail.gmx.net', 465), dav: { kalender: 'https://caldav.gmx.net', kontakte: 'https://carddav.gmx.net' }, hilfe: GMX }, webde: { imap: ssl('imap.web.de'), smtp: start('smtp.web.de'), dav: { kalender: 'https://caldav.web.de', kontakte: 'https://carddav.web.de' }, hilfe: { ...GMX, link: 'https://web.de' } },
  tonline: { imap: ssl('secureimap.t-online.de'), smtp: ssl('securesmtp.t-online.de', 465), hilfe: { text: 'Die Telekom verlangt ein eigenes „Passwort für E-Mail-Programme“. Lege es im Kundencenter an.', link: 'https://www.telekom.de/kundencenter' } },
  ionos: { imap: ssl('imap.ionos.de'), smtp: ssl('smtp.ionos.de', 465) }, strato: { imap: ssl('imap.strato.de'), smtp: ssl('smtp.strato.de', 465) }, hosteurope: { imap: ssl('wp-imap.webpack.hosteurope.de'), smtp: ssl('wp-smtp.webpack.hosteurope.de', 465) }, allinkl: { imap: ssl('imap.kasserver.com'), smtp: ssl('smtp.kasserver.com', 465) },
  posteo: { imap: ssl('posteo.de'), smtp: ssl('posteo.de', 465), dav: { kalender: 'https://posteo.de:8443', kontakte: 'https://posteo.de:8843' } }, mailbox: { imap: ssl('imap.mailbox.org'), smtp: ssl('smtp.mailbox.org', 465), dav: { kalender: 'https://dav.mailbox.org', kontakte: 'https://dav.mailbox.org' } },
  freenet: { imap: ssl('mx.freenet.de'), smtp: ssl('mx.freenet.de', 465) }, yahoo: { imap: ssl('imap.mail.yahoo.com'), smtp: ssl('smtp.mail.yahoo.com', 465), hilfe: { text: 'Yahoo verlangt ein App-Passwort. Erstelle es in der Kontosicherheit.', link: 'https://login.yahoo.com/account/security' } },
};
const DOMAIN: Record<string, string> = { 'gmail.com': 'gmail', 'googlemail.com': 'gmail', 'icloud.com': 'icloud', 'me.com': 'icloud', 'mac.com': 'icloud', 'gmx.de': 'gmx', 'gmx.net': 'gmx', 'gmx.at': 'gmx', 'gmx.ch': 'gmx', 'web.de': 'webde', 't-online.de': 'tonline', 'magenta.de': 'tonline', 'posteo.de': 'posteo', 'posteo.net': 'posteo', 'mailbox.org': 'mailbox', 'freenet.de': 'freenet', 'yahoo.de': 'yahoo', 'yahoo.com': 'yahoo' };
const MICROSOFT = new Set(['outlook.com', 'outlook.de', 'hotmail.com', 'hotmail.de', 'live.com', 'live.de', 'msn.com']);
const MX: [RegExp, string][] = [[/google(mail)?\.com$/, 'gmail'], [/(kundenserver|ionos)\.\w+$/, 'ionos'], [/(rzone|strato)\.de$/, 'strato'], [/hosteurope\.de$/, 'hosteurope'], [/kasserver\.com$/, 'allinkl'], [/mailbox\.org$/, 'mailbox'], [/posteo\.de$/, 'posteo'], [/icloud\.com$/, 'icloud']];

/* ---------- Anbieter erkennen: nur Fragen an DNS, keine fremden Dienste ---------- */
export interface Fund { art: 'bekannt' | 'geraten' | 'microsoft' | 'unbekannt'; vorlage?: Vorlage }
const zeit = <T>(p: Promise<T>, ms: number): Promise<T | null> => Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
export async function erkenne(mail: string): Promise<Fund> {
  const d = mail.split('@')[1]?.trim().toLowerCase() ?? ''; if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return { art: 'unbekannt' };
  if (DOMAIN[d]) return { art: 'bekannt', vorlage: VORLAGEN[DOMAIN[d]!] }; if (MICROSOFT.has(d)) return { art: 'microsoft' };
  const mx = (await zeit(resolveMx(d), 4000)) ?? []; if (mx.some((m) => /(outlook|office365)\.com$/i.test(m.exchange))) return { art: 'microsoft' };
  for (const m of mx) for (const [r, v] of MX) if (r.test(m.exchange.toLowerCase())) return { art: 'bekannt', vorlage: VORLAGEN[v] };
  const [i, s] = await Promise.all([zeit(resolveSrv('_imaps._tcp.' + d), 3000), zeit(resolveSrv('_submissions._tcp.' + d), 3000)]); if (i?.[0]?.name && s?.[0]?.name) return { art: 'bekannt', vorlage: { imap: ssl(i[0].name, i[0].port), smtp: ssl(s[0].name, s[0].port) } };
  return mx.length ? { art: 'geraten', vorlage: { imap: ssl('imap.' + d), smtp: ssl('smtp.' + d, 465) } } : { art: 'unbekannt' };
}

/* ---------- Verbinden ---------- */
const CA = process.env.ORDO_PRUEF_CA && !process.env.ORDO_GEPACKT ? readFileSync(process.env.ORDO_PRUEF_CA) : undefined, tls = { minVersion: 'TLSv1.2' as const, rejectUnauthorized: true, ...(CA ? { ca: CA } : {}) };
export class PostFehler extends Error { constructor(public code: string) { super(code); } }
function deute(e: unknown): PostFehler {
  if (e instanceof PostFehler) return e; const x = e as { authenticationFailed?: boolean; code?: string; responseCode?: number; message?: string; responseText?: string }, m = `${x.code ?? ''} ${x.message ?? ''} ${x.responseText ?? ''}`;
  if (x.authenticationFailed || x.code === 'EAUTH' || x.responseCode === 535 || /auth|login|credential|401/i.test(m) && !/certificate/i.test(m)) return new PostFehler('anmeldung'); if (/CERT|certificate|self.signed|altname/i.test(m)) return new PostFehler('zertifikat'); if (/ENOTFOUND|EAI_AGAIN/i.test(m)) return new PostFehler('adresse');
  if (x.responseCode && x.responseCode >= 500) return new PostFehler('abgelehnt'); return new PostFehler('netz');
}
async function mitImap<T>(k: Konto, f: (c: ImapFlow) => Promise<T>): Promise<T> {
  if (!k.imap) throw new PostFehler('adresse'); const c = new ImapFlow({ host: k.imap.host, port: k.imap.port, secure: k.imap.tls, ...(k.imap.tls ? {} : { doSTARTTLS: true }), auth: { user: k.benutzer, pass: k.passwort }, logger: false, tls, connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 60_000, clientInfo: { name: 'Unyo' } });
  c.on('error', () => { /* kommt beim Aufruf an */ }); try { await c.connect(); return await f(c); } catch (e) { throw deute(e); } finally { await c.logout().catch(() => c.close()); }
}
const smtp = (k: Konto) => { if (!k.smtp) throw new PostFehler('adresse'); return nodemailer.createTransport({ host: k.smtp.host, port: k.smtp.port, secure: k.smtp.tls, requireTLS: !k.smtp.tls, auth: { user: k.benutzer, pass: k.passwort }, tls, connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 60_000, disableFileAccess: true, disableUrlAccess: true }); };
export async function pruefe(k: Konto): Promise<{ briefe: number }> { const n = await mitImap(k, async (c) => ((await c.status('INBOX', { messages: true })) || { messages: 0 }).messages ?? 0); const t = smtp(k); try { await t.verify(); } catch (e) { throw deute(e); } finally { t.close(); } return { briefe: n }; }

/* ---------- Holen ---------- */
const adr = (x: AddressObject | AddressObject[] | undefined): Adresse[] => (Array.isArray(x) ? x : x ? [x] : []).flatMap((o) => o.value).flatMap((v) => (v.group ? v.group : [v])).filter((v) => v.address).map((v) => ({ n: (v.name ?? '').slice(0, 200), a: v.address!.toLowerCase().slice(0, 254) }));
const putz = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]/g, '').replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 60_000);
/** Ohne Bilder, Skripte und Zählpunkte; Links bleiben als Adresse in eckigen Klammern sichtbar */
const ausHtml = (x: string): string => { try { return convert(x.slice(0, 1_500_000), { wordwrap: false, selectors: [{ selector: 'img', format: 'skip' }, { selector: 'a', options: { hideLinkHrefIfSameAsText: true, ignoreHref: false } }, { selector: 'table', format: 'block' }, ...['h1', 'h2', 'h3'].map((s) => ({ selector: s, options: { uppercase: false } }))], limits: { maxInputLength: 1_500_000 } }); } catch { return x.replace(/<[^>]*>/g, ' '); } };
export interface Stand { ein?: { gueltig: string; uid: number }; aus?: { gueltig: string; uid: number } }
export async function hole(k: Konto, stand: Stand, tage = 60): Promise<{ briefe: Brief[]; stand: Stand; ungelesen: number[] | null }> {
  return mitImap(k, async (c) => {
    const briefe: Brief[] = [], neu: Stand = {}; let ungelesen: number[] | null = null; const ordner = await c.list(), aus = ordner.find((o) => o.specialUse === '\\Sent') ?? ordner.find((o) => /^(sent|gesendet|gesendete (objekte|elemente)|sent (items|messages))$/i.test(o.name));
    for (const [art, pfad] of [['ein', 'INBOX'], ['aus', aus?.path]] as const) {
      if (!pfad) continue; const lock = await c.getMailboxLock(pfad, { readOnly: true });
      try {
        const box = c.mailbox; if (!box) continue; const g = String(box.uidValidity), alt = stand[art]?.gueltig === g ? stand[art]!.uid : 0;
        const ids = ((await c.search(alt ? { uid: `${alt + 1}:*` } : { since: new Date(Date.now() - tage * 864e5) }, { uid: true })) || []).filter((u) => u > alt).sort((a, b) => a - b).slice(alt ? -500 : art === 'ein' ? -300 : -120); let hoch = alt || (Number(box.uidNext) || 1) - 1;
        if (ids.length) for await (const m of c.fetch(ids, { uid: true, flags: true, source: { maxLength: 3_000_000 }, internalDate: true }, { uid: true })) {
          hoch = Math.max(hoch, m.uid); if (!m.source) continue; const p = await simpleParser(m.source, { skipImageLinks: true, skipTextToHtml: true, skipHtmlToText: true, maxHtmlLengthToParse: 1_500_000 }).catch(() => null); if (!p) continue;
          const von = adr(p.from)[0] ?? { n: '', a: 'unbekannt' }, h = p.headers, auto = String(h.get('auto-submitted') ?? '');
          briefe.push({ ordner: art, uid: m.uid, mid: (p.messageId ?? `${g}.${m.uid}@ordo`).slice(0, 500), bezug: [...(Array.isArray(p.references) ? p.references : p.references ? [p.references] : []), ...(p.inReplyTo ? [p.inReplyTo] : [])].slice(-20), von, an: adr(p.to).slice(0, 50), kopie: adr(p.cc).slice(0, 50), ...(adr(p.replyTo)[0] && adr(p.replyTo)[0]!.a !== von.a ? { antwortAn: adr(p.replyTo)[0]!.a } : {}), wann: Math.min(Date.now(), (p.date ?? new Date(m.internalDate ?? Date.now())).getTime() || Date.now()), betreff: (p.subject ?? '').replace(/\s+/g, ' ').slice(0, 300), text: putz(p.text?.trim() ? p.text : p.html ? ausHtml(p.html) : ''), neu: art === 'ein' && !m.flags?.has('\\Seen'), rund: h.has('list-unsubscribe') || h.has('list-id') || h.has('list') || /^(bulk|list|junk)$/i.test(String(h.get('precedence') ?? '')) || (!!auto && auto !== 'no') || /(^|[._+-])(no-?reply|do-?not-?reply|newsletter|mailer-daemon|notifications?)([._+-]|@)/i.test(von.a), anh: p.attachments.filter((a) => !a.related).slice(0, 30).map((a) => ({ n: (a.filename ?? 'Anhang').slice(0, 200), g: a.size })) });
        }
        if (art === 'ein') ungelesen = ((await c.search({ seen: false, since: new Date(Date.now() - 90 * 864e5) }, { uid: true })) || []); neu[art] = { gueltig: g, uid: hoch };
      } finally { lock.release(); }
    }
    return { briefe, stand: neu, ungelesen };
  });
}
export const gelesen = (k: Konto, uids: number[]) => mitImap(k, async (c) => { const l = await c.getMailboxLock('INBOX'); try { await c.messageFlagsAdd(uids, ['\\Seen'], { uid: true }); } finally { l.release(); } });
export async function anhang(k: Konto, ordner: 'ein' | 'aus', uid: number, nr: number): Promise<{ n: string; daten: Uint8Array }> {
  return mitImap(k, async (c) => { const pfad = ordner === 'ein' ? 'INBOX' : (await c.list()).find((o) => o.specialUse === '\\Sent')?.path ?? 'Sent', l = await c.getMailboxLock(pfad, { readOnly: true }); try { const m = await c.fetchOne(uid, { source: true }, { uid: true }); if (!m || !m.source) throw new PostFehler('weg'); const a = (await simpleParser(m.source)).attachments.filter((x) => !x.related)[nr]; if (!a) throw new PostFehler('weg'); return { n: a.filename ?? 'Anhang', daten: a.content }; } finally { l.release(); } });
}

/* ---------- Senden: ein Brief, reiner Text, Kopie in „Gesendet“ ---------- */
export interface Sendung { an: Adresse[]; betreff: string; text: string; antwortAuf?: string; bezug?: string[] }
export async function sende(k: Konto, s: Sendung): Promise<{ mid: string }> {
  if (!s.an.length || s.an.length > 50 || s.an.some((a) => !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(a.a))) throw new PostFehler('empfaenger'); const t = smtp(k), sauber = (x: string) => x.replace(/[\r\n]+/g, ' ').trim();
  const mid = `<${crypto.randomUUID()}@${k.mail.split('@')[1]}>`, brief = { from: { name: sauber(k.name ?? ''), address: k.mail }, to: s.an.map((a) => ({ name: sauber(a.n), address: a.a })), subject: sauber(s.betreff), text: s.text, messageId: mid, ...(s.antwortAuf ? { inReplyTo: s.antwortAuf, references: [...(s.bezug ?? []), s.antwortAuf].slice(-20) } : {}), xMailer: false as const, date: new Date() };
  try { await t.sendMail(brief); } catch (e) { throw deute(e); } finally { t.close(); }
  /* Gmail und iCloud legen selbst ab; sonst hier. Klappt das nicht, ist der Brief trotzdem raus. */
  if (!/gmail\.com$|me\.com$/.test(k.smtp!.host)) await mitImap(k, async (c) => { const raw = await new Promise<Buffer>((ja, nein) => nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail(brief, (e, i) => (e ? nein(e) : ja(i.message as Buffer)))); const o = (await c.list()).find((x) => x.specialUse === '\\Sent' || /^(sent|gesendet)/i.test(x.name)); if (o) await c.append(o.path, raw, ['\\Seen']); }).catch(() => {});
  return { mid };
}

/* ---------- Kalender und Kontakte (CalDAV, CardDAV, Kalender-Link): nur lesen ---------- */
export interface Termin { fern: string; titel: string; tag: string; zeit?: string; min: number; ort?: string; notiz?: string }
const zwei = (n: number) => String(n).padStart(2, '0'), tagVon = (d: Date) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
export function termineAus(ics: string, von: Date, bis: Date): Termin[] {
  const out: Termin[] = []; let comp: ICAL.Component; try { comp = new ICAL.Component(ICAL.parse(ics)); } catch { return out; }
  for (const z of comp.getAllSubcomponents('vtimezone')) { const t = new ICAL.Timezone(z); if (!ICAL.TimezoneService.has(t.tzid)) ICAL.TimezoneService.register(t); }
  const alle = comp.getAllSubcomponents('vevent').map((c) => new ICAL.Event(c)), haupt = alle.filter((e) => !e.isRecurrenceException()); for (const e of alle) if (e.isRecurrenceException()) haupt.find((h) => h.uid === e.uid)?.relateException(e);
  const nimm = (e: ICAL.Event, s: ICAL.Time, en: ICAL.Time) => { if (String(e.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') return; const a = s.toJSDate(), b = en.toJSDate(); if (b < von || a > bis) return; const g = s.isDate, tage = g ? Math.max(1, Math.round((b.getTime() - a.getTime()) / 864e5)) : 1;
    for (let i = 0; i < Math.min(tage, 60); i++) { const d = new Date(a); d.setDate(d.getDate() + i); out.push({ fern: `${e.uid}|${s.toString()}|${i}`, titel: (e.summary || 'Termin').slice(0, 300), tag: tagVon(d), ...(g ? {} : { zeit: `${zwei(a.getHours())}:${zwei(a.getMinutes())}` }), min: g ? 0 : Math.max(5, Math.min(10080, Math.round((b.getTime() - a.getTime()) / 60000))), ...(e.location ? { ort: e.location.slice(0, 300) } : {}), ...(e.description ? { notiz: putz(e.description).slice(0, 2000) } : {}) }); } };
  for (const e of haupt) { if (!e.startDate) continue; if (!e.isRecurring()) { nimm(e, e.startDate, e.endDate); continue; } const it = e.iterator(); let n = 0, t: ICAL.Time | null; while (n++ < 5000 && (t = it.next())) { if (t.toJSDate() > bis) break; const o = e.getOccurrenceDetails(t); nimm(o.item, o.startDate, o.endDate); } if (out.length > 5000) break; }
  return out;
}
const spanne = () => { const v = new Date(), b = new Date(); v.setDate(v.getDate() - 31); b.setDate(b.getDate() + 366); return [v, b] as const; };
async function dav(k: Konto, url: string, art: 'caldav' | 'carddav') { if (!url.startsWith('https://') && !CA) throw new PostFehler('zertifikat'); const c = new DAVClient({ serverUrl: url, credentials: { username: k.benutzer, password: k.passwort }, authMethod: 'Basic', defaultAccountType: art }); await c.login(); return c; }
export async function kalender(k: Konto): Promise<Termin[]> {
  const [von, bis] = spanne(), out: Termin[] = [];
  try {
    if (k.ics) { const u = new URL(k.ics.replace(/^webcal:/, 'https:')); if (u.protocol !== 'https:' && !CA) throw new PostFehler('zertifikat'); const r = await fetch(u, { signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new PostFehler(r.status === 404 || r.status === 403 ? 'weg' : 'netz'); const t = await r.text(); if (!t.includes('BEGIN:VCALENDAR')) throw new PostFehler('weg'); out.push(...termineAus(t, von, bis)); }
    if (k.dav?.kalender) { const c = await dav(k, k.dav.kalender, 'caldav'); for (const cal of await c.fetchCalendars()) { if (cal.components && !cal.components.includes('VEVENT')) continue; for (const o of await c.fetchCalendarObjects({ calendar: cal, timeRange: { start: von.toISOString(), end: bis.toISOString() } })) if (o.data) out.push(...termineAus(String(o.data), von, bis)); } }
  } catch (e) { throw deute(e); }
  return [...new Map(out.map((t) => [t.fern, t])).values()].slice(0, 6000);
}
export async function kontakte(k: Konto): Promise<string> { if (!k.dav?.kontakte) return ''; try { const c = await dav(k, k.dav.kontakte, 'carddav'), out: string[] = []; for (const b of await c.fetchAddressBooks()) for (const o of await c.fetchVCards({ addressBook: b })) if (o.data) out.push(String(o.data)); return out.join('\n').slice(0, 20_000_000); } catch (e) { throw deute(e); } }
/** Kontakte ins Adressbuch des Anbieters legen. Jeder hat einen festen Dateinamen: ein zweites Mal aktualisiert statt verdoppelt. Fremde Einträge werden nie angefasst. */
export async function kontakteHin(k: Konto, l: { id: string; text: string }[]): Promise<{ neu: number; alt: number }> {
  if (!k.dav?.kontakte) throw new PostFehler('weg'); if (l.length > 5000 || l.some((x) => !/^[\w-]{1,64}$/.test(x.id) || !x.text.startsWith('BEGIN:VCARD') || x.text.length > 200_000)) throw new PostFehler('abgelehnt'); let neu = 0, alt = 0;
  try { const c = await dav(k, k.dav.kontakte, 'carddav'), b = (await c.fetchAddressBooks())[0]; if (!b) throw new PostFehler('weg');
    for (const x of l) { const datei = `ordo-${x.id}.vcf`; let r = await c.createVCard({ addressBook: b, filename: datei, vCardString: x.text }); if (r.status === 412) { const url = new URL(datei, b.url.endsWith('/') ? b.url : b.url + '/').href, da = (await c.fetchVCards({ addressBook: b, objectUrls: [url] }))[0]; r = await c.updateVCard({ vCard: { url, data: x.text, etag: da?.etag ?? '*' } }); if (r.ok) alt++; } else if (r.ok) neu++; if (!r.ok) throw new PostFehler(r.status === 401 || r.status === 403 ? 'anmeldung' : r.status >= 500 ? 'netz' : 'abgelehnt'); }
  } catch (e) { throw deute(e); } return { neu, alt };
}
