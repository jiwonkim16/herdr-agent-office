// The Office block: Claude Code and Codex agents as Pokémon standing in a small room.
import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, spaces, run, theme, shared, setShared, settings, layout, checking } from "herdr";
import {
  officeShown,
  isOfficeAgent,
  nextIdleSince,
  moodOf,
  labelOf,
  assignPokemon,
  prunePicks,
  overlappingIds,
  clampToFloor,
  sheetRow,
  cropOffset,
} from "./logic.js";
import { loadSprite } from "./sprites.js";

const HEADER_H = 30;
const WALL_H = 34;
const LABEL_W = 104;
const LABEL_H = 16;
const PAD = 4;
const PLACEHOLDER = 28;
const SPRITE_RETRY_MS = 60000;
const PULSE = { from: 0.3, to: 1, period: 1000 };
const EMPTY = "실행 중인 Claude Code·Codex가 없습니다";

const ready = (s) => (s?.version === 1 ? s : null);

// Where the feet of a w×h box may stand. A room too small for it gives a single point, never an inverted range.
function floorFor(roomW, roomH, w, h) {
  const x0 = PAD + w / 2;
  const y0 = Math.max(WALL_H + PAD, PAD + h);
  return { x0, y0, x1: Math.max(x0, roomW - PAD - w / 2), y1: Math.max(y0, roomH - PAD - LABEL_H) };
}

// Spread newcomers: x by list position, y by golden-ratio steps.
function spot(i, n, f) {
  return { x: f.x0 + ((i + 0.5) / n) * (f.x1 - f.x0), y: f.y0 + (((i + 0.5) * 0.618034) % 1) * (f.y1 - f.y0) };
}

// The largest frame this sprite can show, so the feet don't jump when the mood swaps sheets.
function biggest(meta) {
  if (!meta) return { w: PLACEHOLDER, h: PLACEHOLDER };
  const sheets = [meta.walk, meta.idle, meta.sleep];
  return { w: Math.max(...sheets.map((s) => s.fw * meta.scale)), h: Math.max(...sheets.map((s) => s.fh * meta.scale)) };
}

