import { test } from "node:test";
import assert from "node:assert/strict";
import { toVersion } from "../src/crates.ts";

test("reads the publisher of a crates.io version", () => {
  // Trimmed from https://crates.io/api/v1/crates/zizmor/versions
  assert.deepEqual(
    toVersion({ num: "1.33.1", published_by: null, trustpub_data: { provider: "github", repository: "zizmorcore/zizmor", run_id: "45076478555", sha: "0af0be98" } }),
    { num: "1.33.1", user: null, trustpub: "github:zizmorcore/zizmor" },
  );
  assert.deepEqual(toVersion({ num: "1.11.0", published_by: { login: "woodruffw" }, trustpub_data: null }), { num: "1.11.0", user: "woodruffw", trustpub: null });
  assert.deepEqual(toVersion({ num: "1.11.1-rc1", published_by: null, trustpub_data: null }), { num: "1.11.1-rc1", user: null, trustpub: null });
});

test("reads GitLab's project path", () => {
  assert.equal(toVersion({ num: "1", published_by: null, trustpub_data: { provider: "gitlab", project_path: "group/proj", job_id: "1", sha: "a" } }).trustpub, "gitlab:group/proj");
});

test("refuses a trusted publisher it cannot name, instead of treating all of them as one", () => {
  assert.throws(() => toVersion({ num: "1", published_by: null, trustpub_data: { provider: "forgejo", sha: "a" } }), /forgejo/);
});
