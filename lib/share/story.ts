// Instagram Stories versions of the cards: 9:16, one card per story. Made in the browser.
import { PNG_H, PNG_W } from "./png";

export const STORY_W = 1080;
export const STORY_H = 1920;

/**
 * Where the 1080×1350 card sits on the 1080×1920 story. Instagram draws its own bar over the top
 * of a story and a reply box over the bottom, so the card sits a little high, leaving the bottom
 * free for a link sticker.
 */
export function storyLayout(): { x: number; y: number; w: number; h: number } {
  const free = STORY_H - PNG_H; // 570
  const y = Math.round(free * 0.4); // 228 above, 342 below
  return { x: 0, y, w: PNG_W, h: PNG_H };
}

export const storyFileName = (index: number, key: string): string =>
  `ai-wrapped-2026-story-${index + 1}-${key}.png`;

/** A card PNG → a story PNG, the space around it filled with the card's own background colour. */
export async function toStoryImage(card: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(card);
  const canvas = document.createElement("canvas");
  canvas.width = STORY_W;
  canvas.height = STORY_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const { x, y, w, h } = storyLayout();
  ctx.drawImage(bitmap, x, y, w, h);
  // The card's corner is its background (the club card is amber, the others dark).
  const [r, g, b] = ctx.getImageData(x + 4, y + 4, 1, 1).data;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, STORY_W, y);
  ctx.fillRect(0, y + h, STORY_W, STORY_H - y - h);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!out) throw new Error("could not make the story image");
  return out;
}

/** True if this browser can hand several images to the phone's share sheet at once. */
export function canShareMany(files: File[]): boolean {
  try {
    return typeof navigator.canShare === "function" && navigator.canShare({ files });
  } catch {
    return false;
  }
}
