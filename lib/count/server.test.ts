import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "@/app/api/count/route";

import {
  addStory,
  COUNT_KEY,
  GLOBAL_PER_MINUTE,
  platformFor,
  PER_IP_PER_MINUTE,
  readCount,
  redisFromEnv,
  type Redis,
  throttleKey,
} from "./server";

/** Enough of Redis for the counter: strings with INCR/EXPIRE NX and one hash. */
function fakeRedis(): Redis & { data: Map<string, unknown>; ttl: Map<string, number> } {
  const data = new Map<string, unknown>();
  const ttl = new Map<string, number>();
  const run = (cmd: (string | number)[]): unknown => {
    const [op, key, ...args] = cmd.map(String);
    switch (op) {
      case "INCR": {
        const n = Number(data.get(key) ?? 0) + 1;
        data.set(key, String(n));
        return n;
      }
      case "EXPIRE":
        if (args[1] === "NX" && ttl.has(key)) return 0;
        ttl.set(key, Number(args[0]));
        return 1;
      case "HINCRBY": {
        const h = (data.get(key) as Map<string, number> | undefined) ?? new Map<string, number>();
        h.set(args[0], (h.get(args[0]) ?? 0) + Number(args[1]));
        data.set(key, h);
        return h.get(args[0]);
      }
      case "HGETALL": {
        const h = data.get(key) as Map<string, number> | undefined;
        return h ? [...h].flatMap(([k, v]) => [k, String(v)]) : [];
      }
      default:
        throw new Error(`unexpected ${op}`);
    }
  };
  return { data, ttl, pipeline: async (cmds) => cmds.map(run) };
}

const NOW = new Date("2026-12-02T10:00:00Z");

describe("story counter", () => {
  it("counts stories per source and sums them", async () => {
    const r = fakeRedis();
    expect(await addStory(r, "lite-prompt", "claude", "1.1.1.1", "s", NOW)).toBe("counted");
    expect(await addStory(r, "lite-prompt", "chatgpt", "2.2.2.2", "s", NOW)).toBe("counted");
    expect(await addStory(r, "claude-export", "claude", "3.3.3.3", "s", NOW)).toBe("counted");
    const c = await readCount(r);
    expect(c?.total).toBe(3);
    expect(c?.bySource).toEqual({ "claude-export": 1, "full-prompt": 0, cli: 0, "lite-prompt": 2 });
    expect(c?.byPlatform).toEqual({ claude: 2, chatgpt: 1, gemini: 0, other: 0 });
  });

  it("only the lite prompt can be about another AI; anything unknown is 'other'", () => {
    expect(platformFor("claude-export", "chatgpt")).toBe("claude");
    expect(platformFor("cli", undefined)).toBe("claude");
    expect(platformFor("lite-prompt", "chatgpt")).toBe("chatgpt");
    expect(platformFor("lite-prompt", "<script>")).toBe("other");
    expect(platformFor("lite-prompt", undefined)).toBe("other");
  });

  it("throttles one address after a few stories a minute, and the key expires", async () => {
    const r = fakeRedis();
    for (let i = 0; i < PER_IP_PER_MINUTE; i++) expect(await addStory(r, "lite-prompt", "claude", "1.1.1.1", "s", NOW)).toBe("counted");
    expect(await addStory(r, "lite-prompt", "claude", "1.1.1.1", "s", NOW)).toBe("throttled");
    expect(await addStory(r, "lite-prompt", "claude", "9.9.9.9", "s", NOW)).toBe("counted");
    expect((await readCount(r))?.total).toBe(PER_IP_PER_MINUTE + 1);
    expect(r.ttl.get(await throttleKey("1.1.1.1", "s", NOW))).toBe(60);
  });

  it("caps how fast everyone together can add", async () => {
    const r = fakeRedis();
    for (let i = 0; i < GLOBAL_PER_MINUTE; i++) await addStory(r, "lite-prompt", "claude", `10.0.${i >> 8}.${i & 255}`, "s", NOW);
    expect(await addStory(r, "lite-prompt", "claude", "8.8.8.8", "s", NOW)).toBe("throttled");
    expect((await readCount(r))?.total).toBe(GLOBAL_PER_MINUTE);
  });

  it("never stores the address itself: the throttle key is a salted hash that changes daily", async () => {
    const r = fakeRedis();
    await addStory(r, "cli", "claude", "203.0.113.7", "secret", NOW);
    expect(JSON.stringify([...r.data.keys()])).not.toContain("203.0.113.7");
    const today = await throttleKey("203.0.113.7", "secret", NOW);
    expect(await throttleKey("203.0.113.7", "secret", new Date("2026-12-03T10:00:00Z"))).not.toBe(today);
    expect(await throttleKey("203.0.113.7", "other", NOW)).not.toBe(today);
  });

  it("ignores junk in the stored hash", async () => {
    const r = fakeRedis();
    r.data.set(COUNT_KEY, new Map<string, number>([["lite-prompt", 4], ["evil", 99], ["cli", -3]]));
    expect((await readCount(r))?.total).toBe(4);
  });

  it("is off without a store", async () => {
    expect(redisFromEnv({})).toBeNull();
    expect(redisFromEnv({ KV_REST_API_URL: "https://x", KV_REST_API_TOKEN: "t" })).not.toBeNull();
    expect(await addStory(null, "cli", "claude", "1.1.1.1", "s")).toBe("disabled");
    expect(await readCount(null)).toBeNull();
  });
});

describe("/api/count route", () => {
  afterEach(() => vi.unstubAllEnvs());
  const post = (body: string) => POST(new Request("http://x/wrapped/api/count", { method: "POST", body }));

  it("accepts only a known source, and nothing big", async () => {
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    expect((await post('{"source":"lite-prompt","platform":"chatgpt"}')).status).toBe(204);
    expect((await post('{"source":"lite-prompt"}')).status).toBe(204); // platform optional
    expect((await post("null")).status).toBe(400);
    expect((await post('{"source":"hacker"}')).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
    expect((await post(JSON.stringify({ source: "cli", pad: "x".repeat(500) }))).status).toBe(413);
  });

  it("reports no count before the store is set up", async () => {
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    expect(await (await GET()).json()).toEqual({ total: null });
  });

  it("talks to Upstash over REST with the token", async () => {
    vi.stubEnv("KV_REST_API_URL", "https://redis.example");
    vi.stubEnv("KV_REST_API_TOKEN", "tok");
    const fetchMock = vi.fn(async () => Response.json([{ result: ["lite-prompt", "41"] }]));
    vi.stubGlobal("fetch", fetchMock);
    expect(await (await GET()).json()).toMatchObject({ total: 41 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://redis.example/pipeline");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    vi.unstubAllGlobals();
  });

  it("a broken store never breaks anyone's story", async () => {
    vi.stubEnv("KV_REST_API_URL", "https://redis.example");
    vi.stubEnv("KV_REST_API_TOKEN", "tok");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 500 })));
    expect((await post('{"source":"claude-export"}')).status).toBe(204);
    expect((await GET()).status).toBe(503);
    vi.unstubAllGlobals();
  });
});
