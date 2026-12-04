import './style.css';
import { Game, W, H, HIDDEN, ICE, GEM, cells, type Grid, type Kind, type Event } from './engine';
import { EXPEDITIONS, stars, goalText, type Expedition } from './levels';
import { getPrefs, setMusic, setSfx, setTempo, sfx, unlock } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const VIS = H - HIDDEN;

// Shard palette: one hue per shape.
const COLORS = ['#fb7185', '#2dd4bf', '#fbbf24', '#a78bfa', '#6ee7b7', '#f0abfc', '#7dd3fc'];

type Mode = { kind: 'endless' } | { kind: 'exp'; index: number };
let mode: Mode = { kind: 'endless' };
let game: Game = new Game();
let running = false;
let paused = false;
let ended = false;
let startSpeed = 1;
let runStartBest = 0;
let cell = 30;

const store = {
  num(k: string) { return Number(localStorage.getItem(`driftstack.${k}`) || 0); },
  set(k: string, v: unknown) { localStorage.setItem(`driftstack.${k}`, typeof v === 'string' ? v : JSON.stringify(v)); },
  get stars(): number[] { try { return JSON.parse(localStorage.getItem('driftstack.stars') || '[]'); } catch { return []; } },
};

// ---------- canvas ----------
const board = $<HTMLCanvasElement>('board');
const bctx = board.getContext('2d')!;
const dpr = () => Math.min(window.devicePixelRatio || 1, 2);

function layout() {
  const narrow = window.innerWidth <= 760;
  const availH = window.innerHeight - (narrow ? 150 : 50);
  const availW = narrow ? window.innerWidth - 28 : Math.min(window.innerWidth - 380, 520);
  cell = Math.max(14, Math.floor(Math.min(availH / VIS, availW / W)));
  const d = dpr();
  board.width = cell * W * d; board.height = cell * VIS * d;
  board.style.width = `${cell * W}px`; board.style.height = `${cell * VIS}px`;
  bctx.setTransform(d, 0, 0, d, 0, 0);
  for (const id of ['hold', 'next', 'hold-m', 'next-m']) {
    const c = $<HTMLCanvasElement>(id);
    const w = Number(c.getAttribute('width')), h = Number(c.getAttribute('height'));
    if (!c.dataset.w) { c.dataset.w = String(w); c.dataset.h = String(h); }
    const bw = Number(c.dataset.w), bh = Number(c.dataset.h);
    c.width = bw * d; c.height = bh * d;
    c.getContext('2d')!.setTransform(d, 0, 0, d, 0, 0);
  }
  drawSide();
}
window.addEventListener('resize', layout);

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + (amt > 0 ? (255 - v) * amt : v * amt))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// A frosted crystal shard: faceted, with a soft rim light.
function shard(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, alpha = 1, glow = false) {
  const p = Math.max(1, s * 0.06);
  const x0 = x + p, y0 = y + p, z = s - p * 2;
  c.save();
  c.globalAlpha = alpha;
  if (glow) { c.shadowColor = color; c.shadowBlur = s * 0.5; }
  const g = c.createLinearGradient(x0, y0, x0 + z, y0 + z);
  g.addColorStop(0, shade(color, 0.45)); g.addColorStop(0.5, color); g.addColorStop(1, shade(color, -0.35));
  c.fillStyle = g;
  // clipped corners make it read as a cut crystal, not a brick
  const k = z * 0.22;
  c.beginPath();
  c.moveTo(x0 + k, y0); c.lineTo(x0 + z, y0); c.lineTo(x0 + z, y0 + z - k); c.lineTo(x0 + z - k, y0 + z); c.lineTo(x0, y0 + z); c.lineTo(x0, y0 + k); c.closePath();
  c.fill();
  c.shadowBlur = 0;
  // facets
  c.fillStyle = 'rgba(255,255,255,0.28)';
  c.beginPath(); c.moveTo(x0 + k, y0); c.lineTo(x0 + z, y0); c.lineTo(x0 + z * 0.55, y0 + z * 0.45); c.lineTo(x0, y0 + k); c.closePath(); c.fill();
  c.fillStyle = 'rgba(10,20,50,0.22)';
  c.beginPath(); c.moveTo(x0 + z, y0 + z - k); c.lineTo(x0 + z - k, y0 + z); c.lineTo(x0, y0 + z); c.lineTo(x0 + z * 0.55, y0 + z * 0.45); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = Math.max(1, s * 0.04);
  c.beginPath(); c.moveTo(x0 + z * 0.2, y0 + z * 0.62); c.lineTo(x0 + z * 0.42, y0 + z * 0.4); c.stroke();
  c.restore();
}

