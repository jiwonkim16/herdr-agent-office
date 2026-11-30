// The Office block: Claude Code and Codex agents as Pokémon standing in a small room.
import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, spaces, run, theme, shared, setShared, settings, layout, checking, window } from "herdr";
import {
  officeShown,
  isOfficeAgent,
  nextIdleSince,
  moodOf,
  shouldRunFrames,
  labelOf,
  bubbleText,
  assignPokemon,
  prunePicks,
  bubbleBox,
  planCells,
  assignCells,
  labelFor,
  bubbleFits,
  reach,
  cellFloor,
  clampToFloor,
  randomTarget,
  walkDuration,
  positionAt,
  facing,
  nextFailCheck,
  keepFailure,
  sheetRow,
  cropOffset,
  scaleFor,
  TAG_W,
  TAG_H,
  BUBBLE_H,
  MARK,
} from "./logic.js";
import { loadSprite } from "./sprites.js";
import { checkClaudeFailed } from "./claude.js";
import { roomRects } from "./room.js";

const HEADER_H = 30;
const PAD = 4;
const PLACEHOLDER = 28;
const SPRITE_RETRY_MS = 60000;
const FRAME_MS = 400; // 160 cost ~10%p CPU over main (2026-11-27); 400 still costs ~12%p while working (user accepted)
const DATA_MS = 5000;
const STOP_MS = 150;
const FAIL_CHECK_TIMEOUT_MS = 30000;
const EMPTY = "실행 중인 Claude Code·Codex가 없습니다";

const ready = (s) => (s?.version === 1 ? s : null);
const visibleNow = () => window()?.visible === true && officeShown(layout());

// From the Walk frame, not meta.scale: sprites cached before the size was halved still carry the old scale.
const scaleOf = (meta) => scaleFor(meta.walk.fh);

// The largest frame this sprite can show, so the feet don't jump when the mood swaps sheets.
function biggest(meta) {
  if (!meta) return { w: PLACEHOLDER, h: PLACEHOLDER };
  const sheets = [meta.walk, meta.idle, meta.sleep];
  return { w: Math.max(...sheets.map((s) => s.fw * scaleOf(meta))), h: Math.max(...sheets.map((s) => s.fh * scaleOf(meta))) };
}

export default class AgentOffice extends View {
  init(_props, cx) {
    this.size = undefined;
    this.chars = {};
    this.sprites = {};
    this.idle = {};
    this.moods = {};
    // Hovering a character whose cell has no room for its name tag shows the tag.
    this.hovered = new Set();
    this.cells = {}; // address → cell index, kept while the agent stays
    this.sizeRaw = localStorage.getItem("sizeRaw");
    this.tick = 0;
    this.frameTask = null;
    if (!checking()) localStorage.setItem("frameTimer", JSON.stringify({ on: false, at: Date.now() }));
    this.paths = new Map();
    this.failed = new Set();
    this.lastFailCheck = new Map();
    this.failCheckBusy = false;
    this.failCheckStarted = 0;
    if (!checking()) cx.timer.every(DATA_MS, (cx) => this.dataTick(cx));
  }

  resize(size, cx) {
    const zoom = Number(settings().zoom) || 1;
    const raw = JSON.stringify({ width: size.width, height: size.height, zoom });
    if (!checking() && raw !== this.sizeRaw) {
      this.sizeRaw = raw;
      localStorage.setItem("sizeRaw", raw);
    }
    const next = { width: size.width / zoom, height: size.height / zoom };
    if (next.width === this.size?.width && next.height === this.size?.height) return;
    this.size = next;
    cx.notify();
  }

  // Per-agent bookkeeping; everything keyed by address goes when the agent leaves agents().
  track(list, now) {
    const live = new Set(list.map((a) => a.address));
    let gone = false;
    for (const k of Object.keys(this.idle)) {
      if (live.has(k)) continue;
      delete this.idle[k];
      delete this.chars[k];
      delete this.moods[k];
      this.failed.delete(k);
      this.lastFailCheck.delete(k);
      this.hovered.delete(k);
      gone = true;
    }
    // paths is keyed by sessionId, which only claude.js sees: drop the whole cache (it is refilled by find).
    if (gone) this.paths.clear();
    for (const a of list) {
      const prev = this.idle[a.address];
      this.idle[a.address] = { status: a.status, since: nextIdleSince(prev?.status, a.status, prev?.since, now) };
      if (a.status !== "working") continue;
      this.failed.delete(a.address);
      // Working agents are never checked, so note the status here: going idle again then counts as a change.
      const last = this.lastFailCheck.get(a.address);
      if (last) last.status = "working";
    }
  }

  moodNow(a, now) {
    return moodOf({ status: a.status, failed: this.failed.has(a.address), idleSince: this.idle[a.address]?.since, now });
  }

