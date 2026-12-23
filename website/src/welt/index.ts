import { Buehne } from './buehne';
import { station1 } from './s1';
import { station2, station3 } from './s23';
import { station4 } from './s4';
import { station5 } from './s5';
import { stationEinblick, stationTresor } from './sv';
import { station6, station7 } from './s67';
import { GROSS, HAND, TEXT } from './kit';

export async function starteWelt(canvas: HTMLCanvasElement, frei: Buehne['frei'], lage: () => number) {
  await Promise.all([`400 20px ${GROSS}`, `500 20px ${HAND}`, `600 20px ${HAND}`, `500 20px ${TEXT}`].map((f) => document.fonts.load(f, 'aäß')));
  const b = new Buehne(canvas, frei, lage), bauen = [station1, station2, station3, station4, stationTresor, stationEinblick, station5, station6, station7], luft = () => new Promise<void>((f) => setTimeout(f, 0));
  // Station für Station, damit der Browser dazwischen auf Finger und Scrollen reagieren kann
  const baue = async (bis: number) => { while (b.stationen.length < bis) { b.stelle(bauen[b.stationen.length](b.k)); await luft(); } };
  await baue(Math.min(9, Math.ceil(lage()) + 1)); b.fertig = baue(9);
  return b;
}
