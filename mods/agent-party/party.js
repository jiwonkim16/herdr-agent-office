// The Party block: every agent as a slot in the sidebar; Claude Code and Codex walk in a small room inside theirs.
import { div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, terminals, spaces, run, theme, settings, layout, window, shared, setShared, setAgentOrder, checking, openOverlay } from "herdr";
import {
  find,
  isOfficeAgent,
  shouldRunFrames,
  labelOf,
  cellFloor,
  clampToFloor,
  randomTarget,
  walkDuration,
  positionAt,
  facing,
  facingRow,
  isMoving,
  cropOffset,
  faceLayout,
  scaleFor,
  hpOf,
  waitedLabel,
  ACT_ANIM,
  ACT_FRAME_MS,
  repeatsAct,
  actFrame,
  actWait,
} from "./logic.js";
import { partyRows, isRail, arenaFor, arenaRoom, onPlatform, moodColor, markOf, PICKER_W, PICKER_H } from "./party-logic.js";
import { Tracker } from "./tracker.js";
import { slotRoomRects } from "./room.js";
import { loadArena, loadExtras } from "./sprites.js";

const HEADER_H = 30;
const SLOT_H = 88;
const SUB_H = 42;
const SUB_FACE = 34;
const ROOM = { x: 0, y: 0, w: 116, h: 78 };
const ROOM_WALL = 14;
// Main characters are drawn this much bigger than Office scale, so they stand clearly above the sub-agent faces.
const PARTY_ZOOM = 1.5;
const BODY_H = 44;
// Fixed size, so computed once; divs are rebuilt each render.
const ROOM_BG = slotRoomRects(ROOM.w, ROOM.h, ROOM_WALL);
// The type arena in the same room: background cropped to cover, platform at 0.7× (ellipse ~90px wide).
const ARENA = arenaRoom(ROOM.w, ROOM.h, 0.7);
const ARENA_RETRY_MS = 60000;
const SLEEP_DIM = "#00000059";
const FACE = 22;
const FRAME_MS = 400;
const DATA_MS = 5000;
const STOP_MS = 150;
const SELECTED = "#ffe08a";
const MOODS_KEY = "agent-party.moods";
const EMPTY = "파티가 비어 있어요";
const WORD = { working: "작업 중", blocked: "확인 필요", waiting: "입력 대기", failed: "실패", done: "완료", sleep: "휴면" };

const shown = () => window()?.visible === true && !find(layout(), "sidebar")?.hidden;

// The same toggle as the agents mod's rail ».
function toggleSidebar() {
  const narrow = () => isRail(find(layout(), "sidebar")?.size?.px ?? Infinity);
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 76 : 44 });
}

export const focusAgent = (a) => (a.pane ? run("pane.focus", { pane: a.pane }) : run("agent.focus", { terminal: a.address }));

// The program's icon (non-Pokémon agents), or a plain dot when it has none.
export function programIcon(t, a, size) {
  const icon = a.program?.icon;
  if (!icon) return div().size(size).flex_none().rounded_full().bg(t.dim);
  return a.program.tint ? svg(icon).size(size).flex_none().text_color(t.foreground) : image(icon).w(size).h(size).flex_none();
}

// The small icon before a name (same pick as the Office tag), or null when the program has none.
const ICON = 12;
function nameIcon(t, a) {
  const icon = a.program?.icon;
  if (!icon) return null;
  return a.program.tint ? svg(icon).size(ICON).flex_none().text_color(t.foreground) : image(icon).w(ICON).h(ICON).flex_none();
}

