// The prompt kit: paste JSON from your own Claude (or the CLI) and get the same story.
import { expect, type Page, test } from "@playwright/test";

import { golden, isCounterPing } from "./fixtures";

const LITE = {
  version: 1,
  source: "lite-prompt",
  platform: "Claude",
  chats: 140,
  your_messages: 900,
  active_days: 80,
  web_searches: 60,
  projects_total: 4,
  night_share: 0.2,
  languages: 3,
  club: "Builders",
  opener: "A year of side projects and late fixes.",
  prediction: ["Ship one more thing.", "Sleep a bit more.", "Say thanks twice as often."],
};

async function importJson(page: Page, json: string) {
  await page.goto("./import");
  await page.getByTestId("import-input").fill(json);
  await page.getByTestId("import-submit").click();
}

test("CLI / full-kit JSON gives the full 8-card story with exact numbers", async ({ page }) => {
  const full = golden("edge-cases", "Europe/Lisbon") as Record<string, unknown> & { chats: number; chat_titles: string[] };
  const cli = { version: 1, source: "cli", year: 2026, tz: "Europe/Lisbon", ...full }; // what the CLI prints
  await importJson(page, "```json\n" + JSON.stringify(cli, null, 1) + "\n```");
  await expect(page.getByTestId("story-card")).toBeVisible();
  await page.getByTestId("play-pause").click();
  await expect(page.getByTestId("card-counter")).toHaveText("Cover");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("card-counter")).toHaveText("1 / 8");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("story-card")).toContainText(`${full.chats}chats started`);
  await expect(page.getByTestId("story-card")).not.toContainText("ESTIMATED");
  await expect(page.getByTestId("rough-banner")).toHaveCount(0);

  const stored = await page.evaluate(() => sessionStorage.getItem("ai-wrapped:stats") ?? "");
  expect(JSON.parse(stored)).toMatchObject({ source: "cli", tz: "Europe/Lisbon", chats: full.chats });
  for (const t of full.chat_titles) expect(stored).not.toContain(t);
});

test("lite JSON with the rhythm estimates gives all eight estimated cards", async ({ page }) => {
  const hours = Array.from({ length: 24 }, (_, h) => (h >= 14 && h <= 17 ? 10 : 1));
  await importJson(
    page,
    JSON.stringify({
      ...LITE,
      thanks: 30,
      youre_right: 67,
      absolutely_right: 2,
      by_hour: hours,
      by_weekday: [3, 5, 4, 4, 3, 1, 1],
      chattiest_day: { date: "2026-02-25", messages: 36, topics: 6 },
    }),
  );
  await expect(page.getByTestId("story-card")).toBeVisible();
  await page.getByTestId("play-pause").click();
  await page.keyboard.press("ArrowRight"); // past the cover
  await expect(page.getByTestId("card-counter")).toHaveText("1 / 8");
  const seen: string[] = [];
  for (let i = 0; i < 8; i++) {
    seen.push((await page.getByTestId("story-card").textContent()) ?? "");
    await page.keyboard.press("ArrowRight");
  }
  const all = seen.join(" | ");
  expect(all).toContain("36 messages. 6 topics.");
  expect(all).toContain("67times Claude said you were right");
  expect(all).toContain("Only 2 “absolutely”.");
  expect(all).toContain("busiest day");
  for (const card of seen) expect(card).toContain("ESTIMATED");
});

test("lite JSON without the rhythm estimates gives five estimated cards and uses its own words", async ({ page }) => {
  await importJson(page, JSON.stringify(LITE));
  await expect(page.getByTestId("story-card")).toBeVisible();
  await page.getByTestId("play-pause").click();
  await expect(page.getByTestId("story-card")).toContainText("MY 2026 WITH CLAUDE · ESTIMATED"); // the cover
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("card-counter")).toHaveText("1 / 5");
  await expect(page.getByTestId("story-card")).toContainText("AI WRAPPED 2026 · ESTIMATED");
  await expect(page.getByTestId("rough-banner")).toContainText("ROUGH ESTIMATE");
  await expect(page.getByTestId("rough-banner").getByRole("link")).toHaveAttribute("href", "/wrapped#exact");
  await expect(page.getByTestId("story-card")).toContainText(LITE.opener);
  await page.keyboard.press("End");
  await expect(page.getByTestId("story-card")).toContainText("Sleep a bit more.");
});

test("a new import replaces the previous story's edits", async ({ page }) => {
  await importJson(page, JSON.stringify(LITE));
  await page.getByTestId("play-pause").click();
  await page.getByTestId("edit-toggle").click();
  await page.getByTestId("opener-input").fill("Old opener from another story.");

  const full = golden("sample-export", "UTC");
  await importJson(page, JSON.stringify(full));
  await page.getByTestId("play-pause").click();
  await page.keyboard.press("ArrowRight"); // past the cover
  await expect(page.getByTestId("story-card")).not.toContainText("Old opener from another story.");
  await expect(page.getByTestId("story-card")).toContainText(`${full.chats as number} chats over`);
});

