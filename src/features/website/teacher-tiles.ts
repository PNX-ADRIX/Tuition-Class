import type { Subject } from "./week-table";

/* What a teacher's tile on the website shows: an element made of the name, in the colour of the subject. */

const TITLES = new Set(["dr", "prof", "professor", "mr", "mrs", "ms", "miss", "shri", "sri", "smt", "er", "ca"]);

/** Vivek Apte is Va. */
export function nameSymbol(name: string): string {
  const words = name.match(/[\p{L}\p{M}]+/gu) ?? [];
  const own = words.filter((word) => !TITLES.has(word.toLowerCase()));
  const [first = "", ...others] = own.length ? own : words;
  const last = others.at(-1);
  return first.slice(0, 1).toUpperCase() + (last ?? first.slice(1)).slice(0, 1).toLowerCase();
}

/** The subject of the week that is named first in "Physics and Maths", or -1. */
export function subjectIn(teaches: string, subjects: Subject[]): number {
  const words = teaches.toLowerCase();
  const named = subjects.map(({ name }, i) => ({ i, at: words.indexOf(name.toLowerCase()) })).filter(({ at }) => at >= 0);
  return named.sort((a, b) => a.at - b.at)[0]?.i ?? -1;
}

/** Four to six in a row, so that the last row is as full as it can be. */
export function tilesInRow(tiles: number): number {
  if (tiles <= 6) return Math.max(tiles, 4);
  const filled = (row: number) => ((tiles - 1) % row + 1) / row;
  return [6, 5, 4].reduce((best, row) => (filled(row) > filled(best) ? row : best));
}