function ice(c: CanvasRenderingContext2D, x: number, y: number, s: number, gem: boolean, t: number) {
  const p = Math.max(1, s * 0.04);
  c.save();
  const g = c.createLinearGradient(x, y, x + s, y + s);
  g.addColorStop(0, 'rgba(200,230,255,0.42)'); g.addColorStop(1, 'rgba(110,150,210,0.32)');
  c.fillStyle = g;
  c.fillRect(x + p, y + p, s - p * 2, s - p * 2);
  c.strokeStyle = 'rgba(230,245,255,0.35)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(x + s * 0.2, y + s * 0.15); c.lineTo(x + s * 0.45, y + s * 0.5); c.lineTo(x + s * 0.35, y + s * 0.85);
  c.moveTo(x + s * 0.45, y + s * 0.5); c.lineTo(x + s * 0.8, y + s * 0.6); c.stroke();
  if (gem) {
    const pulse = 0.75 + Math.sin(t / 220) * 0.25;
    c.shadowColor = '#fde68a'; c.shadowBlur = s * 0.6 * pulse;
    c.fillStyle = `rgba(253, 230, 138, ${0.85 * pulse + 0.15})`;
    const cx = x + s / 2, cy = y + s / 2, r = s * 0.26;
    c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx + r * 0.8, cy); c.lineTo(cx, cy + r); c.lineTo(cx - r * 0.8, cy); c.closePath(); c.fill();
    c.shadowBlur = 0; c.fillStyle = 'rgba(255,255,255,0.8)';
    c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx + r * 0.3, cy - r * 0.2); c.lineTo(cx - r * 0.3, cy - r * 0.2); c.closePath(); c.fill();
  }
  c.restore();
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; r: number; flake: boolean; }
let particles: Particle[] = [];
let flashes: { y: number; t: number }[] = [];
let lockPulse: { cells: [number, number][]; t: number } | null = null;

function burstRow(y: number, rowColors: string[]) {
  for (let x = 0; x < W; x++) {
    for (let i = 0; i < 5; i++) {
      particles.push({ x: (x + Math.random()) * cell, y: (y - HIDDEN + Math.random()) * cell, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 4 - 1,
        life: 0, max: 40 + Math.random() * 30, color: rowColors[x] || '#ffffff', r: cell * (0.06 + Math.random() * 0.1), flake: i > 2 });
    }
  }
}

function drawBoard(t: number) {
  const c = bctx, w = cell * W, h = cell * VIS;
  c.clearRect(0, 0, w, h);
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, 'rgba(10,18,45,0.92)'); bg.addColorStop(1, 'rgba(18,30,70,0.92)');
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  // faint ice-crack grid
  c.strokeStyle = 'rgba(140,180,255,0.06)'; c.lineWidth = 1;
  for (let x = 1; x < W; x++) { c.beginPath(); c.moveTo(x * cell + 0.5, 0); c.lineTo(x * cell + 0.5, h); c.stroke(); }
  for (let y = 1; y < VIS; y++) { c.beginPath(); c.moveTo(0, y * cell + 0.5); c.lineTo(w, y * cell + 0.5); c.stroke(); }

  const g = game.grid;
  for (let y = HIDDEN; y < H; y++) for (let x = 0; x < W; x++) {
    const v = g[y][x];
    if (!v) continue;
    const px = x * cell, py = (y - HIDDEN) * cell;
    if (v === ICE || v === GEM) ice(c, px, py, cell, v === GEM, t);
    else shard(c, px, py, cell, COLORS[v - 1]);
  }
  if (lockPulse) {
    const a = 1 - (t - lockPulse.t) / 180;
    if (a <= 0) lockPulse = null;
    else { c.fillStyle = `rgba(255,255,255,${a * 0.5})`; for (const [x, y] of lockPulse.cells) if (y >= HIDDEN) c.fillRect(x * cell, (y - HIDDEN) * cell, cell, cell); }
  }
  if (!game.over && running) {
    const color = COLORS[game.cur.kind];
    // ghost: where the shard will land
    const gy = game.ghostY();
    c.save(); c.strokeStyle = color; c.globalAlpha = 0.55; c.lineWidth = 2; c.setLineDash([4, 3]);
    for (const [x, y] of cells({ ...game.cur, y: gy })) if (y >= HIDDEN) c.strokeRect(x * cell + 3, (y - HIDDEN) * cell + 3, cell - 6, cell - 6);
    c.restore();
    for (const [x, y] of cells(game.cur)) if (y >= HIDDEN) shard(c, x * cell, (y - HIDDEN) * cell, cell, color, 1, true);
  }
  flashes = flashes.filter(f => t - f.t < 220);
  for (const f of flashes) {
    const a = 1 - (t - f.t) / 220;
    c.fillStyle = `rgba(230,250,255,${a * 0.8})`;
    c.fillRect(0, (f.y - HIDDEN) * cell, w, cell);
  }
  if (particles.length) {
    particles = particles.filter(p => p.life < p.max);
    for (const p of particles) {
      p.life++; p.x += p.vx; p.y += p.vy; p.vy += p.flake ? 0.04 : 0.22; p.vx *= 0.98;
      if (p.flake) p.vx += Math.sin((p.life + p.x) / 9) * 0.05;
      c.globalAlpha = 1 - p.life / p.max;
      c.fillStyle = p.flake ? '#ffffff' : p.color;
      c.beginPath();
      if (p.flake) c.arc(p.x, p.y, p.r * 0.6, 0, Math.PI * 2);
      else { c.moveTo(p.x, p.y - p.r); c.lineTo(p.x + p.r * 0.7, p.y); c.lineTo(p.x, p.y + p.r); c.lineTo(p.x - p.r * 0.7, p.y); }
      c.fill();
    }
    c.globalAlpha = 1;
  }
}

