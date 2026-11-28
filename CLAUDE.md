# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Vanilla JavaScript Tetris on HTML5 Canvas. No dependencies, no `package.json`, no build step, no tests, no linter. UI text and README are in Spanish.

## Running

Open `index.html` directly, or serve the folder statically (recommended):

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

There is no automated test suite; verify changes by playing the game in a browser.

## Architecture

Three files: `index.html` (DOM + two canvases + overlay), `style.css` (dark theme), and `game.js` (all logic, a single non-module script with `'use strict'` and global mutable state).

Key conventions in `game.js`:

- **Cell values double as piece type and color index.** `PIECES[type]` matrices store the type number (1–7) in filled cells, and `COLORS[n]` maps that number to a color. The board matrix (`ROWS × COLS`) stores the same values; `0` means empty. Adding or reordering pieces requires keeping `PIECES` and `COLORS` aligned by index.
- **Pieces are square matrices** rotated with `rotateCW` (transpose + reverse). `tryRotate` applies simple horizontal wall kicks `[0, -1, 1, -2, 2]` — not SRS.
- **`collide(shape, x, y)`** is the single collision check used for movement, rotation, gravity, ghost piece (`ghostY`) and game-over detection (in `spawn`). Rows with `y < 0` are allowed (no top boundary check).
- **Game loop**: `loop` runs on `requestAnimationFrame`, accumulates `dropAccum` and drops one row when it exceeds `dropInterval`. Locking always goes through `lockPiece()` → `merge()` → `clearLines()` → `spawn()`.
- **Scoring/level**: `LINE_SCORES[cleared] * level`; soft drop +1/row, hard drop +2/row. Level = `floor(lines/10) + 1`; `dropInterval = max(100, 1000 - (level-1)*90)`. The level/speed update lives inside `clearLines`.
- **HUD** is updated manually via `updateHUD()`; call it after any state change that affects score/lines/level.
- The same `#overlay` element is reused for both PAUSA and GAME OVER; `init()` (bound to the restart button) fully resets state.
- **Start screen**: at load `showStartScreen()` shows the overlay (title, records, "Jugar") with `gameOver = true` so nothing runs; `init()` only starts on click.
- **Records** (`#records-panel` inside the overlay): top 5 in `localStorage['tetrisRecords']` (`{ name, score, lines, combo, date }`), historical bests in `localStorage['tetrisBests']` (`{ combo, lines }`). All access goes through `loadRecords`/`saveRecords`/`loadBests`/`saveBests` (try/catch + validation). Names are rendered with `textContent`. `combo` counts consecutive locks that clear ≥1 line (updated in `lockPiece`, which uses the return value of `clearLines`); `maxCombo` is per game. The global keydown handler ignores events from `<input>` elements.

## Canvas sizing

`COLS × BLOCK` and `ROWS × BLOCK` must match the `width`/`height` of `<canvas id="board">` in `index.html` (currently 300×600). The next-piece preview assumes a 4×4 grid of 30px cells on the 120×120 `#next-canvas`.

## Known issues in current code

- `togglePause()` does not hide the overlay when resuming.
