# Super Cup Soccer — 5v5 arcade football: 4 modes, 3 difficulties, 11 players

A complete, original soccer game that plays offline in a desktop browser
from its own static files. No network request, no library, no build step —
just open `game/index.html` (or serve `game/` with any static server) and
play with keyboard and mouse.

## The game

Azure FC (blue) vs Crimson Rovers (red), 5v5 on a marked pitch with two
goals, a scoreboard and a clock. A match can end: the clock runs down, the
whistle blows, and the full-time card shows the result with match stats.

- **4 modes** — Quick Match (90 seconds), Cup Run (3 rounds, win them all
  to lift the cup), Penalty Shootout (5 kicks each, then sudden death),
  Practice (no clock, free play).
- **3 difficulties** — Amateur, Pro, Legend: the away AI gets faster, more
  reactive, more accurate, and its goalkeeper dives better.
- **Depth that rewards shaping a move** — lead passes to a team-mate's run,
  charged power shots that rise, sprinting on a stamina bar (sprint too
  long and your legs go), pressing to win the ball back, and a goalkeeper
  who tracks the ball and dives at shots on target.
- **Feel and polish** — the crowd jumps and waves its arms when the ball
  crosses the line, goal confetti, a horn and a synthesized cheer, grass
  kicked up by boots, a motion trail on a fast ball, and a whistle at
  kick-off and full time. All sounds are synthesized with WebAudio.
- **Match stats** — shots, passes, tackles, possession and saves on the
  full-time card.

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrow keys | Move the highlighted player (gold ring + stamina bar) |
| Hold SPACE, release | Charge a shot, then strike (aims at the goal) |
| Mouse aim + click | Charge a shot toward the cursor |
| X or right-click | Pass to the best-placed team-mate (gold dashed lane while held) |
| SHIFT | Sprint (drains stamina) |
| P | Pause · M | Mute |

## Layout

- `main.ts` — the entry program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with the kit's `vendor/makefun-game.ts`.
- `game/index.html` + `game/css/style.css` — the page and its presentation.
- `game/js/main.js` — boot, the loop, shooting / passing / tackling, goals.
- `game/js/pitch.js` — the stadium: pitch, markings, goals, crowd.
- `game/js/players.js` — the 11 players, formations, teammate + opponent + goalkeeper AI.
- `game/js/ball.js` — ball physics: friction, spin, bounce, rising shots.
- `game/js/match.js` — clock, score, modes, kick-offs, penalties, stats.
- `game/js/input.js` — keyboard + mouse.
- `game/js/audio.js` — synthesized sounds (whistle, kick, cheer, horn).
- `game/js/particles.js` — grass, bursts, confetti, rings.
- `game/js/ui.js` — scoreboard, banners, menus, full-time card.
- `screenshots/` — 4 real renders of the game's own code: menu, live
  play, goal celebration, full time.

## Screenshot scenes

For reproducible screenshots the game accepts `?shot=`:

- `?shot=menu` — title screen over a live demo match
- `?shot=play` — mid-match attack, 1-0, 63 seconds left
- `?shot=goal` — goal celebration, 2-1, confetti + banner
- `?shot=fulltime` — full-time card, 3-2, with match stats

## Play it

```sh
# any static server works; e.g. from the repo root:
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

## License

MIT — see `LICENSE`.
