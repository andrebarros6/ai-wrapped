// The cover: first image of every export (Stories, PDF, ZIP), so someone scrolling past a shared
// Wrapped sees what it is before the numbers. Not part of the on-site viewer, which already says so.
import { SITE_LINE } from "@/lib/site";
import { fmt } from "@/lib/story/derive";
import { cleanTag, type StoryEdits } from "@/lib/story/edits";
import { aiName, type CardStats } from "@/lib/story/schema";
import type { CardTheme, ThemeName } from "@/lib/story/theme";

import { CARD_H, CARD_W } from "./CardFrame";

/**
 * Title size per theme, so "WRAPPED" fits the 920px inside the card on one line. Measured at 100px:
 * Syne 700 is 613px wide, Bricolage 800 488px (Syne 800 is 907px: too wide, so the title uses the
 * theme's sentence weight).
 */
const TITLE_PX: Record<ThemeName, number> = { brand: 145, dark: 170 };

interface Props {
  s: CardStats;
  e: StoryEdits;
  t: CardTheme;
  /** How many cards follow the cover. */
  cards: number;
}

/** "ANDRÉ'S 2026 WITH CLAUDE", "MY 2026 WITH AI"… */
export function coverKicker(s: CardStats, e: StoryEdits): string {
  const who = e.display_name ? `${e.display_name.toUpperCase()}'S` : "MY";
  const ai = s.platform === "other" ? "AI" : aiName(s.platform).toUpperCase();
  return `${who} 2026 WITH ${ai}`;
}

export function Cover({ s, e, t, cards }: Props) {
  const tag = cleanTag(e.tag);
  const estimated = s.source === "lite-prompt";
  const teaser = s.chats > 0 ? `${fmt(s.chats)} chats. ${fmt(s.your_messages)} messages.` : "A year of chats.";
  return (
    <div
      data-testid="cover-card"
      style={{
        width: CARD_W,
        height: CARD_H,
        boxSizing: "border-box",
        background: t.bg,
        color: t.fg,
        fontFamily: t.display,
        display: "flex",
        flexDirection: "column",
        padding: "72px 80px 64px",
        overflow: "hidden",
        overflowWrap: "anywhere",
      }}
    >
      <span style={{ fontFamily: t.mono, fontSize: 28, letterSpacing: 4, color: t.accent }}>
        {coverKicker(s, e)}
        {estimated ? " · ESTIMATED" : ""}
      </span>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 40 }}>
        <span style={{ fontSize: TITLE_PX[t.name], fontWeight: t.sentenceWeight, lineHeight: 0.92, whiteSpace: "nowrap" }}>
          AI
          <br />
          WRAPPED
          <br />
          <span style={{ color: t.accent }}>2026</span>
        </span>
        <span style={{ fontSize: 48, fontWeight: t.sentenceWeight, lineHeight: 1.15 }}>
          {teaser}
          <br />
          My year, in {cards} cards →
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <span style={{ fontFamily: t.mono, fontSize: 26, letterSpacing: 3, opacity: 0.7 }}>GET YOURS</span>
        <span style={{ fontSize: 52, fontWeight: t.sentenceWeight, color: t.link }}>{SITE_LINE}</span>
        {tag && <span style={{ fontFamily: t.mono, fontSize: 26, color: t.link }}>#{tag}</span>}
      </div>
    </div>
  );
}
