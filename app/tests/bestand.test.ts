/* Eingefrorener Bestand der ersten Fassung. Dieser Test darf nie „angepasst“ werden: Scheitert er, würde ein Update Daten der Nutzer verändern. Neue Felder kommen als neuer Bestand dazu. */
import { expect, it } from 'vitest'; import { readFileSync } from 'node:fs'; import { pruefe } from '../web/src/core/pruefe.js';
const alles = JSON.parse(readFileSync(new URL('./bestand-1.json', import.meta.url), 'utf8')) as { k: string }[];
it.each(alles.map((e) => [e.k, e] as const))('%s bleibt nach einem Update unverändert', (_k, e) => expect(pruefe(structuredClone(e))).toEqual(e));
