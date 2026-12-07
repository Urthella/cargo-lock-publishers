# cargo-lock-publishers

Checks who published every crates.io package in a `Cargo.lock`, and fails when a crate stopped using
[trusted publishing](https://crates.io/docs/trusted-publishing) or started publishing from another repository.

crates.io records, for every version, either the user whose API token published it or the GitHub or GitLab
repository whose CI published it with trusted publishing. A crate that moved to trusted publishing and then
ships a release from a token again is worth a look: that is what a leaked token looks like from the outside.

```
$ node src/cli.ts Cargo.lock
3 crates from crates.io: 1 trusted publishing, 1 token, 1 lost, 0 changed, 0 missing. 0 skipped (git or another registry).

| Crate | Version | Status | Published by | Before |
|---|---|---|---|---|
| rand_pcg | 0.10.2 | published with a token after trusted publishing | dhardy | github:rust-random/rand |
```

(That one is a maintainer publishing by hand, not an attack. The tool finds the change; a person decides.)

## What it checks

For each crate in the lock that comes from crates.io, it reads the locked version and the five versions
published before it, newest first, from the crates.io API.

| Status | Meaning | Fails |
|---|---|---|
| trusted | published by trusted publishing, from the same repository as the last trusted version (or the first trusted version) | no |
| token | published with a token, and none of the five before it used trusted publishing | no |
| lost | published with a token, but one of the five before it used trusted publishing | **yes** |
| changed | published by trusted publishing from another repository than the last trusted version | **yes** |
| missing | crates.io does not list the locked version | no |

A token version from a user who published none of the five before it is listed as "first version from this
user". It does not fail the check: maintainers change often (44 of the 1,411 crates below).

Only the most recent trusted version counts, so a repository move that later releases confirm is flagged once,
on the release that moved, and not on every release after it. "Before" means published earlier, not a lower
version number: a backport to an old branch is compared with whatever was released just before it.

Crates from git or another registry are skipped. Your workspace's own crates are left out.

Exit codes: 0 nothing failing (missing versions and new users are listed but do not fail), 1 a crate lost
trusted publishing or changed repository, 2 the lock could not be read, crates.io could not be reached, or
crates.io named a trusted-publishing provider the tool does not know.

## Use it

As a GitHub Action:

```yaml
- uses: actions/checkout@v7
- uses: Urthella/cargo-lock-publishers@main
  with:
    lock: Cargo.lock
```

From a checkout, with Node 24 or later:

```
npm ci --omit=dev
node src/cli.ts path/to/Cargo.lock
node src/cli.ts --json path/to/Cargo.lock
```

It asks crates.io for at most one page a second, as the
[crawler policy](https://crates.io/data-access) asks, so a lock with 400 crates takes at least seven minutes:
one page per crate, more for a crate locked at an old version or locked twice (syn 1 and syn 2).

The action installs Node 24 with `actions/setup-node`, which stays on the PATH for the rest of the job.

## On real locks

The default-branch `Cargo.lock` of four projects, checked on 2026-12-07:

| Project | Crates | Trusted publishing | Token | Lost | Changed | First version from this user |
|---|---|---|---|---|---|---|
| ripgrep | 54 | 5 | 49 | 0 | 0 | 0 |
| helix | 319 | 22 | 297 | 0 | 0 | 6 |
| zizmor | 384 | 25 | 358 | 1 | 0 | 13 |
| uv | 654 | 52 | 587 | 6 | 9 | 25 |

Every flag was checked by hand against crates.io. None is an attack:

- **lost**: `rand_pcg` 0.10.2 (after 0.10.0 came from rust-random/rand), `backon` 1.6.0 (between two trusted
  releases), and `pest`, `pest_derive`, `pest_generator`, `pest_meta` 2.8.6 (after 2.8.3 to 2.8.5 came from
  pest-parser/pest). In each case a maintainer published by hand; later releases went back to trusted publishing.
- **changed**: nine `reqsign` crates moved from apache/opendal-reqsign to apache/reqsign. GitHub shows that as a
  rename of the same repository. The tool does not follow renames, so it flags them for a person to confirm.

So a flag is a question, not a verdict. Trusted publishing is still rare: 104 of 1,411 locked versions use it.

## Prior work

- [cargo-trustpub](https://github.com/Urthella/cargo-trustpub), my own earlier tool, reads the same crates.io
  records and is the closer neighbour. Pick by what you need:

  | | cargo-trustpub | cargo-lock-publishers |
  |---|---|---|
  | Runs as | a Cargo subcommand (Rust) | a GitHub Action or a Node script |
  | Token release after trusted publishing | flagged if the crate *ever* used it before | flagged if one of the five previous releases did |
  | Repository change | no | flagged |
  | New publishing user | no | listed, does not fail |
  | Checksum against crates.io | yes | no (Cargo checks it on download) |
  | Confirms the CI run on GitHub | yes, with `--github` | no |

  The window is the real difference: cargo-trustpub also catches a token release long after the switch, and
  so flags more backports from old branches; this tool asks only whether a crate's recent habit changed.

- [cargo-supply-chain](https://github.com/rust-secure-code/cargo-supply-chain) lists the people and teams who
  can publish the crates in your tree. It does not compare a version's publisher with earlier versions.
- [cargo-vet](https://github.com/mozilla/cargo-vet) and [cargo-crev](https://github.com/crev-dev/cargo-crev)
  record human reviews of crate versions. This tool reviews nothing; it points at versions worth reviewing.
- crates.io can make a crate trusted-publishing-only, which stops a token release at the source. This tool is
  for the crates whose owners have not done that.
- Commercial scanners such as Socket and Safeguard.sh watch publishers too. This is a small, free check you can
  read in one sitting.

## Limits

- It trusts what the crates.io API says about each version. It checks no signatures.
- Five earlier versions is a window. A crate that used trusted publishing once, long ago, is not flagged as
  lost, and a repository change is only seen when the earlier trusted version is among those five.
- crates.io keeps `published_by` empty for some old versions; those show as "unknown".

## License

MIT
