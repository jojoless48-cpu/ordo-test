/* Echte Verbindungen zu Anbietern. Erster Anbieter: Microsoft 365 / Outlook (Mail, Kalender, Kontakte).
   - Anmeldung direkt beim Anbieter im eigenen Fenster (OAuth 2 mit PKCE). Der ORDO-Server sieht weder Passwort noch Zugangsschlüssel.
   - Zugangsschlüssel liegen in S.secrets und werden wie alles andere Ende-zu-Ende verschlüsselt synchronisiert.
   - Nur Leserechte. Senden kommt später und läuft dann über die Schleuse.
   - Eingelesene Mails, Termine und Kontakte bekommen acc (Konto) und ext (ID beim Anbieter), damit erneutes Abgleichen nichts doppelt anlegt. */
type Rec = Record<string, any>;
type S = Rec & { accounts: Rec[]; contacts: Rec[]; events: Rec[]; mail: Rec[]; secrets?: Record<string, Tok> };
interface Tok { access: string; refresh?: string; exp: number }
interface MsCfg { clientId: string; authority?: string; api?: string }
interface GCfg { clientId: string; auth?: string; people?: string; calendar?: string; userinfo?: string }

const W = () => window as unknown as { S: S; save: (n?: boolean) => void; render?: () => void; rerenderApps?: () => void; toast?: (t: string, o?: Rec) => void; uid: () => string; addLog?: (d: string, w: string, ok: boolean) => void; openGate?: (o: Rec) => void };
const MS_PROV: Record<string, 'mail' | 'kalender' | 'kontakte'> = { outlook: 'mail', ocal: 'kalender', ocon: 'kontakte' };
const G_PROV: Record<string, 'kalender' | 'kontakte'> = { gcal: 'kalender', gcon: 'kontakte' };
const SCOPES: Record<string, string> = { mail: 'Mail.Read', kalender: 'Calendars.Read', kontakte: 'Contacts.Read' };
const NAME: Record<string, string> = { mail: 'Mails', kalender: 'Termine', kontakte: 'Kontakte' };

let cfg: { microsoft?: MsCfg; google?: GCfg } | null = null;
async function config(base: string, token: string) {
  if (!cfg) cfg = (await (await fetch(base + '/api/config', { headers: { authorization: 'Bearer ' + token } })).json()).providers ?? {};
  return cfg!;
}
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rnd = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));

/* Anmeldefenster öffnen und auf den Code warten (oauth.html schickt ihn per postMessage zurück) */
function authorize(url: string, state: string): Promise<string> {
  return authorizeRaw(url, state).then((d) => d.code as string);
}
function authorizeRaw(url: string, state: string): Promise<Rec> {
  return new Promise((res, rej) => {
    const pop = window.open(url, 'ordo-oauth', 'width=520,height=680');
    if (!pop) return rej(new Error('Das Anmeldefenster wurde blockiert. Bitte Pop-ups für ORDO erlauben.'));
    const done = (e: MessageEvent) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'ordo-oauth') return;
      window.removeEventListener('message', done); clearInterval(t);
      if (e.data.state !== state) return rej(new Error('Anmeldung ungültig (state).'));
      if (e.data.error || !(e.data.code || e.data.access_token)) return rej(new Error('Anmeldung abgebrochen.'));
      res(e.data);
    };
    window.addEventListener('message', done);
    const t = setInterval(() => { if (pop.closed) { clearInterval(t); window.removeEventListener('message', done); rej(new Error('Anmeldung abgebrochen.')); } }, 700);
  });
}

