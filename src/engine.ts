// Driftstack rules, no DOM. A 9-wide, 18-tall cavern (plus 2 hidden rows above).

export const W = 9;
export const H = 20;        // total rows, including hidden
export const HIDDEN = 2;    // rows 0..1 are above the visible cavern
export const ICE = 8;
export const GEM = 9;

export type Grid = number[][];
export type Kind = 0 | 1 | 2 | 3 | 4 | 5 | 6;

// Shard shapes (cells as [x, y]). Rotation is computed, not tabled.
const SHAPES: [number, number][][] = [
  [[0, 1], [1, 1], [2, 1], [3, 1]],         // long
  [[0, 0], [1, 0], [0, 1], [1, 1]],         // square
  [[1, 0], [0, 1], [1, 1], [2, 1]],         // tee
  [[1, 0], [2, 0], [0, 1], [1, 1]],         // ess
  [[0, 0], [1, 0], [1, 1], [2, 1]],         // zed
  [[0, 0], [0, 1], [1, 1], [2, 1]],         // hook
  [[2, 0], [0, 1], [1, 1], [2, 1]],         // crook
];
const BOX = [4, 2, 3, 3, 3, 3, 3];

export interface Piece { kind: Kind; rot: number; x: number; y: number; }

export function cells(p: Piece): [number, number][] {
  const n = BOX[p.kind];
  return SHAPES[p.kind].map(([cx, cy]) => {
    let x = cx, y = cy;
    for (let i = 0; i < ((p.rot % 4) + 4) % 4; i++) [x, y] = [n - 1 - y, x];
    return [p.x + x, p.y + y] as [number, number];
  });
}

export function emptyGrid(): Grid { return Array.from({ length: H }, () => Array(W).fill(0)); }

export function collides(g: Grid, p: Piece): boolean {
  return cells(p).some(([x, y]) => x < 0 || x >= W || y >= H || (y >= 0 && g[y][x] !== 0));
}

// Small random generator so levels are the same every time.
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

const KICKS: [number, number][] = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, 1]];

export interface Options { seed?: number; speed?: number; garbage?: number; gems?: number; rising?: boolean; }
export type Event =
  | { type: 'move' } | { type: 'rotate' } | { type: 'land' } | { type: 'hold' }
  | { type: 'lock'; cells: [number, number][] }
  | { type: 'clear'; rows: number[]; gems: number; count: number }
  | { type: 'drop'; distance: number }
  | { type: 'over' };

export class Game {
  grid: Grid = emptyGrid();
  cur!: Piece;
  queue: Kind[] = [];
  held: Kind | null = null;
  canHold = true;
  score = 0;
  lines = 0;
  avalanches = 0;
  pieces = 0;
  chain = -1;
  gemsLeft = 0;
  speed: number;
  over = false;
  private fall = 0;
  private lockTimer = 0;
  private lockResets = 0;
  private rand: () => number;
  private bag: Kind[] = [];
  events: Event[] = [];

  constructor(opts: Options = {}) {
    this.rand = rng(opts.seed ?? Math.floor(Math.random() * 1e9));
    this.speed = opts.speed ?? 1;
    if (opts.garbage) this.addGarbage(opts.garbage, opts.gems ?? 0);
    while (this.queue.length < 5) this.queue.push(this.draw());
    this.spawn();
  }

  private draw(): Kind {
    if (!this.bag.length) {
      this.bag = [0, 1, 2, 3, 4, 5, 6];
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
    }
    return this.bag.pop()!;
  }

  private addGarbage(rows: number, gems: number) {
    const spots: [number, number][] = [];
    for (let i = 0; i < rows; i++) {
      const y = H - 1 - i;
      const gaps = new Set<number>([Math.floor(this.rand() * W)]);
      if (this.rand() < 0.35) gaps.add(Math.floor(this.rand() * W));
      for (let x = 0; x < W; x++) if (!gaps.has(x)) { this.grid[y][x] = ICE; spots.push([x, y]); }
    }
    // spread gems across different rows where possible
    const byRow = new Map<number, [number, number][]>();
    for (const s of spots) byRow.set(s[1], [...(byRow.get(s[1]) ?? []), s]);
    const rowList = [...byRow.keys()].sort((a, b) => a - b); // top rows first
    let placed = 0, k = 0;
    while (placed < gems && spots.length) {
      const row = byRow.get(rowList[k % rowList.length])!;
      const free = row.filter(([x, y]) => this.grid[y][x] === ICE);
      if (free.length) { const [x, y] = free[Math.floor(this.rand() * free.length)]; this.grid[y][x] = GEM; placed++; }
      k++;
      if (k > rowList.length * W) break;
    }
    this.gemsLeft = placed;
  }

