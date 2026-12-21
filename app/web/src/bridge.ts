/* Brücke zwischen der ORDO-Oberfläche (Zustand S) und dem verschlüsselten Speicher.
   S wird in viele kleine Objekte zerlegt (jedes Whiteboard-Objekt, jeder Kontakt, jeder Termin … einzeln),
   damit zwei Geräte gleichzeitig an verschiedenen Dingen arbeiten können, ohne sich zu stören. */

export type Piece = { k: string; t: 'v'; v: unknown } | { k: string; t: 'l' } | { k: string; t: 'e'; i: number; e: unknown };
type Rec = Record<string, unknown>;

const isIdList = (v: unknown): v is Rec[] =>
  Array.isArray(v) && v.length > 0 && v.every((e) => e && typeof e === 'object' && !Array.isArray(e) && (typeof (e as Rec).id === 'string' || typeof (e as Rec).id === 'number'));

async function idFor(s: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  let b = ''; for (const x of h.slice(0, 24)) b += String.fromCharCode(x);
  return 'o' + btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/* Zerlegt S in Teile: Map Objekt-ID → Teil */
export async function split(S: Rec): Promise<Map<string, Piece>> {
  const out = new Map<string, Piece>();
  for (const k of Object.keys(S)) {
    const v = S[k];
    if (isIdList(v)) {
      out.set(await idFor('l:' + k), { k, t: 'l' });
      for (let i = 0; i < v.length; i++) out.set(await idFor('e:' + k + ':' + String(v[i]!.id)), { k, t: 'e', i, e: v[i] });
    } else out.set(await idFor('v:' + k), { k, t: 'v', v });
  }
  return out;
}

/* Setzt S aus Teilen wieder zusammen (Reihenfolge der Listen bleibt erhalten) */
export function join(pieces: Iterable<Piece>): Rec {
  const S: Rec = {}, lists = new Map<string, { i: number; e: unknown }[]>();
  for (const p of pieces) {
    if (p.t === 'v') S[p.k] = p.v;
    else if (p.t === 'l') { if (!lists.has(p.k)) lists.set(p.k, []); }
    else { const l = lists.get(p.k) ?? []; l.push({ i: p.i, e: p.e }); lists.set(p.k, l); }
  }
  for (const [k, l] of lists) S[k] = l.sort((a, b) => a.i - b.i).map((x) => x.e);
  return S;
}
