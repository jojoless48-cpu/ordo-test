/* Datenmodell der Grundversion. Jedes Objekt ist ein eigener verschlüsselter Eintrag (ein Objekt = ein Chiffretext beim Server). */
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
export interface Event extends Base { k: 'event'; title: string; day: Day; time?: Time; mins: number; with?: Id[]; place?: string; note?: string; repeat?: Repeat }
export interface Contact extends Base { k: 'contact'; name: string; firm?: string; role?: string; email?: string; phone?: string; note?: string; met?: string }
/** Protokoll der Schleuse: was wollte nach außen, wohin, wurde es freigegeben */
export interface LogEntry extends Base { k: 'log'; what: string; to: string; ok: boolean }
/** Genau ein Eintrag mit id 'settings' */
export interface Settings extends Base { k: 'settings'; name: string; dark: 'auto' | 'an' | 'aus'; ai: { on: boolean; url: string; model: string }; seenIntro?: boolean }

export type Entity = Note | List | Task | Event | Contact | LogEntry | Settings;
export type Kind = Entity['k'];
export type Of<K extends Kind> = Extract<Entity, { k: K }>;

export const newId = (): Id => { const b = crypto.getRandomValues(new Uint8Array(16)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
