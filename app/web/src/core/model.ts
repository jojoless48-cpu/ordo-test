/* Datenmodell der Grundversion. Jedes Objekt ist ein eigener verschlüsselter Eintrag (ein Objekt = ein Chiffretext beim Server). */
import type { Aussehen } from './aussehen.js';
export type Id = string;
export type Day = string;  // 'YYYY-MM-DD' (Ortszeit)
export type Time = string; // 'HH:MM'
export type Paper = 'weiss' | 'butter' | 'salbei' | 'himmel' | 'rose' | 'flieder';

interface Base { id: Id; created: number }
/** Notiz auf der Fläche */
export interface Note extends Base { k: 'note'; x: number; y: number; w: number; h: number; text: string; paper: Paper; z: number }
/** Liste auf der Fläche; ihre Aufgaben zeigen mit `list` auf sie */
export interface List extends Base { k: 'list'; x: number; y: number; w: number; title: string; z: number }
export interface Task extends Base { k: 'task'; list: Id; text: string; done: boolean; doneAt?: number; due?: Day; order: number }
/** Wiederholung: alle `every` Tage/Wochen/Monate, optional bis `until`, ohne die Tage in `skip` */
export interface Repeat { unit: 'day' | 'week' | 'month'; every: number; weekdays?: number[]; until?: Day; skip?: Day[] }
export interface Event extends Base { k: 'event'; title: string; day: Day; time?: Time; mins: number; with?: Id[]; place?: string; note?: string; repeat?: Repeat; /** kommt aus einem verbundenen Kalender und wird dort geändert */ konto?: Id; fern?: string }
export interface Contact extends Base { k: 'contact'; name: string; firm?: string; role?: string; email?: string; phone?: string; note?: string; met?: string; /** Tag des Kennenlernens */ metDay?: Day; mobil?: string; web?: string; adresse?: string; links?: string[] }
/** Foto zu einem Kontakt, etwa die Visitenkarte. Verkleinert, verschlüsselt im Tresor, nur auf diesem Gerät. */
export interface Bild extends Base { k: 'bild'; fuer: Id; daten: string }
/** Protokoll der Schleuse: was wollte nach außen, wohin, wurde es freigegeben */
export interface LogEntry extends Base { k: 'log'; what: string; to: string; ok: boolean }
/** Genau ein Eintrag mit id 'settings' */
export const ARBEIT = { buero: 'Büro und Verwaltung', vertrieb: 'Vertrieb und Messen', selbst: 'Selbstständig', buch: 'Buchhaltung', handwerk: 'Handwerk', technik: 'Programmieren und Technik', leitung: 'Team leiten', gestalten: 'Gestalten und Schreiben' } as const;
export interface Profil { arbeit: (keyof typeof ARBEIT)[]; anrede: 'du' | 'sie'; laenge: 'kurz' | 'ausfuehrlich' }
export interface Settings extends Base { k: 'settings'; name: string; dark: 'auto' | 'an' | 'aus'; ai: { on: boolean; url: string; model: string }; seenIntro?: boolean; aussehen?: Aussehen; eingerichtet?: boolean; /** Was die KI über die Arbeit des Menschen wissen soll; nur aus seinen eigenen Antworten */ profil?: Profil; /** angefangene Briefe je Mensch */ entwuerfe?: Record<string, { b: string; t: string }> }

export interface Adresse { n: string; a: string }
export interface Server { host: string; port: number; tls: boolean }
/** Verbundenes Konto. Liegt wie alles andere verschlüsselt im Tresor; nur im Programm, nie im Abgleich. */
export interface Konto extends Base { k: 'konto'; mail: string; name: string; benutzer: string; passwort: string; imap?: Server; smtp?: Server; dav?: { kalender?: string; kontakte?: string }; ics?: string; stand?: Record<string, { gueltig: string; uid: number }>; fehler?: string }
/** Ein Brief, rein oder raus. `created` = Zeitpunkt */
export interface Brief extends Base { k: 'brief'; konto: Id; ordner: 'ein' | 'aus'; uid: number; mid: string; bezug: string[]; von: Adresse; an: Adresse[]; kopie: Adresse[]; antwortAn?: string; betreff: string; text: string; neu: boolean; rund: boolean; anh: { n: string; g: number }[] }
export type Entity = Note | List | Task | Event | Contact | LogEntry | Settings | Konto | Brief | Bild;
export type Kind = Entity['k'];
export type Of<K extends Kind> = Extract<Entity, { k: K }>;

export const newId = (): Id => { const b = crypto.getRandomValues(new Uint8Array(16)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
