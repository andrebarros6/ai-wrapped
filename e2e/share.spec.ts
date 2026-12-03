// Sharing: PNGs made in the browser, links whose stats never reach a server, and compare.
import { readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";
import JSZip from "jszip";

import { encodeShare } from "../lib/share/codec";
import { DEMO_EDITS, DEMO_STATS } from "../lib/story/demo";
import { fixtureZips, golden, isCounterPing, isLocal } from "./fixtures";


/** Width and height from a PNG's IHDR chunk. */
function pngSize(buf: Buffer | Uint8Array): { w: number; h: number } {
  const b = Buffer.from(buf);
  expect(b.subarray(1, 4).toString()).toBe("PNG");
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

async function ownStory(page: Page) {
  await page.goto("./");
  await expect(page.locator("[data-hydrated=true]")).toBeVisible();
  await page.getByTestId("tz-input").fill("UTC");
  await page.getByTestId("tz-input").press("Enter");
  await page.getByTestId("file-input").setInputFiles(await fixtureZips("edge-cases"));
  await expect(page.getByTestId("status")).toHaveAttribute("data-phase", "done", { timeout: 60_000 });
  await page.getByTestId("see-story").click();
  await page.getByTestId("play-pause").click();
  await page.getByTestId("share-toggle").click();
}

test("downloads one card as a 1080×1350 PNG made in the browser", async ({ page }) => {
  const requests: { url: string; method: string; body: string | null }[] = [];
  page.on("request", (r) => requests.push({ url: r.url(), method: r.method(), body: r.postData() }));
  await ownStory(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-card").click()]);
  expect(download.suggestedFilename()).toBe("ai-wrapped-2026-0-cover.png"); // the story opens on the cover
  const file = readFileSync((await download.path())!);
  expect(pngSize(file)).toEqual({ w: 1080, h: 1350 });
  expect(file.length).toBeGreaterThan(20_000);
  expect(requests.filter((r) => !isLocal(r.url))).toEqual([]);
  // Only page loads, plus the anonymous counter's {"source":...} when the story was made.
  expect(requests.filter((r) => !["GET", "HEAD"].includes(r.method) && !isCounterPing(r))).toEqual([]);
});

test("downloads the cover and all eight cards as a ZIP", async ({ page }) => {
  await ownStory(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-all").click()]);
  expect(download.suggestedFilename()).toBe("ai-wrapped-2026.zip");
  const zip = await JSZip.loadAsync(readFileSync((await download.path())!));
  const names = Object.keys(zip.files).sort();
  expect(names).toHaveLength(9);
  expect(names[0]).toBe("ai-wrapped-2026-0-cover.png");
  expect(names[1]).toBe("ai-wrapped-2026-1-opener.png");
  for (const n of names) expect(pngSize(await zip.file(n)!.async("uint8array"))).toEqual({ w: 1080, h: 1350 });
});

test("downloads the cover and all eight cards as one LinkedIn carousel PDF", async ({ page }) => {
  await ownStory(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-pdf").click()]);
  expect(download.suggestedFilename()).toBe("ai-wrapped-2026-linkedin.pdf");
  const pdf = readFileSync((await download.path())!);
  const text = pdf.toString("latin1");
  expect(text.startsWith("%PDF-1.4")).toBe(true);
  expect(text).toContain("/Type /Pages /Count 9 ");
  expect(text.match(/\/Width 1080 \/Height 1350 [^>]*\/Filter \/DCTDecode/g)).toHaveLength(9);
  // Real JPEGs, big enough to be a rendered card, small enough to upload easily.
  expect(text.match(/stream\n\xff\xd8\xff/g)).toHaveLength(9);
  expect(pdf.length).toBeGreaterThan(200_000);
  expect(pdf.length).toBeLessThan(8_000_000);
});

// One share of at most 8: an iPhone drops Instagram from the share sheet when handed 9 images.
test("Instagram: a cover and 7 story images (no opener), handed to the share sheet in one go, link copied", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Stand in for a phone's share sheet: record what the page hands over.
  await page.addInitScript(() => {
    const w = window as unknown as { shared: { name: string; w: number; h: number }[]; batches: number[] };
    w.shared = [];
    w.batches = [];
    navigator.canShare = () => true;
    navigator.share = async (data?: ShareData) => {
      w.batches.push(data?.files?.length ?? 0);
      for (const f of data?.files ?? []) {
        const b = await createImageBitmap(f);
        w.shared.push({ name: f.name, w: b.width, h: b.height });
      }
    };
  });
  await ownStory(page);
  await expect(page.getByTestId("instagram-make")).toHaveText("Make 8 stories");
  await page.getByTestId("instagram-make").click();
  await page.getByTestId("instagram-share").click();
  await expect(page.getByTestId("instagram-hint")).toContainText("Pick Instagram, then Stories.");
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared.length)).toBe(8);
  expect(await page.evaluate(() => (window as unknown as { batches: number[] }).batches)).toEqual([8]);
  const shared = await page.evaluate(() => (window as unknown as { shared: { name: string; w: number; h: number }[] }).shared);
  expect(shared[0]).toEqual({ name: "ai-wrapped-2026-story-0-cover.png", w: 1080, h: 1920 });
  expect(shared[1].name).toBe("ai-wrapped-2026-story-1-numbers.png");
  expect(shared[7].name).toBe("ai-wrapped-2026-story-7-prediction.png");
  expect(shared.some((f) => f.name.includes("opener"))).toBe(false);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://www.barrosbuilds.com/wrapped");
  expect(shared.every((f) => f.w === 1080 && f.h === 1920)).toBe(true);
});

test("Instagram: where several files can't be shared, the 8 stories are saved instead", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => false;
  });
  await ownStory(page);
  const downloads: string[] = [];
  page.on("download", (d) => downloads.push(d.suggestedFilename()));
  await page.getByTestId("instagram-make").click();
  await expect(page.getByTestId("instagram-hint")).toContainText("Saved 8 images");
  await expect.poll(() => downloads.length, { timeout: 15_000 }).toBe(8);
  expect(downloads).toContain("ai-wrapped-2026-story-0-cover.png");
  expect(downloads).toContain("ai-wrapped-2026-story-7-prediction.png");
  expect(downloads.some((d) => d.includes("opener"))).toBe(false);
  await expect(page.getByTestId("instagram-share")).toHaveCount(0);
});

