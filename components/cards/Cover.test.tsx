import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DEMO_EDITS, DEMO_STATS } from "@/lib/story/demo";
import { defaultEdits } from "@/lib/story/edits";
import { toCardStats } from "@/lib/story/schema";
import { THEMES } from "@/lib/story/theme";

import { Cover, coverKicker } from "./Cover";

describe("cover", () => {
  it("says what this is, whose year, and where to get yours", () => {
    for (const t of Object.values(THEMES)) {
      const html = renderToStaticMarkup(<Cover s={DEMO_STATS} e={DEMO_EDITS} t={t} cards={8} />);
      expect(html).toContain("WRAPPED");
      expect(html).toContain("ANDRÉ&#x27;S 2026 WITH CLAUDE");
      expect(html).toContain("405 chats. 1,699 messages.");
      expect(html).toContain("My year, in 8 cards →");
      expect(html).toContain("barrosbuilds.com/wrapped");
    }
  });

  it("names the right AI, and marks estimates", () => {
    const gpt = toCardStats({ source: "lite-prompt", platform: "chatgpt", chats: 50, your_messages: 300 });
    const e = { ...defaultEdits(gpt), display_name: "" };
    expect(coverKicker(gpt, e)).toBe("MY 2026 WITH CHATGPT");
    expect(coverKicker(toCardStats({ platform: "other" }), e)).toBe("MY 2026 WITH AI");
    const html = renderToStaticMarkup(<Cover s={gpt} e={e} t={THEMES.brand} cards={5} />);
    expect(html).toContain("ESTIMATED");
    expect(html).not.toContain("Claude");
  });

  it("survives empty stats", () => {
    const empty = toCardStats({});
    expect(renderToStaticMarkup(<Cover s={empty} e={defaultEdits(empty)} t={THEMES.dark} cards={8} />)).toContain(
      "A year of chats.",
    );
  });
});