function drawMini(id: string, kinds: (Kind | null)[], dim = false) {
  const cv = $<HTMLCanvasElement>(id);
  const c = cv.getContext('2d')!;
  const w = Number(cv.dataset.w), h = Number(cv.dataset.h);
  c.clearRect(0, 0, w, h);
  const slotH = h / kinds.length;
  kinds.forEach((k, i) => {
    if (k === null) return;
    const cs = cells({ kind: k, rot: 0, x: 0, y: 0 });
    const xs = cs.map(p => p[0]), ys = cs.map(p => p[1]);
    const bw = Math.max(...xs) - Math.min(...xs) + 1, bh = Math.max(...ys) - Math.min(...ys) + 1;
    const s = Math.min((w - 16) / 4, (slotH - 12) / 2, 26) * (i === 0 ? 1 : 0.85);
    const ox = (w - bw * s) / 2 - Math.min(...xs) * s, oy = i * slotH + (slotH - bh * s) / 2 - Math.min(...ys) * s;
    for (const [x, y] of cs) shard(c, ox + x * s, oy + y * s, s, COLORS[k], dim ? 0.35 : 1);
  });
}
function drawSide() {
  drawMini('hold', [game.held], !game.canHold);
  drawMini('hold-m', [game.held], !game.canHold);
  drawMini('next', game.queue.slice(0, 3));
  drawMini('next-m', [game.queue[0]]);
}

// ---------- HUD ----------
let lastScore = -1, lastLines = -1;
function hud() {
  if (game.score !== lastScore) { $('score').textContent = $('score-m').textContent = String(game.score); if (lastScore >= 0) bump($('score')); lastScore = game.score; }
  if (mode.kind === 'endless') {
    if (game.score > store.num('best')) store.set('best', String(game.score));
    $('best-label').textContent = 'Best';
    $('best').textContent = String(Math.max(store.num('best'), game.score));
    $('goal-m-label').textContent = 'Rows';
    $('lines-m').textContent = String(game.lines);
  } else {
    const e = EXPEDITIONS[mode.index];
    $('best-label').textContent = 'Shards';
    $('best').textContent = `${game.pieces}`;
    $('goal-m-label').textContent = 'Goal';
    $('lines-m').textContent = progressText(e);
    $('goal').innerHTML = `<small>Goal</small><b>${progressText(e)}</b><br>${goalText(e)}<br><span style="color:var(--muted);font-size:12px">★★★ in ${e.par} shards · used ${game.pieces}</span>`;
  }
  if (game.lines !== lastLines) { $('lines').textContent = String(game.lines); lastLines = game.lines; }
  $('speed').textContent = String(game.speed);
}
function progressText(e: Expedition) {
  const g = e.goal;
  if (g.kind === 'lines') return `${Math.min(game.lines, g.n)}/${g.n}`;
  if (g.kind === 'gems') return `${(e.gems ?? 0) - game.gemsLeft}/${e.gems}`;
  return `${Math.min(game.avalanches, g.n)}/${g.n}`;
}
function bump(el: HTMLElement) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function popup(text: string) {
  const p = $('popup'); p.textContent = text; p.classList.remove('show'); void p.offsetWidth; p.classList.add('show');
}

