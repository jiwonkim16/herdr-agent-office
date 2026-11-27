// Claude failure check: hc get → session file → transcript path → tail → failedFromTail.
import { hc, exec, home, readTextFile, checking } from "herdr";
import { failedFromTail } from "./logic.js";

// Anything that cannot be checked counts as not failed. The transcript text never leaves this function.
// `paths` is the caller's sessionId → transcript path cache.
export async function checkClaudeFailed(address, paths) {
  if (checking() || address.includes("/")) return false;
  try {
    const got = await hc(["get", address, "--json"]);
    if (got.code !== 0) return false;
    const pid = JSON.parse(got.stdout).foreground?.pid;
    if (!Number.isInteger(pid)) return false;
    // Re-read every time: /clear gives the same pid a new sessionId.
    const session = JSON.parse((await readTextFile(`${home()}/.claude/sessions/${pid}.json`)) ?? "null");
    const sessionId = session?.sessionId;
    // Also keeps glob characters out of find -name.
    if (typeof sessionId !== "string" || !/^[\w-]+$/.test(sessionId)) return false;

    let path = paths.get(sessionId);
    if (!path) {
      // Absolute path: project folder names start with "-". Exit code ignored: an unreadable folder makes find exit 1.
      const found = await exec("find", [`${home()}/.claude/projects`, "-maxdepth", "2", "-name", `${sessionId}.jsonl`]);
      path = found.stdout.split("\n")[0];
      if (!path) return false;
      paths.set(sessionId, path);
    }
    const tail = await exec("tail", ["-n", "40", path], { timeout: 10000 });
    if (tail.code !== 0) {
      paths.delete(sessionId); // file moved or deleted: look it up again next time
      return false;
    }
    return failedFromTail(tail.stdout);
  } catch {
    return false;
  }
}
