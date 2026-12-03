import { describe, expect, it } from "vitest";

import { PNG_H, PNG_W } from "./png";
import { STORY_H, STORY_W, storyFileName, storyLayout } from "./story";

describe("Instagram story images", () => {
  it("are 9:16 with the whole card inside, a little above centre", () => {
    expect(STORY_W / STORY_H).toBeCloseTo(9 / 16);
    const { x, y, w, h } = storyLayout();
    expect({ x, w, h }).toEqual({ x: 0, w: PNG_W, h: PNG_H });
    const below = STORY_H - y - h;
    expect(y).toBeGreaterThan(200); // clear of Instagram's top bar
    expect(below).toBeGreaterThan(y); // more room at the bottom, for a link sticker
  });

  it("are named in story order", () => {
    expect(storyFileName(0, "opener")).toBe("ai-wrapped-2026-story-1-opener.png");
  });
});
