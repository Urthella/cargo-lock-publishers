import { appendFileSync, readFileSync } from "node:fs";
import { audit, type Result } from "./audit.ts";
import { cratesIo } from "./crates.ts";
import { readLock } from "./lock.ts";

const args = process.argv.slice(2);
const json = args.includes("--json");
const path = args.find((a) => a !== "--json") ?? "Cargo.lock";

const NOTE: Record<string, string> = {
  lost: "published with a token after trusted publishing",
  changed: "trusted publisher changed",
  missing: "version not on crates.io",
};

function report(results: Result[], skipped: number): string {
  const count = (s: string) => results.filter((r) => r.status === s).length;
  const lines = [
    `${results.length} crates from crates.io: ${count("trusted")} trusted publishing, ${count("token")} token, ${count("lost")} lost, ${count("changed")} changed, ${count("missing")} missing. ${skipped} skipped (git or another registry).`,
  ];
  const flagged = results.filter((r) => r.status in NOTE || ("newUser" in r && r.newUser));
  if (flagged.length) {
    lines.push("", "| Crate | Version | Status | Published by | Before |", "|---|---|---|---|---|");
    for (const r of flagged) {
      const notes = [NOTE[r.status], "newUser" in r && r.newUser ? "first version from this user" : undefined];
      const why = notes.filter(Boolean).join("; ");
      const by = "publisher" in r ? r.publisher : "";
      const before = "before" in r && r.before ? r.before : "";
      lines.push(`| ${r.name} | ${r.version} | ${why} | ${by} | ${before} |`);
    }
  }
  return lines.join("\n");
}

try {
  const lock = readLock(readFileSync(path, "utf8"));
  if (!json) console.error(`Checking ${lock.crates.length} crates at one request a second...`);
  const results = await audit(lock.crates, cratesIo);
  if (json) console.log(JSON.stringify({ results, skipped: lock.skipped }, null, 2));
  else {
    const text = report(results, lock.skipped.length);
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## cargo-lock-publishers\n\n${text}\n`);
  }
  process.exitCode = results.some((r) => r.status === "lost" || r.status === "changed") ? 1 : 0;
} catch (e) {
  console.error(`cargo-lock-publishers: ${(e as Error).message}`);
  process.exitCode = 2;
}
