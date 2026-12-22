/* Zeit-Parser: feste Uhr, Mittwoch, 11. März 2026, 10:00 */
import { describe, expect, it } from 'vitest';
import { zeit } from '../ai/zeit.js';
import { wortlaut } from '../ai/text.js';
const jetzt = new Date(2026, 2, 11, 10, 0);
const faelle: [string, Record<string, unknown>, string?][] = [
  ['heute', { day: '2026-03-11' }], ['morgen', { day: '2026-03-12' }], ['übermorgen', { day: '2026-03-13' }], ['uebermorgen', { day: '2026-03-13' }], ['ubermorgen', { day: '2026-03-13' }],
  ['Freitag', { day: '2026-03-13' }], ['am Freitga', { day: '2026-03-13' }], ['am Mittwoch', { day: '2026-03-18' }], ['nächsten Montag', { day: '2026-03-16' }],
  ['nächste Woche Mittwoch', { day: '2026-03-18' }], ['Freitag nächste Woche', { day: '2026-03-20' }], ['übernächsten Dienstag', { day: '2026-03-24' }],
  ['Mittwoch in zwei Wochen', { day: '2026-04-01' }], ['Freitag in einer Woche', { day: '2026-03-20' }], ['heute in zwei Wochen', { day: '2026-03-25' }], ['in 3 Tagen', { day: '2026-03-14' }], ['in einem Monat', { day: '2026-04-11' }],
  ['24.12.', { day: '2026-12-24' }], ['am 24. Dezember', { day: '2026-12-24' }], ['am 5.', { day: '2026-04-05' }], ['am 20.', { day: '2026-03-20' }], ['1.2.', { day: '2027-02-01' }], ['am 3. Mai 2027', { day: '2027-05-03' }], ['31.12.26', { day: '2026-12-31' }], ['am dritten April', { day: '2026-04-03' }], ['Freitag, den 13. März', { day: '2026-03-13' }], ['29.2.', { day: '2028-02-29' }],
  ['Ende der Woche', { day: '2026-03-13' }], ['Ende März', { day: '2026-03-31' }], ['Ende des Monats', { day: '2026-03-31' }], ['am Wochenende', { day: '2026-03-14', bis: '2026-03-15' }],
  ['nächste Woche', { day: '2026-03-16', bis: '2026-03-22' }], ['diese Woche', { day: '2026-03-11', bis: '2026-03-15' }], ['im April', { day: '2026-04-01', bis: '2026-04-30' }],
  ['um 15 Uhr', { time: '15:00' }], ['um halb drei', { time: '14:30' }], ['halb 9', { time: '08:30' }], ['viertel nach vier', { time: '16:15' }], ['Viertel vor 10', { time: '09:45' }], ['viertel vier', { time: '15:15' }], ['dreiviertel vier', { time: '15:45' }], ['fünf vor halb drei', { time: '14:25' }], ['zehn nach acht', { time: '08:10' }], ['20 vor 5', { time: '16:40' }],
  ['15 Uhr 30', { time: '15:30' }], ['15.30 Uhr', { time: '15:30' }], ['um 3', { time: '15:00' }], ['um drei', { time: '15:00' }], ['um 7', { time: '07:00' }], ['um 7 abends', { time: '19:00' }], ['um 6 Uhr früh', { time: '06:00' }], ['6:30', { time: '06:30' }], ['05:00', { time: '05:00' }], ['ein Uhr', { time: '13:00' }], ['um 12', { time: '12:00' }], ['um acht uhr dreißig', { time: '08:30' }], ['drei Uhr nachmittags', { time: '15:00' }],
  ['heute um 8', { day: '2026-03-11', time: '20:00' }], ['heute um 8 uhr abends', { day: '2026-03-11', time: '20:00' }], ['morgen früh um 8', { day: '2026-03-12', time: '08:00' }], ['heute Abend', { day: '2026-03-11', teil: 'abend' }], ['Freitagabend', { day: '2026-03-13', teil: 'abend' }], ['morgen früh', { day: '2026-03-12', teil: 'frueh' }], ['heute morgen', { day: '2026-03-11', teil: 'frueh' }],
  ['von 14 bis 15:30', { time: '14:00', mins: 90 }], ['14-16 Uhr', { time: '14:00', mins: 120 }], ['14:00 - 14:45', { time: '14:00', mins: 45 }], ['zwischen 2 und 4', { time: '14:00', mins: 120 }], ['von 9 bis 5', { time: '09:00', mins: 480 }], ['von 10 bis 12 Uhr', { time: '10:00', mins: 120 }], ['von halb drei bis vier', { time: '14:30', mins: 90 }], ['von 22 bis 1 Uhr', { time: '22:00', mins: 180 }],
  ['für eine Stunde', { mins: 60 }], ['90 Minuten', { mins: 90 }], ['anderthalb Stunden', { mins: 90 }], ['eine halbe Stunde', { mins: 30 }], ['1,5 Stunden', { mins: 90 }], ['zwei Stunden lang', { mins: 120 }], ['eine Dreiviertelstunde', { mins: 45 }], ['2h', { mins: 120 }], ['1 Stunde 30 Minuten', { mins: 90 }], ['zweieinhalb Stunden', { mins: 150 }],
  ['in zwei Stunden', { day: '2026-03-11', time: '12:00' }], ['in einer halben Stunde', { day: '2026-03-11', time: '10:30' }], ['in 20 Minuten', { day: '2026-03-11', time: '10:20' }],
  ['eine Stunde später', { schub: { minuten: 60, zeichen: 1 } }], ['um eine Stunde', { schub: { minuten: 60 } }], ['zwei Tage nach hinten', { schub: { tage: 2, zeichen: 1 } }], ['eine Woche früher', { schub: { tage: 7, zeichen: -1 } }],
  ['jeden Montag um 9', { day: '2026-03-16', time: '09:00', repeat: { unit: 'week', every: 1, weekdays: [1] } }], ['jeden zweiten Dienstag', { day: '2026-03-17', repeat: { unit: 'week', every: 2, weekdays: [2] } }], ['alle zwei Wochen mittwochs', { day: '2026-03-11', repeat: { unit: 'week', every: 2, weekdays: [3] } }], ['täglich um 8', { day: '2026-03-12', time: '08:00', repeat: { unit: 'day', every: 1 } }], ['werktags', { day: '2026-03-11', repeat: { unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] } }], ['jeden Montag und Donnerstag', { day: '2026-03-12', repeat: { unit: 'week', every: 1, weekdays: [1, 4] } }], ['montags und mittwochs', { day: '2026-03-11', repeat: { unit: 'week', every: 1, weekdays: [1, 3] } }],
  ['jeden Monat am 5.', { day: '2026-04-05', repeat: { unit: 'month', every: 1 } }], ['jeden Tag bis Ende März', { day: '2026-03-11', repeat: { unit: 'day', every: 1, until: '2026-03-31' } }], ['jeden Freitag bis 30.6.', { day: '2026-03-13', repeat: { unit: 'week', every: 1, weekdays: [5], until: '2026-06-30' } }], ['jeden Morgen um 7', { day: '2026-03-12', time: '07:00', repeat: { unit: 'day', every: 1 } }], ['jedes Jahr am 4. Juli', { day: '2026-07-04', repeat: { unit: 'month', every: 12 } }],
  ['vom 1. bis 14. August', { day: '2026-08-01', bis: '2026-08-14' }], ['von Montag bis Mittwoch', { day: '2026-03-16', bis: '2026-03-18' }], ['vom 30. bis 2. April', { day: '2026-03-30', bis: '2026-04-02' }],
  /* keine Zeit */
  ['Guten Morgen', {}, 'Guten Morgen'], ['Montage planen', {}, 'Montage planen'], ['3 Eier', {}, '3 Eier'], ['Abendessen kochen', {}, 'Abendessen kochen'], ['für 5 Personen', {}, 'für 5 Personen'], ['um 5 Euro', {}, 'um 5 Euro'], ['Zimmer 12', {}, 'Zimmer 12'], ['so ein Mist', {}, 'so ein Mist'], ['Version 2.10', {}, 'Version 2.10'],
  /* Rest bleibt heil */
  ['Zahnarzt morgen um 15 Uhr', { day: '2026-03-12', time: '15:00' }, 'Zahnarzt'], ['am Freitag Mittagessen mit Mira', { day: '2026-03-13' }, 'Mittagessen mit Mira'], ['Mo 15 Uhr Yoga', { day: '2026-03-16', time: '15:00' }, 'Yoga'], ['Do 14:30 Anprobe', { day: '2026-03-12', time: '14:30' }, 'Anprobe'],
];
describe('Zeit-Parser', () => {
  it.each(faelle)('%s', (satz, soll, rest) => {
    const { rest: r, fund: _f, ...z } = zeit(satz, jetzt), ist = JSON.parse(JSON.stringify(z)); delete ist.ende; delete ist.ab; delete ist.halbtag; delete ist.wt;
    expect(ist).toEqual(soll);
    expect(wortlaut(satz, r).replace(/^,$/, '')).toBe(rest ?? '');
  });
  it('sagt, was nicht geht oder nicht stimmt', () => {
    expect(zeit('jeden ersten Montag im Monat', jetzt).unmoeglich).toMatch(/Wochentag im Monat/);
    expect(zeit('am 31.2.', jetzt).unklar).toBe('31.2.');
    expect(zeit('am 31.2.', jetzt).day).toBeUndefined();
  });
  it('am Tag der Zeitumstellung und über Jahreswechsel', () => {
    expect(zeit('morgen', new Date(2026, 2, 28, 23, 30)).day).toBe('2026-03-29');
    expect(zeit('in einer Woche', new Date(2026, 11, 28, 9)).day).toBe('2027-01-04');
    expect(zeit('am 5.', new Date(2026, 11, 28, 9)).day).toBe('2027-01-05');
  });
});