export default class AgentOffice extends View {
  init() {
    this.size = undefined;
    this.chars = {};
    this.sprites = {};
    this.idle = {};
    this.moods = {};
    this.hovered = null;
    this.sizeRaw = localStorage.getItem("sizeRaw");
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

  // Idle bookkeeping per agent; everything keyed by address goes when the agent leaves agents().
  track(list, now) {
    const live = new Set(list.map((a) => a.address));
    for (const k of Object.keys(this.idle)) {
      if (live.has(k)) continue;
      delete this.idle[k];
      delete this.chars[k];
      delete this.moods[k];
    }
    for (const a of list) {
      const prev = this.idle[a.address];
      this.idle[a.address] = { status: a.status, since: nextIdleSince(prev?.status, a.status, prev?.since, now) };
    }
  }

  ensureSprite(id, now, cx) {
    const s = this.sprites[id];
    if (checking() || s === "loading" || ready(s) || (s?.error && now - s.at < SPRITE_RETRY_MS)) return;
    this.sprites[id] = "loading";
    cx.spawn(async (cx) => {
      try {
        this.sprites[id] = await loadSprite(id);
      } catch (e) {
        this.sprites[id] = { error: String(e?.message ?? e), at: Date.now() };
      }
      cx.notify();
    });
  }

  render(cx) {
    const t = theme();
    const root = v_flex()
      .id("office-root")
      .size_full()
      .min_h(0)
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .on_size_change((size, cx) => this.resize(size, cx))
      .child(h_flex().px(16).h(HEADER_H).flex_none().items_center().child(div().text_size(11.5).font_medium().text_color(t.dim).child("Office")));
    if (!officeShown(layout())) return root;
    return root.child(this.room(t, cx));
  }

  room(t, cx) {
    const now = Date.now();
    const list = agents().filter(isOfficeAgent);
    this.track(list, now);

    const room = div()
      .id("office-room")
      .relative()
      .flex_1()
      .min_h(0)
      .overflow_hidden()
      .bg(t.surface)
      .child(div().absolute().top(0).left(0).w_full().h(WALL_H).bg(t.raised).border_b(1).border_color(t.border));
    if (!list.length) {
      return room.child(
        div().absolute().top(0).left(0).size_full().flex().items_center().justify_center().px(12).text_size(12).text_color(t.dim).child(EMPTY),
      );
    }

    const saved = shared("agent-office")?.panes ?? {};
    const { ids, fresh } = assignPokemon(list, saved);
    if (!checking() && Object.keys(fresh).length) setShared("agent-office", { panes: prunePicks({ ...saved, ...fresh }) });

    // No size before the first layout (and never during herdr-app check): no floor to stand on yet.
    if (!this.size) return room;
    const roomW = this.size.width;
    const roomH = this.size.height - HEADER_H - 1;

    const items = list.map((a, i) => {
      const id = ids[a.address];
      this.ensureSprite(id, now, cx);
      const meta = ready(this.sprites[id]);
      const mood = moodOf({ status: a.status, failed: false, idleSince: this.idle[a.address].since, now });
      this.moods[a.address] = mood;
      const sheet = meta && (mood === "sleep" ? meta.sleep : mood === "working" ? meta.walk : meta.idle);
      const w = sheet ? sheet.fw * meta.scale : PLACEHOLDER;
      const h = sheet ? sheet.fh * meta.scale : PLACEHOLDER;
      const big = biggest(meta);
      const floor = floorFor(roomW, roomH, Math.max(big.w, LABEL_W), big.h);
      const pos = spot(i, list.length, floor);
      const ch = (this.chars[a.address] ??= { pos, from: pos, to: pos, start: now, dur: 1, dir: "right" });
      ch.pos = clampToFloor(ch.pos, floor);
      return { a, meta, sheet, mood, w, h, ch };
    });

    // Labels sit under the feet; only labels running into each other are hidden.
    const crowded = overlappingIds(
      items.map((it) => ({ id: it.a.address, x: it.ch.pos.x - LABEL_W / 2, y: it.ch.pos.y, w: LABEL_W, h: LABEL_H })),
    );
    const tabs = new Map(spaces().flatMap((s) => s.tabs).map((tab) => [tab.id, tab]));
    // Lower feet are nearer: draw them last.
    const drawn = [...items].sort((p, q) => p.ch.pos.y - q.ch.pos.y);
    return room.children(drawn.map((it) => this.character(t, it, tabs.get(it.a.tab), !crowded.has(it.a.address) || this.hovered === it.a.address)));
  }

  character(t, { a, meta, sheet, mood, w, h, ch }, tab, withLabel) {
    const bw = Math.max(w, LABEL_W);
    const mark =
      mood === "blocked" ? ["!", t.blocked, true]
      : mood === "failed" ? ["✗", t.blocked, false]
      : mood === "done" && a.status === "done" ? ["✓", t.done, false]
      : mood === "sleep" ? ["zZ", t.muted, true]
      : null;

    let body;
    if (sheet) {
      const off = cropOffset(sheet.fw, sheet.fh, 0, sheetRow(sheet.rows, mood === "sleep" ? "sleep" : ch.dir), meta.scale);
      body = div()
        .relative()
        .overflow_hidden()
        .w(w)
        .h(h)
        .child(image(sheet.path).absolute().left(off.left).top(off.top).w(sheet.w * meta.scale).h(sheet.h * meta.scale));
    } else {
      body = div().size(PLACEHOLDER).rounded_full().bg(t.dim).loop("opacity", { from: 0.3, to: 0.8, period: 1200 });
    }

    const icon = a.program?.icon;
    const label = h_flex()
      .max_w(LABEL_W)
      .h(LABEL_H)
      .px(4)
      .gap(3)
      .items_center()
      .rounded(4)
      .bg(t.chrome)
      .text_size(10.5)
      .text_color(t.muted)
      .when(Boolean(icon), (el) =>
        el.child(a.program.tint ? svg(icon).size(11).flex_none().text_color(t.foreground) : image(icon).w(11).h(11).flex_none()),
      )
      .child(div().min_w(0).truncate().child(labelOf(a, tab)));

    return v_flex()
      .id(`ch-${a.address}`)
      .absolute()
      .left(ch.pos.x - bw / 2)
      .top(ch.pos.y - h)
      .w(bw)
      .items_center()
      .cursor_pointer()
      .on_hover((on, cx) => {
        if (on) this.hovered = a.address;
        else if (this.hovered === a.address) this.hovered = null;
        cx.notify();
      })
      .on_click(() => (a.pane ? run("pane.focus", { pane: a.pane }) : run("agent.focus", { terminal: a.address })))
      .child(
        div()
          .relative()
          .w(w)
          .h(h)
          .flex_none()
          .child(body)
          .when(Boolean(mark), (el) =>
            el.child(
              div()
                .absolute()
                .top(-2)
                .left(w - 6)
                .text_size(13)
                .font_bold()
                .text_color(mark[1])
                .when(mark[2], (m) => m.loop("opacity", PULSE))
                .child(mark[0]),
            ),
          ),
      )
      .when(withLabel, (el) => el.child(label));
  }
}