  private spawn() {
    const kind = this.queue.shift()!;
    this.queue.push(this.draw());
    this.cur = { kind, rot: 0, x: Math.floor((W - BOX[kind]) / 2), y: kind === 0 ? HIDDEN - 1 : HIDDEN };
    this.canHold = true; this.fall = 0; this.lockTimer = 0; this.lockResets = 0;
    if (collides(this.grid, this.cur)) { this.over = true; this.events.push({ type: 'over' }); }
  }

  get interval() { return Math.max(55, 900 * Math.pow(0.82, this.speed - 1)); }
  private onGround() { return collides(this.grid, { ...this.cur, y: this.cur.y + 1 }); }
  private touched() {
    if (this.onGround() && this.lockResets < 15) { this.lockTimer = 0; this.lockResets++; }
  }

  move(dx: number): boolean {
    if (this.over) return false;
    const p = { ...this.cur, x: this.cur.x + dx };
    if (collides(this.grid, p)) return false;
    this.cur = p; this.touched(); this.events.push({ type: 'move' });
    return true;
  }

  rotate(dir: 1 | -1): boolean {
    if (this.over || this.cur.kind === 1) return false;
    const rot = (this.cur.rot + dir + 4) % 4;
    for (const [kx, ky] of KICKS) {
      const p = { ...this.cur, rot, x: this.cur.x + kx, y: this.cur.y + ky };
      if (!collides(this.grid, p)) { this.cur = p; this.touched(); this.events.push({ type: 'rotate' }); return true; }
    }
    return false;
  }

  softDrop(): boolean {
    if (this.over) return false;
    if (this.onGround()) return false;
    this.cur = { ...this.cur, y: this.cur.y + 1 }; this.score += 1; this.fall = 0;
    return true;
  }

  ghostY(): number {
    let y = this.cur.y;
    while (!collides(this.grid, { ...this.cur, y: y + 1 })) y++;
    return y;
  }

  hardDrop() {
    if (this.over) return;
    const y = this.ghostY();
    const d = y - this.cur.y;
    this.cur = { ...this.cur, y };
    this.score += d * 2;
    this.events.push({ type: 'drop', distance: d });
    this.lock();
  }

  hold() {
    if (this.over || !this.canHold) return;
    const k = this.cur.kind;
    if (this.held === null) { this.held = k; this.spawn(); }
    else { const h = this.held; this.held = k; this.queue.unshift(h); this.spawn(); }
    this.canHold = false;
    this.events.push({ type: 'hold' });
  }

  private lock() {
    const cs = cells(this.cur);
    for (const [x, y] of cs) if (y >= 0) this.grid[y][x] = this.cur.kind + 1;
    this.pieces++;
    this.events.push({ type: 'lock', cells: cs });
    // locked entirely in hidden rows = topped out
    if (cs.every(([, y]) => y < HIDDEN)) { this.over = true; this.events.push({ type: 'over' }); return; }
    this.clearRows();
    this.spawn();
  }

  private clearRows() {
    const rows: number[] = [];
    for (let y = 0; y < H; y++) if (this.grid[y].every(v => v !== 0)) rows.push(y);
    if (!rows.length) { this.chain = -1; return; }
    let gems = 0;
    for (const y of rows) gems += this.grid[y].filter(v => v === GEM).length;
    for (const y of rows) { this.grid.splice(y, 1); this.grid.unshift(Array(W).fill(0)); }
    const n = rows.length;
    this.chain++;
    this.lines += n;
    if (n === 4) this.avalanches++;
    this.gemsLeft -= gems;
    this.score += ([0, 100, 300, 500, 800][n] + Math.max(0, this.chain) * 50 + gems * 150) * this.speed;
    this.events.push({ type: 'clear', rows, gems, count: n });
  }

  update(dt: number) {
    if (this.over) return;
    if (this.onGround()) {
      this.lockTimer += dt;
      if (this.lockTimer >= 500) this.lock();
      return;
    }
    this.fall += dt;
    while (this.fall >= this.interval && !this.onGround()) {
      this.fall -= this.interval;
      this.cur = { ...this.cur, y: this.cur.y + 1 };
      if (this.onGround()) this.events.push({ type: 'land' });
    }
  }

  drain(): Event[] { const e = this.events; this.events = []; return e; }
}
