import { describe, expect, it } from 'vitest';
import { addDays, addMonths, changeEvent, dayOf, dayWords, daysBetween, deleteEvent, freeSlots, nextOccurrence, occurrences, repeatWords, weekNumber, weekday } from '../web/src/core/calendar.js';
import type { Event } from '../web/src/core/model.js';
import { Store } from '../web/src/core/store.js';

const ev = (p: Partial<Event> = {}): Event => ({ k: 'event', id: 'e1', created: 1, title: 'Termin', day: '2026-12-22', time: '10:00', mins: 60, ...p });
const days = (e: Event, a: string, b: string) => occurrences([e], a, b).map((o) => o.day);

describe('Tage', () => {
  it('Zeitumstellung verliert und verdoppelt keinen Tag', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29'); expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25'); expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(daysBetween('2026-03-01', '2026-11-01')).toBe(245);
    expect(dayOf(new Date(2026, 2, 29, 0, 30))).toBe('2026-03-29');
  });
  it('Monatsende und Schaltjahr', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28'); expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-12-31', 2)).toBe('2027-02-28'); expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
  });
  it('Kalenderwochen am Jahreswechsel', () => { expect(weekNumber('2026-12-31')).toBe(53); expect(weekNumber('2027-01-03')).toBe(53); expect(weekNumber('2027-01-04')).toBe(1); expect(weekday('2026-12-22')).toBe(2); });
});
describe('Wiederholung', () => {
  it('täglich über beide Umstellungen', () => {
    expect(days(ev({ day: '2026-03-27', repeat: { unit: 'day', every: 1 } }), '2026-03-28', '2026-03-31')).toEqual(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31']);
    expect(days(ev({ day: '2026-10-24', repeat: { unit: 'day', every: 2 } }), '2026-10-24', '2026-10-30')).toEqual(['2026-10-24', '2026-10-26', '2026-10-28', '2026-10-30']);
  });
  it('alle zwei Wochen, mehrere Wochentage, Abstand zählt ab der ersten Woche', () => {
    expect(days(ev({ day: '2026-12-22', repeat: { unit: 'week', every: 2, weekdays: [2, 4] } }), '2026-12-01', '2027-01-10')).toEqual(['2026-12-22', '2026-12-24', '2027-01-05', '2027-01-07']);
  });
  it('monatlich am 31. fällt auf den letzten Tag und kehrt zum 31. zurück', () => {
    expect(days(ev({ day: '2027-01-31', repeat: { unit: 'month', every: 1 } }), '2027-01-01', '2027-05-31')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  });
  it('until und skip', () => { expect(days(ev({ repeat: { unit: 'day', every: 1, until: '2026-12-25', skip: ['2026-12-24'] } }), '2026-12-01', '2027-01-30')).toEqual(['2026-12-22', '2026-12-23', '2026-12-25']); });
  it('nextOccurrence', () => {
    expect(nextOccurrence(ev(), '2026-12-23')).toBeNull(); expect(nextOccurrence(ev(), '2026-12-01')).toBe('2026-12-22');
    expect(nextOccurrence(ev({ repeat: { unit: 'week', every: 3, skip: ['2027-01-12'] } }), '2026-12-23')).toBe('2027-02-02');
    expect(nextOccurrence(ev({ repeat: { unit: 'day', every: 1, until: '2026-12-24' } }), '2026-12-25')).toBeNull();
    expect(nextOccurrence(ev({ repeat: { unit: 'month', every: 12 } }), '2026-12-23')).toBe('2027-12-22');
  });
  it('in Worten', () => { expect(repeatWords(ev({ repeat: { unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] } }))).toBe('werktags'); expect(repeatWords(ev({ repeat: { unit: 'week', every: 2, weekdays: [1, 3] } }))).toBe('alle 2 Wochen, Montag und Mittwoch'); expect(dayWords('2026-12-23', '2026-12-22')).toBe('morgen'); });
});
describe('Freie Zeiten', () => {
  it('Lücken zwischen Terminen, Überlappung und Termin über Mitternacht', () => {
    const e = [ev({ id: 'a', time: '09:00', mins: 60 }), ev({ id: 'b', time: '09:30', mins: 90 }), ev({ id: 'c', time: '14:00', mins: 45 }), ev({ id: 'd', time: undefined })];
    expect(freeSlots(e, '2026-12-22', 60).map((s) => s.from + '-' + s.to)).toEqual(['08:00-09:00', '11:00-14:00', '14:45-18:00']);
    expect(freeSlots([ev({ day: '2026-12-21', time: '23:00', mins: 600 })], '2026-12-22', 30)[0]).toEqual({ from: '09:00', to: '18:00', mins: 540 });
    expect(freeSlots([ev({ time: '07:00', mins: 720 })], '2026-12-22', 15)).toEqual([]);
  });
});
describe('Serie ändern', () => {
  const setup = (e: Event) => { const s = new Store(); s.change('x', (t) => t.put(e)); return s; };
  const weekly = ev({ day: '2026-12-01', repeat: { unit: 'week', every: 1 } });
  const all = (s: Store) => occurrences(s.all('event'), '2026-12-01', '2026-12-31').map((o) => o.day + ' ' + o.event.time);
  it('nur dieser: Rest bleibt, ein Rückgängig-Schritt', () => {
    const s = setup(weekly); s.change('v', (t) => changeEvent(t, weekly, '2026-12-15', 'one', { day: '2026-12-16', time: '12:00' }));
    expect(all(s)).toEqual(['2026-12-01 10:00', '2026-12-08 10:00', '2026-12-16 12:00', '2026-12-22 10:00', '2026-12-29 10:00']);
    s.undo(); expect(all(s)).toHaveLength(5); expect(s.all('event')).toHaveLength(1);
  });
  it('ab hier: Vergangenes bleibt', () => { const s = setup(weekly); s.change('v', (t) => changeEvent(t, weekly, '2026-12-15', 'from', { day: '2026-12-16' })); expect(all(s).map((x) => x.slice(8, 10))).toEqual(['01', '08', '16', '23', '30']); });
  it('alle: Wochentag wandert mit', () => { const s = setup(weekly); s.change('v', (t) => changeEvent(t, weekly, '2026-12-15', 'all', { day: '2026-12-17' })); expect(all(s).map((x) => x.slice(8, 10))).toEqual(['03', '10', '17', '24', '31']); });
  it('alle: monatlich wandert auf den neuen Tag im Monat', () => { const m = ev({ day: '2026-10-31', repeat: { unit: 'month', every: 1 } }); const s = setup(m); s.change('v', (t) => changeEvent(t, m, '2026-11-30', 'all', { day: '2026-11-15' })); expect(occurrences(s.all('event'), '2026-10-01', '2027-01-31').map((o) => o.day)).toEqual(['2026-10-15', '2026-11-15', '2026-12-15', '2027-01-15']); });
  it('löschen in allen drei Weisen', () => {
    for (const [scope, n] of [['one', 4], ['from', 2], ['all', 0]] as const) { const s = setup(weekly); s.change('l', (t) => deleteEvent(t, weekly, '2026-12-15', scope)); expect(all(s)).toHaveLength(n); }
  });
});
