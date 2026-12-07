import { classify, type Verdict, type Version } from "./check.ts";
import type { Crate } from "./lock.ts";

/** A crate's versions, newest first. Read lazily, so a crate with a long history costs only the pages needed. */
export type History = (name: string) => AsyncIterable<Version>;
export type Result = Crate & (Verdict | { status: "missing" });

const EARLIER = 5;

export async function audit(crates: Crate[], history: History): Promise<Result[]> {
  const results: Result[] = [];
  for (const crate of crates) {
    let locked: Version | undefined;
    const earlier: Version[] = [];
    for await (const v of history(crate.name)) {
      if (locked) earlier.push(v);
      else if (v.num === crate.version) locked = v;
      if (earlier.length === EARLIER) break;
    }
    results.push(locked ? { ...crate, ...classify(locked, earlier) } : { ...crate, status: "missing" });
  }
  return results;
}
