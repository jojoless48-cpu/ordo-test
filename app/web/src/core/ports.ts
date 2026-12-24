/* Nahtstellen zwischen App, KI und Anruf. Jeder Teil kennt nur diese Verträge, nie das Innere der anderen. */
import type { Day, Id } from './model.js';
import type { Store } from './store.js';

/** Schleuse: ALLES, was das Konto verlässt, geht hier durch. Liefert true nur nach ausdrücklichem Freigeben; schreibt das Protokoll. */
export interface GateRequest { title: string; what: string; notIncluded: string; to: string }
export type Gate = (r: GateRequest) => Promise<boolean>;

/** Was die KI an der Oberfläche auslösen darf */
export interface Ui {
  toast(text: string, action?: { label: string; run: () => void }): void;
  show(target: { view: 'flaeche' } | { view: 'kalender'; day?: Day } | { view: 'kontakte'; id?: Id } | { view: 'einstellungen' }): void;
  focus(id: Id): void; // Objekt auf der Fläche ins Bild holen
  startCall(contact?: Id): void;
  /** Brief vorbereiten; gesendet wird erst durch den Menschen und die Schleuse */
  schreibe?(an: string, betreff: string, text: string): void;
  /** Kontakte ordnen, einlesen oder zum Weitergeben vorbereiten; hinaus geht erst nach der Schleuse */
  kontakte?(w: { tu: 'ordnen' | 'einlesen' | 'weitergeben'; nach?: 'name' | 'treffen' | 'firma' | 'datum'; wer?: string; ziel?: 'excel' | 'supermailer' | 'iphone' | 'datei' }): void;
}

/** ai/index.ts → erzeugt von createAssistant() */
export type Reply =
  | { kind: 'answer'; text: string; refs?: Id[] }                    // reine Auskunft
  | { kind: 'done'; text: string; refs?: Id[]; /** Nichts zum Zurücknehmen, etwa ein Anruf */ fest?: true } // ausgeführt, sonst genau ein Rückgängig-Schritt
  | { kind: 'confirm'; text: string; run: () => Promise<Reply> }     // erst nach Bestätigung (Löschen, mehrere Objekte)
  | { kind: 'choose'; text: string; options: { label: string; run: () => Promise<Reply> }[] }
  | { kind: 'unknown'; text: string };
export interface AssistantStatus { mode: 'regeln' | 'modell'; model?: string; text: string }
export interface Assistant {
  ask(text: string, signal?: AbortSignal, onText?: (partial: string) => void): Promise<Reply>;
  status(): Promise<AssistantStatus>;
  models(): Promise<string[]>; // auf diesem Rechner vorhandene Modelle
  suggest(prefix: string): { label: string; text: string }[]; // sofort, ohne Modell
}
export interface AssistantDeps { store: Store; ui: Ui; now?: () => Date; /** Freier sichtbarer Teil der Fläche in Flächenpunkten, damit Neues im Bild landet */ sicht?: () => { x: number; y: number; w: number; h: number } | null }

/** call/index.ts → mountCall(). Anruf-Oberfläche lebt in `root` und räumt beim Ende selbst auf. */
export interface CallDeps {
  store: Store; gate: Gate; ui: Ui; me: { name: string };
  /** null = kein Server verbunden (nur dieses Gerät) → Anrufe ehrlich als nicht möglich anzeigen */
  server: { base: string; token: () => string } | null;
}