class Microsoft {
  auth: string; api: string;
  constructor(private c: MsCfg) { this.auth = (c.authority ?? 'https://login.microsoftonline.com/common') + '/oauth2/v2.0'; this.api = c.api ?? 'https://graph.microsoft.com/v1.0'; }
  scope(cat: string) { return 'openid offline_access User.Read ' + SCOPES[cat]; }
  async login(cat: string): Promise<Tok> {
    const verifier = rnd(48), state = rnd(16), redirect = location.origin + '/oauth.html';
    const challenge = b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    const q = new URLSearchParams({ client_id: this.c.clientId, response_type: 'code', redirect_uri: redirect, response_mode: 'query', scope: this.scope(cat), state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
    const code = await authorize(this.auth + '/authorize?' + q, state);
    return this.token({ grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier, scope: this.scope(cat) });
  }
  async token(body: Record<string, string>): Promise<Tok> {
    const r = await fetch(this.auth + '/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: this.c.clientId, ...body }) });
    const j = await r.json();
    if (!r.ok || !j.access_token) throw new Error('Microsoft hat die Anmeldung nicht bestätigt.');
    return { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 - 60_000 };
  }
  async get(tok: Tok, cat: string, path: string): Promise<Rec> {
    if (Date.now() > tok.exp && tok.refresh) Object.assign(tok, await this.token({ grant_type: 'refresh_token', refresh_token: tok.refresh, scope: this.scope(cat) }));
    const r = await fetch(path.startsWith('http') ? path : this.api + path, { headers: { authorization: 'Bearer ' + tok.access, prefer: 'outlook.timezone="Europe/Berlin", outlook.body-content-type="text"' } });
    if (r.status === 401) throw new Error('Zugang abgelaufen. Bitte neu verbinden.');
    if (!r.ok) throw new Error('Microsoft antwortet nicht (' + r.status + ').');
    return r.json();
  }
  async all(tok: Tok, cat: string, path: string, max = 500): Promise<Rec[]> {
    const out: Rec[] = []; let next: string | undefined = path;
    while (next && out.length < max) { const j = await this.get(tok, cat, next); out.push(...(j.value ?? [])); next = j['@odata.nextLink']; }
    return out.slice(0, max);
  }
}

/* Google: reine Browser-Anmeldung ohne geheimen Schlüssel (Token-Verfahren). Zugang gilt etwa eine Stunde;
   danach fragt ORDO beim nächsten Abgleich höflich nach einer neuen Anmeldung. Gmail folgt später (Google verlangt dafür eine Prüfung). */
const G_SCOPE: Record<string, string> = { kalender: 'https://www.googleapis.com/auth/calendar.readonly', kontakte: 'https://www.googleapis.com/auth/contacts.readonly' };
class Google {
  constructor(private c: GCfg) {}
  url(k: 'people' | 'calendar' | 'userinfo') { return (this.c[k] ?? { people: 'https://people.googleapis.com', calendar: 'https://www.googleapis.com/calendar/v3', userinfo: 'https://openidconnect.googleapis.com/v1/userinfo' }[k]); }
  async login(cat: string): Promise<Tok> {
    const state = rnd(16), redirect = location.origin + '/oauth.html';
    const q = new URLSearchParams({ client_id: this.c.clientId, response_type: 'token', redirect_uri: redirect, scope: 'openid email ' + G_SCOPE[cat], state, include_granted_scopes: 'true', prompt: 'select_account' });
    const d = await authorizeRaw((this.c.auth ?? 'https://accounts.google.com/o/oauth2/v2/auth') + '?' + q, state);
    if (!d.access_token) throw new Error('Google hat die Anmeldung nicht bestätigt.');
    return { access: String(d.access_token), exp: Date.now() + (Number(d.expires_in) || 3600) * 1000 - 60_000 };
  }
  async get(tok: Tok, url: string): Promise<Rec> {
    if (Date.now() > tok.exp) throw new Error('Google-Zugang abgelaufen. Bitte neu verbinden.');
    const r = await fetch(url, { headers: { authorization: 'Bearer ' + tok.access } });
    if (r.status === 401) throw new Error('Google-Zugang abgelaufen. Bitte neu verbinden.');
    if (!r.ok) throw new Error('Google antwortet nicht (' + r.status + ').');
    return r.json();
  }
  async all(tok: Tok, url: string, key: string, max = 1000): Promise<Rec[]> {
    const out: Rec[] = []; let page = '';
    do { const j = await this.get(tok, url + (page ? '&pageToken=' + encodeURIComponent(page) : '')); out.push(...(j[key] ?? [])); page = j.nextPageToken ?? ''; } while (page && out.length < max);
    return out.slice(0, max);
  }
}

const day = (d: Date) => d.toISOString().slice(0, 10);
/* Abgleich: Neues anlegen, Geändertes aktualisieren, beim Anbieter Gelöschtes entfernen (nur Einträge dieses Kontos) */
function merge(list: Rec[], acc: string, items: Rec[], make: (x: Rec) => Rec) {
  const seen = new Set<string>(); let added = 0;
  for (const x of items) {
    const v = make(x); seen.add(v.ext);
    const cur = list.find((e) => e.acc === acc && e.ext === v.ext) ?? list.find((e) => e.ext === v.ext && Array.isArray(e.src) && e.src.includes(acc));
    if (cur) Object.assign(cur, v, { id: cur.id }); else { list.push({ id: W().uid(), ...v }); added++; }
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i]!.acc === acc && list[i]!.ext && !seen.has(list[i]!.ext)) list.splice(i, 1);
  return added;
}

export async function syncGoogle(g: Google, a: Rec): Promise<number> {
  const s = W().S, tok = s.secrets?.[a.id]; if (!tok) throw new Error('Kein Zugang gespeichert.');
  let n = 0;
  if (a.cat === 'kontakte') {
    const xs = await g.all(tok, g.url('people') + '/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations,biographies&pageSize=200', 'connections');
    n = merge(s.contacts, a.id, xs, (x) => ({ acc: a.id, ext: x.resourceName, src: ['c0', a.id], name: x.names?.[0]?.displayName || x.emailAddresses?.[0]?.value || 'Ohne Namen', firm: x.organizations?.[0]?.name ?? '', role: x.organizations?.[0]?.title ?? '', branch: '', kind: 'geschäftlich', event: '', date: day(new Date()), where: 'Google', email: x.emailAddresses?.[0]?.value ?? '', phone: x.phoneNumbers?.[0]?.value ?? '', link: '', tags: [], keep: 0, last: day(new Date()), notes: x.biographies?.[0]?.value ? [{ d: day(new Date()), t: String(x.biographies[0].value).slice(0, 500) }] : [] }));
  } else if (a.cat === 'kalender') {
    const from = new Date(Date.now() - 7 * 864e5), to = new Date(Date.now() + 90 * 864e5);
    const xs = await g.all(tok, g.url('calendar') + `/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(from.toISOString())}&timeMax=${encodeURIComponent(to.toISOString())}`, 'items');
    const hm = (v?: string) => { if (!v) return ''; const d = new Date(v); return isNaN(+d) ? '' : d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }); };
    const dd = (v?: Rec) => v?.date ?? (v?.dateTime ? new Date(v.dateTime).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }) : '');
    n = merge(s.events, a.id, xs.filter((x) => x.status !== 'cancelled'), (x) => ({ acc: a.id, ext: x.id, day: dd(x.start), time: hm(x.start?.dateTime), end: hm(x.end?.dateTime), t: x.summary || '(ohne Titel)', who: (x.attendees ?? []).filter((p: Rec) => !p.self).map((p: Rec) => p.displayName || p.email).slice(0, 4).join(', '), where: x.location ?? '' }));
  }
  a.synced = Date.now();
  return n;
}