// A face cell: the sprite at the main slot's scale, body centered. Walks in place while `walking`, sleeps when asleep, else idle's first frame.
export function face(meta, size, scale, mood, tick = 0) {
  const sheet = mood === "working" ? meta.walk : mood === "sleep" ? meta.sleep : meta.idle;
  const col = mood === "working" ? tick % sheet.frames : 0;
  const row = facingRow(sheet.rows, mood, false, "right");
  const g = faceLayout(meta.idle, meta.face, sheet, row, col, size, scale);
  return div()
    .relative()
    .overflow_hidden()
    .size(size)
    .flex_none()
    .child(
      div()
        .absolute()
        .left(g.left)
        .top(g.top)
        .w(g.w)
        .h(g.h)
        .overflow_hidden()
        .child(image(sheet.path).absolute().left(g.imgLeft).top(g.imgTop).w(g.sheetW).h(g.sheetH)),
    );
}

// Main character size. With the body box known (meta.face, idle frame) one scale for every sheet makes the visible body BODY_H tall,
// limited only by the room (transparent margins may spill out; the room clips them). Feet = the body's bottom edge.
// Without it: biggest frame at Office scale × PARTY_ZOOM, shrunk to fit the room.
// Returns the scale, the size used for the walking range (w, h), and where the idle frame sits relative to the feet (dx, below).
function fit(meta) {
  const b = meta.face;
  if (b) {
    const scale = Math.min(BODY_H / b.h, (ROOM.h - 4) / b.h, (ROOM.w * 0.6) / b.w);
    return { scale, w: b.w * scale, h: b.h * scale, dx: (meta.idle.fw / 2 - (b.x + b.w / 2)) * scale, below: (meta.idle.fh - b.y - b.h) * scale };
  }
  const s = scaleFor(meta.walk.fh) * PARTY_ZOOM;
  const sheets = [meta.walk, meta.idle, meta.sleep];
  const w = Math.max(...sheets.map((x) => x.fw * s));
  const h = Math.max(...sheets.map((x) => x.fh * s));
  const k = Math.min(1, (ROOM.h - 4) / h, (ROOM.w * 0.6) / w);
  return { scale: s * k, w: w * k, h: h * k, dx: 0, below: 0 };
}

export default class Party {
  init(_props, cx) {
    this.size = undefined;
    this.chars = {};
    this.arenas = {};
    this.arenaNames = {};
    this.tracker = new Tracker();
    this.tick = 0;
    this.subWorking = false;
    this.frameTask = null;
    this.acts = {};
    this.extras = {};
    this.actTask = null;
    this.actWake = null;
    this.actWakeAt = null;
    this.orderKey = null;
    this.moodsKey = JSON.stringify(shared(MOODS_KEY) ?? {});
    if (!checking()) cx.timer.every(DATA_MS, (cx) => this.dataTick(cx));
  }

  resize(size, cx) {
    const zoom = Number(settings().zoom) || 1;
    const next = { width: size.width / zoom, height: size.height / zoom };
    if (next.width === this.size?.width && next.height === this.size?.height) return;
    this.size = next;
    cx.notify();
  }

  forget(address) {
    delete this.chars[address];
    delete this.acts[address];
    delete this.arenaNames[address];
  }

  // Arena name per agent, worked out once per Pokédex number.
  arenaName(a, dex) {
    const m = this.arenaNames[a.address];
    if (m?.dex === dex) return m.name;
    return (this.arenaNames[a.address] = { dex, name: arenaFor(dex, a.pane || a.address) }).name;
  }

  // Cached art paths, or null while loading / after a failure (the tile room shows). A failure is retried on a render
  // 60000ms later, not by the data timer, so an arena nobody shows any more never triggers redraws.
  arenaOf(name, now, cx) {
    const s = this.arenas[name];
    if (s?.bg) return s;
    if (checking() || s === "loading" || (s?.error && now - s.at < ARENA_RETRY_MS)) return null;
    this.arenas[name] = "loading";
    cx.spawn(async (cx) => {
      try {
        this.arenas[name] = await loadArena(name);
      } catch (e) {
        const error = String(e?.message ?? e);
        if (!s?.error) console.log(`agent-party: arena ${name} failed: ${error}`);
        this.arenas[name] = { error, at: Date.now() };
      }
      cx.notify();
    });
    return null;
  }

  rail() {
    return this.size ? isRail(this.size.width) : false;
  }

