/* Echte App: Personen und Anrufe.
   Personen einladen (Team-Fläche, Schlüssel werden Ende-zu-Ende verpackt), Sicherheitsnummern vergleichen,
   Video- und Sprachanrufe über das eigene ORDO-Anrufsystem (client/src/call.ts). */
import { OrdoClient } from '../../client/src/client.js';
import { OrdoCall, CallRouter } from '../../client/src/call.js';
import { fingerprint } from '../../client/src/crypto.js';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const toast = (t: string) => (window as unknown as { toast?: (t: string) => void }).toast?.(t);

export class Calls {
  router: CallRouter;
  private call: OrdoCall | null = null;
  private names = new Map<string, string>();
  private ringT: ReturnType<typeof setTimeout> | undefined;
  constructor(private c: OrdoClient) {
    this.router = new CallRouter(c, (from, space, s) => void this.incoming(from, space, s));
    for (const id of ['ordoPeople', 'ordoCall']) { const d = document.createElement('div'); d.id = id; d.className = 'og oc'; d.hidden = true; document.body.appendChild(d); }
  }
  route(ev: { type: string }) { if (ev.type === 'signal') void this.router.route(ev); if (ev.type === 'spaces' && !$('#ordoPeople').hidden) void this.people(); }

  /* ---------- Personen ---------- */
  async people(msg = '') {
    const box = $('#ordoPeople'); box.hidden = false;
    box.innerHTML = `<div class="og-box oc-box" role="dialog" aria-modal="true" aria-labelledby="ocT"><h1 id="ocT">Personen</h1><p class="og-m">Lädt …</p></div>`;
    const spaces = (await this.c.listSpaces()).filter((s) => s.kind === 'team');
    const seen = new Map<string, { email: string; space: string; fp: string }>();
    for (const s of spaces) for (const m of await this.c.members(s.id)) if (m.userId !== this.c.userId && !seen.has(m.userId)) seen.set(m.userId, { email: m.email, space: s.id, fp: await fingerprint(m.publicKey) });
    for (const [id, p] of seen) this.names.set(id, p.email);
    box.innerHTML = `<div class="og-box oc-box" role="dialog" aria-modal="true" aria-labelledby="ocT"><h1 id="ocT">Personen</h1>
      <p class="og-m">Deine Sicherheitsnummer: <b class="oc-fp">${esc(await this.c.myFingerprint())}</b><br>Vergleicht die Nummern einmal persönlich oder am Telefon. Stimmen sie, liest niemand mit.</p>
      <form id="ocInv" class="oc-inv"><label class="og-f">Person einladen (E-Mail eines ORDO-Kontos)<input name="e" type="email" required autocomplete="off"></label><button class="og-go" type="submit">Einladen</button></form>
      <p class="og-err" id="ocErr" role="alert">${esc(msg)}</p>
      <ul class="oc-list">${[...seen].map(([id, p]) => `<li><span><b>${esc(p.email)}</b><small>Sicherheitsnummer ${esc(p.fp)}</small></span><button type="button" data-occ="${id}" data-sp="${p.space}" data-v="1">Video</button><button type="button" data-occ="${id}" data-sp="${p.space}" data-v="0">Anruf</button></li>`).join('') || '<li class="oc-empty">Noch niemand. Lade jemanden ein.</li>'}</ul>
      <div class="og-alt"><button type="button" id="ocClose">Schließen</button></div></div>`;
    $('#ocClose').onclick = () => { box.hidden = true; };
    ($('#ocInv') as HTMLFormElement).onsubmit = async (e) => {
      e.preventDefault(); const email = String(new FormData(e.target as HTMLFormElement).get('e')).trim();
      try {
        const team = spaces.find((s) => s.role === 'owner') ?? await this.c.createTeamSpace('Team');
        const r = await this.c.invite(team.id, email, 'editor');
        await this.people('Eingeladen. Sicherheitsnummer von ' + email + ': ' + r.fingerprint);
      } catch (err) { $('#ocErr').textContent = (err as { code?: string }).code === 'not_found' ? 'Zu dieser E-Mail gibt es noch kein ORDO-Konto.' : 'Einladen hat nicht geklappt.'; }
    };
    box.querySelectorAll<HTMLElement>('[data-occ]').forEach((b) => { b.onclick = () => { box.hidden = true; void this.start(b.dataset.occ!, b.dataset.sp!, b.dataset.v === '1'); }; });
  }

