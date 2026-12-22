/* Was jede Ansicht von der App braucht */
import type { Day, Event as Ev, Id, Settings, Time } from '../core/model.js';
import type { Gate, Ui } from '../core/ports.js';
import type { Store } from '../core/store.js';
import type { Post } from '../core/post.js';
import type { Vault } from '../core/vault.js';
import type { Sync } from '../core/sync.js';
import type { OrdoClient } from '../../../client/src/client.js';

export type View = 'flaeche' | 'kalender' | 'kontakte' | 'einstellungen';
export interface App {
  store: Store; ui: Ui; gate: Gate; vault: Vault; post: Post;
  /** null = nur dieses Gerät */
  account: { client: OrdoClient; sync: Sync; email: string } | null;
  now(): Date; today(): Day;
  settings(): Settings;
  set(p: Partial<Omit<Settings, 'id' | 'k'>>): void;
  /** Termin bearbeiten bzw. neu anlegen */
  openEvent(e: Ev, day: Day): void;
  newEvent(p: { day: Day; time?: Time; mins?: number; with?: Id[]; title?: string }): void;
  undo(): void; redo(): void;
  lock(): Promise<void>;
}
