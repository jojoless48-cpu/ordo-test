import { describe, expect, it } from 'vitest';
import { Store } from '../web/src/core/store.js';
import type { Note } from '../web/src/core/model.js';
const note = (id: string, p: Partial<Note> = {}): Note => ({ k: 'note', id, created: 1, x: 0, y: 0, w: 200, h: 100, z: 1, paper: 'weiss', text: '', ...p });
describe('Speicher', () => {
  it('ein Schritt ganz oder gar nicht', () => {
    const s = new Store(); expect(() => s.change('x', (t) => { t.put(note('a')); throw new Error('ups'); })).toThrow(); expect(s.entities()).toHaveLength(0); expect(s.canUndo).toBe(false);
  });
  it('Tippen zählt als ein Schritt', () => {
    const s = new Store(); s.change('neu', (t) => t.put(note('a')));
    for (const text of ['H', 'Ha', 'Hallo']) s.change('Text', (t) => t.patch('a', 'note', { text }), 'text:a');
    s.undo(); expect(s.get('a', 'note')!.text).toBe(''); s.redo(); expect(s.get('a', 'note')!.text).toBe('Hallo'); s.undo(); s.undo(); expect(s.canUndo).toBe(false);
  });
  it('Rückgängig lässt stehen, was inzwischen von einem anderen Gerät kam', () => {
    const s = new Store(); s.change('neu', (t) => t.put(note('a', { text: 'Alt' }))); s.change('verschieben', (t) => t.patch('a', 'note', { x: 500 }));
    s.load([{ id: 'a', e: note('a', { x: 500, text: 'Vom Handy' }) }]); s.undo();
    expect(s.get('a', 'note')).toMatchObject({ x: 0, text: 'Vom Handy' });
  });
  it('gelöschtes kommt vollständig zurück', () => { const s = new Store(); s.change('neu', (t) => { t.put(note('a')); t.put(note('b')); }); s.change('weg', (t) => { t.del('a'); t.del('b'); }); expect(s.entities()).toHaveLength(0); expect(s.undo()).toBe('weg'); expect(s.entities()).toHaveLength(2); });
});
