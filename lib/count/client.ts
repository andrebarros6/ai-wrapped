// The anonymous story counter, browser side. Sends only the source ("lite-prompt", "claude-export"...)
// and which AI ("claude", "chatgpt"...), once per browser for each pair, never any stats.
// Fire-and-forget: failures are ignored.
import { withBase } from "../site";
import { type Platform, PLATFORMS, type Source } from "../story/constants";

const ENDPOINT = withBase("/api/count");
const seenKey = (source: Source, platform: Platform) => `ai-wrapped:counted:${source}:${platform}`;

export function countStory(source: Source, platform: Platform = "claude"): void {
  try {
    if (localStorage.getItem(seenKey(source, platform))) return;
    localStorage.setItem(seenKey(source, platform), "1");
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ source, platform }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Storage blocked or offline: just don't count.
  }
}

export interface PublicCount {
  total: number;
  byPlatform: Partial<Record<Platform, number>>;
}

const okNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** Read the counter's public reply defensively: only known platforms and sane numbers survive. */
export function parseCount(raw: unknown): PublicCount | null {
  const { total, byPlatform } = (raw ?? {}) as { total?: unknown; byPlatform?: Record<string, unknown> };
  if (!okNumber(total)) return null;
  const split: Partial<Record<Platform, number>> = {};
  for (const p of PLATFORMS) {
    const n = byPlatform?.[p];
    if (okNumber(n)) split[p] = n;
  }
  return { total, byPlatform: split };
}

/** Stories made so far (and which AI they were about), or null if the counter isn't available. */
export async function fetchStoryCount(): Promise<PublicCount | null> {
  try {
    const res = await fetch(ENDPOINT);
    return res.ok ? parseCount(await res.json()) : null;
  } catch {
    return null;
  }
}
