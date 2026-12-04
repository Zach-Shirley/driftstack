# Driftstack

**Status: Finished (v1.0, December 2026).** Playable on desktop and phones, installable, plays offline.

Crystal shards drift down a midnight ice cave. Move and turn them as they fall. Fill a whole row across the cave and it shatters into snow. Shatter four rows at once for an **Avalanche**.

**Play:** https://driftstack.vercel.app · also in the [Foundry Arcade](https://foundry-arcade.vercel.app)

![Driftstack: the Glacier Wall expedition](docs/screenshot.png)

## How to play

- **Endless Drift**: the drift speeds up every 10 rows. Play for a high score.
- **Expeditions**: 10 handmade cavern runs. Clear a number of rows, set off Avalanches, or free **glow gems** frozen in old ice by shattering their rows. Fewer shards used earn more stars.
- **Chain**: shatter rows on back-to-back drops for a bonus. **Hold** stores a shard for later, once per drop.
- Keyboard: ← → move, ↓ soft drop, Space drop, ↑ or X turn, Z turn back, C hold, P or Esc pause. WASD works too.
- Touch: tap the cave to turn, drag sideways to move, flick down to drop, flick up to hold. There's also a button row.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5381
npm test
npm run build      # base "/"
BASE_PATH=/play/driftstack/ npm run build   # or: npx vite build --base=/play/driftstack/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`.

## How it works

Vite and TypeScript with no runtime dependencies. `src/engine.ts` holds the rules: a 9-wide, 18-tall cave, a shuffled bag of seven shard shapes, wall kicks, lock delay, hold, row clears, chains, and seeded ice-and-gem garbage for expeditions. Everything is drawn on a canvas. Shards are faceted crystals with clipped corners, and cleared rows burst into snow. All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): an original arpeggio piece whose tempo rises with the speed. `build/pwa-plugin.ts` writes a service worker that precaches every built file relative to its own scope, so the same build works at `/` or under a sub-path.

## Verification

- `npm test`: unit tests for shape rotation, wall and floor collision, the 7-bag, hard drop and lock, single-row and four-row clears, gem placement in ice, hold rules, gravity and lock delay, topping out, and that every gem expedition contains its gems.
- Headless Chromium (Playwright) script: keyboard play, hold, a forced Avalanche, pause, the expedition list, a gem level, the service worker under `/play/driftstack/`, an offline reload, and the 390×844 touch layout with the button row. No console errors.
- A separate AI agent play-tested the live site in a browser.
- Not tested: real iOS/Android devices, and how the music sounds on phone speakers. No human has judged the audio mix yet.

## Known limitations

- Expedition piece pars are estimates, not tuned from real player data.
- Scores are stored per device (localStorage). There's no online leaderboard.
- No rebindable keys.

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Falling-block line clearing is a familiar mechanic. Driftstack deliberately uses its own name, its own 9×18 cave, its own crystal look and colors, and its own music, and it adds expeditions with frozen gems.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, levels, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

No third-party assets. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.
