/* Wo Unyo gerade läuft. Beim Bauen für Base44 setzt build.mjs die App-Kennung; auf dem eigenen Server bleibt sie leer. */
import { WsRelay, type WsRelayOptions } from '../../../client/src/call.js';
import { base44Dial } from '../../../client/src/call-dial.js';
declare const __BASE44__: string; declare const __PROGRAMM__: boolean;
/** Hier liegen Website und Unyo Meet; Gäste kommen immer im Browser */
export const NETZ = 'https://ordo-0ca86a07.base44.app';
export const PROGRAMM = typeof __PROGRAMM__ === 'boolean' && __PROGRAMM__;
export const BASE44 = typeof __BASE44__ === 'string' ? __BASE44__ : '';
/** Tische ohne Konto öffnen: geht dort, wo die Vermittlung frei erreichbar ist */
export const freieTische = !!BASE44;
export const tischRelay = (o: Omit<WsRelayOptions, 'dial'>): WsRelay => new WsRelay(BASE44 ? { ...o, dial: base44Dial(location.origin, BASE44, o.room) } : o);
export const gastLink = (base: string, link: string) => `${(PROGRAMM ? NETZ : BASE44 ? location.origin : base).replace(/\/$/, '')}/meet#${link}`;
