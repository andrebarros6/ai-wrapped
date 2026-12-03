"use client";

import JSZip from "jszip";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { type CardDef, StoryCard } from "@/components/cards/cards";
import { Cover } from "@/components/cards/Cover";
import { encodeShare, tokenFromInput } from "@/lib/share/codec";
import { jpegsToPdf, pngToJpeg } from "@/lib/share/pdf";
import { cardFileName, cardToPng, PNG_H, PNG_W, saveBlob } from "@/lib/share/png";
import { canShareMany, storyFileName, toStoryImage } from "@/lib/share/story";
import { BASE_PATH, SITE_LINE, SITE_URL } from "@/lib/site";
import type { StoryEdits } from "@/lib/story/edits";
import type { CardStats } from "@/lib/story/schema";
import { THEMES } from "@/lib/story/theme";

interface Props {
  stats: CardStats;
  edits: StoryEdits;
  deck: CardDef[];
  /** The card on screen, or -1 for the cover. */
  index: number;
}

const canShareFiles = (): boolean => {
  try {
    const probe = new File([new Uint8Array(1)], "probe.png", { type: "image/png" });
    return typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
};

export function SharePanel({ stats, edits, deck, index }: Props) {
  const router = useRouter();
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const coverRef = useRef<HTMLDivElement | null>(null);
  // Stories get their own copies, numbered without the opener (see storyDeck).
  const storyRefs = useRef<(HTMLDivElement | null)[]>([]);
  const storyCoverRef = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [friend, setFriend] = useState("");
  const shareable = useMemo(() => canShareFiles(), []);
  // Story images for Instagram, made on the first tap and shared on the second: phones only let a
  // page open the share sheet right after a tap, and making 8 images takes longer than that.
  const [stories, setStories] = useState<{ key: string; files: File[]; saved: boolean } | null>(null);
  // The same two taps for one image: on a phone, making it after the tap leaves the share sheet blocked.
  const [single, setSingle] = useState<{ key: string; file: File } | null>(null);

  const token = useMemo(() => encodeShare(stats, edits), [stats, edits]);
  const link = `${location.origin}${BASE_PATH}/s#${token}`;
  const friendToken = tokenFromInput(friend);
  const theme = THEMES[edits.theme];
  const storiesKey = `${token}|${edits.theme}`;
  const ready = stories?.key === storiesKey ? stories : null;
  const singleKey = `${storiesKey}|${index}`;
  const singleReady = single?.key === singleKey ? single.file : null;

  const render = async (i: number): Promise<Blob> => {
    const node = (i < 0 ? coverRef.current : refs.current[i])?.firstElementChild as HTMLElement | null;
    if (!node) throw new Error("card not ready");
    return cardToPng(node);
  };
  /** The cover, then every card: what goes in the PDF and ZIP, so strangers see what it is first. */
  const renderAll = async (): Promise<{ name: string; png: Blob }[]> => {
    const out = [{ name: cardFileName(-1, "cover"), png: await render(-1) }];
    for (let i = 0; i < deck.length; i++) out.push({ name: cardFileName(i, deck[i].key), png: await render(i) });
    return out;
  };
  // Only a Link sticker is tappable in a story, and only the poster can add one: put the link on
  // the clipboard so it's a paste. Called straight from a tap, where the clipboard is allowed.
  const copySiteLink = () => {
    navigator.clipboard?.writeText(SITE_URL).catch(() => {});
  };
  const images = deck.length + 1;
  // Instagram leaves an iPhone's share sheet when handed 9 images, so Stories are the cover and 7
  // cards in one share: the opener is left out, as the cover already says what this is.
  const storyDeck = deck.filter((c) => c.key !== "opener");
  const storyImages = storyDeck.length + 1;
  const renderStories = async (): Promise<File[]> => {
    const nodes = [storyCoverRef.current, ...storyRefs.current.slice(0, storyDeck.length)];
    const keys = ["cover", ...storyDeck.map((c) => c.key)];
    const files: File[] = [];
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]?.firstElementChild as HTMLElement | null;
      if (!node) throw new Error("card not ready");
      const story = await toStoryImage(await cardToPng(node));
      files.push(new File([story], storyFileName(i - 1, keys[i]), { type: "image/png" }));
    }
    return files;
  };
  const current = { name: cardFileName(index, index < 0 ? "cover" : deck[index].key) };

  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await job();
    } catch (err) {
      const name = (err as Error).name;
      if (name === "NotAllowedError") setError("Your phone blocked the share sheet. Tap the button again.");
      else if (name !== "AbortError") setError("Couldn't make the image. Try again, or use another browser.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div data-testid="share-panel" className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-bold">Post the cards</h3>
        <p className="text-sm text-cream/80">
          Images are made right here in your browser at 1080×1350, the size LinkedIn and Instagram like. For
          LinkedIn, the PDF posts all cards as one swipeable carousel: start a post, choose{" "}
          <em>Add a document</em>, and upload it.
        </p>
        <div className="flex flex-wrap gap-2">
          <Btn
            testId="download-pdf"
            disabled={!!busy}
            onClick={() =>
              run("pdf", async () => {
                const pages: Uint8Array[] = [];
                for (const { png } of await renderAll()) pages.push(await pngToJpeg(png));
                saveBlob(jpegsToPdf(pages, PNG_W, PNG_H), "ai-wrapped-2026-linkedin.pdf");
              })
            }
          >
            {busy === "pdf" ? `Making ${images} pages…` : "LinkedIn carousel (.pdf)"}
          </Btn>
          <Btn
            testId="download-card"
            disabled={!!busy}
            onClick={() => run("card", async () => saveBlob(await render(index), current.name))}
          >
            {busy === "card" ? "Making image…" : index < 0 ? "Download the cover" : `Download card ${index + 1}`}
          </Btn>
          <Btn
            testId="download-all"
            disabled={!!busy}
            onClick={() =>
              run("all", async () => {
                const zip = new JSZip();
                for (const { name, png } of await renderAll()) zip.file(name, png);
                saveBlob(await zip.generateAsync({ type: "blob" }), "ai-wrapped-2026.zip");
              })
            }
          >
            {busy === "all" ? `Making ${images} images…` : `Download all ${images} (.zip)`}
          </Btn>
          {shareable &&
            (!singleReady ? (
              <Btn
                testId="share-image"
                disabled={!!busy}
                onClick={() =>
                  run("share", async () => {
                    const file = new File([await render(index)], current.name, { type: "image/png" });
                    setSingle({ key: singleKey, file });
                  })
                }
              >
                {busy === "share" ? "Making image…" : "Share image…"}
              </Btn>
            ) : (
              <Btn
                testId="share-image-ready"
                disabled={!!busy}
                onClick={() =>
                  run("share", async () => {
                    await navigator.share({ files: [singleReady], title: "My AI Wrapped 2026" });
                  })
                }
              >
                {index < 0 ? "Share the cover →" : `Share card ${index + 1} →`}
              </Btn>
            ))}
        </div>
        {error && (
          <p role="alert" className="text-sm text-coral">
            {error}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3" data-testid="instagram-stories">
        <h3 className="font-display text-lg font-bold">Instagram Stories</h3>
        <p className="text-sm text-cream/80">
          A cover, then {storyDeck.length} cards as their own stories, sized for Stories. The opener stays out:
          Instagram takes at most 8 images at once.
        </p>
        <div className="flex flex-wrap gap-2">
          {!ready ? (
            <Btn
              testId="instagram-make"
              disabled={!!busy}
              onClick={() => {
                copySiteLink();
                return run("stories", async () => {
                  const files = await renderStories();
                  const share = canShareMany(files);
                  // No share sheet for several files here (most computers): save them instead.
                  if (!share) files.forEach((f, i) => setTimeout(() => saveBlob(f, f.name), i * 300));
                  setStories({ key: storiesKey, files, saved: !share });
                });
              }}
            >
              {busy === "stories" ? `Making ${storyImages} stories…` : `Make ${storyImages} stories`}
            </Btn>
          ) : (
            !ready.saved && (
              <Btn
                testId="instagram-share"
                disabled={!!busy}
                onClick={() => {
                  copySiteLink();
                  return run("share-stories", async () => {
                    await navigator.share({ files: ready.files });
                  });
                }}
              >
                Share to Instagram →
              </Btn>
            )
          )}
        </div>
        {ready && (
          <p className="text-sm text-cream/80" data-testid="instagram-hint">
            {ready.saved
              ? `Saved ${ready.files.length} images. In Instagram, tap + → Story and select them in order, cover first.`
              : "Pick Instagram, then Stories."}{" "}
            Each card becomes its own story. The link is copied: add a Link sticker to the cover and paste it, so
            friends can tap through to {SITE_LINE}.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-bold">Share your story as a link</h3>
        <p className="text-sm text-cream/80">
          Your stats travel in the link itself, after the <code>#</code>. Browsers never send that part to a server,
          so we never see it. Anyone you give the link to can, so share it where you&apos;d share the cards.
        </p>
        <div className="flex gap-2">
          <input
            readOnly
            value={link}
            aria-label="Your share link"
            data-testid="share-url"
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-lg border border-line bg-ink px-3 py-2 font-mono text-xs text-cream"
          />
          <Btn
            testId="copy-link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                setError("Couldn't copy. Select the link and copy it yourself.");
              }
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Btn>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-bold">Prove it</h3>
        <p className="text-sm text-cream/80">Paste a friend&apos;s share link to see who wins each stat.</p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (friendToken) router.push(`/vs#${friendToken}.${token}`);
          }}
        >
          <input
            value={friend}
            onChange={(e) => setFriend(e.target.value)}
            placeholder="https://www.barrosbuilds.com/wrapped/s#…"
            aria-label="Friend's share link"
            data-testid="friend-link"
            className="w-full rounded-lg border border-line bg-ink px-3 py-2 font-mono text-xs text-cream"
          />
          <Btn testId="compare" disabled={!friendToken} type="submit">
            Compare
          </Btn>
        </form>
        {friend && !friendToken && <p className="text-sm text-coral">That doesn&apos;t look like a share link.</p>}
      </section>

      {/* Full-size copies of every card, off screen, used as the source for the images. */}
      <div aria-hidden style={{ position: "fixed", left: -20000, top: 0, pointerEvents: "none" }}>
        <div ref={coverRef}>
          <Cover s={stats} e={edits} t={theme} cards={deck.length} />
        </div>
        {deck.map((c, i) => (
          <div
            key={c.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
          >
            <StoryCard def={c} n={i + 1} total={deck.length} s={stats} e={edits} t={theme} />
          </div>
        ))}
        <div ref={storyCoverRef}>
          <Cover s={stats} e={edits} t={theme} cards={storyDeck.length} />
        </div>
        {storyDeck.map((c, i) => (
          <div
            key={`story-${c.key}`}
            ref={(el) => {
              storyRefs.current[i] = el;
            }}
          >
            <StoryCard def={c} n={i + 1} total={storyDeck.length} s={stats} e={edits} t={theme} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Btn(props: {
  testId: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  children: React.ReactNode;
}) {
  return (
    <button
      type={props.type ?? "button"}
      data-testid={props.testId}
      onClick={props.onClick}
      disabled={props.disabled}
      className="shrink-0 rounded-full bg-amber px-4 py-2 font-mono text-sm font-medium text-ink hover:bg-amber-hi disabled:opacity-50"
    >
      {props.children}
    </button>
  );
}
