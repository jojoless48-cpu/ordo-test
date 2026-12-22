/* Leitung zur Vermittlung auf Base44: kurzlebigen Zugang holen, dann ein gewöhnlicher WebSocket. Kein Konto, keine Cookies.
   Vermittelt werden nur versiegelte Signale; Ton und Bild laufen nie hierüber. */
export function base44Dial(origin: string, app: string, room: string): () => Promise<WebSocket> {
  const conn = crypto.randomUUID(), wer = crypto.randomUUID(); // Zufall je Tisch, kein bleibendes Kennzeichen
  return async () => {
    const r = await fetch(`${origin}/api/apps/${app}/actors/Tisch/connection-token`, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'content-type': 'application/json', 'x-app-id': app, 'x-base44-anonymous-id': wer }, body: JSON.stringify({ room, connection_id: conn }), signal: AbortSignal.timeout(8000) });
    if (r.ok) { const j = await r.json() as { websocket_url: string; token: string }; return new WebSocket(`${j.websocket_url}${j.websocket_url.includes('?') ? '&' : '?'}token=${encodeURIComponent(j.token)}`); }
    if (![405, 409, 422, 503].includes(r.status)) throw new Error('Vermittlung ' + r.status);
    return new WebSocket(`${origin.replace(/^http/, 'ws')}/parties/Tisch/${room}?${new URLSearchParams({ _pk: conn, app_id: app, handler: 'Tisch' })}`);
  };
}
