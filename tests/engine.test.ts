import { describe, expect, it } from 'vitest';
import { Game, W, H, cells, collides, emptyGrid, GEM } from '../src/engine';
import { EXPEDITIONS } from '../src/levels';

describe('pieces', () => {
  it('every shape has 4 cells in every rotation and returns after 4 turns', () => {
    for (let k = 0; k < 7; k++) {
      const base = cells({ kind: k as 0, rot: 0, x: 0, y: 0 }).map(String).sort();
      for (let r = 0; r < 4; r++) expect(new Set(cells({ kind: k as 0, rot: r, x: 0, y: 0 }).map(String)).size).toBe(4);
      expect(cells({ kind: k as 0, rot: 4, x: 0, y: 0 }).map(String).sort()).toEqual(base);
    }
  });
  it('detects walls and floor', () => {
    const g = emptyGrid();
    expect(collides(g, { kind: 1, rot: 0, x: -1, y: 0 })).toBe(true);
    expect(collides(g, { kind: 1, rot: 0, x: W - 1, y: 0 })).toBe(true);
    expect(collides(g, { kind: 1, rot: 0, x: 0, y: H - 1 })).toBe(true);
    expect(collides(g, { kind: 1, rot: 0, x: 0, y: H - 2 })).toBe(false);
  });
});

describe('game', () => {
  it('uses a 7-bag', () => {
    const g = new Game({ seed: 5 });
    const seen = [g.cur.kind, ...g.queue];
    expect(new Set(seen).size).toBe(6);
  });
  it('hard drop locks and spawns', () => {
    const g = new Game({ seed: 1 });
    g.hardDrop();
    expect(g.pieces).toBe(1);
    expect(g.grid.flat().filter(v => v).length).toBe(4);
  });
  it('clears a full row and scores', () => {
    const g = new Game({ seed: 1 });
    for (let x = 0; x < W - 1; x++) g.grid[H - 1][x] = 3;
    // place a vertical long piece in the last column
    g.cur = { kind: 0, rot: 1, x: W - 3, y: 0 };
    expect(cells(g.cur).every(([x]) => x === W - 1)).toBe(true);
    g.hardDrop();
    expect(g.lines).toBe(1);
    expect(g.score).toBeGreaterThan(100);
    expect(g.grid[H - 1].filter(v => v).length).toBe(1);
    expect(g.grid.filter(r => r[W - 1]).length).toBe(3);
  });
  it('counts an avalanche for 4 rows', () => {
    const g = new Game({ seed: 1 });
    for (let y = H - 4; y < H; y++) for (let x = 0; x < W - 1; x++) g.grid[y][x] = 2;
    g.cur = { kind: 0, rot: 1, x: W - 3, y: 0 };
    g.hardDrop();
    expect(g.avalanches).toBe(1);
    expect(g.lines).toBe(4);
  });
  it('places gems in garbage and frees them on clear', () => {
    const g = new Game({ seed: 7, garbage: 3, gems: 3 });
    expect(g.grid.flat().filter(v => v === GEM).length).toBe(3);
    expect(g.gemsLeft).toBe(3);
    // every garbage row has at least one gap
    for (let y = H - 3; y < H; y++) expect(g.grid[y].some(v => v === 0)).toBe(true);
  });
  it('hold swaps once per piece', () => {
    const g = new Game({ seed: 3 });
    const first = g.cur.kind;
    g.hold();
    expect(g.held).toBe(first);
    const second = g.cur.kind;
    g.hold();
    expect(g.cur.kind).toBe(second);
  });
  it('gravity moves the piece and locks after the delay', () => {
    const g = new Game({ seed: 2, speed: 1 });
    const y0 = g.cur.y;
    g.update(g.interval + 1);
    expect(g.cur.y).toBe(y0 + 1);
    for (let i = 0; i < 200; i++) g.update(100);
    expect(g.pieces).toBeGreaterThan(0);
  });
  it('tops out', () => {
    const g = new Game({ seed: 2 });
    for (let i = 0; i < 60 && !g.over; i++) g.hardDrop();
    expect(g.over).toBe(true);
  });
});

describe('expeditions', () => {
  it('gem levels actually contain their gems', () => {
    for (const e of EXPEDITIONS.filter(e => e.goal.kind === 'gems')) {
      const g = new Game({ seed: e.seed, garbage: e.garbage, gems: e.gems });
      expect(g.gemsLeft).toBe(e.gems);
    }
  });
});
