// Downloads one SpriteCollab sprite's sheets with curl, measures them with sips, caches under the app folder.
import * as fs from "fs/promises";
import { exec, appHome, readTextFile, checking } from "herdr";
import { opaqueBox } from "./png.js";
import { padDex, parseAnimData, resolveAnim, parseSipsSize, frameCount, facingRow, ACT_ANIM } from "./logic.js";

export const CACHE_REL = "data/agent-party";
const BASE = "https://raw.githubusercontent.com/PMDCollab/SpriteCollab/167d284a0b3a747110fe955b5eadf06568d73974/sprite";

// exec resolves with a nonzero code on failure (it rejects only when the program can't start).
async function runCmd(command, args, timeout) {
  const r = await exec(command, args, { timeout });
  if (r.code !== 0) throw new Error(`${command} exited ${r.code}: ${r.stderr.trim()}`);
  return r.stdout;
}

// Into a temporary file first, then renamed into place (same folder, so atomic): two copies (party, picker) fetching
// the same number never leave a half-written file under the real name.
async function download(url, file) {
  const part = `${file}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.part`;
  try {
    await runCmd("curl", ["-sSfL", "--retry", "2", "--connect-timeout", "10", "-o", part, url], 60000);
    await runCmd("mv", ["-f", part, file], 10000);
  } catch (e) {
    await fs.unlink(part).catch(() => {});
    throw e;
  }
}

// Bounds of the visible body in the idle frame the faces use (front-facing, first column), measured once; null if unreadable.
async function measureFace(meta) {
  try {
    const s = meta.idle;
    return opaqueBox(await fs.readFile(`${appHome()}/${s.path}`), { x: 0, y: facingRow(s.rows, "idle", false, "right") * s.fh, w: s.fw, h: s.fh });
  } catch {
    return null;
  }
}

async function readMeta(file) {
  try {
    const meta = JSON.parse((await readTextFile(file)) ?? "null");
    if (meta?.version !== 1) return null;
    // Sprites cached before faces were centered get their body bounds filled in once; without them faces use the whole frame.
    // `faceRow` marks bounds measured on the front row; older ones were measured on the side row and are measured again.
    if ((!("face" in meta) || meta.faceRow !== 0) && !checking()) {
      meta.face = await measureFace(meta);
      meta.faceRow = 0;
      await fs.writeFile(file, JSON.stringify(meta));
    }
    return meta;
  } catch {
    return null;
  }
}

// Temporary files left by a download that was cut off (a picker closed mid-download). Only ones untouched for
// 10 minutes go: a younger one may be another copy's download in progress (each curl times out after 60 s).
const dropStaleParts = (dir) => runCmd("find", [dir, "-maxdepth", "1", "-name", "*.part", "-mmin", "+10", "-delete"], 10000).catch(() => {});

// A sheet smaller than one frame means a bad download or a wrong AnimData: fail, don't draw.
async function fetchSheet(anim, dex, dir) {
  const name = `${anim.name}-Anim.png`;
  const file = `${dir}/${name}`;
  await download(`${BASE}/${dex}/${name}`, file);
  const size = parseSipsSize(await runCmd("sips", ["-g", "pixelWidth", "-g", "pixelHeight", file], 30000));
  if (!size) throw new Error(`sips could not measure ${name}`);
  const rows = Math.floor(size.h / anim.fh);
  if (rows < 1 || Math.floor(size.w / anim.fw) < 1) throw new Error(`${name} is smaller than one frame`);
  return { path: `${CACHE_REL}/sprites/${dex}/${name}`, ...size, fw: anim.fw, fh: anim.fh, rows, frames: frameCount(anim, size.w) };
}

// Callers asking for the same id at once share one download, so no second curl overwrites a sheet after meta.json exists.
const inflight = new Map();
export function loadSprite(id) {
  if (!inflight.has(id)) inflight.set(id, fetchSprite(id).finally(() => inflight.delete(id)));
  return inflight.get(id);
}