export async function syncAccount(ms: Microsoft, a: Rec): Promise<number> {
  const s = W().S, tok = s.secrets?.[a.id]; if (!tok) throw new Error('Kein Zugang gespeichert.');
  let n = 0;
  if (a.cat === 'kontakte') {
    const xs = await ms.all(tok, a.cat, '/me/contacts?$top=100&$select=id,displayName,companyName,jobTitle,emailAddresses,mobilePhone,businessPhones,personalNotes');
    n = merge(s.contacts, a.id, xs, (x) => ({ acc: a.id, ext: x.id, src: ['c0', a.id], name: x.displayName || (x.emailAddresses?.[0]?.address ?? 'Ohne Namen'), firm: x.companyName ?? '', role: x.jobTitle ?? '', branch: '', kind: 'geschäftlich', event: '', date: day(new Date()), where: 'Outlook', email: x.emailAddresses?.[0]?.address ?? '', phone: x.mobilePhone || x.businessPhones?.[0] || '', link: '', tags: [], keep: 0, last: day(new Date()), notes: x.personalNotes ? [{ d: day(new Date()), t: String(x.personalNotes).slice(0, 500) }] : [] }));
    for (const c of s.contacts) if (c.acc === a.id && !c.notes) c.notes = [];
  } else if (a.cat === 'kalender') {
    const from = new Date(Date.now() - 7 * 864e5), to = new Date(Date.now() + 90 * 864e5);
    const xs = await ms.all(tok, a.cat, `/me/calendarview?startDateTime=${from.toISOString()}&endDateTime=${to.toISOString()}&$top=100&$select=id,subject,start,end,isAllDay,location,attendees`);
    n = merge(s.events, a.id, xs, (x) => { const st = String(x.start?.dateTime ?? ''); return { acc: a.id, ext: x.id, day: st.slice(0, 10), time: x.isAllDay ? '' : st.slice(11, 16), end: x.isAllDay ? '' : String(x.end?.dateTime ?? '').slice(11, 16), t: x.subject || '(ohne Titel)', who: (x.attendees ?? []).map((p: Rec) => p.emailAddress?.name).filter(Boolean).slice(0, 4).join(', '), where: x.location?.displayName ?? '' }; });
  } else if (a.cat === 'mail') {
    const xs = await ms.all(tok, a.cat, '/me/mailFolders/inbox/messages?$top=50&$select=id,subject,from,receivedDateTime,isRead,bodyPreview,body', 50);
    n = merge(s.mail, a.id, xs, (x) => ({ acc: a.id, ext: x.id, box: 'in', from: x.from?.emailAddress?.name ?? '', addr: x.from?.emailAddress?.address ?? '', sub: x.subject || '(ohne Betreff)', body: String(x.body?.content ?? x.bodyPreview ?? '').slice(0, 20000), at: Date.parse(x.receivedDateTime) || Date.now(), read: !!x.isRead }));
  }
  a.synced = Date.now();
  return n;
}

