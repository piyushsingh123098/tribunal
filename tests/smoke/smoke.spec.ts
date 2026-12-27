import { expect, test, type Page } from "@playwright/test";

const DISCLAIMER = "Educational research tool, not investment advice.";
// "Sell-off" is a fall in price, and headlines may report one.
const ADVICE = /\b(buy|sell(?!-off)|target price|price target|multibagger)\b/i;

/** What must be true of every page. */
async function sound(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(
    page.getByText(DISCLAIMER, { exact: true }).last(),
  ).toBeInViewport();
  const spill = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(spill, "wider than the screen").toBeLessThanOrEqual(0);
}

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
});
test.afterEach(() => expect(problems).toEqual([]));

test("the landing page shows today's case and all fifteen companies", async ({
  page,
}) => {
  await page.goto("/");
  await sound(page);
  await expect(page.locator("#docket li")).toHaveCount(15);
  await expect(
    page.getByRole("link", { name: "Read the whole trial" }),
  ).toHaveAttribute("href", /\/stock\/(IEX|CAMS)$/);
  expect(await page.locator("main").innerText()).not.toMatch(ADVICE);
});

test("the docket can be filtered", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Awaiting trial/ }).click();
  await expect(page.locator("#docket li")).toHaveCount(13);
});

test("a report shows its verdict, the Judge's own call and the weights", async ({
  page,
}) => {
  await page.goto("/stock/IEX");
  await sound(page);
  const verdict = page.locator("#verdict");
  await expect(verdict.getByRole("img", { name: /^Verdict: / })).toBeVisible();
  for (const term of ["Published stance", "The Judge's own call", "Confidence"])
    await expect(verdict.getByText(term)).toBeVisible();
  await expect(page.locator("#debate")).toContainText("The Bull");
  expect(await page.locator("main").innerText()).not.toMatch(ADVICE);
});

test("every argument has the Judge's weight, and they add up", async ({
  page,
}) => {
  await page.goto("/stock/IEX");
  const factors = page.locator("#factors");
  // The ones without weight are folded away.
  const rows = factors.getByRole("article", { includeHidden: true });
  const args = page.locator("#debate").getByText(/^The Judge's weight:/);
  expect(await rows.count()).toBe(await args.count());
  await expect(factors.getByRole("img", { name: /^Scales: / })).toBeVisible();
  const total = (side: string) =>
    factors
      .getByText(new RegExp(`for the ${side}, weight`))
      .allTextContents()
      .then((t) =>
        t.reduce((n, x) => n + Number(/weight (\d)/.exec(x)![1]), 0),
      );
  await expect(
    factors.getByRole("img", {
      name: `Scales: Bull ${await total("Bull")}, Bear ${await total("Bear")}`,
    }),
  ).toBeVisible();
  // The new fact is in the evidence.
  await expect(page.locator("#ev-F36")).toContainText("Earnings yield");
});

test("a stance kept by a refresh says so, with the new lean", async ({
  page,
}) => {
  await page.goto("/stock/CAMS");
  await sound(page);
  const verdict = page.locator("#verdict");
  await expect(verdict.getByRole("heading")).toContainText("Neutral, kept.");
  await expect(verdict).toContainText(
    "Previous stance kept; the new run leaned Favourable.",
  );
  await expect(verdict).toContainText("since 18 Dec 2026");
});

test("a citation leads to its evidence", async ({ page }) => {
  await page.goto("/stock/IEX");
  const chip = page.locator('#debate a[href^="#ev-F"]').first();
  const target = await chip.getAttribute("href");
  await chip.click();
  await expect(page.locator(target!)).toBeInViewport();
});

test("the search palette opens a stock, by keyboard alone", async ({
  page,
}) => {
  await page.goto("/");
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("combobox")).toBeFocused({ timeout: 1000 });
  }).toPass();
  await page.keyboard.type("tata cons");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/stock/TCS");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tata");
});

test("an unknown address gives the 404 page", async ({ page }) => {
  const res = await page.goto("/nowhere");
  expect(res?.status()).toBe(404);
  await sound(page);
  await page.getByRole("button", { name: /Find a trial/ }).click();
  await expect(page.getByRole("combobox")).toBeFocused();
});

test("a stock that can't exist says so", async ({ page }) => {
  const res = await page.goto("/stock/@@@");
  expect(res?.status()).toBe(404);
  expect((await page.request.get("/stock/%E0%A4%A")).status()).toBe(404);
  expect((await page.request.get("/stock/M%26M")).status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "can't be an NSE symbol",
  );
  await sound(page);
});

test("when the day's trials are used up, the button says so", async ({
  page,
}) => {
  await page.route("**/api/tribunal/*", (route) =>
    route.fulfill({ status: 429, json: { state: "day_limit", limit: 3 } }),
  );
  await page.goto("/stock/TCS");
  await sound(page);
  await page.getByRole("button", { name: "Convene the tribunal" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "live trials" }),
  ).toContainText("Today's 3 live trials have all been held.");
});

