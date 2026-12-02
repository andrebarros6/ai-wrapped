// The anonymous story counter, server side. It receives exactly one thing, "a story was made from
// <source> about <platform>" (e.g. lite-prompt, chatgpt), and keeps one number per source and one per
// platform in Redis (Upstash, over its REST API). No stats, no
// text, no cookies, no IDs. To slow down anyone inflating the count, each IP address may add a few
// stories per minute: the address is hashed with a secret, daily-changing salt and kept as a Redis
// key for 60 seconds, then it's gone. It is never logged or stored with the count.
import { type Platform, PLATFORMS, SOURCES, type Source } from "../story/constants";

export const COUNT_KEY = "wrapped:2026:stories";
export const PLATFORM_KEY = "wrapped:2026:platforms";
const THROTTLE_SECONDS = 60;
/** Per address per minute. Generous, because offices and mobile networks share one address. */
export const PER_IP_PER_MINUTE = 5;
/** Total adds allowed per minute across everyone: a ceiling on how fast the number can be pumped. */
export const GLOBAL_PER_MINUTE = 300;

export interface Redis {
  /** Run commands in one round trip; returns each command's result. */
  pipeline(commands: (string | number)[][]): Promise<unknown[]>;
}

/** Upstash REST client. Vercel's Upstash integration sets KV_REST_API_*; Upstash itself UPSTASH_REDIS_REST_*. */
export function redisFromEnv(env: Record<string, string | undefined> = process.env): Redis | null {
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return {
    async pipeline(commands) {
      const res = await fetch(`${url}/pipeline`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(commands),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`redis ${res.status}`);
      const out = (await res.json()) as { result?: unknown; error?: string }[];
      return out.map((r) => {
        if (r.error) throw new Error(r.error);
        return r.result;
      });
    },
  };
}

export const isSource = (v: unknown): v is Source => typeof v === "string" && (SOURCES as readonly string[]).includes(v);
export const isPlatform = (v: unknown): v is Platform =>
  typeof v === "string" && (PLATFORMS as readonly string[]).includes(v);

/** Exact numbers only exist for Claude exports, so only the lite prompt can be about another AI. */
export const platformFor = (source: Source, platform: unknown): Platform =>
  source !== "lite-prompt" ? "claude" : isPlatform(platform) ? platform : "other";

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Short-lived throttle key: the same IP on the same day maps to the same key, which can't be reversed. */
export async function throttleKey(ip: string, secret: string, now = new Date()): Promise<string> {
  const day = now.toISOString().slice(0, 10);
  return `wrapped:t:${(await sha256(`${secret}|${day}|${ip}`)).slice(0, 32)}`;
}

export type AddResult = "counted" | "throttled" | "disabled";

export async function addStory(
  redis: Redis | null,
  source: Source,
  platform: Platform,
  ip: string,
  secret: string,
  now = new Date(),
): Promise<AddResult> {
  if (!redis) return "disabled";
  const minute = `wrapped:m:${Math.floor(now.getTime() / 60_000)}`;
  const mine = await throttleKey(ip, secret, now);
  const [byIp, , used] = await redis.pipeline([
    ["INCR", mine],
    ["EXPIRE", mine, THROTTLE_SECONDS, "NX"],
    ["INCR", minute],
    ["EXPIRE", minute, 120, "NX"],
  ]);
  if (Number(byIp) > PER_IP_PER_MINUTE || Number(used) > GLOBAL_PER_MINUTE) return "throttled";
  await redis.pipeline([
    ["HINCRBY", COUNT_KEY, source, 1],
    ["HINCRBY", PLATFORM_KEY, platform, 1],
  ]);
  return "counted";
}

export interface StoryCount {
  total: number;
  bySource: Record<Source, number>;
  byPlatform: Record<Platform, number>;
}

/** Redis HGETALL's flat [field, value, ...] list, keeping only known fields with sane counts. */
function tally<K extends string>(flat: unknown, keys: readonly K[]): Record<K, number> {
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
  const list = Array.isArray(flat) ? (flat as string[]) : [];
  for (let i = 0; i + 1 < list.length; i += 2) {
    const n = Number(list[i + 1]);
    if ((keys as readonly string[]).includes(list[i]) && Number.isFinite(n) && n > 0) out[list[i] as K] = Math.floor(n);
  }
  return out;
}

export async function readCount(redis: Redis | null): Promise<StoryCount | null> {
  if (!redis) return null;
  const [sources, platforms] = await redis.pipeline([
    ["HGETALL", COUNT_KEY],
    ["HGETALL", PLATFORM_KEY],
  ]);
  const bySource = tally(sources, SOURCES);
  return {
    total: Object.values(bySource).reduce((a, b) => a + b, 0),
    bySource,
    byPlatform: tally(platforms, PLATFORMS),
  };
}
