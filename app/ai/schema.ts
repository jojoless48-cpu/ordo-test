/* Kleine, eigene Schema-Prüfung für KI-Aktionen (statt einer großen Bibliothek):
   prüft Eingaben streng, setzt Standardwerte und erzeugt JSON-Schema für Modelle mit Werkzeug-Aufrufen. */
export type Result<T> = { success: true; data: T } | { success: false; error: { issues: { message: string }[] } };
export interface Schema<T> { parse(x: unknown, path: string): T; json(): Record<string, unknown>; optional?: boolean; safeParse(x: unknown): Result<T>; opt(): Schema<T | undefined>; def(v: T): Schema<T> }

class Bad extends Error {}
function mk<T>(parse: (x: unknown, p: string) => T, json: () => Record<string, unknown>): Schema<T> {
  const s: Schema<T> = {
    parse, json,
    safeParse(x) { try { return { success: true, data: parse(x, '') }; } catch (e) { if (e instanceof Bad) return { success: false, error: { issues: [{ message: e.message }] } }; throw e; } },
    opt() { const o = mk<T | undefined>((x, p) => (x === undefined || x === null ? undefined : parse(x, p)), json); o.optional = true; return o; },
    def(v) { const o = mk<T>((x, p) => (x === undefined || x === null ? (structuredClone(v) as T) : parse(x, p)), () => ({ ...json(), default: v })); o.optional = true; return o; },
  };
  return s;
}
const fail = (p: string, m: string): never => { throw new Bad((p ? p + ': ' : '') + m); };

export const s = {
  string(o: { min?: number; max?: number; re?: RegExp; trim?: boolean } = {}) {
    return mk<string>((x, p) => {
      if (typeof x !== 'string') fail(p, 'Text erwartet');
      const v = o.trim ? (x as string).trim() : (x as string);
      if (o.min !== undefined && v.length < o.min) fail(p, 'zu kurz');
      if (o.max !== undefined && v.length > o.max) fail(p, 'zu lang');
      if (o.re && !o.re.test(v)) fail(p, 'Format ungültig');
      return v;
    }, () => ({ type: 'string', ...(o.min !== undefined ? { minLength: o.min } : {}), ...(o.max !== undefined ? { maxLength: o.max } : {}), ...(o.re ? { pattern: o.re.source } : {}) }));
  },
  number(o: { min?: number; max?: number } = {}) {
    return mk<number>((x, p) => {
      if (typeof x !== 'number' || !Number.isFinite(x)) fail(p, 'Zahl erwartet');
      if (o.min !== undefined && (x as number) < o.min) fail(p, 'zu klein');
      if (o.max !== undefined && (x as number) > o.max) fail(p, 'zu groß');
      return x as number;
    }, () => ({ type: 'number', ...(o.min !== undefined ? { minimum: o.min } : {}), ...(o.max !== undefined ? { maximum: o.max } : {}) }));
  },
  boolean() { return mk<boolean>((x, p) => (typeof x === 'boolean' ? x : fail(p, 'ja/nein erwartet')), () => ({ type: 'boolean' })); },
  enum<const E extends readonly string[]>(vals: E) {
    return mk<E[number]>((x, p) => (vals.includes(x as string) ? (x as E[number]) : fail(p, 'erlaubt: ' + vals.join(', '))), () => ({ type: 'string', enum: [...vals] }));
  },
  array<T>(item: Schema<T>, o: { min?: number; max?: number } = {}) {
    return mk<T[]>((x, p) => {
      if (!Array.isArray(x)) fail(p, 'Liste erwartet');
      const a = x as unknown[];
      if (o.min !== undefined && a.length < o.min) fail(p, 'zu wenige Einträge');
      if (o.max !== undefined && a.length > o.max) fail(p, 'zu viele Einträge');
      return a.map((v, i) => item.parse(v, p + '[' + i + ']'));
    }, () => ({ type: 'array', items: item.json(), ...(o.min !== undefined ? { minItems: o.min } : {}), ...(o.max !== undefined ? { maxItems: o.max } : {}) }));
  },
  union<A, B>(a: Schema<A>, b: Schema<B>) {
    return mk<A | B>((x, p) => { const r = a.safeParse(x); if (r.success) return r.data; return b.parse(x, p); }, () => ({ anyOf: [a.json(), b.json()] }));
  },
  object<T extends Record<string, Schema<any>>>(shape: T) {
    type Out = { [K in keyof T]: T[K] extends Schema<infer V> ? V : never };
    return mk<Out>((x, p) => {
      if (!x || typeof x !== 'object' || Array.isArray(x)) fail(p, 'Objekt erwartet');
      const out: Record<string, unknown> = {};
      /* unbekannte Felder werden verworfen, nie übernommen */
      for (const [k, sch] of Object.entries(shape)) { const v = sch.parse((x as Record<string, unknown>)[k], p ? p + '.' + k : k); if (v !== undefined) out[k] = v; }
      return out as Out;
    }, () => ({ type: 'object', properties: Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, v.json()])), required: Object.entries(shape).filter(([, v]) => !v.optional).map(([k]) => k), additionalProperties: false }));
  },
};
export type Infer<S> = S extends Schema<infer T> ? T : never;