test("explains what's wrong with a bad paste", async ({ page }) => {
  await importJson(page, "Sorry, I can't access your past chats.");
  await expect(page.getByTestId("import-error")).toContainText("No JSON found");
  await page.getByTestId("import-input").fill('{"hello": "world"}');
  await page.getByTestId("import-submit").click();
  await expect(page.getByTestId("import-error")).toContainText("isn't the prompt's JSON");
});

test("copy buttons copy the right prompt", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./import");
  await page.getByTestId("copy-prompt").click();
  await expect(page.getByTestId("copy-prompt")).toHaveText("Copied ✓");
  const full = await page.evaluate(() => navigator.clipboard.readText());
  expect(full).toContain('TZ_NAME = "YOUR/TIMEZONE"');
  expect(full).toContain("Don't open, read or summarise my chats yourself.");

  await page.getByTestId("kit-lite").click();
  await page.getByTestId("copy-prompt").click();
  const lite = await page.evaluate(() => navigator.clipboard.readText());
  expect(lite).toContain('"source": "lite-prompt"');
});

test("the landing page links to the prompt kit", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("link", { name: "Open the prompt kit →" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Do it in your own Claude.");
});

test("the landing page leads with the 30-second prompt and points to the exact path", async ({ page }) => {
  const sent: { url: string; method: string; body: string | null }[] = [];
  page.on("request", (r) => sent.push({ url: r.url(), method: r.method(), body: r.postData() }));
  await page.goto("./");
  await expect(page.getByTestId("kit-full")).toHaveCount(0); // only the quick prompt up top
  await expect(page.getByTestId("exact-pointer").getByRole("link", { name: /Claude export/ })).toHaveAttribute("href", "#exact");
  // Steps up front; why the numbers are rough sits behind the arrow.
  await expect(page.getByText("Paste the prompt in a new chat.")).toBeVisible();
  await expect(page.getByText(/numbers run low/)).toBeHidden();
  await page.getByText("Details and the full prompt").click();
  await expect(page.getByText(/numbers run low/)).toBeVisible();
  await expect(page.getByTestId("chatgpt-pointer").getByRole("link", { name: "help build them" })).toHaveAttribute(
    "href",
    /CONTRIBUTING\.md$/,
  );
  await page.getByTestId("import-input").fill(JSON.stringify(LITE));
  await page.getByTestId("import-submit").click();
  await expect(page.getByTestId("rough-banner")).toBeVisible();
  // The only thing sent anywhere: the anonymous counter's source, nothing else.
  const posts = sent.filter((r) => r.method !== "GET" && r.method !== "HEAD");
  expect(posts.map((r) => r.body)).toEqual([`{"source":"lite-prompt","platform":"claude"}`]);
  expect(posts.every(isCounterPing)).toBe(true);
});

test("the story count shows once it's worth showing", async ({ page }) => {
  await page.route("**/wrapped/api/count", (r) => r.fulfill({ json: { total: 1234 } }));
  await page.goto("./");
  await expect(page.getByTestId("story-count")).toHaveText("1,234 stories made so far");
  await page.unroute("**/wrapped/api/count");
  await page.route("**/wrapped/api/count", (r) => r.fulfill({ json: { total: 3 } }));
  await page.reload();
  await expect(page.locator("[data-testid=story-count]")).toHaveCount(0);
});

test("a ChatGPT user gets ChatGPT's cards, and the counter hears only 'lite-prompt, chatgpt'", async ({ page }) => {
  const sent: { url: string; method: string; body: string | null }[] = [];
  page.on("request", (r) => sent.push({ url: r.url(), method: r.method(), body: r.postData() }));
  const gpt = { ...LITE, platform: "ChatGPT", great_question: 41, youre_right: 9, thanks: 12 };
  await page.goto("./");
  await page.getByTestId("import-input").fill(JSON.stringify(gpt));
  await page.getByTestId("import-submit").click();
  await expect(page.getByTestId("rough-banner")).toContainText("ChatGPT guessed these");
  await expect(page.getByTestId("rough-banner")).toContainText("Exact numbers need a Claude export for now.");
  await page.getByTestId("play-pause").click();
  await expect(page.getByTestId("story-card")).toContainText("MY 2026 WITH CHATGPT"); // the cover names the AI
  for (let i = 0; i < 9; i++) {
    if ((await page.getByTestId("story-card").getAttribute("aria-label"))?.includes("Great question")) break;
    await page.keyboard.press("ArrowRight");
  }
  await expect(page.getByTestId("story-card")).toContainText("“GREAT QUESTION!”");
  await expect(page.getByTestId("story-card")).toContainText("times ChatGPT called your question great");
  const posts = sent.filter((r) => r.method !== "GET" && r.method !== "HEAD");
  expect(posts.map((r) => r.body)).toEqual([`{"source":"lite-prompt","platform":"chatgpt"}`]);
});
