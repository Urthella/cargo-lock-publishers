import { parse } from "smol-toml";

export type Crate = { name: string; version: string };
export type Skipped = Crate & { why: string };

const CRATES_IO = new Set(["registry+https://github.com/rust-lang/crates.io-index", "sparse+https://index.crates.io/"]);

/** The crates.io packages in a Cargo.lock. Packages with no source are the workspace's own and are left out. */
export function readLock(text: string): { crates: Crate[]; skipped: Skipped[] } {
  const packages = parse(text).package as { name: string; version: string; source?: string }[] | undefined;
  if (!Array.isArray(packages) || packages.length === 0) throw new Error("no [[package]] entries: is this a Cargo.lock?");
  const crates: Crate[] = [];
  const skipped: Skipped[] = [];
  for (const { name, version, source } of packages) {
    if (source === undefined) continue;
    if (CRATES_IO.has(source)) crates.push({ name, version });
    else skipped.push({ name, version, why: source.startsWith("git+") ? "from git" : "not from crates.io" });
  }
  return { crates, skipped };
}
