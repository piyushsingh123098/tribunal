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

/** The button in the page, not the one in the bar that phones get. */
const convene = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "Convene the tribunal" });

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => {
    if (/Content.Security.Policy/i.test(m.text())) problems.push(m.text());
  });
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

test("the search palette finds any NSE company by name", async ({ page }) => {
  const asked: string[] = [];
  let down = false;
  await page.route("**/api/search*", (route) => {
    const q = new URL(route.request().url()).searchParams.get("q")!;
    asked.push(q);
    if (down) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({
      json:
        q === "bajaj finance"
          ? [{ symbol: "BAJFINANCE", name: "Bajaj Finance" }]
          : [],
    });
  });
  await page.goto("/");
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("combobox")).toBeFocused({ timeout: 1000 });
  }).toPass();
  const input = page.getByRole("combobox");

  await input.pressSequentially("Bajaj Finance", { delay: 30 });
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(page.getByRole("option")).toContainText("BAJFINANCE");
  expect(asked, "one request, once typing stops").toEqual(["bajaj finance"]);

  // Not found by name, but it can still be a symbol.
  await input.fill("zzzz");
  await expect(page.getByRole("option")).toContainText("Look up ZZZZ");
  await input.fill("no such company");
  await expect(page.getByText("No NSE company found for")).toBeVisible();

  down = true;
  await input.fill("some other company");
  await expect(
    page.getByText("Names can't be looked up right now."),
  ).toBeVisible();

  // Already answered, so it isn't asked again.
  const before = asked.length;
  await input.fill("bajaj finance");
  await expect(page.getByRole("option")).toContainText("BAJFINANCE");
  expect(asked).toHaveLength(before);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/stock/BAJFINANCE");
});

test("a stock with little data says so before the button", async ({ page }) => {
  await page.goto("/stock/BAJFINANCE");
  const warning = page.getByRole("note").filter({
    hasText: "Limited data for this stock: the verdict will be less reliable",
  });
  await expect(warning).toContainText("no recent headlines were found");
  const button = convene(page);
  await expect(button).toBeEnabled();
  expect((await warning.boundingBox())!.y).toBeLessThan(
    (await button.boundingBox())!.y,
  );
  await sound(page);

  await page.goto("/stock/TCS");
  await expect(button).toBeVisible();
  await expect(warning).toHaveCount(0);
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
  await expect(page).toHaveTitle("Not a stock, Tribunal");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /can't be an NSE symbol/,
  );
  await sound(page);
});

test("the button shows what is left of today's trials, without moving", async ({
  page,
}) => {
  let answer = () => {};
  let answered: Promise<void>;
  await page.route("**/api/trials-left", async (route) => {
    await answered;
    await route.fulfill({
      json: {
        open: true,
        day: { left: 2, limit: 3 },
        visitor: { left: 1, limit: 2 },
        resetsAt: new Date(Date.now() + 5.8 * 3_600_000).toISOString(),
      },
    });
  });
  for (const [path, width] of [
    ["TCS", 390],
    ["TCS", 1280],
    ["ZYDUSLIFE", 1280],
  ] as const) {
    answered = new Promise((done) => (answer = done));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/stock/${path}`);
    const button = convene(page);
    const wait = page.getByText("You can watch the debate");
    const before = [await button.boundingBox(), await wait.boundingBox()];
    answer();
    const note = page.getByRole("note", { name: "Trials left today" });
    await expect(note).toHaveText(
      "2 of 3 live trials left today, 1 for you.Resets at midnight IST, in 6 hours.",
    );
    expect([await button.boundingBox(), await wait.boundingBox()]).toEqual(
      before,
    );
    await sound(page);
  }
});

test("when the day's trials are used up, the button says so", async ({
  page,
}) => {
  await page.route("**/api/tribunal/*", (route) =>
    route.fulfill({ status: 429, json: { state: "day_limit", limit: 3 } }),
  );
  await page.goto("/stock/TCS");
  await sound(page);
  await convene(page).click();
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
  await convene(page).click();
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
  expect(map.match(/<loc>/g)).toHaveLength(19);
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "/sitemap.xml",
  );
});

test("on phones the button stays within reach, above the disclaimer", async ({
  page,
}, { project }) => {
  await page.route("**/api/trials-left", (route) =>
    route.fulfill({
      json: {
        open: true,
        day: { left: 2, limit: 3 },
        visitor: { left: 1, limit: 2 },
        resetsAt: new Date(Date.now() + 5.8 * 3_600_000).toISOString(),
      },
    }),
  );
  await page.route("**/api/tribunal/*", (route) =>
    route.fulfill({ status: 429, json: { state: "too_fast" } }),
  );
  await page.goto("/stock/TCS");
  const bar = page.getByRole("region", { name: "Start a trial" });
  await convene(page).scrollIntoViewIfNeeded();
  await expect(bar).toHaveCount(0);

  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  if (project.name !== "390px") return expect(bar).toBeHidden();
  await expect(bar).toContainText("2 of 3 live trials left today, 1 for you.");
  const box = (await bar.boundingBox())!;
  const notice = (await page.getByText(DISCLAIMER).last().boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(notice.y + 1);
  // The end of the page can be scrolled clear of it.
  const last = page.getByText("Prices from Yahoo Finance.");
  const end = (await last.boundingBox())!;
  expect(end.y + end.height).toBeLessThanOrEqual(box.y);
  await sound(page);

  await bar.getByRole("button").click();
  await expect(page.getByText("Ask again in a minute.")).toBeInViewport();
});

test("privacy and terms are one click from every page", async ({ page }) => {
  for (const name of ["Privacy", "Terms"]) {
    await page.goto("/");
    await page.getByRole("contentinfo").getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(page).toHaveTitle(`${name}, Tribunal`);
    await sound(page);
  }
});

test("every page has its own title and description", async ({ request }) => {
  const seen = new Map<string, string>();
  for (const path of [
    "/",
    "/method",
    "/privacy",
    "/terms",
    "/design",
    "/nowhere",
    "/stock/IEX",
    "/stock/TCS",
    "/stock/CAMS",
    "/stock/ZYDUSLIFE",
  ]) {
    const html = await (await request.get(path)).text();
    const title = /<title>([^<]+)/.exec(html)?.[1];
    const about = /<meta name="description" content="([^"]+)/.exec(html)?.[1];
    for (const text of [title, about]) {
      expect(text, path).toBeTruthy();
      expect(seen.get(text!), `${path}: ${text}`).toBeUndefined();
      seen.set(text!, path);
    }
  }
});

test("every image says what it is, or that it is decoration", async ({
  page,
}) => {
  for (const path of ["/", "/method", "/stock/IEX", "/stock/TCS", "/nowhere"]) {
    await page.goto(path);
    await expect(page.locator("img:not([alt])")).toHaveCount(0);
    await expect(
      page.locator("svg:not([aria-hidden] *, [aria-hidden], [role=img])"),
    ).toHaveCount(0);
  }
});

test("answers carry the security headers, and only what they must", async ({
  request,
}) => {
  for (const path of ["/", "/stock/IEX", "/api/search?q=x", "/nowhere"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"], path).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-powered-by"]).toBeUndefined();
    expect(headers["set-cookie"]).toBeUndefined();
  }
  for (const path of ["/api/pack/IEX", "/stock/@@@/opengraph-image"])
    expect((await request.get(path)).status(), path).toBe(404);
  for (const path of ["/favicon.ico", "/icon-512.png", "/manifest.webmanifest"])
    expect((await request.get(path)).status(), path).toBe(200);
});