async function fetchSprite(id) {
  const dex = padDex(id);
  const dir = `${appHome()}/${CACHE_REL}/sprites/${dex}`;
  const metaFile = `${dir}/meta.json`;
  const cached = await readMeta(metaFile);
  if (cached) return cached;
  if (checking()) throw new Error("no downloads during herdr-app check");

  await fs.mkdir(dir, { recursive: true });
  await dropStaleParts(dir);
  const xmlFile = `${dir}/AnimData.xml`;
  await download(`${BASE}/${dex}/AnimData.xml`, xmlFile);
  const anims = parseAnimData(await readTextFile(xmlFile));
  const walk = resolveAnim(anims, "Walk");
  if (!walk) throw new Error(`no Walk animation for ${dex}`);
  const idle = resolveAnim(anims, "Idle") ?? walk;
  const sleep = resolveAnim(anims, "Sleep") ?? idle;

  const sheets = {};
  for (const anim of [walk, idle, sleep]) sheets[anim.name] ??= await fetchSheet(anim, dex, dir);
  const meta = { version: 1, id, walk: sheets[walk.name], idle: sheets[idle.name], sleep: sheets[sleep.name] };
  meta.face = await measureFace(meta);
  meta.faceRow = 0;
  // Written last: its presence marks a complete download, so a broken one is retried next time.
  await fs.writeFile(metaFile, JSON.stringify(meta));
  return meta;
}

// Sheets for the one-shot acts, by SpriteCollab name (null when the Pokémon has none). Party slots only, so the picker's
// 151 faces never fetch them. Needs the sprite (meta.json, so AnimData.xml) cached first; extras.json is written last.
const extrasInflight = new Map();
export function loadExtras(id) {
  if (!extrasInflight.has(id)) extrasInflight.set(id, fetchExtras(id).finally(() => extrasInflight.delete(id)));
  return extrasInflight.get(id);
}

async function fetchExtras(id) {
  const dex = padDex(id);
  const dir = `${appHome()}/${CACHE_REL}/sprites/${dex}`;
  const file = `${dir}/extras.json`;
  try {
    const cached = JSON.parse((await readTextFile(file)) ?? "null");
    if (cached?.version === 1) return cached;
  } catch {}
  if (checking()) throw new Error("no downloads during herdr-app check");
  const anims = parseAnimData(await readTextFile(`${dir}/AnimData.xml`));
  const out = { version: 1 };
  for (const name of new Set(Object.values(ACT_ANIM))) {
    const anim = resolveAnim(anims, name);
    out[name] = anim ? await fetchSheet(anim, dex, dir) : null;
  }
  await fs.writeFile(file, JSON.stringify(out));
  return out;
}

// PokeRogue arena art (CC BY-NC-SA 4.0, not in the repository): background and platform, unchanged, pinned commit.
const ARENA_BASE = "https://raw.githubusercontent.com/pagefaultgames/pokerogue-assets/b7ce1013491141864da412fa733d5ac585b5d453/images/arenas";
const arenaInflight = new Map();
export function loadArena(name) {
  if (!arenaInflight.has(name)) arenaInflight.set(name, fetchArena(name).finally(() => arenaInflight.delete(name)));
  return arenaInflight.get(name);
}

async function fetchArena(name) {
  const rel = `${CACHE_REL}/arenas`;
  const dir = `${appHome()}/${rel}`;
  const paths = { bg: `${rel}/${name}_bg.png`, b: `${rel}/${name}_b.png` };
  // Written last, like meta.json: a half-done download is fetched again.
  const done = `${dir}/${name}.done`;
  // The marker alone is not trusted: a deleted PNG means fetching again.
  if ((await fs.exists(done)) && (await fs.exists(`${appHome()}/${paths.bg}`))) return paths;
  if (checking()) throw new Error("no downloads during herdr-app check");
  await fs.mkdir(dir, { recursive: true });
  await dropStaleParts(dir);
  for (const part of ["bg", "b"]) await download(`${ARENA_BASE}/${name}_${part}.png`, `${appHome()}/${paths[part]}`);
  await fs.writeFile(done, "");
  return paths;
}