  // The one place timer ① starts or stops. Never notifies, so render may call it.
  syncFrameTimer(cx) {
    const on = shouldRunFrames(Object.values(this.moods), visibleNow());
    if (on === Boolean(this.frameTask)) return on;
    if (on) this.frameTask = cx.timer.every(FRAME_MS, (cx) => this.frame(cx));
    else {
      this.frameTask.cancel();
      this.frameTask = null;
    }
    if (!checking()) localStorage.setItem("frameTimer", JSON.stringify({ on, at: Date.now() }));
    return on;
  }

  // Timer ①: next walk frame, and a new target for a working character that has arrived and rested.
  frame(cx) {
    if (!this.syncFrameTimer(cx)) return;
    this.tick++;
    const now = Date.now();
    for (const [address, ch] of Object.entries(this.chars)) {
      if (this.moods[address] !== "working" || now < ch.restUntil) continue;
      const to = randomTarget(ch.to, ch.floor, Math.random);
      const dur = walkDuration(ch.to, to);
      Object.assign(ch, {
        from: ch.to,
        to,
        start: now,
        dur,
        dir: facing(ch.to.x, to.x, ch.dir),
        restUntil: now + dur + 1000 + Math.random() * 2000,
        walking: true,
      });
    }
    cx.notify();
  }

  // Timer ②: what Herdr won't redraw for (time passing), timer ① restart, and one failure check.
  dataTick(cx) {
    if (!visibleNow()) return;
    const now = Date.now();
    const list = agents().filter(isOfficeAgent);
    this.track(list, now);
    // Compared with the last render's mood before the next render overwrites it (e.g. idle → sleep after 180 s).
    const moodChanged = list.some((a) => this.moods[a.address] !== undefined && this.moods[a.address] !== this.moodNow(a, now));
    const retry = Object.values(this.sprites).some((s) => s?.error && now - s.at >= SPRITE_RETRY_MS);
    this.syncFrameTimer(cx);
    this.startFailCheck(list, now, cx);
    if (moodChanged || retry) cx.notify();
  }

  startFailCheck(list, now, cx) {
    if (this.failCheckBusy && now - this.failCheckStarted < FAIL_CHECK_TIMEOUT_MS) return;
    const a = nextFailCheck(list, this.lastFailCheck, this.moods, this.failed, now);
    if (!a) return;
    const { address, status } = a;
    this.failCheckBusy = true;
    this.failCheckStarted = now;
    // Recorded up front too, so an agent whose check hangs doesn't stay first in line.
    this.lastFailCheck.set(address, { at: now, status });
    cx.spawn(async (cx) => {
      const failed = await checkClaudeFailed(address, this.paths);
      // A check that outlived the cap must not free the newer one.
      if (this.failCheckStarted === now) this.failCheckBusy = false;
      const last = this.lastFailCheck.get(address);
      if (!last) return; // the agent left meanwhile
      last.at = Date.now();
      if (!keepFailure(failed, last.status, agents().find((x) => x.address === address)?.status)) return;
      this.failed.add(address);
      cx.notify();
    });
  }

  ensureSprite(id, now, cx) {
    const s = this.sprites[id];
    if (checking() || s === "loading" || ready(s) || (s?.error && now - s.at < SPRITE_RETRY_MS)) return;
    this.sprites[id] = "loading";
    cx.spawn(async (cx) => {
      try {
        this.sprites[id] = await loadSprite(id);
      } catch (e) {
        const error = String(e?.message ?? e);
        if (!s?.error) console.log(`agent-office: sprite ${id} failed: ${error}`);
        this.sprites[id] = { error, at: Date.now() };
      }
      cx.notify();
    });
  }