test("Share image: the first tap makes the image, the second opens the share sheet", async ({ page }) => {
  // A phone blocks the share sheet unless it opens right after a tap, so making the image must come first.
  await page.addInitScript(() => {
    const w = window as unknown as { shared: string[] };
    w.shared = [];
    navigator.canShare = () => true;
    navigator.share = async (data?: ShareData) => {
      for (const f of data?.files ?? []) w.shared.push(f.name);
    };
  });
  await ownStory(page);
  await page.getByTestId("share-image").click();
  await expect(page.getByTestId("share-image-ready")).toHaveText("Share the cover →");
  expect(await page.evaluate(() => (window as unknown as { shared: string[] }).shared)).toEqual([]);
  await page.getByTestId("share-image-ready").click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { shared: string[] }).shared))
    .toEqual(["ai-wrapped-2026-0-cover.png"]);
});

test("share link opens the same story, and its stats never reach a server", async ({ page, context }) => {
  await ownStory(page);
  await page.getByTestId("share-panel").waitFor();
  const link = await page.getByTestId("share-url").inputValue();
  const token = link.split("#")[1];
  expect(link).toMatch(/\/wrapped\/s#[A-Za-z0-9_-]+$/);
  expect(token.length).toBeLessThan(2_000);

  const other = await context.newPage();
  const requests: string[] = [];
  other.on("request", (r) => requests.push(r.url()));
  await other.goto(link);
  await expect(other.getByTestId("shared-banner")).toBeVisible();
  await other.getByTestId("play-pause").click();
  await expect(other.getByTestId("card-counter")).toHaveText("Cover");
  await other.keyboard.press("ArrowRight");
  await other.keyboard.press("ArrowRight");
  const chats = (golden("edge-cases", "UTC") as { chats: number }).chats;
  await expect(other.getByTestId("story-card")).toContainText(`${chats}chats started`);

  // Read-only: no editing or sharing someone else's story.
  await expect(other.getByTestId("edit-toggle")).toHaveCount(0);
  await expect(other.getByTestId("share-toggle")).toHaveCount(0);
  // The fragment is never part of a request.
  expect(requests.some((u) => u.includes(token.slice(0, 40)))).toBe(false);
  expect(requests.filter((u) => !isLocal(u))).toEqual([]);
});

test("compare a friend's link with yours", async ({ page }) => {
  await ownStory(page);
  const friend = `https://www.barrosbuilds.com/wrapped/s#${encodeShare(DEMO_STATS, DEMO_EDITS)}`;
  await page.getByTestId("friend-link").fill(friend);
  await page.getByTestId("compare").click();
  await expect(page.getByTestId("compare")).toBeVisible();
  // The demo (André) has far more chats than the edge-case fixture.
  await expect(page.getByTestId("duel-chats")).toHaveAttribute("data-winner", "a");
  await expect(page.getByTestId("compare-verdict")).toContainText("André wins");
});

test("compare with mine from someone's shared story", async ({ page }) => {
  await ownStory(page);
  await page.goto(`./s#${encodeShare(DEMO_STATS, DEMO_EDITS)}`);
  await page.getByTestId("compare-with-mine").click();
  await expect(page.getByTestId("compare-verdict")).toBeVisible();
  await expect(page.getByTestId("duel-chats")).toHaveAttribute("data-winner", "a");
});

test("broken links explain themselves", async ({ page }) => {
  await page.goto("./s#not-a-real-token");
  await expect(page.getByTestId("broken-link")).toBeVisible();
  await page.goto("./vs#abc.def");
  await expect(page.getByTestId("broken-link")).toBeVisible();
});
