/** One crates.io version: the user whose token published it, or the trusted publisher ("github:owner/repo"). */
export type Version = { num: string; user: string | null; trustpub: string | null };

export type Status = "trusted" | "token" | "lost" | "changed";
export type Verdict = { status: Status; publisher: string; before?: string; newUser: boolean };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Compares a locked version with the versions published before it, newest first.
 * Only the most recent trusted version counts, so a move that later versions already confirm is not flagged again.
 */
export function classify(locked: Version, earlier: Version[]): Verdict {
  const lastTrusted = earlier.find((v) => v.trustpub)?.trustpub ?? undefined;
  if (locked.trustpub) {
    if (lastTrusted && !same(lastTrusted, locked.trustpub)) return { status: "changed", publisher: locked.trustpub, before: lastTrusted, newUser: false };
    return { status: "trusted", publisher: locked.trustpub, newUser: false };
  }
  const users = earlier.flatMap((v) => (v.user ? [v.user] : []));
  const newUser = locked.user !== null && users.length > 0 && !users.some((u) => same(u, locked.user!));
  const publisher = locked.user ?? "unknown";
  if (lastTrusted) return { status: "lost", publisher, before: lastTrusted, newUser };
  return { status: "token", publisher, newUser };
}
