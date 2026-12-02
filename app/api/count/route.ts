// GET  /wrapped/api/count → { total, bySource, byPlatform } (or { total: null } before the store is set up)
// POST /wrapped/api/count  { "source": "lite-prompt", "platform": "chatgpt" } → 204. That is all it
// accepts. See lib/count/server.ts.
import { addStory, isSource, platformFor, readCount, redisFromEnv } from "@/lib/count/server";

const MAX_BODY = 200;

export async function GET(): Promise<Response> {
  try {
    const count = await readCount(redisFromEnv());
    return Response.json(count ?? { total: null }, {
      headers: { "cache-control": "public, max-age=0, s-maxage=60, stale-while-revalidate=600" },
    });
  } catch {
    return Response.json({ total: null }, { status: 503 });
  }
}

export async function POST(request: Request): Promise<Response> {
  const text = await request.text();
  if (text.length > MAX_BODY) return new Response(null, { status: 413 });
  let body: { source?: unknown; platform?: unknown } | null;
  try {
    body = JSON.parse(text) as typeof body;
  } catch {
    return new Response(null, { status: 400 });
  }
  const source = body?.source;
  if (!isSource(source)) return new Response(null, { status: 400 });
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const secret = process.env.COUNTER_SALT ?? process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? "";
  try {
    await addStory(redisFromEnv(), source, platformFor(source, body?.platform), ip, secret);
  } catch {
    // A counter outage must never get in the way of anyone's story.
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