  render(cx) {
    // Chips stay opaque on the room even when the layout's chrome is translucent.
    const t0 = theme();
    const t = { ...t0, chip: /^#[0-9a-f]{8}$/i.test(t0.chrome) ? t0.chrome.slice(0, 7) : t0.chrome };
    const list = agents().filter(isOfficeAgent);
    this.track(list, Date.now());
    const root = v_flex()
      .id("office-root")
      .size_full()
      .min_h(0)
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .on_size_change((size, cx) => this.resize(size, cx))
      .child(h_flex().px(16).h(HEADER_H).flex_none().items_center().child(div().text_size(11.5).font_medium().text_color(t.dim).child("Office")));
    const el = officeShown(layout()) ? root.child(this.room(t, list, cx)) : root;
    this.syncFrameTimer(cx);
    return el;
  }

  room(t, list, cx) {
    const now = Date.now();
    const room = div()
      .id("office-room")
      .relative()
      .flex_1()
      .min_h(0)
      .overflow_hidden()
      .bg(t.surface);
    // No size before the first layout (and never during herdr-app check): no room to draw yet.
    const roomW = this.size?.width;
    const roomH = this.size && this.size.height - HEADER_H - 1;
    if (this.size) room.children(this.background(roomW, roomH));
    const saved = shared("agent-office")?.panes ?? {};
    const { ids, fresh } = assignPokemon(list, saved);
    if (!checking() && Object.keys(fresh).length) setShared("agent-office", { panes: prunePicks({ ...saved, ...fresh }) });
    // A failed sprite nobody shows any more would make timer ② redraw every 5 s for its retry.
    const used = new Set(Object.values(ids).map(String));
    for (const id of Object.keys(this.sprites)) if (this.sprites[id]?.error && !used.has(id)) delete this.sprites[id];

    if (!list.length) {
      return room.child(
        div()
          .absolute()
          .top(0)
          .left(0)
          .size_full()
          .flex()
          .items_center()
          .justify_center()
          .px(12)
          .text_size(12)
          .text_color(t.dim)
          // A chip so the text stays readable on the patterned floor.
          .child(div().px(8).py(4).rounded(6).bg(t.chip).child(EMPTY)),
      );
    }

    if (!this.size) return room;

    const metas = list.map((a) => {
      this.ensureSprite(ids[a.address], now, cx);
      return ready(this.sprites[ids[a.address]]);
    });
    // One cell per character, each holding its bubble, sprite, mark and tag.
    const area = { x: PAD, y: PAD, w: roomW - 2 * PAD, h: roomH - 2 * PAD };
    const bigs = metas.map(biggest);
    const cells = planCells(list.length, area, { w: Math.max(...bigs.map((b) => b.w)), h: Math.max(...bigs.map((b) => b.h)) });
    this.cells = assignCells(list.map((a) => a.address), this.cells, cells.length);

    const items = list.map((a, i) => {
      const meta = metas[i];
      const scale = meta ? scaleOf(meta) : 1;
      const mood = this.moodNow(a, now);
      this.moods[a.address] = mood;
      const sheet = meta && (mood === "sleep" ? meta.sleep : mood === "working" ? meta.walk : meta.idle);
      const w = sheet ? sheet.fw * scale : PLACEHOLDER;
      const h = sheet ? sheet.fh * scale : PLACEHOLDER;
      const big = bigs[i];
      const cell = cells[this.cells[a.address]];
      const labelW = labelFor(cell, big);
      // Decided by the cell, not the mood, so the feet don't jump when a bubble comes and goes.
      const bubble = bubbleFits(cell, big.h, labelW);
      const floor = cellFloor(cell, reach(big, labelW, bubble));
      const cellKey = `${cell.x},${cell.y},${cell.w},${cell.h}`;
      const mid = { x: (floor.x0 + floor.x1) / 2, y: (floor.y0 + floor.y1) / 2 };
      // talking: a new character isn't mid-walk, so a working one shows its bubble at once.
      const ch = (this.chars[a.address] ??= { from: mid, to: mid, start: now, dur: 1, dir: "right", restUntil: now, walking: false, cellKey, talking: true });
      // Its cell moved (agents came or went, or the room resized): jump into it rather than walk across others.
      if (ch.cellKey !== cellKey) {
        const p = clampToFloor(positionAt(ch, now), floor);
        Object.assign(ch, { from: p, to: p, start: now, dur: 1, restUntil: now, walking: false, cellKey });
      }
      ch.floor = floor;
      // Stopped working: stop where it is now, or it would slide to its target in the standing pose.
      if (mood !== "working" && ch.walking) {
        const p = positionAt(ch, now);
        Object.assign(ch, { from: p, to: p, start: now, dur: STOP_MS, walking: false });
      }
      ch.to = clampToFloor(ch.to, floor);
      const said = mood === "working" && bubble ? bubbleText(a) : null;
      // A bubble new mid-walk has nothing to slide from and would appear over the target: it waits for the arrival
      // (the 400ms frame timer redraws then).
      const text = said && (ch.talking || now >= ch.start + ch.dur) ? said : null;
      ch.talking = Boolean(text);
      const box = text && bubbleBox(text, ch.to.x, cell);
      return { a, meta, scale, sheet, mood, w, h, ch, text, box, labelW };
    });

    const tabs = new Map(spaces().flatMap((s) => s.tabs).map((tab) => [tab.id, tab]));
    // Lower feet are nearer: draw them last.
    const drawn = [...items].sort((p, q) => p.ch.to.y - q.ch.to.y);
    return room
      .children(drawn.map((it) => this.character(t, it, tabs.get(it.a.tab))))
      .children(items.filter((it) => it.text).map((it) => this.bubble(t, it)));
  }

  // Above the head, inside its cell: bubbleBox clamped the box there, the floor left room above.
  // Its own element sliding between two boxes in the cell, so every point of a walk stays in the cell too
  // (as a child of the character, its offset and the character's slide drifted apart mid-walk).
  bubble(t, { a, h, ch, text, box }) {
    return h_flex()
      .id(`bubble-${a.address}`)
      .absolute()
      .left(box.x)
      .top(Math.round(ch.to.y - h) - BUBBLE_H - 2)
      .transition("left", { duration: ch.dur, easing: "linear" })
      .transition("top", { duration: ch.dur, easing: "linear" })
      .w(box.w) // ≤ cell width - 4 (bubbleBox caps it)
      .h(BUBBLE_H)
      .px(6)
      .items_center()
      .rounded(6)
      .bg(t.raised)
      .border(1)
      .border_color(t.border)
      .text_size(11)
      .text_color(t.foreground)
      .child(div().min_w(0).truncate().child(text));
  }

  // Static background, recomputed only when the room's size changes; divs are rebuilt each render.
  background(w, h) {
    const key = `${Math.round(w)}x${Math.round(h)}`;
    if (this.bgKey !== key) {
      this.bgKey = key;
      this.bgRects = roomRects(w, h);
    }
    return this.bgRects.map((r) => {
      const el = div().absolute().left(r.x).top(r.y).w(r.w).h(r.h).bg(r.c);
      return r.r ? el.rounded(r.r) : el;
    });
  }

  character(t, { a, scale, sheet, mood, w, h, ch, labelW }, tab) {
    // A tag with no room in the cell shows at full width while hovered.
    const tagW = labelW || (this.hovered.has(a.address) ? TAG_W : 0);
    const bw = Math.max(w, tagW);
    const left = Math.round(ch.to.x - bw / 2);
    const mark =
      mood === "blocked" ? ["!", t.blocked]
      : mood === "failed" ? ["✗", t.blocked]
      : mood === "done" && a.status === "done" ? ["✓", t.done]
      : mood === "sleep" ? ["zZ", t.muted]
      : null;

    let body;
    if (sheet) {
      const col = mood === "working" ? this.tick % sheet.frames : 0;
      const off = cropOffset(sheet.fw, sheet.fh, col, sheetRow(sheet.rows, mood === "sleep" ? "sleep" : ch.dir), scale);
      body = div()
        .relative()
        .overflow_hidden()
        .w(w)
        .h(h)
        .child(image(sheet.path).absolute().left(off.left).top(off.top).w(sheet.w * scale).h(sheet.h * scale));
    } else {
      // No pulse: loop() redraws the window ~30 times a second even while everyone rests (design §6).
      body = div().size(PLACEHOLDER).rounded_full().bg(t.dim);
    }

    const icon = a.program?.icon;
    const label = h_flex()
      .max_w(tagW)
      .h(TAG_H)
      .px(4)
      .gap(3)
      .items_center()
      .rounded(4)
      .bg(t.chip)
      .text_size(10.5)
      .text_color(t.muted)
      .when(Boolean(icon), (el) =>
        el.child(a.program.tint ? svg(icon).size(11).flex_none().text_color(t.foreground) : image(icon).w(11).h(11).flex_none()),
      )
      .child(div().min_w(0).truncate().child(labelOf(a, tab)));

    return v_flex()
      .id(`ch-${a.address}`)
      .absolute()
      .left(left)
      .top(Math.round(ch.to.y - h))
      .transition("left", { duration: ch.dur, easing: "linear" })
      .transition("top", { duration: ch.dur, easing: "linear" })
      .w(bw)
      .items_center()
      .child(
        // Hover and click on the sprite's frame only, not the wider box with the label.
        div()
          .id(`hit-${a.address}`)
          .relative()
          .w(w)
          .h(h)
          .flex_none()
          .cursor_pointer()
          .on_hover((on, cx) => {
            if (on) this.hovered.add(a.address);
            else this.hovered.delete(a.address);
            cx.notify();
          })
          .on_click((_, cx) => {
            cx.stop_propagation();
            if (a.pane) run("pane.focus", { pane: a.pane });
            else run("agent.focus", { terminal: a.address });
          })
          .child(body)
          .when(Boolean(mark), (el) =>
            el.child(
              // Just outside the top-right corner, so even a 0.5x sprite keeps its face; reach() counts its size.
              h_flex()
                .absolute()
                .top(MARK.overlap - MARK.h)
                .left(w - MARK.overlap)
                .w(MARK.w)
                .h(MARK.h)
                .justify_center()
                .items_center()
                .rounded(2)
                .bg(t.chip) // readable on the patterned floor
                .text_size(9.5)
                .font_bold()
                .text_color(mark[1])
                .child(mark[0]),
            ),
          ),
      )
      .when(tagW > 0, (el) => el.child(label));
  }
}
