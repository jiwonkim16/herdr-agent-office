# Agent Office

A layout and a mod for Herdr.app 0.1.18 (macOS). Under the sidebar's Spaces and Agents lists it adds a small 2D room, 220px tall, where every Claude Code and Codex agent running in Herdr is a Pokémon (Pokédex 1–151). Working agents walk around under a speech bubble that shows the terminal title; waiting, failed, done and sleeping agents stand still with a mark. Clicking a character jumps to its pane. Unofficial fan mod; Pokémon is a trademark of Nintendo, Creatures Inc. and GAME FREAK inc.

Preview image: in preparation (to be retaken without Pokémon on screen).

## What you see

Layout `agent-office` is a copy of the user's `main` layout (`cloned_from: {name: "main", version: "0.1.18"}`; sidebar 268px wide) with one extra block, `office`, appended as the last child of the `sidebar-lists` column after `spaces` and `agents`: `{ "id": "office", "type": "block", "size": { "px": 220 }, "content": { "mod": "agent-office" } }`.

The `agent-office` mod draws, top to bottom:

- **Header**, 30px, `Office` in 11.5px medium `theme().dim`, 16px left padding, on `theme().chrome` with a 1px `theme().border` line on top.
- **Room**, the rest (220 − 30 − 1 = 189px, ×zoom on screen), `theme().surface`, `overflow_hidden`. Behind the characters, an original pixel-art office seen from above, drawn as plain rectangles (`room.js`, fixed warm palette, not theme colours): a 34px striped wall with a window, a clock and a bookshelf, a checkered floor, a PC desk and chair under the window, a runner rug along the left edge, a door mat at the bottom and a potted plant in the bottom-right corner. Recomputed only when the room's size changes.
- **Character**, inside its own cell, top to bottom: room for the bubble, the sprite frame, a name tag under its feet. The tag is a 104px-max, 16px-high rounded box (`theme().chrome`, 10.5px `theme().muted`) with the agent's program icon (`AgentInfo.program.icon`, an `svg` tinted `theme().foreground` when `program.tint`, else an `image`, 11×11) and the name: pane name, else tab name if it was named, else space name, else the terminal address.
- **Mark**, a 14×12 box (`theme().chrome`, rounded 2px, 9.5px bold, centered) just outside the sprite frame's top-right corner, overlapping the frame by 3px each way, so even a 0.5× sprite keeps its face: `!` (`theme().blocked`), `✗` (`theme().blocked`), `✓` (`theme().done`) or `zZ` (`theme().muted`).
- **Bubble**, 18px high, 2px above the head: rounded 6px, `theme().raised`, 1px `theme().border`, 11px `theme().foreground`, at most the cell width − 4, text truncated with `…`.
- **Empty room**: no agents → centered 12px `theme().dim` text `실행 중인 Claude Code·Codex가 없습니다` in a chip (`theme().chrome`, rounded 6px, 8×4px padding) so it stays readable on the patterned floor.
- **Placeholder**: a 28px round `theme().dim` dot while a sprite is downloading or failed.

## How it behaves

Only agents whose `app` is `claude-code` or `codex` are shown. One mood per agent, first match wins: failed > blocked > working > done > sleep.

| Mood | When | Look |
|---|---|---|
| failed | Claude only; not `working`; last main-thread record in the transcript is an API error, a refusal or `[Request interrupted…` | Idle frame 0, red `✗`; cleared when the agent turns `working` |
| blocked | status `blocked` | Idle frame 0, red `!` |
| working | status `working` | Walk sheet, frame advances; walks around; bubble with the terminal title |
| done | status `done`, or `idle` for less than 180000ms | Idle frame 0; `✓` only when status is `done` |
| sleep | `idle` for 180000ms or more; an agent already `idle` when the mod starts counts as asleep | Sleep frame 0 and `zZ` |

