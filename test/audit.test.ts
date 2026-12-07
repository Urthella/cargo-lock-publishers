import { test } from "node:test";
import assert from "node:assert/strict";
import { audit, type History } from "../src/audit.ts";
import type { Version } from "../src/check.ts";

const tp = (num: string): Version => ({ num, user: null, trustpub: "github:o/r" });
const user = (num: string): Version => ({ num, user: "alice", trustpub: null });

/** A fake crates.io that counts how many versions were read. */
function fake(versions: Record<string, Version[]>) {
  const read: Record<string, number> = {};
  const history: History = async function* (name) {
    read[name] = 0;
    for (const v of versions[name] ?? []) {
      read[name]++;
      yield v;
    }
  };
  return { history, read };
}

test("compares the locked version with the five published before it, and reads no further", async () => {
  const { history, read } = fake({ a: [user("9"), user("8"), user("7"), user("6"), user("5"), tp("4"), user("3"), user("2")] });
  assert.deepEqual(await audit([{ name: "a", version: "8" }], history), [{ name: "a", version: "8", status: "lost", publisher: "alice", before: "github:o/r", newUser: false }]);
  assert.equal(read.a, 7);
});

test("a trusted version six releases back is out of range", async () => {
  const { history } = fake({ a: [user("8"), user("7"), user("6"), user("5"), user("4"), user("3"), tp("2")] });
  assert.equal((await audit([{ name: "a", version: "8" }], history))[0].status, "token");
});

test("a locked version crates.io does not list is missing", async () => {
  const { history } = fake({ a: [user("2"), user("1")] });
  assert.deepEqual(await audit([{ name: "a", version: "1.5" }], history), [{ name: "a", version: "1.5", status: "missing" }]);
});
