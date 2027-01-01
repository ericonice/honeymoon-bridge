# Deploying and devices

How the web app and the server ship, the asset-cache hazard that has broken the live site more than once, testing on a real phone, and the case for staying in a webview on iOS. Read before every deploy.

It was moved here from `CLAUDE.md`, which had grown to some 5,000 lines, and is kept verbatim in the order it was written — so "this file" in the text means `CLAUDE.md`, and a later paragraph can supersede an earlier one. When a finding changes, add it here (or to the code's own doc comment, if it is about one piece of code) rather than to `CLAUDE.md`.

### Deploying: the app and the server ship together

**`npm run deploy --workspace @hb/web` and `npm run deploy --workspace @hb/server` are one release,
and nothing enforces it.** The engine is shared source bundled into both, so a change to
`packages/engine` changes what each end expects — and the wire carries no version, so a mismatch is
not refused anywhere. It just misbehaves.

This has already happened once and cost an afternoon of looking in the wrong place. `apps/web` was
deployed from a commit that added the open discard; `apps/server` was not. Nothing errored on either
side that anybody could see. What actually happened:

- `draw-decide` had changed from `{ keep: boolean }` to `{ take: "first" | "second" | "discard" }`,
  so the client's choice arrived as a field the deployed server did not read. `undefined` is falsy,
  so **every draw turn of every networked deal was silently treated as a reject** — the player's
  taps did nothing, and the hands were still thirteen cards, so nothing looked wrong.
- `PlayerView` had gained `rules`, and `legalActionsForView` reads `view.rules.openDiscard` — so a
  current client throws a `TypeError` on its first draw turn against an older server.
- `DrawReveal.discarded` had gone from `Card | null` to `readonly Card[]`, and `drawPlayout` reads
  `.length` — so the same client throws again on the opponent's first turn.

**Withdrawing that rule is the same hazard in reverse, and it has not been deployed yet.** `PlayerView`
has *lost* `rules` and `discardTop`, and `DrawTake` no longer has `"discard"` — so an older client
against a current server reads `view.rules.openDiscard` off `undefined` and throws on its first draw
turn, exactly as before with the two ends swapped. `DrawReveal.discarded` was deliberately left a
`readonly Card[]` rather than shrunk back to a single card, which removes one of the three failure
modes above from this deploy but not the other two. Ship both ends together.

**Never request a new hashed asset through the custom domain until a cache-buster has proved the
origin has it.** Pages answers an unpropagated `/assets/*` with the SPA fallback — `index.html`, under
`Cache-Control: immutable, max-age=31536000` — so one curl poisons that path for a year. I have done
this twice, and the second time was worse than the first because I had convinced myself of a wrong
safety check: **`index.html` on the domain already naming the asset does not mean the asset has
propagated.** It named it, the asset path still returned HTML, and the request I made to "verify"
cached that HTML under the exact URL every visitor was about to load. The app was broken until the
next deploy.

**That order was followed on the next deploy and it happened anyway, so it is not the rule.** Alias
returned JS, `?v=` returned JS, the plain path returned `text/html` — and `cf-cache-status: HIT` with a
`last-modified` matching that very request says the request itself created the cache entry. **`?v=` and
the plain path are different cache keys**, so the buster proving the origin has the file proves nothing
about what the plain path will get; the window is between the upload finishing and the *custom domain*
switching to the new deployment, and a request landing inside it caches the fallback for a year.

The rule that actually held, on the recovery deploy: **wait until the domain's own `index.html` names
the new hash before requesting any plain asset path.** Polled with a buster, six times ten seconds
apart; the plain path then came back `application/javascript` with `cf-cache-status: MISS`. Note this
contradicts the older lesson above — that index naming the asset is not proof — so neither check is
sufficient alone and the honest summary is that **every plain-path request from the CLI is a gamble,
and the only reason to take it is to confirm a recovery.**

**And it was lost a third time by ignoring that sentence.** A routine deploy probed the plain path the
moment the domain's index named the new hash — first try — and cached the shell for a year, breaking
the site until a rebuild orphaned it. The recovery deploy waited **90 seconds** after the index named
the hash before its one plain request, and came back clean. So the routine check stops at the alias
and a `?v=` buster on the domain; the plain path is requested only to confirm a recovery, and only
after that wait.

**The real fault is in `_headers` and it is structural.** `/assets/*` carries
`max-age=31536000, immutable`, and Pages matches header rules **by path**, so the SPA fallback served
for a *missing* `/assets/*` file inherits a one-year immutable cache. A transient miss is therefore
permanent. The fix worth testing is a `_redirects` rule making an unknown `/assets/*` **404 instead of
falling back to the shell** — a hashed asset that does not exist is not a route and should never render
the app. It is untested because getting Pages' precedence wrong would break every asset request, and it
should be proved on a *preview* branch deploy before it goes near `main`.

**Fixed, and not the way proposed above.** A `_redirects` 404 would not have helped: Pages applies
`_headers` by path, so a 404 served at `/assets/x.js` still matches `/assets/*` and is cached for a year
just the same — the poison changes from the shell to a 404 and the path is still dead. The cache has to
depend on whether the file was *found*, which no rule keyed on the path can see.

`apps/web/functions/assets/[[path]].ts` is a Pages Function that answers every `/assets/*` request: it
asks `ASSETS` for the file, and an HTML answer or a non-ok one means "no such file" (nothing under
`/assets/` is HTML), which it returns as a plain **404 with `Cache-Control: no-store`**. A file that
exists goes out with the year's `immutable` header the Function sets itself, since `_headers` does not
apply to a Function's responses.

**The preview deploy found a real bug before it shipped**: Pages' own `304 Not Modified` read as "not
ok" and became a 404, so a reload revalidating the app's script would have broken it. The fix is better
than passing 304s through: the Function strips `If-None-Match` and `If-Modified-Since` before asking
Pages and answers the browser's condition itself — because a browser holding a poisoned copy sends the
*shell's* ETag, and a forwarded condition would let Pages confirm the poison as unchanged.
`test/assetFunction.test.ts` pins all four cases; the poisoned-ETag one was checked by reverting.

Proved on a preview branch (`asset-404-test`) before `main`, as the paragraph above asked: existing JS
and CSS 200 with the year header, missing assets 404 `no-store`, revalidation 304, `/`, app routes and
`sw.js` untouched.

Recovery from an old poisoning is unchanged and still works: rebuild — the build stamp changes, so the
content hash changes — and redeploy, which orphans the poisoned path.

The order that is actually safe: deploy, verify on the `*.pages.dev` alias, then probe the domain
with `?v=<timestamp>` and check `content-type`, and only then touch the plain path. Recovery is a
rebuild — the build stamp changes, so the content hash changes — and a redeploy, which orphans the
poisoned path.

Diagnosing this by reading the code was slow and diagnosing it by comparing timestamps was instant:
`npx wrangler deployments list` in `apps/server` against `npx wrangler pages deployment list
--project-name=honeymoon-bridge` in `apps/web`, then `git log --since=<the older one> -- packages/`.
**If anything in `packages/` landed between the two deploys, stop looking for a bug and deploy.**

The general shape, worth keeping: a networked bug report that the same code cannot reproduce locally
is a question about *what is deployed* before it is a question about the code. The rules engine and
the board were both exonerated here by tests that were written to accuse them.

### Testing on a phone

Development is Windows + desktop Chrome with the DevTools device toolbar; two-player testing uses a
normal window plus an incognito window, since separate `localStorage` means separate seats. Chrome
cannot verify WebKit behavior (safe-area insets, `dvh` viewport, PWA install, background socket
drops) — `REQUIREMENTS.md` §3.6 covers what needs a real iPhone and when.

A local `wrangler dev` needs two things that are not in the repo: `SESSION_SECRET`, without which
sign-in throws, and `DEV_SIGNIN`, which the `dev` script already passes. There is no `.dev.vars`, so
`npm run dev --workspace @hb/server` alone cannot seat anybody — and neither can it before
`npx wrangler d1 migrations apply honeymoon-bridge --local` has been run, since a table needs an
account and an account needs the schema. Both are one-time setup that looks like a bug the first time.

**The Durable Object is exercised against a real `wrangler dev`, and driving it takes twenty lines.**
Two `WebSocket`s, `/api/auth/dev` for a session apiece, `/api/auth/name` (a seat is refused without
one), `POST /api/tables` for a code, then `legalActionsForView` off each seat's own snapshot to pick
the next action. Worth writing again whenever a networked report needs the server ruled in or out:
it plays a full 26-turn draw, an auction and 13 tricks in about a second.

### Considering an iOS app

A working plan exists for wrapping the PWA in Capacitor rather than rewriting the client in Swift.
The case for staying in a webview rested on one claim taken from memory rather than measured: that
`WKWebView` gets JavaScriptCore's JIT because it runs in a separate entitled process, while a bare
`JSContext` inside an ordinary Swift host is interpreter-only. That mattered because the solver is
the workload the bot's whole strength sits on, at 25–60 solves a card.

**Measured directly on this Mac, with nothing but `swiftc` — no Xcode.app required.** Two throwaway
harnesses ran the identical bundled `solver.ts` against five real deals (drawn out through the actual
heuristic bot, full thirteen cards each, nothing played — the documented worst case) on a bare
`JSContext` and on a headless `WKWebView`, both timed with `Date.now()` inside the JS so the clock and
the warm-up are identical on both sides. Bare `JSContext` averaged **28.4ms a solve**; `WKWebView`
averaged **3.5ms** — an **eightfold** difference, consistent across three runs each and across every
hand shape tried (the slowest deal was 62ms bare against 7.5ms in the webview; the fastest was 11ms
against 1.2ms).

**The claim holds, and it strengthens the recommendation rather than merely confirming a detail.**
Moving the engine out of a webview and into a bare Swift host would cost roughly 8× on the one thing
this project's strength is built on, before even counting the cost of losing every bench in `bench/`.
Porting the solver *alone* to Swift — the escape hatch the plan leaves open if compute ever becomes
binding — would have to claw back that eightfold loss before it broke even, which is a steeper bar
than the plan assumed when it proposed that as a cheap fallback.