  /* ---------- Anrufen ---------- */
  private async media(video: boolean) {
    try { return await navigator.mediaDevices.getUserMedia({ audio: true, video }); }
    catch { toast(video ? 'Kamera oder Mikrofon nicht freigegeben.' : 'Mikrofon nicht freigegeben.'); return null; }
  }
  async start(peer: string, space: string, video: boolean) {
    if (this.call) return toast('Du bist schon in einem Anruf.');
    const local = await this.media(video); if (!local) return;
    this.call = this.router.add(new OrdoCall(this.c, space, local, this.events()));
    await this.call.init();
    this.view(local, 'Ruft ' + (this.names.get(peer) ?? 'an') + ' …');
    try { await this.call.ring(peer, this.c.email); } catch { toast('Keine Verbindung zum Server.'); return this.end(); }
    this.ringT = setTimeout(() => { if (this.call && !this.call.peersList().length) { toast('Keine Antwort.'); void this.end(); } }, 45_000);
  }
  private async incoming(from: string, space: string, s: { call: string; video: boolean; name?: string }) {
    if (this.call) { await this.c.sendSignal(space, from, { k: 'decline', call: s.call }).catch(() => {}); return; }
    const who = s.name ?? this.names.get(from) ?? 'Jemand';
    const box = $('#ordoCall'); box.hidden = false;
    box.innerHTML = `<div class="og-box oc-box oc-ring" role="alertdialog" aria-labelledby="ocR"><h1 id="ocR">${esc(who)} ruft an</h1><p class="og-m">${s.video ? 'Videoanruf' : 'Sprachanruf'} · Ende-zu-Ende verschlüsselt</p>
      <div class="oc-acts"><button class="og-go" id="ocYes">Annehmen</button>${s.video ? '<button class="og-go oc-sec" id="ocAudio">Nur Ton</button>' : ''}<button class="og-go oc-red" id="ocNo">Ablehnen</button></div></div>`;
    const go = async (video: boolean) => {
      const local = await this.media(video); if (!local) return decline();
      this.call = this.router.add(new OrdoCall(this.c, space, local, this.events(), s.call));
      await this.call.init(); this.view(local, 'Verbinde …'); await this.call.accept(from);
    };
    const decline = () => { box.hidden = true; void this.c.sendSignal(space, from, { k: 'decline', call: s.call }).catch(() => {}); };
    $('#ocYes').onclick = () => void go(s.video);
    const a = document.getElementById('ocAudio'); if (a) a.onclick = () => void go(false);
    $('#ocNo').onclick = decline;
  }
  private events() {
    return {
      onTrack: (peer: string, st: MediaStream) => {
        let v = document.querySelector<HTMLVideoElement>(`#ordoCall video[data-peer="${peer}"]`);
        if (!v) { v = document.createElement('video'); v.dataset.peer = peer; v.autoplay = true; v.setAttribute('playsinline', ''); $('#ocGrid')?.appendChild(v); }
        if (v.srcObject !== st) { v.srcObject = st; void v.play().catch(() => {}); }
      },
      onState: (peer: string, st: string) => {
        const info = document.getElementById('ocInfo');
        if (st === 'connected') { clearTimeout(this.ringT); if (info) info.textContent = 'Verbunden · Ende-zu-Ende verschlüsselt'; void this.call?.safetyCode(peer).then((c) => { const e = document.getElementById('ocCode'); if (e && c) e.textContent = 'Sicherheitscode ' + c; }); }
        if (st === 'declined') { toast('Abgelehnt.'); void this.end(); }
        if (st === 'ended' || st === 'failed') { toast(st === 'failed' ? 'Verbindung verloren.' : 'Anruf beendet.'); if (this.call && !this.call.peersList().length) void this.end(); }
        if (st === 'disconnected' && info) info.textContent = 'Verbindung wackelt …';
      },
    };
  }
  private view(local: MediaStream, info: string) {
    const box = $('#ordoCall'); box.hidden = false;
    box.innerHTML = `<div class="oc-view" role="dialog" aria-label="Anruf"><div id="ocGrid" class="oc-grid"></div><video id="ocMe" class="oc-me" muted autoplay playsinline></video>
      <div class="oc-bar"><span id="ocInfo">${esc(info)}</span><span id="ocCode" class="oc-code"></span>
      <button type="button" id="ocMic" aria-pressed="false">Mikro</button>${local.getVideoTracks().length ? '<button type="button" id="ocCam" aria-pressed="false">Kamera</button>' : ''}<button type="button" id="ocEnd" class="oc-red">Auflegen</button></div></div>`;
    const me = $('#ocMe') as HTMLVideoElement; me.srcObject = local; if (!local.getVideoTracks().length) me.hidden = true;
    const tog = (id: string, kind: 'audio' | 'video') => { const b = document.getElementById(id); if (!b) return; b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); this.call?.setMuted(kind, on); }; };
    tog('ocMic', 'audio'); tog('ocCam', 'video');
    $('#ocEnd').onclick = () => void this.end();
  }
  async end() {
    clearTimeout(this.ringT);
    const c = this.call; this.call = null;
    if (c) { await c.hangup(); this.router.calls.delete(c.id); }
    document.querySelectorAll<HTMLVideoElement>('#ordoCall video').forEach((v) => { const s = v.srcObject as MediaStream | null; if (v.id === 'ocMe') s?.getTracks().forEach((t) => t.stop()); v.srcObject = null; });
    $('#ordoCall').hidden = true; $('#ordoCall').innerHTML = '';
  }
}
