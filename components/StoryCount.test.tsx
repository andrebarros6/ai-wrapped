import { describe, expect, it } from "vitest";

import { parseCount } from "@/lib/count/client";

import { MIN_SHOWN, storyCountText } from "./StoryCount";

describe("story count", () => {
  it("stays hidden until the number helps", () => {
    expect(storyCountText(null)).toBeNull();
    expect(storyCountText({ total: MIN_SHOWN - 1, byPlatform: {} })).toBeNull();
    expect(storyCountText({ total: 12345, byPlatform: { claude: 12345 } })).toEqual({
      total: "12,345 stories made so far",
      split: null, // one AI is not a contest
    });
  });

  it("shows Team Claude vs Team ChatGPT, biggest first", () => {
    expect(storyCountText({ total: 100, byPlatform: { claude: 42, chatgpt: 55, gemini: 0, other: 3 } })?.split).toBe(
      "ChatGPT 55% · Claude 42% · Other AIs 3%",
    );
  });

  it("reads the server's reply defensively", () => {
    expect(parseCount({ total: null })).toBeNull();
    expect(parseCount("junk")).toBeNull();
    expect(parseCount({ total: 30, byPlatform: { claude: 20, chatgpt: -1, evil: 9 } })).toEqual({
      total: 30,
      byPlatform: { claude: 20 },
    });
  });
});
