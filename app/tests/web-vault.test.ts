import { describe, expect, it } from 'vitest';
import { Vault, WrongPassword, type Db, type Rec, type Row, type VaultMeta } from '../web/src/core/vault.js';
import type { Note } from '../web/src/core/model.js';

const FAST = { m: 8192, t: 1, p: 1 }, PW = 'birnbaum-kante-blau';
export function memDb() {
  let meta: VaultMeta | null = null; const m = new Map<string, Row>(); let fail = 0, writes = 0;
  const db: Db = {
    meta: async () => meta, rows: async () => [...m.values()],
    write: async (b) => { if (fail-- > 0) throw new Error('voll'); writes++; if (b.meta) meta = b.meta; for (const r of b.put ?? []) m.set(r.id, r); for (const id of b.del ?? []) m.delete(id); },
    wipe: async () => { meta = null; m.clear(); },
  };
  return { db, dump: () => JSON.stringify([meta, ...m.values()]), m, failNext: (n: number) => { fail = n; }, get writes() { return writes; } };
}
const note = (id: string, text: string): Note => ({ k: 'note', id, created: 1, x: 0, y: 0, w: 200, h: 100, z: 1, paper: 'weiss', text });
const rec = (id: string, text: string) => [id, { e: note(id, text) } satisfies Rec] as const;

describe('Tresor', () => {
  it('schreibt nur Chiffretext und liest ihn mit dem Passwort zurück', async () => {
    const d = memDb(), v = await Vault.create(d.db, PW, 'geraet', FAST);
    await v.write([rec('a', 'Angebot Nordwerk'), rec('b', 'Zweite')]);
    expect(d.dump()).not.toMatch(/Nordwerk|Zweite|"note"|birnbaum/);
    const r = await Vault.unlock(d.db, PW, FAST);
    expect((r.recs.get('a')!.e as Note).text).toBe('Angebot Nordwerk'); expect(r.broken).toBe(0);
  });
  it('falsches Passwort öffnet nicht', async () => { const d = memDb(); await Vault.create(d.db, PW, 'geraet', FAST); await expect(Vault.unlock(d.db, 'falsches-passwort', FAST)).rejects.toBeInstanceOf(WrongPassword); });
  it('vertauschte oder veränderte Einträge fallen auf, der Rest bleibt lesbar', async () => {
    const d = memDb(), v = await Vault.create(d.db, PW, 'geraet', FAST); await v.write([rec('a', 'A'), rec('b', 'B'), rec('c', 'C')]);
    d.m.set('a', { id: 'a', ct: d.m.get('b')!.ct });
    const r = await Vault.unlock(d.db, PW, FAST); expect(r.broken).toBe(1); expect([...r.recs.keys()].sort()).toEqual(['b', 'c']);
  });
  it('ein Schritt = eine Transaktion; ein Schreibfehler verliert nichts', async () => {
    const d = memDb(), v = await Vault.create(d.db, PW, 'geraet', FAST), n = d.writes, trouble: boolean[] = []; v.onTrouble = (b) => trouble.push(b);
    await v.write(Array.from({ length: 50 }, (_, i) => rec('n' + i, 'x' + i))); expect(d.writes - n).toBe(1);
    d.failNext(1); await v.write([rec('spaet', 'doch da')]); expect(trouble).toEqual([true, false]);
    expect(((await Vault.unlock(d.db, PW, FAST)).recs.get('spaet')!.e as Note).text).toBe('doch da');
  });
  it('Passwort ändern: altes gilt nicht mehr, Inhalte bleiben', async () => {
    const d = memDb(), v = await Vault.create(d.db, PW, 'geraet', FAST); await v.write([rec('a', 'A')]);
    await expect(v.changePassword('falsches-passwort', 'wolke-ziegel-tinte')).rejects.toBeInstanceOf(WrongPassword);
    await v.changePassword(PW, 'wolke-ziegel-tinte');
    await expect(Vault.unlock(d.db, PW, FAST)).rejects.toBeInstanceOf(WrongPassword);
    expect((await Vault.unlock(d.db, 'wolke-ziegel-tinte', FAST)).recs.size).toBe(1);
  });
  it('Sicherung: verschlüsselt, ohne Kontodaten, auf anderem Gerät zu öffnen', async () => {
    const d = memDb(), v = await Vault.create(d.db, PW, 'konto', FAST); await v.write([rec('a', 'Geheim'), ['~konto', { email: 'a@b.de' }], ['weg', { e: null, v: 3 }]]);
    const b = JSON.parse(JSON.stringify(await v.backup())); expect(JSON.stringify(b)).not.toMatch(/Geheim|a@b/); expect(b.rows.map((r: Row) => r.id).sort()).toEqual(['a', 'weg']);
    expect((await Vault.openBackup(b, PW)).map((e) => (e as Note).text)).toEqual(['Geheim']);
    await expect(Vault.openBackup(b, 'falsches-passwort')).rejects.toBeInstanceOf(WrongPassword);
  });
  it('nach close schreibt er nichts mehr', async () => { const d = memDb(), v = await Vault.create(d.db, PW, 'geraet', FAST); await v.close(); await v.write([rec('a', 'A')]); expect(d.m.size).toBe(0); });
});
