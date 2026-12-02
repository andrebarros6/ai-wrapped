import Link from "next/link";

import { ImportPanel } from "@/components/import/ImportPanel";
import { StoryCount } from "@/components/StoryCount";
import { Analyzer } from "@/components/upload/Analyzer";
import { REPO_URL } from "@/lib/site";

export default function Home() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-16 px-6 py-14">
      <header className="flex flex-col gap-5">
        <p className="font-mono text-sm tracking-[0.25em] text-amber">AI WRAPPED 2026</p>
        <h1 className="font-display text-5xl leading-[1.02] font-extrabold sm:text-7xl">
          Your AI year, wrapped.
        </h1>
        <p className="max-w-xl text-lg text-cream/80">
          Eight story cards about your 2026 with Claude, ChatGPT or any AI that remembers your chats. Copy one
          prompt into it, paste the answer here: about 30 seconds. Your chats stay where they are, and your cards
          are made in this browser.
        </p>
        <StoryCount />
        <Link href="/story#demo" prefetch={false} className="font-mono text-sm">
          See an example story first →
        </Link>
      </header>

      <section aria-labelledby="quick" className="flex flex-col gap-6">
        <h2 id="quick" className="font-display text-2xl font-bold">
          30 seconds: ask your AI
        </h2>
        <ImportPanel kits={["lite"]} />
        <p className="rounded-2xl border border-line p-5 text-cream/85" data-testid="exact-pointer">
          <span className="font-mono text-sm text-amber">USING CLAUDE? GET YOUR EXACT NUMBERS. </span>
          Your AI can only estimate from the chats it can search. A Claude export has everything: every chat,
          every retry, the real hour you sent each message.{" "}
          <a href="#exact">Use your Claude export instead (about 5 minutes) ↓</a> Using ChatGPT? Exact numbers
          from its export are next: <a href={`${REPO_URL}/blob/main/CONTRIBUTING.md`}>help build them</a>.
        </p>
      </section>

      <section id="exact" aria-labelledby="exact-title" className="flex scroll-mt-8 flex-col gap-6">
        <h2 id="exact-title" className="font-display text-2xl font-bold">
          Exact numbers: use your Claude export
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          <Step n={1} title="Ask Claude for your data">
            On claude.ai (web or desktop): Settings → Privacy → Export data. It arrives by email.
          </Step>
          <Step n={2} title="Download the ZIPs">
            <code>conversations</code> is the one that matters. <code>projects</code>, <code>design_chats</code>,{" "}
            <code>claude_code_cloud</code> and <code>frames</code> add more. Skip <code>light_metadata</code>: it
            holds your email and login IPs.
          </Step>
          <Step n={3} title="Drop them below">
            DuckDB, a database that runs inside this tab, does the counting. Nothing is uploaded. Links expire
            after 24 hours, so don&apos;t wait too long.
          </Step>
        </ol>
        <div aria-label="Analyse your export">
          <Analyzer />
        </div>
      </section>

      <section aria-labelledby="private" className="rounded-2xl border border-line p-6">
        <h2 id="private" className="font-display text-2xl font-bold">
          How private is this?
        </h2>
        <ul className="mt-4 flex list-disc flex-col gap-2 pl-5 text-cream/85">
          <li>Your export is read by this browser tab. Nothing about your chats is sent anywhere.</li>
          <li>Don&apos;t take our word for it: open DevTools → Network while it runs.</li>
          <li>Chat titles and your own words never leave this device, even when you share a card.</li>
          <li>
            If you drop <code>light_metadata</code> by mistake, we skip it without opening it.
          </li>
          <li>
            We count how many stories are made: one anonymous &ldquo;+1&rdquo; per browser, carrying nothing
            but which AI it was about and whether it came from the prompt or the export.{" "}
            <a href={`${REPO_URL}/blob/main/lib/count/server.ts`}>Read the code that receives it</a>.
          </li>
          <li>
            Every number comes from SQL you can read: <a href={`${REPO_URL}/tree/main/sql`}>sql/ on GitHub</a>.
          </li>
        </ul>
        <p className="mt-4 text-sm text-muted">
          Details in the <Link href="/privacy">privacy policy</Link>.
        </p>
      </section>

      <section aria-labelledby="ways" className="flex flex-col gap-4">
        <h2 id="ways" className="font-display text-2xl font-bold">
          Other ways in
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-panel p-5">
            <dt className="font-mono text-sm text-amber">EXACT PROMPT KIT</dt>
            <dd className="mt-2 text-cream/85">
              Exact numbers without dropping your export on a website: Claude runs a small script on it in your own
              account and returns only the totals.{" "}
              <Link href="/import" prefetch={false}>
                Open the prompt kit →
              </Link>
            </dd>
          </div>
          <div className="rounded-2xl bg-panel p-5">
            <dt className="font-mono text-sm text-amber">COMMAND LINE</dt>
            <dd className="mt-2 text-cream/85">
              <code>python scripts/wrapped.py export/ Europe/Lisbon</code> runs the same SQL on your machine.{" "}
              <a href={REPO_URL}>Get it on GitHub</a>.
            </dd>
          </div>
        </dl>
      </section>
    </main>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2 rounded-2xl bg-panel p-5">
      <span className="font-mono text-sm text-amber">0{n}</span>
      <span className="font-display text-lg font-bold">{title}</span>
      <span className="text-sm text-cream/80">{children}</span>
    </li>
  );
}
