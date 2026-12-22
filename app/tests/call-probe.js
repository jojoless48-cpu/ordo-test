/* Läuft vor jeder Seite: merkt sich alle echten Verbindungen, Kameraspuren und Tonkontexte, damit Tests am Browser messen statt an der App. */
(() => {
  const P = window.RTCPeerConnection; window.PCS = [];
  window.RTCPeerConnection = class extends P { constructor(...a) { super(...a); window.PCS.push(this); } };
  window.TRACKS = []; const md = navigator.mediaDevices;
  if (md) for (const k of ['getUserMedia', 'getDisplayMedia']) { const f = md[k].bind(md); md[k] = async (c) => {
    if (window.DENY_VIDEO && c.video && k === 'getUserMedia') throw new DOMException('nein', 'NotAllowedError');
    if (window.DENY_AUDIO && c.audio && k === 'getUserMedia') throw new DOMException('nein', 'NotAllowedError');
    const s = k === 'getDisplayMedia' && window.FAKE_SCREEN ? window.FAKE_SCREEN() : await f(c); window.TRACKS.push(...s.getTracks()); return s; }; }
  const cl = MediaStreamTrack.prototype.clone; MediaStreamTrack.prototype.clone = function () { const t = cl.call(this); window.TRACKS.push(t); return t; };
  const A = window.AudioContext; window.CTX = []; window.AudioContext = class extends A { constructor(...a) { super(...a); window.CTX.push(this); } };
  window.live = () => window.PCS.filter((p) => p.connectionState === 'connected');
  /* Pegel je empfangener Tonspur, über ms gemessen: Spitze und Summe der Energie */
  window.levels = async (ms) => {
    const ctx = new A(); await ctx.resume(); const an = window.live().map((p) => { const t = p.getReceivers().find((r) => r.track.kind === 'audio').track, a = ctx.createAnalyser(); a.fftSize = 2048; ctx.createMediaStreamSource(new MediaStream([t])).connect(a); return { a, fp: p.remoteDescription.sdp.match(/fingerprint:sha-256 (\S+)/)[1], peak: 0, buf: new Float32Array(2048) }; });
    const end = performance.now() + ms; while (performance.now() < end) { for (const x of an) { x.a.getFloatTimeDomainData(x.buf); for (const v of x.buf) x.peak = Math.max(x.peak, Math.abs(v)); } await new Promise((r) => setTimeout(r, 20)); }
    await ctx.close(); return Object.fromEntries(an.map((x) => [x.fp, x.peak]));
  };
  /* Was jede EIGENE Leitung wirklich bekommt: Tonenergie an der Quelle jedes Senders, über ms */
  window.sent = async (ms) => {
    const read = () => Promise.all(window.live().map(async (p) => { let e = 0; (await p.getSenders().find((s) => s.track?.kind === 'audio')?.getStats())?.forEach((r) => { if (r.type === 'media-source') e = r.totalAudioEnergy; }); return [p.remoteDescription.sdp.match(/fingerprint:sha-256 (\S+)/)[1], e]; }));
    const a = Object.fromEntries(await read()); await new Promise((r) => setTimeout(r, ms)); return Object.fromEntries((await read()).map(([k, e]) => [k, e - a[k]]));
  };
  /* Wartet, bis die Spur einer Person `quiet` ms lang vollkommen still war; liefert die Zeit bis dahin oder -1 */
  window.silentFrom = async (fp, quiet, max) => {
    const p = window.live().find((x) => x.remoteDescription.sdp.includes(fp)); if (!p) return -2;
    const ctx = new A(); await ctx.resume(); const an = ctx.createAnalyser(); an.fftSize = 2048; ctx.createMediaStreamSource(new MediaStream([p.getReceivers().find((r) => r.track.kind === 'audio').track])).connect(an);
    const t0 = performance.now(), b = new Float32Array(2048); let since = t0;
    try { for (;;) { an.getFloatTimeDomainData(b); const t = performance.now(); if (b.some((v) => Math.abs(v) > 0.0005)) since = t; if (t - since >= quiet) return Math.round(since - t0); if (t - t0 > max) return -1; await new Promise((r) => setTimeout(r, 15)); } } finally { await ctx.close(); }
  };
  window.ownFp = () => { const p = window.PCS.find((x) => x.localDescription); return p && p.localDescription.sdp.match(/fingerprint:sha-256 (\S+)/)[1]; };
})();
