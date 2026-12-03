// Card themes, taken from design/story-brand (default, "Terracotta") and design/story-dark ("Cyberlime").
// Each has two accents: one for numbers and the clock's peak, a second for the clock's hours and links.
export type ThemeName = "brand" | "dark";

export interface CardTheme {
  name: ThemeName;
  label: string;
  bg: string;
  fg: string;
  accent: string; // hero numbers
  link: string; // "Get yours" line
  line: string; // tile borders, dividers
  muted: string; // clock labels
  soft: string; // secondary row text
  clock: { base: string; night: string; peak: string };
  club: { bg: string; fg: string; pillBorder: string };
  display: string; // CSS font-family
  /** Weight for sentence-length text (opener, predictions). Syne 800 is extra wide, so the brand uses 700. */
  sentenceWeight: number;
  mono: string;
}

export const THEMES: Record<ThemeName, CardTheme> = {
  brand: {
    name: "brand",
    label: "Terracotta",
    bg: "#1C1A17",
    fg: "#E8DCC8",
    accent: "#D4882B",
    link: "#E07A57",
    line: "#3D3830",
    muted: "#9A8E78",
    soft: "#C8B08A",
    clock: { base: "#C4593A", night: "#5A3E28", peak: "#D4882B" },
    club: { bg: "#D4882B", fg: "#1C1A17", pillBorder: "rgba(28,26,23,0.3)" },
    display: "var(--font-syne), 'Syne', sans-serif",
    sentenceWeight: 700,
    mono: "var(--font-dm-mono), 'DM Mono', monospace",
  },
  dark: {
    name: "dark",
    label: "Cyberlime",
    bg: "#0E0F13",
    fg: "#F4F4F0",
    accent: "#C6F432",
    link: "#B8A4FF", // second accent, like terracotta in the brand theme
    line: "#3A3C35",
    muted: "#9A9C93",
    soft: "#C9CCBF",
    clock: { base: "#9B83F5", night: "#4A3F7A", peak: "#C6F432" }, // violet hours, lime peak
    club: { bg: "#C6F432", fg: "#0E0F13", pillBorder: "rgba(14,15,19,0.3)" },
    display: "var(--font-bricolage), 'Bricolage Grotesque', sans-serif",
    sentenceWeight: 800,
    mono: "var(--font-jetbrains), 'JetBrains Mono', monospace",
  },
};
