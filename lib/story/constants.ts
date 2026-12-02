// Plain constants with no dependencies, so light pages (like the upload page) don't pull in zod.
export const CLUBS = ["Researchers", "Builders", "Coders", "Night Shift", "Polyglots", "Talkers"] as const;
export type Club = (typeof CLUBS)[number];

/** Where the numbers came from. "lite-prompt" numbers are estimates and the cards say so. */
export const SOURCES = ["claude-export", "full-prompt", "cli", "lite-prompt"] as const;
export type Source = (typeof SOURCES)[number];

/** Which AI the story is about. Exact sources read a Claude export; the lite prompt says which AI ran it. */
export const PLATFORMS = ["claude", "chatgpt", "gemini", "other"] as const;
export type Platform = (typeof PLATFORMS)[number];

const PLATFORM_NAMES: Record<Platform, string> = {
  claude: "Claude",
  chatgpt: "ChatGPT",
  gemini: "Gemini",
  other: "your AI",
};

/** "Claude", "ChatGPT", "Gemini" or "your AI" ("Your AI" at the start of a sentence). */
export function aiName(platform: Platform, start = false): string {
  const name = PLATFORM_NAMES[platform];
  return start ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}

/** The lite prompt's free-text "platform" ("ChatGPT", "Claude Opus", "Gemini 3"...) as one of ours. */
export function platformFrom(text: unknown): Platform {
  if (typeof text !== "string") return "other";
  const t = text.toLowerCase();
  const hits = [
    /chat\s*gpt|openai|\bgpt/.test(t) && "chatgpt",
    /claude|anthropic/.test(t) && "claude",
    /gemini|bard/.test(t) && "gemini",
  ].filter(Boolean) as Platform[];
  return hits.length === 1 ? hits[0] : "other"; // the unfilled "Claude or ChatGPT" says nothing
}
