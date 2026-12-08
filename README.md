# Lumen Cup Soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/kazunokoinobori/makefun-soccer-1208/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/kazunokoinobori/makefun-soccer-1208/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete 5-a-side soccer game that runs from plain static files — no build
step, no network. Open `game/index.html` in desktop Chrome and play.

**The match:** Azure Comets (you, blue) vs Crimson Foxes (red, AI) under the
floodlights. Two minutes of real time play out as a 90-minute match clock.
First to the final whistle wins.

## How to play

| Input | Action |
| --- | --- |
| WASD / Arrow keys | Move (you control the Comet nearest the ball) |
| Shift | Sprint — drains stamina, shown as an arc under your player |
| Space (hold, release) | Shoot — hold to charge the shot-power meter; shots rise |
| X or mouse click | Pass toward a teammate in that direction |
| P / Esc | Pause |
| R | Restart the match |
| M | Mute |

## What's in the game

- **Full match flow:** kick-off, goals with a celebration banner and confetti,
  the crowd jumping in the stands, and a full-time screen with the result and
  a stats table (shots, passes, possession).
- **Real soccer systems:** passing with a lead, charged shots, tackles that
  can steal the ball or poke it loose, goalkeeper AI that guards its line and
  rushes a close ball, teammates holding a formation that leans toward the
  ball, stamina that rewards managing sprints.
- **Feel:** a ball that rises on a shot and leaves a trail at speed, grass
  kicked up on a sprint, a bouncing crowd, advertising boards, floodlight
  glow, and synthesised sound (kick thump, referee whistle, goal cheer) made
  with WebAudio — no audio files.
- **Screens:** title with line-ups, live play with a scoreboard and clock,
  pause, goal celebration, full time.

## Layout

```
game/
  index.html          the page (loads src/main.js, nothing else)
  src/
    config.js         pitch, teams, formation, tuning, clock
    input.js          keyboard + mouse
    audio.js          synthesised WebAudio sounds
    physics.js        ball + player movement, posts, goal-line test
    ai.js             team brains: press, hold shape, pass, shoot
    world.js          match state: possession, goals, clock, stats
    particles.js      confetti, grass, trails, crowd excitement
    render.js         stadium, crowd, pitch, players, HUD, screens
    shots.js          staged scenes for screenshots (?shot=…)
    main.js           boot, fixed-step loop, screen flow
```

## Screenshots

`?shot=title|action|goal|fulltime&seed=N` stages a scene from the real
match simulation for a screenshot; `window.__shotReady` fires when painted.

## Licence

MIT — see `LICENSE`. All names, art, sounds and code are original.