// ---------- flow ----------
function start(m: Mode) {
  mode = m; ended = false; paused = false;
  particles = []; flashes = []; lastScore = -1; lastLines = -1;
  runStartBest = store.num('best');
  if (m.kind === 'endless') {
    startSpeed = 1;
    game = new Game({ speed: 1 });
    $('goal').hidden = true;
  } else {
    const e = EXPEDITIONS[m.index];
    startSpeed = e.speed;
    game = new Game({ seed: e.seed, speed: e.speed, garbage: e.garbage, gems: e.gems });
    $('goal').hidden = false;
  }
  setTempo(game.speed);
  game.drain();
  running = true;
  hideAll();
  drawSide(); hud();
  if (m.kind === 'exp') popup(EXPEDITIONS[m.index].name);
}

function snapshot(): Grid {
  const g = game.grid.map(r => [...r]);
  if (!game.over) for (const [x, y] of cells(game.cur)) if (y >= 0 && y < H) g[y][x] = game.cur.kind + 1;
  return g;
}

function handle(events: Event[], snap: Grid) {
  const t = performance.now();
  let sideDirty = false;
  for (const e of events) {
    switch (e.type) {
      case 'move': sfx('move'); break;
      case 'rotate': sfx('rotate'); break;
      case 'hold': sfx('hold'); sideDirty = true; break;
      case 'drop': if (e.distance > 0) sfx('drop'); break;
      case 'lock': sfx('lock'); lockPulse = { cells: e.cells, t }; sideDirty = true; break;
      case 'clear': {
        for (const y of e.rows) {
          flashes.push({ y, t });
          burstRow(y, snap[y].map(v => v === ICE || v === GEM ? '#cfe8ff' : COLORS[v - 1]));
        }
        if (e.count === 4) { sfx('avalanche'); popup('AVALANCHE!'); $('well').classList.remove('shake'); void $('well').offsetWidth; $('well').classList.add('shake'); }
        else { sfx((['clear1', 'clear2', 'clear3'] as const)[e.count - 1]); if (e.count > 1) popup(e.count === 2 ? 'Double' : 'Triple'); }
        if (game.chain > 0) setTimeout(() => popup(`Chain ×${game.chain + 1}`), e.count === 4 ? 900 : 350);
        if (e.gems) { setTimeout(() => sfx('gem'), 120); if (e.count < 2) popup(e.gems > 1 ? `${e.gems} gems freed!` : 'Gem freed!'); }
        if (mode.kind === 'endless') {
          const sp = Math.min(15, startSpeed + Math.floor(game.lines / 10));
          if (sp > game.speed) { game.speed = sp; setTempo(sp); setTimeout(() => { popup(`Speed ${sp}`); sfx('level'); }, 700); }
        }
        break;
      }
      case 'over': break;
    }
  }
  if (sideDirty) drawSide();
  checkEnd();
  hud();
}

function act(fn: () => void) {
  if (!running || paused || ended) return;
  const snap = snapshot();
  fn();
  const ev = game.drain();
  if (ev.length) handle(ev, snap);
}

function checkEnd() {
  if (ended) return;
  if (mode.kind === 'exp') {
    const e = EXPEDITIONS[mode.index];
    const g = e.goal;
    const done = g.kind === 'lines' ? game.lines >= g.n : g.kind === 'gems' ? game.gemsLeft <= 0 : game.avalanches >= g.n;
    if (done) return finishWin(e);
  }
  if (game.over) finishLose();
}

function finishWin(e: Expedition) {
  ended = true; running = false;
  const idx = (mode as { index: number }).index;
  const s = stars(e, game.pieces);
  const all = store.stars; all[idx] = Math.max(all[idx] || 0, s); store.set('stars', all);
  sfx('win');
  for (let y = HIDDEN; y < H; y += 3) burstRow(y, COLORS);
  $('end-title').textContent = 'Expedition complete!';
  $('end-text').textContent = `${e.name}: done in ${game.pieces} shards. Score ${game.score}.`;
  $('end-stars').innerHTML = '★'.repeat(s) + '<i>' + '★'.repeat(3 - s) + '</i>';
  const next = idx + 1 < EXPEDITIONS.length;
  $('end-primary').textContent = next ? 'Next expedition' : 'Back to expeditions';
  endPrimary = () => next ? start({ kind: 'exp', index: idx + 1 }) : openExp();
  $('end-secondary').textContent = 'Expeditions'; endSecondary = openExp;
  setTimeout(() => show('end'), 700);
}