  // Act sheets for a Pokémon, or null while loading or after a failure (then no act; not retried, it is decoration).
  extrasOf(id, cx) {
    const s = this.extras[id];
    if (s === undefined && !checking()) {
      this.extras[id] = "loading";
      cx.spawn(async () => {
        try {
          this.extras[id] = await loadExtras(id);
        } catch (e) {
          console.log(`agent-party: acts for ${id} failed: ${String(e?.message ?? e)}`);
          this.extras[id] = null;
        }
      });
    }
    return s && s !== "loading" ? s : null;
  }

  // While an act plays: a 100 ms timer. Between plays: one wake-up at the next start. Off when hidden or in the rail.
  // Never notifies, so render may call it.
  syncActTimer(cx) {
    const now = Date.now();
    const waits = shown() && !this.rail() ? Object.values(this.acts).map((act) => actWait(act.start, now)) : [];
    const playing = waits.includes(0);
    if (playing && !this.actTask)
      this.actTask = cx.timer.every(ACT_FRAME_MS, (cx) => {
        cx.notify();
        this.syncActTimer(cx);
      });
    else if (!playing && this.actTask) {
      this.actTask.cancel();
      this.actTask = null;
    }
    const wakeAt = !playing && waits.length ? now + Math.min(...waits) : null;
    if (wakeAt !== null && this.actWakeAt !== null && Math.abs(wakeAt - this.actWakeAt) < 50) return;
    this.actWake?.cancel();
    this.actWakeAt = wakeAt;
    this.actWake =
      wakeAt === null
        ? null
        : cx.timer.after(wakeAt - now, (cx) => {
            this.actWake = null;
            this.actWakeAt = null;
            cx.notify();
            this.syncActTimer(cx);
          });
  }


  // Only characters drawn walking need frames; never notifies, so render may call it.
  syncFrameTimer(cx) {
    const moods = Object.keys(this.chars).map((k) => this.tracker.moods[k]);
    const on = shouldRunFrames(this.subWorking ? [...moods, "working"] : moods, shown() && !this.rail());
    if (on === Boolean(this.frameTask)) return on;
    if (on) this.frameTask = cx.timer.every(FRAME_MS, (cx) => this.frame(cx));
    else {
      this.frameTask.cancel();
      this.frameTask = null;
    }
    return on;
  }

  frame(cx) {
    if (!this.syncFrameTimer(cx)) return;
    this.tick++;
    const now = Date.now();
    for (const [address, ch] of Object.entries(this.chars)) {
      if (this.tracker.moods[address] !== "working" || now < ch.restUntil) continue;
      const to = randomTarget(ch.to, ch.floor, Math.random);
      const dur = walkDuration(ch.to, to);
      Object.assign(ch, { from: ch.to, to, start: now, dur, dir: facing(ch.to.x, to.x, ch.dir), restUntil: now + dur + 1000 + Math.random() * 2000, walking: true });
    }
    cx.notify();
  }

  // Time passing (idle → sleep), sprite retries, timer restart and one failure check; runs in the rail too.
  dataTick(cx) {
    if (!shown()) return;
    const now = Date.now();
    const list = agents();
    for (const k of this.tracker.track(list, now)) this.forget(k);
    const moodChanged = list.some((a) => this.tracker.moods[a.address] !== undefined && this.tracker.moods[a.address] !== this.tracker.moodNow(a, now));
    const retry = this.tracker.retryDue(now);
    // The HP bar and "N분째" change with time alone, so redraw when either does.
    const hpKey = list
      .map((a) => {
        const mood = this.tracker.moodNow(a, now);
        const e = this.tracker.elapsed(a.address, now);
        return `${hpOf(mood, e)}${waitedLabel(mood, e) ?? ""}`;
      })
      .join();
    const hpChanged = hpKey !== this.hpKey;
    this.hpKey = hpKey;
    this.syncFrameTimer(cx);
    this.tracker.startFailCheck(list, now, cx);
    if (moodChanged || retry || hpChanged) cx.notify();
  }

