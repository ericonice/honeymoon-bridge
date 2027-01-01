import { describe, expect, it } from "vitest";
import { onRequest } from "../functions/assets/[[path]].js";

/**
 * The Pages Function that answers every `/assets/*` request — see its own doc for the
 * live-site breakage it exists to stop.
 *
 * Driven against a fake `ASSETS` binding that records what it was asked, because two
 * of the rules are about the request Pages is *sent*, not only the response it gives:
 * a browser's condition must never reach Pages, or Pages can confirm a poisoned copy.
 */

const SHELL_ETAG = '"shell"';
const SCRIPT_ETAG = '"script"';

/** Pages as it behaves: the file for a real path, the shell for anything else. */
function pages(files: Record<string, string>): {
  readonly asked: Request[];
  readonly env: { readonly ASSETS: { fetch(request: Request): Promise<Response> } };
} {
  const asked: Request[] = [];
  return {
    asked,
    env: {
      ASSETS: {
        fetch: (request) => {
          asked.push(request);
          const path = new URL(request.url).pathname;
          const body = files[path];
          return Promise.resolve(
            body === undefined
              ? new Response("<!doctype html>", {
                  headers: { "Content-Type": "text/html; charset=utf-8", ETag: SHELL_ETAG },
                })
              : new Response(body, {
                  headers: { "Content-Type": "application/javascript", ETag: SCRIPT_ETAG },
                }),
          );
        },
      },
    },
  };
}

const FILES = { "/assets/index-abc.js": "console.log(1)" };

function get(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://example.test${path}`, { headers });
}

describe("the /assets/* function", () => {
  it("serves a file that exists with a year's immutable cache", async () => {
    const { env } = pages(FILES);
    const response = await onRequest({ env, request: get("/assets/index-abc.js") });

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(await response.text()).toBe("console.log(1)");
  });

  /**
   * **The fix itself.** Pages answers a missing asset with the app's shell, and the old
   * header rule cached that for a year under the script's own URL.
   */
  it("answers a missing asset with an uncacheable 404, never the shell", async () => {
    const { env } = pages(FILES);
    const response = await onRequest({ env, request: get("/assets/index-missing.js") });

    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).not.toContain("<!doctype html>");
  });

  it("answers an unchanged revalidation of a real file with a 304", async () => {
    const { env } = pages(FILES);
    const response = await onRequest({
      env,
      request: get("/assets/index-abc.js", { "If-None-Match": SCRIPT_ETAG }),
    });

    expect(response.status).toBe(304);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  });

  /**
   * **A browser holding a poisoned copy sends the shell's ETag.** Forwarded, Pages would
   * confirm the shell unchanged and the poison would stay; asked unconditionally, the
   * answer is judged first and the miss is a 404.
   */
  it("does not let a poisoned copy's ETag confirm a missing asset", async () => {
    const { asked, env } = pages(FILES);
    const response = await onRequest({
      env,
      request: get("/assets/index-missing.js", { "If-None-Match": SHELL_ETAG }),
    });

    expect(response.status).toBe(404);
    expect(asked[0]?.headers.get("If-None-Match")).toBeNull();
  });
});