function finishLose() {
  ended = true; running = false;
  sfx('over');
  let text = `Score ${game.score} · ${game.lines} rows`;
  let badge = '';
  if (mode.kind === 'endless') {
    if (game.score >= store.num('best') && game.score > runStartBest) badge = '❄ New best score!';
    store.set('best', String(Math.max(game.score, store.num('best'))));
    if (game.lines > store.num('bestLines')) store.set('bestLines', String(game.lines));
  } else text = `The cave filled up. ${progressText(EXPEDITIONS[mode.index])} done.`;
  $('end-title').textContent = 'Cave filled';
  $('end-text').textContent = text;
  $('end-stars').innerHTML = badge ? `<span style="font-size:18px;letter-spacing:0">${badge}</span>` : '';
  $('end-primary').textContent = 'Try again';
  const m = mode; endPrimary = () => start(m);
  $('end-secondary').textContent = 'Menu'; endSecondary = openMenu;
  setTimeout(() => show('end'), 900);
}

// ---------- overlays ----------
const OVERLAYS = ['menu', 'paused', 'exp', 'how', 'end'];
const anyOpen = () => OVERLAYS.some(o => !$(o).hidden);
// The end and pause screens don't focus a button, so a Space meant for "drop" can't press it.
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  if (id === 'end' || id === 'paused') (document.activeElement as HTMLElement | null)?.blur();
  else ($(id).querySelector('button') as HTMLElement | null)?.focus();
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
let endPrimary = () => {}, endSecondary = () => {};

function syncToggles() {
  const p = getPrefs();
  for (const id of ['music-btn', 'music-btn2']) $(id).setAttribute('aria-pressed', String(p.music));
  for (const id of ['sfx-btn', 'sfx-btn2']) $(id).setAttribute('aria-pressed', String(p.sfx));
}
function openMenu() {
  running = false; paused = false;
  const total = store.stars.reduce((a, b) => a + (b || 0), 0);
  $('stars-total').textContent = `★ ${total}/${EXPEDITIONS.length * 3}`;
  const best = store.num('best');
  $('records').textContent = best ? `Best score ${best} · most rows ${store.num('bestLines')}` : '';
  syncToggles();
  show('menu');
}
function openExp() {
  running = false;
  const grid = $('level-grid'); grid.innerHTML = '';
  const st = store.stars;
  EXPEDITIONS.forEach((e, i) => {
    const b = document.createElement('button');
    b.className = 'level'; b.type = 'button';
    b.disabled = i > 0 && !st[i - 1] && !st[i];
    const s = st[i] || 0;
    b.innerHTML = `<b>${i + 1}</b><span>${e.name}</span><em>${goalText(e)}</em><span class="st">${'★'.repeat(s)}<i>${'★'.repeat(3 - s)}</i></span>`;
    b.addEventListener('click', () => { sfx('click'); start({ kind: 'exp', index: i }); });
    grid.appendChild(b);
  });
  show('exp');
}
function pause(on: boolean) {
  if (!running && on) return;
  if (ended) return;
  paused = on;
  if (on) { syncToggles(); show('paused'); } else hideAll();
}

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('play-endless', () => start({ kind: 'endless' }));
click('play-exp', openExp);
click('exp-back', openMenu);
click('how-btn', () => show('how'));
click('how-close', () => { localStorage.setItem('driftstack.seenHow', '1'); openMenu(); });
click('resume', () => pause(false));
click('restart', () => start(mode));
click('quit', openMenu);
click('pause', () => pause(true));
click('pause-m', () => pause(true));
click('end-primary', () => endPrimary());
click('end-secondary', () => endSecondary());
for (const id of ['music-btn', 'music-btn2']) $(id).addEventListener('click', () => { unlock(); setMusic(!getPrefs().music); syncToggles(); });
for (const id of ['sfx-btn', 'sfx-btn2']) $(id).addEventListener('click', () => { unlock(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });

// ---------- input ----------
// Auto-repeat for held directions: first repeat after 170 ms, then every 50 ms.
const held = new Map<string, { next: number }>();
const DAS = 170, ARR = 50, SOFT = 40;
function press(action: string) {
  unlock();
  if (action === 'left') act(() => game.move(-1));
  else if (action === 'right') act(() => game.move(1));
  else if (action === 'soft') act(() => game.softDrop());
  else if (action === 'rotate') act(() => game.rotate(1));
  else if (action === 'rotateBack') act(() => game.rotate(-1));
  else if (action === 'drop') act(() => game.hardDrop());
  else if (action === 'hold') act(() => game.hold());
  if (action === 'left' || action === 'right' || action === 'soft') held.set(action, { next: performance.now() + (action === 'soft' ? SOFT : DAS) });
}
function release(action: string) { held.delete(action); }
function repeat(now: number) {
  for (const [a, h] of held) {
    while (now >= h.next) {
      if (a === 'left') act(() => game.move(-1));
      else if (a === 'right') act(() => game.move(1));
      else if (a === 'soft') act(() => game.softDrop());
      h.next += a === 'soft' ? SOFT : ARR;
    }
  }
}

const KEYMAP: Record<string, string> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'soft', ArrowUp: 'rotate', x: 'rotate', X: 'rotate', z: 'rotateBack', Z: 'rotateBack',
  ' ': 'drop', c: 'hold', C: 'hold', Shift: 'hold', a: 'left', A: 'left', d: 'right', D: 'right', s: 'soft', S: 'soft', w: 'rotate', W: 'rotate',
};
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    if (!$('how').hidden) localStorage.setItem('driftstack.seenHow', '1');
    if (!$('how').hidden || !$('exp').hidden) return openMenu();
    if (running || paused) pause(!paused);
    return;
  }
  if (anyOpen()) {
    if (e.key === 'Enter' && !$('end').hidden && document.activeElement === document.body) { e.preventDefault(); $('end-primary').click(); }
    else if (e.key === 'Enter' && !$('paused').hidden && document.activeElement === document.body) { e.preventDefault(); pause(false); }
    return;
  }
  const a = KEYMAP[e.key];
  if (!a) return;
  e.preventDefault();
  if (e.repeat) return;
  press(a);
});
window.addEventListener('keyup', e => { const a = KEYMAP[e.key]; if (a) release(a); });
window.addEventListener('blur', () => { held.clear(); if (running && !paused) pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && running && !paused) pause(true); });

