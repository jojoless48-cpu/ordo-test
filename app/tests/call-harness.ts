/* Kleine eigene Testseite für Anrufe: echter Client, echter Speicher, echte Anruf-Oberfläche; Schleuse und Hinweise werden nur mitgeschrieben.
   Außerdem ein Messgerät, das unabhängig von der Oberfläche an den empfangenen Spuren misst. */
import '../web/src/design/tokens.css';
import { OrdoClient } from '../client/src/client.js';
import { Store } from '../web/src/core/store.js';
import { mountCall, type CallController } from '../web/src/call/index.js';
import { newId } from '../web/src/core/model.js';

const w = window as unknown as Record<string, unknown>;
const log: string[] = []; w.log = log; w.gates = [] as unknown[]; w.allow = true;

w.boot = async (o: { email: string; name: string; contacts?: { name: string; email?: string }[]; login?: boolean }) => {
  const c = new OrdoClient(location.origin, { kdf: { m: 8192, t: 1, p: 1 } });
  if (o.login) await c.login(o.email, 'richtig-langes-passwort'); else await c.register(o.email, 'richtig-langes-passwort', o.name);
  const store = new Store(); let ctl: CallController | null = null;
  store.change('anlegen', (tx) => {
    (o.contacts ?? []).forEach((x) => tx.put({ id: newId(), created: 1, k: 'contact', ...x }));
    tx.put({ id: 'n1', created: 1, k: 'note', x: 0, y: 0, w: 220, h: 160, z: 1, paper: 'butter', text: 'Angebot Möbelbau\nBis Freitag brauchen wir Maße und Holzart.' });
    tx.put({ id: 'l1', created: 2, k: 'list', x: 260, y: 0, w: 220, z: 2, title: 'Einkauf' });
    ['Schrauben', 'Leim', 'Schleifpapier'].forEach((t, i) => tx.put({ id: 'a' + i, created: 1, k: 'task', list: 'l1', text: t, done: i === 1, order: i }));
  });
  const root = document.getElementById('app')!;
  const make = () => { ctl = mountCall(root, {
    store, me: { name: o.name }, server: { base: location.origin, token: () => c.token! }, client: c,
    gate: async (r) => { (w.gates as unknown[]).push(r); return w.allow as boolean; },
    ui: { toast: (t, a) => { log.push('toast ' + t + (a ? ` [${a.label}]` : '')); }, show: () => {}, focus: (id) => { log.push('focus ' + id); }, startCall: (id) => void ctl!.start(id) },
  }); w.ctl = ctl; };
  await new Promise<void>((res) => c.connect((e) => { if (e.type === 'hello') { make(); res(); } ctl?.onEvent(e as never); }));
  w.store = store; w.client = c;
  return c.userId;
};
w.startCall = (name?: string) => { const s = w.store as Store; return (w.ctl as CallController).start(name ? s.all('contact').find((c) => c.name === name)!.id : undefined); };
