// Claude transcripts: hc get → session file → transcript path → tail. Used by the failure check and the dialogue box.
import { hc, exec, home, readTextFile, checking } from "herdr";
import { failedFromTail } from "./logic.js";

// The transcript path of the Claude Code session at address, or null. `paths` is the caller's sessionId → path cache.
async function transcriptPath(address, paths) {
  const got = await hc(["get", address, "--json"]);
  if (got.code !== 0) return null;
  const pid = JSON.parse(got.stdout).foreground?.pid;
  if (!Number.isInteger(pid)) return null;
  // Re-read every time: /clear gives the same pid a new sessionId.
  const session = JSON.parse((await readTextFile(`${home()}/.claude/sessions/${pid}.json`)) ?? "null");
  const sessionId = session?.sessionId;
  // Also keeps glob characters out of find -name.
  if (typeof sessionId !== "string" || !/^[\w-]+$/.test(sessionId)) return null;

  let path = paths.get(sessionId);
  if (!path) {
    // Absolute path: project folder names start with "-". Exit code ignored: an unreadable folder makes find exit 1.
    const found = await exec("find", [`${home()}/.claude/projects`, "-maxdepth", "2", "-name", `${sessionId}.jsonl`]);
    path = found.stdout.split("\n")[0];
    if (!path) return null;
    paths.set(sessionId, path);
  }
  return { path, sessionId };
}

// The last `lines` lines of the transcript, or null when they cannot be read. The text stays in memory.
export async function transcriptTail(address, paths, lines = 120) {
  if (checking() || address.includes("/")) return null;
  try {
    const found = await transcriptPath(address, paths);
    if (!found) return null;
    // Byte cap first (BSD tail takes -c or -n, not both); a cut first line is skipped by the parser.
    const tail = await exec("tail", ["-c", "262144", found.path], { timeout: 10000 });
    if (tail.code !== 0) {
      paths.delete(found.sessionId); // file moved or deleted: look it up again next time
      return null;
    }
    return tail.stdout.split("\n").slice(-(lines + 1)).join("\n");
  } catch {
    return null;
  }
}

// Anything that cannot be checked counts as not failed. The transcript text never leaves this function.
export async function checkClaudeFailed(address, paths) {
  const tail = await transcriptTail(address, paths, 40);
  return tail === null ? false : failedFromTail(tail);
}
