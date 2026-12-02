"use client";

import { useEffect, useState } from "react";

import { fetchStoryCount, type PublicCount } from "@/lib/count/client";
import { aiName, type Platform } from "@/lib/story/constants";

/** Below this, a count reads as "nobody uses this", so it stays hidden. */
export const MIN_SHOWN = 25;

const PLATFORM_LABEL = (p: Platform): string => (p === "other" ? "Other AIs" : aiName(p));

/** "1,234 stories made so far" and, once two AIs are in, "Claude 58% · ChatGPT 42%". */
export function storyCountText(c: PublicCount | null): { total: string; split: string | null } | null {
  if (!c || c.total < MIN_SHOWN) return null;
  const total = `${new Intl.NumberFormat("en").format(c.total)} stories made so far`;
  const parts = (Object.entries(c.byPlatform) as [Platform, number][])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  const sum = parts.reduce((a, [, n]) => a + n, 0);
  const split =
    parts.length >= 2 ? parts.map(([p, n]) => `${PLATFORM_LABEL(p)} ${Math.round((n / sum) * 100)}%`).join(" · ") : null;
  return { total, split };
}

/** The anonymous counter's public numbers. Renders nothing until they're worth showing. */
export function StoryCount() {
  const [text, setText] = useState<ReturnType<typeof storyCountText>>(null);
  useEffect(() => {
    let live = true;
    void fetchStoryCount().then((c) => live && setText(storyCountText(c)));
    return () => {
      live = false;
    };
  }, []);
  if (!text) return null;
  return (
    <p data-testid="story-count" className="flex flex-wrap gap-x-3 font-mono text-sm">
      <span className="text-amber">{text.total}</span>
      {text.split && (
        <span data-testid="story-split" className="text-cream/70">
          {text.split}
        </span>
      )}
    </p>
  );
}
