import { test, expect } from "@playwright/test";
import { onRequest } from "../functions/[[path]].js";
import { createCatalogModel } from "../src/lib/catalog-index";

const games = createCatalogModel().items;
const provider = "play-n-go";
const matching = games.filter(game => game.providerSlug === provider);

for (const prefix of ["", "/en", "/es"]) {
  const catalogue = `${prefix}/slots/`;
  test(`${catalogue} serves real game links without JavaScript and applies direct filters after hydration`, async ({ page, browser, baseURL }) => {
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const raw = await noJs.newPage();
    try {
      const response = await raw.goto(new URL(`${catalogue}?provider=${provider}`, baseURL).href);
      expect(response?.status()).toBe(200);
      const links = raw.locator(".catalog-loading li a");
      await expect(links).toHaveText(games.slice(0, 6).map(game => game.name));
      await expect(links.first()).toHaveAttribute("href", `${prefix}/slots/${games[0].slug}/`);
      expect(new URL((await raw.locator('link[rel="canonical"]').getAttribute("href"))!).pathname).toBe(catalogue);
    } finally {
      await noJs.close();
    }

    expect(matching.length).toBeGreaterThan(0);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const response = await page.goto(`${catalogue}?provider=${provider}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("#provider")).toHaveValue(provider);
    await expect(page.locator(".catalog-game h2")).toHaveText(matching.slice(0, 18).map(game => game.name));
    await page.locator(".reset-link").click();
    await expect(page.locator(".catalog-game")).toHaveCount(18);
    await expect(page).not.toHaveURL(/provider=/);
    await page.goto(`${catalogue}?provider=big-time-gaming`);
    await expect(page.locator(".empty-state")).toBeVisible();
    await page.locator(".empty-state button").click();
    await expect(page.locator(".catalog-game")).toHaveCount(18);
    await page.goto(`${prefix}/providers/big-time-gaming/`);
    await expect(page.locator('main a[href*="provider=big-time-gaming"]')).toHaveCount(0);
    await page.goto(`${prefix}/providers/play-n-go/`);
    await expect(page.locator('main a[href*="provider=play-n-go"]').first()).toBeVisible();
    expect(errors).toEqual([]);
    expect((await page.request.get(`${catalogue}missing-slotfolio-audit-resource/`)).status()).toBe(404);
  });
}

test("only catalogue filter responses opt out of indexing and caching at the edge", async () => {
  for (const prefix of ["", "/en", "/es"]) {
    for (const [suffix, status, noindex] of [
      ["/slots/?provider=big-time-gaming", 200, true],
      ["/slots/?q=missing", 200, true],
      ["/slots/?mechanic=ways", 304, true],
      ["/slots/?utm_source=example", 200, false],
      ["/slots/", 200, false],
      ["/slots?provider=big-time-gaming", 308, false],
      ["/slots/?provider=unknown", 404, false],
      ["/slots/catalog/missing/?provider=unknown", 404, false],
    ] as const) {
      const original = new Response(status === 200 ? "catalogue" : null, { status, headers: { "X-Frame-Options": "DENY" } });
      const response = await onRequest({
        request: new Request(`https://slotfolio.org${prefix}${suffix}`),
        env: { ASSETS: { fetch: async () => { throw Error("No error asset lookup expected"); } } },
        next: async () => original,
      });
      expect(response.status).toBe(status);
      expect(response.headers.get("X-Frame-Options")).toBe("DENY");
      expect(response.headers.get("X-Robots-Tag")).toBe(noindex ? "noindex" : null);
      expect(response.headers.get("Cache-Control")).toBe(noindex ? "no-store" : null);
    }
  }
});
