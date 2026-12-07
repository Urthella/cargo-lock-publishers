import type { History } from "./audit.ts";
import type { Version } from "./check.ts";

const HEADERS = { "user-agent": "cargo-lock-publishers (+https://github.com/Urthella/cargo-lock-publishers)", accept: "application/json" };

type Raw = { num: string; published_by: { login: string } | null; trustpub_data: Record<string, string> | null };

export function toVersion(raw: Raw): Version {
  const t = raw.trustpub_data;
  let trustpub: string | null = null;
  if (t) {
    const where = t.provider === "github" ? t.repository : t.provider === "gitlab" ? t.project_path : undefined;
    if (!where) throw new Error(`${raw.num}: unknown trusted publisher ${t.provider}`);
    trustpub = `${t.provider}:${where}`;
  }
  return { num: raw.num, user: raw.published_by?.login ?? null, trustpub };
}

// crates.io's crawler policy asks for at most one request per second.
let next = 0;
async function get(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const wait = next - Date.now();
    next = Math.max(next, Date.now()) + 1000;
    if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
      if ((r.status !== 429 && r.status < 500) || attempt === 3) return r;
    } catch (e) {
      if (attempt === 3) throw new Error(`${url}: ${(e as { cause?: { code?: string } }).cause?.code ?? (e as Error).message}`);
    }
    next += 1000 * 2 ** attempt;
  }
}

/** A crate's versions from crates.io, newest first, one page of 100 at a time. */
export const cratesIo: History = async function* (name) {
  let query: string | null = "?per_page=100&sort=date";
  while (query) {
    const url: string = `https://crates.io/api/v1/crates/${encodeURIComponent(name)}/versions${query}`;
    const r = await get(url);
    if (r.status === 404) return; // a crate deleted from crates.io: its locked version shows as missing
    if (!r.ok) throw new Error(`crates.io ${r.status} for ${name}`);
    const page = (await r.json()) as { versions: Raw[]; meta: { next_page: string | null } };
    for (const v of page.versions) yield toVersion(v);
    query = page.meta.next_page;
  }
};