- **Walking**: while an agent works it picks a random target in its cell, walks there at 40px/s via `transition("left")` and `transition("top")` (linear, duration = distance / 40), rests 1–3s, and repeats. The sprite row follows the direction (row 2 right, row 6 left, clamped to the sheet's row count). When it stops working it stops where it currently is.
- **Frames**: only the Walk sheet changes frame (every 400ms). Everything else is frame 0 of Idle or Sleep.
- **Cells**: the room minus a 4px margin is split into rows×cols cells (cols 1..n tried, rows = ⌈n/cols⌉, edges rounded so cells never overlap, no lines drawn). The character box is the largest sprite frame now in the room with the bubble room (20px) above, the 104×16 tag under it and the mark's 11px overhang on the right. Grids are ranked by what every cell (the even share rounded down, which every rounded cell has at least) can hold, worked out with the same tag/bubble rules a cell uses: tag + bubble first, then tag without bubble, then sprite + mark alone, then grids where not even that fits; within a rank the grid whose cells hold the box most comfortably (min of width and height ratios), fewer cells on a tie. Each character's feet stay where its whole reach (bubble or mark above, tag below, mark to the right) is inside its cell, and it picks walk targets only there, so characters, tags, marks and bubbles never overlap, walking included. The one exception: a cell narrower than sprite + mark (11px) or shorter than mark (9px) + sprite, which happens only when no grid has cells that big, puts the character at its middle, where it can overlap a neighbour. An agent keeps its cell while it stays; newcomers take the lowest free cell. When the cell's place changes (agents come or go, the room resizes) the character jumps into it.
- **Depth**: characters with lower feet are drawn later (in front).
- **Bubble text** is `AgentInfo.title` without its leading status glyph or spinner (`✳ `, `[ ! ] `, `✋`, `⏳`). It is hidden when empty, equal to the terminal address or program name/key, path-like (`~/…`, `/…`, `C:\…`) or containing `@`. The bubble is centered over the head and clamped into the cell (2px inset). It is hidden when the cell is narrower than 40px or too short for bubble + sprite + shown tag (the tag wins the height); that is decided per cell, not per mood, so the feet don't jump when the bubble comes and goes. A bubble that would appear mid-walk waits until the character arrives (a new element has nothing to slide from and would show over the target). It is its own element in the room (not a child of the character) sliding with the same `transition` as the character, so it stays inside the cell on every point of a walk; as a child its offset and the character's slide drifted apart by a few pixels mid-walk.
- **Name tags** are as wide as fits next to the mark: the tag is centred on the feet and the mark sticks out 11px right of the sprite, so the width is min(104, cell width, 2 × cell width − sprite width − 22), cut with `…`. Hidden when that is under 40px or the cell is shorter than mark overhang (9px) + sprite + tag; hovering a character shows its hidden tag at full width (it may then cross into a neighbour's cell).
- **Sizes**: sprites at 1× when the Walk frame is 64px tall or less, else 0.5×, so a Walk frame is at most 64px tall on screen (Idle and Sleep frames of the same Pokémon can be bigger; the cell box uses the largest of the three). Tags, bubbles and marks don't scale.
- **Click**: left click on the sprite frame runs `pane.focus {pane}`; with no pane, `agent.focus {terminal: address}`.
- **Pokémon assignment**: FNV-1a hash of the pane id picks the start number in 1..151, skipping numbers already shown; picks are saved with `setShared("agent-office", {panes: {...}})` so they survive restarts. Agents without a pane are not saved. From the 152nd agent on, duplicates are allowed. The saved map is pruned to 300 entries, oldest first.
- **Claude failure check**: for agents that are not working, once when first seen, when their status changes, and then every 20000ms or more per agent, one agent at a time (30s cap per check). `hc get <address> --json` → `foreground.pid` → `~/.claude/sessions/<pid>.json` → `sessionId` → `find ~/.claude/projects -maxdepth 2 -name <sessionId>.jsonl` → `tail -n 40` → last `user`/`assistant` record that is not `isSidechain`. Anything that cannot be read counts as not failed. Transcript text is never drawn or sent anywhere. Codex is never checked.
- **Sprites**: SpriteCollab `AnimData.xml` and `Walk-Anim.png`, `Idle-Anim.png`, `Sleep-Anim.png` (following `CopyOf`; missing Idle falls back to Walk, missing Sleep to Idle). Sheets are drawn at 1× when the Walk frame height is 64px or less, at 0.5× above that (worked out from the Walk frame at draw time, not from the cached `meta.json`), cropped to one frame by an `overflow_hidden` box. A failed download draws the placeholder and is retried after 60000ms, even when every agent is resting.

## Built from

- **Files**: `layouts/agent-office.json`; `mods/agent-office/mod.json` (`{ "place": "none" }`), `main.js` (view, click, timers, bubble), `room.js` (background rectangles, pure), `logic.js` (pure rules, no `herdr` import, tested with `node --test tests/`), `sprites.js` (download, cache, measure), `claude.js` (failure check I/O). No Pokémon image is in the repository.
- **Mod**: one class extending `View` from `gpui-kit`, with `v_flex`/`h_flex` from `gpui-base`. It uses `div`, `image`, `svg`, `transition`, `overflow_hidden`, `on_size_change`, `on_hover`, `on_click`, `cursor_pointer`.
- **`herdr` functions**: `agents()`, `spaces()`, `layout()`, `theme()`, `settings()`, `window()`, `checking()`, `shared()`, `setShared()`, `run()`, `exec()`, `hc()`, `appHome()`, `home()`, `readTextFile()`. Commands: `pane.focus`, `agent.focus`. `setAgentOrder` is never called (it would overwrite the order the default `agents` mod sets).
- **Programs run**: `curl`, `sips`, `find`, `tail`, `hc`. Network: only `https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/sprite/<4-digit number>/`.
- **Cache**: `~/.config/herdr-app/data/agent-office/sprites/<4-digit number>/` (`AnimData.xml`, the sheets, `meta.json`). `meta.json` is written last; its presence marks a complete download. Paths come from `appHome()` and `home()`, never hard-coded.
- **Timers** (only two):
  1. Frame timer, `400ms`. Runs only while at least one character is working, `window()?.visible` is true and the Office block is really shown (`officeShown(layout())`: false when the sidebar is hidden or narrower than 160px, or the block is hidden). Advances the walk frame and picks new walk targets. Started and stopped by `syncFrameTimer` in `render` and in the data timer.
  2. Data timer, `5000ms`. Handles what Herdr will not redraw for: idle → sleep after 180000ms, scheduling the failure check, restarting a stopped frame timer, sprite retry. Calls `cx.notify()` only when something changed.
- **Numbers**: block height 220px; sleep after 180000ms; sprite scale 1× up to a 64px Walk frame height, else 0.5×; Pokédex 1..151; 300 saved picks; sprite retry 60000ms; failure check every 20000ms or more per agent, one at a time; `tail -n 40`.
- **No blinking**: `!`, `zZ` and the placeholder are static. `loop("opacity")` redraws the window about 30 times a second even when every agent rests, and cost about 8.5 points of Herdr CPU.

## Watch out

- **Zoom**: `on_size_change` reports window pixels that already include `settings().zoom`. Measured in Herdr 0.1.18: zoom 1.1, sidebar 268px, block 220px → `{width: 295, height: 242}`. `gpui-kit.d.ts` and AGENTS.md call these "logical pixels", but the code must divide by `settings().zoom`. Without it the floor is 10% too large and characters stand outside the room.
- **`checking()` guard**: `init()` really runs during `herdr-app check`, and `window()` is null then. While `checking()` is true do no download, `hc`, `exec`, file write or `setShared`, and read `window()?.visible`.
- **`mod.json` first**: Herdr attaches a mod folder it sees for the first time to a visible layout. Always write `mod.json` (`{ "place": "none" }`) into `~/.config/herdr-app/mods/agent-office/` before any other file; `rsync` alone writes `main.js` first. No symlinks (not tested whether the app follows them). Deploy: `mkdir -p ~/.config/herdr-app/mods/agent-office && cp mods/agent-office/mod.json ~/.config/herdr-app/mods/agent-office/mod.json && rsync -a --delete --exclude gpui-kit.d.ts --exclude jsconfig.json mods/agent-office/ ~/.config/herdr-app/mods/agent-office/ && herdr-app check ~/.config/herdr-app/mods/agent-office`, plus `cp layouts/agent-office.json ~/.config/herdr-app/layouts/`.
- **Hot reload and hidden folders**: `mods/<name>/` reloads live. Keep downloaded art out of the mod folder; use `data/agent-office/`, which the app can read with `image()` (a path relative to the app folder; tested with a Pikachu sheet at 1× and 2×). A `.cache` folder inside the mod was not tried.
- **CPU**: with an agent working, Herdr's CPU was about 8% on `main` and about 20% on `agent-office` (+12 points, frame timer 400ms, static marks, measured 2026-11-27; at 160ms and with `loop("opacity")` it was worse). Remeasured 2026-11-30 with the pixel-art background (about 112 rects rebuilt each render) and two agents working: about 9.7% on `main`, 21.3% on `agent-office` (+11.6 points; `top -l 31 -s 1`, 30 one-second samples each). The idle cost should be near zero but was not measured.
- **Crowding**: with many agents the cells get small: tags are cut, then bubbles and tags are hidden. Only when no grid gives every cell room for sprite + mark does a character stand in its cell's middle and overlap a neighbour (268px sidebar: never up to 14 agents with 32×40 sprites, from 9–11 agents with 56px-tall ones; 160px sidebar: from 10 and from 5). Tested in `tests/logic.test.js`, "what each real cell shows fits inside it".
- **Bubble width** is estimated from the character count (CJK and Hangul count as wide) because the mod cannot measure text; long titles get `…` early, short ones leave space on the right.
- **Mark position** is the sprite *frame's* corner. PMD frames have transparent margins, so on some Pokémon the mark floats a little away from the visible body.
- **Not verified**:
  - Codex terminal title: Codex was not logged in, so its working state and title were never observed. Only the hide rules for empty, program-name and path-like titles are tested.
  - Real Claude API error and refusal: the failure check was tested on test transcripts, and `✗` appeared on screen after a real Esc interrupt (within about 24 seconds). API error and refusal were not seen live.
  - Sprite download failure and the 60000ms retry notification: read in code, never triggered (all sprites were cached).
  - Whether `render` runs while the window is hidden: not checked.
  - A sprite sheet shown for the first time can appear empty for a moment (seen once, not reproduced).
  - Right-click Pokémon picker: phase 2, not built.
- **Do not**: edit Herdr's default mods, `AGENTS.md`, `*.d.ts`, or the user's `layouts/main.json` and `keys.json`. Do not put Pokémon PNG/GIF files in the repository (`.gitignore` has `*.png`, `*.gif`, `!preview.png`); `preview.png` may be committed only when it contains no Pokémon.
- **Assumes**: macOS, Herdr.app 0.1.18, `curl`, `sips`, `find`, `tail` and `hc` available; network access to raw.githubusercontent.com for the first sight of each Pokémon.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/agent-office` passes and `herdr-app status` shows `"errors": []`.
- `node --test tests/` passes (mood priority, title cleaning, failure detection for API error, refusal, interrupt, normal, missing file, AnimData parsing, assignment, floor clamping, cells: grid ranking, reach inside the cell, tag and bubble hiding, bubble box inside the cell).
- `herdr-app do layout.switch '{"name":"agent-office"}'` shows the Office block under Agents; `layout.switch main` returns to the original layout.
- A working Claude agent walks (frame and position change between two screenshots) under a bubble equal to its terminal title; a blocked agent shows `!`; an agent idle for 3 minutes sleeps with `zZ`; a Codex agent shows its icon and tag.
- With no working agent, hidden window or hidden sidebar, the frame timer is off (`store.json` key `frameTimer` is `{"on":false,…}`; `init` writes it once so a new view does not keep the previous view's value).
- Left click on a character focuses its pane (`herdr-app status` → `focused_pane` changes).
- `git ls-files | grep -Ei '\.(png|gif)$'` is empty, or only `preview.png` without Pokémon; `layouts/main.json` and `keys.json` are byte-identical to before; `grep -rnE '/Users/' mods layouts` finds nothing.
