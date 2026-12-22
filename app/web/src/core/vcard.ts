import type { Contact } from './model.js';
/** Liest vCard 2.1–4.0: Name, Firma, Rolle, Telefon, Mobil, erste E-Mail, Website, Anschrift, Notiz */
export function parseVcards(text: string): (Pick<Contact, 'name'> & Partial<Contact>)[] {
  const un = (v: string) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim(), out: (Pick<Contact, 'name'> & Partial<Contact>)[] = [];
  const quoted = (v: string) => { const b: number[] = []; for (let i = 0; i < v.length; i++) if (v[i] === '=' && /^[0-9a-f]{2}$/i.test(v.slice(i + 1, i + 3))) { b.push(parseInt(v.slice(i + 1, i + 3), 16)); i += 2; } else b.push(...new TextEncoder().encode(v[i]!)); return new TextDecoder().decode(new Uint8Array(b)); };
  for (const card of text.replace(/=\r?\n/g, '').replace(/\r?\n[ \t]/g, '').split(/BEGIN:VCARD/i).slice(1)) {
    const c: Partial<Contact> = {}; let n = '';
    for (const line of card.split(/\r?\n/)) {
      const m = /^(?:[\w-]+\.)?([\w-]+)((?:;[^:]*)?):(.*)$/.exec(line); if (!m) continue; const k = m[1]!.toUpperCase(), raw = /QUOTED-PRINTABLE/i.test(m[2]!) ? quoted(m[3]!) : m[3]!, v = un(raw); if (!v) continue;
      if (k === 'FN') c.name = v; else if (k === 'N') n = raw.split(/(?<!\\);/).map(un).slice(0, 2).reverse().filter(Boolean).join(' '); else if (k === 'ORG') c.firm ??= un(raw.split(/(?<!\\);/)[0]!); else if (k === 'TITLE' || k === 'ROLE') c.role ??= v; else if (k === 'TEL') { const t = v.replace(/^tel:/i, ''); if (/CELL|MOBILE/i.test(m[2]!)) { if (c.mobil) c.phone ??= t; else c.mobil = t; } else if (!/FAX/i.test(m[2]!)) c.phone ??= t; } else if (k === 'URL') { if (/linkedin|xing/i.test(v)) (c.links ??= []).push(/^https?:/i.test(v) ? v : 'https://' + v); else c.web ??= v.replace(/^https?:\/\//i, ''); } else if (k === 'ADR') { const a = raw.split(/(?<!\\);/).map(un), s = [a[2], [a[5], a[3]].filter(Boolean).join(' '), a[6]].filter(Boolean).join(', '); if (s) c.adresse ??= s; } else if (k === 'EMAIL') c.email ??= v; else if (k === 'NOTE') c.note ??= v;
    }
    const name = c.name || n || c.firm || c.email; if (name) out.push({ ...c, name });
  }
  return out;
}
