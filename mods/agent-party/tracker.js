// Per-agent state shared by every role: sprite assignment and loading, mood, rest start, failure checks.
import { agents, shared, setShared, checking } from "herdr";
import { assignPokemon, prunePicks, nextIdleSince, moodOf, nextFailCheck, keepFailure, holdSprite } from "./logic.js";
import { loadSprite } from "./sprites.js";
import { checkClaudeFailed } from "./claude.js";

const SPRITE_RETRY_MS = 60000;
const FAIL_CHECK_TIMEOUT_MS = 30000;

const ready = (s) => (s?.version === 1 ? s : null);

export class Tracker {
  constructor() {
    this.sprites = {};
    this.held = {};
    this.idle = {};
    this.moods = {};
    this.paths = new Map();
    this.failed = new Set();
    this.lastFailCheck = new Map();
    this.failCheckBusy = false;
    this.failCheckStarted = 0;
  }

  // Per-agent bookkeeping; everything keyed by address goes when the agent leaves agents().
  // Returns the addresses that left, so the caller can drop its own per-agent state.
  track(list, now) {
    const live = new Set(list.map((a) => a.address));
    const left = [];
    for (const k of Object.keys(this.idle)) {
      if (live.has(k)) continue;
      delete this.idle[k];
      delete this.moods[k];
      delete this.held[k];
      this.failed.delete(k);
      this.lastFailCheck.delete(k);
      left.push(k);
    }
    // paths is keyed by sessionId, which only claude.js sees: drop the whole cache (it is refilled by find).
    if (left.length) this.paths.clear();
    for (const a of list) {
      const prev = this.idle[a.address];
      this.idle[a.address] = { status: a.status, since: nextIdleSince(prev?.status, a.status, prev?.since, now), at: prev?.status === a.status ? prev.at : now };
      if (a.status !== "working") continue;
      this.failed.delete(a.address);
      // Working agents are never checked, so note the status here: going idle again then counts as a change.
      const last = this.lastFailCheck.get(a.address);
      if (last) last.status = "working";
    }
    return left;
  }

  moodNow(a, now) {
    return moodOf({ status: a.status, failed: this.failed.has(a.address), idleSince: this.idle[a.address]?.since, now });
  }

  // Time in the current status (first seen counts from then), for the HP bar.
  elapsed(address, now) {
    return now - (this.idle[address]?.at ?? now);
  }

  // Sprite ids per address, from the shared picks (new picks are saved there).
  // A failed sprite nobody shows any more would make timer ② redraw every 5 s for its retry.
  assign(list) {
    const saved = shared("agent-party")?.panes ?? {};
    const { ids, fresh } = assignPokemon(list, saved);
    if (!checking() && Object.keys(fresh).length) setShared("agent-party", { panes: prunePicks({ ...saved, ...fresh }) });
    const used = new Set(Object.values(ids).map(String));
    for (const id of Object.keys(this.sprites)) if (this.sprites[id]?.error && !used.has(id)) delete this.sprites[id];
    return ids;
  }

  // The loaded sprite meta for id, or null while it loads or after an error.
  spriteOf(id) {
    return ready(this.sprites[id]);
  }

  retryDue(now) {
    return Object.values(this.sprites).some((s) => s?.error && now - s.at >= SPRITE_RETRY_MS);
  }

  // What an agent shows for sprite id: it starts loading if needed; until it is ready the agent keeps the sprite it showed last
  // (a new pick or reroll), and only an agent that never had one gets null (its program icon).
  metaOf(address, id, now, cx) {
    this.ensureSprite(id, now, cx);
    return holdSprite(this.held, address, this.spriteOf(id));
  }

  canLoad(id, now) {
    const s = this.sprites[id];
    return !checking() && s !== "loading" && !ready(s) && !(s?.error && now - s.at < SPRITE_RETRY_MS);
  }

  loading() {
    return Object.values(this.sprites).filter((s) => s === "loading").length;
  }

  ensureSprite(id, now, cx) {
    if (!this.canLoad(id, now)) return;
    const s = this.sprites[id];
    this.sprites[id] = "loading";
    cx.spawn(async (cx) => {
      try {
        this.sprites[id] = await loadSprite(id);
      } catch (e) {
        const error = String(e?.message ?? e);
        if (!s?.error) console.log(`agent-party: sprite ${id} failed: ${error}`);
        this.sprites[id] = { error, at: Date.now() };
      }
      cx.notify();
    });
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
}
