/**
 * Every `/assets/*` request: the file if it exists, and a plain uncacheable 404 if it
 * does not — never the app's shell.
 *
 * **Why this exists.** Pages answers any path it has no file for with `index.html`,
 * which is right for a page and wrong for a content-hashed asset. And `_headers` gave
 * `/assets/*` a year's `immutable` cache by *path*, so the shell served for a missing
 * asset inherited that year too. A request landing in the seconds between a deploy's
 * new `index.html` reaching the custom domain and its new assets reaching it cached
 * the shell under the script's own URL — and every visitor after that loaded a page
 * whose script was HTML. It broke the live site more than once; `docs/deploy.md` has
 * the history.
 *
 * **Why a Function rather than a `_redirects` rule**, which is what the docs first
 * proposed: a 404 served at `/assets/x.js` still matches the `/assets/*` header rule
 * and would be cached for a year just the same — the fault moves from "the app's HTML"
 * to "a 404", and the path is still poisoned. The cache has to depend on whether the
 * file was found, which a header rule keyed on the path cannot see. `_headers` does not
 * apply to a Function's responses, so both answers set their own.
 *
 * A missing asset is recognised by what Pages hands back for it: the shell, as HTML.
 * Nothing under `/assets/` is an HTML file, so an HTML answer there means "no such
 * file" whatever status it came with.
 */

interface Env {
  readonly ASSETS: { fetch(request: Request): Promise<Response> };
}

interface Context {
  readonly env: Env;
  readonly request: Request;
}

/** Content-hashed filenames, so a changed file is a changed URL and a year is safe. */
const FOUND = "public, max-age=31536000, immutable";

/** A miss is often a deploy still propagating; it must be asked again, never remembered. */
const MISSING = "no-store";

export async function onRequest({ env, request }: Context): Promise<Response> {
  // **Asked unconditionally, and the browser's own condition answered here.** Passing
  // `If-None-Match` through lets Pages answer 304 before anything has said whether the
  // file exists — and a browser holding a poisoned copy of a missing asset sends the
  // *shell's* ETag, which Pages would confirm as unchanged, keeping exactly the cache
  // this exists to break. So the file is fetched whole, judged, and only then compared.
  const plain = new Headers(request.headers);
  plain.delete("If-None-Match");
  plain.delete("If-Modified-Since");
  const response = await env.ASSETS.fetch(new Request(request.url, { headers: plain, method: request.method }));

  const html = (response.headers.get("content-type") ?? "").includes("text/html");
  if (!response.ok || html) {
    return new Response("Not found", {
      headers: { "Cache-Control": MISSING, "Content-Type": "text/plain; charset=utf-8" },
      status: 404,
    });
  }

  const headers = new Headers(response.headers);
  headers.set("Cache-Control", FOUND);

  // A revalidation of a file that does exist: unchanged is a 304, which a preview deploy
  // showed had been coming back as a 404 when Pages' own 304 was read as "not ok".
  const etag = response.headers.get("ETag");
  if (etag !== null && request.headers.get("If-None-Match") === etag) {
    return new Response(null, { headers, status: 304 });
  }

  return new Response(response.body, { headers, status: response.status });
}