// on-screen buttons
document.querySelectorAll<HTMLButtonElement>('.touch button').forEach(b => {
  const a = b.dataset.act!;
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); press(a); });
  const up = () => { b.classList.remove('on'); release(a); };
  b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
});

// gestures on the cave: tap = rotate, drag sideways = move, flick down = drop, slow drag down = soft drop
let drag: { x: number; y: number; t: number; moved: number; soft: number; id: number } | null = null;
board.addEventListener('pointerdown', e => {
  unlock();
  drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, soft: 0, id: e.pointerId };
  board.setPointerCapture(e.pointerId);
});
board.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  const steps = Math.trunc(dx / (cell * 0.9));
  while (drag.moved < steps) { act(() => game.move(1)); drag.moved++; }
  while (drag.moved > steps) { act(() => game.move(-1)); drag.moved--; }
  const soft = Math.max(0, Math.trunc(dy / cell));
  if (Math.abs(dx) < cell && soft > drag.soft && performance.now() - drag.t > 220) { while (drag.soft < soft) { act(() => game.softDrop()); drag.soft++; } }
});
board.addEventListener('pointerup', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = performance.now() - drag.t;
  if (dy > cell * 2 && dt < 280 && Math.abs(dy) > Math.abs(dx) * 1.5) act(() => game.hardDrop());
  else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 300) act(() => game.rotate(1));
  else if (dy < -cell * 1.5 && Math.abs(dy) > Math.abs(dx)) act(() => game.hold());
  drag = null;
});
board.addEventListener('pointercancel', () => { drag = null; });

// ---------- loop ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(50, now - last); last = now;
  if (running && !paused && !ended) {
    repeat(now);
    act(() => game.update(dt));
  }
  drawBoard(now);
  requestAnimationFrame(frame);
}

layout();
requestAnimationFrame(frame);
if (!localStorage.getItem('driftstack.seenHow')) show('how'); else openMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

// Test hook for the automated play-test.
(window as unknown as Record<string, unknown>).__drift = {
  get game() { return game; },
  get running() { return running; },
  start: (i?: number) => start(i === undefined ? { kind: 'endless' } : { kind: 'exp', index: i }),
};
