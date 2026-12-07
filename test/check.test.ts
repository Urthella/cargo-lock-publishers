import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, type Version } from "../src/check.ts";

const tp = (num: string, repo: string): Version => ({ num, user: null, trustpub: `github:${repo}` });
const user = (num: string, login: string | null): Version => ({ num, user: login, trustpub: null });

// rand_pcg on crates.io: 0.10.0 came from trusted publishing, 0.10.1 and 0.10.2 from a token, 0.10.3 from another repository.
const randPcg = [tp("0.10.3", "rust-random/rngs"), user("0.10.2", "dhardy"), user("0.10.1", "dhardy"), tp("0.10.0", "rust-random/rand"), user("0.10.0-rc.9", "dhardy")];

test("a version published by a token after a trusted one has lost trusted publishing", () => {
  assert.deepEqual(classify(randPcg[1], randPcg.slice(2)), { status: "lost", publisher: "dhardy", before: "github:rust-random/rand", newUser: false });
});

test("a trusted version from another repository than the last trusted one has changed", () => {
  assert.deepEqual(classify(randPcg[0], randPcg.slice(1)), { status: "changed", publisher: "github:rust-random/rngs", before: "github:rust-random/rand", newUser: false });
});

test("only the most recent trusted version counts, so an old move is not flagged again", () => {
  const history = [tp("0.0.17", "astral-sh/astral-codec"), tp("0.0.16", "astral-sh/tar-codec")];
  assert.equal(classify(tp("0.0.18", "astral-sh/astral-codec"), history).status, "trusted");
});

test("repository names compare without case", () => {
  assert.equal(classify(tp("2", "Owner/Repo"), [tp("1", "owner/repo")]).status, "trusted");
});

test("the first trusted version is trusted, and a crate that never used it is token", () => {
  assert.equal(classify(tp("1.1.0", "a/b"), [user("1.0.0", "alice")]).status, "trusted");
  assert.deepEqual(classify(user("1.1.0", "alice"), [user("1.0.0", "alice")]), { status: "token", publisher: "alice", newUser: false });
});

test("a token version from someone who published none of the earlier ones is marked as a new user", () => {
  assert.equal(classify(user("2.5.8", "Manishearth"), [user("2.5.7", "valenting"), user("2.5.6", "valenting")]).newUser, true);
  assert.equal(classify(user("2.5.8", "manishearth"), [user("2.5.7", "Manishearth")]).newUser, false);
});

test("no new user without earlier publishers to compare with", () => {
  assert.equal(classify(user("1.0.7", "Manishearth"), [user("1.0.6", null)]).newUser, false);
  assert.equal(classify(user("1.0.0", "alice"), []).newUser, false);
  assert.deepEqual(classify(user("0.4.0", null), []), { status: "token", publisher: "unknown", newUser: false });
});