/* Einstieg aus der Oberfläche („Konto verbinden“) */
export function installConnect(base: string, token: () => string) {
  let ms: Microsoft | null = null;
  const getMs = async () => { if (ms) return ms; const c = (await config(base, token())).microsoft; if (!c?.clientId) return null; return (ms = new Microsoft(c)); };
  (window as unknown as Rec).ordoConnect = async (cat: string, prov: string) => {
    const w = W();
    if (G_PROV[prov] === cat) return connectGoogle(cat, prov);
    if (prov === 'gmail') { w.toast?.('Gmail kommt später: Google verlangt für das Lesen von Mails eine eigene Sicherheitsprüfung. Google Kalender und Kontakte gehen schon.'); return; }
    if (MS_PROV[prov] !== cat) { w.toast?.('Diese Verbindung wird als Nächstes gebaut. Bis dahin legt ORDO keine Beispieldaten an.'); return; }
    const m = await getMs();
    if (!m) { w.toast?.('Microsoft ist auf diesem ORDO-Server noch nicht eingerichtet (Anwendungs-ID fehlt).'); return; }
    w.openGate?.({ title: 'Outlook verbinden', what: 'Nur lesen: ' + NAME[cat] + ' aus deinem Microsoft-Konto', dest: 'Integration Outlook', who: 'Microsoft',
      notIn: 'ORDO schickt nichts an Microsoft. Die Anmeldung läuft direkt bei Microsoft; dein Passwort sieht ORDO nie.', okMsg: 'Anmeldefenster geöffnet …',
      onYes: async () => {
        try {
          const tok = await m.login(cat);
          const me = await m.get(tok, cat, '/me?$select=mail,userPrincipalName,displayName');
          const s = w.S, label = me.mail || me.userPrincipalName || 'Microsoft-Konto';
          let a = s.accounts.find((x) => x.prov === prov && x.label === label);
          if (!a) { a = { id: w.uid(), cat, prov, label, on: true, at: day(new Date()), real: true }; s.accounts.push(a); }
          (s.secrets ??= {})[a.id] = tok;
          const n = await syncAccount(m, a);
          w.addLog?.('Integration Outlook', 'Verbunden: ' + label + ' (' + NAME[cat] + ', nur lesen)', true);
          w.save(); w.render?.(); w.rerenderApps?.();
          w.toast?.(label + ' verbunden. ' + n + ' ' + NAME[cat] + ' übernommen.');
        } catch (e) { w.toast?.((e as Error).message); }
      } });
  };
  let g: Google | null = null;
  const getG = async () => { if (g) return g; const c = (await config(base, token())).google; if (!c?.clientId) return null; return (g = new Google(c)); };
  const connectGoogle = async (cat: string, prov: string) => {
    const w = W(), gg = await getG();
    if (!gg) { w.toast?.('Google ist auf diesem ORDO-Server noch nicht eingerichtet (Client-ID fehlt).'); return; }
    w.openGate?.({ title: 'Google verbinden', what: 'Nur lesen: ' + NAME[cat] + ' aus deinem Google-Konto', dest: 'Integration Google', who: 'Google',
      notIn: 'ORDO schickt nichts an Google. Die Anmeldung läuft direkt bei Google; dein Passwort sieht ORDO nie.', okMsg: 'Anmeldefenster geöffnet …',
      onYes: async () => {
        try {
          const tok = await gg.login(cat);
          const me = await gg.get(tok, gg.url('userinfo'));
          const s = w.S, label = me.email || 'Google-Konto';
          let a = s.accounts.find((x) => x.prov === prov && x.label === label);
          if (!a) { a = { id: w.uid(), cat, prov, label, on: true, at: day(new Date()), real: true }; s.accounts.push(a); }
          (s.secrets ??= {})[a.id] = tok; delete a.relogin;
          const n = await syncGoogle(gg, a);
          w.addLog?.('Integration Google', 'Verbunden: ' + label + ' (' + NAME[cat] + ', nur lesen)', true);
          w.save(); w.render?.(); w.rerenderApps?.();
          w.toast?.(label + ' verbunden. ' + n + ' ' + NAME[cat] + ' übernommen.');
        } catch (e) { w.toast?.((e as Error).message); }
      } });
  };
  /* Regelmäßig abgleichen (alle 10 Minuten, nur solange ORDO offen ist) */
  const tick = async () => {
    const m = await getMs().catch(() => null), s = W().S; if (!s?.accounts) return;
    let changed = false;
    if (m) for (const a of s.accounts.filter((x) => x.real && x.on && MS_PROV[x.prov])) { try { await syncAccount(m, a); changed = true; } catch { /* nächster Versuch beim nächsten Abgleich */ } }
    const gg = await getG().catch(() => null);
    if (gg) for (const a of s.accounts.filter((x) => x.real && x.on && G_PROV[x.prov])) {
      try { await syncGoogle(gg, a); changed = true; }
      catch { if (!a.relogin) { a.relogin = true; changed = true; W().toast?.('Google (' + a.label + '): bitte kurz neu verbinden, der Zugang ist abgelaufen.', { label: 'Neu verbinden', act: () => void connectGoogle(a.cat, a.prov) }); } }
    }
    if (changed) { W().save(); W().render?.(); W().rerenderApps?.(); }
  };
  setInterval(() => void tick(), 10 * 60_000);
  (window as unknown as Rec).ordoSyncNow = tick;
}