  render(cx) {
    const t0 = theme();
    const t = { ...t0, chip: /^#[0-9a-f]{8}$/i.test(t0.chrome) ? t0.chrome.slice(0, 7) : t0.chrome };
    const now = Date.now();
    const list = agents();
    for (const k of this.tracker.track(list, now)) this.forget(k);
    const byAddr = new Map(list.map((a) => [a.address, a]));
    const rows = partyRows(list, terminals());

    const order = rows.map((r) => r.address);
    const orderKey = order.join("\n");
    if (!checking() && orderKey !== this.orderKey) {
      this.orderKey = orderKey;
      setAgentOrder(order);
    }

    const moods = {};
    const mainSlots = new Set(rows.filter((r) => r.depth !== 1 && r.pokemon).map((r) => r.address));
    for (const a of list) {
      const mood = this.tracker.moodNow(a, now);
      // Acts only for drawn party main slots; a new mood that awaits a person starts over, any other mood stops it.
      if (!mainSlots.has(a.address) || !repeatsAct(mood)) delete this.acts[a.address];
      else if (this.acts[a.address]?.mood !== mood) this.acts[a.address] = { mood, start: now };
      moods[a.address] = this.tracker.moods[a.address] = mood;
    }
    const moodsKey = JSON.stringify(moods);
    if (!checking() && moodsKey !== this.moodsKey) {
      this.moodsKey = moodsKey;
      setShared(MOODS_KEY, moods);
    }

    const ids = this.tracker.assign(list.filter(isOfficeAgent));
    const metaOf = (a) => {
      if (!(a.address in ids)) return null;
      return this.tracker.metaOf(a.address, ids[a.address], now, cx);
    };
    const tabs = new Map(spaces().flatMap((s) => s.tabs).map((tab) => [tab.id, tab]));
    const rail = this.rail();
    const walkers = new Set();
    this.subWorking = false;

    const items = rows.map((r) => {
      const a = byAddr.get(r.address);
      const mood = moods[a.address];
      const meta = r.pokemon ? metaOf(a) : null;
      if (rail) return this.railRow(t, a, mood, meta);
      if (r.depth === 1) {
        if (meta && mood === "working") this.subWorking = true;
        return this.subRow(t, a, mood, meta, tabs.get(a.tab), r.pokemon);
      }
      if (meta) walkers.add(a.address);
      const arena = r.pokemon ? this.arenaOf(this.arenaName(a, ids[a.address]), now, cx) : null;
      return this.slot(t, a, mood, meta, arena, tabs.get(a.tab), now, r.pokemon, cx);
    });
    for (const k of Object.keys(this.chars)) if (!walkers.has(k)) delete this.chars[k];

    const root = v_flex()
      .id("party-root")
      .size_full()
      .min_h(0)
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .on_size_change((size, cx) => this.resize(size, cx))
      .when(!rail, (el) =>
        el.child(h_flex().px(16).h(HEADER_H).flex_none().items_center().child(div().text_size(11.5).font_medium().text_color(t.muted).child(`PARTY ${rows.length}`))),
      )
      .when(!rows.length && !rail, (el) =>
        el.child(h_flex().px(12).pt(4).child(div().px(8).py(4).rounded(6).bg(t.chip).text_size(12).text_color(t.dim).child(EMPTY))),
      )
      .child(
        v_flex()
          .id("party-list")
          .flex_1()
          .min_h(0)
          .px(rail ? 0 : 8)
          .pb(6)
          .gap(rail ? 2 : 6)
          .overflow_y_scrollbar()
          .children(items),
      )
      .when(rail, (el) =>
        el.child(
          h_flex()
            .h(28)
            .flex_none()
            .items_center()
            .justify_center()
            .child(div().id("party-expand").text_size(13).text_color(t.dim).hover((s) => s.text_color(t.foreground)).on_click(toggleSidebar).child("»")),
        ),
      );
    this.syncFrameTimer(cx);
    this.syncActTimer(cx);
    return root;
  }

  // A double-bordered box; the focused one is bright gold with ▶. Right-click opens the Pokémon picker when `pickable` and the agent has a pane.
  box(t, a, h, kids, pickable) {
    const edge = a.focused ? SELECTED : t.ansi8;
    return div()
      .id(`party-${a.address}`)
      .h(h)
      .flex_none()
      .p(2)
      .rounded(5)
      .border(1)
      .border_color(edge)
      .bg(t.chip)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .when(Boolean(a.title), (el) => el.tooltip(a.title))
      .on_click(() => focusAgent(a))
      .when(Boolean(pickable && a.pane), (el) =>
        el.on_mouse_down("right", () =>
          openOverlay({ mod: "agent-party", kind: "popup", width: PICKER_W, height: PICKER_H, props: { role: "picker", pane: a.pane, address: a.address } }),
        ),
      )
      .child(
        h_flex()
          .size_full()
          .pr(6)
          .gap(6)
          .rounded(3)
          .border(1)
          .border_color(edge)
          .items_center()
          .child(div().w(8).flex_none().text_size(10).text_color(SELECTED).child(a.focused ? "▶" : ""))
          .children(kids),
      );
  }

  slot(t, a, mood, meta, arena, tab, now, pickable, cx) {
    const color = moodColor(t, mood);
    const mark = markOf(t, mood);
    const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
    const label = labelOf(a, tab);
    const room = div()
      .relative()
      .w(ROOM.w)
      .h(ROOM.h)
      .flex_none()
      .rounded(3)
      .overflow_hidden();
    if (arena) {
      const { bg, plat } = ARENA;
      room
        .child(image(arena.bg).absolute().left(bg.left).top(bg.top).w(bg.w).h(bg.h))
        .child(
          div()
            .absolute()
            .left(plat.left)
            .top(plat.top)
            .w(plat.w)
            .h(plat.h)
            .overflow_hidden()
            .child(image(arena.b).absolute().left(plat.img.left).top(plat.img.top).w(plat.img.w).h(plat.img.h)),
        )
        .when(mood === "sleep", (el) => el.child(div().absolute().left(0).top(0).w(ROOM.w).h(ROOM.h).bg(SLEEP_DIM)));
    } else room.children(ROOM_BG.map((b) => div().absolute().left(b.x).top(b.y).w(b.w).h(b.h).bg(b.c)));
    if (meta) room.child(this.walker(a, mood, meta, arena, now, cx));
    else room.flex().items_center().justify_center().child(programIcon(t, a, 26));
    if (mark)
      room.child(
        h_flex().absolute().top(1).right(1).px(2).h(12).items_center().rounded(2).bg(t.chip).text_size(9.5).font_bold().text_color(mark[1]).child(mark[0]),
      );
    const elapsed = this.tracker.elapsed(a.address, now);
    const hp = hpOf(mood, elapsed);
    const bar = h_flex()
      .gap(2)
      .flex_none()
      .children(Array.from({ length: 6 }, (_, i) => div().w(7).h(5).rounded(1).bg(i < hp ? color : t.chrome)));
    const info = v_flex()
      .flex_1()
      .min_w(0)
      .gap(1)
      .child(h_flex().min_w(0).gap(3).items_center().children([nameIcon(t, a), div().min_w(0).truncate().text_size(12).text_color(t.foreground).child(label)].filter(Boolean)))
      .child(div().truncate().text_size(10.5).text_color(t.dim).child([a.space_name !== label && a.space_name, machine, waitedLabel(mood, elapsed)].filter(Boolean).join(" · ")))
      .child(h_flex().gap(6).items_center().child(div().text_size(10.5).text_color(color).child(WORD[mood] ?? mood)).child(bar));
    return this.box(t, a, SLOT_H, [room, info], pickable);
  }

  subRow(t, a, mood, meta, tab, pickable) {
    return h_flex()
      .flex_none()
      .pl(16)
      .child(
        div()
          .flex_1()
          .min_w(0)
          .child(
            this.box(t, a, SUB_H, [
              meta ? face(meta, SUB_FACE, Infinity, mood, this.tick) : programIcon(t, a, 14),
              h_flex()
                .flex_1()
                .min_w(0)
                .gap(3)
                .items_center()
                .children([nameIcon(t, a), div().min_w(0).truncate().text_size(11.5).text_color(t.foreground).child(labelOf(a, tab))].filter(Boolean)),
              div().size(7).flex_none().rounded_full().bg(moodColor(t, mood)),
            ], pickable),
          ),
      );
  }

  railRow(t, a, mood, meta) {
    return h_flex()
      .id(`party-${a.address}`)
      .h(28)
      .mx(6)
      .flex_none()
      .gap(4)
      .justify_center()
      .items_center()
      .rounded(6)
      .when(a.focused, (el) => el.bg(t.selected))
      .hover((s) => s.bg(t.hover))
      .when(Boolean(a.title), (el) => el.tooltip(a.title))
      .on_click(() => focusAgent(a))
      .child(meta ? face(meta, FACE, Infinity, "waiting") : programIcon(t, a, 16))
      .child(div().size(7).flex_none().rounded_full().bg(moodColor(t, mood)));
  }

  // The walking character inside its slot's room (Office's walk, one cell = the room).
  // On an arena the feet stay on the platform as far as the room allows.
  walker(a, mood, meta, arena, now, cx) {
    const { scale, w: bw, h: bh, dx, below } = fit(meta);
    const floor = arena
      ? onPlatform(cellFloor(ROOM, { l: bw / 2, r: bw / 2, u: bh, d: 0 }), ARENA.band)
      : cellFloor(ROOM, { l: bw / 2, r: bw / 2, u: Math.max(bh, ROOM_WALL + 4), d: 0 });
    const mid = { x: (floor.x0 + floor.x1) / 2, y: (floor.y0 + floor.y1) / 2 };
    const ch = (this.chars[a.address] ??= { from: mid, to: mid, start: now, dur: 1, dir: "right", restUntil: now, walking: false });
    ch.floor = floor;
    if (mood !== "working" && ch.walking) {
      const p = positionAt(ch, now);
      Object.assign(ch, { from: p, to: p, start: now, dur: STOP_MS, walking: false });
    }
    ch.to = clampToFloor(ch.to, floor);
    // A one-shot act (hop, hurt, charge) replaces the still frame while it plays; asking for the sheets here also prefetches them.
    const act = this.acts[a.address];
    const extra = this.extrasOf(meta.id, cx)?.[ACT_ANIM[mood]];
    const actCol = act?.mood === mood && extra ? actFrame(act.start, extra.frames, now) : null;
    const sheet = actCol != null ? extra : mood === "sleep" ? meta.sleep : mood === "working" ? meta.walk : meta.idle;
    const [w, h] = [sheet.fw * scale, sheet.fh * scale];
    const col = actCol ?? (mood === "working" ? this.tick % sheet.frames : 0);
    const off = cropOffset(sheet.fw, sheet.fh, col, facingRow(sheet.rows, mood, isMoving(mood, ch, now), ch.dir), scale);
    return div()
      .id(`walk-${a.address}`)
      .absolute()
      .left(Math.round(ch.to.x + dx - w / 2))
      // Sheets share the idle frame's bottom; an act sheet (often taller, e.g. Hop 80px for a 40px idle) shares its centre, as SpriteCollab draws them.
      .top(Math.round(actCol != null ? ch.to.y + below - ((meta.idle.fh + sheet.fh) * scale) / 2 : ch.to.y + below - h))
      .transition("left", { duration: ch.dur, easing: "linear" })
      .transition("top", { duration: ch.dur, easing: "linear" })
      .w(w)
      .h(h)
      .overflow_hidden()
      .child(image(sheet.path).absolute().left(off.left).top(off.top).w(sheet.w * scale).h(sheet.h * scale));
  }
}