test("a trial says how long it takes, before and while it is on", async ({
  page,
}) => {
  const wait =
    "This takes 5-10 minutes. You can leave; the report will be here when you return.";
  await page.route("**/api/tribunal/*", (route) =>
    route.fulfill({ status: 202, json: { state: "started", run: "r1" } }),
  );
  await page.route("**/rest/v1/report_events*", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto("/stock/TCS");
  await expect(page.getByText(wait)).toBeVisible();
  await page.getByRole("button", { name: "Convene the tribunal" }).click();
  const arena = page.getByRole("region", { name: "The trial" });
  await expect(arena.getByText("Live trial, NSE: TCS")).toBeVisible();
  await expect(arena.getByText(wait)).toBeInViewport();
  await expect(arena.getByText("Verdict", { exact: true })).toBeInViewport();
  await sound(page);
});

test("the arena makes way for news, and comes back in a long gap", async ({
  page,
}) => {
  // It waits out a real gap of 15 seconds.
  test.slow();
  const event = (seq: number, event: object) => ({
    seq,
    event,
    created_at: new Date().toISOString(),
  });
  let rows = [event(1, { type: "started", step: "bull.opening" })];
  await page.route("**/rest/v1/live_runs*", (route) =>
    route.fulfill({
      json: [
        { id: "r1", ticker: "TCS.NS", created_at: new Date().toISOString() },
      ],
    }),
  );
  await page.route("**/rest/v1/report_events*", (route) => {
    const after = Number(/gt\.(\d+)/.exec(route.request().url())?.[1]);
    return route.fulfill({ json: rows.filter((r) => r.seq > after) });
  });
  await page.goto("/stock/TCS");
  const arena = page.getByRole("region", { name: "The trial" });
  await expect(arena).toBeVisible();
  rows = [
    ...rows,
    event(2, {
      type: "checked",
      step: "bull.opening",
      redo: true,
      caught: ["A number is not in the evidence."],
    }),
  ];
  await expect(arena).toBeHidden({ timeout: 12_000 });
  await expect(
    page.getByText("A number is not in the evidence."),
  ).toBeVisible();
  await sound(page);
  await expect(arena).toBeVisible({ timeout: 20_000 });
  await arena.getByRole("button", { name: "Read the arguments" }).click();
  await expect(arena).toBeHidden();
});

test("the header's text stays clear of the statue and the seal", async ({
  page,
}) => {
  await page.goto("/stock/IEX", { waitUntil: "networkidle" });
  // The longest name on the docket, so any company may get any stance.
  await page.getByRole("heading", { level: 1 }).evaluate((h1) => {
    h1.textContent = "Computer Age Management Services";
  });
  for (const width of [320, 390, 768, 820, 1023, 1024, 1200, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const touched = await page.evaluate(() => {
      const header = document.querySelector(".case-header")!;
      const things = [...header.querySelectorAll(".case-seal, img")].map((el) =>
        el.getBoundingClientRect(),
      );
      return [...header.querySelectorAll("h1, h1 ~ p, .pill")]
        .flatMap((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return [...range.getClientRects()];
        })
        .some((r) =>
          things.some(
            (t) =>
              r.right > t.left &&
              r.left < t.right &&
              r.bottom > t.top &&
              r.top < t.bottom,
          ),
        );
    });
    expect(touched, `at ${width}px`).toBe(false);
  }
});

test("a link says where it leads, and gets there", async ({ page }) => {
  await page.goto("/");
  await page.locator('#docket a[href="/stock/IEX"]').click();
  await expect(page).toHaveURL(/\/stock\/IEX$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Indian Energy Exchange",
  );
  await expect(page.locator("html")).not.toHaveAttribute("data-calling");
  await sound(page);
});

test("the method page explains the checks", async ({ page }) => {
  await page.goto("/method");
  await sound(page);
  await expect(page.locator("#checks")).toBeVisible();
});

test("links have pictures, and search engines a map", async ({ request }) => {
  for (const path of ["/", "/method", "/stock/IEX", "/stock/TCS"]) {
    const html = await (await request.get(path)).text();
    const picture = /property="og:image" content="([^"]+)"/.exec(html)?.[1];
    expect(picture, path).toBeTruthy();
    const res = await request.get(picture!);
    expect(res.headers()["content-type"], path).toBe("image/png");
    expect((await res.body()).length, path).toBeGreaterThan(20_000);
  }
  const map = await (await request.get("/sitemap.xml")).text();
  expect(map.match(/<loc>/g)).toHaveLength(17);
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "/sitemap.xml",
  );
});
