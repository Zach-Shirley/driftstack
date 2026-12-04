// Expeditions: handmade cavern runs. Each one has a goal and a piece par for three stars.
export type Goal = { kind: 'lines'; n: number } | { kind: 'gems' } | { kind: 'avalanche'; n: number };

export interface Expedition {
  name: string;
  brief: string;
  goal: Goal;
  speed: number;
  garbage?: number;
  gems?: number;
  seed: number;
  par: number; // pieces for three stars
}

export const EXPEDITIONS: Expedition[] = [
  { name: 'Snowfall', brief: 'Clear 8 rows to open the cave.', goal: { kind: 'lines', n: 8 }, speed: 1, seed: 11, par: 26 },
  { name: 'First Frost', brief: 'Glow gems are frozen in the ice. Clear their rows to free all 3.', goal: { kind: 'gems' }, speed: 1, garbage: 3, gems: 3, seed: 22, par: 12 },
  { name: 'Quickening', brief: 'The drift speeds up. Clear 12 rows.', goal: { kind: 'lines', n: 12 }, speed: 4, seed: 33, par: 36 },
  { name: 'Deep Ice', brief: 'Six rows of old ice. Free all 5 gems.', goal: { kind: 'gems' }, speed: 2, garbage: 6, gems: 5, seed: 44, par: 24 },
  { name: 'Avalanche', brief: 'Clear 4 rows at once, twice. Build a deep well.', goal: { kind: 'avalanche', n: 2 }, speed: 2, seed: 55, par: 34 },
  { name: 'Glacier Wall', brief: 'Nine rows of ice. Free all 6 gems.', goal: { kind: 'gems' }, speed: 3, garbage: 9, gems: 6, seed: 66, par: 36 },
  { name: 'Whiteout', brief: 'Fast snow. Clear 20 rows.', goal: { kind: 'lines', n: 20 }, speed: 7, seed: 77, par: 56 },
  { name: 'Cave-In', brief: 'Eleven rows of ice and 8 gems. Dig.', goal: { kind: 'gems' }, speed: 4, garbage: 11, gems: 8, seed: 88, par: 48 },
  { name: 'Big Drift', brief: 'Three Avalanches before the cave fills.', goal: { kind: 'avalanche', n: 3 }, speed: 5, seed: 99, par: 50 },
  { name: 'Aurora Peak', brief: 'The summit run. Clear 30 rows at full speed.', goal: { kind: 'lines', n: 30 }, speed: 9, seed: 110, par: 84 },
];

export function stars(e: Expedition, pieces: number) {
  if (pieces <= e.par) return 3;
  if (pieces <= Math.round(e.par * 1.35)) return 2;
  return 1;
}

export function goalText(e: Expedition) {
  const g = e.goal;
  return g.kind === 'lines' ? `Clear ${g.n} rows` : g.kind === 'gems' ? `Free ${e.gems} gems` : `${g.n} Avalanches`;
}
